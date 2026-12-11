"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Bookmark, BookmarkCheck, Check, Heart, Share2 } from "lucide-react";
import { toggleLike, toggleSaveSeries } from "@/app/actions/engage";
import { useToast } from "./toast";
import { buttonClass } from "./ui";
import { cn } from "@/lib/format";

export function SaveButton({ seriesId, initial, signedIn, compact }: { seriesId: string; initial: boolean; signedIn: boolean; compact?: boolean }) {
  const [saved, setSaved] = useState(initial);
  const [pending, start] = useTransition();
  const router = useRouter();
  const toast = useToast();
  const click = () => {
    if (!signedIn) return router.push(`/login?next=/series/${seriesId}`);
    const was = saved;
    setSaved(!was); // optimistic
    start(async () => {
      const res = await toggleSaveSeries(seriesId);
      if (!res.ok) {
        setSaved(was);
        return toast({ tone: "error", title: res.error });
      }
      toast({ tone: "success", title: res.data!.saved ? "Added to My List" : "Removed from My List" });
    });
  };
  const Icon = saved ? BookmarkCheck : Bookmark;
  return (
    <button type="button" onClick={click} disabled={pending} aria-pressed={saved} className={compact ? "grid h-10 w-10 place-items-center rounded-full bg-black/40 text-white backdrop-blur hover:bg-black/60" : buttonClass(saved ? "ink" : "outline", "lg")}>
      <Icon className={cn("h-5 w-5", saved && !compact && "text-ember")} />
      {!compact && (saved ? "In My List" : "My List")}
    </button>
  );
}

export function ShareButton({ title, path, compact }: { title: string; path: string; compact?: boolean }) {
  const [copied, setCopied] = useState(false);
  const toast = useToast();
  const share = async () => {
    const url = `${window.location.origin}${path}`;
    if (navigator.share) {
      try {
        await navigator.share({ title, text: `Watch “${title}” on Epiearn`, url });
        return;
      } catch {
        /* cancelled → fall through to copy */
      }
    }
    await navigator.clipboard.writeText(url).catch(() => {});
    setCopied(true);
    toast({ tone: "success", title: "Link copied" });
    setTimeout(() => setCopied(false), 1800);
  };
  return (
    <button type="button" onClick={share} aria-label="Share" className={compact ? "grid h-10 w-10 place-items-center rounded-full bg-black/40 text-white backdrop-blur hover:bg-black/60" : buttonClass("outline", "lg", "w-13 !px-0")}>
      {copied ? <Check className="h-5 w-5 shrink-0" /> : <Share2 className="h-5 w-5 shrink-0" />}
    </button>
  );
}

export function LikeButton({ episodeId, initialLiked, initialCount, signedIn }: { episodeId: string; initialLiked: boolean; initialCount: number; signedIn: boolean }) {
  const [liked, setLiked] = useState(initialLiked);
  const [count, setCount] = useState(initialCount);
  const [burst, setBurst] = useState(0);
  const router = useRouter();
  const toast = useToast();
  const click = async () => {
    if (!signedIn) return router.push(`/login?next=/watch/${episodeId}`);
    const was = liked;
    setLiked(!was);
    setCount((c) => c + (was ? -1 : 1));
    if (!was) setBurst((b) => b + 1);
    const res = await toggleLike(episodeId);
    if (!res.ok) {
      setLiked(was);
      setCount((c) => c + (was ? 1 : -1));
      toast({ tone: "error", title: res.error });
    } else {
      setLiked(res.data!.liked);
      setCount(res.data!.count);
    }
  };
  return (
    <button type="button" onClick={click} aria-pressed={liked} aria-label={liked ? "Unlike" : "Like"} className="flex flex-col items-center gap-1 text-white">
      <span className="relative grid h-11 w-11 place-items-center rounded-full bg-black/40 backdrop-blur transition hover:bg-black/60">
        <Heart key={burst} className={cn("h-6 w-6 transition", liked && "fill-ember text-ember", liked && burst > 0 && "animate-[ping_0.5s_ease-out_1_reverse]")} />
      </span>
      <span className="text-[11px] font-bold tabular-nums">{count}</span>
    </button>
  );
}
