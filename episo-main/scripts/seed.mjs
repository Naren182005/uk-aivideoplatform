// Seeds the DEMO dataset: accounts, series, episodes, and 30 days of
// simulated purchases so dashboards have real numbers.
//
//   node --env-file=.env.local scripts/seed.mjs          (skips if already seeded)
//   node --env-file=.env.local scripts/seed.mjs --force  (adds another round of purchases)
//
// Uses the service-role key. Never run against a production database.
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (e.g. in .env.local).");
  process.exit(1);
}
if ((process.env.APP_MODE ?? "demo") !== "demo") {
  console.error("Refusing to seed: APP_MODE is not 'demo'.");
  process.exit(1);
}
const db = createClient(url, key, { auth: { persistSession: false } });
const force = process.argv.includes("--force");

// Placeholder footage (openly licensed test media). Replace with real dramas.
const CLIPS = [
  "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
  "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
  "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/friday.mp4",
  "https://test-streams.mux.dev/tos_ismc/main.m3u8",
  "https://storage.googleapis.com/shaka-demo-assets/angel-one-hls/hls.m3u8",
];

const CREATORS = [
  { email: "creator@epiearn.demo", name: "Dhaka Shorts Studio", bkash: "8801711000001" },
  { email: "padma@epiearn.demo", name: "Padma Pictures", bkash: "8801811000002" },
  { email: "reels@epiearn.demo", name: "Chattogram Reels", bkash: "8801911000003" },
];

const SERIES = [
  { c: 0, title: "The Landlord's Daughter", genre: "Romance", hue: 350, free: 3, price: 15,
    desc: "A broke tenant falls for the one woman he can't afford to love: his landlord's only daughter.",
    eps: ["Rent Day", "The Rooftop", "A Letter Under the Door", "Caught", "Her Father's Offer", "Eviction Notice", "The Wedding Card", "Monsoon Promise"] },
  { c: 0, title: "Monsoon Contract", genre: "Thriller", hue: 205, free: 2, price: 20,
    desc: "A garment-factory accountant finds a contract she was never meant to see.",
    eps: ["Overtime", "The Second Ledger", "Followed", "Old Dhaka", "Who Signed It", "Blackout", "The Witness", "Flood"] },
  { c: 1, title: "Second Wife Secrets", genre: "Family", hue: 28, free: 3, price: 10,
    desc: "Two wives, one house, and a will that changes everything.",
    eps: ["Arrival", "The Kitchen War", "Gold Bangles", "A Stranger at Iftar", "The Will", "Lawyer's Visit", "The Truth", "Eid Morning"] },
  { c: 1, title: "Rickshaw Millionaire", genre: "Comedy", hue: 95, free: 3, price: 10,
    desc: "A rickshaw puller wins the lottery and must hide it from his entire mahalla.",
    eps: ["The Ticket", "Act Normal", "Uncle Suspects", "A Very Expensive Fish", "Fake Boss", "The Matchmaker", "Busted", "Rich Problems"] },
  { c: 2, title: "Revenge at Gulshan", genre: "Revenge", hue: 0, free: 2, price: 25,
    desc: "Ten years after being thrown out, the maid returns as the new owner.",
    eps: ["The Return", "Board Meeting", "The Old Room", "Mother-in-Law", "Leaked", "The Ring", "Fall", "Checkmate"] },
  { c: 2, title: "Midnight at Sadarghat", genre: "Mystery", hue: 260, free: 3, price: 15,
    desc: "Every night a launch leaves Sadarghat with one passenger who never arrives.",
    eps: ["Last Launch", "Cabin 7", "The Boatman", "Fog", "The Missing List", "River Police", "Underneath", "Dawn"] },
];

const PENDING = { c: 0, title: "Cha & Chemistry", genre: "Romance", hue: 140, free: 3, price: 12,
  desc: "Two rival tea-stall owners on the same corner. One shared customer.",
  eps: ["Opening Day", "Price War", "The Regular", "Rain Shelter"] };

