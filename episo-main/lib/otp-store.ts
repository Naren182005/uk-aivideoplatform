import "server-only";
import crypto from "node:crypto";
import type { UserRole } from "@/lib/types";

const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes
const RATE_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const MAX_CODES_PER_WINDOW = 3;
const MAX_ATTEMPTS = 5;

interface OtpRecord {
  hash: string;
  expiresAt: number;
  attempts: number;
  name: string;
  role: UserRole;
  mode: "signin" | "signup";
}

interface GlobalOtpStore {
  codes: Map<string, OtpRecord>;
  rateLimits: Map<string, number[]>;
}

const g = globalThis as unknown as { __epiearnOtpStore?: GlobalOtpStore };
const store: GlobalOtpStore = (g.__epiearnOtpStore ??= {
  codes: new Map(),
  rateLimits: new Map(),
});

function hashCode(code: string): string {
  return crypto.createHash("sha256").update(code).digest("hex");
}

export function checkAndRecordSendRate(email: string): { allowed: boolean; retryAfterSec?: number } {
  const now = Date.now();
  const recent = (store.rateLimits.get(email) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (recent.length >= MAX_CODES_PER_WINDOW) {
    const oldest = recent[0];
    const retryAfterSec = Math.ceil((RATE_WINDOW_MS - (now - oldest)) / 1000);
    store.rateLimits.set(email, recent);
    return { allowed: false, retryAfterSec };
  }
  recent.push(now);
  store.rateLimits.set(email, recent);
  return { allowed: true };
}

export function createOtpForEmail(params: {
  email: string;
  name: string;
  role: UserRole;
  mode: "signin" | "signup";
  fixedCode?: string;
}): string {
  const code = params.fixedCode ?? crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");
  store.codes.set(params.email, {
    hash: hashCode(code),
    expiresAt: Date.now() + OTP_TTL_MS,
    attempts: 0,
    name: params.name,
    role: params.role,
    mode: params.mode,
  });
  return code;
}

export function deleteOtpForEmail(email: string): void {
  store.codes.delete(email);
}

export function verifyOtpForEmail(
  email: string,
  code: string
): { ok: true; record: OtpRecord } | { ok: false; error: string } {
  const rec = store.codes.get(email);
  if (!rec) {
    return { ok: false, error: "No active verification code found. Please request a new one." };
  }

  if (Date.now() > rec.expiresAt) {
    store.codes.delete(email);
    return { ok: false, error: "Code expired" };
  }

  const provided = Buffer.from(hashCode(code), "hex");
  const expected = Buffer.from(rec.hash, "hex");
  const match = provided.length === expected.length && crypto.timingSafeEqual(provided, expected);

  if (!match) {
    rec.attempts += 1;
    if (rec.attempts >= MAX_ATTEMPTS) {
      store.codes.delete(email);
      return { ok: false, error: "Too many wrong attempts. Please request a new code." };
    }
    return { ok: false, error: `Invalid code (${MAX_ATTEMPTS - rec.attempts} attempt(s) remaining).` };
  }

  store.codes.delete(email);
  return { ok: true, record: rec };
}
