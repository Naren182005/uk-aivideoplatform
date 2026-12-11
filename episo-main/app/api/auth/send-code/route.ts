import { NextResponse } from "next/server";
import { z } from "zod";
import { isDemo } from "@/lib/mode";
import { adminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/providers/email";
import { checkAndRecordSendRate, createOtpForEmail, deleteOtpForEmail } from "@/lib/otp-store";
import type { UserRole } from "@/lib/types";

const bodySchema = z.object({
  name: z.string().trim().max(100).optional().default(""),
  email: z.string().trim(),
  role: z.enum(["viewer", "creator", "admin"]).optional().default("viewer"),
  mode: z.enum(["signin", "signup"]).optional().default("signup"),
});

export async function POST(req: Request) {
  try {
    const raw = await req.json();
    const parsed = bodySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400 });
    }

    const { name, role, mode } = parsed.data;
    const input = parsed.data.email.trim();

    if (!input.includes("@") && /^[\d\s+\-().]{6,}$/.test(input)) {
      return NextResponse.json({ ok: false, error: "Mobile OTP coming soon, please use email" }, { status: 400 });
    }

    const emailCheck = z.email().safeParse(input.toLowerCase());
    if (!emailCheck.success) {
      return NextResponse.json({ ok: false, error: "Please enter a valid email address." }, { status: 400 });
    }
    const email = emailCheck.data;

    if (mode === "signup" && name.trim().length < 2) {
      return NextResponse.json({ ok: false, error: "Please enter your full name." }, { status: 400 });
    }

    const { data: existing } = await adminClient()
      .from("profiles")
      .select("id, role, display_name")
      .eq("email", email)
      .maybeSingle();

    if (mode === "signin" && !existing) {
      return NextResponse.json(
        { ok: false, error: "No account found for this email. Please sign up first." },
        { status: 404 }
      );
    }
    if (mode === "signup" && existing) {
      return NextResponse.json(
        { ok: false, error: "An account with this email already exists. Please sign in instead." },
        { status: 409 }
      );
    }

    const rate = checkAndRecordSendRate(email);
    if (!rate.allowed) {
      return NextResponse.json(
        { ok: false, error: `Too many codes requested. Please wait ${rate.retryAfterSec}s and try again.` },
        { status: 429 }
      );
    }

    const resolvedRole: UserRole =
      mode === "signin" && existing ? (existing.role as UserRole) : role === "creator" ? "creator" : "viewer";
    const resolvedName = mode === "signin" && existing ? existing.display_name || "" : name.trim();

    const isDemoAccount = isDemo && email.endsWith("@epiearn.demo");
    const code = createOtpForEmail({
      email,
      name: resolvedName,
      role: resolvedRole,
      mode,
      fixedCode: isDemoAccount ? "123456" : undefined,
    });

    if (isDemoAccount) {
      return NextResponse.json({ ok: true, demoCode: code });
    }

    const html = `
      <div style="font-family: system-ui, -apple-system, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; background: #ffffff; color: #111827; border: 1px solid #e5e7eb; border-radius: 12px;">
        <div style="margin-bottom: 16px;">
          <span style="font-size: 22px; font-weight: 800; letter-spacing: -0.04em; color: #111827;">epiearn<span style="color: #E8461E;">.</span></span>
        </div>
        <h2 style="margin: 0 0 8px; font-size: 18px; color: #111827;">Your verification code</h2>
        <p style="margin: 0 0 18px; font-size: 14px; color: #4b5563;">
          Use the 6-digit code below to verify your email address on EpiEarn:
        </p>
        <div style="font-size: 32px; font-weight: 800; letter-spacing: 8px; padding: 16px 20px; background: #fff5f2; border: 1px solid #E8461E; border-radius: 10px; text-align: center; color: #E8461E; margin-bottom: 18px;">
          ${code}
        </div>
        <p style="margin: 0; font-size: 13px; color: #6b7280;">
          This code is valid for <strong>5 minutes</strong>. If you did not request it, you can safely ignore this email.
        </p>
      </div>
    `.trim();

    const text = `Your EpiEarn verification code is: ${code}\n\nThis code is valid for 5 minutes. If you did not request it, ignore this email.`;

    try {
      await sendEmail({
        to: email,
        subject: "Your EpiEarn verification code",
        html,
        text,
      });
    } catch (err) {
      deleteOtpForEmail(email);
      console.error("SEND-CODE ERROR:", err);
      const message =
        process.env.NODE_ENV !== "production" && err instanceof Error
          ? err.message
          : "Failed to send verification email. Please try again.";
      return NextResponse.json({ ok: false, error: message }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("SEND-CODE ERROR:", err);
    const message =
      process.env.NODE_ENV !== "production" && err instanceof Error ? err.message : "Something went wrong.";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
