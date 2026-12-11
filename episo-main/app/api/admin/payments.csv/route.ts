import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { loadLedger } from "@/lib/admin-payments";

export const dynamic = "force-dynamic";

const esc = (v: unknown) => {
  const s = v === null || v === undefined ? "" : String(v);
  // Quote, and neutralise spreadsheet formula injection.
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
};

export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (user?.role !== "admin") return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const p = req.nextUrl.searchParams;
  const rows = await loadLedger({ status: p.get("status") ?? undefined, from: p.get("from") ?? undefined, to: p.get("to") ?? undefined }, 10_000);

  const header = ["payment_id", "created_at", "status", "provider", "amount_bdt", "creator_share_bdt", "platform_share_bdt", "viewer", "payer_account", "series", "episode", "creator", "transaction_id"];
  const lines = rows.map((r) =>
    [r.id, r.created_at, r.status, r.provider, r.amount_bdt, r.creator_share, r.platform_share, r.viewer, r.payer_account, r.series, r.episode, r.creator, r.provider_trx_id].map(esc).join(","),
  );
  const csv = [header.join(","), ...lines].join("\r\n");
  const date = new Date().toISOString().slice(0, 10);
  return new NextResponse("﻿" + csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="epiearn-payments-${date}.csv"`,
    },
  });
}
