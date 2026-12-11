import { NextResponse, type NextRequest } from "next/server";
import { adminClient } from "@/lib/supabase/admin";
import { settleBkashPayment } from "@/lib/settle";

export const dynamic = "force-dynamic";

/**
 * bKash redirects the user here after they approve/cancel:
 *   /api/pay/bkash/callback?paymentID=…&status=success|failure|cancel
 * The query string is NOT trusted: the outcome comes from bKash's API.
 */
export async function GET(req: NextRequest) {
  const paymentID = req.nextUrl.searchParams.get("paymentID") ?? "";
  const status = req.nextUrl.searchParams.get("status") ?? "";
  const home = new URL("/", req.nextUrl.origin);
  if (!/^[A-Za-z0-9_-]{6,100}$/.test(paymentID)) return NextResponse.redirect(home);

  const { data } = await adminClient()
    .from("payments")
    .select("id, provider_payment_id, amount_bdt, status")
    .eq("provider", "bkash")
    .eq("provider_payment_id", paymentID)
    .maybeSingle();
  if (!data) return NextResponse.redirect(home);

  await settleBkashPayment(data, status === "success" ? "execute" : "query");
  return NextResponse.redirect(new URL(`/payment/result?pid=${data.id}`, req.nextUrl.origin));
}
