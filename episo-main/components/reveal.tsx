import type { ReactNode } from "react";

/**
 * Cinematic fade-up on mount. Pure CSS so server-rendered content is never
 * stuck invisible while JavaScript loads (slow phones / networks).
 */
export function Reveal({ children, delay = 0 }: { children: ReactNode; delay?: number }) {
  return (
    <div className="reveal" style={delay ? { animationDelay: `${delay}s` } : undefined}>
      {children}
    </div>
  );
}
