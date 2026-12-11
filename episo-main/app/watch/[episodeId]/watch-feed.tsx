"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useTransition } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown, ChevronUp, ListVideo, Lock, Play, SkipForward, Volume2, VolumeX, X } from "lucide-react";
import { startCheckout } from "@/app/actions/checkout";
import { saveProgress } from "@/app/actions/engage";
import { LikeButton, SaveButton, ShareButton } from "@/components/engage-buttons";
import { Video } from "@/components/video";
import { Button, buttonClass } from "@/components/ui";
import { useToast } from "@/components/toast";
import { cn, formatINR } from "@/lib/format";
import type { EpisodeAccess } from "@/lib/types";

interface Ep {
  id: string;
  number: number;
  title: string;
  price: number;
  access: EpisodeAccess;
  likes: number;
  liked: boolean;
  resumeAt: number;
}
interface SeriesInfo {
  id: string;
  title: string;
  hue: number;
  freeCount: number;
}

export function WatchFeed({ series, episodes, startIndex, signedIn, saved }: { series: SeriesInfo; episodes: Ep[]; startIndex: number; signedIn: boolean; saved: boolean }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(startIndex);
  const [muted, setMuted] = useState(false);
  const [sheet, setSheet] = useState(false);

  // Jump to the requested episode on mount.
  useLayoutEffect(() => {
    const root = scroller.current;
    const el = root?.children[startIndex] as HTMLElement | undefined;
    if (root && el) root.scrollTop = el.offsetTop;
  }, [startIndex]);

  // Track which slide is on screen.
  useEffect(() => {
    const root = scroller.current;
    if (!root) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.index));
      },
      { root, threshold: 0.6 },
    );
    Array.from(root.children).forEach((c) => io.observe(c));
    return () => io.disconnect();
  }, []);

  // Keep the URL in sync without a navigation.
  useEffect(() => {
    const ep = episodes[active];
    if (ep) window.history.replaceState(null, "", `/watch/${ep.id}`);
  }, [active, episodes]);

  const goTo = useCallback((i: number) => {
    const root = scroller.current;
    const el = root?.children[i] as HTMLElement | undefined;
    if (root && el) root.scrollTo({ top: el.offsetTop, behavior: "smooth" });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowDown") goTo(Math.min(active + 1, episodes.length - 1));
      if (e.key === "ArrowUp") goTo(Math.max(active - 1, 0));
      if (e.key === "Escape") setSheet(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, episodes.length, goTo]);

  const current = episodes[active];

  return (
    <div className="dark fixed inset-0 z-[65] bg-black text-white">
      <div ref={scroller} className="no-scrollbar h-full snap-y snap-mandatory overflow-y-scroll overscroll-contain">
        {episodes.map((ep, i) => (
          <section key={ep.id} data-index={i} className="relative flex h-dvh snap-start snap-always items-center justify-center">
            {ep.access === "locked" ? (
              <LockedSlide ep={ep} series={series} signedIn={signedIn} />
            ) : (
              <PlayableSlide
                ep={ep}
                series={series}
                signedIn={signedIn}
                next={episodes[i + 1]}
                onNext={() => goTo(i + 1)}
                active={i === active}
                muted={muted}
                setMuted={setMuted}
                onEnded={() => i < episodes.length - 1 && goTo(i + 1)}
              />
            )}
          </section>
        ))}
      </div>

      {/* Top bar */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-black/70 to-transparent p-4 pt-[max(1rem,env(safe-area-inset-top))]">
        <Link href={`/series/${series.id}`} className="pointer-events-auto grid h-10 w-10 place-items-center rounded-full bg-black/40 backdrop-blur hover:bg-black/60" aria-label="Close player">
          <X className="h-5 w-5" />
        </Link>
        <div className="text-center">
          <p className="display text-xl leading-none text-white">{series.title}</p>
          <p className="text-[11px] uppercase tracking-[0.2em] text-white/60">
            Episode {current?.number} of {episodes.length}
          </p>
        </div>
        <button onClick={() => setSheet(true)} className="pointer-events-auto grid h-10 w-10 place-items-center rounded-full bg-black/40 backdrop-blur hover:bg-black/60" aria-label="Episode list">
          <ListVideo className="h-5 w-5" />
        </button>
      </div>

      {/* Action rail */}
      {current && current.access !== "locked" && (
        <div className="absolute bottom-36 right-3 flex flex-col items-center gap-4 md:right-[max(0.75rem,calc(50%-min(50vw,100dvh*9/32)-4.5rem))]">
          <LikeButton key={current.id} episodeId={current.id} initialLiked={current.liked} initialCount={current.likes} signedIn={signedIn} />
          <div className="flex flex-col items-center gap-1">
            <SaveButton seriesId={series.id} initial={saved} signedIn={signedIn} compact />
            <span className="text-[11px] font-bold">My List</span>
          </div>
          <div className="flex flex-col items-center gap-1">
            <ShareButton title={`${series.title} · Ep ${current.number}`} path={`/watch/${current.id}`} compact />
            <span className="text-[11px] font-bold">Share</span>
          </div>
          <button onClick={() => setSheet(true)} className="flex flex-col items-center gap-1" aria-label="All episodes">
            <span className="grid h-10 w-10 place-items-center rounded-full bg-black/40 backdrop-blur hover:bg-black/60"><ListVideo className="h-5 w-5" /></span>
            <span className="text-[11px] font-bold">{episodes.length} eps</span>
          </button>
        </div>
      )}

      {/* Desktop up/down helpers */}
      <div className="absolute right-6 top-1/2 hidden -translate-y-1/2 flex-col gap-2 md:flex">
        <button disabled={active === 0} onClick={() => goTo(active - 1)} className="grid h-11 w-11 place-items-center rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30" aria-label="Previous episode">
          <ChevronUp className="h-5 w-5" />
        </button>
        <button disabled={active === episodes.length - 1} onClick={() => goTo(active + 1)} className="grid h-11 w-11 place-items-center rounded-full bg-white/10 hover:bg-white/20 disabled:opacity-30" aria-label="Next episode">
          <ChevronDown className="h-5 w-5" />
        </button>
      </div>

      <EpisodeSheet open={sheet} onClose={() => setSheet(false)} episodes={episodes} active={active} onPick={(i) => { setSheet(false); goTo(i); }} />
    </div>
  );
}

// ── Playable episode ─────────────────────────────────────────────────
function PlayableSlide({
  ep,
  series,
  signedIn,
  next,
  onNext,
  active,
  muted,
  setMuted,
  onEnded,
}: {
  ep: Ep;
  series: SeriesInfo;
  signedIn: boolean;
  next?: Ep;
  onNext: () => void;
  active: boolean;
  muted: boolean;
  setMuted: (m: boolean) => void;
  onEnded: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [source, setSource] = useState<{ src: string; type: "mp4" | "hls" } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [paused, setPaused] = useState(true);
  const [progress, setProgress] = useState(0);
  const [remaining, setRemaining] = useState<number | null>(null);
  const lastSaved = useRef(0);

  // Persist the viewer's place (signed-in only; server re-checks access).
  const persist = useCallback(
    (force = false) => {
      const v = videoRef.current;
      if (!signedIn || !v || !v.duration || !Number.isFinite(v.duration)) return;
      const now = Date.now();
      if (!force && now - lastSaved.current < 10_000) return;
      lastSaved.current = now;
      saveProgress({ episodeId: ep.id, position: v.currentTime, duration: v.duration }).catch(() => {});
    },
    [signedIn, ep.id],
  );

  // Fetch the (signed) source the first time this slide becomes active.
  useEffect(() => {
    if (!active || source) return;
    let cancelled = false;
    fetch(`/api/playback/${ep.id}`)
      .then(async (r) => {
        const body = await r.json();
        if (!r.ok) throw new Error(body.error ?? "Playback unavailable");
        if (!cancelled) setSource({ src: body.src, type: body.type });
      })
      .catch((e) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [active, ep.id, source]);

  // Play when active, pause when swiped away.
  useEffect(() => {
    const v = videoRef.current;
    if (!v || !source) return;
    if (active) {
      v.muted = muted;
      v.play().catch(() => {
        // Autoplay with sound blocked → fall back to muted autoplay.
        v.muted = true;
        setMuted(true);
        v.play().catch(() => setPaused(true));
      });
    } else {
      if (!v.paused) persist(true);
      v.pause();
    }
  }, [active, source, muted, setMuted, persist]);

  // Save on tab hide / leaving the page.
  useEffect(() => {
    if (!active) return;
    const onHide = () => document.visibilityState === "hidden" && persist(true);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      persist(true);
    };
  }, [active, persist]);

  const toggle = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) v.play().catch(() => {});
    else v.pause();
  };

  return (
    <div className="relative h-full w-full max-w-[calc(100dvh*9/16)] overflow-hidden bg-black md:rounded-none">
      <div className="absolute inset-0" style={{ background: `radial-gradient(80% 60% at 50% 40%, hsl(${series.hue} 70% 30% / 0.6), #000)` }} />
      {source && (
        <Video
          ref={videoRef}
          src={source.src}
          type={source.type}
          preload="auto"
          onClick={toggle}
          onLoadedMetadata={(e) => {
            const v = e.currentTarget;
            // Resume where the viewer left off (unless near the end).
            if (ep.resumeAt > 2 && v.duration && ep.resumeAt < v.duration - 3) v.currentTime = ep.resumeAt;
          }}
          onPlay={() => setPaused(false)}
          onPause={() => {
            setPaused(true);
            persist(true);
          }}
          onEnded={() => {
            persist(true);
            onEnded();
          }}
          onTimeUpdate={(e) => {
            const v = e.currentTarget;
            if (v.duration) {
              setProgress(v.currentTime / v.duration);
              setRemaining(v.duration - v.currentTime);
              persist();
            }
          }}
          className="absolute inset-0 h-full w-full cursor-pointer object-cover"
        />
      )}

      {!source && !error && (
        <div className="absolute inset-0 grid place-items-center">
          <div className="h-10 w-10 animate-spin rounded-full border-2 border-white/20 border-t-ember" />
        </div>
      )}
      {error && <div className="absolute inset-0 grid place-items-center p-8 text-center text-sm text-white/70">{error}</div>}

      <AnimatePresence>
        {source && paused && active && (
          <motion.button
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.2 }}
            onClick={toggle}
            className="absolute left-1/2 top-1/2 grid h-20 w-20 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-black/40 backdrop-blur"
            aria-label="Play"
          >
            <Play className="h-9 w-9 translate-x-0.5 fill-white text-white" />
          </motion.button>
        )}
      </AnimatePresence>

      {source && muted && active && (
        <button
          onClick={() => setMuted(false)}
          className="absolute left-1/2 top-24 flex -translate-x-1/2 items-center gap-2 rounded-full bg-black/60 px-4 py-2 text-sm font-semibold backdrop-blur"
        >
          <VolumeX className="h-4 w-4" /> Tap to unmute
        </button>
      )}

      {/* Up next */}
      <AnimatePresence>
        {active && next && remaining !== null && remaining < 6 && progress > 0.5 && !paused && (
          <motion.button
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            onClick={onNext}
            className="absolute bottom-32 left-5 flex items-center gap-3 rounded-2xl bg-white/95 py-2 pl-2 pr-4 text-left text-[#17140f] shadow-2xl"
          >
            <span className="relative grid h-11 w-11 place-items-center rounded-xl bg-ember text-white">
              <SkipForward className="h-5 w-5 fill-current" />
            </span>
            <span>
              <span className="block text-[10px] font-bold uppercase tracking-[0.2em] opacity-60">Up next · {Math.ceil(remaining)}s</span>
              <span className="block max-w-[11rem] truncate text-sm font-bold">
                Ep {next.number} · {next.title}
                {next.access === "locked" && " 🔒"}
              </span>
            </span>
          </motion.button>
        )}
      </AnimatePresence>

      {/* Bottom info + progress */}
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-24">
        <div className="flex items-end justify-between gap-4">
          <div className="min-w-0 pr-12 md:pr-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.25em] text-ember">
              Episode {String(ep.number).padStart(2, "0")}
              {ep.access === "free" && <span className="ml-2 text-teal">· Free</span>}
              {ep.access === "unlocked" && <span className="ml-2 text-teal">· Unlocked</span>}
            </p>
            <p className="display mt-1 truncate text-3xl text-white">{ep.title}</p>
          </div>
          {source && (
            <button onClick={() => setMuted(!muted)} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/10" aria-label={muted ? "Unmute" : "Mute"}>
              {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
            </button>
          )}
        </div>
        <div className="mt-4 h-[3px] w-full overflow-hidden rounded-full bg-white/15">
          <div className="h-full bg-ember transition-[width] duration-200 ease-linear" style={{ width: `${progress * 100}%` }} />
        </div>
      </div>
    </div>
  );
}

