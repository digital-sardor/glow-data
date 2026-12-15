import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import localFont from "next/font/local";
import { ThemeSync } from "../components/ui/shell";
import type { ReactNode } from "react";
import "../components/ui/tokens.css";
import "../components/ui/base.css";
import "../components/ui/layout-pass.css";
import "../components/ui/edition12.css";

const manrope = localFont({
  src: "./fonts/Manrope-Variable.ttf",
  weight: "200 800",
  variable: "--font-manrope",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Glow Data", template: "%s · Glow Data" },
  applicationName: "Glow Data",
  appleWebApp: { capable: true, title: "Glow Data", statusBarStyle: "default" },
  icons: { apple: [{ url: "/gd-180.png", sizes: "180x180", type: "image/png" }] },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FFFFFF" },
    { media: "(prefers-color-scheme: dark)", color: "#101114" },
  ],
};

// Тема выбирается до первой отрисовки, чтобы не было вспышки. Светлая — по умолчанию (D-013).
const themeScript = `try{var t=localStorage.getItem("glow-theme");if(t==="system")t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";if(t==="dark"||t==="light"){document.documentElement.dataset.theme=t;document.querySelectorAll('meta[name="theme-color"]').forEach(function(m){m.content=t==="dark"?"#101114":"#FFFFFF";m.removeAttribute("media")})}}catch(e){}`;

export default async function RootLayout({ children }: { children: ReactNode }) {
  const nonce = (await headers()).get("x-glow-nonce") ?? undefined;
  return <html lang="ru" data-theme="light" className={manrope.variable} suppressHydrationWarning>
    <head><script nonce={nonce} dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
    <body><ThemeSync />{children}</body>
  </html>;
}
