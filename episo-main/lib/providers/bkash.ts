import "server-only";

/**
 * bKash Tokenized Checkout client (v1.2.0-beta).
 * Sandbox: https://tokenized.sandbox.bka.sh/v1.2.0-beta
 * Live:    https://tokenized.pay.bka.sh/v1.2.0-beta
 *
 * Flow: grant → create (user approves on bKash) → callback → execute
 *       (fallback: payment/status) → confirm_payment() with bKash's amount.
 */

function cfg() {
  const base = process.env.BKASH_BASE_URL;
  const appKey = process.env.BKASH_APP_KEY;
  const appSecret = process.env.BKASH_APP_SECRET;
  const username = process.env.BKASH_USERNAME;
  const password = process.env.BKASH_PASSWORD;
  if (!base || !appKey || !appSecret || !username || !password) {
    throw new Error("bKash is not configured: set BKASH_BASE_URL, BKASH_APP_KEY, BKASH_APP_SECRET, BKASH_USERNAME, BKASH_PASSWORD.");
  }
  return { base: base.replace(/\/$/, ""), appKey, appSecret, username, password };
}

export const bkashConfigured = () =>
  Boolean(process.env.BKASH_BASE_URL && process.env.BKASH_APP_KEY && process.env.BKASH_APP_SECRET && process.env.BKASH_USERNAME && process.env.BKASH_PASSWORD);

// id_token is valid for ~1h; reuse it per server instance with a safety margin.
let token: { value: string; expiresAt: number } | null = null;

async function grantToken(): Promise<string> {
  if (token && token.expiresAt > Date.now() + 60_000) return token.value;
  const c = cfg();
  const res = await fetch(`${c.base}/tokenized/checkout/token/grant`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json", username: c.username, password: c.password },
    body: JSON.stringify({ app_key: c.appKey, app_secret: c.appSecret }),
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as { id_token?: string; expires_in?: number; statusMessage?: string; msg?: string };
  if (!res.ok || !data.id_token) throw new Error(`bKash token grant failed: ${data.statusMessage ?? data.msg ?? res.status}`);
  token = { value: data.id_token, expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000 };
  return token.value;
}

async function call<T>(path: string, body: unknown): Promise<T> {
  const c = cfg();
  const idToken = await grantToken();
  const res = await fetch(`${c.base}/tokenized/checkout/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json", Authorization: idToken, "X-APP-Key": c.appKey },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as T & { statusCode?: string; statusMessage?: string };
  if (res.status === 401) token = null; // force a fresh grant next time
  if (!res.ok) throw new Error(`bKash ${path} HTTP ${res.status}: ${data.statusMessage ?? ""}`);
  return data;
}

export interface BkashCreateResponse {
  paymentID?: string;
  bkashURL?: string;
  statusCode?: string;
  statusMessage?: string;
}

export interface BkashPaymentState {
  paymentID?: string;
  trxID?: string;
  transactionStatus?: string; // "Completed" | "Initiated" | "Cancelled" | "Failed" …
  amount?: string;
  currency?: string;
  customerMsisdn?: string;
  payerAccount?: string;
  merchantInvoiceNumber?: string;
  statusCode?: string;
  statusMessage?: string;
}

export async function bkashCreate(input: { invoice: string; amountBdt: number; callbackURL: string; payerReference: string }) {
  const data = await call<BkashCreateResponse>("create", {
    mode: "0011",
    payerReference: input.payerReference,
    callbackURL: input.callbackURL,
    amount: input.amountBdt.toFixed(2),
    currency: "BDT",
    intent: "sale",
    merchantInvoiceNumber: input.invoice,
  });
  if (data.statusCode !== "0000" || !data.paymentID || !data.bkashURL) {
    throw new Error(`bKash could not start the payment: ${data.statusMessage ?? data.statusCode ?? "unknown error"}`);
  }
  return { paymentID: data.paymentID, bkashURL: data.bkashURL };
}

export const bkashExecute = (paymentID: string) => call<BkashPaymentState>("execute", { paymentID });
export const bkashQuery = (paymentID: string) => call<BkashPaymentState>("payment/status", { paymentID });

/**
 * Execute, and if that doesn't return a definitive answer (timeout, already
 * executed, network error) fall back to the status query.
 */
export async function bkashSettle(paymentID: string): Promise<BkashPaymentState> {
  try {
    const ex = await bkashExecute(paymentID);
    if (ex.statusCode === "0000" && ex.transactionStatus) return ex;
  } catch {
    // fall through to query
  }
  return bkashQuery(paymentID);
}
