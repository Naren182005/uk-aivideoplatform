import "server-only";

/**
 * Razorpay Payment Links client (REST API over Basic Auth, no extra SDK).
 * Configure RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET for APP_MODE=prod.
 */

export interface RazorpayPaymentLink {
  id: string;
  short_url: string;
  status: string;
  amount: number;
  amount_paid?: number;
  currency: string;
  reference_id?: string;
  payments?: Array<{
    payment_id?: string;
    status?: string;
    amount?: number;
    method?: string;
  }> | null;
}

function creds() {
  const keyId = process.env.RAZORPAY_KEY_ID ?? "";
  const keySecret = process.env.RAZORPAY_KEY_SECRET ?? "";
  if (!keyId || !keySecret) {
    throw new Error("Razorpay is not configured (set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET).");
  }
  return {
    base: (process.env.RAZORPAY_BASE_URL || "https://api.razorpay.com/v1").replace(/\/$/, ""),
    auth: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`,
  };
}

export function razorpayConfigured(): boolean {
  return Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
}

export async function razorpayCreateLink(input: {
  referenceId: string;
  amountInr: number;
  description: string;
  callbackUrl: string;
}): Promise<{ id: string; shortUrl: string }> {
  const { base, auth } = creds();
  const res = await fetch(`${base}/payment_links`, {
    method: "POST",
    headers: {
      Authorization: auth,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: Math.round(input.amountInr * 100), // paise
      currency: "INR",
      accept_partial: false,
      reference_id: input.referenceId,
      description: input.description,
      callback_url: input.callbackUrl,
      callback_method: "get",
    }),
    cache: "no-store",
  });
  const data = (await res.json()) as RazorpayPaymentLink & { error?: { description?: string } };
  if (!res.ok || !data.id || !data.short_url) {
    throw new Error(data.error?.description ?? `Razorpay createLink failed (${res.status})`);
  }
  return { id: data.id, shortUrl: data.short_url };
}

export async function razorpayGetLink(linkId: string): Promise<RazorpayPaymentLink> {
  const { base, auth } = creds();
  const res = await fetch(`${base}/payment_links/${encodeURIComponent(linkId)}`, {
    method: "GET",
    headers: { Authorization: auth },
    cache: "no-store",
  });
  const data = (await res.json()) as RazorpayPaymentLink & { error?: { description?: string } };
  if (!res.ok || !data.id) {
    throw new Error(data.error?.description ?? `Razorpay getLink failed (${res.status})`);
  }
  return data;
}
