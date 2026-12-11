import "server-only";
import { adminClient } from "@/lib/supabase/admin";
import { bkashQuery, bkashSettle, type BkashPaymentState } from "@/lib/providers/bkash";
import { razorpayGetLink, type RazorpayPaymentLink } from "@/lib/providers/razorpay";

type PayRow = { id: string; provider_payment_id: string | null; amount_bdt: number; status: string };
export type SettleOutcome = "success" | "failed" | "cancelled" | "initiated";

/**
 * Brings one bKash payment to its final state, trusting ONLY what the bKash
 * API reports (never the callback's query string).
 *  - mode "execute": user came back with status=success → execute, fall back to query
 *  - mode "query":   cancel/failure callbacks and the reconcile cron → query only
 * Idempotent: confirm_payment() ignores repeats, and failure updates only touch
 * payments that are still `initiated`.
 */
export async function settleBkashPayment(p: PayRow, mode: "execute" | "query", opts: { giveUp?: boolean } = {}): Promise<SettleOutcome> {
  if (p.status !== "initiated") return p.status as SettleOutcome;
  if (!p.provider_payment_id) return markFinal(p.id, "failed", { error: "no_provider_payment_id" });

  let state: BkashPaymentState;
  try {
    state = mode === "execute" ? await bkashSettle(p.provider_payment_id) : await bkashQuery(p.provider_payment_id);
  } catch (e) {
    // Can't reach bKash: leave it for the reconcile job.
    console.error("[bkash] settle error", p.id, e);
    return "initiated";
  }

  const ts = (state.transactionStatus ?? "").toLowerCase();
  if (ts === "completed" && state.trxID) {
    const amount = Math.round(Number.parseFloat(state.amount ?? "0"));
    const { data, error } = await adminClient().rpc("confirm_payment", {
      p_payment_id: p.id,
      p_trx_id: state.trxID,
      p_amount: amount, // bKash's amount; a mismatch marks the payment failed
      p_payer: state.customerMsisdn ?? state.payerAccount ?? null,
      p_raw: state as unknown as Record<string, unknown>,
    });
    if (error) {
      console.error("[bkash] confirm_payment error", p.id, error.message);
      return reread(p.id);
    }
    return ((data as { status?: string } | null)?.status ?? "failed") as SettleOutcome;
  }

  if (ts === "initiated" || ts === "inprogress" || ts === "") {
    // User hasn't finished on bKash yet. The cron gives up after a while.
    return opts.giveUp ? markFinal(p.id, "cancelled", state) : "initiated";
  }
  return markFinal(p.id, ts === "cancelled" ? "cancelled" : "failed", state);
}

async function markFinal(id: string, status: "failed" | "cancelled", raw: unknown): Promise<SettleOutcome> {
  await adminClient()
    .from("payments")
    .update({ status, raw, completed_at: new Date().toISOString() })
    .eq("id", id)
    .eq("status", "initiated");
  return reread(id);
}

async function reread(id: string): Promise<SettleOutcome> {
  const { data } = await adminClient().from("payments").select("status").eq("id", id).maybeSingle();
  return ((data as { status?: string } | null)?.status ?? "failed") as SettleOutcome;
}

/**
 * Brings one Razorpay payment link to its final state, trusting ONLY what
 * Razorpay's API reports (never the callback query string).
 */
export async function settleRazorpayPayment(p: PayRow, opts: { giveUp?: boolean } = {}): Promise<SettleOutcome> {
  if (p.status !== "initiated") return p.status as SettleOutcome;
  if (!p.provider_payment_id) return markFinal(p.id, "failed", { error: "no_provider_payment_id" });

  let link: RazorpayPaymentLink;
  try {
    link = await razorpayGetLink(p.provider_payment_id);
  } catch (e) {
    console.error("[razorpay] settle error", p.id, e);
    return "initiated";
  }

  const st = (link.status ?? "").toLowerCase();
  if (st === "paid") {
    const captured = link.payments?.find((x) => x.status === "captured") ?? link.payments?.[0];
    const trxId = captured?.payment_id ?? link.id;
    const amountInr = Math.round((link.amount_paid ?? link.amount ?? 0) / 100);
    const { data, error } = await adminClient().rpc("confirm_payment", {
      p_payment_id: p.id,
      p_trx_id: trxId,
      p_amount: amountInr,
      p_payer: captured?.method ?? "upi",
      p_raw: link as unknown as Record<string, unknown>,
    });
    if (error) {
      console.error("[razorpay] confirm_payment error", p.id, error.message);
      return reread(p.id);
    }
    return ((data as { status?: string } | null)?.status ?? "failed") as SettleOutcome;
  }

  if (st === "created" || st === "partially_paid" || st === "") {
    return opts.giveUp ? markFinal(p.id, "cancelled", link) : "initiated";
  }
  return markFinal(p.id, st === "cancelled" || st === "expired" ? "cancelled" : "failed", link);
}
