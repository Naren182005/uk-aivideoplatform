"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { becomeCreator } from "@/app/actions/creator";
import { Button, Card, Field, Input } from "@/components/ui";
import { useToast } from "@/components/toast";

export function OnboardingForm({ defaultName }: { defaultName: string }) {
  const [displayName, setName] = useState(defaultName);
  const [bkash, setBkash] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const toast = useToast();

  return (
    <Card className="p-6 md:p-8">
      <ul className="mb-6 space-y-2 text-sm text-muted">
        <li>• Upload serialized short dramas and set your own price per episode.</li>
        <li>• The first 1–3 episodes are free so viewers get hooked.</li>
        <li>• You earn a share of every unlock, paid to your UPI ID or mobile.</li>
      </ul>
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            setError(null);
            const res = await becomeCreator({ displayName, bkash });
            if (!res.ok) return setError(res.error);
            toast({ tone: "success", title: "Application sent", body: "The Epiearn team reviews new creators, usually within 24 hours." });
            router.refresh();
          });
        }}
      >
        <Field label="Creator / studio name">
          <Input value={displayName} onChange={(e) => setName(e.target.value)} placeholder="Mumbai Shorts Studio" />
        </Field>
        <Field label="UPI ID or mobile number for payouts" hint="Your earnings are paid here.">
          <Input value={bkash} onChange={(e) => setBkash(e.target.value)} placeholder="name@upi or +91 98765 43210" />
        </Field>
        {error && <p className="text-sm text-danger">{error}</p>}
        <Button type="submit" variant="teal" size="lg" className="w-full" disabled={pending}>
          {pending ? "Saving…" : "Become a creator"}
        </Button>
      </form>
    </Card>
  );
}
