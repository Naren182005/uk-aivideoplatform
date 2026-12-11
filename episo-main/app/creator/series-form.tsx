"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ImagePlus } from "lucide-react";
import { createCoverUploadUrl, saveSeries } from "@/app/actions/creator";
import { Button, Card, Field, Input, Select, Textarea } from "@/components/ui";
import { Poster } from "@/components/poster";
import { useToast } from "@/components/toast";
import { createBrowser } from "@/lib/supabase/browser";

const GENRES = ["Drama", "Romance", "Thriller", "Comedy", "Family", "Revenge", "Mystery", "Horror"];

export interface SeriesFormValues {
  id?: string;
  title: string;
  description: string;
  genre: string;
  freeEpisodes: number;
  accentHue: number;
  coverUrl: string | null;
}

export function SeriesForm({ initial }: { initial: SeriesFormValues }) {
  const [v, setV] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [uploading, setUploading] = useState(false);
  const router = useRouter();
  const toast = useToast();
  const set = <K extends keyof SeriesFormValues>(k: K, val: SeriesFormValues[K]) => setV((p) => ({ ...p, [k]: val }));

  const uploadCover = async (file: File) => {
    if (!v.id) return;
    setUploading(true);
    try {
      const res = await createCoverUploadUrl(v.id, file.name);
      if (!res.ok) throw new Error(res.error);
      const { error } = await createBrowser().storage.from("covers").uploadToSignedUrl(res.data!.path, res.data!.token, file);
      if (error) throw error;
      set("coverUrl", res.data!.publicUrl);
      toast({ tone: "success", title: "Cover uploaded. Save to apply." });
    } catch (e) {
      toast({ tone: "error", title: e instanceof Error ? e.message : "Upload failed" });
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="grid gap-8 md:grid-cols-[220px_1fr]">
      <div className="space-y-3">
        <Poster title={v.title || "Your title"} hue={v.accentHue} coverUrl={v.coverUrl} genre={v.genre} />
        <Field label="Poster colour">
          <input type="range" min={0} max={359} value={v.accentHue} onChange={(e) => set("accentHue", Number(e.target.value))} className="w-full accent-ember" />
        </Field>
        <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-line py-3 text-sm text-muted hover:border-muted hover:text-ink">
          <ImagePlus className="h-4 w-4" /> {uploading ? "Uploading…" : v.coverUrl ? "Replace cover" : "Upload cover (optional)"}
          <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" disabled={uploading} onChange={(e) => e.target.files?.[0] && uploadCover(e.target.files[0])} />
        </label>
        {v.coverUrl && (
          <button className="w-full text-xs text-muted hover:text-ink" onClick={() => set("coverUrl", null)}>Use generated poster</button>
        )}
      </div>

      <Card className="p-6">
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              setError(null);
              const res = await saveSeries(v);
              if (!res.ok) return setError(res.error);
              toast({ tone: "success", title: v.id ? "Series saved" : "Series created. Now add episodes." });
              if (!v.id) router.push(`/creator/series/${res.data!.id}`);
              else router.refresh();
            });
          }}
        >
          <Field label="Title">
            <Input value={v.title} onChange={(e) => set("title", e.target.value)} placeholder="The Landlord's Daughter" maxLength={120} />
          </Field>
          <Field label="Description">
            <Textarea value={v.description} onChange={(e) => set("description", e.target.value)} placeholder="One line hook, then what the series is about." maxLength={2000} />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Genre">
              <Select value={v.genre} onChange={(e) => set("genre", e.target.value)}>
                {GENRES.map((g) => <option key={g}>{g}</option>)}
              </Select>
            </Field>
            <Field label="Free episodes" hint="Viewers watch these before paying.">
              <Select value={v.freeEpisodes} onChange={(e) => set("freeEpisodes", Number(e.target.value))}>
                {[1, 2, 3].map((n) => <option key={n} value={n}>{n}</option>)}
              </Select>
            </Field>
          </div>
          {error && <p className="text-sm text-danger">{error}</p>}
          <Button type="submit" variant="teal" disabled={pending}>{pending ? "Saving…" : v.id ? "Save changes" : "Create series"}</Button>
        </form>
      </Card>
    </div>
  );
}
