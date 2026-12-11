"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertActiveCreator, assertUser } from "@/lib/auth";
import { adminClient } from "@/lib/supabase/admin";
import { normalisePayoutTarget } from "@/lib/format";
import { copyFromUrl, createDirectUpload, deleteStreamVideo, getStreamVideo, streamConfigured } from "@/lib/providers/stream";
import type { ActionResult } from "./auth";

const fail = (e: unknown): { ok: false; error: string } => ({
  ok: false,
  error: e instanceof z.ZodError ? e.issues[0]?.message ?? "Invalid input" : e instanceof Error ? e.message : "Something went wrong",
});

async function assertOwnsSeries(seriesId: string, userId: string, isAdmin: boolean) {
  const { data } = await adminClient().from("series").select("id, creator_id, status").eq("id", seriesId).maybeSingle();
  if (!data) throw new Error("Series not found.");
  if (!isAdmin && data.creator_id !== userId) throw new Error("Not your series.");
  return data as { id: string; creator_id: string; status: string };
}

// ── Onboarding ───────────────────────────────────────────────────────
const onboardSchema = z.object({
  displayName: z.string().trim().min(2, "Name is too short").max(60),
  bkash: z.string().refine((v) => normalisePayoutTarget(v) !== null, "Enter a valid UPI ID (name@upi) or phone number"),
});

