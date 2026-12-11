"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { recordPayout } from "@/app/actions/admin";
import { Button, Input } from "@/components/ui";
import { useToast } from "@/components/toast";

export function PayoutForm({ creatorId, balance }: { creatorId: string; balance: number }) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(String(balance));
  const [reference, setReference] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const toast = useToast();

  if (!open) return <Button size="sm" variant="gold" onClick={() => setOpen(true)}>Record payout</Button>;

  return (
    <form
      className="flex w-full flex-wrap items-center gap-2 border-t border-line pt-3 md:w-auto md:border-0 md:pt-0"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await recordPayout({ creatorId, amount, reference });
          if (!res.ok) return toast({ tone: "error", title: res.error });
          toast({ tone: "success", title: "Payout recorded" });
          setOpen(false);
          router.refresh();
        });
      }}
    >
      <Input type="number" step="0.01" min="0.01" max={balance} value={amount} onChange={(e) => setAmount(e.target.value)} className="h-9 w-28" aria-label="Amount" />
      <Input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="UTR / TrxID" className="h-9 w-36" aria-label="UPI or payout transaction ID" />
      <Button size="sm" variant="teal" type="submit" disabled={pending}>Save</Button>
      <Button size="sm" variant="ghost" type="button" onClick={() => setOpen(false)}>Cancel</Button>
    </form>
  );
}
