"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertUser } from "@/lib/auth";
import { adminClient } from "@/lib/supabase/admin";
import type { ActionResult } from "./auth";

const uuid = z.uuid();

/** Series is publicly visible (approved) — the only thing viewers may save/like. */
async function seriesIsPublic(seriesId: string) {
  const { data } = await adminClient().from("series").select("status").eq("id", seriesId).maybeSingle();
  return (data as { status: string } | null)?.status === "approved";
}

export async function toggleSaveSeries(seriesId: string): Promise<ActionResult<{ saved: boolean }>> {
  try {
    const user = await assertUser();
    if (!uuid.safeParse(seriesId).success || !(await seriesIsPublic(seriesId))) return { ok: false, error: "Series not found." };
    const db = adminClient();
    const { data: existing } = await db.from("saved_series").select("series_id").eq("user_id", user.id).eq("series_id", seriesId).maybeSingle();
    if (existing) {
      await db.from("saved_series").delete().eq("user_id", user.id).eq("series_id", seriesId);
    } else {
      const { error } = await db.from("saved_series").insert({ user_id: user.id, series_id: seriesId });
      if (error) throw error;
    }
    revalidatePath("/library");
    return { ok: true, data: { saved: !existing } };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not update your list." };
  }
}

export async function toggleLike(episodeId: string): Promise<ActionResult<{ liked: boolean; count: number }>> {
  try {
    const user = await assertUser();
    if (!uuid.safeParse(episodeId).success) return { ok: false, error: "Episode not found." };
    const db = adminClient();
    const { data: ep } = await db.from("episodes").select("series_id, status").eq("id", episodeId).maybeSingle();
    if (!ep || ep.status !== "approved" || !(await seriesIsPublic(ep.series_id))) return { ok: false, error: "Episode not found." };

    const { data: existing } = await db.from("episode_likes").select("episode_id").eq("user_id", user.id).eq("episode_id", episodeId).maybeSingle();
    if (existing) await db.from("episode_likes").delete().eq("user_id", user.id).eq("episode_id", episodeId);
    else await db.from("episode_likes").insert({ user_id: user.id, episode_id: episodeId });

    const { count } = await db.from("episode_likes").select("episode_id", { count: "exact", head: true }).eq("episode_id", episodeId);
    return { ok: true, data: { liked: !existing, count: count ?? 0 } };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not like." };
  }
}

const progressSchema = z.object({
  episodeId: z.uuid(),
  position: z.number().min(0).max(6 * 3600),
  duration: z.number().min(0).max(6 * 3600).nullable(),
});

/**
 * Called by the player every few seconds and on pause/end. Silently ignores
 * signed-out viewers and episodes the user can't watch.
 */
export async function saveProgress(input: z.input<typeof progressSchema>): Promise<ActionResult> {
  try {
    const user = await assertUser().catch(() => null);
    if (!user) return { ok: true };
    const v = progressSchema.parse(input);
    const db = adminClient();
    const { data: allowed } = await db.rpc("can_watch", { p_episode: v.episodeId, p_user: user.id });
    if (!allowed) return { ok: false, error: "Not allowed." };
    const { data: ep } = await db.from("episodes").select("series_id").eq("id", v.episodeId).single();

    const duration = v.duration && v.duration > 0 ? Math.round(v.duration) : null;
    const position = Math.round(v.position);
    const completed = !!duration && position >= duration - 3;
    const { error } = await db.from("watch_progress").upsert(
      {
        user_id: user.id,
        episode_id: v.episodeId,
        series_id: (ep as { series_id: string }).series_id,
        position_s: completed ? 0 : position,
        duration_s: duration,
        completed,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,episode_id" },
    );
    if (error) throw error;
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not save progress." };
  }
}

const profileSchema = z.object({ displayName: z.string().trim().min(2, "Name is too short").max(60) });

export async function updateProfile(input: z.input<typeof profileSchema>): Promise<ActionResult> {
  try {
    const user = await assertUser();
    const { displayName } = profileSchema.parse(input);
    const { error } = await adminClient().from("profiles").update({ display_name: displayName }).eq("id", user.id);
    if (error) throw error;
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (e) {
    return {
      ok: false,
      error: e instanceof z.ZodError ? e.issues[0]?.message ?? "Invalid name" : e instanceof Error ? e.message : "Could not save.",
    };
  }
}
