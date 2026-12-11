import type { Metadata } from "next";
import { adminClient } from "@/lib/supabase/admin";
import { formatINR, formatDate } from "@/lib/format";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { PayoutForm } from "./payout-form";

export const metadata: Metadata = { title: "Payouts" };
export const dynamic = "force-dynamic";

export default async function PayoutsPage() {
  const db = adminClient();
  const [{ data: creators }, { data: earnings }, { data: payouts }] = await Promise.all([
    db.from("profiles").select("id, display_name, email, payout_bkash_number").neq("creator_status", "none"),
    db.from("earnings").select("creator_id, creator_amount_bdt"),
    db.from("payouts").select("*").order("paid_at", { ascending: false }).limit(100),
  ]);
  type C = { id: string; display_name: string | null; email: string | null; payout_bkash_number: string | null };
  const cs = (creators ?? []) as C[];
  const earned = new Map<string, number>();
  for (const e of (earnings ?? []) as { creator_id: string; creator_amount_bdt: number }[]) earned.set(e.creator_id, (earned.get(e.creator_id) ?? 0) + Number(e.creator_amount_bdt));
  const paid = new Map<string, number>();
  const payoutRows = (payouts ?? []) as { id: string; creator_id: string; amount_bdt: number; reference: string | null; note: string | null; paid_at: string }[];
  const { data: allPaid } = await db.from("payouts").select("creator_id, amount_bdt");
  for (const p of (allPaid ?? []) as { creator_id: string; amount_bdt: number }[]) paid.set(p.creator_id, (paid.get(p.creator_id) ?? 0) + Number(p.amount_bdt));

  const due = cs
    .map((c) => ({ ...c, name: c.display_name ?? c.email ?? "Creator", balance: Math.round(((earned.get(c.id) ?? 0) - (paid.get(c.id) ?? 0)) * 100) / 100 }))
    .filter((c) => c.balance > 0)
    .sort((a, b) => b.balance - a.balance);
  const name = new Map(cs.map((c) => [c.id, c.display_name ?? c.email ?? "Creator"]));

  return (
    <div>
      <PageHeader eyebrow="Admin" title="Payouts" />
      <p className="mb-6 max-w-2xl text-sm text-muted">
        Creator shares are calculated automatically on every unlock. To pay a creator, send the money via UPI / bank transfer,
        then record it here with the UTR / transaction ID. Recorded payouts reduce their balance.
      </p>

      <h2 className="display mb-3 text-3xl">Balances due</h2>
      {due.length === 0 ? (
        <EmptyState title="Nobody is owed anything" />
      ) : (
        <div className="space-y-3">
          {due.map((c) => (
            <Card key={c.id} className="flex flex-wrap items-center gap-4 p-4">
              <div className="min-w-48 flex-1">
                <p className="font-semibold">{c.name}</p>
                <p className="font-mono text-xs text-muted">UPI / Payout {c.payout_bkash_number ?? "not set"}</p>
              </div>
              <p className="display text-3xl text-gold">{formatINR(c.balance)}</p>
              <PayoutForm creatorId={c.id} balance={c.balance} />
            </Card>
          ))}
        </div>
      )}

      <h2 className="display mb-3 mt-10 text-3xl">History</h2>
      {payoutRows.length === 0 ? (
        <EmptyState title="No payouts recorded" />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-line">
          <table className="w-full text-sm">
            <thead className="bg-surface text-left text-xs uppercase tracking-wider text-muted">
              <tr><th className="px-4 py-3">Date</th><th className="px-4 py-3">Creator</th><th className="px-4 py-3 text-right">Amount</th><th className="px-4 py-3">UTR / TrxID</th><th className="px-4 py-3">Note</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {payoutRows.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3 text-muted">{formatDate(p.paid_at)}</td>
                  <td className="px-4 py-3">{name.get(p.creator_id) ?? "—"}</td>
                  <td className="px-4 py-3 text-right font-semibold text-teal">{formatINR(p.amount_bdt)}</td>
                  <td className="px-4 py-3 font-mono text-xs">{p.reference}</td>
                  <td className="px-4 py-3 text-muted">{p.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