const rand = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

async function ensureUser(email, displayName) {
  // createUser fails if the user exists; then look them up.
  const { data, error } = await db.auth.admin.createUser({ email, email_confirm: true, user_metadata: { display_name: displayName } });
  if (data?.user) return data.user.id;
  if (error && !/already|registered|exists/i.test(error.message)) throw error;
  for (let page = 1; page < 50; page++) {
    const { data: list, error: lErr } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (lErr) throw lErr;
    const u = list.users.find((x) => x.email === email);
    if (u) return u.id;
    if (list.users.length < 200) break;
  }
  throw new Error(`Could not find or create ${email}`);
}

async function upsertProfile(id, patch) {
  const { error } = await db.from("profiles").upsert({ id, ...patch });
  if (error) throw error;
}

async function createSeries(def, creatorId, status, publishedDaysAgo) {
  const published = new Date(Date.now() - publishedDaysAgo * 86400000).toISOString();
  const { data: s, error } = await db
    .from("series")
    .insert({
      creator_id: creatorId, title: def.title, description: def.desc, genre: def.genre, accent_hue: def.hue,
      free_episode_count: def.free, status, published_at: status === "approved" ? published : null,
      created_at: published,
    })
    .select("id")
    .single();
  if (error) throw error;
  const episodes = [];
  for (let i = 0; i < def.eps.length; i++) {
    const { data: ep, error: eErr } = await db
      .from("episodes")
      .insert({
        series_id: s.id, number: i + 1, title: def.eps[i], description: "",
        duration_s: rand(70, 180), price_bdt: def.price + (i >= 6 ? 5 : 0),
        status: status === "approved" ? "approved" : "pending",
      })
      .select("id, number, price_bdt")
      .single();
    if (eErr) throw eErr;
    const { error: mErr } = await db.from("episode_media").insert({ episode_id: ep.id, source: "url", ref: CLIPS[(i + def.hue) % CLIPS.length] });
    if (mErr) throw mErr;
    episodes.push(ep);
  }
  return { id: s.id, free: def.free, episodes };
}

async function simulatePurchases(viewerIds, catalogue) {
  let ok = 0, failed = 0;
  for (const viewer of viewerIds) {
    // Each viewer binges 1–3 series, unlocking a run of paid episodes (a realistic funnel).
    const seriesForViewer = [...catalogue].sort(() => Math.random() - 0.5).slice(0, rand(1, 3));
    for (const s of seriesForViewer) {
      const paid = s.episodes.filter((e) => e.number > s.free);
      const depth = rand(0, paid.length);
      let day = rand(1, 29);
      for (const ep of paid.slice(0, depth)) {
        const when = new Date(Date.now() - day * 86400000 - rand(60, 36000) * 1000).toISOString();
        const { data: pay, error } = await db
          .from("payments")
          .insert({ user_id: viewer, episode_id: ep.id, amount_bdt: ep.price_bdt, provider: "demo", provider_payment_id: `DEMO-SEED-${Math.random().toString(36).slice(2, 10).toUpperCase()}` })
          .select("id")
          .single();
        if (error) { if (/duplicate/i.test(error.message)) continue; throw error; }

        if (Math.random() < 0.06) {
          await db.from("payments").update({ status: pick(["failed", "cancelled"]), created_at: when, completed_at: when }).eq("id", pay.id);
          failed++;
          continue;
        }
        const { error: rpcErr } = await db.rpc("confirm_payment", {
          p_payment_id: pay.id,
          p_trx_id: `DTRXSEED${Math.random().toString(36).slice(2, 12).toUpperCase()}`,
          p_amount: ep.price_bdt,
          p_payer: `8801${rand(3, 9)}${String(rand(0, 99999999)).padStart(8, "0")}`,
          p_raw: { simulated: true, seed: true },
        });
        if (rpcErr) { if (/duplicate/i.test(rpcErr.message)) continue; throw rpcErr; }
        // (amount always matches here, so the payment is success)
        // Backdate so charts show a 30-day history.
        await Promise.all([
          db.from("payments").update({ created_at: when, completed_at: when }).eq("id", pay.id),
          db.from("unlocks").update({ created_at: when }).eq("payment_id", pay.id),
          db.from("earnings").update({ created_at: when }).eq("payment_id", pay.id),
        ]);
        ok++;
        day = Math.max(0, day - rand(0, 2)); // binge: next unlock same day or a bit later
      }
    }
  }
  return { ok, failed };
}

