import "server-only";
import { isDemo } from "@/lib/mode";
import { adminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export interface OtpProvider {
  /** Sends (or, in demo, returns) a one-time code for `email`. */
  send(email: string): Promise<{ demoCode?: string }>;
}

/**
 * DEMO: generate the code server-side via the admin API and hand it back so
 * the UI can show it. No email/SMS is sent.
 */
const demoOtp: OtpProvider = {
  async send(email) {
    const admin = adminClient();
    // Ensure the user exists (generateLink "magiclink" needs an existing user).
    const { error: createErr } = await admin.auth.admin.createUser({ email, email_confirm: true });
    if (createErr && !/already|registered|exists/i.test(createErr.message)) throw createErr;

    const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
    if (error) throw error;
    const code = data.properties?.email_otp;
    if (!code) throw new Error("Supabase did not return an OTP");
    return { demoCode: code };
  },
};

/** PROD: Supabase emails the code (configure SMTP in Supabase for volume). */
const emailOtp: OtpProvider = {
  async send(email) {
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
    if (error) throw error;
    return {};
  },
};

export const otpProvider: OtpProvider = isDemo ? demoOtp : emailOtp;
