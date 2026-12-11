import Link from "next/link";
import { Wordmark } from "./wordmark";

const COLS: { title: string; links: [string, string][] }[] = [
  { title: "Watch", links: [["Browse all", "/browse"], ["Top 10 this week", "/browse?sort=top"], ["New releases", "/browse?sort=new"], ["Search", "/search"], ["My library", "/library"]] },
  { title: "Creators", links: [["Creator studio", "/creator"], ["How payouts work", "/help#creators"], ["Content rules", "/legal/content"]] },
  { title: "Epiearn", links: [["About", "/about"], ["Help & FAQ", "/help"], ["Terms", "/legal/terms"], ["Privacy", "/legal/privacy"], ["Refund policy", "/legal/refunds"]] },
];

export function SiteFooter() {
  return (
    <footer className="relative mt-24 overflow-hidden border-t border-line bg-surface">
      <div className="mx-auto grid max-w-7xl gap-12 px-4 pb-10 pt-16 md:grid-cols-[1.3fr_2fr] md:px-8">
        <div>
          <p className="display max-w-sm text-4xl">
            Stories that end on a <span className="serif text-ember">cliffhanger</span>, every minute.
          </p>
          <p className="mt-4 max-w-sm text-sm text-muted">
            Vertical short dramas from Indian creators. First episodes free, the rest one tap away with UPI.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
          {COLS.map((c) => (
            <div key={c.title}>
              <p className="eyebrow mb-4 text-muted">{c.title}</p>
              <ul className="space-y-2.5 text-sm">
                {c.links.map(([label, href]) => (
                  <li key={href}>
                    <Link href={href} className="link-draw text-ink/85 hover:text-ink">
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      <div aria-hidden className="pointer-events-none select-none px-4 md:px-8">
        <Wordmark className="block w-full text-center text-[27vw] leading-[0.78] text-ink/[0.07] md:text-[24vw]" />
      </div>

      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-6 text-xs text-muted md:px-8">
        <p>© {new Date().getFullYear()} Epiearn. Made in India.</p>
        <p className="flex items-center gap-2">
          Payments by <span className="rounded bg-[#072654] px-1.5 py-0.5 font-bold text-white">UPI · Razorpay</span>
        </p>
      </div>
    </footer>
  );
}
