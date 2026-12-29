import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import Script from "next/script";
import {
  generateCustom,
  themeToStyle,
} from "@tallyline/silver-lining";
import type { CSSProperties, ReactNode } from "react";
import "@fontsource/atkinson-hyperlegible-next/400.css";
import "@fontsource/atkinson-hyperlegible-next/400-italic.css";
import "@fontsource/atkinson-hyperlegible-next/500.css";
import "@fontsource/atkinson-hyperlegible-next/600.css";
import "@fontsource/commit-mono/400.css";
import "@fontsource/commit-mono/500.css";
import "./globals.css";
import { TelemetryProvider } from "@/components/telemetry-provider";
import { getUmamiConfig } from "@/lib/analytics";
import { themeColorsFor } from "@/lib/appearance";
import { readAppearanceCookie } from "@/lib/appearance-server";

// CSP nonces are per-request, so every page must render dynamically
// (see lib/security-headers.ts); static HTML cannot carry a nonce.
export const dynamic = "force-dynamic";

const description = "Agent-native issue tracker";

// Icons, apple-icon, opengraph-image and twitter-image come from the file
// conventions in this directory (regenerate with tools/brand/export.mjs).
export const metadata: Metadata = {
  metadataBase: new URL(process.env.WEB_URL ?? "http://localhost:3100"),
  title: "Tallyline",
  description,
  openGraph: { title: "Tallyline", description, siteName: "Tallyline", type: "website" },
  twitter: { card: "summary_large_image", title: "Tallyline", description },
  appleWebApp: { capable: true, title: "Tallyline", statusBarStyle: "black-translucent" },
};

// viewport-fit=cover lets the app paint under the phone notch. The theme colour
// tints the browser chrome and the installed app's status bar: a light/dark
// media pair while following the OS, one colour for an explicit choice.
export async function generateViewport(): Promise<Viewport> {
  const appearance = await readAppearanceCookie();
  return {
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover",
    themeColor: themeColorsFor(appearance),
  };
}

// Per-device appearance (Settings > Appearance) lives in a cookie so the first
// paint already has the right theme: no flash, no reload. "system" sets no
// data-theme and lets prefers-color-scheme in silver-lining.css decide.
export default async function RootLayout({ children }: { children: ReactNode }) {
  const appearance = await readAppearanceCookie();
  const umami = getUmamiConfig(process.env);
  const nonce = umami ? (await headers()).get("x-nonce") ?? undefined : undefined;
  const themeProps =
    appearance.theme === "system"
      ? {}
      : appearance.theme === "custom"
        ? (() => {
            const { mode, tokens, materials } = generateCustom(appearance.custom);
            return {
              "data-theme": "custom",
              style: themeToStyle(tokens, mode, materials) as CSSProperties,
            };
          })()
        : { "data-theme": appearance.theme };
  return (
    <html lang="en" {...themeProps}>
      <body className="antialiased">
        <TelemetryProvider />
        {children}
        {umami ? (
          <Script
            src={umami.scriptUrl}
            data-website-id={umami.websiteId}
            data-do-not-track="true"
            strategy="afterInteractive"
            nonce={nonce}
          />
        ) : null}
      </body>
    </html>
  );
}
