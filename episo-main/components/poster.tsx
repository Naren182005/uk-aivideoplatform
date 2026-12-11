import { cn } from "@/lib/format";

/**
 * Series poster. Uses the uploaded cover when present; otherwise renders a
 * generated one-sheet from the series' accent hue + title, so every series
 * looks intentional without an image. Posters stay "film dark" in both themes.
 */
export function Poster({
  title,
  hue,
  coverUrl,
  genre,
  className,
  size = "md",
}: {
  title: string;
  hue: number;
  coverUrl?: string | null;
  genre?: string;
  className?: string;
  size?: "sm" | "md" | "lg";
}) {
  const text = size === "lg" ? "text-4xl md:text-5xl" : size === "sm" ? "text-lg leading-[1]" : "text-2xl";
  return (
    <div
      className={cn("relative aspect-[2/3] overflow-hidden rounded-2xl bg-[#111]", className)}
      style={{
        backgroundImage: coverUrl
          ? undefined
          : `radial-gradient(110% 70% at 15% 5%, hsl(${hue} 90% 58% / 0.95), transparent 58%),
             radial-gradient(90% 60% at 95% 100%, hsl(${(hue + 35) % 360} 85% 40% / 0.95), transparent 70%),
             linear-gradient(165deg, hsl(${hue} 45% 14%), #0c0b0a)`,
      }}
    >
      {coverUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={coverUrl} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <>
          {/* Big ghost initial for texture */}
          <span aria-hidden className="display pointer-events-none absolute -right-[8%] -top-[6%] select-none text-[11rem] leading-none text-white/[0.09]">
            {title.slice(0, 1)}
          </span>
          <span aria-hidden className="absolute left-3 top-3 rounded-full border border-white/25 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.2em] text-white/75">
            Epiearn
          </span>
        </>
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/15 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 p-3.5">
        {genre && <p className="eyebrow mb-1.5 text-[9px] text-white/70">{genre}</p>}
        <p className={cn("display text-balance text-white", text)}>{title}</p>
      </div>
    </div>
  );
}
