// Internal line scanner shared by the plan and roadmap parsers. Not exported
// from index.ts.

export const MAX_LINE = 2_000;
export const MAX_LINES = 100_000;
export const SEPARATOR_CELL = /^:?-{2,}:?$/;

export interface Line {
  text: string;
  n: number;
  fenced: boolean;
}

export function scan(markdown: string): Line[] {
  const out: Line[] = [];
  let fence: string | null = null;
  markdown.split("\n", MAX_LINES).forEach((raw, i) => {
    const text = (raw.endsWith("\r") ? raw.slice(0, -1) : raw).slice(0, MAX_LINE);
    const m = /^\s*(```+|~~~+)/.exec(text);
    if (m) {
      if (fence === null) fence = m[1]![0]!;
      else if (m[1]![0] === fence) fence = null;
      out.push({ text, n: i + 1, fenced: true });
      return;
    }
    out.push({ text, n: i + 1, fenced: fence !== null });
  });
  return out;
}

export function tableCells(line: string): string[] | null {
  const t = line.trim();
  if (!t.startsWith("|")) return null;
  return t
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());
}
