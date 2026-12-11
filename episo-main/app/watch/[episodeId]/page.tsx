import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { adminClient } from "@/lib/supabase/admin";
import { getCurrentUser } from "@/lib/auth";
import { getLikes, getResumePositions, getSavedSeriesIds, getSeriesForViewer } from "@/lib/queries";
import { WatchFeed } from "./watch-feed";

export const metadata: Metadata = { title: "Watch" };
export const dynamic = "force-dynamic";

export default async function WatchPage({ params }: { params: Promise<{ episodeId: string }> }) {
  const { episodeId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(episodeId)) notFound();

  const { data: ep } = await adminClient().from("episodes").select("series_id").eq("id", episodeId).maybeSingle();
  if (!ep) notFound();

  const user = await getCurrentUser();
  const data = await getSeriesForViewer(ep.series_id, user);
  if (!data) notFound();
  const startIndex = data.episodes.findIndex((e) => e.id === episodeId);
  if (startIndex < 0) notFound();

  const ids = data.episodes.map((e) => e.id);
  const [likes, resume, saved] = await Promise.all([getLikes(ids, user?.id), getResumePositions(user?.id, ids), getSavedSeriesIds(user?.id)]);

  return (
    <WatchFeed
      series={{ id: data.series.id, title: data.series.title, hue: data.series.accent_hue, freeCount: data.series.free_episode_count }}
      episodes={data.episodes.map((e) => ({ id: e.id, number: e.number, title: e.title, price: e.price_bdt, access: e.access,
        likes: likes.counts.get(e.id) ?? 0,
        liked: likes.mine.has(e.id),
        resumeAt: resume.get(e.id)?.completed ? 0 : (resume.get(e.id)?.position ?? 0),
      }))}
      saved={saved.has(data.series.id)}
      startIndex={startIndex}
      signedIn={!!user}
    />
  );
}
