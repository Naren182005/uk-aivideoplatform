import "server-only";
import { adminClient } from "@/lib/supabase/admin";
import { streamConfigured, streamHlsUrl } from "@/lib/providers/stream";

export type MediaSource = "storage" | "url" | "stream";

export interface PlaybackSource {
  src: string;
  type: "mp4" | "hls";
  expiresIn: number;
}

const SIGNED_URL_TTL = 60 * 60; // 1 hour

/**
 * Resolves where the player should load an episode from.
 * Call ONLY after can_watch() has passed.
 *  storage → short-lived signed URL from the private `videos` bucket (demo)
 *  url     → creator-supplied MP4/HLS URL (demo)
 *  stream  → Cloudflare Stream HLS with a locally signed RS256 token
 */
export async function resolvePlayback(source: MediaSource, ref: string): Promise<PlaybackSource> {
  switch (source) {
    case "storage": {
      const { data, error } = await adminClient().storage.from("videos").createSignedUrl(ref, SIGNED_URL_TTL);
      if (error || !data) throw error ?? new Error("Could not sign video URL");
      return { src: data.signedUrl, type: "mp4", expiresIn: SIGNED_URL_TTL };
    }
    case "url":
      return { src: ref, type: /\.m3u8(\?|$)/i.test(ref) ? "hls" : "mp4", expiresIn: SIGNED_URL_TTL };
    case "stream":
      if (!streamConfigured()) throw new Error("Cloudflare Stream is not configured.");
      return { src: streamHlsUrl(ref, SIGNED_URL_TTL), type: "hls", expiresIn: SIGNED_URL_TTL };
  }
}
