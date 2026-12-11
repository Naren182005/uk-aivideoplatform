import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { isDemo } from "@/lib/mode";
import { listApprovedSeries } from "@/lib/queries";
import { Poster } from "@/components/poster";
import { Eyebrow } from "@/components/ui";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : null;
  const currentUser = await getCurrentUser();
  if (currentUser) {
    const roleHome = currentUser.role === "admin" ? "/admin" : currentUser.role === "creator" ? "/creator" : "/";
    redirect(safeNext ?? roleHome);
  }
  const posters = (await listApprovedSeries().catch(() => [])).slice(0, 6);

  return (
    <div className="mx-auto grid min-h-[calc(100dvh-4rem)] max-w-7xl gap-6 px-4 py-8 md:px-8 lg:grid-cols-[1.1fr_1fr] lg:py-12">
      {/* Editorial panel */}
      <div className="relative hidden overflow-hidden rounded-[2rem] bg-inverse p-10 text-on-inverse lg:flex lg:flex-col lg:justify-between">
        <div aria-hidden className="absolute -right-10 top-10 grid w-[70%] rotate-6 grid-cols-3 gap-3 opacity-90">
          {posters.map((s, i) => (
            <div key={s.id} className={i % 2 ? "translate-y-10" : ""}>
              <Poster title={s.title} hue={s.accent_hue} coverUrl={s.cover_url} size="sm" className="rounded-2xl" />
            </div>
          ))}
        </div>
        <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-inverse via-inverse/70 to-transparent" />
        <div className="relative flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.jpg" alt="Epiearn" className="h-10 w-10 rounded-xl border border-white/15 object-cover" />
          <span className="eyebrow opacity-75">Epiearn · Short drama</span>
        </div>
        <div className="relative">
          <p className="display text-7xl leading-[0.9] xl:text-8xl">
            Your next <span className="serif text-ember">episode</span> awaits.
          </p>
          <p className="mt-6 max-w-sm opacity-70">Free episodes in every series. Unlock the rest one at a time with UPI, and pick up exactly where you left off.</p>
        </div>
      </div>

      {/* Form */}
      <div className="flex flex-col justify-center lg:px-10">
        <Eyebrow>Welcome to Epiearn</Eyebrow>
        <h1 className="display mb-8 mt-4 text-5xl md:text-6xl">
          Sign in <span className="serif text-ember">or</span> join
        </h1>
        <LoginForm next={safeNext ?? "/"} isDemo={isDemo} />
        <p className="mt-6 text-xs text-muted">
          By continuing you agree to our <a href="/legal/terms" className="underline underline-offset-2 hover:text-ink">terms</a> and{" "}
          <a href="/legal/privacy" className="underline underline-offset-2 hover:text-ink">privacy policy</a>.
        </p>
      </div>
    </div>
  );
}
