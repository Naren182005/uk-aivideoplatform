import type { Metadata } from "next";
import { adminClient } from "@/lib/supabase/admin";
import { formatINR, formatDate, formatDuration } from "@/lib/format";
import { Poster } from "@/components/poster";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { ReviewActions, EpisodePreview, EpisodePriceInput } from "./review-actions";
import type { Episode, Series } from "@/lib/types";

export const metadata: Metadata = { title: "Review queue" };
export const dynamic = "force-dynamic";

export default async function ReviewPage() {
  const db = adminClient();
  const [{ data: pendingSeries }, { data: pendingEps }] = await Promise.all([
    db.from("series").select("*").eq("status", "pending").order("created_at"),
    db.from("episodes").select("*, series!inner (id, title, status, accent_hue, creator_id)").eq("status", "pending").eq("series.status", "approved").order("created_at"),
  ]);
  const seriesRows = (pendingSeries ?? []) as Series[];
  const epRows = (pendingEps ?? []) as (Episode & { series: { id: string; title: string; accent_hue: number; creator_id: string } })[];

  const creatorIds = [...new Set([...seriesRows.map((s) => s.creator_id), ...epRows.map((e) => e.series.creator_id)])];
  const [{ data: creators }, { data: seriesEps }] = await Promise.all([
    creatorIds.length ? db.from("profiles").select("id, display_name, email").in("id", creatorIds) : Promise.resolve({ data: [] }),
    seriesRows.length ? db.from("episodes").select("*").in("series_id", seriesRows.map((s) => s.id)).order("number") : Promise.resolve({ data: [] }),
  ]);
  const name = new Map(((creators ?? []) as { id: string; display_name: string | null; email: string | null }[]).map((c) => [c.id, c.display_name ?? c.email ?? "Creator"]));
  const epsBySeries = new Map<string, Episode[]>();
  for (const e of (seriesEps ?? []) as Episode[]) epsBySeries.set(e.series_id, [...(epsBySeries.get(e.series_id) ?? []), e]);

  return (
    <div>
      <PageHeader eyebrow="Admin" title="Review queue" />
      {seriesRows.length === 0 && epRows.length === 0 && <EmptyState title="All caught up"><p className="text-sm text-muted">Nothing waiting for review.</p></EmptyState>}

      {seriesRows.length > 0 && <h2 className="display mb-3 text-3xl">New series</h2>}
      <div className="space-y-6">
        {seriesRows.map((s) => {
          const eps = epsBySeries.get(s.id) ?? [];
          return (
            <Card key={s.id} className="p-5">
              <div className="grid gap-5 md:grid-cols-[140px_1fr]">
                <Poster title={s.title} hue={s.accent_hue} coverUrl={s.cover_url} genre={s.genre} size="sm" className="w-32 md:w-full" />
                <div className="min-w-0">
                  <p className="display text-3xl">{s.title}</p>
                  <p className="text-sm text-muted">by {name.get(s.creator_id)} · submitted {formatDate(s.created_at)} · {s.free_episode_count} free</p>
                  <p className="mt-2 text-sm text-ink/80">{s.description || <em className="text-muted">No description</em>}</p>
                  <ul className="mt-4 divide-y divide-line rounded-xl border border-line">
                    {eps.map((e) => (
                      <li key={e.id} className="flex flex-wrap items-center gap-3 px-3 py-2 text-sm">
                        <span className="w-8 text-muted">#{e.number}</span>
                        <span className="min-w-0 flex-1 truncate">{e.title}</span>
                        <span className="text-xs text-muted">{formatDuration(e.duration_s)}</span>
                        {e.number <= s.free_episode_count ? (
                          <span className="w-14 text-right text-xs text-teal">Free</span>
                        ) : (
                          <EpisodePriceInput episodeId={e.id} initialPrice={e.price_bdt} />
                        )}
                        <EpisodePreview episodeId={e.id} />
                      </li>
                    ))}
                  </ul>
                  <div className="mt-4">
                    <ReviewActions kind="series" id={s.id} approveLabel={`Approve series + ${eps.length} episode${eps.length === 1 ? "" : "s"}`} />
                  </div>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      {epRows.length > 0 && <h2 className="display mb-3 mt-10 text-3xl">New episodes on live series</h2>}
      <div className="space-y-3">
        {epRows.map((e) => (
          <Card key={e.id} className="flex flex-wrap items-center gap-4 p-4">
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{e.series.title} · Ep {e.number}: {e.title}</p>
              <p className="text-xs text-muted">by {name.get(e.series.creator_id)} · {formatDuration(e.duration_s)}</p>
            </div>
            <EpisodePriceInput episodeId={e.id} initialPrice={e.price_bdt} />
            <EpisodePreview episodeId={e.id} />
            <ReviewActions kind="episode" id={e.id} approveLabel="Approve" />
          </Card>
        ))}
      </div>
    </div>
  );
}