// ── Locked episode: blurred frame + gold unlock sheet ────────────────
function LockedSlide({ ep, series, signedIn }: { ep: Ep; series: SeriesInfo; signedIn: boolean }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  const toast = useToast();

  const unlock = () =>
    start(async () => {
      const res = await startCheckout(ep.id);
      if (!res.ok) {
        toast({ tone: "error", title: res.error });
        if (res.error === "Already unlocked.") router.refresh();
        return;
      }
      const to = res.data!.redirectUrl;
      // Razorpay checkout lives on Razorpay's domain: needs a full navigation.
      if (/^https?:\/\//.test(to)) window.location.assign(to);
      else router.push(to);
    });

  return (
    <div className="relative h-full w-full max-w-[calc(100dvh*9/16)] overflow-hidden">
      <div
        className="absolute inset-0 scale-110 blur-2xl"
        style={{
          background: `radial-gradient(60% 50% at 30% 30%, hsl(${series.hue} 85% 50% / 0.8), transparent 70%), radial-gradient(60% 50% at 80% 80%, hsl(${(series.hue + 40) % 360} 80% 35%), transparent 70%), #050507`,
        }}
      />
      <div className="absolute inset-0 bg-black/40" />
      <div className="absolute inset-x-0 top-[22%] text-center">
        <p className="display text-[7rem] leading-none text-white/15">EP {String(ep.number).padStart(2, "0")}</p>
      </div>

      <motion.div
        initial={{ y: 40, opacity: 0 }}
        whileInView={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="absolute inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-10 rounded-3xl border border-gold/30 bg-bg/90 p-6 shadow-[0_-20px_60px_-20px_rgba(233,185,73,0.35)] backdrop-blur-xl"
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-line" />
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-full bg-gold/15 text-gold">
            <Lock className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-gold">Episode {ep.number} is locked</p>
            <p className="truncate font-semibold text-ink">{ep.title}</p>
          </div>
        </div>
        <p className="mt-4 text-sm text-muted">
          You&apos;ve watched the {series.freeCount} free episode{series.freeCount > 1 ? "s" : ""}. Unlock this one to keep going: a one-time payment, then it&apos;s yours to rewatch anytime.
        </p>
        <div className="mt-5 flex items-end justify-between">
          <span className="text-xs uppercase tracking-wider text-muted">Price</span>
          <span className="display text-5xl text-gold">{formatINR(ep.price)}</span>
        </div>
        {signedIn ? (
          <Button variant="gold" size="lg" className="mt-4 w-full" onClick={unlock} disabled={pending}>
            {pending ? "Starting payment…" : `Pay ${formatINR(ep.price)} with UPI`}
          </Button>
        ) : (
          <Link href={`/login?next=/watch/${ep.id}`} className={buttonClass("gold", "lg", "mt-4 w-full")}>
            Sign in to unlock
          </Link>
        )}
      </motion.div>
    </div>
  );
}

// ── Episode list bottom sheet ────────────────────────────────────────
function EpisodeSheet({ open, onClose, episodes, active, onPick }: { open: boolean; onClose: () => void; episodes: Ep[]; active: number; onPick: (i: number) => void }) {
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} className="absolute inset-0 bg-black/60" />
          <motion.div
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-x-0 bottom-0 mx-auto max-h-[70dvh] max-w-lg overflow-y-auto rounded-t-3xl border-t border-line bg-surface p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
          >
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-white/20" />
            <p className="display mb-3 text-2xl">Episodes</p>
            <div className="grid grid-cols-5 gap-2">
              {episodes.map((e, i) => (
                <button
                  key={e.id}
                  onClick={() => onPick(i)}
                  className={cn(
                    "relative grid aspect-square place-items-center rounded-xl border text-lg font-bold transition",
                    i === active ? "border-ember bg-ember/15 text-ember" : "border-line bg-bg hover:border-muted",
                  )}
                >
                  {e.number}
                  {e.access === "locked" && <Lock className="absolute right-1 top-1 h-3 w-3 text-gold" />}
                  {e.access === "unlocked" && <Check className="absolute right-1 top-1 h-3 w-3 text-teal" />}
                </button>
              ))}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
