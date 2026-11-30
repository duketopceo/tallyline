// pnpm lint:design - token-only styling gate (docs/design/silver-lining.md section 13).
//   1. postcss scan of apps/web CSS (raw colours, off-scale font-size). Stylelint was
//      dropped: it pulls braces@3.0.3 (GHSA-vfj7-8cjw-p6xm, no patched release), which
//      fails the dependency-review gate.
//   2. ESLint rules silver-lining/no-raw-color + no-offscale-font + no-palette-color over apps/web component code
// Zero tolerance: any violation fails; no exceptions file exists.
import { readdirSync, readFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ESLint } from "eslint";
import postcss from "postcss";
import { cssViolations } from "./css-rules.ts";
import { ruleKey, violationFailures } from "./ratchet.ts";

const here = (p: string) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const defaultRoot = resolve(here("."), "../..");

export interface LintDesignOptions {
  /** Repo root to scan: apps/web CSS and the ESLint globs resolve under it. */
  root?: string;
  verbose?: boolean;
}

export interface LintDesignResult {
  failed: boolean;
  total: number;
  messages: string[];
}

export async function runLintDesign(options: LintDesignOptions = {}): Promise<LintDesignResult> {
  const repoRoot = options.root ?? defaultRoot;
  const messages: string[] = [];
  const out = (m: string) => {
    messages.push(m);
    console.log(m);
  };
  const err = (m: string) => {
    messages.push(m);
    console.error(m);
  };

  let failed = false;

  // 1. CSS: raw colours and off-scale font-size (postcss; zero tolerance)
  const tokens = JSON.parse(readFileSync(here("tokens.json"), "utf8")) as { type: Record<string, { size: string }> };
  const FONT_SCALE = Object.values(tokens.type).map((t) => Number.parseFloat(t.size));
  const cssFiles: string[] = [];
  const walk = (dir: string) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.name === "node_modules" || e.name === ".next") continue;
      const full = resolve(dir, e.name);
      if (e.isDirectory()) walk(full);
      else if (e.name.endsWith(".css")) cssFiles.push(full);
    }
};
  walk(resolve(repoRoot, "apps/web"));
  const entries: { key: string; text: string }[] = [];
  let cssViolationCount = 0;
  const cssCounts = new Map<string, number>();
  for (const file of cssFiles) {
    const root = postcss.parse(readFileSync(file, "utf8"), { from: file });
    root.walkDecls((decl) => {
      const value = decl.value.replace(/url\([^)]*\)/g, "");
      const rel = relative(repoRoot, file);
      const report = (msg: string) => {
        cssViolationCount++;
        err(`${rel}:${decl.source?.start?.line ?? 0}  ${msg} (${decl.prop}: ${decl.value})`);
      };
      if (/#[0-9a-fA-F]{3,8}\b/.test(value) || /\b(?:rgba?|hsla?)\(/.test(value)) {
        report("raw colour: use a Silver Lining token (var(--sl-*))");
      }
      if (decl.prop === "font-size") {
        const m = /^(\d+(?:\.\d+)?)px$/.exec(value.trim());
        if (m && !FONT_SCALE.includes(Number(m[1]))) report("font-size off the type scale");
        else if (/^[\d.]+(rem|em|pt)$/.test(value.trim())) report("font-size must be a scale px or var()");
      }
    });
    // Design v1 CSS rules: any violation fails.
    for (const v of cssViolations(root, file)) {
      const key = ruleKey(relative(repoRoot, file), v.rule);
      cssCounts.set(key, (cssCounts.get(key) ?? 0) + 1);
      entries.push({ key, text: `${relative(repoRoot, file)}:${v.line}:0  ${v.message}` });
    }
}
  out(`css lint: ${cssFiles.length} files, ${cssViolationCount} violations`);
  if (cssViolationCount > 0) failed = true;

  // 2. ESLint design rules
  const eslint = new ESLint({
    cwd: repoRoot,
    overrideConfigFile: here("eslint/design.config.mjs"),
    ignore: false,
    errorOnUnmatchedPattern: false,
  });
  const results = await eslint.lintFiles([
    "apps/web/app/**/*.{ts,tsx}",
    "apps/web/components/**/*.{ts,tsx}",
    "apps/web/lib/**/*.{ts,tsx}",
    "packages/silver-lining/src/react/**/*.{ts,tsx}",
  ]);
  const counts = new Map<string, number>(cssCounts);
  for (const r of results) {
    const rel = relative(repoRoot, r.filePath);
    if (/\.test\.tsx?$/.test(rel)) continue;
    for (const m of r.messages) {
      if (m.fatal) {
        err(`${rel}:${m.line} parse error: ${m.message}`);
        failed = true;
        continue;
      }
      const key = ruleKey(rel, m.ruleId ?? "");
      counts.set(key, (counts.get(key) ?? 0) + 1);
      entries.push({ key, text: `${rel}:${m.line}:${m.column}  ${m.message}` });
    }
  }

  const total = [...counts.values()].reduce((a, b) => a + b, 0);

  out(`\nlint:design violations (${total} total):`);
  const byFile = new Map<string, string[]>();
  for (const e of entries) byFile.set(e.key, [...(byFile.get(e.key) ?? []), e.text]);
  for (const [f, ls] of byFile) out(`  ${f}: ${ls.length}`);
  if (options.verbose) for (const e of entries) out(`    ${e.text}`);

  for (const f of violationFailures(counts)) {
    failed = true;
    err(f.message);
    for (const l of byFile.get(f.file) ?? []) err(`    ${l}`);
  }
  out(`lint:design ${failed ? "FAILED" : "ok"}: ${total} violations`);
  return { failed, total, messages };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = await runLintDesign({ verbose: Boolean(process.env.LINT_DESIGN_VERBOSE) });
  process.exit(result.failed ? 1 : 0);
}
