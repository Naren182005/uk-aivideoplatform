import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, LogOut } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { getTheme } from "@/lib/theme";
import { signOut } from "@/app/actions/auth";
import { Badge, Card, PageHeader } from "@/components/ui";
import { ThemeToggle } from "@/components/theme-toggle";
import { formatDate } from "@/lib/format";
import { ProfileForm } from "./profile-form";

export const metadata: Metadata = { title: "Account" };
export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const user = await requireUser("/account");
  const theme = await getTheme();
  const isCreator = user.role === "creator" || user.role === "admin";

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 md:px-8 md:py-14">
      <PageHeader eyebrow={`Member since ${formatDate(user.created_at).split(",")[0]}`} title="Your" accent="account" />

      <div className="grid gap-4 md:grid-cols-[1.3fr_1fr]">
        <Card className="p-6 md:p-8">
          <p className="eyebrow text-muted">Profile</p>
          <div className="mt-5 flex items-center gap-4">
            <span className="display grid h-16 w-16 place-items-center rounded-full bg-ember text-3xl text-on-accent">
              {(user.display_name ?? user.email ?? "?").slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0">
              <p className="truncate text-lg font-semibold">{user.display_name ?? "—"}</p>
              <p className="truncate text-sm text-muted">{user.email?.endsWith("@phone.demo") ? `+${user.email.split("@")[0]}` : user.email}</p>
              <Badge tone="ink" className="mt-2 capitalize">{user.role}</Badge>
            </div>
          </div>
          <ProfileForm initial={user.display_name ?? ""} />
        </Card>

        <div className="grid gap-4">
          <Card className="flex items-center justify-between gap-4 p-6">
            <div>
              <p className="eyebrow text-muted">Appearance</p>
              <p className="mt-2 font-semibold">{theme === "dark" ? "Dark" : "Light"} mode</p>
              <p className="text-xs text-muted">Saved on this device.</p>
            </div>
            <ThemeToggle initial={theme} className="h-12 w-12" />
          </Card>

          <Card className="p-2">
            {[
              ["/library", "My library & payments"],
              [isCreator ? "/creator" : "/creator", isCreator ? "Creator studio" : "Become a creator"],
              ["/help", "Help & FAQ"],
              ["/legal/refunds", "Refund policy"],
            ].map(([href, label]) => (
              <Link key={label} href={href} className="flex items-center justify-between rounded-2xl px-4 py-3 text-sm font-semibold transition hover:bg-raised">
                {label} <ArrowUpRight className="h-4 w-4 text-muted" />
              </Link>
            ))}
            <form action={signOut}>
              <button className="flex w-full items-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold text-danger transition hover:bg-danger/10">
                <LogOut className="h-4 w-4" /> Sign out
              </button>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
}
