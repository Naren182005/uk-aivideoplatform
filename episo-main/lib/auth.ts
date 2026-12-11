import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { adminClient } from "@/lib/supabase/admin";
import type { Profile, UserRole } from "@/lib/types";

/** Current user + profile, memoised per request. Null when signed out. */
export const getCurrentUser = cache(async (): Promise<Profile | null> => {
  const supabase = await createClient();
  let {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    const store = await cookies();
    const all = store.getAll().filter((c) => c.name.startsWith("sb-") && c.name.includes("-auth-token"));
    const single = all.find((c) => c.name.endsWith("-auth-token"));
    const joined = single
      ? single.value
      : all
          .sort((a, b) => a.name.localeCompare(b.name))
          .map((c) => c.value)
          .join("");
    if (joined) {
      try {
        const raw = joined.startsWith("base64-")
          ? Buffer.from(joined.slice(7), "base64").toString("utf8")
          : joined;
        const parsed = JSON.parse(raw) as { access_token?: string };
        if (parsed.access_token) {
          const res = await supabase.auth.getUser(parsed.access_token);
          user = res.data.user;
        }
      } catch {
        // Ignore malformed cookie
      }
    }
  }

  if (!user) return null;

  const { data } = await adminClient().from("profiles").select("*").eq("id", user.id).maybeSingle();
  if (data) return data as Profile;

  // Trigger missed (e.g. user created before migration): create the profile.
  const { data: created } = await adminClient()
    .from("profiles")
    .upsert({ id: user.id, email: user.email, display_name: user.email?.split("@")[0] })
    .select("*")
    .single();
  return (created as Profile) ?? null;
});

export async function requireUser(next = "/"): Promise<Profile> {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return user;
}

export async function requireRole(role: UserRole, next = "/"): Promise<Profile> {
  const user = await requireUser(next);
  if (user.role === "admin") return user; // admins can see everything
  if (user.role !== role) redirect("/");
  return user;
}

/** For server actions: throws instead of redirecting. */
export async function assertUser(): Promise<Profile> {
  const user = await getCurrentUser();
  if (!user) throw new Error("Please sign in first.");
  return user;
}

export async function assertAdmin(): Promise<Profile> {
  const user = await assertUser();
  if (user.role !== "admin") throw new Error("Admins only.");
  return user;
}

export async function assertActiveCreator(): Promise<Profile> {
  const user = await assertUser();
  if (user.role === "admin") return user;
  if (user.role !== "creator") {
    throw new Error("Sign in as a creator to upload.");
  }
  if (user.creator_status === "suspended") {
    throw new Error("Your creator account is suspended.");
  }
  return user;
}
