"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";

/** Big search field; updates ?q= as you type (debounced). */
export function SearchBox({ initial }: { initial: string }) {
  const [q, setQ] = useState(initial);
  const router = useRouter();
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => router.replace(q.trim() ? `/search?q=${encodeURIComponent(q.trim())}` : "/search", { scroll: false }), 250);
    return () => clearTimeout(t);
  }, [q, router]);

  return (
    <form role="search" onSubmit={(e) => e.preventDefault()} className="relative mt-8">
      <Search className="pointer-events-none absolute left-6 top-1/2 h-6 w-6 -translate-y-1/2 text-muted" />
      <input
        autoFocus
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Titles, genres, creators…"
        aria-label="Search dramas"
        className="h-18 w-full rounded-full border border-line bg-surface pl-16 pr-14 text-xl text-ink shadow-lift outline-none transition placeholder:text-muted/70 focus:border-ink/50 focus:ring-4 focus:ring-ember/15 md:text-2xl"
      />
      {q && (
        <button type="button" onClick={() => setQ("")} aria-label="Clear search" className="absolute right-5 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full hover:bg-raised">
          <X className="h-5 w-5" />
        </button>
      )}
    </form>
  );
}
