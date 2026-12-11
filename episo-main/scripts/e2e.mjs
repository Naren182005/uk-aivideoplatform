// End-to-end check against a REAL Supabase project + a running Next server (demo mode).
//
//   npm run dev            (in another terminal)
//   npm run e2e            (= node --env-file=.env.local scripts/e2e.mjs)
//
// Signs in the seeded demo accounts exactly like the app does (OTP → @supabase/ssr
// cookies), then checks page access, RLS, the playback gate, and the payment →
// unlock → earnings path. Test payments it creates are deleted at the end.
import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
const APP = process.env.E2E_BASE_URL ?? "http://localhost:3000";
if (!URL_ || !ANON || !SERVICE) throw new Error("Missing Supabase env vars (.env.local).");
if ((process.env.APP_MODE ?? "demo") !== "demo") throw new Error("Refusing to run: APP_MODE is not 'demo'.");

const admin = createClient(URL_, SERVICE, { auth: { persistSession: false } });
let failures = 0;
const check = (name, ok, extra = "") => {
  console.log(`${ok ? "  ✓" : "  ✗"} ${name}${!ok && extra ? `  → ${extra}` : ""}`);
  if (!ok) failures++;
};

/** Sign in via demo OTP; returns { client (RLS-bound), cookie header, userId }. */
async function signIn(email) {
  const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  if (error) throw error;
  const jar = new Map();
  const client = createServerClient(URL_, ANON, {
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (list) => list.forEach(({ name, value }) => (value ? jar.set(name, value) : jar.delete(name))),
    },
  });
  const { data: s, error: e2 } = await client.auth.verifyOtp({ email, token: data.properties.email_otp, type: "email" });
  if (e2) throw e2;
  const cookie = [...jar].map(([n, v]) => `${n}=${v}`).join("; ");
  return { client, cookie, userId: s.user.id };
}

const get = (path, cookie) =>
  fetch(APP + path, { headers: cookie ? { cookie } : {}, redirect: "manual" });

const created = []; // payment ids to clean up

