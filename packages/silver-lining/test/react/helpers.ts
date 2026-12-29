// Shared assertions: kit class lists use tokens and theme names only (R9, DESIGN.md).
import { expect } from "vitest";

const RAW_COLOUR = [
  /#[0-9a-fA-F]{3,8}\b/,
  /\b(?:rgba?|hsla?|oklch|oklab)\(/,
  /(?:^|[\s:])(?:bg|text|border|ring|outline|fill|stroke|divide|from|to|via)-(?:white|black|(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3})\b/,
  /-\[(?:#|rgb|hsl|oklch|color-mix)/,
];
const RAW_MOTION = [
  /\bduration-\d+\b/,
  /\bduration-\[/,
  /\bdelay-/,
  /\bease-(?:in|out|in-out|linear|\[)/,
  /\btransition-(?:all|transform)\b/,
  /\b(?:scale|rotate)-/,
  /\banimate-(?:spin|ping|bounce)\b/,
];

export function classTokens(root: ParentNode): string[] {
  return [...root.querySelectorAll("[class]")].flatMap((el) => el.getAttribute("class")?.split(/\s+/) ?? []).filter(Boolean);
}

// The only scale feedback allowed by the kit: Button and IconButton press.
// Exact tokens are scrubbed before the general guard so any other scale fails.
const PRESS_TOKENS = ["active:scale-[0.98]", "motion-reduce:active:scale-100"];

export function expectTokensOnly(classes: string): void {
  for (const re of RAW_COLOUR) expect(classes, `raw colour ${re}`).not.toMatch(re);
  let checked = classes;
  for (const token of PRESS_TOKENS) checked = checked.split(token).join("");
  for (const re of RAW_MOTION) expect(checked, `raw motion ${re}`).not.toMatch(re);
}
