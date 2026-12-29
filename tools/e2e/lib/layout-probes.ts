import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";

// Layout probes for the design gate (KTD9: assert layout facts, not pixels). Each probe runs
// in the page and returns a list of human-readable violations; an empty list passes.
//
// Violations are de-duplicated by element signature (tag, type and class list), never counted
// per node. A list of 300 identical rows is one violation, so baselines do not move with the
// amount of data in the database.

import { PROBE_NAMES, type ProbeName, type ProbeResult } from "./describe-failures";

export const PROBES = PROBE_NAMES;
export type { ProbeName, ProbeResult };

export const FONT_FAMILIES = {
  display: "Syne Variable",
  sans: "Plus Jakarta Sans Variable",
  mono: "JetBrains Mono Variable",
} as const;
export const MAX_ROW_PX = 40;
const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

/** Page overflow: a horizontal document scroll, or visible content past the viewport edge. */
export async function probeOverflow(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out = new Map<string, string>();
    const sig = (el: Element) => `${el.tagName.toLowerCase()}.${String(el.className)}`;
    const doc = document.documentElement;
    if (doc.scrollWidth > doc.clientWidth) out.set("document", `document scrolls horizontally (${doc.scrollWidth} > ${doc.clientWidth})`);
    const vw = window.innerWidth;
    for (const el of document.querySelectorAll<HTMLElement>("body *")) {
      if (el.closest("[data-scroll-x], nextjs-portal, svg, [aria-hidden='true']")) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (!(r.right > vw + 1 || r.left < -1)) continue;
      const style = getComputedStyle(el);
      if (style.visibility === "hidden" || style.display === "none" || style.position === "fixed") continue;
      // an ancestor that scrolls or clips owns this overflow on purpose
      let owned = false;
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const ox = getComputedStyle(p).overflowX;
        if (ox !== "visible") {
          owned = true;
          break;
        }
      }
      if (owned) continue;
      out.set(sig(el), `${sig(el).slice(0, 60)} spans ${Math.round(r.left)}..${Math.round(r.right)} of ${vw}`);
    }
    return [...out.values()];
  });
}

/** Clipped text: truncated or line-clamped text that carries no title for the full value. */
export async function probeClipping(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out = new Map<string, string>();
    const hasOwnText = (el: Element) => Array.from(el.childNodes).some((n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? "").trim().length > 0);
    for (const el of document.querySelectorAll<HTMLElement>("body *")) {
      if (el.closest("nextjs-portal, svg, [data-scroll-x]") || !hasOwnText(el)) continue;
      const s = getComputedStyle(el);
      if (s.display === "none" || s.visibility === "hidden") continue;
      // visually hidden text (sr-only: absolutely positioned, 1px box) is clipped on purpose;
      // collapsed text that is still in the flow is not exempt
      if (s.position === "absolute" && el.clientWidth <= 1 && el.clientHeight <= 1) continue;
      const clippedX = el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0 && (s.overflowX === "hidden" || s.overflowX === "clip" || s.textOverflow === "ellipsis");
      const clamp = s.getPropertyValue("-webkit-line-clamp");
      const clippedY = clamp && clamp !== "none" && el.scrollHeight > el.clientHeight + 1;
      if (!clippedX && !clippedY) continue;
      let titled = false;
      for (let p: HTMLElement | null = el; p && p !== document.body && !titled; p = p.parentElement) {
        titled = (p.getAttribute("title") ?? "").trim() !== "" || p.hasAttribute("data-full-text");
        if (p !== el && p.getAttribute("data-sl-control") === "row") break;
      }
      const key = `${el.tagName.toLowerCase()}.${String(el.className)}`;
      if (!titled) out.set(key, `<${el.tagName.toLowerCase()}> "${(el.textContent ?? "").trim().slice(0, 40)}" is clipped with no title`);
    }
    return [...out.values()];
  });
}

/**
 * Token fonts loaded: after document.fonts.ready, the UI face must be loaded, and so must the
 * mono face on any screen that renders it. A face that errored (blocked, 404) or never loaded
 * fails, even though the page would fall back to a system font and look almost right.
 */
