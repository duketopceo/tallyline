import { describe, expect, it } from "vitest";
import robots from "./robots";
import sitemap from "./sitemap";
import { GET as getLlmsTxt } from "./llms.txt/route";

describe("SEO and answer-engine routes", () => {
  it("robots allows Googlebot, PerplexityBot, and other crawlers on public pages only", () => {
    const out = robots();
    const rules = Array.isArray(out.rules) ? out.rules : [out.rules];
    const agents = rules.map((r) => r.userAgent);
    expect(agents).toContain("*");
    expect(agents).toContain("PerplexityBot");
    expect(agents).toContain("OAI-SearchBot");
    expect(agents).toContain("Googlebot");
    for (const r of rules) {
      expect(r.allow).toContain("/llms.txt");
      expect(r.disallow).toContain("/workspaces");
      expect(r.disallow).toContain("/api/");
    }
    expect(out.sitemap).toMatch(/\/sitemap\.xml$/);
  });

  it("sitemap includes home, llms.txt, and legal/status routes", () => {
    const urls = sitemap().map((e) => e.url);
    expect(urls.some((u) => u.endsWith("/"))).toBe(true);
    expect(urls.some((u) => u.endsWith("/llms.txt"))).toBe(true);
    expect(urls.some((u) => u.endsWith("/security"))).toBe(true);
  });

  it("llms.txt returns factual plain text matching the landing page", async () => {
    const res = getLlmsTxt();
    expect(res.headers.get("content-type")).toBe("text/plain; charset=utf-8");
    const body = await res.text();
    expect(body).toContain("# Tallyline");
    expect(body).toContain("AGPL-3.0");
    expect(body).toContain("npx @duketopceo/tallyline-cli setup");
    expect(body).not.toMatch(/\bAI\b/);
  });
});