export async function becomeCreator(input: z.input<typeof onboardSchema>): Promise<ActionResult> {
  try {
    const user = await assertUser();
    const { displayName, bkash } = onboardSchema.parse(input);
    const { error } = await adminClient()
      .from("profiles")
      .update({
        display_name: displayName,
        payout_bkash_number: normalisePayoutTarget(bkash),
        role: user.role === "admin" ? "admin" : "creator",
        // Same as production in every mode: an admin reviews and activates creators.
        creator_status: user.role === "admin" ? "active" : "pending",
      })
      .eq("id", user.id);
    if (error) throw error;
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

// ── Series ───────────────────────────────────────────────────────────
const seriesSchema = z.object({
  id: z.uuid().optional(),
  title: z.string().trim().min(1, "Title is required").max(120),
  description: z.string().trim().max(2000).default(""),
  genre: z.string().trim().min(1).max(40).default("Drama"),
  freeEpisodes: z.coerce.number().int().min(1).max(3),
  accentHue: z.coerce.number().int().min(0).max(359),
  coverUrl: z.url().nullable().optional(),
});

export async function saveSeries(input: z.input<typeof seriesSchema>): Promise<ActionResult<{ id: string }>> {
  try {
    const user = await assertActiveCreator();
    const v = seriesSchema.parse(input);
    const row = {
      title: v.title,
      description: v.description,
      genre: v.genre,
      free_episode_count: v.freeEpisodes,
      accent_hue: v.accentHue,
      cover_url: v.coverUrl ?? null,
    };
    const db = adminClient();
    if (v.id) {
      await assertOwnsSeries(v.id, user.id, user.role === "admin");
      const { error } = await db.from("series").update(row).eq("id", v.id);
      if (error) throw error;
      revalidatePath(`/creator/series/${v.id}`);
      return { ok: true, data: { id: v.id } };
    }
    const { data, error } = await db.from("series").insert({ ...row, creator_id: user.id }).select("id").single();
    if (error) throw error;
    revalidatePath("/creator");
    return { ok: true, data: { id: data.id } };
  } catch (e) {
    return fail(e);
  }
}

export async function submitSeriesForReview(seriesId: string): Promise<ActionResult> {
  try {
    const user = await assertActiveCreator();
    const s = await assertOwnsSeries(seriesId, user.id, user.role === "admin");
    const db = adminClient();
    const { count } = await db.from("episodes").select("id", { count: "exact", head: true }).eq("series_id", seriesId);
    if (!count) throw new Error("Add at least one episode before submitting.");

    if (s.status === "draft" || s.status === "rejected") {
      await db.from("series").update({ status: "pending", reject_reason: null }).eq("id", seriesId);
    }
    await db.from("episodes").update({ status: "pending", reject_reason: null }).eq("series_id", seriesId).in("status", ["draft", "rejected"]);
    revalidatePath(`/creator/series/${seriesId}`);
    revalidatePath("/admin/review");
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

// ── Uploads (browser → Supabase Storage via signed upload URL) ───────
const EXT_OK = /^(mp4|webm|mov)$/i;

export type VideoUploadTarget =
  | { kind: "storage"; path: string; token: string }
  | { kind: "stream"; uid: string; uploadURL: string };

/**
 * Where the browser should send the file:
 *  - Cloudflare Stream (when configured): one-time direct-upload URL
 *  - otherwise Supabase Storage: signed upload URL into the private bucket
 */
export async function createVideoUploadUrl(seriesId: string, filename: string): Promise<ActionResult<VideoUploadTarget>> {
  try {
    const user = await assertActiveCreator();
    const series = await assertOwnsSeries(seriesId, user.id, user.role === "admin");
    const ext = filename.split(".").pop() ?? "mp4";
    if (!EXT_OK.test(ext)) throw new Error("Upload an MP4, WebM or MOV file.");
    if (streamConfigured()) {
      const { uid, uploadURL } = await createDirectUpload({ creatorId: series.creator_id, seriesId, name: filename.slice(0, 100) });
      return { ok: true, data: { kind: "stream", uid, uploadURL } };
    }
    const path = `${user.id}/${seriesId}/${randomUUID()}.${ext.toLowerCase()}`;
    const { data, error } = await adminClient().storage.from("videos").createSignedUploadUrl(path);
    if (error || !data) throw error ?? new Error("Could not create upload URL");
    return { ok: true, data: { kind: "storage", path, token: data.token } };
  } catch (e) {
    return fail(e);
  }
}

export async function createCoverUploadUrl(seriesId: string | undefined, filename: string): Promise<ActionResult<{ path: string; token: string; publicUrl: string }>> {
  try {
    const user = await assertActiveCreator();
    if (seriesId) {
      await assertOwnsSeries(seriesId, user.id, user.role === "admin");
    }
    const ext = (filename.split(".").pop() ?? "jpg").toLowerCase();
    if (!/^(jpe?g|png|webp)$/.test(ext)) throw new Error("Upload a JPG, PNG or WebP image.");
    const folder = seriesId ?? "drafts";
    const path = `${user.id}/${folder}/${randomUUID()}.${ext}`;
    const db = adminClient();
    const { data, error } = await db.storage.from("covers").createSignedUploadUrl(path);
    if (error || !data) throw error ?? new Error("Could not create upload URL");
    const publicUrl = db.storage.from("covers").getPublicUrl(path).data.publicUrl;
    return { ok: true, data: { path, token: data.token, publicUrl } };
  } catch (e) {
    return fail(e);
  }
}

// ── Episodes ─────────────────────────────────────────────────────────
const episodeSchema = z
  .object({
    seriesId: z.uuid(),
    title: z.string().trim().min(1, "Title is required").max(120),
    description: z.string().trim().max(1000).default(""),
    priceBdt: z.coerce.number().int().min(1, "Price must be at least ₹1").max(1000),
    source: z.enum(["storage", "url", "stream"]),
    ref: z.string().min(1, "Add a video"),
    durationS: z.coerce.number().int().min(1).max(60 * 60).nullable().optional(),
  })
  .refine((v) => v.source !== "url" || /^https:\/\/.+/i.test(v.ref), { message: "Video URL must start with https://", path: ["ref"] });

export async function addEpisode(input: z.input<typeof episodeSchema>): Promise<ActionResult<{ id: string }>> {
  try {
    const user = await assertActiveCreator();
    const v = episodeSchema.parse(input);
    const series = await assertOwnsSeries(v.seriesId, user.id, user.role === "admin");
    if (v.source === "storage" && !v.ref.startsWith(`${series.creator_id}/${v.seriesId}/`)) {
      throw new Error("Invalid upload reference.");
    }
    let source: "storage" | "url" | "stream" = v.source;
    let ref = v.ref;
    let durationS = v.durationS ?? null;
    if (source === "stream") {
      // The uid must be a video this creator uploaded for this series.
      if (!streamConfigured()) throw new Error("Video hosting is not configured.");
      const video = await getStreamVideo(ref).catch(() => null);
      if (!video || video.meta?.creatorId !== series.creator_id || video.meta?.seriesId !== v.seriesId) {
        throw new Error("Invalid upload reference.");
      }
      if (video.readyToStream && video.duration > 0) durationS = Math.round(video.duration);
    } else if (source === "url" && streamConfigured()) {
      // Import pasted links into Stream so playback is signed and protected.
      const video = await copyFromUrl(ref, { creatorId: series.creator_id, seriesId: v.seriesId });
      source = "stream";
      ref = video.uid;
    }
    const db = adminClient();
    const { data: last } = await db.from("episodes").select("number").eq("series_id", v.seriesId).order("number", { ascending: false }).limit(1).maybeSingle();
    const number = ((last as { number: number } | null)?.number ?? 0) + 1;

    const { data: ep, error } = await db
      .from("episodes")
      .insert({
        series_id: v.seriesId,
        number,
        title: v.title,
        description: v.description,
        price_bdt: v.priceBdt,
        duration_s: durationS,
        // New episodes on a live series go straight to the review queue.
        status: series.status === "approved" || series.status === "pending" ? "pending" : "draft",
      })
      .select("id")
      .single();
    if (error) throw error;

    const { error: mErr } = await db.from("episode_media").insert({ episode_id: ep.id, source, ref });
    if (mErr) {
      await db.from("episodes").delete().eq("id", ep.id);
      throw mErr;
    }
    revalidatePath(`/creator/series/${v.seriesId}`);
    return { ok: true, data: { id: ep.id } };
  } catch (e) {
    return fail(e);
  }
}

const episodeUpdateSchema = z.object({
  id: z.uuid(),
  title: z.string().trim().min(1).max(120),
  priceBdt: z.coerce.number().int().min(1).max(1000),
});

export async function updateEpisode(input: z.input<typeof episodeUpdateSchema>): Promise<ActionResult> {
  try {
    const user = await assertActiveCreator();
    const v = episodeUpdateSchema.parse(input);
    const db = adminClient();
    const { data: ep } = await db.from("episodes").select("series_id").eq("id", v.id).maybeSingle();
    if (!ep) throw new Error("Episode not found.");
    await assertOwnsSeries(ep.series_id, user.id, user.role === "admin");
    const { error } = await db.from("episodes").update({ title: v.title, price_bdt: v.priceBdt }).eq("id", v.id);
    if (error) throw error;
    revalidatePath(`/creator/series/${ep.series_id}`);
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}

export async function deleteEpisode(episodeId: string): Promise<ActionResult> {
  try {
    const user = await assertActiveCreator();
    const db = adminClient();
    const { data: ep } = await db.from("episodes").select("series_id").eq("id", episodeId).maybeSingle();
    if (!ep) throw new Error("Episode not found.");
    await assertOwnsSeries(ep.series_id, user.id, user.role === "admin");
    const { count } = await db.from("payments").select("id", { count: "exact", head: true }).eq("episode_id", episodeId);
    if (count) throw new Error("This episode has payments and can't be deleted. Ask an admin to reject it instead.");

    const { data: media } = await db.from("episode_media").select("source, ref").eq("episode_id", episodeId).maybeSingle();
    const { error } = await db.from("episodes").delete().eq("id", episodeId);
    if (error) throw error;
    if (media?.source === "storage") await db.storage.from("videos").remove([media.ref]);
    if (media?.source === "stream") await deleteStreamVideo(media.ref);
    revalidatePath(`/creator/series/${ep.series_id}`);
    return { ok: true };
  } catch (e) {
    return fail(e);
  }
}
