import Link from "next/link";
import { ArrowRight, ArrowUpRight, Lock, Play, Sparkles, Wallet } from "lucide-react";
import { getContinueWatching, genresOf, listApprovedSeries, sortSeries, trendingScores } from "@/lib/queries";
import { getCurrentUser } from "@/lib/auth";
import { adminClient } from "@/lib/supabase/admin";
import { resolvePlayback, type MediaSource } from "@/lib/providers/video";
import { Poster } from "@/components/poster";
import { RankCard, SeriesCard } from "@/components/series-card";
import { PhoneTrailer } from "@/components/phone-trailer";
import { Marquee } from "@/components/marquee";
import { ButtonLink, EmptyState, Eyebrow, SectionTitle } from "@/components/ui";
import { Reveal } from "@/components/reveal";

export const dynamic = "force-dynamic";

async function heroTrailer(seriesId: string) {
  // Episode 1 is always free, so it is safe to use as the public trailer.
  const { data } = await adminClient()
    .from("episodes")
    .select("id, episode_media (source, ref)")
    .eq("series_id", seriesId)
    .eq("number", 1)
    .eq("status", "approved")
    .maybeSingle();
  const media = (data as { id: string; episode_media: { source: MediaSource; ref: string } | null } | null)?.episode_media;
  if (!data || !media) return null;
  try {
    const p = await resolvePlayback(media.source, media.ref);
    return { ...p, episodeId: data.id };
  } catch {
    return null;
  }
}

