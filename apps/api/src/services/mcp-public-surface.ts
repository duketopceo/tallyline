import type { Context } from "hono";
import { config_ } from "../env.js";

/** OAuth issuer + MCP resource URL advertised to a client for one public hostname. */
export interface McpSurface {
  issuer: string;
  resource: string;
  prmPath: string;
  prmUrl: string;
}

function surfaceFromIssuerResource(issuer: string, resource: string): McpSurface {
  const base = issuer.replace(/\/+$/, "");
  const res = resource.replace(/\/+$/, "");
  const pathname = new URL(res).pathname.replace(/\/+$/, "") || "";
  const prmPath = `/.well-known/oauth-protected-resource${pathname}`;
  return { issuer: base, resource: res, prmPath, prmUrl: `${base}${prmPath}` };
}

/** Canonical issuer/resource from env (apiBaseUrl / mcpResourceUrl). */
export function defaultMcpSurface(): McpSurface {
  return surfaceFromIssuerResource(config_.apiBaseUrl, config_.mcpResourceUrl);
}

/** Host the client used to reach this request (Host header, else Request URL). */
export function requestHost(c: Context): string {
  const host = c.req.header("host");
  if (host) return host.trim().toLowerCase();
  try {
    return new URL(c.req.url).host.toLowerCase();
  } catch {
    return "";
  }
}

/**
 * Pick OAuth/MCP metadata for this request. Only hosts on MCP_PUBLIC_ORIGINS
 * get an alternate surface; anything else keeps the apiBaseUrl default.
 */
export function resolveMcpSurface(c: Context): McpSurface {
  const host = requestHost(c);
  for (const origin of config_.mcpPublicOrigins) {
    const o = new URL(origin);
    if (o.host.toLowerCase() === host) {
      const issuer = origin.replace(/\/+$/, "");
      return surfaceFromIssuerResource(issuer, `${issuer}/mcp`);
    }
  }
  return defaultMcpSurface();
}

/** Authorization-server `iss` for a token or auth request's resource URL. */
export function issuerForResource(resource: string): string {
  const norm = resource.replace(/\/+$/, "");
  for (const origin of config_.mcpPublicOrigins) {
    const issuer = origin.replace(/\/+$/, "");
    if (`${issuer}/mcp` === norm) return issuer;
  }
  const defaultRes = config_.mcpResourceUrl.replace(/\/+$/, "");
  if (norm === defaultRes) return config_.apiBaseUrl.replace(/\/+$/, "");
  return config_.apiBaseUrl.replace(/\/+$/, "");
}

/** Every MCP resource URL access tokens may be issued for (strict audience check). */
export function allMcpResources(): string[] {
  const out = new Set<string>();
  out.add(config_.mcpResourceUrl.replace(/\/+$/, ""));
  for (const origin of config_.mcpPublicOrigins) {
    out.add(`${origin.replace(/\/+$/, "")}/mcp`);
  }
  return [...out];
}