import "server-only";
import { createClient } from "@/lib/supabase/server";
import { adminClient } from "@/lib/supabase/admin";
import type { Episode, EpisodeAccess, Profile, Series } from "@/lib/types";

export interface SeriesCard extends Series {
  creator_name: string;
  episode_count: number;
}

/** Public feed: approved series, newest first. No ranking algorithm by design. */
export async function listApprovedSeries(): Promise<SeriesCard[]> {
  const supabase = await createClient();
  const { data: series } = await supabase
    .from("series")
    .select("*")
    .eq("status", "approved")
    .order("published_at", { ascending: false, nullsFirst: false });
  const rows = (series ?? []) as Series[];
  if (rows.length === 0) return [];

  const ids = rows.map((s) => s.id);
  const [{ data: eps }, { data: creators }] = await Promise.all([
    supabase.from("episodes").select("series_id").in("series_id", ids).eq("status", "approved"),
    adminClient()
      .from("profiles")
      .select("id, display_name")
      .in("id", [...new Set(rows.map((s) => s.creator_id))]),
  ]);

  const counts = new Map<string, number>();
  for (const e of (eps ?? []) as { series_id: string }[]) counts.set(e.series_id, (counts.get(e.series_id) ?? 0) + 1);
  const names = new Map(((creators ?? []) as Pick<Profile, "id" | "display_name">[]).map((c) => [c.id, c.display_name ?? "Creator"]));

  return rows
    .map((s) => ({ ...s, creator_name: names.get(s.creator_id) ?? "Creator", episode_count: counts.get(s.id) ?? 0 }))
    .filter((s) => s.episode_count > 0);
}

export interface EpisodeWithAccess extends Episode {
  access: EpisodeAccess;
}

export function accessFor(ep: Episode, series: Series, user: Profile | null, unlocked: Set<string>): EpisodeAccess {
  if (user && (user.role === "admin" || user.id === series.creator_id)) return "owner";
  if (ep.number <= series.free_episode_count) return "free";
  if (unlocked.has(ep.id)) return "unlocked";
  return "locked";
}

export async function getUnlockedSet(userId: string | undefined, episodeIds: string[]): Promise<Set<string>> {
  if (!userId || episodeIds.length === 0) return new Set();
  const supabase = await createClient();
  const { data } = await supabase.from("unlocks").select("episode_id").eq("user_id", userId).in("episode_id", episodeIds);
  return new Set(((data ?? []) as { episode_id: string }[]).map((u) => u.episode_id));
}

/** A series plus its visible episodes, each tagged with the viewer's access. */
export async function getSeriesForViewer(seriesId: string, user: Profile | null) {
  const supabase = await createClient();
  const { data: series } = await supabase.from("series").select("*").eq("id", seriesId).maybeSingle();
  if (!series) return null;
  const s = series as Series;

  const { data: eps } = await supabase.from("episodes").select("*").eq("series_id", seriesId).order("number");
  const isOwner = !!user && (user.role === "admin" || user.id === s.creator_id);
  const episodes = ((eps ?? []) as Episode[]).filter((e) => isOwner || e.status === "approved");
  const unlocked = await getUnlockedSet(user?.id, episodes.map((e) => e.id));

  const { data: creator } = await adminClient().from("profiles").select("display_name").eq("id", s.creator_id).maybeSingle();

  return {
    series: s,
    creatorName: (creator as { display_name: string | null } | null)?.display_name ?? "Creator",
    episodes: episodes.map((e) => ({ ...e, access: accessFor(e, s, user, unlocked) })) as EpisodeWithAccess[],
  };
}

// ── Discovery ────────────────────────────────────────────────────────

/**
 * Trending score per series from real activity in the last 7 days:
 * unlocks weigh 3, episode views (progress rows) weigh 1.
 */
export async function trendingScores(): Promise<Map<string, number>> {
  const since = new Date(Date.now() - 7 * 86400_000).toISOString();
  const db = adminClient();
  const [{ data: unl }, { data: prog }] = await Promise.all([
    db.from("unlocks").select("episode:episode_id (series_id)").gte("created_at", since).limit(5000),
    db.from("watch_progress").select("series_id").gte("updated_at", since).limit(5000),
  ]);
  const score = new Map<string, number>();
  for (const u of (unl ?? []) as unknown as { episode: { series_id: string } | null }[]) {
    if (u.episode) score.set(u.episode.series_id, (score.get(u.episode.series_id) ?? 0) + 3);
  }
  for (const p of (prog ?? []) as { series_id: string }[]) score.set(p.series_id, (score.get(p.series_id) ?? 0) + 1);
  return score;
}

export function sortSeries(series: SeriesCard[], sort: "new" | "top" | "az", scores?: Map<string, number>) {
  const list = [...series];
  if (sort === "az") return list.sort((a, b) => a.title.localeCompare(b.title));
  if (sort === "top" && scores) return list.sort((a, b) => (scores.get(b.id) ?? 0) - (scores.get(a.id) ?? 0));
  return list; // already newest first
}

