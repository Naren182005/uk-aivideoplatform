import "server-only";
import nodemailer from "nodemailer";

export interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
  text: string;
}

/**
 * Sends an email via Brevo SMTP using EMAIL_HOST, EMAIL_PORT, EMAIL_USER,
 * EMAIL_PASS, and EMAIL_FROM from .env.local.
 */
export async function sendEmail({ to, subject, html, text }: SendEmailInput): Promise<void> {
  const host = process.env.EMAIL_HOST?.trim() || "smtp-relay.brevo.com";
  const port = Number(process.env.EMAIL_PORT) || 587;
  const user = process.env.EMAIL_USER?.trim();
  const pass = process.env.EMAIL_PASS?.trim();
  const fromAddress = process.env.EMAIL_FROM?.trim() || user;

  console.log("[email] EMAIL_USER defined:", Boolean(user), "| EMAIL_PASS defined:", Boolean(pass));

  if (!user) throw new Error("Missing EMAIL_USER in .env.local");
  if (!pass || pass === "your-brevo-smtp-key") {
    throw new Error("Missing EMAIL_PASS in .env.local");
  }
  if (!fromAddress) throw new Error("Missing EMAIL_FROM in .env.local");

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });

  try {
    await transporter.verify();
    console.log(`[email] transporter.verify() succeeded on ${host}:${port}`);
    await transporter.sendMail({
      from: `"EpiEarn" <${fromAddress}>`,
      to,
      subject,
      text,
      html,
    });
  } catch (err) {
    console.error("[email] Nodemailer error:", err);
    throw err;
  }
}
