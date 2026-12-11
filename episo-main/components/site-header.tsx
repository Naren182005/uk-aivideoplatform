import Link from "next/link";
import { Search } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { UserMenu } from "./user-menu";
import { ThemeToggle } from "./theme-toggle";
import { Suspense } from "react";
import { NavLink, SearchHotkey } from "./nav-link";
import { Wordmark } from "./wordmark";
import { buttonClass } from "./ui";

export async function SiteHeader({ theme }: { theme: "light" | "dark" }) {
  const user = await getCurrentUser();
  const isCreator = user && (user.role === "creator" || user.role === "admin");
  const isAdmin = user?.role === "admin";

  return (
    <header className="sticky top-0 z-50 border-b border-line/70 bg-bg/75 backdrop-blur-xl backdrop-saturate-150">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 md:gap-8 md:px-8">
        <Link href="/" aria-label="Epiearn home" className="shrink-0">
          <Wordmark showLogo className="text-[1.7rem]" />
        </Link>

        <SearchHotkey />
        <nav className="hidden items-center gap-1 text-sm font-medium md:flex">
          <Suspense>
          <NavLink href="/" exact>Home</NavLink>
          <NavLink href="/browse">Browse</NavLink>
          <NavLink href="/browse?sort=top">Top 10</NavLink>
          {user && <NavLink href="/library">My library</NavLink>}
          {isCreator && <NavLink href="/creator">Studio</NavLink>}
          {isAdmin && <NavLink href="/admin">Admin</NavLink>}
          </Suspense>
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <Link
            href="/search"
            className="group hidden h-9 items-center gap-2 rounded-full border border-line bg-surface/70 pl-3 pr-4 text-sm text-muted transition hover:border-ink/30 hover:text-ink sm:flex"
          >
            <Search className="h-4 w-4" />
            <span>Search dramas</span>
            <kbd className="ml-2 hidden rounded border border-line px-1.5 text-[10px] font-semibold lg:inline">/</kbd>
          </Link>
          <Link href="/search" aria-label="Search" className="grid h-9 w-9 place-items-center rounded-full border border-line sm:hidden">
            <Search className="h-4 w-4" />
          </Link>
          <ThemeToggle initial={theme} />
          {user ? (
            <UserMenu
              name={user.display_name ?? user.email ?? "You"}
              role={user.role}
              links={
                user.role === "admin"
                  ? [
                      { href: "/admin", label: "Admin Dashboard" },
                      { href: "/admin/review", label: "Approvals" },
                      { href: "/account", label: "My Profile" },
                    ]
                  : user.role === "creator"
                    ? [
                        { href: "/creator", label: "Creator Dashboard" },
                        { href: "/creator/series/new", label: "Upload video" },
                        { href: "/account", label: "My Profile" },
                      ]
                    : [
                        { href: "/account", label: "My Profile" },
                        { href: "/library", label: "Watch history" },
                      ]
              }
            />
          ) : (
            <Link href="/login" className={buttonClass("ink", "sm", "h-9 px-4")}>
              Sign in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
