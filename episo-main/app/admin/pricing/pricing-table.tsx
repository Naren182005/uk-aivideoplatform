"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";
import { updateEpisodePrice } from "@/app/actions/admin";
import { Badge, Button, Card, Input, Select } from "@/components/ui";
import { useToast } from "@/components/toast";
import { formatINR } from "@/lib/format";

export interface PricingEpisodeRow {
  id: string;
  seriesId: string;
  seriesTitle: string;
  creatorName: string;
  number: number;
  title: string;
  priceBdt: number;
  status: string;
  isFree: boolean;
  views: number;
  completed: number;
  likes: number;
  unlocks: number;
  revenue: number;
  suggestedPrice: number;
  tier: "Hit" | "Strong" | "Steady" | "New";
}

type SortKey = "revenue" | "views" | "unlocks" | "likes" | "series";

const TIER_TONE: Record<PricingEpisodeRow["tier"], "ember" | "teal" | "gold" | "neutral"> = {
  Hit: "ember",
  Strong: "teal",
  Steady: "gold",
  New: "neutral",
};

export function PricingTable({ rows, seriesList }: { rows: PricingEpisodeRow[]; seriesList: { id: string; title: string }[] }) {
  const [seriesFilter, setSeriesFilter] = useState("all");
  const [sortBy, setSortBy] = useState<SortKey>("revenue");
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows
      .filter((r) => (seriesFilter === "all" ? true : r.seriesId === seriesFilter))
      .filter((r) => (!q ? true : r.title.toLowerCase().includes(q) || r.seriesTitle.toLowerCase().includes(q) || r.creatorName.toLowerCase().includes(q)))
      .sort((a, b) => {
        if (sortBy === "revenue") return b.revenue - a.revenue || b.unlocks - a.unlocks;
        if (sortBy === "views") return b.views - a.views || b.likes - a.likes;
        if (sortBy === "unlocks") return b.unlocks - a.unlocks || b.revenue - a.revenue;
        if (sortBy === "likes") return b.likes - a.likes || b.views - a.views;
        return a.seriesTitle.localeCompare(b.seriesTitle) || a.number - b.number;
      });
  }, [rows, seriesFilter, sortBy, query]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search series, episode, or creator…"
          className="h-10 min-w-52 flex-1"
        />
        <Select value={seriesFilter} onChange={(e) => setSeriesFilter(e.target.value)} className="h-10 w-auto min-w-44">
          <option value="all">All series</option>
          {seriesList.map((s) => (
            <option key={s.id} value={s.id}>{s.title}</option>
          ))}
        </Select>
        <Select value={sortBy} onChange={(e) => setSortBy(e.target.value as SortKey)} className="h-10 w-auto">
          <option value="revenue">Sort: Top revenue</option>
          <option value="views">Sort: Most views</option>
          <option value="unlocks">Sort: Most unlocks</option>
          <option value="likes">Sort: Most likes</option>
          <option value="series">Sort: Series &amp; episode #</option>
        </Select>
      </div>

      <Card className="overflow-x-auto">
        <table className="w-full min-w-[780px] text-left text-sm">
          <thead>
            <tr className="border-b border-line text-xs uppercase tracking-wider text-muted">
              <th className="px-4 py-3 font-semibold">Episode</th>
              <th className="px-3 py-3 font-semibold">Performance</th>
              <th className="px-3 py-3 font-semibold text-right">Views</th>
              <th className="px-3 py-3 font-semibold text-right">Likes</th>
              <th className="px-3 py-3 font-semibold text-right">Unlocks</th>
              <th className="px-3 py-3 font-semibold text-right">Revenue</th>
              <th className="px-4 py-3 font-semibold text-right">Price (₹)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {filtered.map((row) => (
              <PricingRow key={row.id} row={row} />
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-muted">
                  No episodes match this filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

function PricingRow({ row }: { row: PricingEpisodeRow }) {
  const [price, setPrice] = useState(row.priceBdt);
  const [savedPrice, setSavedPrice] = useState(row.priceBdt);
  const [pending, start] = useTransition();
  const router = useRouter();
  const toast = useToast();

  const completionPct = row.views > 0 ? Math.round((row.completed / row.views) * 100) : 0;
  const dirty = price !== savedPrice;

  const commit = (nextPrice: number) =>
    start(async () => {
      const res = await updateEpisodePrice({ episodeId: row.id, priceBdt: nextPrice });
      if (!res.ok) return toast({ tone: "error", title: res.error });
      setPrice(nextPrice);
      setSavedPrice(nextPrice);
      toast({ tone: "success", title: `Ep ${row.number} updated to ₹${nextPrice}` });
      router.refresh();
    });

  return (
    <tr className="hover:bg-raised/40">
      <td className="px-4 py-3">
        <p className="font-medium text-ink">
          {row.seriesTitle} · <span className="text-muted">Ep {row.number}:</span> {row.title}
        </p>
        <p className="text-xs text-muted">by {row.creatorName} · {row.status}</p>
      </td>
      <td className="px-3 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone={TIER_TONE[row.tier]}>{row.tier}</Badge>
          {row.views > 0 && <span className="text-xs text-muted">{completionPct}% done</span>}
        </div>
      </td>
      <td className="px-3 py-3 text-right tabular-nums">{row.views.toLocaleString()}</td>
      <td className="px-3 py-3 text-right tabular-nums">{row.likes.toLocaleString()}</td>
      <td className="px-3 py-3 text-right tabular-nums">{row.unlocks.toLocaleString()}</td>
      <td className="px-3 py-3 text-right font-medium tabular-nums">{formatINR(row.revenue)}</td>
      <td className="px-4 py-3">
        {row.isFree ? (
          <div className="flex justify-end">
            <Badge tone="teal">Free</Badge>
          </div>
        ) : (
          <div className="flex items-center justify-end gap-1.5">
            {row.suggestedPrice !== savedPrice && (
              <button
                type="button"
                disabled={pending}
                onClick={() => commit(row.suggestedPrice)}
                title="Apply performance-based suggested price"
                className="inline-flex items-center gap-1 rounded-full border border-gold/40 bg-gold/10 px-2 py-1 text-[11px] font-medium text-gold hover:bg-gold/20 disabled:opacity-50"
              >
                <Sparkles className="h-3 w-3" /> Use ₹{row.suggestedPrice}
              </button>
            )}
            <span className="text-xs text-muted">₹</span>
            <Input
              type="number"
              min={1}
              max={1000}
              value={price}
              onChange={(e) => setPrice(Number(e.target.value))}
              className="h-8 w-20 px-2 text-right text-sm tabular-nums"
              aria-label={`Price for ${row.seriesTitle} episode ${row.number}`}
            />
            <Button
              size="sm"
              variant={dirty ? "teal" : "outline"}
              disabled={pending || !dirty}
              onClick={() => commit(price)}
              className="h-8 px-2.5 text-xs"
            >
              Save
            </Button>
          </div>
        )}
      </td>
    </tr>
  );
}
