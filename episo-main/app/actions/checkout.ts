"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertUser } from "@/lib/auth";
import { assertDemo } from "@/lib/mode";
import { adminClient } from "@/lib/supabase/admin";
import { newDemoTrxId, paymentProvider } from "@/lib/providers/payments";
import { normalisePayoutTarget } from "@/lib/format";
import type { ActionResult } from "./auth";

/**
 * Starts an unlock. The price is read from the database — the client never
 * sends an amount.
 */
export async function startCheckout(episodeId: string): Promise<ActionResult<{ redirectUrl: string }>> {
  const user = await assertUser();
  if (!z.uuid().safeParse(episodeId).success) return { ok: false, error: "Invalid episode." };
  const db = adminClient();

  const { data: ep } = await db
    .from("episodes")
    .select("id, number, title, price_bdt, status, series:series_id (id, title, status, free_episode_count, creator_id)")
    .eq("id", episodeId)
    .maybeSingle();
  const episode = ep as unknown as {
    id: string;
    number: number;
    title: string;
    price_bdt: number;
    status: string;
    series: { id: string; title: string; status: string; free_episode_count: number; creator_id: string };
  } | null;

  if (!episode || episode.status !== "approved" || episode.series.status !== "approved") {
    return { ok: false, error: "This episode is not available." };
  }
  if (episode.number <= episode.series.free_episode_count || episode.price_bdt <= 0) {
    return { ok: false, error: "This episode is free — no payment needed." };
  }
  if (episode.series.creator_id === user.id) return { ok: false, error: "You own this series." };

  const { data: existing } = await db.from("unlocks").select("episode_id").eq("user_id", user.id).eq("episode_id", episodeId).maybeSingle();
  if (existing) return { ok: false, error: "Already unlocked." };

  const { data: payment, error } = await db
    .from("payments")
    .insert({ user_id: user.id, episode_id: episodeId, amount_bdt: episode.price_bdt, provider: paymentProvider.id })
    .select("id")
    .single();
  if (error || !payment) return { ok: false, error: error?.message ?? "Could not start payment." };

  try {
    const { providerPaymentId, redirectUrl } = await paymentProvider.createPayment({
      paymentId: payment.id,
      amountBdt: episode.price_bdt,
      description: `${episode.series.title} · Ep ${episode.number}`,
    });
    await db.from("payments").update({ provider_payment_id: providerPaymentId }).eq("id", payment.id);
    return { ok: true, data: { redirectUrl } };
  } catch (e) {
    await db.from("payments").update({ status: "failed", completed_at: new Date().toISOString() }).eq("id", payment.id);
    return { ok: false, error: e instanceof Error ? e.message : "Payment provider error." };
  }
}

async function loadOwnInitiatedPayment(paymentId: string) {
  const user = await assertUser();
  if (!z.uuid().safeParse(paymentId).success) throw new Error("Invalid payment.");
  const { data } = await adminClient().from("payments").select("*").eq("id", paymentId).eq("user_id", user.id).maybeSingle();
  if (!data) throw new Error("Payment not found.");
  return data as { id: string; amount_bdt: number; status: string; episode_id: string; provider: string };
}

/** DEMO ONLY: the simulated wallet "Confirm" button. */
export async function completeDemoPayment(
  paymentId: string,
  wallet: string,
  simulateFailure = false,
): Promise<ActionResult<{ status: string }>> {
  assertDemo();
  try {
    const payment = await loadOwnInitiatedPayment(paymentId);
    if (payment.provider !== "demo") return { ok: false, error: "Not a demo payment." };
    if (payment.status === "success") return { ok: true, data: { status: "success" } };
    if (payment.status !== "initiated") return { ok: false, error: `Payment is ${payment.status}.` };

    const db = adminClient();
    if (simulateFailure) {
      await db
        .from("payments")
        .update({ status: "failed", completed_at: new Date().toISOString(), raw: { simulated: true, reason: "insufficient_balance" } })
        .eq("id", paymentId);
      return { ok: true, data: { status: "failed" } };
    }

    const payer = normalisePayoutTarget(wallet) ?? "demo@upi";
    const { data: confirmed, error } = await db.rpc("confirm_payment", {
      p_payment_id: paymentId,
      p_trx_id: newDemoTrxId(),
      p_amount: payment.amount_bdt, // demo "provider" reports the exact amount
      p_payer: payer,
      p_raw: { simulated: true, provider: "demo", at: new Date().toISOString() },
    });
    if (error) return { ok: false, error: error.message };
    const status = (confirmed as { status: string } | null)?.status ?? "failed";
    revalidatePath("/", "layout");
    return { ok: true, data: { status } };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Payment failed." };
  }
}

export async function cancelPayment(paymentId: string): Promise<ActionResult> {
  try {
    const payment = await loadOwnInitiatedPayment(paymentId);
    if (payment.status !== "initiated") return { ok: true };
    await adminClient()
      .from("payments")
      .update({ status: "cancelled", completed_at: new Date().toISOString() })
      .eq("id", paymentId)
      .eq("status", "initiated");
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not cancel." };
  }
}
