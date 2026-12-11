"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { updateProfile } from "@/app/actions/engage";
import { Button, Field, Input } from "@/components/ui";
import { useToast } from "@/components/toast";

export function ProfileForm({ initial }: { initial: string }) {
  const [name, setName] = useState(initial);
  const [pending, start] = useTransition();
  const toast = useToast();
  const router = useRouter();
  return (
    <form
      className="mt-8 flex flex-wrap items-end gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await updateProfile({ displayName: name });
          if (!res.ok) return toast({ tone: "error", title: res.error });
          toast({ tone: "success", title: "Name updated" });
          router.refresh();
        });
      }}
    >
      <div className="min-w-48 flex-1">
        <Field label="Display name">
          <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
        </Field>
      </div>
      <Button type="submit" variant="ink" disabled={pending || name.trim() === initial || name.trim().length < 2}>
        {pending ? "Saving…" : "Save"}
      </Button>
    </form>
  );
}
