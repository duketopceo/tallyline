// CSS design rules for `pnpm lint:design` (Design v1, U15). Pure: source in, violations out.
//   css/banned-font        Inter or Roboto in a font declaration
//   css/motion-budget      durations off 120/150/180 ms, stock easings, other curves
//   css/outline-removed    outline: none/0 with no replacement in the same rule
//   css/overlay-shadow     box-shadow outside an overlay selector or an overlay token
//   css/gradient-glass     gradients and backdrop-filter
import { readFileSync } from "node:fs";
import postcss, { type AtRule, type Container, type Declaration, type Document, type Root, type Rule } from "postcss";

export type CssRuleId = "css/banned-font" | "css/motion-budget" | "css/outline-removed" | "css/overlay-shadow" | "css/gradient-glass";

export interface CssViolation {
  rule: CssRuleId;
  line: number;
  message: string;
}

const MOTION = (JSON.parse(readFileSync(new URL("../tokens.json", import.meta.url), "utf8")) as { motion: { duration: Record<string, string>; easing: string } }).motion;
const OK_MS = new Set(Object.values(MOTION.duration).map((d) => Number.parseFloat(d)));
const OVERLAY_SELECTOR = /dialog|popover|menu|tooltip|overlay|toast|modal|listbox|palette/i;
const OVERLAY_SHADOW = /^var\(--(?:shadow-(?:overlay|tooltip)|sl-shadow-(?:overlay|tooltip))\)$/;
const STOCK_EASING = /(?<![\w-])(?:ease|ease-in|ease-out|ease-in-out|linear)(?![\w-])/;
const CURVE = /cubic-bezier\(([^)]*)\)/g;
const TOKEN_CURVE = MOTION.easing.replace(/\s+/g, "");

function durationsOf(value: string): number[] {
  const out: number[] = [];
  for (const m of value.matchAll(/(?<![\w.-])(\d*\.?\d+)(ms|s)(?![\w-])/g)) {
    out.push(m[2] === "s" ? Number(m[1]) * 1000 : Number(m[1]));
  }
  return out;
}

function inReducedMotion(decl: Declaration): boolean {
  for (let p: Container | Document | undefined = decl.parent; p; p = p.parent) {
    if (p.type === "atrule" && (p as AtRule).name === "media" && /prefers-reduced-motion:\s*reduce/.test((p as AtRule).params)) return true;
  }
  return false;
}

function ruleSelector(decl: Declaration): string {
  return decl.parent?.type === "rule" ? (decl.parent as Rule).selector : "";
}

function hasReplacementDecl(decl: Declaration, props: RegExp): boolean {
  let found = false;
  decl.parent?.walkDecls((d) => {
    if (!found && d !== decl && props.test(d.prop) && !/^(?:none|0|initial)$/.test(d.value.trim())) found = true;
  });
  return found;
}

/** Takes source text, or a root the caller already parsed. */
export function cssViolations(source: string | Root, file = "input.css"): CssViolation[] {
  const out: CssViolation[] = [];
  const root = typeof source === "string" ? postcss.parse(source, { from: file }) : source;
  root.walkDecls((decl) => {
    const line = decl.source?.start?.line ?? 0;
    const value = decl.value.replace(/url\([^)]*\)/g, "").trim();
    const prop = decl.prop.toLowerCase();
    const add = (rule: CssRuleId, message: string) => out.push({ rule, line, message: `${message} (${decl.prop}: ${decl.value})` });

    if ((prop === "font-family" || prop === "font") && /(?<![\w-])["']?(?:Inter|Roboto)["']?(?![\w-])/i.test(value)) {
      add("css/banned-font", "Inter and Roboto are banned: use the font tokens");
    }

    if (!inReducedMotion(decl)) {
      if (/^(?:transition|animation)(?:-duration)?$/.test(prop)) {
        for (const ms of durationsOf(value)) {
          if (ms !== 0 && !OK_MS.has(ms)) add("css/motion-budget", `${ms} ms is off the 120/150/180 ms budget: use var(--duration-*)`);
        }
      }
      if (/^(?:transition|animation)(?:-timing-function)?$/.test(prop)) {
        const bare = value.replace(CURVE, "");
        if (STOCK_EASING.test(bare)) add("css/motion-budget", "stock easing: use var(--ease-standard)");
        for (const m of value.matchAll(CURVE)) {
          if (`cubic-bezier(${m[1]!.replace(/\s+/g, "")})` !== TOKEN_CURVE) add("css/motion-budget", "curve is not cubic-bezier(0.2, 0, 0, 1)");
        }
      }
    }

    if (prop === "outline" || prop === "outline-style" || prop === "outline-width") {
      const none = /^(?:none|0|0px)$/.test(value) || (prop === "outline" && /^(?:none|0)\b/.test(value));
      const replaced = hasReplacementDecl(decl, /^(?:box-shadow|border(?:-color)?)$/) || /:not\(:focus-visible\)/.test(ruleSelector(decl));
      if (none && !replaced) add("css/outline-removed", "outline removed with no replacement: keep the focus ring");
    }

    if (prop === "box-shadow") {
      const isFocusRing = value.split(",").every((part) => /^(?:inset )?0 0 0 \d+px var\(--[\w-]+\)$/.test(part.trim())) && /:focus/.test(ruleSelector(decl));
      const ok = value === "none" || OVERLAY_SHADOW.test(value) || OVERLAY_SELECTOR.test(ruleSelector(decl)) || isFocusRing;
      if (!ok) add("css/overlay-shadow", "shadow outside an overlay: use a hairline");
    }

    if (/(?:linear|radial|conic)-gradient\(/.test(value) && /^(?:background|background-image|border-image)/.test(prop)) {
      add("css/gradient-glass", "gradient: surfaces are flat tokens");
    }
    if (prop === "backdrop-filter" || prop === "-webkit-backdrop-filter") {
      if (value !== "none") add("css/gradient-glass", "backdrop-filter: no glass in content");
    }
  });
  return out;
}
