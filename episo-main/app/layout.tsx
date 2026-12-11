import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Hind_Siliguri, Instrument_Serif, Manrope } from "next/font/google";
import "./globals.css";
import { ToastProvider } from "@/components/toast";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { MobileTabBar } from "@/components/mobile-tab-bar";
import { SwRegister } from "@/components/sw-register";
import { getTheme } from "@/lib/theme";
import { getCurrentUser } from "@/lib/auth";

const bricolage = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-bricolage", display: "swap", axes: ["opsz", "wdth"] });
const instrument = Instrument_Serif({ subsets: ["latin"], weight: "400", style: ["normal", "italic"], variable: "--font-instrument", display: "swap" });
const manrope = Manrope({ subsets: ["latin"], variable: "--font-manrope", display: "swap" });
const bangla = Hind_Siliguri({ subsets: ["bengali"], weight: ["400", "600"], variable: "--font-bangla", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Epiearn — Short dramas, one episode at a time", template: "%s · Epiearn" },
  description: "Binge-worthy vertical short dramas from Indian creators. The first episodes are always free; unlock the rest one episode at a time with UPI.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Epiearn", statusBarStyle: "default" },
  icons: { icon: "/logo.jpg", apple: "/logo.jpg" },
  openGraph: { title: "Epiearn", description: "Short dramas, one episode at a time.", type: "website", images: ["/logo.jpg"] },
};

export async function generateViewport(): Promise<Viewport> {
  const theme = await getTheme();
  return {
    themeColor: theme === "dark" ? "#0e0d0b" : "#f3efe6",
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover",
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [theme, user] = await Promise.all([getTheme(), getCurrentUser()]);
  return (
    <html
      lang="en"
      className={`${bricolage.variable} ${instrument.variable} ${manrope.variable} ${bangla.variable} ${theme === "dark" ? "dark" : ""}`}
      style={{ colorScheme: theme }}
    >
      <body className="grain min-h-dvh">
        <ToastProvider>
          <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[80] focus:rounded-full focus:bg-ink focus:px-4 focus:py-2 focus:text-bg">
            Skip to content
          </a>
          <SiteHeader theme={theme} />
          <main id="main" className="pb-20 md:pb-0">{children}</main>
          <SiteFooter />
          <MobileTabBar signedIn={!!user} />
          <SwRegister />
        </ToastProvider>
      </body>
    </html>
  );
}
