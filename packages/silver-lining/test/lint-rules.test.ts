import { Linter } from "eslint";
import tseslint from "typescript-eslint";
import { describe, expect, it } from "vitest";
// @ts-expect-error plain .mjs plugin without types
import silverLining from "../eslint/index.mjs";
import { cssViolations } from "../scripts/css-rules.ts";
import { readFileSync } from "node:fs";
import { ruleKey, violationFailures } from "../scripts/ratchet.ts";

const linter = new Linter();
const config = [
  {
    files: ["**/*.tsx"],
    languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } },
    plugins: { "silver-lining": silverLining },
    rules: {
      "silver-lining/no-raw-color": "error" as const,
      "silver-lining/no-offscale-font": "error" as const,
      "silver-lining/no-palette-color": "error" as const,
    },
  },
];
const lint = (className: string) =>
  linter.verify(`export const x = <div className="${className}" />;`, config, "fixture.tsx").map((m) => m.message);

describe("design lint rules: className fixtures", () => {
  it.each([
    "bg-red-600",
    "text-white",
    "bg-black/50",
    "bg-[#fff]",
    "text-[13px]",
    "text-[11px]",
    "hover:bg-blue-500/20",
    "border-slate-700",
    "ring-offset-gray-900",
    "bg-[oklch(0.5_0.1_200)]",
    "shadow-[0_8px_28px_rgba(0,0,0,0.5)]",
    "text-lg",
    "!bg-red-500",
    "md:bg-red-500",
    "group-hover:text-white",
    "text-[0.8125rem]",
    "text-[length:14px]",
    "bg-[color:oklch(0.5_0.1_200)]",
    "drop-shadow-red-500",
    "inset-ring-red-500",
    "shadow-lg",
    "bg-[red]",
    "text-[color:red]",
    "shadow-[0_1px_2px_black]",
  ])("flags %s", (cls) => {
    expect(lint(cls).length).toBeGreaterThan(0);
  });

  it.each([
    "bg-surface-2",
    "text-ink-muted",
    "border-lining",
    "bg-neutral",
    "bg-neutral-soft",
    "text-neutral",
    "text-micro",
    "text-xs",
    "text-body",
    "text-sm",
    "text-title",
    "text-headline",
    "text-2xl",
    "text-[length:var(--x)]",
    "bg-[var(--sl-canvas)]",
    "shadow-glass shadow-lift shadow-overlay shadow-tooltip",
    "shadow-[var(--shadow-x)]",
    "shadow-[var(--sl-shadow-glass)]",
    "border-[1.5px]",
    "bg-transparent",
    "-mt-2",
    "bg-white-ish",
    "group-hover:bg-surface-2",
    "rounded-sm duration-(--duration-base) ease-standard",
  ])("passes %s", (cls) => {
    expect(lint(cls)).toEqual([]);
  });

  it("flags palette classes inside template literals and cn() calls", () => {
    const code = "export const x = [cn('p-2', on && 'bg-red-500'), `text-white ${y}`];";
    expect(linter.verify(code, config, "fixture.tsx")).toHaveLength(2);
  });

  it("counts a shadow with a raw colour once", () => {
    expect(lint("shadow-[0_8px_28px_rgba(0,0,0,0.5)]")).toHaveLength(1);
  });

  it("does not double count a raw hex", () => {
    expect(lint("bg-[#fff]")).toHaveLength(1);
  });
});

describe("zero tolerance", () => {
  it("passes with no violations", () => {
    expect(violationFailures(new Map())).toEqual([]);
    expect(violationFailures(new Map([["a.tsx", 0]]))).toEqual([]);
  });
  it("fails on a single violation", () => {
    expect(violationFailures(new Map([["a.tsx", 1]]))).toHaveLength(1);
  });
  it("fails per rule key, so one clean rule never hides another", () => {
    const counts = new Map([["a.tsx#focus-visible", 0], ["a.tsx#motion-budget", 1]]);
    expect(violationFailures(counts).map((f) => f.file)).toEqual(["a.tsx#motion-budget"]);
  });
  it("lint-design.ts reads no allowlist file", () => {
    const src = readFileSync(new URL("../scripts/lint-design.ts", import.meta.url), "utf8");
    expect(src).not.toMatch(/allowlist/i);
    expect(src).not.toMatch(/--update|--seed/);
  });
});

