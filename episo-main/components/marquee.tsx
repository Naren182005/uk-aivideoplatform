/** Infinite ink band of oversized words separated by ember stars. */
export function Marquee({ items }: { items: string[] }) {
  const row = items.map((t, i) => (
    <span key={i} className="flex items-center gap-8 pr-8">
      <span className={i % 2 ? "serif" : "display"}>{t}</span>
      <span className="text-ember">✦</span>
    </span>
  ));
  return (
    <div className="relative -rotate-1 overflow-hidden border-y border-ink bg-ink py-5 text-bg">
      <div className="flex w-max animate-marquee whitespace-nowrap text-4xl md:text-6xl hover:[animation-play-state:paused]">
        <div className="flex">{row}</div>
        <div className="flex" aria-hidden>
          {row}
        </div>
      </div>
    </div>
  );
}
