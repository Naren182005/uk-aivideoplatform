"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { isDemo } from "@/lib/mode";
import { otpProvider } from "@/lib/providers/otp";
import { createClient } from "@/lib/supabase/server";
import { adminClient } from "@/lib/supabase/admin";
import { normalisePhone } from "@/lib/format";
import type { UserRole } from "@/lib/types";

export type ActionResult<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

/**
 * Accepts an email or a mobile number from any country. In demo mode a phone
 * number maps to a synthetic email so it behaves like phone OTP without SMS.
 */
function toLoginEmail(identifier: string): string | null {
  const trimmed = identifier.trim().toLowerCase();
  if (z.email().safeParse(trimmed).success) return trimmed;
  const phone = normalisePhone(trimmed);
  if (phone && isDemo) return `${phone}@phone.demo`;
  return null;
}

export async function requestOtp(
  identifier: string,
  mode: "signin" | "signup" = "signin"
): Promise<ActionResult<{ email: string; demoCode?: string }>> {
  const email = toLoginEmail(identifier);
  if (!email) {
    return { ok: false, error: isDemo ? "Enter a valid email or mobile number (e.g. +919876543210 or 9876543210)." : "Enter a valid email." };
  }

  const { data: existing } = await adminClient()
    .from("profiles")
    .select("id")
    .eq("email", email)
    .maybeSingle();

  if (mode === "signin" && !existing) {
    return { ok: false, error: "No account found for this email. Please sign up first." };
  }
  if (mode === "signup" && existing) {
    return { ok: false, error: "An account with this email already exists. Please sign in instead." };
  }

  try {
    const { demoCode } = await otpProvider.send(email);
    return { ok: true, data: { email, demoCode } };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Could not send code." };
  }
}

const roleSchema = z.enum(["viewer", "creator", "admin"]);

export async function verifyOtp(
  email: string,
  code: string,
  intendedRole: UserRole = "viewer",
  mode: "signin" | "signup" = "signin",
  fullName?: string
): Promise<ActionResult<{ redirectTo: string; signedUp?: boolean }>> {
  const token = code.replace(/\D/g, "");
  if (token.length < 6 || token.length > 10) return { ok: false, error: "Enter the code from your email." };
  const parsedRole = roleSchema.safeParse(intendedRole);
  const role: UserRole = parsedRole.success ? parsedRole.data : "viewer";

  const supabase = await createClient();
  const { data: authData, error } = await supabase.auth.verifyOtp({ email, token, type: "email" });
  if (error || !authData.user) return { ok: false, error: "That code is invalid or expired." };

  const db = adminClient();
  const userId = authData.user.id;
  let { data: profile } = await db.from("profiles").select("id, role, creator_status").eq("id", userId).maybeSingle();

  if (mode === "signup") {
    const cleanName = fullName?.trim() || authData.user.email?.split("@")[0] || "User";
    const signupRole: UserRole = role === "creator" ? "creator" : "viewer";
    await db.from("profiles").upsert({
      id: userId,
      email: authData.user.email,
      display_name: cleanName,
      role: signupRole,
      creator_status: signupRole === "creator" ? "pending" : "none",
    });
    await supabase.auth.signOut();
    revalidatePath("/", "layout");
    return { ok: true, data: { redirectTo: "/login", signedUp: true } };
  }

  if (!profile) {
    await supabase.auth.signOut();
    return { ok: false, error: "No account found for this email. Please sign up first." };
  }

  if (profile.role === "admin") {
    revalidatePath("/", "layout");
    return { ok: true, data: { redirectTo: "/admin" } };
  }
  if (profile.role === "creator") {
    revalidatePath("/", "layout");
    return { ok: true, data: { redirectTo: "/creator" } };
  }

  revalidatePath("/", "layout");
  return { ok: true, data: { redirectTo: "/browse" } };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  redirect("/");
}

const passwordAuthSchema = z.object({
  mode: z.enum(["signin", "signup"]),
  email: z.string().trim().toLowerCase().email("Please enter a valid email address."),
  password: z.string().min(6, "Password must be at least 6 characters."),
  name: z.string().trim().max(100).optional().default(""),
  role: z.enum(["viewer", "creator", "admin"]).optional().default("viewer"),
});

export async function passwordAuth(
  input: z.input<typeof passwordAuthSchema>
): Promise<ActionResult<{ redirectTo: string }>> {
  const parsed = passwordAuthSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message || "Invalid input." };
  }

  const { mode, email, password, name, role } = parsed.data;
  const admin = adminClient();
  const supabase = await createClient();

  if (mode === "signup") {
    if (name.trim().length < 2) {
      return { ok: false, error: "Please enter your full name." };
    }
    const { data: existing } = await admin.from("profiles").select("id").eq("email", email).maybeSingle();
    if (existing) {
      return { ok: false, error: "An account with this email already exists. Please sign in instead." };
    }
    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    if (createErr || !created.user) {
      return { ok: false, error: createErr?.message || "Could not create account." };
    }
    const signupRole: UserRole = role === "creator" ? "creator" : "viewer";
    await admin.from("profiles").upsert({
      id: created.user.id,
      email,
      display_name: name.trim(),
      role: signupRole,
      creator_status: signupRole === "creator" ? "pending" : "none",
    });
    const { error: signInErr } = await supabase.auth.signInWithPassword({ email, password });
    if (signInErr) return { ok: false, error: signInErr.message };
    revalidatePath("/", "layout");
    return { ok: true, data: { redirectTo: signupRole === "creator" ? "/creator" : "/" } };
  }

  let { data: profile } = await admin.from("profiles").select("id, role").eq("email", email).maybeSingle();

  const DEMO_ROLES: Record<string, { role: UserRole; name: string; creator_status: string }> = {
    "viewer@epiearn.demo": { role: "viewer", name: "Demo Viewer", creator_status: "none" },
    "creator@epiearn.demo": { role: "creator", name: "Demo Creator", creator_status: "active" },
    "admin@epiearn.demo": { role: "admin", name: "Epiearn Admin", creator_status: "none" },
  };

  if (!profile && isDemo && email in DEMO_ROLES && password === "Epi@123") {
    const d = DEMO_ROLES[email];
    const { data: created } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    let userId = created?.user?.id;
    if (!userId) {
      const { data: linkData } = await admin.auth.admin.generateLink({ type: "magiclink", email });
      userId = linkData?.user?.id;
    }
    if (userId) {
      await admin.from("profiles").upsert({
        id: userId,
        email,
        display_name: d.name,
        role: d.role,
        creator_status: d.creator_status,
      });
      profile = { id: userId, role: d.role };
    }
  }

  if (!profile) {
    return { ok: false, error: "No account found for this email. Please sign up first." };
  }

  if (isDemo && email.endsWith("@epiearn.demo") && password === "Epi@123") {
    await admin.auth.admin.updateUserById(profile.id, { password, email_confirm: true });
  }

  const { error: signInErr } = await supabase.auth.signInWithPassword({ email, password });
  if (signInErr) {
    return { ok: false, error: "Invalid email or password." };
  }

  revalidatePath("/", "layout");
  const redirectTo = profile.role === "creator" ? "/creator" : profile.role === "admin" ? "/admin" : "/";
  return { ok: true, data: { redirectTo } };
}