export function genresOf(series: SeriesCard[]): { genre: string; count: number }[] {
  const m = new Map<string, number>();
  for (const s of series) m.set(s.genre, (m.get(s.genre) ?? 0) + 1);
  return [...m].map(([genre, count]) => ({ genre, count })).sort((a, b) => b.count - a.count);
}

export function searchSeries(series: SeriesCard[], q: string): SeriesCard[] {
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  return series
    .map((s) => {
      const hay = `${s.title} ${s.genre} ${s.creator_name} ${s.description}`.toLowerCase();
      const title = s.title.toLowerCase();
      let score = 0;
      for (const t of terms) {
        if (!hay.includes(t)) return null;
        score += title.startsWith(t) ? 5 : title.includes(t) ? 3 : 1;
      }
      return { s, score };
    })
    .filter((x): x is { s: SeriesCard; score: number } => !!x)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.s);
}

// ── Personal ─────────────────────────────────────────────────────────

export interface ContinueItem {
  series: SeriesCard;
  episodeId: string;
  episodeNumber: number;
  episodeTitle: string;
  progress: number; // 0..1 of the episode to resume
  updatedAt: string;
}

/**
 * One card per series the user has been watching: resume the episode they
 * stopped in, or move on to the next episode if they finished it.
 */
export async function getContinueWatching(userId: string, all: SeriesCard[]): Promise<ContinueItem[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("watch_progress")
    .select("episode_id, series_id, position_s, duration_s, completed, updated_at, episode:episode_id (number, title)")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false })
    .limit(60);
  type Row = { episode_id: string; series_id: string; position_s: number; duration_s: number | null; completed: boolean; updated_at: string; episode: { number: number; title: string } };
  const bySeries = new Map(all.map((s) => [s.id, s]));
  const seen = new Set<string>();
  const latest: Row[] = [];
  for (const r of (data ?? []) as unknown as Row[]) {
    if (seen.has(r.series_id) || !bySeries.has(r.series_id)) continue;
    seen.add(r.series_id);
    latest.push(r);
  }
  if (!latest.length) return [];

  // For finished episodes, find the next one.
  const finished = latest.filter((r) => r.completed);
  const nextEps = new Map<string, { id: string; number: number; title: string }>();
  if (finished.length) {
    const { data: eps } = await supabase
      .from("episodes")
      .select("id, number, title, series_id")
      .in("series_id", finished.map((r) => r.series_id))
      .eq("status", "approved")
      .order("number");
    for (const r of finished) {
      const n = ((eps ?? []) as { id: string; number: number; title: string; series_id: string }[]).find((e) => e.series_id === r.series_id && e.number > r.episode.number);
      if (n) nextEps.set(r.series_id, n);
    }
  }

  const out: ContinueItem[] = [];
  for (const r of latest) {
    const series = bySeries.get(r.series_id)!;
    if (r.completed) {
      const n = nextEps.get(r.series_id);
      if (!n) continue; // finished the series
      out.push({ series, episodeId: n.id, episodeNumber: n.number, episodeTitle: n.title, progress: 0, updatedAt: r.updated_at });
    } else {
      out.push({
        series,
        episodeId: r.episode_id,
        episodeNumber: r.episode.number,
        episodeTitle: r.episode.title,
        progress: r.duration_s ? Math.min(1, r.position_s / r.duration_s) : 0,
        updatedAt: r.updated_at,
      });
    }
  }
  return out.slice(0, 12);
}

export async function getSavedSeriesIds(userId: string | undefined): Promise<Set<string>> {
  if (!userId) return new Set();
  const supabase = await createClient();
  const { data } = await supabase.from("saved_series").select("series_id").eq("user_id", userId);
  return new Set(((data ?? []) as { series_id: string }[]).map((r) => r.series_id));
}

/** Like counts for episodes + which of them this user liked. */
export async function getLikes(episodeIds: string[], userId: string | undefined) {
  const counts = new Map<string, number>();
  const mine = new Set<string>();
  if (!episodeIds.length) return { counts, mine };
  const { data } = await adminClient().from("episode_likes").select("episode_id, user_id").in("episode_id", episodeIds).limit(20000);
  for (const r of (data ?? []) as { episode_id: string; user_id: string }[]) {
    counts.set(r.episode_id, (counts.get(r.episode_id) ?? 0) + 1);
    if (r.user_id === userId) mine.add(r.episode_id);
  }
  return { counts, mine };
}

/** Saved positions (seconds) for resuming, keyed by episode. */
export async function getResumePositions(userId: string | undefined, episodeIds: string[]): Promise<Map<string, { position: number; completed: boolean }>> {
  const m = new Map<string, { position: number; completed: boolean }>();
  if (!userId || !episodeIds.length) return m;
  const supabase = await createClient();
  const { data } = await supabase.from("watch_progress").select("episode_id, position_s, completed").eq("user_id", userId).in("episode_id", episodeIds);
  for (const r of (data ?? []) as { episode_id: string; position_s: number; completed: boolean }[]) m.set(r.episode_id, { position: r.position_s, completed: r.completed });
  return m;
}
