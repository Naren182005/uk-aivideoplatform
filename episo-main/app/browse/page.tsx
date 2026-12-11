import Link from "next/link";
import type { Metadata } from "next";
import { genresOf, listApprovedSeries, sortSeries, trendingScores } from "@/lib/queries";
import { SeriesCard } from "@/components/series-card";
import { Poster } from "@/components/poster";
import { EmptyState, PageHeader } from "@/components/ui";
import { cn } from "@/lib/format";

export const metadata: Metadata = { title: "Browse" };
export const dynamic = "force-dynamic";

const SORTS = [
  { id: "top", label: "Trending" },
  { id: "new", label: "New" },
  { id: "az", label: "A–Z" },
] as const;

export default async function BrowsePage({ searchParams }: { searchParams: Promise<{ genre?: string; sort?: string }> }) {
  const sp = await searchParams;
  const sort = (SORTS.find((s) => s.id === sp.sort)?.id ?? "new") as "top" | "new" | "az";
  const [all, scores] = await Promise.all([listApprovedSeries(), trendingScores()]);
  const genres = genresOf(all);
  const genre = genres.find((g) => g.genre === sp.genre)?.genre;
  const list = sortSeries(genre ? all.filter((s) => s.genre === genre) : all, sort, scores);

  const href = (p: { genre?: string | null; sort?: string }) => {
    const q = new URLSearchParams();
    const g = p.genre === null ? undefined : (p.genre ?? genre);
    if (g) q.set("genre", g);
    const so = p.sort ?? sort;
    if (so !== "new") q.set("sort", so);
    const s = q.toString();
    return `/browse${s ? `?${s}` : ""}`;
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 md:px-8 md:py-14">
      <PageHeader eyebrow={`${all.length} series · ${all.reduce((n, s) => n + s.episode_count, 0)} episodes`} title={sort === "top" ? "Top 10" : "Browse"} accent={sort === "top" ? "this week" : genre ? genre.toLowerCase() : "everything"} />

      <div className="sticky top-16 z-30 -mx-4 mb-10 flex flex-wrap items-center justify-between gap-3 border-b border-line bg-bg/85 px-4 py-3 backdrop-blur md:-mx-8 md:px-8">
        <div className="no-scrollbar flex gap-2 overflow-x-auto">
          <Chip href={href({ genre: null })} active={!genre}>All</Chip>
          {genres.map((g) => (
            <Chip key={g.genre} href={href({ genre: g.genre })} active={genre === g.genre}>
              {g.genre} <span className="opacity-50">{g.count}</span>
            </Chip>
          ))}
        </div>
        <div className="flex rounded-full border border-line p-1 text-sm">
          {SORTS.map((s) => (
            <Link key={s.id} href={href({ sort: s.id })} className={cn("rounded-full px-3.5 py-1 font-semibold transition", sort === s.id ? "bg-ink text-bg" : "text-muted hover:text-ink")}>
              {s.label}
            </Link>
          ))}
        </div>
      </div>

      {list.length === 0 ? (
        <EmptyState title="Nothing here yet">
          <p className="text-sm text-muted">No series in this genre yet.</p>
        </EmptyState>
      ) : sort === "top" ? (
        <ol className="divide-y divide-line border-y border-line">
          {list.slice(0, 10).map((s, i) => (
            <li key={s.id}>
              <Link href={`/series/${s.id}`} className="group grid grid-cols-[3.5rem_4.5rem_1fr_auto] items-center gap-4 py-4 transition hover:bg-surface md:grid-cols-[6rem_5.5rem_1fr_auto] md:gap-8 md:px-4">
                <span className="display outline-num text-6xl transition group-hover:text-ember md:text-8xl">{i + 1}</span>
                <Poster title={s.title} hue={s.accent_hue} coverUrl={s.cover_url} size="sm" className="rounded-xl [&_p]:hidden" />
                <div className="min-w-0">
                  <p className="eyebrow text-muted">{s.genre}</p>
                  <p className="display mt-1 truncate text-2xl md:text-4xl">{s.title}</p>
                  <p className="mt-1 line-clamp-1 text-sm text-muted">{s.description}</p>
                </div>
                <span className="hidden text-right text-sm text-muted sm:block">
                  {s.episode_count} episodes
                  <br />
                  <span className="text-teal">{s.free_episode_count} free</span>
                </span>
              </Link>
            </li>
          ))}
        </ol>
      ) : (
        <div className="grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {list.map((s) => (
            <SeriesCard key={s.id} s={s} />
          ))}
        </div>
      )}
    </div>
  );
}

function Chip({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link href={href} className={cn("shrink-0 rounded-full border px-4 py-1.5 text-sm font-semibold transition", active ? "border-ink bg-ink text-bg" : "border-line text-ink hover:border-ink/40")}>
      {children}
    </Link>
  );
}
