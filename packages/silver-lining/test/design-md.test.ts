import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { deltaE } from "../src/color.ts";
import { THEME_INPUTS, buildThemes } from "../src/themes.ts";
import { buildCss, buildJson, buildTs } from "../src/emit.ts";
import { MOTION, MOTION_DURATIONS, MOTION_EASING_CSS } from "../src/motion.ts";

const root = (p: string) => new URL(`../${p}`, import.meta.url);
const designMd = readFileSync(new URL("../../../DESIGN.md", import.meta.url), "utf8");
const front = designMd.split("\n---\n")[0]!;
const designColors = new Map<string, string>();
for (const m of front.matchAll(/^ {2}([a-z0-9-]+): "(#[0-9a-f]{6})"$/gm)) designColors.set(m[1]!, m[2]!);

describe("DESIGN.md stays in sync with the generator (within deltaE 2)", () => {
  const themes = buildThemes();
  const light: Record<string, string> = {
    "light-canvas": "canvas",
    "light-surface-1": "surface-1",
    "light-surface-2": "surface-2",
    "light-surface-3": "surface-3",
    "light-surface-4": "surface-4",
    "light-ink": "ink",
    "light-ink-muted": "ink-muted",
    "light-ink-subtle": "ink-subtle",
    "light-lining-faint": "lining-faint",
    "light-lining": "lining",
    "light-lining-strong": "lining-strong",
    "light-lining-bright": "lining-bright",
    "light-accent": "accent",
    "light-accent-hover": "accent-hover",
  };
  it("dark values", () => {
    let n = 0;
    for (const [k, v] of designColors) {
      if (k.startsWith("light-") || !(k in themes.dark)) continue;
      n++;
      expect(deltaE(v, themes.dark[k as keyof typeof themes.dark]), k).toBeLessThanOrEqual(2);
    }
    expect(n).toBeGreaterThan(20);
  });
  it("light values", () => {
    for (const [k, t] of Object.entries(light)) {
      const v = designColors.get(k);
      expect(v, k).toBeDefined();
      expect(deltaE(v!, themes.light[t as keyof typeof themes.light]), k).toBeLessThanOrEqual(2);
    }
  });
  it("dark input matches the spec defaults", () => {
    expect(THEME_INPUTS.dark.contrast).toBe(30);
    expect(THEME_INPUTS.dark.base).toEqual({ l: 0.145, c: 0.008, h: 78 });
    expect(THEME_INPUTS.light.base).toEqual({ l: 0.964, c: 0.012, h: 82 });
    expect(THEME_INPUTS["hc-dark"].contrast).toBe(70);
    expect(THEME_INPUTS["hc-dark"].base).toEqual({ l: 0.13, c: 0.006, h: 78 });
  });
});

describe("checked-in outputs are current", () => {
  it("silver-lining.css, tokens.json, tokens.generated.ts match the generator", () => {
    expect(readFileSync(root("silver-lining.css"), "utf8")).toBe(buildCss());
    expect(readFileSync(root("tokens.json"), "utf8")).toBe(buildJson());
    expect(readFileSync(root("src/tokens.generated.ts"), "utf8")).toBe(buildTs());
  });
});

describe("DESIGN.md is the v2 Art Deco contract", () => {
  const motionBlock = /^motion:\n((?: {2}.+\n)+)/m.exec(front + "\n")?.[1] ?? "";
  const motionValues = new Map<string, string>();
  for (const m of motionBlock.matchAll(/^ {2}([a-z-]+): "?([^"\n]+)"?$/gm)) motionValues.set(m[1]!, m[2]!);

  it("declares the released v2 version", () => {
    expect(front).toMatch(/^version: 2\.0\.0$/m);
  });

  it("motion front matter equals the generated motion tokens", () => {
    for (const n of MOTION_DURATIONS) expect(motionValues.get(`duration-${n}`), n).toBe(`${MOTION.duration[n]}ms`);
    expect(motionValues.get("pulse")).toBe(`${MOTION.pulse}ms`);
    expect(motionValues.get("ease-standard")).toBe(MOTION_EASING_CSS);
    expect([...motionValues.keys()].sort()).toEqual(
      [...MOTION_DURATIONS.map((n) => `duration-${n}`), "ease-standard", "pulse", "reduced"].sort(),
    );
  });

  it("keeps no spring guidance, no old motion tokens and no unfinished sections", () => {
    expect(designMd).not.toMatch(/duration-overlay|\{motion\.ease-out\}|cubic-bezier\(0\.16/);
    expect(designMd).not.toMatch(/\bTBD\b|\bTODO\b/);
  });

  it("has every contract section", () => {
    for (const h of [
      "Information Architecture",
      "The Follow Screen",
      "Control Kit",
      "States",
      "Motion",
      "iOS Mapping",
      "Enforcement Map",
    ]) {
      expect(designMd, h).toMatch(new RegExp(`^## ${h}$`, "m"));
    }
  });

  it("names the deep-link shape, the 44 pt rule and the bundled fonts", () => {
    expect(designMd).toContain("/projects/:id?sel=");
    expect(designMd).toContain("?run=<sessionId>");
    expect(designMd).toMatch(/44 x 44 pt/);
    expect(designMd).toContain("Syne Variable");
    expect(designMd).toContain("Plus Jakarta Sans Variable");
    expect(designMd).toContain("JetBrains Mono Variable");
    expect(designMd).toContain("Atkinson Hyperlegible Next");
    expect(designMd).toContain("Commit Mono");
    expect(designMd).toMatch(/Art Deco Gold/);
  });
});

describe("DESIGN.md version matches the design changelog", () => {
  const version = /^version:\s*(\S+)\s*$/m.exec(front)?.[1];
  const changelog = readFileSync(new URL("../../../docs/design/CHANGELOG.md", import.meta.url), "utf8");
  const latest = /^## (\S+)/m.exec(changelog)?.[1];

  it("is a semver version", () => {
    expect(version).toMatch(/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/);
  });

  it("equals the latest heading in docs/design/CHANGELOG.md", () => {
    expect(latest, "add a heading for the new version at the top of docs/design/CHANGELOG.md").toBe(version);
  });
});
