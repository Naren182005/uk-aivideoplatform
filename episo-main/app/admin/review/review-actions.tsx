"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Play, X } from "lucide-react";
import { reviewEpisode, reviewSeries, updateEpisodePrice } from "@/app/actions/admin";
import { Button, Input } from "@/components/ui";
import { Video } from "@/components/video";
import { useToast } from "@/components/toast";

export function ReviewActions({ kind, id, approveLabel }: { kind: "series" | "episode"; id: string; approveLabel: string }) {
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const toast = useToast();

  const decide = (decision: "approved" | "rejected") =>
    start(async () => {
      const fn = kind === "series" ? reviewSeries : reviewEpisode;
      const res = await fn({ id, decision, reason: decision === "rejected" ? reason : undefined });
      if (!res.ok) return toast({ tone: "error", title: res.error });
      toast({ tone: decision === "approved" ? "success" : "info", title: decision === "approved" ? "Approved. It's live." : "Rejected, and the creator can see why." });
      router.refresh();
    });

  if (rejecting) {
    return (
      <div className="flex w-full flex-wrap items-center gap-2">
        <Input autoFocus value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason shown to the creator" className="h-9 min-w-48 flex-1" />
        <Button size="sm" variant="danger" onClick={() => decide("rejected")} disabled={pending || !reason.trim()}>Reject</Button>
        <Button size="sm" variant="ghost" onClick={() => setRejecting(false)}>Cancel</Button>
      </div>
    );
  }
  return (
    <div className="flex flex-wrap gap-2">
      <Button size="sm" variant="teal" onClick={() => decide("approved")} disabled={pending}>{approveLabel}</Button>
      <Button size="sm" variant="outline" onClick={() => setRejecting(true)} disabled={pending}>Reject…</Button>
    </div>
  );
}

/** Inline price editor so admins can set the episode amount during review. */
export function EpisodePriceInput({ episodeId, initialPrice }: { episodeId: string; initialPrice: number }) {
  const [price, setPrice] = useState(initialPrice);
  const [saved, setSaved] = useState(initialPrice);
  const [pending, start] = useTransition();
  const router = useRouter();
  const toast = useToast();
  const dirty = price !== saved;

  const save = () =>
    start(async () => {
      const res = await updateEpisodePrice({ episodeId, priceBdt: price });
      if (!res.ok) return toast({ tone: "error", title: res.error });
      setSaved(price);
      toast({ tone: "success", title: `Price updated to ₹${price}` });
      router.refresh();
    });

  return (
    <div className="flex items-center gap-1.5">
      <span className="text-xs text-muted">₹</span>
      <Input
        type="number"
        min={1}
        max={1000}
        value={price}
        onChange={(e) => setPrice(Number(e.target.value))}
        className="h-7 w-16 px-2 text-xs"
        aria-label="Episode price in INR"
      />
      {dirty && (
        <Button size="sm" variant="teal" onClick={save} disabled={pending} className="h-7 px-2 text-xs">
          Save
        </Button>
      )}
    </div>
  );
}

/** Inline preview so admins can actually watch before approving. */
export function EpisodePreview({ episodeId }: { episodeId: string }) {
  const [src, setSrc] = useState<{ src: string; type: "mp4" | "hls" } | null>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setOpen(true);
    if (src) return;
    const r = await fetch(`/api/playback/${episodeId}`);
    const body = await r.json();
    if (!r.ok) setError(body.error ?? "Unavailable");
    else setSrc({ src: body.src, type: body.type });
  };

  return (
    <>
      <button onClick={load} className="flex items-center gap-1 rounded-full border border-line px-2.5 py-1 text-xs text-muted hover:border-muted hover:text-ink">
        <Play className="h-3 w-3" /> Preview
      </button>
      {open && (
        <div className="fixed inset-0 z-[80] grid place-items-center bg-black/80 p-4" onClick={() => setOpen(false)}>
          <div className="relative aspect-[9/16] h-[80dvh] max-w-full overflow-hidden rounded-2xl bg-black" onClick={(e) => e.stopPropagation()}>
            {src ? <Video src={src.src} type={src.type} controls autoPlay className="h-full w-full object-contain" /> : <p className="grid h-full place-items-center text-sm text-muted">{error ?? "Loading…"}</p>}
            <button onClick={() => setOpen(false)} className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-black/60" aria-label="Close preview">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
