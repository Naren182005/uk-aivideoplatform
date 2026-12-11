// Adds a large, realistic catalogue on top of scripts/seed.mjs:
//   ~10 more studios, ~26 more series (10–16 episodes each), ~200 viewers,
//   90 days of unlocks (payments → unlocks → earnings at the current split),
//   likes, My List saves, watch progress, payouts and a few review-queue items.
//
//   node --env-file=.env.local scripts/seed-catalogue.mjs
//
// Additive and safe to re-run: series are matched by title, users by email.
// Uses the service-role key. Demo databases only.
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
if ((process.env.APP_MODE ?? "demo") !== "demo") throw new Error("Refusing to seed: APP_MODE is not 'demo'.");
const db = createClient(url, key, { auth: { persistSession: false } });

const DAY = 86400000;
const rand = (a, b) => Math.floor(a + Math.random() * (b - a + 1));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const shuffle = (arr) => [...arr].sort(() => Math.random() - 0.5);
const chunk = (arr, n) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));
const iso = (msAgo) => new Date(Date.now() - msAgo).toISOString();

async function pool(items, n, fn) {
  const out = [];
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); }
  }));
  return out;
}
async function insertAll(table, rows, opts = {}) {
  for (const part of chunk(rows, 500)) {
    const { error } = opts.upsert ? await db.from(table).upsert(part, { onConflict: opts.upsert, ignoreDuplicates: true }) : await db.from(table).insert(part);
    if (error) throw new Error(`${table}: ${error.message}`);
  }
}

const CLIPS = [
  "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
  "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
  "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/friday.mp4",
  "https://test-streams.mux.dev/tos_ismc/main.m3u8",
  "https://storage.googleapis.com/shaka-demo-assets/angel-one-hls/hls.m3u8",
];

// ── Studios ───────────────────────────────────────────────────────────
const STUDIOS = [
  { email: "nodi@epiearn.demo", name: "Nodi Films" },
  { email: "lalbagh@epiearn.demo", name: "Lalbagh Story Co." },
  { email: "kawran@epiearn.demo", name: "Kawran Bazar Collective" },
  { email: "sundarban@epiearn.demo", name: "Sundarban Studios" },
  { email: "rajshahi@epiearn.demo", name: "Silk City Pictures" },
  { email: "khulna@epiearn.demo", name: "Rupsha Reels" },
  { email: "cox@epiearn.demo", name: "Long Beach Media" },
  { email: "mirpur@epiearn.demo", name: "Mirpur 10 Productions" },
  { email: "dhanmondi@epiearn.demo", name: "Lake Road Films" },
  { email: "barishal@epiearn.demo", name: "Kirtankhola Creative" },
];

