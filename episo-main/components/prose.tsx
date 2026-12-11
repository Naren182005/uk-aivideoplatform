import type { ReactNode } from "react";

/** Long-form text styling for help/legal pages. */
export function Prose({ children }: { children: ReactNode }) {
  return (
    <div className="max-w-2xl space-y-5 text-[17px] leading-relaxed text-ink/85 [&_a]:font-semibold [&_a]:text-ember [&_a]:underline-offset-4 hover:[&_a]:underline [&_h2]:display [&_h2]:pt-6 [&_h2]:text-3xl [&_h2]:text-ink [&_li]:pl-1 [&_strong]:text-ink [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5">
      {children}
    </div>
  );
}
