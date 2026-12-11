import crypto from "node:crypto";
import defaultDb from "../db.js";
import { sendOtpEmail } from "./mailer.js";

export const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes
export const EMAIL_COOLDOWN_MS = 60 * 1000; // 1 per email per 60s
export const MAX_CODE_ATTEMPTS = 5;
export const DAILY_EMAIL_CAP = 450; // Safe buffer under Gmail's ~500/24h limit
const ROLLING_24H_MS = 24 * 60 * 60 * 1000;

const debugCodes = new Map();

export function hashSha256(value) {
  return crypto.createHash("sha256").update(String(value)).digest("hex");
}

export function getDebugCode(email, purpose = "signup") {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Debug helper is disabled in production.");
  }
  return debugCodes.get(`${email.trim().toLowerCase()}:${purpose}`) ?? null;
}

export function clearDebugCodes() {
  debugCodes.clear();
}

export function createOtpService({ db = defaultDb, now = () => Date.now(), sendEmail = sendOtpEmail } = {}) {
  function getRollingCount(ts) {
    const cutoff = ts - ROLLING_24H_MS;
    db.prepare("DELETE FROM email_send_log WHERE sent_at < ?").run(cutoff);
    return db.prepare("SELECT COUNT(*) AS cnt FROM email_send_log WHERE sent_at >= ?").get(cutoff).cnt;
  }

  async function issueCode(rawEmail, purpose = "signup") {
    const email = rawEmail.trim().toLowerCase();
    const ts = now();

    const recent = db
      .prepare("SELECT created_at FROM email_codes WHERE email = ? AND purpose = ? ORDER BY created_at DESC LIMIT 1")
      .get(email, purpose);

    if (recent && ts - recent.created_at < EMAIL_COOLDOWN_MS) {
      const waitSec = Math.ceil((EMAIL_COOLDOWN_MS - (ts - recent.created_at)) / 1000);
      return {
        ok: false,
        status: 429,
        error: `Please wait ${waitSec}s before requesting another code.`,
      };
    }

    if (getRollingCount(ts) >= DAILY_EMAIL_CAP) {
      return {
        ok: false,
        status: 429,
        error: "Please try again later.",
      };
    }

    const code = crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");
    const codeHash = hashSha256(code);
    const id = crypto.randomUUID();
    const expiresAt = ts + OTP_TTL_MS;

    // Replace any previous unused code for this email + purpose
    const replaceTx = db.transaction(() => {
      db.prepare("UPDATE email_codes SET used_at = ? WHERE email = ? AND purpose = ? AND used_at IS NULL").run(ts, email, purpose);
      db.prepare(
        "INSERT INTO email_codes (id, email, purpose, code_hash, expires_at, attempts, used_at, created_at) VALUES (?, ?, ?, ?, ?, 0, NULL, ?)"
      ).run(id, email, purpose, codeHash, expiresAt, ts);
    });
    replaceTx();

    if (process.env.NODE_ENV !== "production") {
      debugCodes.set(`${email}:${purpose}`, code);
    }

    try {
      await sendEmail({ to: email, code, purpose });
    } catch {
      db.prepare("DELETE FROM email_codes WHERE id = ?").run(id);
      debugCodes.delete(`${email}:${purpose}`);
      console.error(`[mailer] Failed to send ${purpose} code`);
      return {
        ok: false,
        status: 500,
        error: "Could not send verification email right now. Please try again later.",
      };
    }

    db.prepare("INSERT INTO email_send_log (sent_at) VALUES (?)").run(ts);
    return { ok: true, status: 200 };
  }

  function verifyCode(rawEmail, rawCode, purpose = "signup") {
    const email = rawEmail.trim().toLowerCase();
    const code = typeof rawCode === "string" ? rawCode.trim() : "";

    if (!/^\d{6}$/.test(code)) {
      return { ok: false, status: 400, error: "Enter the 6-digit verification code." };
    }

    const row = db
      .prepare(
        "SELECT id, code_hash, expires_at, attempts FROM email_codes WHERE email = ? AND purpose = ? AND used_at IS NULL ORDER BY created_at DESC LIMIT 1"
      )
      .get(email, purpose);

    if (!row) {
      return { ok: false, status: 400, error: "No active verification code found. Request a new one." };
    }

    const ts = now();
    if (ts > row.expires_at) {
      db.prepare("UPDATE email_codes SET used_at = ? WHERE id = ?").run(ts, row.id);
      debugCodes.delete(`${email}:${purpose}`);
      return { ok: false, status: 400, error: "This code has expired. Please request a new one." };
    }

    const providedBuf = Buffer.from(hashSha256(code), "hex");
    const expectedBuf = Buffer.from(row.code_hash, "hex");
    const match = providedBuf.length === expectedBuf.length && crypto.timingSafeEqual(providedBuf, expectedBuf);

    if (!match) {
      const nextAttempts = row.attempts + 1;
      if (nextAttempts >= MAX_CODE_ATTEMPTS) {
        db.prepare("UPDATE email_codes SET attempts = ?, used_at = ? WHERE id = ?").run(nextAttempts, ts, row.id);
        debugCodes.delete(`${email}:${purpose}`);
        return { ok: false, status: 400, error: "Too many wrong attempts. Please request a new code." };
      }
      db.prepare("UPDATE email_codes SET attempts = ? WHERE id = ?").run(nextAttempts, row.id);
      return {
        ok: false,
        status: 400,
        error: `Invalid code. ${MAX_CODE_ATTEMPTS - nextAttempts} attempt(s) remaining.`,
      };
    }

    db.prepare("UPDATE email_codes SET used_at = ? WHERE id = ?").run(ts, row.id);
    debugCodes.delete(`${email}:${purpose}`);
    return { ok: true, status: 200 };
  }

  return { issueCode, verifyCode };
}

const defaultOtp = createOtpService();
export const issueCode = defaultOtp.issueCode;
export const verifyCode = defaultOtp.verifyCode;
