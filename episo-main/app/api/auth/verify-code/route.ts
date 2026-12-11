import { NextResponse } from "next/server";
import { z } from "zod";
import { adminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { verifyOtpForEmail } from "@/lib/otp-store";

const bodySchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit verification code."),
});

export async function POST(req: Request) {
  try {
    const raw = await req.json();
    const parsed = bodySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: parsed.error.issues[0]?.message || "Invalid verification code." },
        { status: 400 }
      );
    }

    const { email, code } = parsed.data;
    const verified = verifyOtpForEmail(email, code);
    if (!verified.ok) {
      return NextResponse.json({ ok: false, error: verified.error }, { status: 400 });
    }

    const { name, role, mode } = verified.record;
    const admin = adminClient();

    // Ensure the Supabase auth user exists and is email-confirmed
    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email,
      email_confirm: true,
    });
    if (createErr && !/already|registered|exists/i.test(createErr.message)) {
      console.error("[verify-code] createUser error:", createErr);
      return NextResponse.json({ ok: false, error: "Could not create user account." }, { status: 500 });
    }

    // Generate a one-time magiclink token to establish a real Supabase session cookie
    const { data: linkData, error: linkErr } = await admin.auth.admin.generateLink({
      type: "magiclink",
      email,
    });
    if (linkErr || !linkData.properties?.email_otp) {
      console.error("[verify-code] generateLink error:", linkErr);
      return NextResponse.json({ ok: false, error: "Could not start session." }, { status: 500 });
    }

    const userId = created?.user?.id ?? linkData.user?.id;
    let finalRole = role;

    if (userId) {
      const { data: existingProfile } = await admin
        .from("profiles")
        .select("id, role")
        .eq("id", userId)
        .maybeSingle();

      if (mode === "signup" || !existingProfile) {
        const displayName = name || email.split("@")[0];
        const signupRole = role === "creator" ? "creator" : "viewer";
        await admin.from("profiles").upsert({
          id: userId,
          email,
          display_name: displayName,
          role: signupRole,
          creator_status: signupRole === "creator" ? "pending" : "none",
        });
        finalRole = signupRole;
      } else {
        finalRole = existingProfile.role;
      }
    }

    const supabase = await createClient();
    const { error: sessionErr } = await supabase.auth.verifyOtp({
      email,
      token: linkData.properties.email_otp,
      type: "email",
    });

    if (sessionErr) {
      console.error("[verify-code] verifyOtp session error:", sessionErr);
      return NextResponse.json({ ok: false, error: "Could not establish session." }, { status: 500 });
    }

    const redirectTo = finalRole === "creator" ? "/creator" : finalRole === "admin" ? "/admin" : "/";
    return NextResponse.json({ ok: true, role: finalRole, redirectTo });
  } catch (err) {
    console.error("[verify-code] Unexpected error:", err);
    return NextResponse.json({ ok: false, error: "Something went wrong." }, { status: 500 });
  }
}
