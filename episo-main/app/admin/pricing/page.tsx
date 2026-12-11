import type { Metadata } from "next";
import { adminClient } from "@/lib/supabase/admin";
import { formatINR } from "@/lib/format";
import { PageHeader, Stat } from "@/components/ui";
import { PricingTable, type PricingEpisodeRow } from "./pricing-table";

export const metadata: Metadata = { title: "Pricing & performance" };
export const dynamic = "force-dynamic";

function scorePerformance(m: { views: number; completed: number; likes: number; unlocks: number; currentPrice: number }): {
  tier: PricingEpisodeRow["tier"];
  suggestedPrice: number;
} {
  const completionRate = m.views > 0 ? m.completed / m.views : 0;
  const score = m.unlocks * 3 + m.likes * 1.5 + m.views * 0.5 + completionRate * 20;

  if (m.views < 5 && m.unlocks === 0 && m.likes < 2) {
    return { tier: "New", suggestedPrice: Math.max(5, Math.min(m.currentPrice, 15)) };
  }
  if (score >= 45 || m.unlocks >= 10) {
    return { tier: "Hit", suggestedPrice: Math.max(m.currentPrice, 25) };
  }
  if (score >= 18 || m.unlocks >= 3) {
    return { tier: "Strong", suggestedPrice: 20 };
  }
  return { tier: "Steady", suggestedPrice: 12 };
}

export default async function AdminPricingPage() {
  const db = adminClient();
  const [{ data: episodes }, { data: progress }, { data: likes }, { data: earnings }] = await Promise.all([
    db
      .from("episodes")
      .select("id, series_id, number, title, price_bdt, status, series:series_id (id, title, free_episode_count, creator_id, profiles:creator_id (display_name, email))")
      .order("created_at", { ascending: false }),
    db.from("watch_progress").select("episode_id, completed"),
    db.from("episode_likes").select("episode_id"),
    db.from("earnings").select("episode_id, gross_bdt"),
  ]);

  const viewMap = new Map<string, { views: number; completed: number }>();
  for (const p of (progress ?? []) as { episode_id: string; completed: boolean }[]) {
    const cur = viewMap.get(p.episode_id) ?? { views: 0, completed: 0 };
    cur.views += 1;
    if (p.completed) cur.completed += 1;
    viewMap.set(p.episode_id, cur);
  }

  const likeMap = new Map<string, number>();
  for (const l of (likes ?? []) as { episode_id: string }[]) {
    likeMap.set(l.episode_id, (likeMap.get(l.episode_id) ?? 0) + 1);
  }

  const earnMap = new Map<string, { unlocks: number; revenue: number }>();
  for (const e of (earnings ?? []) as { episode_id: string; gross_bdt: number }[]) {
    const cur = earnMap.get(e.episode_id) ?? { unlocks: 0, revenue: 0 };
    cur.unlocks += 1;
    cur.revenue += Number(e.gross_bdt);
    earnMap.set(e.episode_id, cur);
  }

  const seriesMap = new Map<string, string>();
  const rows: PricingEpisodeRow[] = ((episodes ?? []) as unknown as {
    id: string;
    series_id: string;
    number: number;
    title: string;
    price_bdt: number;
    status: string;
    series: {
      id: string;
      title: string;
      free_episode_count: number;
      creator_id: string;
      profiles: { display_name: string | null; email: string | null } | null;
    } | null;
  }[]).map((ep) => {
    const s = ep.series;
    if (s) seriesMap.set(s.id, s.title);
    const v = viewMap.get(ep.id) ?? { views: 0, completed: 0 };
    const likesCount = likeMap.get(ep.id) ?? 0;
    const earn = earnMap.get(ep.id) ?? { unlocks: 0, revenue: 0 };
    const { tier, suggestedPrice } = scorePerformance({
      views: v.views,
      completed: v.completed,
      likes: likesCount,
      unlocks: earn.unlocks,
      currentPrice: ep.price_bdt,
    });

    return {
      id: ep.id,
      seriesId: ep.series_id,
      seriesTitle: s?.title ?? "Untitled series",
      creatorName: s?.profiles?.display_name ?? s?.profiles?.email ?? "Creator",
      number: ep.number,
      title: ep.title,
      priceBdt: ep.price_bdt,
      status: ep.status,
      isFree: ep.number <= (s?.free_episode_count ?? 0),
      views: v.views,
      completed: v.completed,
      likes: likesCount,
      unlocks: earn.unlocks,
      revenue: earn.revenue,
      suggestedPrice,
      tier,
    };
  });

  const paidRows = rows.filter((r) => !r.isFree);
  const avgPrice = paidRows.length ? Math.round(paidRows.reduce((a, r) => a + r.priceBdt, 0) / paidRows.length) : 0;
  const totalRevenue = rows.reduce((a, r) => a + r.revenue, 0);
  const hitCount = paidRows.filter((r) => r.tier === "Hit" || r.tier === "Strong").length;
  const seriesList = [...seriesMap.entries()].map(([id, title]) => ({ id, title })).sort((a, b) => a.title.localeCompare(b.title));

  return (
    <div>
      <PageHeader
        eyebrow="Admin"
        title="Pricing & performance"
      />
      <p className="mb-6 max-w-2xl text-sm text-muted">
        Track views, completion, likes, and unlocks per episode, then set the unlock price (₹) based on each video&apos;s performance.
      </p>

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Paid episodes" value={paidRows.length.toLocaleString()} sub={`${rows.length - paidRows.length} free episodes`} />
        <Stat label="Average price" value={formatINR(avgPrice)} />
        <Stat label="Top performers" value={hitCount.toLocaleString()} tone="ember" sub="Hit & Strong tiers" />
        <Stat label="Total unlock revenue" value={formatINR(totalRevenue)} tone="teal" />
      </div>

      <PricingTable rows={rows} seriesList={seriesList} />
    </div>
  );
}