// ── Series ────────────────────────────────────────────────────────────
const S = (c, title, genre, hue, free, price, n, desc, eps = []) => ({ c, title, genre, hue, free, price, n, desc, eps });
const CATALOGUE = [
  S(0, "Bride on the Night Train", "Romance", 330, 3, 15, 14, "She ran from her own wedding. He's the ticket checker who won't let her off at the next station.", ["Platform 3", "No Ticket", "The Sleeper Coach"]),
  S(0, "Ilish Season", "Family", 190, 3, 10, 12, "Three brothers, one fishing trawler, and a debt their late father never told them about.", ["The Funeral Catch", "Mahajan's Ledger"]),
  S(1, "The Nawab's Last Heir", "Historical", 40, 2, 20, 16, "A food-delivery rider learns he is the last heir to a crumbling Old Dhaka palace, and so do his cousins.", ["Delivery to Ahsan Manzil", "The Deed", "Cousins"]),
  S(1, "Begum Bazaar", "Drama", 15, 3, 15, 12, "A widow takes over her husband's spice shop and the market that tried to bury it.", ["Cardamom", "Shutters Down"]),
  S(2, "Startup Bhai", "Comedy", 110, 3, 10, 14, "Two jobless friends pitch an app for finding lost cows. An investor actually says yes.", ["Pitch Deck", "Series A for Cows"]),
  S(2, "Office Affair at Motijheel", "Romance", 355, 3, 15, 14, "Rival bank officers forced to share one desk, one deadline and, eventually, one umbrella.", ["Same Desk", "The Audit"]),
  S(3, "Mangrove", "Thriller", 150, 2, 20, 12, "A forest ranger finds a speedboat full of money and no crew in the heart of the Sundarbans.", ["Low Tide", "Tiger Tracks", "The Smuggler's Map"]),
  S(3, "Honey Hunters", "Action", 60, 3, 15, 10, "Every spring the mawalis enter the forest. This year one of them is hunting something else.", ["First Hive", "Bonbibi's Warning"]),
  S(4, "Mango Orchard Murders", "Mystery", 75, 3, 15, 12, "Every summer, one body. Every summer, the same orchard. A young SI from Dhaka gets the case.", ["Ripe", "The Third Summer"]),
  S(4, "Silk & Scandal", "Drama", 300, 3, 15, 12, "Rajshahi's most famous silk house hides its most famous secret under the loom.", ["The Loom Room", "Wedding Order"]),
  S(5, "The Ghost of Khan Jahan", "Horror", 270, 3, 15, 10, "Students on a heritage trip spend one night too many near the Sixty Dome Mosque ruins.", ["Field Trip", "The Sixty-First Dome"]),
  S(5, "Shrimp King", "Revenge", 10, 2, 20, 14, "Cheated out of his father's gher, a farmhand builds an empire to take it back.", ["The Gher", "Salt Water"]),
  S(6, "Sunset at Laboni Point", "Romance", 20, 3, 10, 12, "A tour guide and a stranded tourist have one week, one beach and one secret each.", ["Low Season", "Marine Drive"]),
  S(6, "The Lifeguard", "Thriller", 185, 2, 20, 12, "He's saved a hundred swimmers. Tonight someone wants him to let one drown.", ["Red Flag", "Rip Current"]),
  S(7, "Cricket Para", "Comedy", 125, 3, 10, 14, "A neighbourhood tape-ball team bets their only field on one match against the builder's XI.", ["Tape Ball", "The Builder's XI"]),
  S(7, "Garments Girl", "Drama", 320, 3, 10, 16, "From the sewing floor to the boardroom: Shirin's ten-year war with the factory that nearly killed her.", ["Line 7", "Fire Drill", "Union"]),
  S(8, "Dhanmondi Lake Diaries", "Romance", 210, 3, 15, 12, "Every morning walk, the same bench, the same stranger, and a notebook someone keeps leaving behind.", ["The Bench", "Page One"]),
  S(8, "Influencer", "Thriller", 285, 2, 20, 12, "Two million followers. One stalker who knows what she deleted.", ["Going Live", "Deleted"]),
  S(9, "River of No Return", "Mystery", 200, 3, 15, 12, "A launch capsizes off Barishal. One survivor swears she was pushed.", ["Overboard", "The Manifest"]),
  S(9, "Guava Garden Wedding", "Family", 85, 3, 10, 10, "Two families, three days of wedding, and a guava garden both sides claim to own.", ["Gaye Holud", "Boundary Wall"]),
  S(0, "My Husband's Second Phone", "Revenge", 345, 2, 20, 14, "A missed call. A second SIM. A wife who decides not to cry but to plan.", ["Silent Mode", "The SIM"]),
  S(2, "Hostel Room 302", "Horror", 240, 3, 10, 10, "Every batch that gets Room 302 loses one student before finals.", ["Allotment", "Night Before Exams"]),
  S(4, "Padma Bridge", "Action", 220, 2, 20, 12, "An engineer, a rigged span, and four hours before the president's convoy crosses.", ["Span 41", "Inspection"]),
  S(6, "Chef of Chawkbazar", "Comedy", 30, 3, 10, 12, "A failed MasterChef contestant takes over his grandfather's iftar stall. The neighbours are not impressed.", ["Iftar Rush", "Shahi Jilapi"]),
  S(8, "The Tutor", "Drama", 260, 3, 15, 12, "A struggling university student tutors a rich family's son and slowly learns why the last tutor left.", ["Interview", "Lessons"]),
  S(9, "Monsoon Hearts", "Romance", 175, 3, 10, 12, "Stuck together in a flooded village, a city doctor and a schoolteacher argue about everything but the rain.", ["Waterlogged", "Boat Clinic"]),
];
const PENDING = [
  S(3, "Tea Garden Ghosts", "Horror", 130, 3, 15, 6, "A new manager at a Sylhet tea estate hears singing from the abandoned labour lines."),
  S(7, "Bus Stop Romance", "Romance", 5, 3, 10, 6, "Two commuters, the 6:40 bus, and a running argument about whose seat it is."),
];

