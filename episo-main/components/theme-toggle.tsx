"use client";

import { useState } from "react";
import { Moon, Sun } from "lucide-react";
import { cn } from "@/lib/format";

/** Flips the `dark` class on <html> and remembers the choice for a year. */
export function ThemeToggle({ initial, className }: { initial: "light" | "dark"; className?: string }) {
  const [theme, setTheme] = useState(initial);

  const flip = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    const root = document.documentElement;
    root.classList.toggle("dark", next === "dark");
    root.style.colorScheme = next;
    document.cookie = `epiearn-theme=${next}; path=/; max-age=31536000; samesite=lax`;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", next === "dark" ? "#0e0d0b" : "#f3efe6");
  };

  return (
    <button
      type="button"
      onClick={flip}
      aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      title={theme === "dark" ? "Light mode" : "Dark mode"}
      className={cn(
        "relative grid h-9 w-9 place-items-center overflow-hidden rounded-full border border-line text-ink transition hover:bg-raised",
        className,
      )}
    >
      <Sun className={cn("absolute h-4 w-4 transition duration-500 ease-[var(--ease-cine)]", theme === "dark" ? "translate-y-0 rotate-0 opacity-100" : "translate-y-6 rotate-90 opacity-0")} />
      <Moon className={cn("absolute h-4 w-4 transition duration-500 ease-[var(--ease-cine)]", theme === "dark" ? "-translate-y-6 -rotate-90 opacity-0" : "translate-y-0 rotate-0 opacity-100")} />
    </button>
  );
}
