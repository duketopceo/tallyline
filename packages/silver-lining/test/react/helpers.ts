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

export function expectTokensOnly(classes: string): void {
  for (const re of RAW_COLOUR) expect(classes, `raw colour ${re}`).not.toMatch(re);
  for (const re of RAW_MOTION) expect(classes, `raw motion ${re}`).not.toMatch(re);
}
