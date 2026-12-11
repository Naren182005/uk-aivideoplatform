import Link from "next/link";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Eye } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { adminClient } from "@/lib/supabase/admin";
import { PageHeader, StatusBadge, buttonClass } from "@/components/ui";
import { SeriesForm } from "../../series-form";
import { EpisodeManager } from "./episode-manager";
import { STREAM_MAX_UPLOAD_BYTES, streamConfigured } from "@/lib/providers/stream";
import type { Episode, Series } from "@/lib/types";

export const metadata: Metadata = { title: "Edit series" };
export const dynamic = "force-dynamic";

export default async function EditSeriesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const user = await requireUser(`/creator/series/${id}`);
  const db = adminClient();
  const { data } = await db.from("series").select("*").eq("id", id).maybeSingle();
  if (!data) notFound();
  const s = data as Series;
  if (s.creator_id !== user.id && user.role !== "admin") redirect("/creator");

  const { data: eps } = await db.from("episodes").select("*, episode_media (source)").eq("series_id", id).order("number");
  const episodes = ((eps ?? []) as (Episode & { episode_media: { source: string } | null })[]).map((e) => ({
    id: e.id,
    number: e.number,
    title: e.title,
    priceBdt: e.price_bdt,
    durationS: e.duration_s,
    status: e.status,
    rejectReason: e.reject_reason,
    source: e.episode_media?.source ?? "—",
  }));

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 md:px-8 md:py-14">
      <Link href="/creator" className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <ArrowLeft className="h-4 w-4" /> Creator studio
      </Link>
      <PageHeader eyebrow="Edit series" title={s.title}>
        <div className="flex items-center gap-3">
          <StatusBadge status={s.status} />
          <Link href={`/series/${s.id}`} className={buttonClass("outline", "sm")}>
            <Eye className="h-4 w-4" /> Preview
          </Link>
        </div>
      </PageHeader>

      {s.status === "rejected" && s.reject_reason && (
        <div className="mb-6 rounded-xl border border-danger/40 bg-danger/10 p-4 text-sm">
          <span className="font-semibold text-danger">Rejected:</span> {s.reject_reason}. Fix it and submit again.
        </div>
      )}

      <SeriesForm
        initial={{
          id: s.id,
          title: s.title,
          description: s.description,
          genre: s.genre,
          freeEpisodes: s.free_episode_count,
          accentHue: s.accent_hue,
          coverUrl: s.cover_url,
        }}
      />

      <EpisodeManager seriesId={s.id} seriesStatus={s.status} freeCount={s.free_episode_count} episodes={episodes} maxUploadMb={streamConfigured() ? STREAM_MAX_UPLOAD_BYTES / 1024 / 1024 : 50} />
    </div>
  );
}
