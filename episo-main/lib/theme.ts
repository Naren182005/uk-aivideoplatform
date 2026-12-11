import "server-only";
import { cookies } from "next/headers";

export type Theme = "light" | "dark";
export const THEME_COOKIE = "epiearn-theme";

/** Light is the default; the cookie lets the server render the right theme (no flash). */
export async function getTheme(): Promise<Theme> {
  return (await cookies()).get(THEME_COOKIE)?.value === "dark" ? "dark" : "light";
}