async function main() {
  console.log("Seeding Epiearn demo data…");

  const adminId = await ensureUser("admin@epiearn.demo", "Epiearn Admin");
  await upsertProfile(adminId, { email: "admin@epiearn.demo", display_name: "Epiearn Admin", role: "admin", creator_status: "none" });

  const viewerId = await ensureUser("viewer@epiearn.demo", "Demo Viewer");
  await upsertProfile(viewerId, { email: "viewer@epiearn.demo", display_name: "Demo Viewer", role: "viewer" });

  const creatorIds = [];
  for (const c of CREATORS) {
    const id = await ensureUser(c.email, c.name);
    await upsertProfile(id, { email: c.email, display_name: c.name, role: "creator", creator_status: "active", payout_bkash_number: c.bkash });
    creatorIds.push(id);
  }

  // A creator application waiting for approval (prod-style flow in the admin panel).
  const applicantId = await ensureUser("applicant@epiearn.demo", "Sylhet Story House");
  await upsertProfile(applicantId, { email: "applicant@epiearn.demo", display_name: "Sylhet Story House", role: "creator", creator_status: "pending", payout_bkash_number: "8801611000009" });

  const fans = [];
  for (let i = 1; i <= 18; i++) {
    const email = `fan${String(i).padStart(2, "0")}@epiearn.demo`;
    const id = await ensureUser(email, `Fan ${i}`);
    fans.push(id);
  }

  const { count } = await db.from("series").select("id", { count: "exact", head: true }).in("creator_id", creatorIds);
  let catalogue = [];
  if (count && !force) {
    console.log(`Already seeded (${count} series). Use --force to add another round of purchases.`);
    return;
  }
  if (!count) {
    for (let i = 0; i < SERIES.length; i++) {
      catalogue.push(await createSeries(SERIES[i], creatorIds[SERIES[i].c], "approved", 30 - i * 4));
      console.log(`  ✓ ${SERIES[i].title}`);
    }
    await createSeries(PENDING, creatorIds[PENDING.c], "pending", 0);
    console.log(`  ✓ ${PENDING.title} (pending review)`);
  } else {
    const { data: s } = await db.from("series").select("id, free_episode_count, episodes (id, number, price_bdt)").eq("status", "approved").in("creator_id", creatorIds);
    catalogue = s.map((x) => ({ id: x.id, free: x.free_episode_count, episodes: x.episodes }));
  }

  const { ok, failed } = await simulatePurchases(fans, catalogue);
  console.log(`  ✓ ${ok} simulated unlocks (+${failed} failed/cancelled)`);

  // One historical payout so the payouts screen isn't empty.
  const { data: earned } = await db.from("earnings").select("creator_amount_bdt").eq("creator_id", creatorIds[1]);
  const total = (earned ?? []).reduce((a, r) => a + Number(r.creator_amount_bdt), 0);
  if (total > 0) {
    await db.from("payouts").insert({
      creator_id: creatorIds[1], amount_bdt: Math.floor(total / 2), reference: "DEMOPAYOUT01",
      note: "First payout (demo)", created_by: adminId, paid_at: new Date(Date.now() - 7 * 86400000).toISOString(),
    });
    console.log("  ✓ sample payout");
  }

  console.log("\nDone. Demo accounts (sign in with the on-screen code):");
  console.log("  admin@epiearn.demo · creator@epiearn.demo · viewer@epiearn.demo");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
