"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Link2, Send, Trash2, Upload } from "lucide-react";
import { addEpisode, createVideoUploadUrl, deleteEpisode, submitSeriesForReview, updateEpisode } from "@/app/actions/creator";
import { Badge, Button, Card, Field, Input, StatusBadge } from "@/components/ui";
import { useToast } from "@/components/toast";
import { createBrowser } from "@/lib/supabase/browser";
import { cn, formatINR, formatDuration } from "@/lib/format";

interface Ep {
  id: string;
  number: number;
  title: string;
  priceBdt: number;
  durationS: number | null;
  status: string;
  rejectReason: string | null;
  source: string;
}

/** Reads a video's duration in the browser (file or URL). Resolves null on failure. */
function probeDuration(src: string): Promise<number | null> {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    v.preload = "metadata";
    v.onloadedmetadata = () => resolve(Number.isFinite(v.duration) ? Math.round(v.duration) : null);
    v.onerror = () => resolve(null);
    setTimeout(() => resolve(null), 8000);
    v.src = src;
  });
}

export function EpisodeManager({ seriesId, seriesStatus, freeCount, episodes, maxUploadMb }: { seriesId: string; seriesStatus: string; freeCount: number; episodes: Ep[]; maxUploadMb: number }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const hasUnsubmitted = episodes.some((e) => e.status === "draft" || e.status === "rejected") || seriesStatus === "draft" || seriesStatus === "rejected";

  const submit = () =>
    start(async () => {
      const res = await submitSeriesForReview(seriesId);
      if (!res.ok) return toast({ tone: "error", title: res.error });
      toast({ tone: "success", title: "Sent to Admin", body: "Your series and episodes are now in the Admin review queue." });
      router.refresh();
    });

  return (
    <section className="mt-12">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="display text-4xl">Episodes</h2>
          <p className="text-sm text-muted">Episodes 1–{freeCount} are free. Viewers pay your price for the rest.</p>
        </div>
        {hasUnsubmitted && episodes.length > 0 && (
          <Button variant="gold" onClick={submit} disabled={pending}>
            <Send className="h-4 w-4" /> Send to Admin
          </Button>
        )}
      </div>

      {episodes.length > 0 && (
        <div className="mb-6 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
          {episodes.map((e) => (
            <EpisodeRow key={e.id} ep={e} isFree={e.number <= freeCount} />
          ))}
        </div>
      )}

      <AddEpisode seriesId={seriesId} nextNumber={(episodes.at(-1)?.number ?? 0) + 1} freeCount={freeCount} maxUploadMb={maxUploadMb} />
    </section>
  );
}

function EpisodeRow({ ep, isFree }: { ep: Ep; isFree: boolean }) {
  const [title, setTitle] = useState(ep.title);
  const [price, setPrice] = useState(ep.priceBdt);
  const [pending, start] = useTransition();
  const router = useRouter();
  const toast = useToast();
  const dirty = title !== ep.title || price !== ep.priceBdt;

  return (
    <div className="flex flex-wrap items-center gap-3 px-4 py-3">
      <span className="display w-9 text-2xl text-muted">{String(ep.number).padStart(2, "0")}</span>
      <Input value={title} onChange={(e) => setTitle(e.target.value)} className="h-9 min-w-40 flex-1" />
      <div className="flex items-center gap-1">
        <span className="text-sm text-muted">₹</span>
        <Input type="number" min={1} max={1000} value={price} onChange={(e) => setPrice(Number(e.target.value))} className="h-9 w-20" disabled={isFree} title={isFree ? "Free episode" : "Price"} />
      </div>
      <span className="w-12 text-xs text-muted">{formatDuration(ep.durationS)}</span>
      {isFree ? <Badge tone="teal">Free</Badge> : null}
      <StatusBadge status={ep.status} />
      {dirty && (
        <Button
          size="sm"
          variant="teal"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const res = await updateEpisode({ id: ep.id, title, priceBdt: price });
              if (!res.ok) return toast({ tone: "error", title: res.error });
              toast({ tone: "success", title: "Episode saved" });
              router.refresh();
            })
          }
        >
          Save
        </Button>
      )}
      <button
        aria-label="Delete episode"
        disabled={pending}
        className="grid h-8 w-8 place-items-center rounded-full text-muted hover:bg-danger/15 hover:text-danger"
        onClick={() =>
          start(async () => {
            const res = await deleteEpisode(ep.id);
            if (!res.ok) return toast({ tone: "error", title: res.error });
            toast({ tone: "info", title: "Episode deleted" });
            router.refresh();
          })
        }
      >
        <Trash2 className="h-4 w-4" />
      </button>
      {ep.status === "rejected" && ep.rejectReason && <p className="w-full pl-12 text-xs text-danger">Rejected: {ep.rejectReason}</p>}
    </div>
  );
}

