import type { MetadataRoute } from "next";

const SITE_URL = process.env.WEB_URL ?? "https://tallyline.app";
const ALLOW_PUBLIC = ["/", "/llms.txt", "/privacy", "/terms", "/security", "/status"];
const DISALLOW_PRIVATE = [
  "/api/",
  "/settings",
  "/issues",
  "/projects",
  "/my-issues",
  "/triage",
  "/review",
  "/board",
  "/overview",
  "/workspaces",
  "/notifications",
  "/cycle",
  "/roadmap",
  "/insights",
  "/activity",
  "/support",
  "/welcome",
];

// Explicit allowlist for major search engines and answer engines (Perplexity,
// OpenAI search, Claude, Applebot). Every authenticated workspace route stays blocked.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: ALLOW_PUBLIC, disallow: DISALLOW_PRIVATE },
      { userAgent: "Googlebot", allow: ALLOW_PUBLIC, disallow: DISALLOW_PRIVATE },
      { userAgent: "PerplexityBot", allow: ALLOW_PUBLIC, disallow: DISALLOW_PRIVATE },
      { userAgent: "OAI-SearchBot", allow: ALLOW_PUBLIC, disallow: DISALLOW_PRIVATE },
      { userAgent: "ClaudeBot", allow: ALLOW_PUBLIC, disallow: DISALLOW_PRIVATE },
      { userAgent: "GPTBot", allow: ALLOW_PUBLIC, disallow: DISALLOW_PRIVATE },
      { userAgent: "Applebot", allow: ALLOW_PUBLIC, disallow: DISALLOW_PRIVATE },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
