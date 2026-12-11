export type UserRole = "viewer" | "creator" | "admin";
export type CreatorStatus = "none" | "pending" | "active" | "suspended";
export type ContentStatus = "draft" | "pending" | "approved" | "rejected";
export type PaymentStatus = "initiated" | "success" | "failed" | "cancelled";

export interface Profile {
  id: string;
  email: string | null;
  display_name: string | null;
  role: UserRole;
  creator_status: CreatorStatus;
  payout_bkash_number: string | null;
  created_at: string;
}

export interface Series {
  id: string;
  creator_id: string;
  title: string;
  description: string;
  genre: string;
  accent_hue: number;
  cover_url: string | null;
  free_episode_count: number;
  status: ContentStatus;
  reject_reason: string | null;
  created_at: string;
  published_at: string | null;
}

export interface Episode {
  id: string;
  series_id: string;
  number: number;
  title: string;
  description: string;
  duration_s: number | null;
  price_bdt: number;
  status: ContentStatus;
  reject_reason: string | null;
  created_at: string;
}

export interface Payment {
  id: string;
  user_id: string;
  episode_id: string;
  amount_bdt: number;
  provider: "demo" | "bkash" | "razorpay";
  provider_payment_id: string | null;
  provider_trx_id: string | null;
  payer_account: string | null;
  status: PaymentStatus;
  created_at: string;
  completed_at: string | null;
}

export interface Earning {
  id: string;
  creator_id: string;
  payment_id: string;
  episode_id: string;
  gross_bdt: number;
  share_pct: number;
  creator_amount_bdt: number;
  platform_amount_bdt: number;
  created_at: string;
}

export interface Payout {
  id: string;
  creator_id: string;
  amount_bdt: number;
  method: string;
  reference: string | null;
  note: string | null;
  paid_at: string;
}

/** Access state of one episode for the current viewer. */
export type EpisodeAccess = "free" | "unlocked" | "locked" | "owner";
