import { NextResponse, type NextRequest } from "next/server";
import { adminClient } from "@/lib/supabase/admin";
import { settleRazorpayPayment } from "@/lib/settle";

export const dynamic = "force-dynamic";

/**
 * Razorpay Payment Links redirects the user here after payment/cancel:
 *   /api/pay/razorpay/callback?razorpay_payment_link_id=…&razorpay_payment_link_status=…
 * The query string is NOT trusted: the outcome comes from Razorpay's API.
 */
export async function GET(req: NextRequest) {
  const linkId = req.nextUrl.searchParams.get("razorpay_payment_link_id") ?? "";
  const home = new URL("/", req.nextUrl.origin);
  if (!/^[A-Za-z0-9_-]{6,100}$/.test(linkId)) return NextResponse.redirect(home);

  const { data } = await adminClient()
    .from("payments")
    .select("id, provider_payment_id, amount_bdt, status")
    .eq("provider", "razorpay")
    .eq("provider_payment_id", linkId)
    .maybeSingle();
  if (!data) return NextResponse.redirect(home);

  await settleRazorpayPayment(data);
  return NextResponse.redirect(new URL(`/payment/result?pid=${data.id}`, req.nextUrl.origin));
}
