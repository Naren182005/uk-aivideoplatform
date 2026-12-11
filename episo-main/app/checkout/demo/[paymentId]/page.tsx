import { notFound, redirect } from "next/navigation";
import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { isDemo } from "@/lib/mode";
import { adminClient } from "@/lib/supabase/admin";
import { DemoWallet } from "./demo-wallet";

export const metadata: Metadata = { title: "Checkout (demo)" };
export const dynamic = "force-dynamic";

export default async function DemoCheckoutPage({ params }: { params: Promise<{ paymentId: string }> }) {
  if (!isDemo) notFound();
  const { paymentId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(paymentId)) notFound();
  const user = await requireUser(`/checkout/demo/${paymentId}`);

  const { data } = await adminClient()
    .from("payments")
    .select("id, amount_bdt, status, provider_payment_id, episode:episode_id (id, number, title, series:series_id (title, accent_hue))")
    .eq("id", paymentId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!data) notFound();
  const p = data as unknown as {
    id: string;
    amount_bdt: number;
    status: string;
    provider_payment_id: string | null;
    episode: { id: string; number: number; title: string; series: { title: string; accent_hue: number } };
  };
  if (p.status !== "initiated") redirect(`/payment/result?pid=${p.id}`);

  return (
    <div className="grid min-h-[calc(100dvh-3.5rem)] place-items-center px-4 py-10">
      <DemoWallet
        paymentId={p.id}
        reference={p.provider_payment_id ?? p.id.slice(0, 8)}
        amount={p.amount_bdt}
        episodeId={p.episode.id}
        label={`${p.episode.series.title} · Episode ${p.episode.number}`}
      />
    </div>
  );
}
