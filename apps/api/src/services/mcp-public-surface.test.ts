import { Hono } from "hono";
import { describe, expect, it, vi } from "vitest";

vi.mock("../env.js", () => ({
  config_: {
    apiBaseUrl: "https://api.tallyline.app",
    mcpResourceUrl: "https://api.tallyline.app/mcp",
    mcpPublicOrigins: ["https://tallyline-mcp.pacehq-apps.com"],
    webUrl: "https://tallyline.app",
    rateLimitPerMin: 600,
    rateLimitAuthPerMin: 30,
  },
}));

import { buildMcpOAuthRoutes } from "../routes/mcp-oauth.js";
import { allMcpResources, resolveMcpSurface } from "./mcp-public-surface.js";
import { resourceMatches } from "./mcp-oauth.js";

const ALT = "https://tallyline-mcp.pacehq-apps.com";
const DEFAULT_ISSUER = "https://api.tallyline.app";
const DEFAULT_RESOURCE = "https://api.tallyline.app/mcp";
const ALT_RESOURCE = `${ALT}/mcp`;

async function surfaceFor(requestUrl: string, host?: string) {
  const init: RequestInit = host ? { headers: { host } } : {};
  const app = new Hono();
  let captured!: ReturnType<typeof resolveMcpSurface>;
  app.all("*", (c) => {
    captured = resolveMcpSurface(c);
    return c.text("ok");
  });
  await app.fetch(new Request(requestUrl, init));
  return captured;
}

describe("resolveMcpSurface", () => {
  it("uses the default issuer on the canonical API host", async () => {
    const s = await surfaceFor("https://api.tallyline.app/.well-known/oauth-authorization-server");
    expect(s.issuer).toBe(DEFAULT_ISSUER);
    expect(s.resource).toBe(DEFAULT_RESOURCE);
    expect(s.prmUrl).toBe(`${DEFAULT_ISSUER}/.well-known/oauth-protected-resource/mcp`);
  });

  it("advertises the alternate surface when Host matches MCP_PUBLIC_ORIGINS", async () => {
    const s = await surfaceFor("http://127.0.0.1/mcp", "tallyline-mcp.pacehq-apps.com");
    expect(s.issuer).toBe(ALT);
    expect(s.resource).toBe(ALT_RESOURCE);
    expect(s.prmUrl).toBe(`${ALT}/.well-known/oauth-protected-resource/mcp`);
  });

  it("falls back to the default for a non-allowlisted host", async () => {
    const s = await surfaceFor("http://127.0.0.1/mcp", "evil.example.com");
    expect(s.issuer).toBe(DEFAULT_ISSUER);
    expect(s.resource).toBe(DEFAULT_RESOURCE);
  });
});

describe("resourceMatches", () => {
  it("accepts only configured MCP resource URLs", () => {
    expect(allMcpResources().sort()).toEqual([ALT_RESOURCE, DEFAULT_RESOURCE].sort());
    expect(resourceMatches(DEFAULT_RESOURCE)).toBe(true);
    expect(resourceMatches(ALT_RESOURCE)).toBe(true);
    expect(resourceMatches("https://evil.example.com/mcp")).toBe(false);
  });
});

describe("oauth discovery on alternate host", () => {
  const oauth = new Hono().route("/", buildMcpOAuthRoutes());

  it("serves authorization-server metadata with alternate issuer and endpoints", async () => {
    const res = await oauth.fetch(
      new Request("https://tallyline-mcp.pacehq-apps.com/.well-known/oauth-authorization-server"),
    );
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, string>;
    expect(body.issuer).toBe(ALT);
    expect(body.authorization_endpoint).toBe(`${ALT}/oauth/authorize`);
    expect(body.token_endpoint).toBe(`${ALT}/oauth/token`);
  });

  it("serves protected-resource metadata for the alternate resource", async () => {
    const res = await oauth.fetch(
      new Request("https://tallyline-mcp.pacehq-apps.com/.well-known/oauth-protected-resource/mcp"),
    );
    const body = (await res.json()) as { resource: string; authorization_servers: string[] };
    expect(body.resource).toBe(ALT_RESOURCE);
    expect(body.authorization_servers).toEqual([ALT]);
  });
});