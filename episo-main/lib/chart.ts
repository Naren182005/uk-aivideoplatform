/** Buckets rows into the last `days` UTC calendar days (oldest → newest). */
export function bucketDaily<T>(rows: T[], dateOf: (r: T) => string, valueOf: (r: T) => number, days = 30) {
  const out: { day: string; value: number }[] = [];
  const index = new Map<string, number>();
  const now = Date.now();
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now - i * 86_400_000);
    index.set(d.toISOString().slice(0, 10), out.length);
    out.push({ day: d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: "UTC" }), value: 0 });
  }
  for (const r of rows) {
    const i = index.get(new Date(dateOf(r)).toISOString().slice(0, 10));
    if (i !== undefined) out[i].value += valueOf(r);
  }
  return out;
}
