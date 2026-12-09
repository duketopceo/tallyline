// Pure parser for a repo's ROADMAP.md. Reads checkbox lists and tables with a
// status column; anything else is reported as a problem, never thrown. No I/O,
// so the API sync and the MIT CLI share it.

import { SEPARATOR_CELL, scanDocument } from "./md-lines.js";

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
  /** position among the items under the same heading; stable when other sections change */
  sectionOrdinal: number;
}

export type RoadmapProblemCode = "EMPTY" | "BINARY" | "TABLE_NO_STATUS" | "NO_ITEMS" | "TRUNCATED";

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

const CHECKBOX = /^\s*[-*+]\s+\[([ xX])\]\s+(.*)$/;
const HEADING = /^#{1,6}\s+(.*)$/;
const STATUS_HEADERS = ["status", "state", "done"];
const ITEM_HEADERS = ["item", "title", "name", "feature", "slice", "work", "task"];
const DONE_STATUS = /^(?:(?:done|shipped|complete|completed|landed|merged|released|yes|x)\b|[✅✔])/i;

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

  let section = "";
  let hasHeader = false;
  let prevRow: string[] | null = null;
  let prevLine = 0;
  let statusCol = -1;
  let itemCol = 0;
  let sectionCount = 0;

  const push = (title: string, done: boolean, line: number, status?: string) => {
    if (!title) return;
    items.push({ title, section, done, status, line, ordinal: items.length, sectionOrdinal: sectionCount++ });
  };

  const scanned = scanDocument(markdown);
  for (const l of scanned.lines) {
    const { text, n } = l;
    if (l.fenced) {
      hasHeader = false;
      prevRow = null;
      statusCol = -1;
      continue;
    }

    const cells = l.cells;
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
      sectionCount = 0;
      continue;
    }
    const cb = CHECKBOX.exec(text);
    if (cb) push(cleanText(cb[2]!), cb[1] !== " ", n);
  }

  if (scanned.truncated) {
    problems.push({
      code: "TRUNCATED",
      message: "roadmap file is too long; lines past the scan limit were ignored",
      line: 1,
    });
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
