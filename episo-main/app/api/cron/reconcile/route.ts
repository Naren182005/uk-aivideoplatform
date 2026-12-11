import { NextResponse, type NextRequest } from "next/server";
import { adminClient } from "@/lib/supabase/admin";
import { settleBkashPayment, settleRazorpayPayment } from "@/lib/settle";
import { bkashConfigured } from "@/lib/providers/bkash";
import { razorpayConfigured } from "@/lib/providers/razorpay";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MIN_AGE_MS = 5 * 60_000; // give the callback a chance first
const GIVE_UP_MS = 60 * 60_000; // still pending after 1h → cancelled

/**
 * Settles Razorpay (and any legacy bKash) payments whose callback never arrived.
 * Called by Vercel Cron (Authorization: Bearer $CRON_SECRET) or any scheduler.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const hasRazorpay = razorpayConfigured();
  const hasBkash = bkashConfigured();
  if (!hasRazorpay && !hasBkash) return NextResponse.json({ skipped: "payment_provider_not_configured" });

  const { data, error } = await adminClient()
    .from("payments")
    .select("id, provider, provider_payment_id, amount_bdt, status, created_at")
    .in("provider", ["razorpay", "bkash"])
    .eq("status", "initiated")
    .lt("created_at", new Date(Date.now() - MIN_AGE_MS).toISOString())
    .order("created_at", { ascending: true })
    .limit(50);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const counts: Record<string, number> = {};
  for (const p of data ?? []) {
    const giveUp = Date.now() - new Date(p.created_at).getTime() > GIVE_UP_MS;
    if (p.provider === "razorpay" && hasRazorpay) {
      const outcome = await settleRazorpayPayment(p, { giveUp });
      counts[outcome] = (counts[outcome] ?? 0) + 1;
    } else if (p.provider === "bkash" && hasBkash) {
      const outcome = await settleBkashPayment(p, "execute", { giveUp });
      counts[outcome] = (counts[outcome] ?? 0) + 1;
    }
  }
  return NextResponse.json({ checked: data?.length ?? 0, ...counts });
}
