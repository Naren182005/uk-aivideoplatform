"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Compass, Home, Library, Search, User } from "lucide-react";
import { cn } from "@/lib/format";

/** App-style bottom navigation on phones. Hidden in the full-screen player. */
export function MobileTabBar({ signedIn }: { signedIn: boolean }) {
  const pathname = usePathname();
  if (pathname.startsWith("/watch") || pathname.startsWith("/checkout")) return null;

  const tabs = [
    { href: "/", label: "Home", icon: Home, match: (p: string) => p === "/" },
    { href: "/browse", label: "Browse", icon: Compass, match: (p: string) => p.startsWith("/browse") || p.startsWith("/series") },
    { href: "/search", label: "Search", icon: Search, match: (p: string) => p.startsWith("/search") },
    { href: "/library", label: "Library", icon: Library, match: (p: string) => p.startsWith("/library") },
    { href: signedIn ? "/account" : "/login", label: signedIn ? "Account" : "Sign in", icon: User, match: (p: string) => p.startsWith("/account") || p.startsWith("/login") },
  ];

  return (
    <nav className="fixed inset-x-0 bottom-0 z-50 border-t border-line bg-bg/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden" aria-label="Primary">
      <ul className="grid grid-cols-5">
        {tabs.map(({ href, label, icon: Icon, match }) => {
          const active = match(pathname);
          return (
            <li key={label}>
              <Link href={href} className={cn("flex flex-col items-center gap-1 py-2.5 text-[10px] font-semibold", active ? "text-ink" : "text-muted")}>
                <span className={cn("grid h-7 w-12 place-items-center rounded-full transition", active && "bg-ink text-bg")}>
                  <Icon className="h-4 w-4" />
                </span>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
