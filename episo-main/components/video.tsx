"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, type VideoHTMLAttributes } from "react";

/** <video> that also plays HLS (.m3u8) via hls.js where not natively supported. */
export const Video = forwardRef<
  HTMLVideoElement,
  { src: string | null; type?: "mp4" | "hls" } & Omit<VideoHTMLAttributes<HTMLVideoElement>, "src">
>(function Video({ src, type = "mp4", ...props }, outerRef) {
  const ref = useRef<HTMLVideoElement>(null);
  useImperativeHandle(outerRef, () => ref.current!);

  useEffect(() => {
    const el = ref.current;
    if (!el || !src) return;
    if (type !== "hls" || el.canPlayType("application/vnd.apple.mpegurl")) {
      el.src = src;
      return;
    }
    let hls: import("hls.js").default | null = null;
    let cancelled = false;
    import("hls.js").then(({ default: Hls }) => {
      if (cancelled) return;
      if (Hls.isSupported()) {
        hls = new Hls({ maxBufferLength: 20 });
        hls.loadSource(src);
        hls.attachMedia(el);
      } else {
        el.src = src;
      }
    });
    return () => {
      cancelled = true;
      hls?.destroy();
    };
  }, [src, type]);

  return <video ref={ref} playsInline {...props} />;
});