export async function probeFonts(page: Page): Promise<string[]> {
  return page.evaluate(
    async ({ display, sans, mono }) => {
      await document.fonts.ready;
      const faces = Array.from(document.fonts);
      const statusOf = (family: string) => {
        const mine = faces.filter((f) => f.family.replace(/["']/g, "") === family);
        if (mine.length === 0) return "no @font-face declared";
        if (mine.some((f) => f.status === "loaded")) return null;
        return `status ${Array.from(new Set(mine.map((f) => f.status))).join("/")}`;
      };
      const used = (family: string) => {
        for (const el of [document.body, ...Array.from(document.querySelectorAll<HTMLElement>("body *")).slice(0, 4000)]) {
          if (el.closest("nextjs-portal")) continue;
          const first = getComputedStyle(el).fontFamily.split(",")[0]!.replace(/["'\s]/g, "").toLowerCase();
          if (first === family.replace(/\s/g, "").toLowerCase() && (el === document.body || el.getClientRects().length > 0)) return true;
        }
        return false;
      };
      const out: string[] = [];
      const sansBad = statusOf(sans);
      if (sansBad) out.push(`${sans} not loaded: ${sansBad}`);
      if (used(display)) {
        const displayBad = statusOf(display);
        if (displayBad) out.push(`${display} not loaded: ${displayBad}`);
      }
      if (used(mono)) {
        const monoBad = statusOf(mono);
        if (monoBad) out.push(`${mono} not loaded: ${monoBad}`);
      }
      return out;
    },
    { display: FONT_FAMILIES.display, sans: FONT_FAMILIES.sans, mono: FONT_FAMILIES.mono },
  );
}

/** Visible controls outside the kit: no data-sl-control on the control or any ancestor. */
export async function probeKitControls(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out = new Map<string, string>();
    const sel = "button, input:not([type=hidden]), select, textarea";
    for (const el of document.querySelectorAll<HTMLElement>(sel)) {
      if (el.closest("nextjs-portal, [data-sl-control]")) continue;
      if (el.getClientRects().length === 0) continue;
      const label = el.getAttribute("aria-label") ?? (el.textContent ?? "").trim().slice(0, 30);
      const tag = `${el.tagName.toLowerCase()}${el.getAttribute("type") ? ` type=${el.getAttribute("type")}` : ""}`;
      out.set(`${tag}.${String(el.className)}`, `<${tag}> "${label}" has no data-sl-control`);
    }
    return [...out.values()];
  });
}

/** Pointer layouts only: rows taller than 40 px. Touch layouts keep their 44 pt hit region. */
export async function probeRowHeight(page: Page, max = MAX_ROW_PX): Promise<string[]> {
  return page.evaluate((limit) => {
    const touch = window.innerWidth <= 480 || matchMedia("(pointer: coarse)").matches;
    if (touch) return [];
    const out = new Map<string, string>();
    for (const el of document.querySelectorAll<HTMLElement>("[data-sl-control='row'], [data-issue-row], [data-row]")) {
      if (el.closest("nextjs-portal") || el.getClientRects().length === 0) continue;
      const h = el.getBoundingClientRect().height;
      if (h > limit + 0.5) out.set(`${el.tagName}.${String(el.className)}.${Math.round(h)}`, `row ${Math.round(h)} px tall (max ${limit}): "${(el.textContent ?? "").trim().slice(0, 30)}"`);
    }
    return [...out.values()];
  }, max);
}

export async function probeAxe(page: Page): Promise<string[]> {
  const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).exclude("nextjs-portal").analyze();
  // one entry per violating element, so a second bad element on a baselined screen is a new violation
  return results.violations.flatMap((v) => v.nodes.map((n) => `${v.id} (${v.impact}): ${n.target.join(" ")}`));
}

export async function runProbes(page: Page): Promise<ProbeResult> {
  return {
    overflow: await probeOverflow(page),
    clipping: await probeClipping(page),
    fonts: await probeFonts(page),
    "kit-controls": await probeKitControls(page),
    "row-height": await probeRowHeight(page),
    axe: await probeAxe(page),
  };
}
