// Pure parser for ce-plan markdown (the unified-plan shape and the legacy
// `### U<N>.` shape). No I/O: the API's plan-import service feeds it the text
// and turns the result into issues. Also holds the request/response shapes of
// the import so the CLI and MCP server share them.

import type { IssueState } from "./index.js";
import { type Line, SEPARATOR_CELL, scanDocument } from "./md-lines.js";

export interface GithubIssueRef {
  repo: string;
  number: number;
}

export type PlanUnitForm = "heading" | "bullet" | "table";

export interface PlanUnit {
  /** bare id as written in the plan, e.g. "U12" */
  id: string;
  title: string;
  goal: string | null;
  verification: string | null;
  files: string[];
  /** unit ids named by the dependency line or overview table, numerically sorted */
  dependencies: string[];
  githubIssues: GithubIssueRef[];
  /** name of the phase the unit sits under, when the plan has phases */
  phase: string | null;
  /** 1-based line of the unit heading, bullet or table row */
  line: number;
  /** true when a checked box (`- [x] U2 ...`) marks the unit done in the plan text */
  checked: boolean;
  /** which markup the unit was written in */
  form: PlanUnitForm;
}

export interface PlanRequirement {
  /** id as written, e.g. "R12" or "R15a" */
  id: string;
  text: string;
  checked: boolean;
  /** 1-based line */
  line: number;
}

export interface PlanPhase {
  name: string;
  unitIds: string[];
}

export interface LukeAction {
  number: number;
  text: string;
  slice: boolean;
  group: string | null;
}

export type PlanProblemCode = "MISSING_TITLE" | "DUPLICATE_ID" | "TRUNCATED";

export interface PlanProblem {
  unitId: string;
  code: PlanProblemCode;
  message: string;
  line: number;
}

export interface ParsedPlan {
  title: string | null;
  /** frontmatter `status:` value, e.g. "landed" or "superseded"; undefined when absent */
  status?: string | undefined;
  requirements: PlanRequirement[];
  units: PlanUnit[];
  phases: PlanPhase[];
  lukeActions: LukeAction[];
  problems: PlanProblem[];
}

const LABELS = new Set([
  "goal",
  "requirements",
  "dependencies",
  "files",
  "approach",
  "test scenarios",
  "test expectation",
  "verification",
]);

