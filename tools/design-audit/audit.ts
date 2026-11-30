// Static surface and control audit for Tallyline Design v1 (plan unit U3).
// Reads source files as text only. It never imports application code.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

export type Language = "ts" | "swift";
export type Owner = "U8" | "U9" | "U10" | "U11" | "U12";

export interface MaskedSource {
  /** Comments blanked, strings kept. Offsets match the input. */
  noComments: string;
  /** Comments and strings blanked. Offsets match the input. */
  code: string;
}

export interface ControlCounts {
  button: number;
  input: number;
  select: number;
  textarea: number;
  inlineButtonClass: number;
}

export interface WebRuleCounts {
  cardShadows: number;
  purpleGradients: number;
  bounceMotion: number;
  tables: number;
  tabularNums: number;
}

export interface WebPageRow {
  route: string;
  file: string;
  owner: Owner | null;
  loading: "own" | "missing" | "static";
  error: "own" | "missing" | "static";
  /** True when the page and every local module it reaches are free of data fetching: see isStaticSource. */
  static: boolean;
  loadingInheritedFrom: string | null;
  errorInheritedFrom: string | null;
  emptyStateUses: number;
  skeletonUses: number;
  reachedFiles: number;
  controls: ControlCounts;
  rules: WebRuleCounts;
  violations: string[];
}

export interface IosCounts {
  buttons: number;
  adHocButtonStyles: number;
  kitButtonStyles: number;
  contentUnavailableView: number;
  progressView: number;
  spacingLiterals: number;
  monospacedDigits: number;
}

export interface IosRow {
  file: string;
  views: string[];
  owner: Owner | null;
  notes: string;
  counts: IosCounts;
  violations: string[];
}

export interface AuditReport {
  web: {
    pages: WebPageRow[];
    excluded: string[];
    totals: ControlCounts &
      WebRuleCounts & {
        pages: number;
        scannedFiles: number;
        missingLoading: number;
        missingError: number;
        staticPages: number;
      };
  };
  ios: {
    rows: IosRow[];
    views: string[];
    totals: IosCounts & { files: number; views: number };
  };
  byOwner: Record<string, number>;
}

const BLANK = " ";

function blankRange(chars: string[], from: number, to: number): void {
  for (let i = from; i < to; i++) {
    if (chars[i] !== "\n") chars[i] = BLANK;
  }
}

/**
 * Masks comments and string literals while keeping offsets and newlines.
 * Single-line strings end at a newline, so a stray apostrophe in JSX text
 * cannot swallow the rest of the file. Template literals and Swift
 * multi-line strings run to their closing delimiter.
 */
export function maskSource(src: string, lang: Language): MaskedSource {
  const noComments = src.split("");
  const code = src.split("");
  const n = src.length;
  let i = 0;
  while (i < n) {
    const c = src[i] as string;
    const next = src[i + 1];
    if (c === "/" && next === "/" && !(lang === "ts" && src[i - 1] === ":")) {
      let j = i;
      while (j < n && src[j] !== "\n") j++;
      blankRange(noComments, i, j);
      blankRange(code, i, j);
      i = j;
      continue;
    }
    if (c === "/" && next === "*") {
      let j = src.indexOf("*/", i + 2);
      j = j === -1 ? n : j + 2;
      blankRange(noComments, i, j);
      blankRange(code, i, j);
      i = j;
      continue;
    }
    if (lang === "swift" && src.startsWith('"""', i)) {
      let j = src.indexOf('"""', i + 3);
      j = j === -1 ? n : j + 3;
      blankRange(code, i, j);
      i = j;
      continue;
    }
    const apostrophe = c === "'" && (lang === "swift" || /\w/.test(src[i - 1] ?? ""));
    if (!apostrophe && (c === '"' || c === "'" || (lang === "ts" && c === "`"))) {
      const multiline = c === "`";
      let j = i + 1;
      while (j < n) {
        const d = src[j] as string;
        if (d === "\\") {
          j += 2;
          continue;
        }
        if (d === c) break;
        if (d === "\n" && !multiline) break;
        j++;
      }
      const end = Math.min(j + 1, n);
      blankRange(code, i, end);
      i = end;
      continue;
    }
    i++;
  }
  return { noComments: noComments.join(""), code: code.join("") };
}

