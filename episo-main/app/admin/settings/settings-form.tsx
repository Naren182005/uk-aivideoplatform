"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { updateSettings } from "@/app/actions/admin";
import { Button, Card, Field, Input, Select } from "@/components/ui";
import { useToast } from "@/components/toast";

export function SettingsForm({ share, freeDefault }: { share: number; freeDefault: number }) {
  const [pct, setPct] = useState(share);
  const [free, setFree] = useState(freeDefault);
  const [pending, start] = useTransition();
  const router = useRouter();
  const toast = useToast();

  return (
    <Card className="p-6">
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const res = await updateSettings({ revenueSharePct: pct, defaultFreeEpisodes: free });
            if (!res.ok) return toast({ tone: "error", title: res.error });
            toast({ tone: "success", title: "Settings saved" });
            router.refresh();
          });
        }}
      >
        <Field label="Creator revenue share (%)" hint={`Of every ₹100 unlock, the creator earns ₹${pct} and Epiearn keeps ₹${100 - pct}. Changes apply to future unlocks only; past earnings keep the rate they were made at.`}>
          <Input type="number" min={0} max={100} step={0.5} value={pct} onChange={(e) => setPct(Number(e.target.value))} className="w-32" />
        </Field>
        <Field label="Default free episodes for new series">
          <Select value={free} onChange={(e) => setFree(Number(e.target.value))} className="w-32">
            {[1, 2, 3].map((n) => <option key={n} value={n}>{n}</option>)}
          </Select>
        </Field>
        <Button type="submit" variant="teal" disabled={pending}>Save settings</Button>
      </form>
    </Card>
  );
}