// no trailing `\s*#*\s*$` patterns: they backtrack quadratically on a long
// run of spaces. Match loosely, then trim in code.
const UNIT_HEADING = /^(#{3,4})\s+U(\d+)\b[.:]?(.*)$/;
// bullet units: `- **U1 Title** rest`, `- **U1.** Title`, `- [x] **U1 Title**`
const BULLET_UNIT = /^\s*[-*+]\s+(?:\[([ xX])\]\s+)?\*\*U(\d+)\b[.:]?([^*]*)\*\*(.*)$/;
// `- [x] U2 Title`: a checkbox line that names a unit without bold
const CHECK_UNIT = /^\s*[-*+]\s+\[([ xX])\]\s+\**U(\d+)\b[.:]?(.*)$/;
// requirements: `- R1. text`, `- **R1 Title**`, `- **R1.** text`; ids may carry a letter (R15a)
const REQ_PLAIN = /^\s*[-*+]\s+(?:\[([ xX])\]\s+)?R(\d+[a-z]?)[.:]\s+(.*)$/;
const REQ_BOLD = /^\s*[-*+]\s+(?:\[([ xX])\]\s+)?\*\*R(\d+[a-z]?)\b[.:]?([^*]*)\*\*[.:]?(.*)$/;
const LEADING_CHECK = /^\[([ xX])\]\s*/;
const HEADING = /^(#{1,6})\s+(.*)$/;

function cleanHeading(t: string): string {
  let out = t.trim();
  // drop an optional closing run of hashes ("## Title ##")
  const m = /\s#+$/.exec(out.length < 200 ? out : out.slice(-200));
  if (m && out.length < 200) out = out.slice(0, out.length - m[0].length).trim();
  return out;
}
const LABEL_LINE = /^\s*(?:[-*+]\s+)?\*\*([^*\n]+?)\*\*:?\s*(.*)$/;
const PHASE_HEADING = /^Phase\s+(?:[A-Z]|\d+[a-z]?)(?![\w])/;

const EXPAND_CACHE_MAX = 2_000;
const expandCache = new Map<string, string[]>();

// Dependency cells repeat heavily in a big table, so memoize. The returned
// array is shared: callers must copy it (filter/slice) before storing it.
function expandIds(text: string): string[] {
  const hit = expandCache.get(text);
  if (hit) return hit;
  const out = expandIdsUncached(text);
  if (text.length <= 200) {
    if (expandCache.size >= EXPAND_CACHE_MAX) expandCache.clear();
    expandCache.set(text, out);
  }
  return out;
}

function expandIdsUncached(text: string): string[] {
  const ids = new Set<number>();
  for (const m of text.matchAll(/\bU(\d+)(?:\s*[–—-]\s*U(\d+))?/g)) {
    const a = Number(m[1]);
    const b = m[2] ? Number(m[2]) : a;
    if (b >= a && b - a <= 200) for (let k = a; k <= b; k++) ids.add(k);
    else ids.add(a);
  }
  return [...ids].sort((x, y) => x - y).map((n) => `U${n}`);
}

function mayHaveGithubRef(text: string): boolean {
  return text.includes("#") || text.includes("github.com");
}

function parseGithubRefs(text: string): GithubIssueRef[] {
  if (!mayHaveGithubRef(text)) return [];
  const seen = new Set<string>();
  const out: GithubIssueRef[] = [];
  const add = (repo: string, num: string) => {
    const k = `${repo}#${num}`;
    if (!seen.has(k)) {
      seen.add(k);
      out.push({ repo, number: Number(num) });
    }
  };
  const re =
    /https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/issues\/(\d+)|(?<![\w/.:-])([\w.-]+\/[\w.-]+)#(\d+)/g;
  for (const m of text.matchAll(re)) {
    if (m[1]) add(m[1], m[2]!);
    else add(m[3]!, m[4]!);
  }
  return out;
}

interface Block {
  labels: Map<string, string>;
  firstParagraph: string | null;
  text: string;
}

function readBlock(lines: Line[]): Block {
  const labels = new Map<string, string>();
  let current: string | null = null;
  const buf: string[] = [];
  const flush = () => {
    if (current !== null && !labels.has(current)) labels.set(current, buf.join("\n").trim());
    buf.length = 0;
  };
  for (const l of lines) {
    const m = l.fenced ? null : LABEL_LINE.exec(l.text);
    const name = m ? m[1]!.trim().replace(/:$/, "").toLowerCase() : null;
    if (m && name && LABELS.has(name)) {
      flush();
      current = name;
      buf.push(m[2]!);
    } else if (current !== null) {
      buf.push(l.text);
    }
  }
  flush();

  let firstParagraph: string | null = null;
  const para: string[] = [];
  for (const l of lines) {
    const t = l.text.trim();
    if (!t) {
      if (para.length) break;
      continue;
    }
    if (l.fenced || LABEL_LINE.test(l.text) || /^(?:[-*+]|\d+\.)\s/.test(t) || t.startsWith("|")) {
      if (para.length) break;
      continue;
    }
    para.push(t);
  }
  if (para.length) firstParagraph = para.join(" ");
  return { labels, firstParagraph, text: lines.map((l) => l.text).join("\n") };
}

function filesFrom(content: string): string[] {
  const out: string[] = [];
  for (const raw of content.split("\n")) {
    const spans = [...raw.matchAll(/`([^`]+)`/g)].map((m) => m[1]!);
    if (!spans.length) continue;
    if (/^\s*[-*+]\s/.test(raw)) out.push(spans[0]!);
    else out.push(...spans);
  }
  return [...new Set(out)];
}

/** Frontmatter value for `key`, quotes stripped and trimmed; "" when absent. */
export function frontmatterField(markdown: string, key: string): string {
  const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(markdown);
  if (!fm) return "";
  const m = new RegExp(`^${key}:\\s*(.+?)\\s*$`, "m").exec(fm[1]!);
  return m ? m[1]!.replace(/^["']|["']$/g, "").trim() : "";
}

/** True for a plan unit id such as `U3`. */
export function isUnitId(id: string): boolean {
  return /^U\d+$/.test(id);
}

/** True for a requirement id such as `R3` or `R15a`. */
export function isRequirementId(id: string): boolean {
  return /^R\d+[a-z]?$/.test(id);
}

export function parsePlan(markdown: string): ParsedPlan {
  const scanned = scanDocument(markdown);
  const lines = scanned.lines;
  let title: string | null = null;
  let status: string | undefined;
  const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(markdown);
  if (fm) {
    const t = /^title:\s*(.+?)\s*$/m.exec(fm[1]!);
    if (t) title = t[1]!.replace(/^["']|["']$/g, "");
    const sv = frontmatterField(markdown, "status");
    if (sv) status = sv;
  }

  // `- [x] U2 ...` lines: unit id -> checked. Any checked line for an id wins.
  const checkedIds = new Map<string, boolean>();
  for (const l of lines) {
    if (l.fenced || l.cells) continue;
    const m = CHECK_UNIT.exec(l.text) ?? BULLET_UNIT.exec(l.text);
    if (!m || m[1] === undefined) continue;
    const id = `U${Number(m[2])}`;
    checkedIds.set(id, (checkedIds.get(id) ?? false) || m[1] !== " ");
  }

  interface Head {
    idx: number;
    level: number;
    text: string;
  }
  const heads: Head[] = [];
  lines.forEach((l, idx) => {
    if (l.fenced || l.cells) return;
    const m = HEADING.exec(l.text);
    if (m) heads.push({ idx, level: m[1]!.length, text: cleanHeading(m[2]!) });
  });
  if (title === null) {
    const h1 = heads.find((h) => h.level === 1);
    if (h1) title = h1.text;
  }

  // overview table: unit -> dependency ids (fallback when a unit has no label)
  const tableDeps = new Map<string, string[]>();
  // phase table: Phase | ... | Units
  const tablePhases: PlanPhase[] = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]!;
    if (l.fenced) continue;
    const head = l.cells;
    if (!head) continue;
    const lc = head.map((c) => c.toLowerCase());
    const depCol = lc.findIndex((c) => c === "depends on");
    const idCol = lc.findIndex((c) => c === "u-id" || c === "unit");
    const phaseCol = lc.findIndex((c) => c === "phase");
    const unitsCol = lc.findIndex((c) => c === "units" || c === "unit ids");
    const isOverview = depCol >= 0 && idCol >= 0;
    const isPhases = phaseCol >= 0 && unitsCol >= 0;
    if (!isOverview && !isPhases) continue;
    let lastRow = i;
    for (let j = i + 1; j < lines.length; j++) {
      const row = lines[j]!.cells;
      if (!row) break;
      lastRow = j;
      if (/^:?-{2,}:?$/.test(row[0] ?? "")) continue;
      if (isOverview) {
        const id = /^U\d+$/.exec(row[idCol] ?? "")?.[0];
        if (id) tableDeps.set(id, expandIds(row[depCol] ?? ""));
      } else if (row[phaseCol]) {
        tablePhases.push({ name: row[phaseCol]!, unitIds: expandIds(row[unitsCol] ?? "").slice() });
      }
    }
    i = Math.max(i, lastRow);
  }

  const units: PlanUnit[] = [];
  const problems: PlanProblem[] = [];
  if (scanned.truncated) {
    problems.push({
      unitId: "",
      code: "TRUNCATED",
      message: "plan file is too long; lines past the scan limit were ignored",
      line: 1,
    });
  }
  const headingPhases = new Map<string, string[]>();
  const seen = new Set<string>();
  let activePhase: { name: string; level: number } | null = null;

  for (let h = 0; h < heads.length; h++) {
    const head = heads[h]!;
    if (activePhase && head.level <= activePhase.level) activePhase = null;
    if (PHASE_HEADING.test(head.text)) {
      activePhase = { name: head.text, level: head.level };
      if (!headingPhases.has(head.text)) headingPhases.set(head.text, []);
      continue;
    }
    const um = UNIT_HEADING.exec(lines[head.idx]!.text);
    if (!um) continue;
    const id = `U${Number(um[2])}`;
    let unitTitle = cleanHeading(um[3]!);
    const headingCheck = LEADING_CHECK.exec(unitTitle);
    if (headingCheck) {
      unitTitle = unitTitle.slice(headingCheck[0].length).trim();
      if (headingCheck[1] !== " ") checkedIds.set(id, true);
    }
    const line = lines[head.idx]!.n;
    if (!unitTitle) {
      problems.push({ unitId: id, code: "MISSING_TITLE", message: `${id} has no title`, line });
      continue;
    }
    if (seen.has(id)) {
      problems.push({
        unitId: id,
        code: "DUPLICATE_ID",
        message: `${id} appears more than once; only the first is used`,
        line,
      });
      continue;
    }
    seen.add(id);

    let end = lines.length;
    for (let k = h + 1; k < heads.length; k++) {
      if (heads[k]!.level <= head.level) {
        end = heads[k]!.idx;
        break;
      }
    }
    const block = readBlock(lines.slice(head.idx + 1, end));
    const goal = block.labels.get("goal") || block.firstParagraph;
    const depText = block.labels.get("dependencies");
    const dependencies = (
      depText !== undefined ? expandIds(depText) : (tableDeps.get(id) ?? [])
    ).filter((d) => d !== id);

    units.push({
      id,
      title: unitTitle,
      goal: goal ? goal.replace(/\s+/g, " ").trim() : null,
      verification: block.labels.get("verification") || null,
      files: filesFrom(block.labels.get("files") ?? ""),
      dependencies,
      githubIssues: parseGithubRefs(block.text),
      phase: activePhase?.name ?? null,
      line,
      checked: checkedIds.get(id) ?? false,
      form: "heading",
    });
    if (activePhase) headingPhases.get(activePhase.name)!.push(id);
  }

  const headingIds = new Set(seen);
  const extra = scanBulletAndTableUnits(lines, heads, headingIds, checkedIds, tableDeps, problems);
  for (const u of extra) {
    units.push(u);
    if (u.phase !== null) headingPhases.get(u.phase)?.push(u.id);
  }
  if (!isSortedByLine(units)) units.sort((a, b) => a.line - b.line);
  if (!isSortedByLine(problems)) problems.sort((a, b) => a.line - b.line);

  const phases: PlanPhase[] = [
    ...[...headingPhases].map(([name, unitIds]) => ({ name, unitIds })),
    ...tablePhases,
  ];
  for (const p of tablePhases) {
    for (const u of units) if (u.phase === null && p.unitIds.includes(u.id)) u.phase = p.name;
  }

  return {
    title,
    status,
    requirements: parseRequirements(lines),
    units,
    phases,
    lukeActions: parseLukeActions(lines, heads),
    problems,
  };
}

function isSeparatorRow(cells: string[]): boolean {
  if (cells.length === 0) return false;
  for (const c of cells) if (c !== "" && !SEPARATOR_CELL.test(c)) return false;
  return true;
}

function hasCheckedCell(cells: string[]): boolean {
  for (const c of cells) if (c.length === 3 && /^\[[xX]\]$/.test(c)) return true;
  return false;
}

function hasGithubRefCell(cells: string[]): boolean {
  for (const c of cells) if (mayHaveGithubRef(c)) return true;
  return false;
}

function isSortedByLine(items: { line: number }[]): boolean {
  for (let i = 1; i < items.length; i++) if (items[i - 1]!.line > items[i]!.line) return false;
  return true;
}

interface HeadRef {
  idx: number;
  level: number;
  text: string;
}

// Active phase name at each heading, so a bullet or table row can find the
// phase it sits under with a binary search instead of a rescan.
function phaseLookup(heads: HeadRef[]): (lineIdx: number) => string | null {
  const names: (string | null)[] = [];
  let active: { name: string; level: number } | null = null;
  for (const h of heads) {
    if (active && h.level <= active.level) active = null;
    if (PHASE_HEADING.test(h.text)) active = { name: h.text, level: h.level };
    names.push(active?.name ?? null);
  }
  return (lineIdx) => {
    let lo = 0;
    let hi = heads.length - 1;
    let found = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (heads[mid]!.idx < lineIdx) {
        found = mid;
        lo = mid + 1;
      } else hi = mid - 1;
    }
    return found >= 0 ? names[found]! : null;
  };
}

const UNIT_ID_CELL = /^U(\d+)$/;
const TITLE_HEADERS = ["title", "work", "name", "unit title", "what", "summary", "description"];

interface TableCols {
  idCol: number;
  titleCol: number;
  depCol: number;
  filesCol: number;
}

// Column positions for a unit table, computed once per header rather than per row.
function tableCols(header: string[]): TableCols {
  const lc = header.map((c) => c.toLowerCase());
  return {
    idCol: Math.max(
      0,
      lc.findIndex((c) => c === "u-id" || c === "id" || c === "unit" || c === "#"),
    ),
    titleCol: lc.findIndex((c) => TITLE_HEADERS.includes(c)),
    depCol: lc.findIndex((c) => c === "depends on"),
    filesCol: lc.findIndex((c) => c.includes("files")),
  };
}

function plainCell(cell: string): string {
  return /[*`]/.test(cell) ? cell.replace(/[*`]/g, "").trim() : cell.trim();
}

function continuation(lines: Line[], from: number): string {
  const parts: string[] = [];
  for (let k = from + 1; k < lines.length; k++) {
    const l = lines[k]!;
    if (l.fenced || !/^\s{2,}\S/.test(l.text) || /^\s*(?:[-*+]|\d+\.)\s/.test(l.text)) break;
    parts.push(l.text.trim());
  }
  return parts.join(" ");
}

// Units written as `- **U1 Title**` bullets or `| U1 | Title | ... |` table
// rows. A `### U<N>` heading wins for its id, then bullets, then table rows;
// a repeat inside one form is a DUPLICATE_ID problem, across forms it is
// silently ignored (an overview table restating the headings is normal).
function scanBulletAndTableUnits(
  lines: Line[],
  heads: HeadRef[],
  headingIds: Set<string>,
  checkedIds: Map<string, boolean>,
  tableDeps: Map<string, string[]>,
  problems: PlanProblem[],
): PlanUnit[] {
  const phaseAt = phaseLookup(heads);
  const bullets: PlanUnit[] = [];
  const tables: PlanUnit[] = [];
  const dupes: PlanProblem[] = [];
  const bulletSeen = new Set<string>();
  const tableSeen = new Set<string>();

  let header: string[] | null = null;
  let prevRow: string[] | null = null;
  let cols: TableCols | null = null;
  let colsFor: string[] | null = null;

  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]!;
    if (l.fenced) {
      header = prevRow = null;
      continue;
    }

    const cells = l.cells;
    if (cells) {
      if (isSeparatorRow(cells)) {
        header = prevRow;
        continue;
      }
      prevRow = cells;
      if (colsFor !== header || cols === null) {
        cols = tableCols(header ?? []);
        colsFor = header;
      }
      const { idCol, titleCol, depCol, filesCol } = cols;
      const idm = UNIT_ID_CELL.exec(plainCell(cells[idCol] ?? ""));
      if (!idm) continue;
      const id = `U${Number(idm[1])}`;
      const rawTitle = (cells[titleCol >= 0 ? titleCol : idCol + 1] ?? "").trim();
      const lead = rawTitle.startsWith("[") ? LEADING_CHECK.exec(rawTitle) : null;
      const rowChecked = (lead !== null && lead[1] !== " ") || hasCheckedCell(cells);
      const titleText = lead ? rawTitle.slice(lead[0].length) : rawTitle;
      const unitTitle = (titleText.includes("**") ? titleText.replace(/\*\*/g, "") : titleText).trim();
      const line = l.n;
      if (headingIds.has(id)) continue;
      if (!unitTitle) {
        problems.push({ unitId: id, code: "MISSING_TITLE", message: `${id} has no title`, line });
        continue;
      }
      if (tableSeen.has(id)) {
        dupes.push({
          unitId: id,
          code: "DUPLICATE_ID",
          message: `${id} appears more than once; only the first is used`,
          line,
        });
        continue;
      }
      tableSeen.add(id);
      const deps =
        depCol >= 0 ? expandIds(cells[depCol] ?? "") : (tableDeps.get(id) ?? []);
      tables.push({
        id,
        title: unitTitle,
        goal: null,
        verification: null,
        files: filesCol >= 0 ? filesFrom(cells[filesCol] ?? "") : [],
        dependencies: deps.filter((d) => d !== id),
        githubIssues: hasGithubRefCell(cells) ? parseGithubRefs(cells.join(" ")) : [],
        phase: phaseAt(i),
        line,
        checked: rowChecked || (checkedIds.get(id) ?? false),
        form: "table",
      });
      continue;
    }
    header = prevRow = null;

    const bm = BULLET_UNIT.exec(l.text);
    const cm = bm ? null : CHECK_UNIT.exec(l.text);
    if (!bm && !cm) continue;
    const id = `U${Number((bm ?? cm)![2])}`;
    let unitTitle: string;
    let rest: string;
    if (bm) {
      const inner = bm[3]!.trim();
      unitTitle = inner || bm[4]!.trim();
      rest = inner ? bm[4]! : "";
    } else {
      unitTitle = cm![3]!.trim();
      rest = "";
    }
    unitTitle = cleanHeading(unitTitle.replace(/^[\s:.\-–—]+/, ""));
    const line = l.n;
    if (headingIds.has(id)) continue;
    if (!unitTitle) {
      problems.push({ unitId: id, code: "MISSING_TITLE", message: `${id} has no title`, line });
      continue;
    }
    if (bulletSeen.has(id)) {
      dupes.push({
        unitId: id,
        code: "DUPLICATE_ID",
        message: `${id} appears more than once; only the first is used`,
        line,
      });
      continue;
    }
    bulletSeen.add(id);
    const body = `${rest.replace(/^[\s:.\-–—]+/, "")} ${continuation(lines, i)}`
      .replace(/\s+/g, " ")
      .trim();
    bullets.push({
      id,
      title: unitTitle,
      goal: body || null,
      verification: null,
      files: [],
      dependencies: (tableDeps.get(id) ?? []).filter((d) => d !== id),
      githubIssues: parseGithubRefs(body),
      phase: phaseAt(i),
      line,
      checked: checkedIds.get(id) ?? false,
      form: "bullet",
    });
  }

  problems.push(...dupes);
  return [...bullets, ...tables.filter((u) => !bulletSeen.has(u.id))];
}

// `R<N>` requirement bullets. First occurrence of an id wins; fenced lines are skipped.
function parseRequirements(lines: Line[]): PlanRequirement[] {
  const out: PlanRequirement[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]!;
    if (l.fenced || l.cells) continue;
    const pm = REQ_PLAIN.exec(l.text);
    const bm = pm ? null : REQ_BOLD.exec(l.text);
    if (!pm && !bm) continue;
    const id = `R${(pm ?? bm)![2]}`;
    if (seen.has(id)) continue;
    const checkChar = (pm ?? bm)![1];
    const head = pm ? pm[3]! : `${bm![3]!.trim()} ${bm![4]!.trim()}`;
    const text = `${head.trim()} ${continuation(lines, i)}`.replace(/\s+/g, " ").trim();
    if (!text) continue;
    seen.add(id);
    out.push({ id, text, checked: checkChar !== undefined && checkChar !== " ", line: l.n });
  }
  return out;
}

function parseLukeActions(
  lines: Line[],
  heads: { idx: number; level: number; text: string }[],
): LukeAction[] {
  const out: LukeAction[] = [];
  for (let h = 0; h < heads.length; h++) {
    const head = heads[h]!;
    if (!/\bLuke[ -]actions?\b/i.test(head.text)) continue;
    let end = lines.length;
    for (let k = h + 1; k < heads.length; k++) {
      if (heads[k]!.level <= head.level) {
        end = heads[k]!.idx;
        break;
      }
    }
    let group: string | null = null;
    let cur: LukeAction | null = null;
    for (const l of lines.slice(head.idx + 1, end)) {
      if (l.fenced) continue;
      const g = /^\*\*([^*]+)\*\*\s*$/.exec(l.text.trim());
      if (g) {
        group = g[1]!.trim();
        cur = null;
        continue;
      }
      const item = /^(\d+)\.\s+(.*)$/.exec(l.text);
      if (item) {
        let text = item[2]!.trim();
        const slice = /^\*\*\(slice\)\*\*\s*/.test(text);
        if (slice) text = text.replace(/^\*\*\(slice\)\*\*\s*/, "");
        cur = { number: Number(item[1]), text, slice, group };
        out.push(cur);
      } else if (cur && /^\s+\S/.test(l.text)) {
        cur.text += ` ${l.text.trim()}`;
      } else if (!l.text.trim()) {
        cur = null;
      }
    }
  }
  return out;
}

// ── import request / response shapes (shared by API, CLI and MCP) ──────────

export type PlanEvidenceState = Extract<IssueState, "backlog" | "todo" | "in_progress" | "done">;

export interface PlanEvidencePr {
  /** "owner/repo" */
  repo: string;
  number: number;
}

export interface PlanEvidence {
  state?: PlanEvidenceState | undefined;
  prs?: PlanEvidencePr[] | undefined;
  /** ISO date the work merged */
  mergedAt?: string | undefined;
}

export interface PlanImportRequest {
  /** project id or exact project name */
  project: string;
  teamKey?: string | undefined;
  plan: {
    /** title namespace, e.g. "KP" gives "[KP-U3] ..." */
    scope: string;
    source: { repo: string; path: string; sha: string; url?: string | undefined };
    markdown: string;
  };
  /** unit id ("U12") -> state and PR links */
  evidence?: Record<string, PlanEvidence> | undefined;
  historical?: boolean | undefined;
  /** scoped unit id ("KP-U12") -> existing issue key, for ambiguous matches */
  resolutions?: Record<string, string> | undefined;
  mode?: "dry_run" | "apply" | undefined;
  /** hash from a reviewed dry run; required for apply */
  diffHash?: string | undefined;
}

export type PlanUnitAction = "create" | "update" | "unchanged" | "ambiguous" | "invalid";

export interface PlanImportCandidate {
  key: string;
  title: string;
  reason: "bare_id" | "multiple_scoped_id" | "similar_title";
  score?: number | undefined;
}

export interface PlanImportUnitResult {
  unitId: string;
  scopedId: string;
  title: string;
  action: PlanUnitAction;
  issueKey?: string | undefined;
  /** how an existing issue was found */
  matchedBy?: "ref" | "scoped_id" | "bare_id" | "github_link" | "resolution" | undefined;
  changes?: string[] | undefined;
  state?: IssueState | undefined;
  candidates?: PlanImportCandidate[] | undefined;
  reason?: string | undefined;
}

export interface PlanImportDiff {
  mode: "dry_run" | "apply";
  /** echo this back with mode "apply" */
  diffHash: string;
  counts: Record<PlanUnitAction, number>;
  units: PlanImportUnitResult[];
  milestones: { create: string[]; existing: string[] };
  warnings: string[];
  /** apply only: ids written */
  applied?: {
    created: { unitId: string | undefined; key: string }[];
    updated: { unitId: string; key: string }[];
    /** U19: in-plan "Depends on" written as blocks edges by this apply (new edges only) */
    blocksAdded?: number;
  };
}
