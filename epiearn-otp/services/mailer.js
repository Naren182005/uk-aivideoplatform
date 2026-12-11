import nodemailer from "nodemailer";

let customSender = null;

/**
 * Allows automated tests to replace the SMTP transport with an in-memory mock.
 */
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
 * Sends a 6-digit verification code via Gmail SMTP.
 * Isolated in this module so it can be swapped for Resend / Postmark / SES later.
 */
export async function sendVerificationEmail({ to, code }) {
  const fromAddress = process.env.GMAIL_USER || "epiearnn@gmail.com";
  const from = `"EpiEarn" <${fromAddress}>`;
  const subject = "Your EpiEarn verification code";
  const text = `Your EpiEarn verification code is: ${code}\n\nThis code expires in 5 minutes. If you did not request it, ignore this email.`;
  const html = `
    <div style="font-family: system-ui, -apple-system, sans-serif; max-width: 460px; margin: 0 auto; padding: 24px; color: #111827;">
      <h2 style="margin: 0 0 12px; font-size: 20px;">EpiEarn Verification</h2>
      <p style="margin: 0 0 16px; font-size: 15px; color: #374151;">Use this code to verify your email address:</p>
      <div style="font-size: 32px; font-weight: 700; letter-spacing: 6px; padding: 14px 20px; background: #f3f4f6; border-radius: 8px; text-align: center; margin-bottom: 16px;">
        ${code}
      </div>
      <p style="margin: 0; font-size: 13px; color: #6b7280;">
        This code expires in 5 minutes. If you did not request it, ignore this email.
      </p>
    </div>
  `.trim();

  if (customSender) {
    return customSender({ from, to, subject, text, html, code });
  }

  const transporter = createGmailTransport();
  await transporter.sendMail({ from, to, subject, text, html });
}
