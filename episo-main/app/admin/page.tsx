import Link from "next/link";
import type { Metadata } from "next";
import { adminClient } from "@/lib/supabase/admin";
import { formatINR } from "@/lib/format";
import { bucketDaily } from "@/lib/chart";
import { DailyBars } from "@/components/daily-bars";
import { Card, PageHeader, Stat, buttonClass } from "@/components/ui";

export const metadata: Metadata = { title: "Admin" };
export const dynamic = "force-dynamic";

export default async function AdminOverview() {
  const db = adminClient();
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const [{ data: earnings }, { data: payouts }, pendingSeries, pendingEps, pendingCreators, { count: viewers }] = await Promise.all([
    db.from("earnings").select("gross_bdt, creator_amount_bdt, platform_amount_bdt, created_at"),
    db.from("payouts").select("amount_bdt"),
    db.from("series").select("id", { count: "exact", head: true }).eq("status", "pending"),
    db.from("episodes").select("id, series!inner(status)", { count: "exact", head: true }).eq("status", "pending").eq("series.status", "approved"),
    db.from("profiles").select("id", { count: "exact", head: true }).eq("creator_status", "pending"),
    db.from("profiles").select("id", { count: "exact", head: true }),
  ]);
  const rows = (earnings ?? []) as { gross_bdt: number; creator_amount_bdt: number; platform_amount_bdt: number; created_at: string }[];
  const gross = rows.reduce((a, r) => a + Number(r.gross_bdt), 0);
  const creatorTotal = rows.reduce((a, r) => a + Number(r.creator_amount_bdt), 0);
  const platform = rows.reduce((a, r) => a + Number(r.platform_amount_bdt), 0);
  const paid = ((payouts ?? []) as { amount_bdt: number }[]).reduce((a, p) => a + Number(p.amount_bdt), 0);
  const last30 = rows.filter((r) => r.created_at >= since);
  const daily = bucketDaily(last30, (r) => r.created_at, (r) => Number(r.gross_bdt));
  const toReview = (pendingSeries.count ?? 0) + (pendingEps.count ?? 0);

  return (
    <div>
      <PageHeader eyebrow="Admin" title="Overview" />
      {toReview + (pendingCreators.count ?? 0) > 0 && (
        <Card className="mb-6 flex flex-wrap items-center justify-between gap-3 border-gold/40 bg-gold/5 p-4">
          <p className="text-sm">
            <span className="font-semibold text-gold">{toReview}</span> item{toReview === 1 ? "" : "s"} waiting for review
            {pendingCreators.count ? <> · <span className="font-semibold text-gold">{pendingCreators.count}</span> creator application(s)</> : null}
          </p>
          <Link href={toReview ? "/admin/review" : "/admin/creators"} className={buttonClass("gold", "sm")}>Review now</Link>
        </Card>
      )}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Unlocks" value={rows.length.toLocaleString()} sub={`${viewers ?? 0} registered users`} />
        <Stat label="Gross revenue" value={formatINR(gross)} />
        <Stat label="Platform share" value={formatINR(platform)} tone="ember" />
        <Stat label="Owed to creators" value={formatINR(creatorTotal - paid)} tone="gold" sub={`${formatINR(paid)} already paid`} />
      </div>
      <Card className="mt-6 p-5">
        <p className="text-sm font-semibold">Unlock revenue per day (₹)</p>
        <p className="mb-3 text-xs text-muted">Last 30 days, gross</p>
        <DailyBars data={daily} valueLabel="Revenue" color="var(--color-ember)" />
      </Card>
    </div>
  );
}