function AddEpisode({ seriesId, nextNumber, freeCount, maxUploadMb }: { seriesId: string; nextNumber: number; freeCount: number; maxUploadMb: number }) {
  const [mode, setMode] = useState<"upload" | "url">("upload");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState(10);
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const toast = useToast();
  const isFree = nextNumber <= freeCount;

  const reset = () => {
    setTitle("");
    setDescription("");
    setFile(null);
    setUrl("");
    setStatus(null);
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      let ref: string;
      let durationS: number | null;
      let source: "storage" | "url" | "stream" = "url";
      if (mode === "upload") {
        if (!file) throw new Error("Choose a video file.");
        if (file.size > maxUploadMb * 1024 * 1024) throw new Error(`Files are limited to ${maxUploadMb} MB. Paste a URL for bigger files.`);
        setStatus("Reading video…");
        const objectUrl = URL.createObjectURL(file);
        durationS = await probeDuration(objectUrl);
        URL.revokeObjectURL(objectUrl);
        setStatus("Uploading…");
        const target = await createVideoUploadUrl(seriesId, file.name);
        if (!target.ok) throw new Error(target.error);
        const t = target.data!;
        if (t.kind === "stream") {
          const form = new FormData();
          form.append("file", file);
          const up = await fetch(t.uploadURL, { method: "POST", body: form });
          if (!up.ok) throw new Error(`Upload failed (${up.status}).`);
          ref = t.uid;
          source = "stream";
        } else {
          const { error: upErr } = await createBrowser().storage.from("videos").uploadToSignedUrl(t.path, t.token, file, { contentType: file.type });
          if (upErr) throw upErr;
          ref = t.path;
          source = "storage";
        }
      } else {
        setStatus("Checking URL…");
        ref = url.trim();
        durationS = await probeDuration(ref);
      }
      setStatus("Saving…");
      const res = await addEpisode({ seriesId, title, description, priceBdt: isFree ? 1 : price, source, ref, durationS });
      if (!res.ok) throw new Error(res.error);
      toast({ tone: "success", title: `Episode ${nextNumber} added` });
      reset();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add episode");
    } finally {
      setBusy(false);
      setStatus(null);
    }
  };

  return (
    <Card className="p-6">
      <p className="display mb-4 text-2xl">Add episode {nextNumber}</p>
      <div className="mb-5 inline-flex rounded-full border border-line p-1">
        {(["upload", "url"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            className={cn("flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm", mode === m ? "bg-raised text-ink" : "text-muted")}
          >
            {m === "upload" ? <Upload className="h-4 w-4" /> : <Link2 className="h-4 w-4" />}
            {m === "upload" ? "Upload file" : "Paste URL"}
          </button>
        ))}
      </div>

      <form onSubmit={onSubmit} className="space-y-4">
        {mode === "upload" ? (
          <label className={cn("flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed px-4 py-8 text-center transition", file ? "border-teal/60 bg-teal/5" : "border-line hover:border-muted")}>
            <Upload className="h-6 w-6 text-muted" />
            <span className="text-sm">{file ? file.name : `Choose a vertical MP4 (9:16), max ${maxUploadMb} MB`}</span>
            {file && <span className="text-xs text-muted">{(file.size / 1024 / 1024).toFixed(1)} MB</span>}
            <input type="file" accept="video/mp4,video/webm,video/quicktime" className="hidden" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </label>
        ) : (
          <Field label="Video URL" hint="A direct https link to an .mp4 or .m3u8 (HLS) file.">
            <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…/episode-1.mp4" />
          </Field>
        )}
        <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
          <Field label="Episode title">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="The secret letter" maxLength={120} />
          </Field>
          <Field label="Unlock price" hint={isFree ? "Free episode" : undefined}>
            <Input type="number" min={1} max={1000} value={isFree ? 0 : price} disabled={isFree} onChange={(e) => setPrice(Number(e.target.value))} />
          </Field>
        </div>
        <Field label="Short description (optional)">
          <Input value={description} onChange={(e) => setDescription(e.target.value)} maxLength={1000} />
        </Field>
        {error && <p className="text-sm text-danger">{error}</p>}
        <div className="flex items-center gap-3">
          <Button type="submit" variant="teal" disabled={busy || !title}>{busy ? status ?? "Working…" : "Add episode"}</Button>
          {!isFree && <span className="text-sm text-muted">Viewers pay {formatINR(price)} to unlock</span>}
        </div>
      </form>
    </Card>
  );
}