try {
  console.log(`Epiearn e2e → ${APP}`);
  const viewer = await signIn("viewer@epiearn.demo");
  const creator = await signIn("creator@epiearn.demo");
  const adminU = await signIn("admin@epiearn.demo");

  // ── Pages & role gates ──────────────────────────────────────────────
  console.log("\nPages");
  check("home renders", (await get("/")).status === 200);
  check("library → login when signed out", (await get("/library")).status === 307);
  check("library renders for viewer", (await get("/library", viewer.cookie)).status === 200);
  const vAdmin = await get("/admin", viewer.cookie);
  check("admin blocked for viewer", vAdmin.status !== 200, `status ${vAdmin.status}`);
  check("admin renders for admin", (await get("/admin", adminU.cookie)).status === 200);
  check("creator studio renders for creator", (await get("/creator", creator.cookie)).status === 200);

  // ── RLS as the viewer ───────────────────────────────────────────────
  console.log("\nRow-level security (viewer)");
  const { data: pays } = await viewer.client.from("payments").select("user_id");
  check("sees only own payments", (pays ?? []).every((p) => p.user_id === viewer.userId));
  const { data: media } = await viewer.client.from("episode_media").select("ref");
  check("cannot read episode_media (video links)", (media ?? []).length === 0);
  const { data: earn } = await viewer.client.from("earnings").select("id");
  check("cannot read earnings", (earn ?? []).length === 0);
  const { error: insErr } = await viewer.client.from("unlocks").insert({ user_id: viewer.userId, episode_id: crypto.randomUUID() });
  check("cannot write unlocks directly", !!insErr);
  const { error: rpcErr } = await viewer.client.rpc("confirm_payment", {
    p_payment_id: crypto.randomUUID(), p_trx_id: "x", p_amount: 1, p_payer: "x", p_raw: {},
  });
  check("cannot call confirm_payment", !!rpcErr);
  const { data: pending } = await viewer.client.from("series").select("title").neq("status", "approved");
  check("cannot see unapproved series", (pending ?? []).length === 0);

  // ── Engagement tables: read own rows only, writes only via server actions ─
  console.log("\nEngagement (saves, likes, progress)");
  const { error: saveErr } = await viewer.client.from("saved_series").insert({ user_id: viewer.userId, series_id: crypto.randomUUID() });
  check("cannot write saved_series directly", !!saveErr);
  const { error: likeErr } = await viewer.client.from("episode_likes").insert({ user_id: viewer.userId, episode_id: crypto.randomUUID() });
  check("cannot write episode_likes directly", !!likeErr);
  const { error: progErr } = await viewer.client.from("watch_progress").upsert({ user_id: viewer.userId, episode_id: crypto.randomUUID(), series_id: crypto.randomUUID(), position_s: 1, duration_s: 2 });
  check("cannot write watch_progress directly", !!progErr);
  const { data: otherProg } = await viewer.client.from("watch_progress").select("user_id").neq("user_id", viewer.userId);
  check("cannot read others' progress", (otherProg ?? []).length === 0);
  const { data: otherSaves } = await viewer.client.from("saved_series").select("user_id").neq("user_id", viewer.userId);
  check("cannot read others' saves", (otherSaves ?? []).length === 0);

  // ── Public & account pages ──────────────────────────────────────────
  console.log("\nMore pages");
  for (const p of ["/browse?sort=top", "/browse?sort=az", "/search?q=love", "/help", "/about", "/legal/terms", "/legal/privacy", "/legal/refunds", "/legal/content"]) {
    const r = await get(p);
    check(`${p} renders`, r.status === 200, `status ${r.status}`);
  }
  check("unknown legal page → 404", (await get("/legal/nope")).status === 404);
  check("account → login when signed out", (await get("/account")).status === 307);
  check("account renders for viewer", (await get("/account", viewer.cookie)).status === 200);
  const darkHome = await fetch(APP + "/", { headers: { cookie: "epiearn-theme=dark" } }).then((r) => r.text());
  check("theme cookie renders dark on the server", /<html[^>]*class="[^"]*\bdark\b/.test(darkHome));
  const lightHome = await fetch(APP + "/").then((r) => r.text());
  check("light is the default theme", !/<html[^>]*class="[^"]*\bdark\b/.test(lightHome));

  // ── Find a free + a locked episode the viewer hasn't unlocked ───────
  const { data: eps } = await admin
    .from("episodes")
    .select("id, number, price_bdt, status, series:series_id (status, free_episode_count, creator_id)")
    .eq("status", "approved");
  const { data: owned } = await admin.from("unlocks").select("episode_id").eq("user_id", viewer.userId);
  const ownedSet = new Set((owned ?? []).map((u) => u.episode_id));
  const ok = (eps ?? []).filter((e) => e.series.status === "approved");
  const free = ok.find((e) => e.number <= e.series.free_episode_count);
  const locked = ok.find((e) => e.number > e.series.free_episode_count && !ownedSet.has(e.id) && e.series.creator_id !== viewer.userId);
  if (!free || !locked) throw new Error("Seed data missing a free or locked episode.");

  console.log("\nPlayback gate");
  check("free episode plays signed out", (await get(`/api/playback/${free.id}`)).status === 200);
  check("locked episode → 401 signed out", (await get(`/api/playback/${locked.id}`)).status === 401);
  check("locked episode → 402 for viewer", (await get(`/api/playback/${locked.id}`, viewer.cookie)).status === 402);
  check("owner creator can play own locked ep",
    locked.series.creator_id !== creator.userId || (await get(`/api/playback/${locked.id}`, creator.cookie)).status === 200);
  check("admin can play locked ep", (await get(`/api/playback/${locked.id}`, adminU.cookie)).status === 200);

  // ── Payment path (mirrors startCheckout → completeDemoPayment) ──────
  console.log("\nPayment → unlock → earnings");
  const { data: settings } = await admin.from("settings").select("revenue_share_pct").single();
  const { data: pay } = await admin.from("payments")
    .insert({ user_id: viewer.userId, episode_id: locked.id, amount_bdt: locked.price_bdt, provider: "demo" })
    .select("id").single();
  created.push(pay.id);
  const confirm = (id, amount) => admin.rpc("confirm_payment", {
    p_payment_id: id, p_trx_id: `E2E${id.slice(0, 8)}`, p_amount: amount, p_payer: "8801700000000", p_raw: { e2e: true },
  });
  const { data: c1, error: c1e } = await confirm(pay.id, locked.price_bdt);
  check("confirm_payment → success", c1?.status === "success", c1e?.message);
  const { data: c2 } = await confirm(pay.id, locked.price_bdt);
  check("repeat confirmation is idempotent", c2?.status === "success");
  const { data: led } = await admin.from("earnings").select("*").eq("payment_id", pay.id);
  check("exactly one earnings row", led?.length === 1);
  const expected = Math.round(locked.price_bdt * settings.revenue_share_pct) / 100;
  check(`creator gets ${settings.revenue_share_pct}% (৳${expected})`, Number(led?.[0]?.creator_amount_bdt) === expected);
  check("split adds up", Number(led?.[0]?.creator_amount_bdt) + Number(led?.[0]?.platform_amount_bdt) === locked.price_bdt);
  const { data: myUnlock } = await viewer.client.from("unlocks").select("episode_id").eq("episode_id", locked.id);
  check("viewer sees the unlock via RLS", myUnlock?.length === 1);
  check("unlocked episode now plays", (await get(`/api/playback/${locked.id}`, viewer.cookie)).status === 200);

  const { data: bad } = await admin.from("payments")
    .insert({ user_id: adminU.userId, episode_id: locked.id, amount_bdt: locked.price_bdt, provider: "demo" })
    .select("id").single();
  created.push(bad.id);
  const { data: c3 } = await confirm(bad.id, locked.price_bdt + 1);
  check("wrong amount → failed, no unlock", c3?.status === "failed");
  const { data: badEarn } = await admin.from("earnings").select("id").eq("payment_id", bad.id);
  check("wrong amount → no earnings", (badEarn ?? []).length === 0);
} catch (e) {
  failures++;
  console.error("\n✗ aborted:", e?.message ?? e);
} finally {
  if (created.length) {
    await admin.from("earnings").delete().in("payment_id", created);
    await admin.from("unlocks").delete().in("payment_id", created);
    await admin.from("payments").delete().in("id", created);
    console.log(`\n(cleaned up ${created.length} test payments)`);
  }
}

console.log(failures ? `\n${failures} check(s) failed.` : "\nAll checks passed.");
process.exit(failures ? 1 : 0);
