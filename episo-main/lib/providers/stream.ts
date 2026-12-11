import "server-only";
import { createHmac, createSign, timingSafeEqual } from "node:crypto";

/**
 * Cloudflare Stream: uploads, URL imports, signed playback, webhook checks.
 *
 * Env:
 *  CF_ACCOUNT_ID, CF_STREAM_API_TOKEN (Stream:Edit)
 *  CF_STREAM_CUSTOMER_CODE   the "xxxx" in customer-xxxx.cloudflarestream.com
 *  CF_STREAM_SIGNING_KEY_ID  + CF_STREAM_SIGNING_KEY_PEM (from POST /stream/keys;
 *                            the "pem" field, base64 or raw PEM both accepted)
 *  CF_STREAM_WEBHOOK_SECRET  (from PUT /stream/webhook)
 */
export const streamConfigured = () =>
  Boolean(
    process.env.CF_ACCOUNT_ID &&
      process.env.CF_STREAM_API_TOKEN &&
      process.env.CF_STREAM_CUSTOMER_CODE &&
      process.env.CF_STREAM_SIGNING_KEY_ID &&
      process.env.CF_STREAM_SIGNING_KEY_PEM,
  );

/** Basic (single POST) uploads are capped at 200 MB by Cloudflare. */
export const STREAM_MAX_UPLOAD_BYTES = 200 * 1024 * 1024;
const MAX_DURATION_S = 30 * 60;

async function cf<T>(path: string, init?: RequestInit): Promise<T> {
  const account = process.env.CF_ACCOUNT_ID;
  const tokenValue = process.env.CF_STREAM_API_TOKEN;
  if (!account || !tokenValue) throw new Error("Cloudflare Stream is not configured.");
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/stream${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${tokenValue}`, "Content-Type": "application/json", ...(init?.headers ?? {}) },
    cache: "no-store",
  });
  const body = (await res.json().catch(() => ({}))) as { success?: boolean; result?: T; errors?: { message: string }[] };
  if (!res.ok || !body.success) {
    throw new Error(`Cloudflare Stream: ${body.errors?.map((e) => e.message).join("; ") || `HTTP ${res.status}`}`);
  }
  return body.result as T;
}

export interface StreamMeta {
  creatorId: string;
  seriesId: string;
  name?: string;
}

export interface StreamVideo {
  uid: string;
  readyToStream: boolean;
  duration: number;
  meta?: Record<string, string>;
  status?: { state?: string; errorReasonText?: string };
}

/** One-time upload URL the browser POSTs the file to (multipart field "file"). */
export async function createDirectUpload(meta: StreamMeta): Promise<{ uploadURL: string; uid: string }> {
  return cf("/direct_upload", {
    method: "POST",
    body: JSON.stringify({ maxDurationSeconds: MAX_DURATION_S, requireSignedURLs: true, meta: { ...meta } }),
  });
}

/** Cloudflare fetches the file from `url` itself (no size limit on our side). */
export async function copyFromUrl(url: string, meta: StreamMeta): Promise<StreamVideo> {
  return cf("/copy", { method: "POST", body: JSON.stringify({ url, requireSignedURLs: true, meta: { ...meta } }) });
}

export const getStreamVideo = (uid: string) => cf<StreamVideo>(`/${encodeURIComponent(uid)}`);

export async function deleteStreamVideo(uid: string): Promise<void> {
  await cf(`/${encodeURIComponent(uid)}`, { method: "DELETE" }).catch(() => undefined);
}

const b64url = (b: Buffer | string) => Buffer.from(b).toString("base64url");

function signingKeyPem(): string {
  const raw = (process.env.CF_STREAM_SIGNING_KEY_PEM ?? "").trim();
  if (raw.includes("BEGIN")) return raw.replace(/\\n/g, "\n");
  return Buffer.from(raw, "base64").toString("utf8");
}

/** RS256 token signed locally (no API call per view). */
export function signStreamToken(uid: string, ttlS: number): string {
  const kid = process.env.CF_STREAM_SIGNING_KEY_ID!;
  const header = b64url(JSON.stringify({ alg: "RS256", kid }));
  const payload = b64url(JSON.stringify({ sub: uid, kid, exp: Math.floor(Date.now() / 1000) + ttlS }));
  const sig = createSign("RSA-SHA256").update(`${header}.${payload}`).sign(signingKeyPem());
  return `${header}.${payload}.${b64url(sig)}`;
}

export function streamHlsUrl(uid: string, ttlS: number): string {
  const code = process.env.CF_STREAM_CUSTOMER_CODE!;
  return `https://customer-${code}.cloudflarestream.com/${signStreamToken(uid, ttlS)}/manifest/video.m3u8`;
}

/** Verifies `Webhook-Signature: time=…,sig1=…` (HMAC-SHA256 of "time.body"). */
export function verifyStreamWebhook(header: string | null, body: string, maxAgeS = 300): boolean {
  const secret = process.env.CF_STREAM_WEBHOOK_SECRET;
  if (!secret || !header) return false;
  const parts = Object.fromEntries(header.split(",").map((kv) => kv.trim().split("=") as [string, string]));
  const time = Number(parts.time);
  if (!parts.sig1 || !Number.isFinite(time) || Math.abs(Date.now() / 1000 - time) > maxAgeS) return false;
  const expected = createHmac("sha256", secret).update(`${parts.time}.${body}`).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(parts.sig1);
  return a.length === b.length && timingSafeEqual(a, b);
}
