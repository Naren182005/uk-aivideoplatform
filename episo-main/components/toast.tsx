"use client";

import { AnimatePresence, motion } from "framer-motion";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { cn } from "@/lib/format";

type Tone = "info" | "success" | "error" | "demo";
interface Toast {
  id: number;
  tone: Tone;
  title: string;
  body?: ReactNode;
}

const ToastCtx = createContext<(t: Omit<Toast, "id"> & { durationMs?: number }) => void>(() => {});

export function useToast() {
  return useContext(ToastCtx);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const push = useCallback((t: Omit<Toast, "id"> & { durationMs?: number }) => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { ...t, id }]);
    setTimeout(() => setToasts((prev) => prev.filter((x) => x.id !== id)), t.durationMs ?? 5000);
  }, []);

  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-20 z-[70] flex flex-col items-center gap-2 px-4" aria-live="polite">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: -16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              className={cn(
                "pointer-events-auto w-full max-w-sm rounded-2xl border bg-surface px-4 py-3 text-ink shadow-lift",
                t.tone === "success" && "border-teal/40 bg-[color-mix(in_oklab,var(--color-teal)_14%,var(--color-surface))]",
                t.tone === "error" && "border-danger/40 bg-[color-mix(in_oklab,var(--color-danger)_14%,var(--color-surface))]",
                t.tone === "info" && "border-line bg-surface",
                t.tone === "demo" && "border-gold/50 bg-[color-mix(in_oklab,var(--color-gold)_14%,var(--color-surface))]",
              )}
            >
              <p className={cn("text-sm font-semibold", t.tone === "demo" && "text-gold")}>{t.title}</p>
              {t.body && <div className="mt-1 text-sm text-ink/85">{t.body}</div>}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastCtx.Provider>
  );
}
