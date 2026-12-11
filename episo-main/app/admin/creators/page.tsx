import type { Metadata } from "next";
import { adminClient } from "@/lib/supabase/admin";
import { formatINR, formatDate } from "@/lib/format";
import { EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { CreatorActions } from "./creator-actions";
import type { Profile } from "@/lib/types";

export const metadata: Metadata = { title: "Creators" };
export const dynamic = "force-dynamic";

export default async function CreatorsPage() {
  const db = adminClient();
  const { data } = await db.from("profiles").select("*").neq("creator_status", "none").order("created_at", { ascending: false });
  const creators = (data ?? []) as Profile[];
  const ids = creators.map((c) => c.id);
  const [{ data: earnings }, { data: payouts }, { data: series }] = ids.length
    ? await Promise.all([
        db.from("earnings").select("creator_id, creator_amount_bdt").in("creator_id", ids),
        db.from("payouts").select("creator_id, amount_bdt").in("creator_id", ids),
        db.from("series").select("creator_id, status").in("creator_id", ids),
      ])
    : [{ data: [] }, { data: [] }, { data: [] }];

  const agg = new Map<string, { earned: number; paid: number; unlocks: number; live: number; total: number }>();
  const get = (id: string) => agg.get(id) ?? (agg.set(id, { earned: 0, paid: 0, unlocks: 0, live: 0, total: 0 }), agg.get(id)!);
  for (const e of (earnings ?? []) as { creator_id: string; creator_amount_bdt: number }[]) { const a = get(e.creator_id); a.earned += Number(e.creator_amount_bdt); a.unlocks++; }
  for (const p of (payouts ?? []) as { creator_id: string; amount_bdt: number }[]) get(p.creator_id).paid += Number(p.amount_bdt);
  for (const s of (series ?? []) as { creator_id: string; status: string }[]) { const a = get(s.creator_id); a.total++; if (s.status === "approved") a.live++; }

  return (
    <div>
      <PageHeader eyebrow="Admin" title="Creators" />
      {creators.length === 0 ? (
        <EmptyState title="No creators yet" />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-line">
          <table className="w-full text-sm">
            <thead className="bg-surface text-left text-xs uppercase tracking-wider text-muted">
              <tr>
                <th className="px-4 py-3">Creator</th><th className="px-4 py-3">UPI / Payout</th><th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Series (live)</th><th className="px-4 py-3 text-right">Unlocks</th>
                <th className="px-4 py-3 text-right">Earned</th><th className="px-4 py-3 text-right">Balance due</th><th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {creators.map((c) => {
                const a = agg.get(c.id) ?? { earned: 0, paid: 0, unlocks: 0, live: 0, total: 0 };
                return (
                  <tr key={c.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold">{c.display_name ?? "—"}</p>
                      <p className="text-xs text-muted">{c.email} · joined {formatDate(c.created_at)}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">{c.payout_bkash_number ?? "—"}</td>
                    <td className="px-4 py-3"><StatusBadge status={c.role === "admin" ? "admin" : c.creator_status} /></td>
                    <td className="px-4 py-3 text-right">{a.total} ({a.live})</td>
                    <td className="px-4 py-3 text-right">{a.unlocks}</td>
                    <td className="px-4 py-3 text-right">{formatINR(a.earned)}</td>
                    <td className="px-4 py-3 text-right font-semibold text-gold">{formatINR(a.earned - a.paid)}</td>
                    <td className="px-4 py-3 text-right">{c.role !== "admin" && <CreatorActions id={c.id} status={c.creator_status} />}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
