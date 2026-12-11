import { cn } from "@/lib/format";

/** "epiearn." — lowercase grotesk wordmark with an ember full stop and optional logo mark. */
export function Wordmark({ className, showLogo = false }: { className?: string; showLogo?: boolean }) {
  return (
    <span className={cn("display inline-flex items-center gap-2.5 leading-none tracking-[-0.06em] text-ink", className)}>
      {showLogo && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src="/logo.jpg"
          alt=""
          className="h-9 w-9 shrink-0 rounded-xl border border-line/60 object-cover shadow-sm"
        />
      )}
      <span className="inline-flex items-baseline">
        epiearn<span className="text-ember">.</span>
      </span>
    </span>
  );
}
