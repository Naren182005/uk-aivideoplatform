"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertAdmin } from "@/lib/auth";
import { adminClient } from "@/lib/supabase/admin";
import type { ActionResult } from "./auth";

const fail = (e: unknown): { ok: false; error: string } => ({
  ok: false,
  error: e instanceof z.ZodError ? e.issues[0]?.message ?? "Invalid input" : e instanceof Error ? e.message : "Something went wrong",
});

const reviewSchema = z.object({
  id: z.uuid(),
  decision: z.enum(["approved", "rejected"]),
  reason: z.string().trim().max(500).optional(),
});

/** Approving a series also approves its pending episodes (reviewed together). */
export async function reviewSeries(input: z.input<typeof reviewSchema>): Promise<ActionResult> {
  try {
    await assertAdmin();
    const v = reviewSchema.parse(input);
    if (v.decision === "rejected" && !v.reason) throw new Error("Give the creator a reason for rejecting.");
    const db = adminClient();
    const { data: s } = await db.from("series").select("published_at, creator_id").eq("id", v.id).maybeSingle();
    if (!s) throw new Error("Series not found.");

    const { error } = await db
      .from("series")
      .update({
        status: v.decision,
        reject_reason: v.decision === "rejected" ? v.reason : null,
        published_at: v.decision === "approved" ? (s.published_at ?? new Date().toISOString()) : s.published_at,
      })
      .eq("id", v.id);
    if (error) throw error;
    if (v.decision === "approved") {
      await Promise.all([
        db.from("episodes").update({ status: "approved", reject_reason: null }).eq("series_id", v.id).eq("status", "pending"),
        db.from("profiles").update({ creator_status: "active" }).eq("id", s.creator_id).eq("creator_status", "pending"),
      ]);
    }
    revalidatePath("/admin", "layout");
    revalidatePath("/");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function reviewEpisode(input: z.input<typeof reviewSchema>): Promise<ActionResult> {
  try {
    await assertAdmin();
    const v = reviewSchema.parse(input);
    if (v.decision === "rejected" && !v.reason) throw new Error("Give the creator a reason for rejecting.");
    const { error } = await adminClient()
      .from("episodes")
      .update({ status: v.decision, reject_reason: v.decision === "rejected" ? v.reason : null })
      .eq("id", v.id);
    if (error) throw error;
    revalidatePath("/admin", "layout");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function setCreatorStatus(userId: string, status: "active" | "suspended" | "pending"): Promise<ActionResult> {
  try {
    const admin = await assertAdmin();
    z.uuid().parse(userId);
    z.enum(["active", "suspended", "pending"]).parse(status);
    if (userId === admin.id) throw new Error("You can't change your own creator status here.");
    const db = adminClient();
    const { error } = await db.from("profiles").update({ creator_status: status, role: "creator" }).eq("id", userId).neq("role", "admin");
    if (error) throw error;
    // Suspending hides the creator's series from the feed.
    if (status === "suspended") {
      await db.from("series").update({ status: "rejected", reject_reason: "Creator suspended" }).eq("creator_id", userId).eq("status", "approved");
    }
    revalidatePath("/admin/creators");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

const payoutSchema = z.object({
  creatorId: z.uuid(),
  amount: z.coerce.number().positive("Amount must be positive").multipleOf(0.01),
  reference: z.string().trim().min(3, "Add the UPI / payout transaction ID").max(80),
  note: z.string().trim().max(300).optional(),
});

export async function recordPayout(input: z.input<typeof payoutSchema>): Promise<ActionResult> {
  try {
    const admin = await assertAdmin();
    const v = payoutSchema.parse(input);
    const db = adminClient();
    const [{ data: earned }, { data: paid }] = await Promise.all([
      db.from("earnings").select("creator_amount_bdt").eq("creator_id", v.creatorId),
      db.from("payouts").select("amount_bdt").eq("creator_id", v.creatorId),
    ]);
    const sum = (rows: { [k: string]: number | string }[] | null, k: string) => (rows ?? []).reduce((a, r) => a + Number(r[k]), 0);
    const balance = sum(earned, "creator_amount_bdt") - sum(paid, "amount_bdt");
    if (v.amount > balance + 0.001) throw new Error(`Amount exceeds the balance due (₹${balance.toFixed(2)}).`);

    const { error } = await db.from("payouts").insert({
      creator_id: v.creatorId,
      amount_bdt: v.amount,
      reference: v.reference,
      note: v.note ?? null,
      created_by: admin.id,
    });
    if (error) throw error;
    revalidatePath("/admin", "layout");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

const settingsSchema = z.object({
  revenueSharePct: z.coerce.number().min(0).max(100),
  defaultFreeEpisodes: z.coerce.number().int().min(1).max(3),
});

export async function updateSettings(input: z.input<typeof settingsSchema>): Promise<ActionResult> {
  try {
    await assertAdmin();
    const v = settingsSchema.parse(input);
    const { error } = await adminClient()
      .from("settings")
      .update({ revenue_share_pct: v.revenueSharePct, default_free_episodes: v.defaultFreeEpisodes, updated_at: new Date().toISOString() })
      .eq("id", 1);
    if (error) throw error;
    revalidatePath("/admin/settings");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

const episodePriceSchema = z.object({
  episodeId: z.uuid(),
  priceBdt: z.coerce.number().int().min(1, "Price must be at least ₹1").max(1000, "Price cannot exceed ₹1000"),
});

export async function updateEpisodePrice(input: z.input<typeof episodePriceSchema>): Promise<ActionResult> {
  try {
    await assertAdmin();
    const v = episodePriceSchema.parse(input);
    const db = adminClient();
    const { data: ep, error: fetchErr } = await db
      .from("episodes")
      .select("id, series_id, number, series:series_id (free_episode_count)")
      .eq("id", v.episodeId)
      .maybeSingle();
    if (fetchErr || !ep) throw new Error("Episode not found.");
    const freeCount = (ep.series as unknown as { free_episode_count: number } | null)?.free_episode_count ?? 0;
    if (ep.number <= freeCount) throw new Error("Free episodes cannot be priced.");

    const { error } = await db.from("episodes").update({ price_bdt: v.priceBdt }).eq("id", v.episodeId);
    if (error) throw error;
    revalidatePath("/admin", "layout");
    revalidatePath(`/series/${ep.series_id}`);
    revalidatePath(`/watch/${ep.id}`);
    revalidatePath("/");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}
