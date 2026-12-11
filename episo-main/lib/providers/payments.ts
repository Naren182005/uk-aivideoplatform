import "server-only";
import { randomBytes } from "node:crypto";
import { isDemo } from "@/lib/mode";
import { razorpayCreateLink } from "@/lib/providers/razorpay";

export interface CreatePaymentInput {
  paymentId: string;
  amountBdt: number;
  description: string;
}

export interface PaymentProvider {
  id: "demo" | "bkash" | "razorpay";
  /** Registers the payment with the provider and returns where to send the user. */
  createPayment(input: CreatePaymentInput): Promise<{ providerPaymentId: string; redirectUrl: string }>;
}

/** DEMO: a simulated UPI checkout screen inside the app. */
const demoProvider: PaymentProvider = {
  id: "demo",
  async createPayment({ paymentId }) {
    return {
      providerPaymentId: `UPI-${randomBytes(6).toString("hex").toUpperCase()}`,
      redirectUrl: `/checkout/demo/${paymentId}`,
    };
  },
};

/**
 * PROD: Razorpay Payment Links (UPI, cards, netbanking). The user is sent to
 * Razorpay, completes payment, and is redirected to /api/pay/razorpay/callback.
 */
const razorpayProvider: PaymentProvider = {
  id: "razorpay",
  async createPayment({ paymentId, amountBdt, description }) {
    const site = (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/$/, "");
    if (!/^https?:\/\//.test(site)) throw new Error("NEXT_PUBLIC_SITE_URL must be set for Razorpay callbacks.");
    const { id, shortUrl } = await razorpayCreateLink({
      referenceId: paymentId,
      amountInr: amountBdt,
      description,
      callbackUrl: `${site}/api/pay/razorpay/callback`,
    });
    return { providerPaymentId: id, redirectUrl: shortUrl };
  },
};

export const paymentProvider: PaymentProvider = isDemo ? demoProvider : razorpayProvider;

export function newDemoTrxId(): string {
  return `UTR${Date.now().toString(36).toUpperCase()}${randomBytes(3).toString("hex").toUpperCase()}`;
}