export default async function HomePage() {
  const [series, scores, user] = await Promise.all([listApprovedSeries(), trendingScores(), getCurrentUser()]);
  const top = sortSeries(series, "top", scores).slice(0, 10);
  const featured = top[0] ?? series[0];
  const [trailer, continueItems] = await Promise.all([
    featured ? heroTrailer(featured.id) : null,
    user ? getContinueWatching(user.id, series) : [],
  ]);

  if (!featured) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-24">
        <EmptyState title="No series yet">
          <p className="text-sm text-muted">Creators are uploading their first dramas. Check back soon.</p>
          <ButtonLink href="/creator" variant="outline">Become a creator</ButtonLink>
        </EmptyState>
      </div>
    );
  }

  const genres = genresOf(series);
  const totalEpisodes = series.reduce((n, s) => n + s.episode_count, 0);
  const fan = series.filter((s) => s.id !== featured.id).slice(0, 2);

  return (
    <div className="overflow-x-clip">
      {/* ── Hero ─────────────────────────────────────────────── */}
      <section className="relative">
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(60%_50%_at_85%_20%,color-mix(in_oklab,var(--color-ember)_14%,transparent),transparent_70%)]" />
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 pb-16 pt-10 md:px-8 lg:grid-cols-[1.25fr_1fr] lg:pb-24 lg:pt-16">
          <div>
            <Reveal>
              <Eyebrow>Now streaming · {series.length} series · new episodes daily</Eyebrow>
            </Reveal>
            <Reveal delay={0.06}>
              <h1 className="display mt-6 text-[3.4rem] leading-[0.9] sm:text-7xl md:text-[5.5rem] xl:text-[7rem]">
                Short dramas,
                <br />
                <span className="serif text-ember">one episode</span>
                <br />
                at a time.
              </h1>
            </Reveal>
            <Reveal delay={0.14}>
              <p className="mt-7 max-w-lg text-lg text-muted">
                Binge-worthy vertical stories from Indian creators. The first episodes are free. Hooked? Unlock the next one for the price of a cup of chai.
              </p>
            </Reveal>
            <Reveal delay={0.2}>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                {trailer && (
                  <ButtonLink href={`/watch/${trailer.episodeId}`} size="lg">
                    <Play className="h-5 w-5 fill-current" /> Start watching free
                  </ButtonLink>
                )}
                <ButtonLink href="/browse" size="lg" variant="outline">
                  Browse all series <ArrowRight className="h-4 w-4" />
                </ButtonLink>
              </div>
            </Reveal>
            <Reveal delay={0.26}>
              <dl className="mt-12 grid max-w-lg grid-cols-3 divide-x divide-line border-y border-line">
                {[
                  [String(totalEpisodes), "episodes streaming"],
                  ["1–3", "free per series"],
                  ["₹10+", "per unlock, via UPI"],
                ].map(([v, l]) => (
                  <div key={l} className="px-4 py-4 first:pl-0">
                    <dt className="display text-3xl">{v}</dt>
                    <dd className="mt-1 text-xs text-muted">{l}</dd>
                  </div>
                ))}
              </dl>
            </Reveal>
          </div>

          {/* Phone + fanned posters */}
          <Reveal delay={0.12}>
            <div className="relative mx-auto w-full max-w-[290px] py-6 lg:max-w-[310px]">
              {fan[0] && (
                <div className="absolute -left-[38%] top-[16%] hidden w-[52%] -rotate-[10deg] opacity-95 sm:block">
                  <Poster title={fan[0].title} hue={fan[0].accent_hue} coverUrl={fan[0].cover_url} genre={fan[0].genre} size="sm" className="shadow-lift" />
                </div>
              )}
              {fan[1] && (
                <div className="absolute -right-[34%] top-[40%] hidden w-[48%] rotate-[9deg] opacity-95 sm:block">
                  <Poster title={fan[1].title} hue={fan[1].accent_hue} coverUrl={fan[1].cover_url} genre={fan[1].genre} size="sm" className="shadow-lift" />
                </div>
              )}
              <div className="relative">
                <PhoneTrailer src={trailer?.src ?? null} type={trailer?.type} hue={featured.accent_hue} title={featured.title} episodeLabel={`Ep 1 · ${featured.genre}`} />
              </div>
              <SpinSticker />
            </div>
          </Reveal>
        </div>
      </section>

      {/* ── Genre marquee ────────────────────────────────────── */}
      <Marquee items={[...genres.map((g) => g.genre), "First episodes free", "Pay with UPI", "New every day"]} />

      {/* ── Continue watching ────────────────────────────────── */}
      {continueItems.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pt-20 md:px-8">
          <SectionTitle eyebrow="Pick up where you left off" title="Continue" accent="watching" />
          <div className="no-scrollbar -mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-2 md:-mx-8 md:px-8">
            {continueItems.map((c) => (
              <Link key={c.series.id} href={`/watch/${c.episodeId}`} className="group w-64 shrink-0 snap-start">
                <div className="relative overflow-hidden rounded-2xl shadow-lift">
                  <div className="aspect-video">
                    <Poster title={c.series.title} hue={c.series.accent_hue} coverUrl={c.series.cover_url} size="sm" className="!aspect-auto h-full rounded-none transition duration-700 group-hover:scale-105" />
                  </div>
                  <span className="absolute left-1/2 top-1/2 grid h-12 w-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-black opacity-0 transition group-hover:opacity-100">
                    <Play className="h-5 w-5 translate-x-0.5 fill-current" />
                  </span>
                  <div className="absolute inset-x-0 bottom-0 h-1 bg-white/25">
                    <div className="h-full bg-ember" style={{ width: `${Math.max(4, c.progress * 100)}%` }} />
                  </div>
                </div>
                <p className="mt-3 truncate text-sm font-semibold">{c.series.title}</p>
                <p className="truncate text-xs text-muted">
                  Ep {c.episodeNumber} · {c.episodeTitle}
                </p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* ── Top 10 ───────────────────────────────────────────── */}
      <section className="mx-auto max-w-7xl px-4 pt-20 md:px-8">
        <SectionTitle
          eyebrow="Ranked by unlocks & views, last 7 days"
          title="Top 10"
          accent="this week"
          right={<Link href="/browse?sort=top" className="link-draw text-sm font-semibold">See the chart →</Link>}
        />
        <div className="no-scrollbar -mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-4 md:-mx-8 md:px-8">
          {top.map((s, i) => (
            <RankCard key={s.id} s={s} rank={i + 1} />
          ))}
        </div>
      </section>

      {/* ── Genre bento ──────────────────────────────────────── */}
      <section className="mx-auto max-w-7xl px-4 pt-20 md:px-8">
        <SectionTitle eyebrow="Whatever your mood" title="Browse by" accent="feeling" right={<Link href="/browse" className="link-draw text-sm font-semibold">All genres →</Link>} />
        <div className="grid auto-rows-[150px] grid-cols-2 gap-3 md:grid-cols-4 md:auto-rows-[180px]">
          {genres.slice(0, 5).map((g, i) => {
            const lead = series.find((s) => s.genre === g.genre)!;
            const big = i === 0;
            return (
              <Link
                key={g.genre}
                href={`/browse?genre=${encodeURIComponent(g.genre)}`}
                className={`group relative overflow-hidden rounded-3xl p-5 text-white ${big ? "col-span-2 row-span-2" : ""}`}
                style={{ background: `radial-gradient(90% 90% at 0% 0%, hsl(${lead.accent_hue} 85% 55%), hsl(${(lead.accent_hue + 30) % 360} 70% 22%))` }}
              >
                <span aria-hidden className="display absolute -bottom-6 -right-2 select-none text-[9rem] leading-none text-white/10 transition duration-700 group-hover:-translate-y-2 group-hover:text-white/20">
                  {g.genre.slice(0, 1)}
                </span>
                <p className="eyebrow text-white/70">{g.count} series</p>
                <p className={`display mt-2 ${big ? "text-6xl md:text-7xl" : "text-3xl"}`}>{g.genre}</p>
                <ArrowUpRight className="absolute right-5 top-5 h-5 w-5 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </Link>
            );
          })}
        </div>
      </section>

      {/* ── New releases ─────────────────────────────────────── */}
      <section className="mx-auto max-w-7xl px-4 pt-20 md:px-8">
        <SectionTitle
          eyebrow="Fresh this week"
          title="New"
          accent="releases"
          right={<Link href="/browse?sort=new" className="link-draw text-sm font-semibold">View all →</Link>}
        />
        <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {series.slice(0, 12).map((s, i) => (
            <SeriesCard key={s.id} s={s} priority={i < 6} />
          ))}
        </div>
      </section>

      {/* ── How it works ─────────────────────────────────────── */}
      <section className="mx-auto max-w-7xl px-4 pt-24 md:px-8">
        <SectionTitle eyebrow="No subscription. Ever." title="How Epiearn" accent="works" />
        <ol className="grid gap-4 md:grid-cols-3">
          {[
            { icon: Play, t: "Watch free", d: "Every series starts with up to three free episodes. Swipe up for the next one, just like your feed." },
            { icon: Lock, t: "Unlock one episode", d: "Hit a cliffhanger? Unlock the next episode for its price, usually ₹10–25. No subscription, no bundle." },
            { icon: Wallet, t: "Pay with UPI", d: "Approve in your UPI app or via Razorpay. The episode is yours to rewatch forever, on any device." },
          ].map((s, i) => (
            <li key={s.t} className="relative overflow-hidden rounded-3xl border border-line bg-surface p-7 shadow-lift">
              <span className="display absolute right-5 top-3 text-7xl text-ink/[0.07]">0{i + 1}</span>
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-ember/12 text-ember">
                <s.icon className="h-5 w-5" />
              </span>
              <p className="display mt-6 text-2xl">{s.t}</p>
              <p className="mt-2 text-sm text-muted">{s.d}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* ── Creator block (inverse) ──────────────────────────── */}
      <section className="mx-auto max-w-7xl px-4 pt-24 md:px-8">
        <div className="relative overflow-hidden rounded-[2.5rem] bg-inverse px-6 py-14 text-on-inverse md:px-14 md:py-20">
          <div aria-hidden className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-ember/40 blur-[110px]" />
          <div className="relative grid items-end gap-10 md:grid-cols-[1.4fr_1fr]">
            <div>
              <p className="eyebrow flex items-center gap-2 text-sun">
                <Sparkles className="h-3.5 w-3.5" /> For creators
              </p>
              <h2 className="display mt-4 text-5xl md:text-7xl">
                Your story,
                <br />
                their next <span className="serif text-ember">obsession.</span>
              </h2>
              <p className="mt-5 max-w-md opacity-70">
                Upload vertical episodes, set your own price, and keep 60% of every unlock, paid out via UPI.
              </p>
              <ButtonLink href="/creator" size="lg" variant="ember" className="mt-8">
                Open creator studio <ArrowRight className="h-4 w-4" />
              </ButtonLink>
            </div>
            <dl className="grid grid-cols-2 gap-3">
              {[
                ["60%", "of every unlock"],
                ["₹0", "to start"],
                ["24h", "review turnaround"],
                ["UPI", "payouts"],
              ].map(([v, l]) => (
                <div key={l} className="rounded-2xl border border-on-inverse/15 p-4">
                  <dt className="display text-3xl">{v}</dt>
                  <dd className="mt-1 text-xs opacity-60">{l}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </section>

      {/* ── FAQ teaser ───────────────────────────────────────── */}
      <section className="mx-auto grid max-w-7xl gap-10 px-4 pt-24 md:grid-cols-[1fr_1.4fr] md:px-8">
        <div>
          <SectionTitle eyebrow="Good to know" title="Questions," accent="answered" className="mb-3" />
          <p className="text-sm text-muted">
            More in the <Link href="/help" className="link-draw font-semibold text-ink">help centre</Link>.
          </p>
        </div>
        <div className="divide-y divide-line border-y border-line">
          {[
            ["Is there a subscription?", "No. You only pay for the episodes you unlock, one at a time. Free episodes stay free."],
            ["How do I pay?", "With UPI, cards, or netbanking via Razorpay. Epiearn never sees your PIN or card details."],
            ["Do unlocked episodes expire?", "Never. Everything you unlock lives in My library and can be rewatched any time."],
            ["What if a payment fails?", "You're never charged for a failed or cancelled payment. If money left your account but the episode didn't unlock, it's fixed automatically or refunded."],
          ].map(([q, a]) => (
            <details key={q} className="group py-5 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-lg font-semibold">
                {q}
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-line transition duration-300 group-open:rotate-45 group-open:bg-ink group-open:text-bg">+</span>
              </summary>
              <p className="mt-3 max-w-xl text-muted">{a}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}

/** Rotating circular "sticker" badge, a staple of editorial award sites. */
function SpinSticker() {
  return (
    <div className="absolute -bottom-2 -left-6 z-10 grid h-28 w-28 place-items-center rounded-full bg-sun text-[#17140f] shadow-lift sm:-left-12">
      <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full animate-[spin_14s_linear_infinite]" aria-hidden>
        <defs>
          <path id="sticker-circle" d="M50,50 m-37,0 a37,37 0 1,1 74,0 a37,37 0 1,1 -74,0" />
        </defs>
        <text className="fill-current text-[10.5px] font-bold uppercase tracking-[0.2em]">
          <textPath href="#sticker-circle">First episodes free · New every day ·</textPath>
        </text>
      </svg>
      <Play className="h-6 w-6 fill-current" />
    </div>
  );
}
