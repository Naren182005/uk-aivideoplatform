import Link from "next/link";
import type { Metadata } from "next";
import { Plus } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { adminClient } from "@/lib/supabase/admin";
import { formatINR } from "@/lib/format";
import { bucketDaily } from "@/lib/chart";
import { DailyBars } from "@/components/daily-bars";
import { Poster } from "@/components/poster";
import { ButtonLink, Card, EmptyState, PageHeader, Stat, StatusBadge } from "@/components/ui";
import { OnboardingForm } from "./onboarding-form";
import type { Earning, Episode, Payout, Series } from "@/lib/types";

export const metadata: Metadata = { title: "Creator studio" };
export const dynamic = "force-dynamic";

export default async function CreatorPage() {
  const user = await requireUser("/creator");
  const isCreator = user.role === "admin" || (user.role === "creator" && user.creator_status !== "suspended");

  if (!isCreator) {
    return (
      <div className="mx-auto max-w-xl px-4 py-14">
        <PageHeader eyebrow="Creator studio" title={user.creator_status === "suspended" ? "Account suspended" : "Start earning"} />
        {user.creator_status === "suspended" ? (
          <Card className="p-6 text-muted">Your creator account is suspended. Contact the Epiearn team.</Card>
        ) : (
          <OnboardingForm defaultName={user.display_name ?? ""} />
        )}
      </div>
    );
  }

  const db = adminClient();
  const [{ data: series }, { data: earnings }, { data: payouts }, { data: settings }] = await Promise.all([
    db.from("series").select("*").eq("creator_id", user.id).order("created_at", { ascending: false }),
    db.from("earnings").select("*").eq("creator_id", user.id).order("created_at", { ascending: false }),
    db.from("payouts").select("*").eq("creator_id", user.id).order("paid_at", { ascending: false }),
    db.from("settings").select("revenue_share_pct").eq("id", 1).single(),
  ]);
  const seriesRows = (series ?? []) as Series[];
  const earnRows = (earnings ?? []) as Earning[];
  const payoutRows = (payouts ?? []) as Payout[];

  const { data: episodes } = seriesRows.length
    ? await db.from("episodes").select("id, series_id, number, title, price_bdt, status").in("series_id", seriesRows.map((s) => s.id))
    : { data: [] };
  const epRows = (episodes ?? []) as Pick<Episode, "id" | "series_id" | "number" | "title" | "price_bdt" | "status">[];

  const gross = earnRows.reduce((a, e) => a + Number(e.gross_bdt), 0);
  const earned = earnRows.reduce((a, e) => a + Number(e.creator_amount_bdt), 0);
  const paid = payoutRows.reduce((a, p) => a + Number(p.amount_bdt), 0);
  const share = Number((settings as { revenue_share_pct: number } | null)?.revenue_share_pct ?? 60);
  const daily = bucketDaily(earnRows, (e) => e.created_at, () => 1);

  // Per-episode breakdown (top earners first)
  const byEp = new Map<string, { unlocks: number; earned: number }>();
  for (const e of earnRows) {
    const cur = byEp.get(e.episode_id) ?? { unlocks: 0, earned: 0 };
    cur.unlocks += 1;
    cur.earned += Number(e.creator_amount_bdt);
    byEp.set(e.episode_id, cur);
  }
  const seriesTitle = new Map(seriesRows.map((s) => [s.id, s.title]));
  const epTable = epRows
    .map((ep) => ({ ...ep, seriesTitle: seriesTitle.get(ep.series_id) ?? "", ...(byEp.get(ep.id) ?? { unlocks: 0, earned: 0 }) }))
    .filter((r) => r.unlocks > 0)
    .sort((a, b) => b.earned - a.earned)
    .slice(0, 10);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 md:px-8 md:py-14">
      <PageHeader eyebrow="Creator studio" title="Hi," accent={user.display_name ?? "creator"}>
        <ButtonLink href="/creator/series/new" variant="teal">
          <Plus className="h-4 w-4" /> New series
        </ButtonLink>
      </PageHeader>

      {user.role === "creator" && user.creator_status === "pending" && (
        <Card className="mb-6 border-gold/40 bg-gold/5 p-4 text-sm">
          <span className="font-semibold text-gold">Waiting for admin approval:</span> You can create series and upload episodes now. Once you submit them for review, they will go live after an admin approves them.
        </Card>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Total unlocks" value={earnRows.length.toLocaleString()} />
        <Stat label="Unlock revenue" value={formatINR(gross)} sub="What viewers paid" />
        <Stat label={`Your share (${share}%)`} value={formatINR(earned)} tone="teal" />
        <Stat label="Balance due" value={formatINR(earned - paid)} tone="gold" sub={`${formatINR(paid)} paid out so far`} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[2fr_1fr]">
        <Card className="p-5">
          <p className="text-sm font-semibold">Unlocks per day</p>
          <p className="mb-3 text-xs text-muted">Last 30 days</p>
          <DailyBars data={daily} valueLabel="Unlocks" />
        </Card>
        <Card className="p-5">
          <p className="mb-3 text-sm font-semibold">Recent payouts</p>
          {payoutRows.length === 0 ? (
            <p className="text-sm text-muted">No payouts yet. Epiearn pays your balance to your UPI / mobile ({user.payout_bkash_number ?? "not set"}).</p>
          ) : (
            <ul className="divide-y divide-line text-sm">
              {payoutRows.slice(0, 6).map((p) => (
                <li key={p.id} className="flex justify-between py-2">
                  <span className="text-muted">{new Date(p.paid_at).toLocaleDateString("en-GB")}</span>
                  <span className="font-semibold text-teal">{formatINR(p.amount_bdt)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <h2 className="display mb-4 mt-12 text-3xl">Your series</h2>
      {seriesRows.length === 0 ? (
        <EmptyState title="No series yet">
          <p className="text-sm text-muted">Create a series, add episodes, and submit it for review.</p>
          <ButtonLink href="/creator/series/new" variant="teal">Create your first series</ButtonLink>
        </EmptyState>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5">
          {seriesRows.map((s) => (
            <Link key={s.id} href={`/creator/series/${s.id}`} className="group">
              <Poster title={s.title} hue={s.accent_hue} coverUrl={s.cover_url} genre={s.genre} size="sm" className="transition group-hover:ring-2 group-hover:ring-teal" />
              <div className="mt-2 flex items-center justify-between gap-2">
                <p className="truncate text-sm font-semibold">{s.title}</p>
                <StatusBadge status={s.status} />
              </div>
              <p className="text-xs text-muted">{epRows.filter((e) => e.series_id === s.id).length} episodes</p>
            </Link>
          ))}
        </div>
      )}

      {epTable.length > 0 && (
        <>
          <h2 className="display mb-4 mt-12 text-3xl">Top episodes</h2>
          <div className="overflow-x-auto rounded-2xl border border-line">
            <table className="w-full text-sm">
              <thead className="bg-surface text-left text-xs uppercase tracking-wider text-muted">
                <tr><th className="px-4 py-3">Episode</th><th className="px-4 py-3 text-right">Price</th><th className="px-4 py-3 text-right">Unlocks</th><th className="px-4 py-3 text-right">You earned</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {epTable.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3">{r.seriesTitle} · <span className="text-muted">Ep {r.number}</span> {r.title}</td>
                    <td className="px-4 py-3 text-right">{formatINR(r.price_bdt)}</td>
                    <td className="px-4 py-3 text-right">{r.unlocks}</td>
                    <td className="px-4 py-3 text-right font-semibold text-teal">{formatINR(r.earned)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
