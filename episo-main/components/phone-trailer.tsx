"use client";

import { useEffect, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { Video } from "./video";

/** Muted autoplay trailer inside a phone bezel; gradient fallback. */
export function PhoneTrailer({ src, type, hue, title, episodeLabel }: { src: string | null; type?: "mp4" | "hls"; hue: number; title: string; episodeLabel: string }) {
  const [reduced, setReduced] = useState(false);
  const [ready, setReady] = useState(false);
  const [muted, setMuted] = useState(true);

  useEffect(() => {
    setReduced(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);

  return (
    <div className="relative aspect-[9/19] w-full rounded-[2.6rem] border-[7px] border-[#151311] bg-[#151311] shadow-[0_50px_100px_-40px_rgb(0_0_0/0.7)]">
      <div className="absolute left-1/2 top-2 z-20 h-5 w-20 -translate-x-1/2 rounded-full bg-[#151311]" />
      <div className="relative h-full w-full overflow-hidden rounded-[2.1rem]">
        <div
          className="absolute inset-0"
          style={{ background: `radial-gradient(90% 60% at 30% 20%, hsl(${hue} 85% 55% / 0.9), transparent 65%), linear-gradient(180deg, hsl(${hue} 40% 14%), #0b0a09)` }}
        />
        {src && !reduced && (
          <Video
            src={src}
            type={type}
            autoPlay
            muted={muted}
            loop
            onCanPlay={() => setReady(true)}
            className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-1000 ${ready ? "opacity-100" : "opacity-0"}`}
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-black/30" />
        <div className="absolute inset-x-0 top-8 flex justify-center">
          <span className="rounded-full bg-white/15 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.2em] text-white backdrop-blur">
            {episodeLabel}
          </span>
        </div>
        <div className="absolute inset-x-0 bottom-0 p-4">
          <p className="eyebrow text-[9px] text-white/70">Now playing</p>
          <p className="display mt-1 text-2xl text-white">{title}</p>
          <div className="mt-3 h-[3px] overflow-hidden rounded-full bg-white/20">
            <div className="h-full w-1/3 animate-pulse rounded-full bg-ember" />
          </div>
        </div>
        {src && (
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? "Unmute trailer" : "Mute trailer"}
            className="absolute right-3 top-14 grid h-8 w-8 place-items-center rounded-full bg-black/40 text-white backdrop-blur"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        )}
      </div>
    </div>
  );
}