describe("report keys", () => {
  it("keeps the per-file key for the three token rules", () => {
    expect(ruleKey("a.tsx", "silver-lining/no-raw-color")).toBe("a.tsx");
    expect(ruleKey("a.tsx", "silver-lining/no-palette-color")).toBe("a.tsx");
  });
  it("reports each Design v1 rule on its own", () => {
    expect(ruleKey("a.tsx", "silver-lining/async-states")).toBe("a.tsx#async-states");
    expect(ruleKey("a.css", "css/motion-budget")).toBe("a.css#css/motion-budget");
  });
});

const RULES = [
  "no-nested-card",
  "no-overlay-shadow",
  "no-gradient-glass",
  "no-banned-font",
  "numeric-tabular",
  "async-states",
  "focus-visible",
  "motion-budget",
  "kit-controls-only",
] as const;

function run(rule: (typeof RULES)[number], code: string): string[] {
  const cfg = [
    {
      files: ["**/*.tsx"],
      languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } },
      plugins: { "silver-lining": silverLining },
      rules: { [`silver-lining/${rule}`]: "error" as const },
    },
  ];
  return linter.verify(code, cfg, "fixture.tsx").map((m) => m.message);
}

const jsx = (body: string) => `export const X = () => (${body});`;

// Every rule: at least one invalid fixture that fails and one valid fixture that passes.
const FIXTURES: Record<(typeof RULES)[number], { invalid: string[]; valid: string[] }> = {
  "no-nested-card": {
    invalid: [
      jsx(`<div className="rounded-lg border p-3"><div className="rounded-md border p-2">x</div></div>`),
      jsx(`<Section title="a" className="rounded-lg border"><Section title="b" className="rounded-lg border" /></Section>`),
      jsx(`<Card><Card>x</Card></Card>`),
    ],
    valid: [
      jsx(`<ul className="divide-y divide-lining-faint"><li className="py-2">a</li><li className="py-2">b</li></ul>`),
      jsx(`<Section title="a"><Section title="b" /></Section>`),
      jsx(`<div className="rounded-lg border p-3"><button className="rounded-sm border px-2">go</button></div>`),
      jsx(`<div className="sl-bezel-deco" />`),
    ],
  },
  "no-overlay-shadow": {
    invalid: [
      jsx(`<div className="rounded-lg shadow-sm" />`),
      jsx(`<div className="shadow-overlay" />`),
      jsx(`<Row className="shadow-glass" />`),
      jsx(`<Section className="shadow-lift" />`),
      jsx(`<BoardCard className="shadow-overlay" />`),
      jsx(`<div role="dialog" className="shadow-lg" />`),
      jsx(`<div role="dialog" className="shadow-[0_4px_20px_black]" />`),
      jsx(`<div role="dialog" className="shadow-md" />`),
      jsx(`<div style={{ boxShadow: "0 1px 2px black" }} />`),
      jsx(`<div style={{ boxShadow: "var(--shadow-overlay)" }} />`),
      jsx(`<div role="dialog" style={{ boxShadow: "var(--shadow-overlay), 0 0 24px red" }} />`),
    ],
    valid: [
      jsx(`<div role="dialog" className="shadow-overlay" />`),
      jsx(`<div role="dialog" className="shadow-glass" />`),
      jsx(`<div className="absolute z-20 shadow-tooltip" />`),
      jsx(`<div className="sticky top-0 shadow-lift" />`),
      jsx(`<div className="sl-glass-chrome shadow-overlay" />`),
      jsx(`<div className="sl-bezel-deco shadow-[var(--sl-shadow-glass)]" />`),
      jsx(`<DragOverlay><div className="rounded-lg shadow-glass" /></DragOverlay>`),
      jsx(`<div role="dialog" style={{ boxShadow: "var(--sl-shadow-overlay), inset 0 1px 0 var(--sl-specular-top)" }} />`),
      jsx(`<div className="sticky top-0" style={{ boxShadow: "var(--sl-shadow-glass)" }} />`),
      jsx(`<div className="border-t border-lining-faint shadow-none" />`),
    ],
  },
  "no-gradient-glass": {
    invalid: [
      jsx(`<div className="bg-gradient-to-r from-accent to-urgent" />`),
      jsx(`<div className="bg-gradient-to-r from-amber-500 to-orange-500" />`),
      jsx(`<div className="bg-linear-to-b" />`),
      jsx(`<div className="backdrop-blur-md" />`),
      jsx(`<div style={{ backdropFilter: "blur(8px)" }} />`),
      jsx(`<div style={{ background: "linear-gradient(red, blue)" }} />`),
      jsx(`<div style={{ backgroundImage: "linear-gradient(red, blue)" }} />`),
      jsx(`<Row className="sl-glass-chrome" />`),
      jsx(`<Table className="sl-glass-overlay" />`),
      jsx(`<BoardCard className="sl-glass-popover" />`),
    ],
    valid: [
      jsx(`<div className="bg-surface-2 border border-lining" />`),
      jsx(`<div className="to-do from-here" />`),
      jsx(`<div className="sl-glass-chrome sl-glass-overlay sl-glass-popover sl-bezel-deco sl-sheen-gold sl-ambient-bloom" />`),
      jsx(`<div className="backdrop-filter-none" style={{ backdropFilter: "none" }} />`),
      jsx(`<div style={{ backdropFilter: "blur(var(--sl-blur-chrome)) saturate(1.4)" }} />`),
      jsx(`<div style={{ backgroundImage: "var(--sl-sheen-gold)" }} />`),
      jsx(`<div style={{ background: "var(--sl-ambient-bloom)" }} />`),
    ],
  },
  "no-banned-font": {
    invalid: [
      jsx(`<div className="font-['Inter']" />`),
      jsx(`<div className="font-['Geist']" />`),
      jsx(`<div style={{ fontFamily: "Roboto, sans-serif" }} />`),
      jsx(`<div style={{ fontFamily: "Geist, sans-serif" }} />`),
      `import { Inter } from "next/font/google";`,
      `import { Geist } from "next/font/google";`,
      `import "@fontsource/inter/400.css";`,
      `import "@fontsource-variable/geist";`,
      jsx("<div style={{ fontFamily: `Roboto, sans-serif` }} />"),
    ],
    valid: [
      jsx(`<div className="font-display font-mono" />`),
      jsx(`<div style={{ fontFamily: "Syne Variable" }} />`),
      jsx(`<div style={{ fontFamily: "var(--font-sans)" }} />`),
      jsx(`<div style={{ fontFamily: "Atkinson Hyperlegible Next" }} />`),
      `import "@fontsource-variable/syne";`,
      `import "@fontsource-variable/plus-jakarta-sans";`,
      `import "@fontsource-variable/jetbrains-mono";`,
      `import "@fontsource/atkinson-hyperlegible-next/400.css";`,
    ],
  },
  "numeric-tabular": {
    invalid: [
      jsx(`<span><RelativeTime iso={t} /></span>`),
      jsx(`<span>{n.toLocaleString()}</span>`),
      jsx(`<td>{formatBytes(size)}</td>`),
    ],
    valid: [
      jsx(`<span className="tabular-nums"><RelativeTime iso={t} /></span>`),
      jsx(`<Table columns={cols} rows={rows}><span>{n.toLocaleString()}</span></Table>`),
      jsx(`<div className="tabular-nums"><b>{formatBytes(size)}</b></div>`),
    ],
  },
  "async-states": {
    invalid: [
      // loading.tsx and error.tsx may exist: the component still owns its empty state
      `export function Feed() { useEffect(() => { fetch("/api/events"); }, []); return <ul />; }`,
      `export function List() { const q = useQuery(key); return <Skeleton />; }`,
    ],
    valid: [
      `export function Feed() { useEffect(() => { fetch("/api/events"); }, []); return rows.length ? <ul /> : <EmptyState title="t" reason="r" />; }`,
      `export function Save() { const go = () => fetch("/api/x", { method: "POST" }); return <Button onClick={go}>save</Button>; }`,
      `export function Plain() { return <p>static</p>; }`,
    ],
  },
  "focus-visible": {
    invalid: [
      jsx(`<button className="outline-none">x</button>`),
      jsx(`<a className="focus:outline-none" href="/">x</a>`),
      jsx(`<input className="focus:ring-2" />`),
      jsx(`<div onClick={go}>x</div>`),
      jsx(`<button className="outline-none focus-visible:bg-surface-2">x</button>`),
      jsx(`<button className="outline-none focus-visible:outline-none">x</button>`),
      jsx(`<button className="outline-none focus-visible:outline-offset-2">x</button>`),
      jsx(`<div role="button" onClick={go}>x</div>`),
    ],
    valid: [
      jsx(`<button className="outline-none focus-visible:outline-2 focus-visible:outline-accent">x</button>`),
      jsx(`<input className="border focus-visible:ring-2" />`),
      jsx(`<div role="button" tabIndex={0} onClick={go}>x</div>`),
    ],
  },
  "motion-budget": {
    invalid: [
      jsx(`<div className="transition duration-300" />`),
      jsx(`<div className="duration-500" />`),
      jsx(`<div className="duration-[200ms]" />`),
      jsx(`<div className="duration-(--duration-bogus)" />`),
      jsx(`<div className="duration-150 ease-in-out" />`),
      jsx(`<div className="ease-linear" />`),
      jsx(`<div className="animate-bounce" />`),
      jsx(`<div style={{ transitionDuration: "400ms" }} />`),
      jsx(`<motion.div transition={{ type: "spring" }} />`),
      jsx(`<motion.div transition={{ stiffness: 200 }} />`),
    ],
    valid: [
      jsx(`<div className="transition-colors duration-150 ease-standard" />`),
      jsx(`<div className="duration-120 duration-180 duration-240 duration-0" />`),
      jsx(`<div className="duration-0" />`),
      jsx(`<div className="duration-(--duration-fast) ease-standard motion-reduce:transition-none" />`),
      jsx(`<div className="duration-(--duration-base) ease-standard motion-reduce:transition-none" />`),
      jsx(`<div className="duration-(--sl-duration-sheet)" />`),
      jsx(`<div style={{ transitionDuration: "120ms", transitionTimingFunction: "var(--ease-standard)" }} />`),
      jsx(`<div style={{ transitionDuration: "240ms", transitionTimingFunction: "var(--ease-standard)" }} />`),
    ],
  },
  "kit-controls-only": {
    invalid: [
      jsx(`<button onClick={go}>x</button>`),
      jsx(`<input type="text" />`),
      jsx(`<select><option>a</option></select>`),
      jsx(`<textarea />`),
      `import { Button } from "@tallyline/silver-lining/src/react/button";`,
    ],
    valid: [
      jsx(`<Button onClick={go}>x</Button>`),
      jsx(`<button data-sl-control="button">x</button>`),
      jsx(`<label data-sl-control="checkbox"><span><input type="checkbox" /></span></label>`),
      jsx(`<input type="hidden" name="csrf" />`),
      `import { Button } from "@tallyline/silver-lining/react";`,
    ],
  },
};

