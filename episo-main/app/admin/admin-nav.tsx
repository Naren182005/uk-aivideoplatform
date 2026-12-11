"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BadgeCheck, LayoutDashboard, Receipt, Settings, TrendingUp, Users, Wallet } from "lucide-react";
import { cn } from "@/lib/format";

const ITEMS = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/review", label: "Review queue", icon: BadgeCheck },
  { href: "/admin/pricing", label: "Pricing & performance", icon: TrendingUp },
  { href: "/admin/creators", label: "Creators", icon: Users },
  { href: "/admin/payments", label: "Payments", icon: Receipt },
  { href: "/admin/payouts", label: "Payouts", icon: Wallet },
  { href: "/admin/settings", label: "Settings", icon: Settings },
];

export function AdminNav() {
  const path = usePathname();
  return (
    <nav className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto px-4 md:sticky md:top-28 md:mx-0 md:flex-col md:self-start md:px-0">
      <p className="mb-2 hidden px-3 text-[10px] font-bold uppercase tracking-[0.25em] text-ember md:block">Admin</p>
      {ITEMS.map(({ href, label, icon: Icon }) => {
        const active = href === "/admin" ? path === href : path.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            className={cn(
              "flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2 text-sm transition",
              active ? "bg-raised text-ink" : "text-muted hover:bg-surface hover:text-ink",
            )}
          >
            <Icon className={cn("h-4 w-4", active && "text-ember")} /> {label}
          </Link>
        );
      })}
    </nav>
  );
}
