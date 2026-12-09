// Internal line scanner shared by the plan and roadmap parsers. Not exported
// from index.ts.

export const MAX_LINE = 2_000;
export const MAX_LINES = 100_000;
export const SEPARATOR_CELL = /^:?-{2,}:?$/;

export interface Line {
  text: string;
  n: number;
  fenced: boolean;
  /** table cells when the line is an unfenced `|` row, otherwise null */
  cells: string[] | null;
}

export interface ScanResult {
  lines: Line[];
  /** true when input past MAX_LINES was dropped, so the result is partial */
  truncated: boolean;
}

const FENCE = /^\s*(```+|~~~+)/;

export function scanDocument(markdown: string): ScanResult {
  const lines: Line[] = [];
  let fenceChar: string | null = null;
  let fenceLen = 0;
  let pos = 0;
  let truncated = false;
  while (pos <= markdown.length) {
    if (lines.length >= MAX_LINES) {
      truncated = pos < markdown.length;
      break;
    }
    let end = markdown.indexOf("\n", pos);
    if (end === -1) end = markdown.length;
    let raw = markdown.slice(pos, end);
    pos = end + 1;
    if (raw.endsWith("\r")) raw = raw.slice(0, -1);
    const text = raw.length > MAX_LINE ? raw.slice(0, MAX_LINE) : raw;
    const n = lines.length + 1;
    const m = FENCE.exec(text);
    if (m) {
      const marker = m[1]!;
      if (fenceChar === null) {
        fenceChar = marker[0]!;
        fenceLen = marker.length;
      } else if (marker[0] === fenceChar && marker.length >= fenceLen && text.slice(m[0].length).trim() === "") {
        fenceChar = null;
        fenceLen = 0;
      }
      lines.push({ text, n, fenced: true, cells: null });
      continue;
    }
    const fenced = fenceChar !== null;
    lines.push({ text, n, fenced, cells: fenced ? null : tableCells(text) });
  }
  return { lines, truncated };
}

export function scan(markdown: string): Line[] {
  return scanDocument(markdown).lines;
}

// Splits on unescaped `|` only; `\|` inside a cell decodes to a literal pipe.
export function tableCells(line: string): string[] | null {
  const t = line.trim();
  if (t.charCodeAt(0) !== 124) return null;
  const cells: string[] = [];
  let cur = "";
  let from = 1;
  for (let i = 1; i < t.length; i++) {
    const c = t.charCodeAt(i);
    if (c === 92 && t.charCodeAt(i + 1) === 124) {
      cur += t.slice(from, i) + "|";
      i++;
      from = i + 1;
    } else if (c === 124) {
      cells.push((cur + t.slice(from, i)).trim());
      cur = "";
      from = i + 1;
    }
  }
  const last = cur + t.slice(from);
  if (last !== "" || cells.length === 0 || t.charCodeAt(t.length - 1) !== 124) cells.push(last.trim());
  return cells;
}
