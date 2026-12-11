import type { Metadata } from "next";
import Link from "next/link";
import { genresOf, listApprovedSeries, searchSeries } from "@/lib/queries";
import { SeriesCard } from "@/components/series-card";
import { SearchBox } from "./search-box";

export const metadata: Metadata = { title: "Search" };
export const dynamic = "force-dynamic";

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const all = await listApprovedSeries();
  const query = q.trim().slice(0, 80);
  const results = query ? searchSeries(all, query) : [];

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 md:px-8 md:py-16">
      <h1 className="display text-5xl md:text-7xl">
        Find your next <span className="serif text-ember">obsession</span>
      </h1>
      <SearchBox initial={query} />

      {!query ? (
        <div className="mt-12">
          <p className="eyebrow mb-4 text-muted">Popular genres</p>
          <div className="flex flex-wrap gap-2">
            {genresOf(all).map((g) => (
              <Link key={g.genre} href={`/search?q=${encodeURIComponent(g.genre)}`} className="rounded-full border border-line px-5 py-2.5 text-lg font-semibold transition hover:border-ink hover:bg-ink hover:text-bg">
                {g.genre}
              </Link>
            ))}
          </div>
        </div>
      ) : (
        <div className="mt-10">
          <p className="mb-6 text-sm text-muted" aria-live="polite">
            {results.length === 0 ? (
              <>No series match “{query}”. Try a genre like Romance or Thriller.</>
            ) : (
              <>
                {results.length} result{results.length === 1 ? "" : "s"} for “<span className="text-ink">{query}</span>”
              </>
            )}
          </p>
          <div className="grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {results.map((s) => (
              <SeriesCard key={s.id} s={s} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
