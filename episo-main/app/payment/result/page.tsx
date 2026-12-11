import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { CheckCircle2, CircleSlash, XCircle } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { adminClient } from "@/lib/supabase/admin";
import { formatINR, formatDate } from "@/lib/format";
import { ButtonLink, Card } from "@/components/ui";
import { Reveal } from "@/components/reveal";

export const metadata: Metadata = { title: "Payment" };
export const dynamic = "force-dynamic";

export default async function PaymentResultPage({ searchParams }: { searchParams: Promise<{ pid?: string }> }) {
  const { pid } = await searchParams;
  if (!pid || !/^[0-9a-f-]{36}$/i.test(pid)) notFound();
  const user = await requireUser(`/payment/result?pid=${pid}`);

  const { data } = await adminClient()
    .from("payments")
    .select("id, amount_bdt, status, provider_trx_id, completed_at, episode:episode_id (id, number, title, series:series_id (id, title))")
    .eq("id", pid)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!data) notFound();
  const p = data as unknown as {
    id: string;
    amount_bdt: number;
    status: string;
    provider_trx_id: string | null;
    completed_at: string | null;
    episode: { id: string; number: number; title: string; series: { id: string; title: string } };
  };

  const ok = p.status === "success";
  const Icon = ok ? CheckCircle2 : p.status === "cancelled" ? CircleSlash : XCircle;

  return (
    <div className="grid min-h-[calc(100dvh-3.5rem)] place-items-center px-4 py-10">
      <Reveal>
        <Card className="w-full max-w-sm p-8 text-center">
          <Icon className={`mx-auto h-16 w-16 ${ok ? "text-teal" : p.status === "cancelled" ? "text-muted" : "text-danger"}`} strokeWidth={1.5} />
          <h1 className="display mt-4 text-5xl">{ok ? "Unlocked" : p.status === "cancelled" ? "Cancelled" : "Payment failed"}</h1>
          <p className="mt-2 text-sm text-muted">
            {p.episode.series.title} · Episode {p.episode.number}
            <br />
            <span className="text-ink">{p.episode.title}</span>
          </p>

          <dl className="mt-6 space-y-2 rounded-xl border border-line bg-bg p-4 text-left text-sm">
            <div className="flex justify-between"><dt className="text-muted">Amount</dt><dd className="font-semibold">{formatINR(p.amount_bdt)}</dd></div>
            {p.provider_trx_id && <div className="flex items-center justify-between gap-4"><dt className="text-muted">Transaction</dt><dd className="truncate font-mono text-xs">{p.provider_trx_id}</dd></div>}
            {p.completed_at && <div className="flex justify-between"><dt className="text-muted">Time</dt><dd>{formatDate(p.completed_at)}</dd></div>}
          </dl>

          <div className="mt-6 flex flex-col gap-2">
            {ok ? (
              <ButtonLink href={`/watch/${p.episode.id}`} size="lg">Watch now</ButtonLink>
            ) : (
              <ButtonLink href={`/watch/${p.episode.id}`} size="lg" variant="gold">Try again</ButtonLink>
            )}
            <ButtonLink href={`/series/${p.episode.series.id}`} variant="ghost">Back to series</ButtonLink>
          </div>
        </Card>
      </Reveal>
    </div>
  );
}
