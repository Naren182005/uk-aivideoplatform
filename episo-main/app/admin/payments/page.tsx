import type { Metadata } from "next";
import { Download } from "lucide-react";
import { loadLedger, type PaymentFilters } from "@/lib/admin-payments";
import { formatINR, formatDate } from "@/lib/format";
import { Badge, Button, EmptyState, Input, PageHeader, Select, StatusBadge, buttonClass } from "@/components/ui";

export const metadata: Metadata = { title: "Payments" };
export const dynamic = "force-dynamic";

export default async function PaymentsPage({ searchParams }: { searchParams: Promise<PaymentFilters> }) {
  const f = await searchParams;
  const rows = await loadLedger(f);
  const success = rows.filter((r) => r.status === "success");
  const total = success.reduce((a, r) => a + r.amount_bdt, 0);
  const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v) as [string, string][]).toString();

  return (
    <div>
      <PageHeader eyebrow="Admin" title="Payments">
        <a href={`/api/admin/payments.csv${qs ? `?${qs}` : ""}`} className={buttonClass("outline", "sm")}>
          <Download className="h-4 w-4" /> Export CSV
        </a>
      </PageHeader>

      {/* Filters: one row above the table */}
      <form className="mb-5 flex flex-wrap items-end gap-3">
        <label className="space-y-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">Status</span>
          <Select name="status" defaultValue={f.status ?? ""} className="h-9 w-36">
            <option value="">All</option>
            <option value="success">Success</option>
            <option value="initiated">Initiated</option>
            <option value="failed">Failed</option>
            <option value="cancelled">Cancelled</option>
          </Select>
        </label>
        <label className="space-y-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">From</span>
          <Input type="date" name="from" defaultValue={f.from} className="h-9 w-40" />
        </label>
        <label className="space-y-1">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">To</span>
          <Input type="date" name="to" defaultValue={f.to} className="h-9 w-40" />
        </label>
        <Button size="sm" variant="outline" type="submit">Apply</Button>
        <p className="ml-auto text-sm text-muted">
          {success.length} successful · <span className="font-semibold text-ink">{formatINR(total)}</span>
        </p>
      </form>

      {rows.length === 0 ? (
        <EmptyState title="No payments match" />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-line">
          <table className="w-full whitespace-nowrap text-sm">
            <thead className="bg-surface text-left text-xs uppercase tracking-wider text-muted">
              <tr>
                <th className="px-4 py-3">Date</th><th className="px-4 py-3">Viewer</th><th className="px-4 py-3">Episode</th><th className="px-4 py-3">Creator</th>
                <th className="px-4 py-3 text-right">Amount</th><th className="px-4 py-3 text-right">Creator</th><th className="px-4 py-3 text-right">Platform</th>
                <th className="px-4 py-3">Status</th><th className="px-4 py-3">Transaction</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-surface/60">
                  <td className="px-4 py-3 text-muted">{formatDate(r.created_at)}</td>
                  <td className="px-4 py-3">{r.viewer}</td>
                  <td className="px-4 py-3">{r.series} · Ep {r.episode}</td>
                  <td className="px-4 py-3 text-muted">{r.creator}</td>
                  <td className="px-4 py-3 text-right font-semibold">{formatINR(r.amount_bdt)}</td>
                  <td className="px-4 py-3 text-right text-teal">{r.creator_share !== null ? formatINR(r.creator_share) : "—"}</td>
                  <td className="px-4 py-3 text-right">{r.platform_share !== null ? formatINR(r.platform_share) : "—"}</td>
                  <td className="px-4 py-3"><StatusBadge status={r.status} /> {r.provider === "demo" && <Badge>demo</Badge>}</td>
                  <td className="px-4 py-3 font-mono text-xs text-muted">{r.provider_trx_id ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
