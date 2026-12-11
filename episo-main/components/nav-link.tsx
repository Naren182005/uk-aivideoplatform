"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { cn } from "@/lib/format";

export function NavLink({ href, exact, children }: { href: string; exact?: boolean; children: ReactNode }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const [path, query] = href.split("?");
  const queryMatches = query ? params.toString().includes(query) : !params.get("sort");
  const active = (exact ? pathname === path : pathname === path || pathname.startsWith(`${path}/`)) && (path !== "/browse" || queryMatches);
  return (
    <Link
      href={href}
      className={cn(
        "relative rounded-full px-3 py-1.5 transition",
        active ? "bg-ink text-bg" : "text-muted hover:bg-raised hover:text-ink",
      )}
    >
      {children}
    </Link>
  );
}

/** Press "/" anywhere (outside inputs) to jump to search. */
export function SearchHotkey() {
  const router = useRouter();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key !== "/" || e.metaKey || e.ctrlKey || /input|textarea|select/i.test(t.tagName) || t.isContentEditable) return;
      e.preventDefault();
      router.push("/search");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);
  return null;
}
