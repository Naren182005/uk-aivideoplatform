import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { z } from "zod";
import { isDemo } from "@/lib/mode";
import { adminClient } from "@/lib/supabase/admin";
import type { UserRole } from "@/lib/types";

const bodySchema = z.object({
  mode: z.enum(["signin", "signup"]).default("signin"),
  email: z.string().trim().toLowerCase().email("Please enter a valid email address."),
  password: z.string().min(6, "Password must be at least 6 characters."),
  name: z.string().trim().max(100).optional().default(""),
  role: z.enum(["viewer", "creator", "admin"]).optional().default("viewer"),
});

export async function POST(req: Request) {
  try {
    const raw = await req.json();
    const parsed = bodySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: parsed.error.issues[0]?.message || "Invalid input." },
        { status: 400 }
      );
    }

    const { mode, email, password, name, role } = parsed.data;
    const admin = adminClient();
    const cookieStore = await cookies();
    const pendingCookies: { name: string; value: string; options: Record<string, unknown> }[] = [];

    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach((c) => pendingCookies.push(c));
          },
        },
      }
    );

    const jsonWithCookies = (body: Record<string, unknown>, status = 200) => {
      const res = NextResponse.json(body, { status });
      for (const { name: cName, value, options } of pendingCookies) {
        res.cookies.set(cName, value, options);
      }
      return res;
    };

    if (mode === "signup") {
      if (name.trim().length < 2) {
        return NextResponse.json({ ok: false, error: "Please enter your full name." }, { status: 400 });
      }

      const { data: existing } = await admin.from("profiles").select("id").eq("email", email).maybeSingle();
      if (existing) {
        return NextResponse.json(
          { ok: false, error: "An account with this email already exists. Please sign in instead." },
          { status: 409 }
        );
      }

      const { data: created, error: createErr } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
      });
      if (createErr || !created.user) {
        return NextResponse.json(
          { ok: false, error: createErr?.message || "Could not create account." },
          { status: 400 }
        );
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
      if (signInErr) {
        return NextResponse.json({ ok: false, error: signInErr.message }, { status: 400 });
      }

      return jsonWithCookies({
        ok: true,
        redirectTo: signupRole === "creator" ? "/creator" : "/",
      });
    }

    // Sign in
    let { data: profile } = await admin
      .from("profiles")
      .select("id, role")
      .eq("email", email)
      .maybeSingle();

    const DEMO_ROLES: Record<string, { role: UserRole; name: string; creator_status: string }> = {
      "viewer@epiearn.demo": { role: "viewer", name: "Demo Viewer", creator_status: "none" },
      "creator@epiearn.demo": { role: "creator", name: "Demo Creator", creator_status: "active" },
      "admin@epiearn.demo": { role: "admin", name: "Epiearn Admin", creator_status: "none" },
    };

    const isDemoCred = isDemo && email in DEMO_ROLES && password === "Epi@123";

    if (!profile && isDemoCred) {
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
      return NextResponse.json(
        { ok: false, error: "No account found for this email. Please sign up first." },
        { status: 404 }
      );
    }

    if (isDemo && email.endsWith("@epiearn.demo") && password === "Epi@123") {
      await admin.auth.admin.updateUserById(profile.id, { password, email_confirm: true });
    }

    const { error: signInErr } = await supabase.auth.signInWithPassword({ email, password });
    if (signInErr) {
      return NextResponse.json({ ok: false, error: "Invalid email or password." }, { status: 401 });
    }

    const redirectTo = profile.role === "creator" ? "/creator" : profile.role === "admin" ? "/admin" : "/";
    return jsonWithCookies({ ok: true, redirectTo });
  } catch (err) {
    console.error("[auth/password] error:", err);
    return NextResponse.json({ ok: false, error: "Something went wrong." }, { status: 500 });
  }
}
