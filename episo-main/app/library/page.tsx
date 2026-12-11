import Link from "next/link";
import type { Metadata } from "next";
import { Play } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { getContinueWatching, getSavedSeriesIds, listApprovedSeries } from "@/lib/queries";
import { formatINR, formatDate } from "@/lib/format";
import { Poster } from "@/components/poster";
import { SeriesCard } from "@/components/series-card";
import { ButtonLink, Card, PageHeader, SectionTitle, StatusBadge } from "@/components/ui";

export const metadata: Metadata = { title: "My library" };
export const dynamic = "force-dynamic";

export default async function LibraryPage() {
  const user = await requireUser("/library");
  const supabase = await createClient();

  const all = await listApprovedSeries();
  const [cont, savedIds, { data: unlocks }, { data: payments }] = await Promise.all([
    getContinueWatching(user.id, all),
    getSavedSeriesIds(user.id),
    supabase
      .from("unlocks")
      .select("created_at, episode:episode_id (id, number, title, series:series_id (id, title, accent_hue, cover_url, genre))")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("payments")
      .select("id, amount_bdt, status, created_at, provider_trx_id, episode:episode_id (number, series:series_id (title))")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(30),
  ]);

  type U = { created_at: string; episode: { id: string; number: number; title: string; series: { id: string; title: string; accent_hue: number; cover_url: string | null; genre: string } } };
  type P = { id: string; amount_bdt: number; status: string; created_at: string; provider_trx_id: string | null; episode: { number: number; series: { title: string } } };
  const items = (unlocks ?? []) as unknown as U[];
  const pays = (payments ?? []) as unknown as P[];
  const saved = all.filter((s) => savedIds.has(s.id));
  const spent = pays.filter((p) => p.status === "success").reduce((n, p) => n + p.amount_bdt, 0);

  const sections = [
    { id: "continue", label: "Continue", n: cont.length },
    { id: "my-list", label: "My List", n: saved.length },
    { id: "unlocked", label: "Unlocked", n: items.length },
    { id: "payments", label: "Payments", n: pays.length },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 md:px-8 md:py-14">
      <PageHeader eyebrow={`${items.length} unlocked · ${formatINR(spent)} spent`} title="My" accent="library" />

      <nav className="no-scrollbar sticky top-16 z-30 -mx-4 mb-10 flex gap-2 overflow-x-auto border-b border-line bg-bg/85 px-4 py-3 backdrop-blur md:-mx-8 md:px-8" aria-label="Library sections">
        {sections.map((s) => (
          <a key={s.id} href={`#${s.id}`} className="shrink-0 rounded-full border border-line px-4 py-1.5 text-sm font-semibold transition hover:border-ink hover:bg-ink hover:text-bg">
            {s.label} <span className="opacity-50">{s.n}</span>
          </a>
        ))}
      </nav>

      <section id="continue" className="scroll-mt-36">
        <SectionTitle title="Continue" accent="watching" />
        {cont.length === 0 ? (
          <Empty text="Start any series and it shows up here, right where you stopped." />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {cont.map((c) => (
              <Link key={c.series.id} href={`/watch/${c.episodeId}`} className="group flex items-center gap-4 rounded-2xl border border-line bg-surface p-3 transition hover:border-ink/25 hover:shadow-lift">
                <div className="relative w-16 shrink-0">
                  <Poster title={c.series.title} hue={c.series.accent_hue} coverUrl={c.series.cover_url} size="sm" className="rounded-xl [&_p]:hidden" />
                  <span className="absolute inset-0 grid place-items-center rounded-xl bg-black/40 text-white opacity-0 transition group-hover:opacity-100">
                    <Play className="h-5 w-5 fill-current" />
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{c.series.title}</p>
                  <p className="truncate text-xs text-muted">Ep {c.episodeNumber} · {c.episodeTitle}</p>
                  <div className="mt-2 h-1 rounded-full bg-line">
                    <div className="h-full rounded-full bg-ember" style={{ width: `${Math.max(4, c.progress * 100)}%` }} />
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section id="my-list" className="mt-20 scroll-mt-36">
        <SectionTitle title="My" accent="List" />
        {saved.length === 0 ? (
          <Empty text="Tap “My List” on any series to save it for later." />
        ) : (
          <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6">
            {saved.map((s) => (
              <SeriesCard key={s.id} s={s} />
            ))}
          </div>
        )}
      </section>

      <section id="unlocked" className="mt-20 scroll-mt-36">
        <SectionTitle title="Unlocked" accent="forever" />
        {items.length === 0 ? (
          <Empty text="Episodes you unlock live here forever." />
        ) : (
          <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6">
            {items.map((u) => (
              <Link key={u.episode.id} href={`/watch/${u.episode.id}`} className="group">
                <div className="overflow-hidden rounded-2xl shadow-lift">
                  <Poster title={u.episode.series.title} hue={u.episode.series.accent_hue} coverUrl={u.episode.series.cover_url} genre={`Episode ${u.episode.number}`} size="sm" className="transition duration-700 group-hover:scale-105" />
                </div>
                <p className="mt-3 truncate text-sm font-semibold">{u.episode.title}</p>
                <p className="text-xs text-muted">Unlocked {formatDate(u.created_at)}</p>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section id="payments" className="mt-20 scroll-mt-36">
        <SectionTitle title="Payment" accent="history" />
        {pays.length === 0 ? (
          <Empty text="No payments yet." />
        ) : (
          <Card className="overflow-x-auto p-0">
            <table className="w-full text-sm">
              <thead className="text-left">
                <tr className="eyebrow border-b border-line text-muted">
                  <th className="px-5 py-4">Date</th><th className="px-5 py-4">Episode</th><th className="px-5 py-4">Amount</th><th className="px-5 py-4">Status</th><th className="px-5 py-4">Transaction</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {pays.map((p) => (
                  <tr key={p.id} className="transition hover:bg-raised/40">
                    <td className="whitespace-nowrap px-5 py-3.5 text-muted">{formatDate(p.created_at)}</td>
                    <td className="px-5 py-3.5">{p.episode.series.title} · Ep {p.episode.number}</td>
                    <td className="px-5 py-3.5 font-semibold">{formatINR(p.amount_bdt)}</td>
                    <td className="px-5 py-3.5"><StatusBadge status={p.status} /></td>
                    <td className="px-5 py-3.5 font-mono text-xs text-muted">{p.provider_trx_id ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        )}
      </section>
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-dashed border-line px-6 py-8">
      <p className="text-muted">{text}</p>
      <ButtonLink href="/browse" variant="outline" size="sm">Browse series</ButtonLink>
    </div>
  );
}
