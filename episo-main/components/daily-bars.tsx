"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

/**
 * Single-series daily bar chart (one hue → no legend; the card title names it).
 * Thin bars, 4px rounded tops, recessive grid, hover tooltip.
 */
export function DailyBars({
  data,
  color = "var(--color-teal)",
  valueLabel,
  format = (v: number) => String(v),
}: {
  data: { day: string; value: number }[];
  color?: string;
  valueLabel: string;
  format?: (v: number) => string;
}) {
  return (
    <div className="h-56 w-full text-muted [&_.recharts-cartesian-axis-line]:stroke-line [&_.recharts-cartesian-axis-tick-value]:fill-muted [&_.recharts-cartesian-grid_line]:stroke-line">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, left: -16, bottom: 0 }} barCategoryGap={2}>
          <CartesianGrid vertical={false} stroke="#2A2A36" strokeDasharray="0" />
          <XAxis
            dataKey="day"
            tickLine={false}
            axisLine={{ stroke: "#2A2A36" }}
            tick={{ fill: "#9A9AA8", fontSize: 11 }}
            interval="preserveStartEnd"
            minTickGap={24}
          />
          <YAxis tickLine={false} axisLine={false} tick={{ fill: "#9A9AA8", fontSize: 11 }} allowDecimals={false} width={48} tickFormatter={(v) => format(Number(v))} />
          <Tooltip
            cursor={{ fill: "currentColor", fillOpacity: 0.08 }}
            contentStyle={{ background: "var(--color-surface)", border: "1px solid var(--color-line)", borderRadius: 12, color: "var(--color-ink)", fontSize: 12 }}
            labelStyle={{ color: "var(--color-muted)" }}
            formatter={(v) => [format(Number(v)), valueLabel]}
          />
          <Bar dataKey="value" fill={color} radius={[4, 4, 0, 0]} maxBarSize={14} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
