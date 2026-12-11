import type { Metadata } from "next";
import { adminClient } from "@/lib/supabase/admin";
import { APP_MODE } from "@/lib/mode";
import { razorpayConfigured } from "@/lib/providers/razorpay";
import { streamConfigured } from "@/lib/providers/stream";
import { Badge, Card, PageHeader } from "@/components/ui";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const { data } = await adminClient().from("settings").select("*").eq("id", 1).single();
  const s = data as { revenue_share_pct: number; default_free_episodes: number };

  return (
    <div className="max-w-2xl">
      <PageHeader eyebrow="Admin" title="Settings" />
      <SettingsForm share={Number(s.revenue_share_pct)} freeDefault={s.default_free_episodes} />

      <Card className="mt-6 p-6">
        <p className="mb-3 text-sm font-semibold">Environment</p>
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between"><dt className="text-muted">App mode</dt><dd><Badge tone={APP_MODE === "demo" ? "gold" : "teal"}>{APP_MODE}</Badge></dd></div>
          <div className="flex justify-between"><dt className="text-muted">Payments</dt><dd>{APP_MODE === "demo" ? "Simulated UPI (no money moves)" : razorpayConfigured() ? "Razorpay (UPI / cards)" : <span className="text-danger">Razorpay not configured</span>}</dd></div>
          <div className="flex justify-between"><dt className="text-muted">Login codes</dt><dd>{APP_MODE === "demo" ? "Shown on screen" : "Sent by email"}</dd></div>
          <div className="flex justify-between"><dt className="text-muted">Video</dt><dd>{streamConfigured() ? "Cloudflare Stream (signed)" : "Supabase Storage / URL"}</dd></div>
          <div className="flex justify-between"><dt className="text-muted">Payment reconcile job</dt><dd>{process.env.CRON_SECRET ? "Enabled" : APP_MODE === "demo" ? "Not needed in demo" : <span className="text-danger">CRON_SECRET missing</span>}</dd></div>
        </dl>
        <p className="mt-4 text-xs text-muted">Mode is set by the APP_MODE environment variable. See docs/OPERATIONS.md.</p>
      </Card>
    </div>
  );
}
