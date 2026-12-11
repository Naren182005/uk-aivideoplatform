import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/format";

type Variant = "ember" | "gold" | "ghost" | "outline" | "danger" | "teal" | "ink" | "paper";
type Size = "sm" | "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 rounded-full font-semibold transition duration-300 ease-[var(--ease-cine)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ember disabled:opacity-50 disabled:pointer-events-none active:scale-[0.97] cursor-pointer whitespace-nowrap";

const variants: Record<Variant, string> = {
  ember: "bg-ember text-on-accent hover:bg-ember-deep shadow-[0_12px_30px_-14px_var(--color-ember)]",
  gold: "bg-gold text-on-accent hover:brightness-110 shadow-[0_12px_30px_-14px_var(--color-gold)]",
  teal: "bg-teal text-on-accent hover:brightness-110",
  ink: "bg-ink text-bg hover:opacity-85",
  paper: "bg-bg text-ink hover:bg-surface",
  ghost: "text-ink hover:bg-raised",
  outline: "border border-ink/15 text-ink hover:border-ink/40 hover:bg-raised/60",
  danger: "bg-danger/10 text-danger border border-danger/35 hover:bg-danger/20",
};

const sizes: Record<Size, string> = {
  sm: "h-8 px-3.5 text-xs",
  md: "h-10 px-5 text-sm",
  lg: "h-13 px-7 text-base",
};

export function buttonClass(variant: Variant = "ember", size: Size = "md", extra?: string) {
  return cn(base, variants[variant], sizes[size], extra);
}

export function Button({
  variant = "ember",
  size = "md",
  className,
  ...props
}: ComponentProps<"button"> & { variant?: Variant; size?: Size }) {
  return <button className={buttonClass(variant, size, className)} {...props} />;
}

export function ButtonLink({
  variant = "ember",
  size = "md",
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant; size?: Size }) {
  return <Link className={buttonClass(variant, size, className)} {...props} />;
}

export function Card({ className, ...props }: ComponentProps<"div">) {
  return <div className={cn("rounded-3xl border border-line bg-surface shadow-lift", className)} {...props} />;
}

const badgeTones = {
  neutral: "bg-raised text-muted",
  gold: "bg-gold/15 text-gold",
  teal: "bg-teal/12 text-teal",
  ember: "bg-ember/12 text-ember",
  danger: "bg-danger/12 text-danger",
  ink: "bg-ink text-bg",
} as const;

export function Badge({ tone = "neutral", children, className }: { tone?: keyof typeof badgeTones; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider", badgeTones[tone], className)}>
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const tone =
    status === "approved" || status === "success" || status === "active"
      ? "teal"
      : status === "pending" || status === "initiated"
        ? "gold"
        : status === "rejected" || status === "failed" || status === "suspended"
          ? "danger"
          : "neutral";
  return <Badge tone={tone}>{status}</Badge>;
}

export const inputClass =
  "w-full h-11 rounded-2xl border border-line bg-bg px-4 text-sm text-ink placeholder:text-muted/70 outline-none transition focus:border-ink/50 focus:ring-4 focus:ring-ember/15";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(inputClass, className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cn(inputClass, "h-auto min-h-24 py-3", className)} {...props} />;
}

export function Select({ className, ...props }: ComponentProps<"select">) {
  return <select className={cn(inputClass, "appearance-none", className)} {...props} />;
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="eyebrow text-muted">{label}</span>
      {children}
      {hint && <span className="block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p className={cn("eyebrow flex items-center gap-2 text-ember", className)}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {children}
    </p>
  );
}

export function PageHeader({ eyebrow, title, accent, children }: { eyebrow?: string; title: string; accent?: string; children?: ReactNode }) {
  return (
    <div className="mb-10 flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
      <div>
        {eyebrow && <Eyebrow className="mb-3">{eyebrow}</Eyebrow>}
        <h1 className="display text-5xl md:text-7xl">
          {title}
          {accent && (
            <>
              {" "}
              <span className="serif text-ember">{accent}</span>
            </>
          )}
        </h1>
      </div>
      {children}
    </div>
  );
}

export function Stat({ label, value, tone = "ink", sub }: { label: string; value: string; tone?: "ink" | "teal" | "gold" | "ember"; sub?: string }) {
  const color = { ink: "text-ink", teal: "text-teal", gold: "text-gold", ember: "text-ember" }[tone];
  return (
    <Card className="p-5">
      <p className="eyebrow text-muted">{label}</p>
      <p className={cn("display mt-3 text-4xl md:text-5xl", color)}>{value}</p>
      {sub && <p className="mt-1 text-xs text-muted">{sub}</p>}
    </Card>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <Card className="flex flex-col items-center justify-center gap-3 p-12 text-center">
      <p className="display text-3xl">{title}</p>
      {children}
    </Card>
  );
}

/** Section heading used across editorial pages: big title + optional serif accent + right slot. */
export function SectionTitle({ eyebrow, title, accent, right, className }: { eyebrow?: string; title: string; accent?: string; right?: ReactNode; className?: string }) {
  return (
    <div className={cn("mb-6 flex flex-wrap items-end justify-between gap-3", className)}>
      <div>
        {eyebrow && <Eyebrow className="mb-2">{eyebrow}</Eyebrow>}
        <h2 className="display text-4xl md:text-5xl">
          {title}
          {accent && (
            <>
              {" "}
              <span className="serif text-ember">{accent}</span>
            </>
          )}
        </h2>
      </div>
      {right}
    </div>
  );
}