const COMMON_EPS = [
  "The Offer", "Midnight Call", "Lies", "The Photograph", "Rain", "No Way Back", "Confession", "The Deal", "Betrayed",
  "The Key", "Footsteps", "One Condition", "Second Chance", "Too Late", "Face to Face", "The Envelope", "Hospital",
  "The Engagement", "Run", "Found Out", "Last Warning", "The Witness", "Blood Money", "Truth", "Home", "Goodbye",
  "Unmasked", "The Promise", "Ambush", "Reunion", "Fire", "Eid Night", "The Letter", "Storm", "Caught on Camera",
];
const FINALES = ["Finale", "The End of It", "Full Circle", "Dawn", "Everything Ends"];
function episodeTitles(def) {
  const head = def.eps;
  const rest = shuffle(COMMON_EPS.filter((t) => !head.includes(t))).slice(0, def.n - head.length - 1);
  return [...head, ...rest, pick(FINALES)];
}
const BLURBS = [
  "Nothing is what it seemed last episode.", "A secret surfaces at the worst possible moment.", "Someone is lying, and it isn't who you think.",
  "One decision changes everything.", "An old enemy comes back.", "The plan falls apart.", "Love gets complicated.",
  "A door opens that should have stayed closed.", "The truth costs more than anyone expected.", "There's no going back now.",
];

// ── Viewers ───────────────────────────────────────────────────────────
const FIRST = ["Nusrat", "Tanvir", "Farhana", "Rakib", "Sadia", "Arif", "Mim", "Shakil", "Tasnim", "Imran", "Jannat", "Rafi", "Sumaiya",
  "Fahim", "Nabila", "Sabbir", "Ayesha", "Mehedi", "Riya", "Hasan", "Lamia", "Sajid", "Tania", "Nayeem", "Shirin", "Rashed", "Puja",
  "Arnob", "Mitu", "Zahid", "Anika", "Kamrul", "Ruma", "Asif", "Moushumi", "Joy", "Tahmina", "Sohel", "Bristy", "Rasel", "Ishrat",
  "Shuvo", "Faria", "Mahin", "Priya", "Tamim", "Sharmin", "Nafis", "Rupa", "Sakib"];
const LAST = ["Rahman", "Hossain", "Ahmed", "Islam", "Chowdhury", "Akter", "Khan", "Sarker", "Das", "Hasan", "Uddin", "Begum", "Miah",
  "Talukder", "Roy", "Sultana", "Karim", "Bhuiyan", "Siddique", "Paul", "Haque", "Mollah", "Biswas", "Kabir", "Alam"];
const VIEWER_COUNT = 200;

async function ensureUser(email, displayName) {
  const { data, error } = await db.auth.admin.createUser({ email, email_confirm: true, user_metadata: { display_name: displayName } });
  if (data?.user) return data.user.id;
  if (error && !/already|registered|exists/i.test(error.message)) throw error;
  const { data: p } = await db.from("profiles").select("id").eq("email", email).maybeSingle();
  if (p) return p.id;
  throw new Error(`Could not find or create ${email}`);
}

