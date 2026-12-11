import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { adminClient } from "@/lib/supabase/admin";
import { resolvePlayback, type MediaSource } from "@/lib/providers/video";

export const dynamic = "force-dynamic";

/**
 * Returns a playable source for an episode ONLY if the caller may watch it
 * (free episode, unlocked, owner, or admin). Locked → 402/401.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ episodeId: string }> }) {
  const { episodeId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(episodeId)) return NextResponse.json({ error: "bad_request" }, { status: 400 });

  const user = await getCurrentUser();
  const db = adminClient();
  const { data: allowed, error } = await db.rpc("can_watch", { p_episode: episodeId, p_user: user?.id ?? null });
  if (error) return NextResponse.json({ error: "server_error" }, { status: 500 });
  if (!allowed) {
    return NextResponse.json({ error: user ? "payment_required" : "login_required" }, { status: user ? 402 : 401 });
  }

  const { data: media } = await db.from("episode_media").select("source, ref").eq("episode_id", episodeId).maybeSingle();
  if (!media) return NextResponse.json({ error: "no_media" }, { status: 404 });

  try {
    const playback = await resolvePlayback(media.source as MediaSource, media.ref);
    return NextResponse.json(playback, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "playback_error" }, { status: 503 });
  }
}
