import Link from "next/link";
import { Poster } from "./poster";
import { cn } from "@/lib/format";
import type { SeriesCard as S } from "@/lib/queries";

/** Poster + meta, with a lift-and-zoom hover. */
export function SeriesCard({ s, className, priority }: { s: S; className?: string; priority?: boolean }) {
  return (
    <Link href={`/series/${s.id}`} className={cn("group block", className)} prefetch={priority ? true : undefined}>
      <div className="overflow-hidden rounded-2xl shadow-lift transition duration-500 ease-[var(--ease-cine)] group-hover:-translate-y-1.5 group-hover:shadow-[0_30px_60px_-30px_rgb(0_0_0/0.6)]">
        <Poster title={s.title} hue={s.accent_hue} coverUrl={s.cover_url} genre={s.genre} size="sm" className="transition duration-700 ease-[var(--ease-cine)] group-hover:scale-[1.05]" />
      </div>
      <p className="mt-3 truncate text-sm font-semibold">{s.title}</p>
      <p className="truncate text-xs text-muted">
        {s.episode_count} eps · <span className="text-teal">{s.free_episode_count} free</span> · {s.creator_name}
      </p>
    </Link>
  );
}

/** Top 10 tile: giant hollow numeral tucked behind the poster. */
export function RankCard({ s, rank }: { s: S; rank: number }) {
  return (
    <Link href={`/series/${s.id}`} className="group relative flex w-60 shrink-0 snap-start items-end sm:w-72">
      <span aria-hidden className="display outline-num -mr-6 select-none text-[10rem] leading-[0.78] transition duration-500 group-hover:text-ember/15 sm:text-[12rem]">
        {rank}
      </span>
      <div className="relative w-36 shrink-0 overflow-hidden rounded-2xl shadow-lift transition duration-500 ease-[var(--ease-cine)] group-hover:-translate-y-1.5 sm:w-44">
        <Poster title={s.title} hue={s.accent_hue} coverUrl={s.cover_url} genre={s.genre} size="sm" className="transition duration-700 group-hover:scale-[1.05]" />
      </div>
    </Link>
  );
}
