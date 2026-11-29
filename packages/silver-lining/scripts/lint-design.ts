// pnpm lint:design - token-only styling gate (docs/design/silver-lining.md section 13).
//   1. postcss scan of apps/web CSS (raw colours, off-scale font-size). Stylelint was
//      dropped: it pulls braces@3.0.3 (GHSA-vfj7-8cjw-p6xm, no patched release), which
//      fails the dependency-review gate.
//   2. ESLint rules silver-lining/no-raw-color + no-offscale-font + no-palette-color over apps/web component code
// ESLint violations are counted per file against apps/web/lint-design-allowlist.json.
// The allowlist is a ratchet: a file may never exceed its count, and when a file
// drops below it the allowlist must be lowered in the same change.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ESLint } from "eslint";
import postcss from "postcss";
import { cssViolations } from "./css-rules.ts";
import { ratchetFailures, ruleKey, type Entry } from "./ratchet.ts";

const here = (p: string) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const repoRoot = resolve(here("."), "../..");
const allowlistPath = resolve(repoRoot, "apps/web/lint-design-allowlist.json");
const update = process.argv.includes("--update-allowlist");
const seed = process.argv.includes("--seed-allowlist");

interface Allowlist {
  _comment?: string;
  files: Record<string, Entry>;
}

let failed = false;

// 1. CSS: raw colours and off-scale font-size (postcss; zero tolerance, no allowlist)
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
      console.error(`${rel}:${decl.source?.start?.line ?? 0}  ${msg} (${decl.prop}: ${decl.value})`);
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
  // Design v1 CSS rules run as a ratchet: baselined per file and rule, new ones fail.
  for (const v of cssViolations(root, file)) {
    const key = ruleKey(relative(repoRoot, file), v.rule);
    cssCounts.set(key, (cssCounts.get(key) ?? 0) + 1);
    entries.push({ key, text: `${relative(repoRoot, file)}:${v.line}:0  ${v.message}` });
  }
}
console.log(`css lint: ${cssFiles.length} files, ${cssViolationCount} violations`);
if (cssViolationCount > 0) failed = true;

// 2. ESLint design rules
const eslint = new ESLint({
  cwd: repoRoot,
  overrideConfigFile: here("eslint/design.config.mjs"),
  ignore: false,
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
      console.error(`${rel}:${m.line} parse error: ${m.message}`);
      failed = true;
      continue;
    }
    const key = ruleKey(rel, m.ruleId ?? "");
    counts.set(key, (counts.get(key) ?? 0) + 1);
    entries.push({ key, text: `${rel}:${m.line}:${m.column}  ${m.message}` });
  }
}

const allow: Allowlist = JSON.parse(readFileSync(allowlistPath, "utf8"));
const total = [...counts.values()].reduce((a, b) => a + b, 0);
const allowedTotal = Object.values(allow.files).reduce((a, e) => a + e.count, 0);

if (update || seed) {
  if (seed && process.env.CI) {
    console.error("--seed-allowlist records today's state and must never run in CI");
    process.exit(1);
  }
  const next: Allowlist = { ...(allow._comment ? { _comment: allow._comment } : {}), files: {} };
  const refused: string[] = [];
  for (const [f, n] of [...counts].sort()) {
    const had = allow.files[f]?.count;
    // --update-allowlist only ever lowers a count; --seed-allowlist records new keys and raises
    if (!seed && (had === undefined || n > had)) {
      refused.push(`${f}: ${n} found, baseline ${had ?? "none"}`);
      continue;
    }
    next.files[f] = { count: n, tracking: allow.files[f]?.tracking ?? (f.includes("#") ? "U8-U12 migration (design v1 plan)" : "U4 migration (frontend polish plan)") };
  }
  if (refused.length > 0) {
    console.error(`Refusing to raise the baseline (fix these instead):\n  ${refused.join("\n  ")}`);
    process.exit(1);
  }
  writeFileSync(allowlistPath, `${JSON.stringify(next, null, 2)}\n`);
  console.log(`allowlist rewritten: ${total} violations in ${Object.keys(next.files).length} entries`);
  process.exit(0);
}

console.log(`\nlint:design violations (${total} total, allowlisted ${allowedTotal}):`);
const byFile = new Map<string, string[]>();
for (const e of entries) byFile.set(e.key, [...(byFile.get(e.key) ?? []), e.text]);
for (const [f, ls] of byFile) {
  const a = allow.files[f]?.count ?? 0;
  console.log(`  ${f}: ${ls.length} (allowed ${a})`);
}
if (process.env.LINT_DESIGN_VERBOSE) for (const e of entries) console.log(`    ${e.text}`);

for (const f of ratchetFailures(counts, allow.files)) {
  failed = true;
  console.error(f.message);
  if (f.kind === "over") for (const l of byFile.get(f.file) ?? []) console.error(`    ${l}`);
}
console.log(`lint:design ${failed ? "FAILED" : "ok"}: ${total} allowlisted violations remaining`);
process.exit(failed ? 1 : 0);