describe.each(RULES)("silver-lining/%s", (rule) => {
  it.each(FIXTURES[rule].invalid)("fails the invalid fixture %#", (code) => {
    expect(run(rule, code).length).toBeGreaterThan(0);
  });
  it.each(FIXTURES[rule].valid)("passes the valid fixture %#", (code) => {
    expect(run(rule, code)).toEqual([]);
  });
});

describe("async-states fixtures with route files", () => {
  it("fails a fetching component even when loading.tsx and error.tsx supply the other two states", () => {
    const code = `export function Panel() { useEffect(() => { fetch("/api/p").then(set); }, []); if (!data) return null; return data.map((r) => <Row key={r.id} {...r} />); }`;
    expect(run("async-states", code)).toHaveLength(1);
  });
});

describe("css rules", () => {
  const rules = (css: string) => cssViolations(css).map((v) => v.rule);
  it.each([
    ["banned-font", "body { font-family: Inter, sans-serif; }", "css/banned-font"],
    ["banned Geist font", "body { font-family: Geist, sans-serif; }", "css/banned-font"],
    ["slow duration", "a { transition: color 300ms var(--ease-standard); }", "css/motion-budget"],
    ["stock easing", "a { transition: color 150ms ease-in-out; }", "css/motion-budget"],
    ["other curve", "a { transition-timing-function: cubic-bezier(0.4, 0, 0.2, 1); }", "css/motion-budget"],
    ["outline none", "a:focus { outline: none; }", "css/outline-removed"],
    ["content shadow", ".panel { box-shadow: 0 1px 3px var(--sl-scrim); }", "css/overlay-shadow"],
    ["raw shadow on overlay", ".dialog-frame { box-shadow: 0 8px 28px var(--sl-scrim); }", "css/overlay-shadow"],
    ["gradient", ".hero { background: linear-gradient(red, blue); }", "css/gradient-glass"],
    ["raw bezel gradient", ".sl-bezel-deco::after { background: linear-gradient(red, blue); }", "css/gradient-glass"],
    ["glass", ".card { backdrop-filter: blur(8px); }", "css/gradient-glass"],
    ["raw glass on token host", ".sl-glass-chrome { backdrop-filter: blur(8px); }", "css/gradient-glass"],
    ["token blur on content", ".card { backdrop-filter: blur(var(--sl-blur-chrome)); }", "css/gradient-glass"],
    ["motion for users who allow it", "@media (prefers-reduced-motion: no-preference) { a { transition-duration: 500ms; } }", "css/motion-budget"],
    ["outline colour is not a replacement", "a:focus-visible { outline: none; outline-color: var(--color-accent); }", "css/outline-removed"],
  ])("fails %s", (_name, css, rule) => {
    expect(rules(css)).toContain(rule);
  });
  it.each([
    "body { font-family: var(--font-sans); }",
    "a { transition: color var(--duration-fast) var(--ease-standard); }",
    "a { transition: color 150ms cubic-bezier(0.2, 0, 0, 1); }",
    "a:focus:not(:focus-visible) { outline: none; }",
    "a:focus-visible { outline: none; box-shadow: 0 0 0 2px var(--color-accent); }",
    "a:focus-visible { box-shadow: 0 0 0 2px var(--color-accent), inset 0 0 0 1px var(--color-accent); }",
    ".menu { box-shadow: var(--shadow-overlay); }",
    ".dialog-frame { box-shadow: var(--sl-shadow-overlay); }",
    ".sl-glass-chrome { backdrop-filter: blur(var(--sl-blur-chrome)) saturate(1.4); }",
    ".sl-glass-overlay { box-shadow: inset 0 1px 0 var(--sl-specular-top), var(--sl-shadow-glass); }",
    ".sl-bezel-deco::after { background: linear-gradient(var(--sl-gold-hairline), var(--sl-gold-hairline)) top left / 12px 1px no-repeat; }",
    ".sl-sheen-gold { background-image: var(--sl-sheen-gold); }",
    ".sl-ambient-bloom { background-image: var(--sl-ambient-bloom); }",
    "a { transition: color 240ms cubic-bezier(0.2, 0, 0, 1); }",
    "@media (prefers-reduced-motion: reduce) { * { animation-duration: 0.01ms; transition-duration: 0.01ms; } }",
  ])("passes %s", (css) => {
    expect(rules(css)).toEqual([]);
  });
});
