"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Film, Play } from "lucide-react";
import { passwordAuth } from "@/app/actions/auth";
import { Button, Card, Field, Input } from "@/components/ui";
import { useToast } from "@/components/toast";
import { cn } from "@/lib/format";
import type { UserRole } from "@/lib/types";

const SIGNUP_ROLES: { id: "viewer" | "creator"; label: string; desc: string; icon: typeof Play }[] = [
  { id: "viewer", label: "Viewer", desc: "Watch free episodes & unlock more", icon: Play },
  { id: "creator", label: "Creator", desc: "Upload videos & wait for approval", icon: Film },
];

export function LoginForm({ next }: { next: string; isDemo?: boolean }) {
  const isAdminPortal = next.startsWith("/admin");
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [role, setRole] = useState<UserRole>(isAdminPortal ? "admin" : next.startsWith("/creator") ? "creator" : "viewer");
  const [fullName, setFullName] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const toast = useToast();

  const switchMode = (nextMode: "signin" | "signup") => {
    setMode(nextMode);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const email = identifier.trim().toLowerCase();

    if (mode === "signup" && fullName.trim().length < 2) {
      setError("Please enter your full name.");
      return;
    }
    if (!email.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    setLoading(true);
    try {
      const res = await passwordAuth({
        mode,
        email,
        password,
        name: fullName.trim(),
        role,
      });
      if (!res.ok) {
        setError(res.error || "Authentication failed.");
        return;
      }
      toast({
        tone: "success",
        title: mode === "signup" ? "Account created!" : "Signed in!",
        body: "Welcome to EpiEarn.",
      });
      const target = next && next !== "/" ? next : (res.data?.redirectTo || "/");
      window.location.assign(target);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="p-6 md:p-8">
      {isAdminPortal ? (
        <div className="mb-6 border-b border-line pb-4">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ember">Admin portal</p>
          <p className="mt-1 text-sm text-muted">Sign in with your admin email and password.</p>
        </div>
      ) : (
        <div className="mb-6 grid grid-cols-2 gap-1 rounded-xl border border-line bg-bg/60 p-1">
          <button
            type="button"
            onClick={() => switchMode("signin")}
            className={cn(
              "rounded-lg py-2 text-sm font-semibold transition",
              mode === "signin" ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink",
            )}
          >
            Sign in
          </button>
          <button
            type="button"
            onClick={() => switchMode("signup")}
            className={cn(
              "rounded-lg py-2 text-sm font-semibold transition",
              mode === "signup" ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink",
            )}
          >
            New user? Sign up
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        {mode === "signup" && !isAdminPortal && (
          <>
            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">I am joining as a</p>
              <div className="grid grid-cols-2 gap-2.5">
                {SIGNUP_ROLES.map(({ id, label, desc, icon: Icon }) => {
                  const selected = role === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setRole(id)}
                      className={cn(
                        "flex flex-col items-start rounded-2xl border p-3.5 text-left transition",
                        selected
                          ? "border-ember bg-ember/10 text-ink"
                          : "border-line bg-bg/50 text-muted hover:border-muted hover:text-ink",
                      )}
                    >
                      <Icon className={cn("mb-1.5 h-4 w-4", selected ? "text-ember" : "text-muted")} />
                      <span className="text-sm font-semibold text-ink">{label}</span>
                      <span className="mt-0.5 text-[11px] leading-tight text-muted">{desc}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <Field label="Full name">
              <Input
                placeholder="Your name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </Field>
          </>
        )}

        <Field label="Email">
          <Input
            autoFocus
            inputMode="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
          />
        </Field>

        <Field label="Password">
          <div className="relative">
            <Input
              type={showPassword ? "text" : "password"}
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              placeholder="Enter password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="pr-14"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted hover:text-ink"
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>
        </Field>

        {error && (
          <div className="space-y-1">
            <p className="text-sm text-danger">{error}</p>
            {mode === "signin" && /sign up first/i.test(error) && (
              <button
                type="button"
                onClick={() => switchMode("signup")}
                className="text-xs font-semibold text-ember underline underline-offset-2"
              >
                Create an account now →
              </button>
            )}
          </div>
        )}

        <Button type="submit" size="lg" className="w-full" disabled={loading || !identifier || !password}>
          {loading ? "Please wait…" : mode === "signup" ? "Create account" : "Sign in"}
        </Button>
      </form>
    </Card>
  );
}
