import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { adminClient } from "@/lib/supabase/admin";
import { PageHeader } from "@/components/ui";
import { SeriesForm } from "../../series-form";

export const metadata: Metadata = { title: "New series" };

export default async function NewSeriesPage() {
  const user = await requireUser("/creator/series/new");
  if (!(user.role === "admin" || (user.role === "creator" && user.creator_status !== "suspended"))) redirect("/creator");
  const { data: settings } = await adminClient().from("settings").select("default_free_episodes").eq("id", 1).single();

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 md:px-8 md:py-14">
      <PageHeader eyebrow="Creator studio" title="New series" />
      <SeriesForm
        initial={{
          title: "",
          description: "",
          genre: "Drama",
          freeEpisodes: (settings as { default_free_episodes: number } | null)?.default_free_episodes ?? 3,
          accentHue: Math.floor(Math.random() * 360),
          coverUrl: null,
        }}
      />
    </div>
  );
}
