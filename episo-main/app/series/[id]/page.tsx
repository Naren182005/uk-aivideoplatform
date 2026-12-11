import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Check, Heart, Lock, Play } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { getLikes, getResumePositions, getSavedSeriesIds, getSeriesForViewer, listApprovedSeries } from "@/lib/queries";
import { formatINR, formatDuration } from "@/lib/format";
import { Poster } from "@/components/poster";
import { SeriesCard } from "@/components/series-card";
import { SaveButton, ShareButton } from "@/components/engage-buttons";
import { Badge, ButtonLink, Eyebrow, SectionTitle, StatusBadge } from "@/components/ui";
import { Reveal } from "@/components/reveal";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { title: "Series" };
  const data = await getSeriesForViewer(id, null).catch(() => null);
  return { title: data?.series.title ?? "Series", description: data?.series.description };
}

export default async function SeriesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const user = await getCurrentUser();
  const data = await getSeriesForViewer(id, user);
  if (!data) notFound();
  const { series, episodes, creatorName } = data;

  const ids = episodes.map((e) => e.id);
  const [saved, likes, resume, all] = await Promise.all([
    getSavedSeriesIds(user?.id),
    getLikes(ids, user?.id),
    getResumePositions(user?.id, ids),
    listApprovedSeries(),
  ]);

  // Resume: the most recent unfinished episode with progress, else the first unwatched playable one.
  const inProgress = episodes.find((e) => resume.has(e.id) && !resume.get(e.id)!.completed && e.access !== "locked");
  const firstUnwatched = episodes.find((e) => !resume.get(e.id)?.completed && e.access !== "locked");
  const resumeEp = inProgress ?? firstUnwatched ?? episodes.find((e) => e.access !== "locked") ?? episodes[0];
  const started = resume.size > 0;
  const nextLocked = episodes.find((e) => e.access === "locked");
  const totalLikes = [...likes.counts.values()].reduce((a, b) => a + b, 0);
  const totalMin = Math.round(episodes.reduce((n, e) => n + (e.duration_s ?? 0), 0) / 60);
  const more = all.filter((s) => s.id !== series.id).sort((a, b) => Number(b.genre === series.genre) - Number(a.genre === series.genre)).slice(0, 6);

  return (
    <div>
      {/* ── Header band ─────────────────────────────────────── */}
      <section className="relative overflow-hidden border-b border-line">
        <div
          aria-hidden
          className="absolute inset-0 -z-10 opacity-60 dark:opacity-80"
          style={{ background: `radial-gradient(55% 90% at 18% 0%, hsl(${series.accent_hue} 85% 60% / 0.45), transparent 70%), radial-gradient(40% 60% at 100% 100%, hsl(${(series.accent_hue + 40) % 360} 80% 55% / 0.25), transparent 70%)` }}
        />
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-10 md:grid-cols-[280px_1fr] md:items-end md:px-8 md:py-16 lg:grid-cols-[320px_1fr]">
          <Reveal>
            <div className="mx-auto w-52 md:w-full">
              <Poster title={series.title} hue={series.accent_hue} coverUrl={series.cover_url} genre={series.genre} size="lg" className="shadow-[0_40px_80px_-30px_rgb(0_0_0/0.6)] md:-rotate-2" />
            </div>
          </Reveal>

          <div>
            {series.status !== "approved" && (
              <div className="mb-4 flex items-center gap-2 text-sm text-muted">
                Preview · <StatusBadge status={series.status} />
              </div>
            )}
            <Reveal delay={0.05}>
              <Eyebrow>{series.genre} · by {creatorName}</Eyebrow>
            </Reveal>
            <Reveal delay={0.1}>
              <h1 className="display mt-4 text-balance text-5xl md:text-7xl lg:text-8xl">{series.title}</h1>
            </Reveal>
            <Reveal delay={0.15}>
              <p className="mt-5 max-w-2xl text-lg text-ink/80">{series.description}</p>
              <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted">
                <span>{episodes.length} episodes</span>
                {totalMin > 0 && <span>~{totalMin} min total</span>}
                <span className="flex items-center gap-1"><Heart className="h-3.5 w-3.5" /> {totalLikes} likes</span>
                <Badge tone="teal">First {series.free_episode_count} free</Badge>
                {nextLocked && <span>then {formatINR(nextLocked.price_bdt)} / episode</span>}
              </div>
            </Reveal>
            <Reveal delay={0.2}>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                {resumeEp && (
                  <ButtonLink href={`/watch/${resumeEp.id}`} size="lg">
                    <Play className="h-5 w-5 fill-current" /> {started ? `Continue · Ep ${resumeEp.number}` : "Start watching"}
                  </ButtonLink>
                )}
                {series.status === "approved" && <SaveButton seriesId={series.id} initial={saved.has(series.id)} signedIn={!!user} />}
                <ShareButton title={series.title} path={`/series/${series.id}`} />
              </div>
            </Reveal>
          </div>
        </div>
      </section>

      {/* ── Episodes ────────────────────────────────────────── */}
      <section className="mx-auto max-w-7xl px-4 pt-14 md:px-8">
        <SectionTitle title="Episodes" right={<p className="text-sm text-muted">Swipe through them in the player, or jump in anywhere.</p>} />
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {episodes.map((e) => {
            const r = resume.get(e.id);
            const pct = r?.completed ? 1 : r && e.duration_s ? Math.min(1, r.position / e.duration_s) : 0;
            const locked = e.access === "locked";
            return (
              <li key={e.id}>
                <Link
                  href={`/watch/${e.id}`}
                  className="group relative flex h-full items-center gap-4 overflow-hidden rounded-2xl border border-line bg-surface p-3 pr-4 transition duration-300 hover:-translate-y-0.5 hover:border-ink/25 hover:shadow-lift"
                >
                  <div
                    className="relative grid h-20 w-16 shrink-0 place-items-center overflow-hidden rounded-xl text-white"
                    style={{ background: `linear-gradient(160deg, hsl(${series.accent_hue} 70% ${locked ? 25 : 45}%), hsl(${(series.accent_hue + 35) % 360} 60% 15%))` }}
                  >
                    <span className="display text-3xl">{String(e.number).padStart(2, "0")}</span>
                    {locked && <span className="absolute inset-0 grid place-items-center bg-black/45"><Lock className="h-5 w-5 text-sun" /></span>}
                    {!locked && <span className="absolute inset-0 grid place-items-center bg-black/40 opacity-0 transition group-hover:opacity-100"><Play className="h-6 w-6 fill-white" /></span>}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{e.title}</p>
                    <p className="mt-0.5 truncate text-xs text-muted">
                      {formatDuration(e.duration_s)}
                      {(likes.counts.get(e.id) ?? 0) > 0 && <> · ♥ {likes.counts.get(e.id)}</>}
                      {r?.completed && <> · Watched</>}
                    </p>
                    <div className="mt-2">
                      {e.access === "free" && <Badge tone="teal">Free</Badge>}
                      {e.access === "unlocked" && <Badge tone="teal"><Check className="h-3 w-3" /> Unlocked</Badge>}
                      {e.access === "owner" && <StatusBadge status={e.status} />}
                      {locked && <Badge tone="gold"><Lock className="h-3 w-3" /> {formatINR(e.price_bdt)}</Badge>}
                    </div>
                  </div>
                  {pct > 0 && (
                    <div className="absolute inset-x-0 bottom-0 h-1 bg-line">
                      <div className="h-full bg-ember" style={{ width: `${pct * 100}%` }} />
                    </div>
                  )}
                </Link>
              </li>
            );
          })}
        </ol>
      </section>

      {/* ── More like this ──────────────────────────────────── */}
      {more.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pt-20 md:px-8">
          <SectionTitle title="More like" accent="this" />
          <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 md:grid-cols-6">
            {more.map((s) => (
              <SeriesCard key={s.id} s={s} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
