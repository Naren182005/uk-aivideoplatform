"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, LogOut } from "lucide-react";
import type { UserRole } from "@/lib/types";

export function UserMenu({
  name,
  role,
  links,
}: {
  name: string;
  role: UserRole;
  links: { href: string; label: string }[];
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2 rounded-full border border-line bg-surface py-1 pl-1 pr-3 text-sm hover:border-muted"
        aria-expanded={open}
      >
        <span className="grid h-7 w-7 place-items-center rounded-full bg-ember text-xs font-bold uppercase text-white">
          {name.slice(0, 1)}
        </span>
        <span className="hidden max-w-32 truncate sm:block">{name}</span>
        <ChevronDown className="h-4 w-4 text-muted" />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.18 }}
            className="absolute right-0 mt-2 w-64 overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl"
          >
            <div className="border-b border-line px-4 py-3">
              <p className="truncate text-sm font-semibold">{name}</p>
              <p className="text-xs capitalize text-muted">{role}</p>
            </div>
            <div className="p-1.5">
              {links.map((l) => (
                <Link key={l.href + l.label} href={l.href} onClick={() => setOpen(false)} className="block rounded-xl px-3 py-2 text-sm hover:bg-raised">
                  {l.label}
                </Link>
              ))}
            </div>

            <div className="border-t border-line p-1.5">
              <button
                type="button"
                onClick={async () => {
                  setOpen(false);
                  await fetch("/api/auth/logout", { method: "POST" });
                  window.location.assign("/");
                }}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-[#E8461E] hover:bg-[#E8461E]/10"
              >
                <LogOut className="h-4 w-4" /> Logout
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
