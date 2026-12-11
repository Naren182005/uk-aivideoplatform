import { NextResponse, type NextRequest } from "next/server";
import { adminClient } from "@/lib/supabase/admin";
import { verifyStreamWebhook } from "@/lib/providers/stream";

export const dynamic = "force-dynamic";

/**
 * Cloudflare Stream calls this when a video finishes processing (or fails).
 * Register it once: PUT /accounts/{id}/stream/webhook {"notificationUrl": "<site>/api/stream/webhook"}
 * and store the returned secret as CF_STREAM_WEBHOOK_SECRET.
 */
export async function POST(req: NextRequest) {
  const body = await req.text();
  if (!verifyStreamWebhook(req.headers.get("webhook-signature"), body)) {
    return NextResponse.json({ error: "bad_signature" }, { status: 401 });
  }
  const video = JSON.parse(body) as { uid?: string; readyToStream?: boolean; duration?: number; status?: { state?: string; errorReasonText?: string } };
  if (!video.uid) return NextResponse.json({ ok: true });

  const db = adminClient();
  const { data: media } = await db.from("episode_media").select("episode_id").eq("source", "stream").eq("ref", video.uid).maybeSingle();
  if (!media) return NextResponse.json({ ok: true, unknown: true });

  if (video.readyToStream && video.duration && video.duration > 0) {
    await db.from("episodes").update({ duration_s: Math.round(video.duration) }).eq("id", media.episode_id);
  } else if (video.status?.state === "error") {
    await db
      .from("episodes")
      .update({ status: "rejected", reject_reason: `Video processing failed: ${video.status.errorReasonText ?? "unknown error"}` })
      .eq("id", media.episode_id)
      .in("status", ["draft", "pending"]);
  }
  return NextResponse.json({ ok: true });
}
