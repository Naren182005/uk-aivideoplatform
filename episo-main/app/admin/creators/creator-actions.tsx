"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { setCreatorStatus } from "@/app/actions/admin";
import { Button } from "@/components/ui";
import { useToast } from "@/components/toast";

export function CreatorActions({ id, status }: { id: string; status: string }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  const toast = useToast();
  const act = (s: "active" | "suspended") =>
    start(async () => {
      const res = await setCreatorStatus(id, s);
      if (!res.ok) return toast({ tone: "error", title: res.error });
      toast({ tone: "success", title: s === "active" ? "Creator activated" : "Creator suspended, and their series are hidden" });
      router.refresh();
    });

  return status === "active" ? (
    <Button size="sm" variant="danger" disabled={pending} onClick={() => act("suspended")}>Suspend</Button>
  ) : (
    <Button size="sm" variant="teal" disabled={pending} onClick={() => act("active")}>{status === "pending" ? "Approve" : "Reactivate"}</Button>
  );
}
