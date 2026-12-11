/**
 * APP_MODE switches every external dependency.
 *  demo → OTP shown on screen, simulated UPI payments, Supabase-hosted video,
 *         role switcher visible.
 *  prod → real OTP email, Razorpay (UPI/cards), Cloudflare Stream (Phase B).
 */
export type AppMode = "demo" | "prod";

export const APP_MODE: AppMode =
  (process.env.APP_MODE ?? process.env.NEXT_PUBLIC_APP_MODE) === "prod" ? "prod" : "demo";

export const isDemo = APP_MODE === "demo";

/** Client-safe flag (NEXT_PUBLIC_ is inlined at build time). */
export const isDemoClient = process.env.NEXT_PUBLIC_APP_MODE !== "prod";

export function assertDemo(): void {
  if (!isDemo) throw new Error("This action is only available in demo mode.");
}
