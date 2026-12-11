// bKash edge cases against the running app in prod mode + scripts/mock-bkash.mjs.
//
//   node scripts/mock-bkash.mjs
//   APP_MODE=prod NEXT_PUBLIC_APP_MODE=prod BKASH_BASE_URL=http://localhost:4010 \
//     BKASH_APP_KEY=k BKASH_APP_SECRET=s BKASH_USERNAME=u BKASH_PASSWORD=p CRON_SECRET=localcron npm run dev
//   CRON_SECRET=localcron npm run e2e:bkash
//
// Checks: cancel callback, forged success callback, lost callback settled by
// the reconcile job, and the job's auth. Cleans up after itself.
import { createClient } from "@supabase/supabase-js";

const APP = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const MOCK = process.env.BKASH_BASE_URL ?? "http://localhost:4010";
const CRON = process.env.CRON_SECRET ?? "localcron";
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

let failures = 0;
const check = (name, ok, extra = "") => {
  console.log(`${ok ? "  ✓" : "  ✗"} ${name}${!ok && extra ? `  → ${extra}` : ""}`);
  if (!ok) failures++;
};
const created = [];

async function mockCreate(amount) {
  const t = await (await fetch(`${MOCK}/tokenized/checkout/token/grant`, { method: "POST", headers: { username: "u", password: "p" } })).json();
  const r = await fetch(`${MOCK}/tokenized/checkout/create`, {
    method: "POST",
    headers: { authorization: t.id_token, "x-app-key": "k", "content-type": "application/json" },
    body: JSON.stringify({ amount: amount.toFixed(2), callbackURL: `${APP}/api/pay/bkash/callback`, merchantInvoiceNumber: "E2E" }),
  });
  return (await r.json()).paymentID;
}

/** A pending bKash payment for the viewer on a locked episode they don't own. */
async function newPayment() {
  const { data: viewer } = await db.from("profiles").select("id").eq("email", "viewer@epiearn.demo").single();
  const { data: eps } = await db.from("episodes").select("id, number, price_bdt, series:series_id (free_episode_count, status)").eq("status", "approved");
  const { data: owned } = await db.from("unlocks").select("episode_id").eq("user_id", viewer.id);
  const have = new Set(owned.map((o) => o.episode_id));
  const ep = eps.find((e) => e.series.status === "approved" && e.number > e.series.free_episode_count && !have.has(e.id) && !created.some((c) => c.ep === e.id));
  const pid = await mockCreate(ep.price_bdt);
  const { data: pay } = await db.from("payments")
    .insert({ user_id: viewer.id, episode_id: ep.id, amount_bdt: ep.price_bdt, provider: "bkash", provider_payment_id: pid })
    .select("id").single();
  created.push({ id: pay.id, ep: ep.id });
  return { id: pay.id, pid };
}
const statusOf = async (id) => (await db.from("payments").select("status").eq("id", id).single()).data.status;
const callback = (pid, status) => fetch(`${APP}/api/pay/bkash/callback?paymentID=${pid}&status=${status}`, { redirect: "manual" });

try {
  console.log(`bKash e2e → app ${APP}, mock ${MOCK}`);

  const a = await newPayment();
  await fetch(`${MOCK}/pay/${a.pid}/cancel`, { redirect: "manual" });
  const r1 = await callback(a.pid, "cancel");
  check("cancel callback redirects to result page", r1.status === 307 && r1.headers.get("location")?.includes(`/payment/result?pid=${a.id}`));
  check("cancelled on bKash → payment cancelled", (await statusOf(a.id)) === "cancelled");

  const b = await newPayment();
  await callback(b.pid, "success"); // user never approved on bKash
  check("forged success callback does NOT unlock", (await statusOf(b.id)) === "initiated");

  const c = await newPayment();
  await fetch(`${MOCK}/pay/${c.pid}/approve`, { redirect: "manual" }); // approved, but callback lost
  await db.from("payments").update({ created_at: new Date(Date.now() - 10 * 60_000).toISOString() }).eq("id", c.id);
  check("reconcile job rejects missing secret", (await fetch(`${APP}/api/cron/reconcile`)).status === 401);
  const cron = await (await fetch(`${APP}/api/cron/reconcile`, { headers: { authorization: `Bearer ${CRON}` } })).json();
  check("reconcile job captures the lost payment", (await statusOf(c.id)) === "success", JSON.stringify(cron));
  const { data: earn } = await db.from("earnings").select("id").eq("payment_id", c.id);
  check("…and credits the creator once", earn.length === 1);

  await db.from("payments").update({ created_at: new Date(Date.now() - 2 * 3600_000).toISOString() }).eq("id", b.id);
  await fetch(`${APP}/api/cron/reconcile`, { headers: { authorization: `Bearer ${CRON}` } });
  check("abandoned payment (>1h) is closed as cancelled", (await statusOf(b.id)) === "cancelled");
} catch (e) {
  failures++;
  console.error("\n✗ aborted:", e?.message ?? e);
} finally {
  const ids = created.map((c) => c.id);
  if (ids.length) {
    await db.from("earnings").delete().in("payment_id", ids);
    await db.from("unlocks").delete().in("payment_id", ids);
    await db.from("payments").delete().in("id", ids);
    console.log(`\n(cleaned up ${ids.length} test payments)`);
  }
}
console.log(failures ? `\n${failures} check(s) failed.` : "\nAll checks passed.");
process.exit(failures ? 1 : 0);
