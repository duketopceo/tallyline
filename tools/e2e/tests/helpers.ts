import { expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

const API = `http://localhost:${process.env.E2E_API_PORT ?? "4100"}`;

export interface AgentFixture {
  ws: string;
  agent: { id: string; name: string };
  key: string;
  issueKey: string;
  dispatchId: string;
}

// An agent identity, an issue it filed, a dispatch on it with a session log,
// and a failed report: everything the provenance UI renders.
export async function agentIssue(page: Page, tag: string): Promise<AgentFixture> {
  const me = (await (await page.request.get(`${API}/v1/auth/me`)).json()) as { workspaceSlug: string };
  const ws = `${API}/v1/workspaces/${me.workspaceSlug}`;
  const name = `e2e-${tag}-${Date.now()}`;
  const agent = (await (await page.request.post(`${ws}/agents`, { data: { name, harness: "claude-code" } })).json()) as { id: string };
  const k = (await (await page.request.post(`${ws}/agents/${agent.id}/keys`, { data: { name: "e2e", scopes: ["read", "write"] } })).json()) as { key: string };
  const bearer = { "content-type": "application/json", authorization: `Bearer ${k.key}` };
  const created = await fetch(`${ws}/issues`, { method: "POST", headers: bearer, body: JSON.stringify({ title: `agent filed ${tag} ${Date.now()}`, state: "backlog" }) });
  expect(created.ok).toBeTruthy();
  const issue = (await created.json()) as { key: string };
  // assigning to the agent opens a dispatch
  const assign = await page.request.patch(`${ws}/issues/${issue.key}`, { data: { assigneeType: "agent", assigneeId: agent.id } });
  expect(assign.ok()).toBeTruthy();
  const list = (await (await page.request.get(`${ws}/dispatches?agentId=${agent.id}`)).json()) as { dispatches: { id: string; issueKey: string }[] };
  const dispatchId = list.dispatches.find((d) => d.issueKey === issue.key)!.id;
  const evRes = await fetch(`${ws}/dispatches/${dispatchId}/events`, { method: "POST", headers: bearer, body: JSON.stringify({ events: [{ kind: "reading", message: "Read the issue" }, { kind: "implementing", message: "Patched the retry path" }] }) });
  expect(evRes.ok).toBeTruthy();
  // the web app caches workspace reference data (agent names) for 3s per session
  await new Promise((r) => setTimeout(r, 3_200));
  return { ws, agent: { id: agent.id, name }, key: k.key, issueKey: issue.key, dispatchId };
}

export async function failSession(f: AgentFixture) {
  const r = await fetch(`${f.ws}/dispatches/${f.dispatchId}/report`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${f.key}` },
    body: JSON.stringify({ outcome: "failed", reason: "tests failing" }),
  });
  expect(r.ok).toBeTruthy();
}

// Playwright's APIRequestContext is not a browser: it sends no Origin or
// Sec-Fetch-Site, which the web app's CSRF gate (apps/web/middleware.ts)
// refuses on every /api write. Fixture writes through the web bridge declare
// themselves same-origin, as a page's own fetch would.
export const SAME_ORIGIN = { "sec-fetch-site": "same-origin" } as const;

export type ForcedTheme = "dark" | "light" | "hc-dark";

// generated canvas per theme (packages/silver-lining/tokens.json)
const tokensJson = JSON.parse(
  readFileSync(new URL("../../../packages/silver-lining/tokens.json", import.meta.url), "utf8"),
) as { themes: Record<string, { tokens: Record<string, string> }> };
const CANVAS_BY_THEME: Record<ForcedTheme, string> = {
  dark: tokensJson.themes.dark!.tokens.canvas!,
  light: tokensJson.themes.light!.tokens.canvas!,
  "hc-dark": tokensJson.themes["hc-dark"]!.tokens.canvas!,
};

/**
 * Force a theme for a scan and prove it took effect. With the default now
 * "system" (no `data-theme`), a bare `html.dark` class loses to the
 * prefers-color-scheme media query under Playwright's light OS scheme, so
 * every "dark" scan would silently run light. Setting `data-theme` is what the
 * cookie-driven layout does, and the computed `color-scheme` assertion fails
 * loudly if the theme did not apply.
 */
export async function forceTheme(page: Page, theme: ForcedTheme) {
  await page.evaluate((t) => {
    const root = document.documentElement;
    root.classList.remove("light", "dark");
    // hc-dark must not carry a class: html.dark[data-theme] outranks
    // :root[data-theme="hc-dark"] and would silently scan plain dark
    if (t !== "hc-dark") root.classList.add(t);
    root.setAttribute("data-theme", t);
  }, theme);
  const expected = theme === "light" ? "light" : "dark";
  await expect
    .poll(() => page.evaluate(() => getComputedStyle(document.documentElement).colorScheme))
    .toBe(expected);
  // prove the intended token set applied, not just the scheme
  const canvas = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue("--sl-canvas").trim(),
  );
  expect(canvas, `--sl-canvas for ${theme}`).toBe(CANVAS_BY_THEME[theme]);
  // colour transitions (<=150ms) must finish before axe samples contrast
  await page.waitForTimeout(400);
}

/** Waits until the client has hydrated: the shell's ready marker is set and React has
 * dropped the streamed, not yet hydrated copy of the page. Server-rendered markup is
 * visible before that, but key handlers registered in effects are not attached yet. */
export async function hydrated(page: Page): Promise<void> {
  await page.waitForSelector("[data-qc-ready]", { timeout: 20_000 });
  await page.waitForFunction(() => !document.querySelector("body > div[hidden][id^='S:']"));
}
