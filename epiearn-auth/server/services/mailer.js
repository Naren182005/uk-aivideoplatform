import nodemailer from "nodemailer";

let customSender = null;

export function setMailerForTesting(fn) {
  customSender = fn;
}

function createGmailTransport() {
  const user = process.env.GMAIL_USER || "epiearnn@gmail.com";
  const pass = process.env.GMAIL_APP_PASSWORD;

  if (!pass || pass === "your-16-character-app-password") {
    throw new Error("GMAIL_APP_PASSWORD is not configured in .env");
  }

  return nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user, pass },
  });
}

/**
 * Sends a 6-digit verification or password-reset code via Gmail SMTP.
 * Isolated here so it can be swapped for Resend or another provider later.
 */
export async function sendOtpEmail({ to, code, purpose = "signup" }) {
  const fromAddress = process.env.GMAIL_USER || "epiearnn@gmail.com";
  const from = `"EpiEarn" <${fromAddress}>`;
  const isReset = purpose === "reset";
  const subject = isReset ? "Your EpiEarn password reset code" : "Your EpiEarn verification code";
  const intro = isReset
    ? "Use this code to reset your EpiEarn password:"
    : "Use this code to verify your EpiEarn email address:";

  const text = `${intro} ${code}\n\nThis code expires in 5 minutes. If you did not request it, ignore this email.`;
  const html = `
    <div style="font-family: system-ui, -apple-system, sans-serif; max-width: 460px; margin: 0 auto; padding: 24px; color: #111827;">
      <h2 style="margin: 0 0 12px; font-size: 20px;">EpiEarn</h2>
      <p style="margin: 0 0 16px; font-size: 15px; color: #374151;">${intro}</p>
      <div style="font-size: 32px; font-weight: 700; letter-spacing: 6px; padding: 14px 20px; background: #f3f4f6; border-radius: 8px; text-align: center; margin-bottom: 16px;">
        ${code}
      </div>
      <p style="margin: 0; font-size: 13px; color: #6b7280;">
        This code expires in 5 minutes. If you did not request it, ignore this email.
      </p>
    </div>
  `.trim();

  if (customSender) {
    return customSender({ from, to, subject, text, html, code, purpose });
  }

  const transporter = createGmailTransport();
  await transporter.sendMail({ from, to, subject, text, html });
}
