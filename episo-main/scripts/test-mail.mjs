import nodemailer from "nodemailer";

const host = process.env.EMAIL_HOST?.trim() || "smtp-relay.brevo.com";
const port = Number(process.env.EMAIL_PORT) || 587;
const user = process.env.EMAIL_USER?.trim();
const pass = process.env.EMAIL_PASS?.trim();
const fromAddress = process.env.EMAIL_FROM?.trim() || user;

console.log("[test-mail] EMAIL_USER defined:", Boolean(user), "| EMAIL_PASS defined:", Boolean(pass));

if (!user) {
  console.error("Missing EMAIL_USER in .env.local");
  process.exit(1);
}
if (!pass || pass === "your-brevo-smtp-key") {
  console.error("Missing EMAIL_PASS in .env.local");
  process.exit(1);
}

const transporter = nodemailer.createTransport({
  host,
  port,
  secure: port === 465,
  auth: { user, pass },
});

try {
  await transporter.verify();
  console.log(`[test-mail] transporter.verify() succeeded on ${host}:${port}`);
  const info = await transporter.sendMail({
    from: `"EpiEarn" <${fromAddress}>`,
    to: "naren1872005@gmail.com",
    subject: "EpiEarn Brevo SMTP Test",
    text: "Your EpiEarn Brevo SMTP configuration is working!",
    html: `<p>Your <strong style="color:#E8461E;">EpiEarn</strong> Brevo SMTP configuration is working!</p>`,
  });
  console.log("Test email sent:", info.messageId);
} catch (err) {
  console.error("Nodemailer test failed:", err);
  process.exit(1);
}
