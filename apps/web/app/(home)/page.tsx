import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { SESSION_COOKIE } from "@/lib/api";
import { FAQ, META, REPO } from "@/components/landing/copy";
import { LandingPage } from "@/components/landing/landing";

const SITE_URL = process.env.WEB_URL ?? "https://tallyline.app";

// Server-rendered so search engines and answer engines (Perplexity, OAI-SearchBot)
// get the full copy, FAQ, and structured JSON-LD without running JavaScript.
export const metadata: Metadata = {
  title: { absolute: META.title },
  description: META.description,
  alternates: { canonical: "/" },
  keywords: [
    "self-hosted issue tracker",
    "open source Linear alternative",
    "agent-native issue tracker",
    "MCP issue tracker",
    "GitHub roadmap sync",
    "AGPL-3.0 issue tracker",
    "Tallyline",
  ],
  openGraph: {
    title: META.title,
    description: META.description,
    url: SITE_URL,
    siteName: "Tallyline",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: META.title,
    description: META.description,
  },
};

function buildJsonLd() {
  return [
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: "Tallyline",
      applicationCategory: "DeveloperApplication",
      operatingSystem: "Linux, macOS, Windows (WSL), iOS",
      url: SITE_URL,
      codeRepository: REPO,
      license: "https://www.gnu.org/licenses/agpl-3.0.html",
      description: META.description,
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "USD",
        description: "Self-host free forever under AGPL-3.0",
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: FAQ.map((item) => ({
        "@type": "Question",
        name: item.q,
        acceptedAnswer: {
          "@type": "Answer",
          text: item.a,
        },
      })),
    },
  ];
}

export default async function Home() {
  const jar = await cookies();
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const jsonLd = JSON.stringify(buildJsonLd());
  return (
    <>
      <script
        type="application/ld+json"
        nonce={nonce}
        // Safe: built exclusively from static server-side copy constants.
        dangerouslySetInnerHTML={{ __html: jsonLd }}
      />
      <LandingPage signedIn={Boolean(jar.get(SESSION_COOKIE))} />
    </>
  );
}
