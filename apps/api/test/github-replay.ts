import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// Replays recorded GitHub JSON for the Follow reads. No network: an
// unmatched URL answers 599 so a test that reaches for the wrong endpoint
// fails loudly instead of passing by accident.

export function fixture(name: string): unknown {
  return JSON.parse(readFileSync(fileURLToPath(new URL(`./fixtures/github/${name}.json`, import.meta.url)), "utf8"));
}

export interface ReplayRoute {
  match: RegExp;
  status?: number;
  headers?: Record<string, string>;
  body: unknown;
}

export interface ReplayCall {
  url: string;
  auth: string | undefined;
}

export function replay(routes: ReplayRoute[]) {
  const calls: ReplayCall[] = [];
  const state = { routes };
  const fetch = async (url: string, init?: RequestInit): Promise<Response> => {
    const headers = (init?.headers ?? {}) as Record<string, string>;
    calls.push({ url, auth: headers.authorization });
    const hit = state.routes.find((r) => r.match.test(url));
    if (!hit) return new Response(JSON.stringify({ message: `no recorded response for ${url}` }), { status: 599 });
    return new Response(JSON.stringify(hit.body), {
      status: hit.status ?? 200,
      headers: { "content-type": "application/json", ...hit.headers },
    });
  };
  return {
    fetch,
    calls,
    /** replace the recorded routes mid-test */
    set: (next: ReplayRoute[]) => {
      state.routes = next;
    },
    count: (re: RegExp) => calls.filter((c) => re.test(c.url)).length,
  };
}
