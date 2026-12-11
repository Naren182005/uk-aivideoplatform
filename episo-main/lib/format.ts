export function formatINR(amount: number | string | null | undefined, opts: { decimals?: boolean } = {}): string {
  const n = Number(amount ?? 0);
  const digits = opts.decimals ? 2 : Number.isInteger(n) ? 0 : 2;
  return `₹${n.toLocaleString("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

export function formatDuration(seconds: number | null | undefined): string {
  if (!seconds) return "";
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "";
  return new Date(iso).toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

/**
 * Normalise a phone number from any country to E.164 digits (without `+`),
 * e.g. `919876543210` or `14155552671`. Bare 10-digit Indian mobile numbers
 * (6-9XXXXXXXXX, optionally prefixed with 0) default to country code 91.
 */
export function normalisePhone(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const hasPlus = trimmed.startsWith("+") || trimmed.startsWith("00");
  const digits = trimmed.replace(/\D/g, "").replace(/^00/, "");
  if (hasPlus) {
    return /^[1-9]\d{6,14}$/.test(digits) ? digits : null;
  }
  const localIn = digits.match(/^0?([6-9]\d{9})$/);
  if (localIn) return `91${localIn[1]}`;
  return /^[1-9]\d{10,14}$/.test(digits) ? digits : null;
}

/** Validate a UPI ID (e.g. name@upi, 9876543210@ybl) or any phone number. */
export function normalisePayoutTarget(input: string): string | null {
  const trimmed = input.trim();
  if (/^[a-zA-Z0-9._-]{2,256}@[a-zA-Z0-9.-]{2,64}$/.test(trimmed)) return trimmed.toLowerCase();
  const phone = normalisePhone(trimmed);
  return phone ? `+${phone}` : null;
}
