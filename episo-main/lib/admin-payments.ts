import "server-only";
import { adminClient } from "@/lib/supabase/admin";

export interface PaymentFilters {
  status?: string;
  from?: string; // yyyy-mm-dd
  to?: string;
}

export interface LedgerRow {
  id: string;
  created_at: string;
  status: string;
  provider: string;
  amount_bdt: number;
  provider_trx_id: string | null;
  payer_account: string | null;
  viewer: string;
  series: string;
  episode: number;
  creator: string;
  creator_share: number | null;
  platform_share: number | null;
}

/** Payment ledger for the admin, joined with viewer, episode, creator and split. */
export async function loadLedger(f: PaymentFilters, limit = 500): Promise<LedgerRow[]> {
  const db = adminClient();
  let q = db
    .from("payments")
    .select("id, created_at, status, provider, amount_bdt, provider_trx_id, payer_account, user_id, episode:episode_id (number, series:series_id (title, creator_id))")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (f.status && ["initiated", "success", "failed", "cancelled"].includes(f.status)) q = q.eq("status", f.status);
  if (f.from && /^\d{4}-\d{2}-\d{2}$/.test(f.from)) q = q.gte("created_at", `${f.from}T00:00:00Z`);
  if (f.to && /^\d{4}-\d{2}-\d{2}$/.test(f.to)) q = q.lte("created_at", `${f.to}T23:59:59Z`);
  const { data } = await q;
  type Raw = {
    id: string; created_at: string; status: string; provider: string; amount_bdt: number; provider_trx_id: string | null; payer_account: string | null; user_id: string;
    episode: { number: number; series: { title: string; creator_id: string } };
  };
  const rows = (data ?? []) as unknown as Raw[];
  if (rows.length === 0) return [];

  const ids = [...new Set(rows.flatMap((r) => [r.user_id, r.episode.series.creator_id]))];
  const [{ data: people }, { data: splits }] = await Promise.all([
    db.from("profiles").select("id, display_name, email").in("id", ids),
    db.from("earnings").select("payment_id, creator_amount_bdt, platform_amount_bdt").in("payment_id", rows.map((r) => r.id)),
  ]);
  const who = new Map(((people ?? []) as { id: string; display_name: string | null; email: string | null }[]).map((p) => [p.id, p.display_name ?? p.email ?? "—"]));
  const split = new Map(((splits ?? []) as { payment_id: string; creator_amount_bdt: number; platform_amount_bdt: number }[]).map((s) => [s.payment_id, s]));

  return rows.map((r) => ({
    id: r.id,
    created_at: r.created_at,
    status: r.status,
    provider: r.provider,
    amount_bdt: r.amount_bdt,
    provider_trx_id: r.provider_trx_id,
    payer_account: r.payer_account,
    viewer: who.get(r.user_id) ?? "—",
    series: r.episode.series.title,
    episode: r.episode.number,
    creator: who.get(r.episode.series.creator_id) ?? "—",
    creator_share: split.has(r.id) ? Number(split.get(r.id)!.creator_amount_bdt) : null,
    platform_share: split.has(r.id) ? Number(split.get(r.id)!.platform_amount_bdt) : null,
  }));
}
