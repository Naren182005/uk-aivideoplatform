import crypto from "node:crypto";
import defaultDb from "../db.js";
import { sendVerificationEmail } from "./mailer.js";

export const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes
export const EMAIL_COOLDOWN_MS = 60 * 1000; // 1 request per email per 60 seconds
export const MAX_ATTEMPTS = 5;
export const DAILY_EMAIL_CAP = 450; // Safe buffer below Gmail's ~500/24h limit
const ROLLING_24H_MS = 24 * 60 * 60 * 1000;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// In-memory debug store used strictly for non-production automated tests.
const debugCodes = new Map();

export function normaliseEmail(raw) {
  if (typeof raw !== "string") return "";
  return raw.trim().toLowerCase();
}

export function isValidEmail(email) {
  return email.length <= 254 && EMAIL_RE.test(email);
}

export function hashCode(code) {
  return crypto.createHash("sha256").update(String(code)).digest("hex");
}

/**
 * Debug-only helper for automated tests. Disabled when NODE_ENV=production.
 */
export function getDebugCode(email) {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Debug helper is disabled in production.");
  }
  return debugCodes.get(normaliseEmail(email)) ?? null;
}

export function clearDebugCodes() {
  debugCodes.clear();
}

export function createOtpService({ db = defaultDb, now = () => Date.now(), sendEmail = sendVerificationEmail } = {}) {
  const getRollingCount = (ts) => {
    const cutoff = ts - ROLLING_24H_MS;
    db.prepare("DELETE FROM email_send_log WHERE sent_at < ?").run(cutoff);
    const row = db.prepare("SELECT COUNT(*) AS cnt FROM email_send_log WHERE sent_at >= ?").get(cutoff);
    return row.cnt;
  };

  async function sendCode(rawEmail) {
    const email = normaliseEmail(rawEmail);
    if (!isValidEmail(email)) {
      return { ok: false, status: 400, error: "Please enter a valid email address." };
    }

    const ts = now();

    // Per-email 60-second cooldown
    const existing = db.prepare("SELECT created_at FROM otp_codes WHERE email = ?").get(email);
    if (existing && ts - existing.created_at < EMAIL_COOLDOWN_MS) {
      const waitSec = Math.ceil((EMAIL_COOLDOWN_MS - (ts - existing.created_at)) / 1000);
      return {
        ok: false,
        status: 429,
        error: `Please wait ${waitSec}s before requesting another code for this email.`,
      };
    }

    // Rolling 24-hour Gmail cap check (450/day)
    if (getRollingCount(ts) >= DAILY_EMAIL_CAP) {
      return {
        ok: false,
        status: 429,
        error: "Daily email limit reached. Please try again later.",
      };
    }

    // Generate cryptographically secure 6-digit code
    const code = crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");
    const codeHash = hashCode(code);
    const expiresAt = ts + OTP_TTL_MS;

    // Replace any previous unused code for this email
    db.prepare(
      `INSERT INTO otp_codes (email, code_hash, expires_at, attempts, created_at)
       VALUES (?, ?, ?, 0, ?)
       ON CONFLICT(email) DO UPDATE SET
         code_hash = excluded.code_hash,
         expires_at = excluded.expires_at,
         attempts = 0,
         created_at = excluded.created_at`
    ).run(email, codeHash, expiresAt, ts);

    if (process.env.NODE_ENV !== "production") {
      debugCodes.set(email, code);
    }

    try {
      await sendEmail({ to: email, code });
    } catch {
      // Remove stored code if sending failed so user isn't locked out by cooldown
      db.prepare("DELETE FROM otp_codes WHERE email = ?").run(email);
      debugCodes.delete(email);
      console.error(`[otp] Failed to send verification email to ${email}`);
      return {
        ok: false,
        status: 500,
        error: "Could not send verification email right now. Please try again shortly.",
      };
    }

    db.prepare("INSERT INTO email_send_log (sent_at) VALUES (?)").run(ts);
    return { ok: true, status: 200 };
  }

  function verifyCode(rawEmail, rawCode) {
    const email = normaliseEmail(rawEmail);
    const code = typeof rawCode === "string" ? rawCode.trim() : "";

    if (!isValidEmail(email)) {
      return { ok: false, status: 400, error: "Please enter a valid email address." };
    }
    if (!/^\d{6}$/.test(code)) {
      return { ok: false, status: 400, error: "Please enter the 6-digit verification code." };
    }

    const row = db.prepare("SELECT email, code_hash, expires_at, attempts FROM otp_codes WHERE email = ?").get(email);
    if (!row) {
      return { ok: false, status: 400, error: "No active verification code found. Request a new one." };
    }

    const ts = now();
    if (ts > row.expires_at) {
      db.prepare("DELETE FROM otp_codes WHERE email = ?").run(email);
      debugCodes.delete(email);
      return { ok: false, status: 400, error: "Verification code expired. Please request a new one." };
    }

    const providedBuf = Buffer.from(hashCode(code), "hex");
    const expectedBuf = Buffer.from(row.code_hash, "hex");
    const match = providedBuf.length === expectedBuf.length && crypto.timingSafeEqual(providedBuf, expectedBuf);

    if (!match) {
      const nextAttempts = row.attempts + 1;
      if (nextAttempts >= MAX_ATTEMPTS) {
        db.prepare("DELETE FROM otp_codes WHERE email = ?").run(email);
        debugCodes.delete(email);
        return { ok: false, status: 400, error: "Too many wrong attempts. Code invalidated; request a new one." };
      }
      db.prepare("UPDATE otp_codes SET attempts = ? WHERE email = ?").run(nextAttempts, email);
      return {
        ok: false,
        status: 400,
        error: `Invalid code. ${MAX_ATTEMPTS - nextAttempts} attempt(s) remaining.`,
      };
    }

    // Single use: delete on success
    db.prepare("DELETE FROM otp_codes WHERE email = ?").run(email);
    debugCodes.delete(email);
    return { ok: true, status: 200 };
  }

  return { sendCode, verifyCode };
}

const defaultOtpService = createOtpService();
export const sendCode = defaultOtpService.sendCode;
export const verifyCode = defaultOtpService.verifyCode;