async function main() {
  console.log("Seeding the large catalogue…");
  const { data: settings } = await db.from("settings").select("revenue_share_pct").eq("id", 1).single();
  const share = Number(settings.revenue_share_pct);
  const { data: adminRow } = await db.from("profiles").select("id").eq("role", "admin").limit(1).single();

  // Make the original demo accounts read like real people.
  await db.from("profiles").update({ display_name: "Nusrat Jahan" }).eq("email", "viewer@epiearn.demo");
  await db.from("profiles").update({ display_name: "Epiearn Team" }).eq("email", "admin@epiearn.demo");
  for (let i = 1; i <= 18; i++) {
    await db.from("profiles").update({ display_name: `${pick(FIRST)} ${pick(LAST)}` }).eq("email", `fan${String(i).padStart(2, "0")}@epiearn.demo`);
  }

  // Studios
  const studioIds = await pool(STUDIOS, 5, async (s, i) => {
    const id = await ensureUser(s.email, s.name);
    await db.from("profiles").update({
      display_name: s.name, role: "creator", creator_status: "active",
      payout_bkash_number: `88017${String(20000000 + i * 1111111).slice(0, 8)}`,
      created_at: iso(rand(100, 140) * DAY),
    }).eq("id", id);
    return id;
  });
  console.log(`  ✓ ${studioIds.length} studios`);

  // Viewers
  const viewers = Array.from({ length: VIEWER_COUNT }, (_, i) => {
    const f = FIRST[i % FIRST.length], l = LAST[(i * 7) % LAST.length];
    return { email: `${f}.${l}${i}@viewers.epiearn.demo`.toLowerCase(), name: `${f} ${l}` };
  });
  const viewerIds = await pool(viewers, 8, async (v) => {
    const id = await ensureUser(v.email, v.name);
    await db.from("profiles").update({ display_name: v.name, created_at: iso(rand(1, 120) * DAY) }).eq("id", id);
    return id;
  });
  console.log(`  ✓ ${viewerIds.length} viewers`);

  // Series + episodes
  const { data: existing } = await db.from("series").select("title");
  const have = new Set((existing ?? []).map((r) => r.title));
  let made = 0;
  for (const [list, status] of [[CATALOGUE, "approved"], [PENDING, "pending"]]) {
    for (let k = 0; k < list.length; k++) {
      const def = list[k];
      if (have.has(def.title)) continue;
      const age = status === "approved" ? rand(2, 85) : rand(0, 2);
      const { data: s, error } = await db.from("series").insert({
        creator_id: studioIds[def.c], title: def.title, description: def.desc, genre: def.genre, accent_hue: def.hue,
        free_episode_count: def.free, status, published_at: status === "approved" ? iso(age * DAY) : null, created_at: iso((age + 3) * DAY),
      }).select("id").single();
      if (error) throw error;
      const titles = episodeTitles(def);
      const eps = titles.map((t, i) => ({
        series_id: s.id, number: i + 1, title: t, description: pick(BLURBS), duration_s: rand(65, 190),
        price_bdt: def.price + (i >= 8 ? 5 : 0), status: status === "approved" ? "approved" : "pending", created_at: iso((age + 3) * DAY),
      }));
      const { data: epRows, error: eErr } = await db.from("episodes").insert(eps).select("id, number");
      if (eErr) throw eErr;
      await insertAll("episode_media", epRows.map((e) => ({ episode_id: e.id, source: "url", ref: CLIPS[(e.number + def.hue) % CLIPS.length] })));
      made++;
    }
  }
  console.log(`  ✓ ${made} new series`);

  // Whole approved catalogue (old + new) for activity
  const { data: cat } = await db.from("series")
    .select("id, creator_id, free_episode_count, published_at, episodes (id, number, price_bdt, duration_s)")
    .eq("status", "approved");
  const catalogue = cat.map((s) => ({ ...s, episodes: s.episodes.sort((a, b) => a.number - b.number), ageDays: Math.max(1, (Date.now() - new Date(s.published_at).getTime()) / DAY) }));
  // Popularity skew: a few hits, a long tail.
  const weights = catalogue.map(() => Math.pow(Math.random(), 2) * 10 + 0.5);
  const weighted = () => { let r = Math.random() * weights.reduce((a, b) => a + b, 0); for (let i = 0; i < weights.length; i++) { r -= weights[i]; if (r <= 0) return catalogue[i]; } return catalogue[0]; };

  const { data: ownedUnlocks } = await db.from("unlocks").select("user_id, episode_id");
  const unlocked = new Set((ownedUnlocks ?? []).map((u) => `${u.user_id}:${u.episode_id}`));
  const payments = [], unlocks = [], earnings = [], likes = [], saves = [], progress = [];
  const likeKeys = new Set(), saveKeys = new Set(), progKeys = new Set();

  for (const uid of viewerIds) {
    const watchCount = rand(1, 6);
    const seen = new Set();
    for (let w = 0; w < watchCount; w++) {
      const s = weighted();
      if (seen.has(s.id)) continue;
      seen.add(s.id);
      // When did this viewer start? within the series' lifetime, skewed recent.
      let t = Math.min(s.ageDays, 90) * Math.pow(Math.random(), 1.6) * DAY;
      const watchedTo = Math.random() < 0.35 ? s.free_episode_count : rand(s.free_episode_count, s.episodes.length);
      for (const ep of s.episodes.slice(0, watchedTo)) {
        const k = `${uid}:${ep.id}`;
        const at = Math.max(60_000, t);
        if (ep.number > s.free_episode_count && !unlocked.has(k)) {
          const pid = crypto.randomUUID();
          const fail = Math.random() < 0.05;
          const status = fail ? pick(["failed", "cancelled"]) : "success";
          payments.push({
            id: pid, user_id: uid, episode_id: ep.id, amount_bdt: ep.price_bdt, provider: "demo", status,
            provider_payment_id: `DEMO-${Math.random().toString(36).slice(2, 10).toUpperCase()}`,
            provider_trx_id: fail ? null : `D${Math.random().toString(36).slice(2, 12).toUpperCase()}`,
            payer_account: fail ? null : `8801${rand(3, 9)}${String(rand(0, 99999999)).padStart(8, "0")}`,
            raw: { simulated: true, seed: true }, created_at: iso(at), completed_at: iso(at - 20_000),
          });
          if (fail) break; // they stopped here
          unlocked.add(k);
          unlocks.push({ user_id: uid, episode_id: ep.id, payment_id: pid, created_at: iso(at - 20_000) });
          const creatorAmt = Math.round(ep.price_bdt * share) / 100;
          earnings.push({ creator_id: s.creator_id, payment_id: pid, episode_id: ep.id, gross_bdt: ep.price_bdt, share_pct: share, creator_amount_bdt: creatorAmt, platform_amount_bdt: ep.price_bdt - creatorAmt, created_at: iso(at - 20_000) });
        }
        if (!progKeys.has(k)) {
          progKeys.add(k);
          const dur = ep.duration_s ?? 120;
          const last = ep.number === watchedTo;
          progress.push({ user_id: uid, episode_id: ep.id, series_id: s.id, position_s: last && Math.random() < 0.6 ? rand(5, dur - 10) : 0, duration_s: dur, completed: !(last && Math.random() < 0.6), updated_at: iso(at) });
        }
        if (Math.random() < 0.22 && !likeKeys.has(k)) { likeKeys.add(k); likes.push({ user_id: uid, episode_id: ep.id, created_at: iso(at) }); }
        t = Math.max(60_000, t - rand(2, 40) * 60_000 - (Math.random() < 0.2 ? rand(1, 3) * DAY : 0));
      }
      if (Math.random() < 0.4) { const k = `${uid}:${s.id}`; if (!saveKeys.has(k)) { saveKeys.add(k); saves.push({ user_id: uid, series_id: s.id, created_at: iso(t) }); } }
    }
  }

  await insertAll("payments", payments);
  await insertAll("unlocks", unlocks, { upsert: "user_id,episode_id" });
  await insertAll("earnings", earnings);
  await insertAll("watch_progress", progress, { upsert: "user_id,episode_id" });
  await insertAll("episode_likes", likes, { upsert: "user_id,episode_id" });
  await insertAll("saved_series", saves, { upsert: "user_id,series_id" });
  console.log(`  ✓ ${payments.length} payments (${unlocks.length} unlocks), ${likes.length} likes, ${saves.length} saves, ${progress.length} progress rows`);

  // Payouts: pay most studios part of what they've earned, on a few past dates.
  const { data: earned } = await db.from("earnings").select("creator_id, creator_amount_bdt");
  const totals = new Map();
  for (const r of earned ?? []) totals.set(r.creator_id, (totals.get(r.creator_id) ?? 0) + Number(r.creator_amount_bdt));
  const { data: paidRows } = await db.from("payouts").select("creator_id, amount_bdt");
  for (const r of paidRows ?? []) totals.set(r.creator_id, (totals.get(r.creator_id) ?? 0) - Number(r.amount_bdt));
  const payouts = [];
  for (const [cid, due] of totals) {
    if (due < 500 || Math.random() < 0.25) continue;
    const parts = rand(1, 3);
    for (let p = 0; p < parts; p++) {
      payouts.push({ creator_id: cid, amount_bdt: Math.floor((due * 0.7) / parts), reference: `BKP${Math.random().toString(36).slice(2, 10).toUpperCase()}`, note: `Monthly payout`, created_by: adminRow.id, paid_at: iso((p * 30 + rand(3, 10)) * DAY) });
    }
  }
  if (payouts.length) await insertAll("payouts", payouts);
  console.log(`  ✓ ${payouts.length} payouts`);

  // A couple of creator applications waiting in the admin queue.
  for (const [email, name] of [["bogura@epiearn.demo", "Mohasthan Motion"], ["sylhet2@epiearn.demo", "Surma Short Films"]]) {
    const id = await ensureUser(email, name);
    await db.from("profiles").update({ display_name: name, role: "creator", creator_status: "pending", payout_bkash_number: `88019${rand(10000000, 99999999)}` }).eq("id", id);
  }
  console.log("  ✓ creator applications\nDone.");
}

main().catch((e) => { console.error(e); process.exit(1); });