/** Returns the source of the opening tag that starts at `start`. */
function readTag(src: string, start: number): string {
  let depth = 0;
  let quote: string | null = null;
  for (let i = start; i < src.length; i++) {
    const c = src[i] as string;
    if (quote) {
      if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'") quote = c;
    else if (c === "{") depth++;
    else if (c === "}") depth--;
    // `=>` inside an attribute expression is not the end of the tag
    else if (c === ">" && depth <= 0 && src[i - 1] !== "=") return src.slice(start, i + 1);
  }
  return src.slice(start);
}

const TAG_NAMES = ["button", "input", "select", "textarea"] as const;

/**
 * Counts raw HTML form controls in JSX. Strings and comments never count. A tag that carries
 * `data-sl-control` is a kit control, and a hidden input is not a control: the same two
 * exemptions the kit-controls-only lint rule makes, so the audit and the gate agree.
 */
export function countRawControls(src: string): ControlCounts {
  const { noComments, code } = maskSource(src, "ts");
  const counts: ControlCounts = { button: 0, input: 0, select: 0, textarea: 0, inlineButtonClass: 0 };
  for (const tag of TAG_NAMES) {
    const re = new RegExp(`<${tag}(?=[\\s/>])`, "g");
    for (const m of code.matchAll(re)) {
      const attrs = readTag(noComments, m.index);
      if (/\bdata-sl-control\b/.test(attrs)) continue;
      if (tag === "input" && /\btype\s*=\s*["']hidden["']/.test(attrs)) continue;
      counts[tag]++;
      if (tag === "button" && /\bclassName\s*=/.test(attrs)) {
        counts.inlineButtonClass++;
      }
    }
  }
  return counts;
}

function countLines(text: string, test: (line: string) => boolean): number {
  return text.split("\n").filter(test).length;
}

export function countWebRules(src: string): WebRuleCounts {
  const { noComments, code } = maskSource(src, "ts");
  return {
    cardShadows: countLines(noComments, (l) => /\brounded-(xl|2xl|3xl)\b/.test(l) && /\bshadow(?!-none)(-|\b)/.test(l)),
    purpleGradients: countLines(noComments, (l) => /gradient/.test(l) && /(purple|indigo|violet)/.test(l)),
    bounceMotion: (noComments.match(/\banimate-bounce\b|\bstagger\w*|type:\s*["']spring["']/g) ?? []).length,
    tables: (code.match(/<table(?=[\s>])/g) ?? []).length,
    tabularNums: (noComments.match(/tabular-nums/g) ?? []).length,
  };
}

const SYSTEM_BUTTON_STYLES = new Set(["borderedProminent", "bordered", "plain", "borderless", "automatic"]);

export function countIosFile(src: string): IosCounts {
  const { code, noComments } = maskSource(src, "swift");
  const counts: IosCounts = {
    buttons: (code.match(/\bButton\s*[({]/g) ?? []).length,
    adHocButtonStyles: 0,
    kitButtonStyles: 0,
    contentUnavailableView: (code.match(/\bContentUnavailableView\b/g) ?? []).length,
    progressView: (code.match(/\bProgressView\s*\(/g) ?? []).length,
    spacingLiterals:
      (code.match(/\.padding\(\s*(?:\.\w+\s*,\s*)?-?\d/g) ?? []).length + (code.match(/\bspacing:\s*-?\d/g) ?? []).length,
    monospacedDigits: (code.match(/\.monospacedDigit\(\)|\.monospaced\(\)/g) ?? []).length,
  };
  for (const m of noComments.matchAll(/\.buttonStyle\(\s*\.?(\w+)/g)) {
    const name = m[1] as string;
    if (SYSTEM_BUTTON_STYLES.has(name)) counts.adHocButtonStyles++;
    else if (name.startsWith("TL")) counts.kitButtonStyles++;
    else counts.adHocButtonStyles++;
  }
  return counts;
}

/** Names of the `struct X: View` declarations in a Swift file. */
export function swiftViewNames(src: string): string[] {
  const { code } = maskSource(src, "swift");
  const names: string[] = [];
  for (const m of code.matchAll(/\bstruct\s+(\w+)\s*(?:<[^>{]*>)?\s*:\s*([^{]*)\{/g)) {
    if (/\bView\b/.test(m[2] as string)) names.push(m[1] as string);
  }
  return names;
}

function walk(dir: string, accept: (name: string) => boolean, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir).sort()) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, accept, out);
    else if (accept(name)) out.push(full);
  }
  return out;
}

function posix(p: string): string {
  return p.split(sep).join("/");
}

const IMPORT_RE = /(?:from|import)\s*\(?\s*["']([^"']+)["']/g;
const EXTENSIONS = [".tsx", ".ts", "/index.tsx", "/index.ts"];

function resolveImport(spec: string, fromFile: string, webRoot: string): string | null {
  let base: string;
  if (spec.startsWith("@/")) base = join(webRoot, spec.slice(2));
  else if (spec.startsWith(".")) base = resolve(dirname(fromFile), spec);
  else return null;
  for (const ext of EXTENSIONS) {
    const candidate = base + ext;
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return null;
}

/** The page file plus every local module it reaches, read as text. */
export function collectReach(pageFile: string, webRoot: string, cache: Map<string, string>): string[] {
  const seen = new Set<string>();
  const queue = [pageFile];
  while (queue.length > 0) {
    const file = queue.pop() as string;
    if (seen.has(file)) continue;
    seen.add(file);
    let text = cache.get(file);
    if (text === undefined) {
      text = readFileSync(file, "utf8");
      cache.set(file, text);
    }
    const { noComments } = maskSource(text, "ts");
    for (const m of noComments.matchAll(IMPORT_RE)) {
      const target = resolveImport(m[1] as string, file, webRoot);
      if (target && !seen.has(target)) queue.push(target);
    }
  }
  return [...seen].sort();
}

export function routeOf(appRelPage: string): string {
  const segments = posix(appRelPage)
    .replace(/\/?page\.tsx$/, "")
    .split("/")
    .filter((s) => s.length > 0 && !/^\(.*\)$/.test(s));
  return "/" + segments.join("/");
}

const WORK_SURFACES = new Set([
  "issues",
  "board",
  "triage",
  "review",
  "roadmap",
  "cycle",
  "insights",
  "activity",
  "notifications",
  "my-issues",
  "support",
  "welcome",
]);

/** Owning migration unit by the plan's unit file lists (U8 to U10 for web). */
export function webOwner(appRelPage: string): Owner | null {
  const parts = posix(appRelPage).split("/");
  if (parts.length === 1 && parts[0] === "page.tsx") return "U10";
  const [group, segment] = parts;
  if (group === "(auth)" || group === "(legal)" || group === "(home)") return "U10";
  if (group !== "(app)" || segment === undefined) return null;
  if (segment === "settings") return "U10";
  if (segment === "projects" || segment === "overview") return "U8";
  if (WORK_SURFACES.has(segment)) return "U9";
  return null;
}

const U11_FILES = new Set(["Shell/ShellView.swift", "Projects/ProjectDetailView.swift", "Home/HomeView.swift", "AppRouter.swift"]);

/** Owning migration unit for an iOS file path relative to Sources/tallyline_ios. */
export function iosOwner(iosRelFile: string): { owner: Owner; notes: string } {
  const rel = posix(iosRelFile);
  if (U11_FILES.has(rel)) return { owner: "U11", notes: "U11 reshapes it for Follow; U12 sweeps the remainder" };
  return { owner: "U12", notes: "" };
}

function ancestorState(
  pageDir: string,
  appDir: string,
  name: "loading.tsx" | "error.tsx",
): { own: boolean; inheritedFrom: string | null } {
  if (existsSync(join(pageDir, name))) return { own: true, inheritedFrom: null };
  if (pageDir === appDir) return { own: false, inheritedFrom: null };
  let dir = dirname(pageDir);
  for (;;) {
    if (existsSync(join(dir, name))) {
      const rel = posix(relative(appDir, dir));
      return { own: false, inheritedFrom: rel === "" ? "app" : rel };
    }
    if (dir === appDir) break;
    dir = dirname(dir);
  }
  return { own: false, inheritedFrom: null };
}

function sumCounts<T extends object>(a: T, b: T): T {
  const out: Record<string, number> = {};
  for (const [key, value] of Object.entries(a)) out[key] = value + (b as Record<string, number>)[key]!;
  return out as T;
}

const ZERO_CONTROLS: ControlCounts = { button: 0, input: 0, select: 0, textarea: 0, inlineButtonClass: 0 };
const ZERO_RULES: WebRuleCounts = { cardShadows: 0, purpleGradients: 0, bounceMotion: 0, tables: 0, tabularNums: 0 };
const ZERO_IOS: IosCounts = {
  buttons: 0,
  adHocButtonStyles: 0,
  kitButtonStyles: 0,
  contentUnavailableView: 0,
  progressView: 0,
  spacingLiterals: 0,
  monospacedDigits: 0,
};

interface FileScan {
  controls: ControlCounts;
  rules: WebRuleCounts;
  emptyStateUses: number;
  skeletonUses: number;
}

function scanFile(text: string): FileScan {
  const { code } = maskSource(text, "ts");
  return {
    controls: countRawControls(text),
    rules: countWebRules(text),
    emptyStateUses: (code.match(/<\w*EmptyState\b/g) ?? []).length,
    skeletonUses: (code.match(/<\w*Skeleton\b/g) ?? []).length,
  };
}

const DYNAMIC_CODE_RE = new RegExp(
  [
    String.raw`\b(?:await|async|fetch|XMLHttpRequest|EventSource|WebSocket|useEffect|useLayoutEffect|useSWR|useSWRInfinite|useQuery|useInfiniteQuery|useSuspenseQuery|useMutation|useFetch|useAsync|useActionState|useFormState|useTransition|searchParams)\b`,
    String.raw`\buse\s*\(`,
    String.raw`\.then\s*\(`,
    String.raw`\bnew\s+Promise\b`,
    String.raw`\bPromise\s*\.`,
    String.raw`\bimport\s*\(`,
    String.raw`\b(?:cookies|headers)\s*\(`,
  ].join("|"),
);
const DATA_PACKAGE_RE =
  /(?:from|import)\s*\(?\s*["'](?:swr|swr\/[^"']*|@tanstack\/[^"']*|react-query|axios|ky|ofetch|next\/headers|@tallyline\/(?!silver-lining(?:\/[^"']*)?["'])(?!types(?:\/[^"']*)?["'])[^"']*)["']/;

/**
 * A static source reads or waits for nothing: after comments and strings are masked it has no
 * `await`, `async`, `fetch`, request or socket primitive, no promise chain or construction, no
 * dynamic `import()`, no request-scoped read (`cookies()`, `headers()`, `searchParams`), no data or
 * transition hook (`use(`, `useEffect`, `useActionState`, `useFormState`, `useTransition`, SWR or
 * TanStack Query hooks) and no import of a data package: `next/headers` or any `@tallyline/*`
 * workspace package other than the kit and the shared types. Anything that might be async or reach
 * the network counts as dynamic, so the check errs towards requiring loading and error files.
 */
export function isStaticSource(src: string): boolean {
  const { noComments, code } = maskSource(src, "ts");
  return !DYNAMIC_CODE_RE.test(code) && !DATA_PACKAGE_RE.test(noComments);
}

/** A page that only calls redirect() renders no UI, so the layouts around it have nothing to wait for. */
function isRedirectOnly(src: string): boolean {
  const { code } = maskSource(src, "ts");
  return /\bredirect\s*\(/.test(code) && !/<[A-Za-z]/.test(code);
}

/** Layouts that wrap a page below the app root, nearest first: a fetching layout makes the page non-static. */
function ancestorLayouts(pageDir: string, appDir: string): string[] {
  const layouts: string[] = [];
  let dir = pageDir;
  while (dir !== appDir && dir.startsWith(appDir)) {
    const layout = join(dir, "layout.tsx");
    if (existsSync(layout)) layouts.push(layout);
    dir = dirname(dir);
  }
  return layouts;
}

function rawTotal(c: ControlCounts): number {
  return c.button + c.input + c.select + c.textarea;
}

export function auditWeb(repoRoot: string): AuditReport["web"] {
  const webRoot = join(repoRoot, "apps", "web");
  const appDir = join(webRoot, "app");
  const pages = walk(appDir, (n) => n === "page.tsx");
  const cache = new Map<string, string>();
  const scans = new Map<string, FileScan>();
  const scanOf = (file: string): FileScan => {
    let scan = scans.get(file);
    if (!scan) {
      scan = scanFile(cache.get(file) as string);
      scans.set(file, scan);
    }
    return scan;
  };
  const rows: WebPageRow[] = [];
  const excluded: string[] = [];
  const uniqueFiles = new Set<string>();

  for (const pageFile of pages) {
    const appRel = posix(relative(appDir, pageFile));
    if (appRel.startsWith("(design)/")) {
      excluded.push(routeOf(appRel));
      continue;
    }
    const pageDir = dirname(pageFile);
    const reach = collectReach(pageFile, webRoot, cache);
    let controls = ZERO_CONTROLS;
    let rules = ZERO_RULES;
    let emptyStateUses = 0;
    let skeletonUses = 0;
    for (const file of reach) {
      uniqueFiles.add(file);
      const scan = scanOf(file);
      controls = sumCounts(controls, scan.controls);
      rules = sumCounts(rules, scan.rules);
      emptyStateUses += scan.emptyStateUses;
      skeletonUses += scan.skeletonUses;
    }
    const loading = ancestorState(pageDir, appDir, "loading.tsx");
    const error = ancestorState(pageDir, appDir, "error.tsx");
    const owner = webOwner(appRel);
    const layoutReach = isRedirectOnly(cache.get(pageFile) as string)
      ? []
      : ancestorLayouts(pageDir, appDir).flatMap((layout) => collectReach(layout, webRoot, cache));
    const isStatic = [...reach, ...layoutReach].every((file) => isStaticSource(cache.get(file) as string));
    const violations: string[] = [];
    if (!loading.own && !isStatic) violations.push("rule 2: no own loading.tsx");
    if (!error.own && !isStatic) violations.push("rule 2: no own error.tsx");
    const rawCount = rawTotal(controls);
    if (rawCount > 0) violations.push(`R13: ${rawCount} raw controls (${controls.inlineButtonClass} buttons with inline classes)`);
    if (rules.cardShadows > 0) violations.push(`rule 1: ${rules.cardShadows} shadowed rounded cards`);
    if (rules.purpleGradients > 0) violations.push(`rule 3: ${rules.purpleGradients} purple gradients`);
    if (rules.bounceMotion > 0) violations.push(`rule 5: ${rules.bounceMotion} bounce, spring or stagger motions`);
    if (rules.tables > 0 && rules.tabularNums === 0) violations.push("rule 2: table without tabular-nums");
    rows.push({
      route: routeOf(appRel),
      file: `apps/web/app/${appRel}`,
      owner,
      loading: loading.own ? "own" : isStatic ? "static" : "missing",
      error: error.own ? "own" : isStatic ? "static" : "missing",
      static: isStatic,
      loadingInheritedFrom: loading.inheritedFrom,
      errorInheritedFrom: error.inheritedFrom,
      emptyStateUses,
      skeletonUses,
      reachedFiles: reach.length,
      controls,
      rules,
      violations,
    });
  }

  let controls = ZERO_CONTROLS;
  let rules = ZERO_RULES;
  for (const file of uniqueFiles) {
    const scan = scanOf(file);
    controls = sumCounts(controls, scan.controls);
    rules = sumCounts(rules, scan.rules);
  }
  return {
    pages: rows,
    excluded,
    totals: {
      ...controls,
      ...rules,
      pages: rows.length,
      scannedFiles: uniqueFiles.size,
      missingLoading: rows.filter((r) => r.loading === "missing").length,
      missingError: rows.filter((r) => r.error === "missing").length,
      staticPages: rows.filter((r) => r.static).length,
    },
  };
}

export function auditIos(repoRoot: string): AuditReport["ios"] {
  const root = join(repoRoot, "apps", "ios", "Sources", "tallyline_ios");
  const files = walk(root, (n) => n.endsWith(".swift"));
  const rows: IosRow[] = [];
  let totals: IosCounts = ZERO_IOS;
  const allViews: string[] = [];
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    const views = swiftViewNames(text);
    if (views.length === 0) continue;
    const rel = posix(relative(root, file));
    const counts = countIosFile(text);
    const { owner, notes } = iosOwner(rel);
    const violations: string[] = [];
    if (counts.adHocButtonStyles > 0) violations.push(`R14: ${counts.adHocButtonStyles} ad-hoc button styles`);
    if (counts.contentUnavailableView > 0) violations.push(`rule 2: ${counts.contentUnavailableView} ContentUnavailableView`);
    if (counts.progressView > 0) violations.push(`rule 2: ${counts.progressView} ProgressView`);
    if (counts.spacingLiterals > 0) violations.push(`R16: ${counts.spacingLiterals} spacing literals`);
    rows.push({ file: `apps/ios/Sources/tallyline_ios/${rel}`, views, owner, notes, counts, violations });
    allViews.push(...views);
    totals = sumCounts(totals, counts);
  }
  return { rows, views: allViews, totals: { ...totals, files: rows.length, views: allViews.length } };
}

export function runAudit(repoRoot: string): AuditReport {
  const web = auditWeb(repoRoot);
  const ios = auditIos(repoRoot);
  const byOwner: Record<string, number> = {};
  for (const owner of [...web.pages.map((p) => p.owner), ...ios.rows.map((r) => r.owner)]) {
    const key = owner ?? "unowned";
    byOwner[key] = (byOwner[key] ?? 0) + 1;
  }
  return { web, ios, byOwner };
}

function cell(text: string): string {
  return text.replace(/\|/g, "\\|");
}

export function renderMarkdown(report: AuditReport): string {
  const { web, ios } = report;
  const lines: string[] = [];
  lines.push("# Design v1 surface and control audit", "");
  lines.push(
    "Generated by `tools/design-audit` (`pnpm --filter @tallyline/design-audit audit:md`). It reads source as text and scores each surface against DESIGN.md v1 and the nine owner rules. Counts are a baseline: U9, U10 and U12 re-run `pnpm --filter @tallyline/design-audit audit` and drive their rows to zero. Regenerate this file when a route or screen is added: the test fails when a page or view is missing from it.",
    "",
  );
  lines.push("## Totals", "");
  lines.push(`- Web pages audited: ${web.totals.pages} (the \`(design)\` mocks group is excluded: ${web.excluded.join(", ") || "none"}).`);
  lines.push(`- Web files reached from those pages: ${web.totals.scannedFiles}.`);
  lines.push(
    `- Raw controls in reached web files: ${rawTotal(web.totals)} (${web.totals.button} button, ${web.totals.input} input, ${web.totals.select} select, ${web.totals.textarea} textarea); ${web.totals.inlineButtonClass} raw buttons carry an inline className.`,
  );
  lines.push(`- Pages without their own loading.tsx: ${web.totals.missingLoading}; without their own error.tsx: ${web.totals.missingError}. Static pages (no fetch, await or data hook in the page or its local modules) are exempt: ${web.totals.staticPages}.`);
  lines.push(`- iOS files with views: ${ios.totals.files}, view structs: ${ios.totals.views}.`);
  lines.push(
    `- iOS: ${ios.totals.buttons} Button, ${ios.totals.adHocButtonStyles} ad-hoc button styles, ${ios.totals.contentUnavailableView} ContentUnavailableView, ${ios.totals.progressView} ProgressView, ${ios.totals.spacingLiterals} spacing literals.`,
  );
  lines.push(`- Rows per owning unit: ${Object.entries(report.byOwner).map(([k, v]) => `${k} ${v}`).join(", ")}.`, "");
  lines.push("## Web routes", "");
  lines.push(
    "`loading` and `error` show `own` when the route has its own file, `static` when the page and its local modules fetch nothing (exempt), otherwise `missing` plus the nearest ancestor that covers it. Controls are raw `button/input/select/textarea` counts across the page and the local modules it imports, so shared components count under every page that uses them.",
    "",
  );
  lines.push("| Route | File | Loading | Error | Raw controls (b/i/s/t) | Violations | Owner |");
  lines.push("|---|---|---|---|---|---|---|");
  for (const p of web.pages) {
    const load = p.loading === "missing" ? `missing (${p.loadingInheritedFrom ?? "none"})` : p.loading;
    const err = p.error === "missing" ? `missing (${p.errorInheritedFrom ?? "none"})` : p.error;
    const c = p.controls;
    lines.push(
      `| \`${cell(p.route)}\` | \`${cell(p.file.replace("apps/web/app/", ""))}\` | ${load} | ${err} | ${c.button}/${c.input}/${c.select}/${c.textarea} | ${cell(p.violations.join("; ") || "none")} | ${p.owner ?? "UNOWNED"} |`,
    );
  }
  lines.push("", "## iOS screens", "");
  lines.push(
    "One row per Swift file under `apps/ios/Sources/tallyline_ios` that declares a view. The kit in `TallylineDesign` is the migration target and is not audited here.",
    "",
  );
  lines.push("| File | Views | Button / ad-hoc style | ContentUnavailable / ProgressView | Spacing literals | Violations | Owner |");
  lines.push("|---|---|---|---|---|---|---|");
  for (const r of ios.rows) {
    const c = r.counts;
    const owner = r.notes ? `${r.owner} (${r.notes})` : (r.owner ?? "UNOWNED");
    lines.push(
      `| \`${cell(r.file.replace("apps/ios/Sources/tallyline_ios/", ""))}\` | ${cell(r.views.join(", "))} | ${c.buttons} / ${c.adHocButtonStyles} | ${c.contentUnavailableView} / ${c.progressView} | ${c.spacingLiterals} | ${cell(r.violations.join("; ") || "none")} | ${cell(owner)} |`,
    );
  }
  lines.push("", "## Ownership rules", "");
  lines.push("- U8: `projects`, `projects/[id]`, `overview` (navigation and Follow).");
  lines.push("- U9: issues, issues/[key], board, triage, review, roadmap, cycle, insights, activity, notifications, my-issues, support, welcome.");
  lines.push("- U10: settings, `(auth)`, `(legal)` and the landing page.");
  lines.push("- U11: iOS `ShellView`, `ProjectDetailView`, `HomeView`, `AppRouter`. U12: every other iOS view.", "");
  return lines.join("\n") + "\n";
}

function main(): void {
  const args = process.argv.slice(2);
  const rootFlag = args.indexOf("--root");
  const formatFlag = args.indexOf("--format");
  const here = dirname(fileURLToPath(import.meta.url));
  const root = rootFlag >= 0 ? resolve(args[rootFlag + 1] ?? ".") : resolve(here, "..", "..");
  const format = formatFlag >= 0 ? args[formatFlag + 1] : "json";
  if (format !== "json" && format !== "md") {
    console.error(`unknown --format ${String(format)}; use json or md`);
    process.exit(2);
  }
  try {
    const report = runAudit(root);
    process.stdout.write(format === "md" ? renderMarkdown(report) : JSON.stringify(report, null, 2) + "\n");
  } catch (err) {
    console.error(`design-audit failed: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
