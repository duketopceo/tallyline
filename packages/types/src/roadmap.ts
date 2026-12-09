// Pure parser for a repo's ROADMAP.md. Reads checkbox lists and tables with a
// status column; anything else is reported as a problem, never thrown. No I/O,
// so the API sync and the MIT CLI share it.

export interface RoadmapItem {
  title: string;
  /** text of the nearest heading above the item, "" before the first heading */
  section: string;
  done: boolean;
  /** raw status cell for table items; undefined for checkbox items */
  status?: string | undefined;
  /** 1-based line */
  line: number;
  /** position among all items in the file, in document order */
  ordinal: number;
}

export type RoadmapProblemCode = "EMPTY" | "BINARY" | "TABLE_NO_STATUS" | "NO_ITEMS";

export interface RoadmapProblem {
  code: RoadmapProblemCode;
  message: string;
  /** 1-based line, 1 for whole-file problems */
  line: number;
}

export interface ParsedRoadmap {
  items: RoadmapItem[];
  problems: RoadmapProblem[];
}

const MAX_LINE = 2_000;
const MAX_LINES = 100_000;
const CHECKBOX = /^\s*[-*+]\s+\[([ xX])\]\s+(.*)$/;
const HEADING = /^#{1,6}\s+(.*)$/;
const FENCE = /^\s*(```+|~~~+)/;
const SEPARATOR_CELL = /^:?-{2,}:?$/;
const STATUS_HEADERS = ["status", "state", "done"];
const ITEM_HEADERS = ["item", "title", "name", "feature", "slice", "work", "task"];
const DONE_STATUS = /^(?:done|shipped|complete|completed|landed|merged|released|yes|x|✅|✔)\b/i;

function looksBinary(text: string): boolean {
  const head = text.slice(0, 4096);
  if (head.includes("\u0000")) return true;
  let control = 0;
  for (let i = 0; i < head.length; i++) {
    const c = head.charCodeAt(i);
    if (c < 32 && c !== 9 && c !== 10 && c !== 13) control++;
  }
  return head.length > 0 && control / head.length > 0.1;
}

function tableCells(line: string): string[] | null {
  const t = line.trim();
  if (!t.startsWith("|")) return null;
  return t
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());
}

function cleanText(t: string): string {
  return t
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[*`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseRoadmap(markdown: string): ParsedRoadmap {
  const items: RoadmapItem[] = [];
  const problems: RoadmapProblem[] = [];

  if (markdown.trim() === "") {
    return { items, problems: [{ code: "EMPTY", message: "roadmap file is empty", line: 1 }] };
  }
  if (looksBinary(markdown)) {
    return {
      items,
      problems: [{ code: "BINARY", message: "roadmap file does not look like text", line: 1 }],
    };
  }

  const raw = markdown.split("\n", MAX_LINES);
  let fence: string | null = null;
  let section = "";
  let hasHeader = false;
  let prevRow: string[] | null = null;
  let prevLine = 0;
  let statusCol = -1;
  let itemCol = 0;

  const push = (title: string, done: boolean, line: number, status?: string) => {
    if (!title) return;
    items.push({ title, section, done, status, line, ordinal: items.length });
  };

  for (let i = 0; i < raw.length; i++) {
    const r = raw[i]!;
    const text = (r.endsWith("\r") ? r.slice(0, -1) : r).slice(0, MAX_LINE);
    const n = i + 1;

    const f = FENCE.exec(text);
    if (f) {
      if (fence === null) fence = f[1]![0]!;
      else if (f[1]![0] === fence) fence = null;
      hasHeader = false;
      prevRow = null;
      statusCol = -1;
      continue;
    }
    if (fence !== null) continue;

    const cells = tableCells(text);
    if (cells) {
      if (cells.every((c) => c === "" || SEPARATOR_CELL.test(c))) {
        if (prevRow !== null) {
          hasHeader = true;
          const lc = prevRow.map((c) => cleanText(c).toLowerCase());
          statusCol = lc.findIndex((c) => STATUS_HEADERS.includes(c));
          const ic = lc.findIndex((c) => ITEM_HEADERS.includes(c));
          itemCol = ic >= 0 ? ic : 0;
          if (statusCol < 0) {
            problems.push({
              code: "TABLE_NO_STATUS",
              message: `table under "${section || "(no heading)"}" has no status column; its rows were skipped`,
              line: prevLine,
            });
          }
        }
        continue;
      }
      if (hasHeader && statusCol >= 0) {
        const statusCell = cells[statusCol] ?? "";
        const status = cleanText(statusCell);
        const done = DONE_STATUS.test(status) || /\[[xX]\]/.test(statusCell);
        push(cleanText(cells[itemCol] ?? ""), done, n, status);
      }
      prevRow = cells;
      prevLine = n;
      continue;
    }
    hasHeader = false;
    prevRow = null;
    statusCol = -1;

    const h = HEADING.exec(text);
    if (h) {
      section = cleanText(h[1]!.replace(/\s#+$/, ""));
      continue;
    }
    const cb = CHECKBOX.exec(text);
    if (cb) push(cleanText(cb[2]!), cb[1] !== " ", n);
  }

  if (items.length === 0 && problems.length === 0) {
    problems.push({
      code: "NO_ITEMS",
      message: "no checkbox items or status tables found",
      line: 1,
    });
  }
  return { items, problems };
}
