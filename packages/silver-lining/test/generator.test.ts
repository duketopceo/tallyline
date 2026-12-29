import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { clamp, contrastRatio, deltaE, hexToOklch } from "../src/color.ts";
import {
  DARK_INK_CEILING,
  MATERIAL_TOKEN_NAMES,
  MAX_INK_L,
  MIN_DARK_CANVAS_L,
  SURFACE_NAMES,
  contrastPairs,
  generateTheme,
  materialTokens,
} from "../src/generator.ts";
import { THEME_IDS, THEME_INPUTS, buildThemes } from "../src/themes.ts";
import { buildCss, buildJson, buildSwift, buildThemeCss } from "../src/emit.ts";
import { GENERATED_FILES, driftedFiles } from "../src/parity.ts";
import { FONT_SCALE_PX, RADIUS, SPACING, SPACING_BASE_PX, TYPE } from "../src/scale.ts";
import { MOTION, MOTION_DURATIONS, MOTION_EASING_CSS, MOTION_MAX_MS, MOTION_MIN_MS } from "../src/motion.ts";
import type { Mode } from "../src/generator.ts";

const wild = fc.oneof(
  fc.double({ min: -2, max: 3, noNaN: false }),
  fc.constantFrom(0, 1, 0.5, Infinity, -Infinity, NaN),
);
const oklch = fc.record({
  l: fc.double({ min: 0, max: 1, noNaN: true }),
  c: fc.double({ min: 0, max: 0.4, noNaN: true }),
  h: fc.double({ min: 0, max: 360, noNaN: true }),
});
const wildOklch = fc.record({ l: wild, c: wild, h: wild });
const modes = fc.constantFrom<Mode>("dark", "light");

function inputs(mode: Mode) {
  const status = THEME_INPUTS[mode === "dark" ? "dark" : "light"].status;
  return { mode, status };
}

describe("generateTheme (property-based, section 3 floors hold for any input)", () => {
  it("every text x surface pair meets its floor and the dark ink ceiling", () => {
    fc.assert(
      fc.property(
        modes,
        fc.oneof(oklch, wildOklch),
        fc.oneof(oklch, wildOklch),
        fc.oneof(fc.integer({ min: 0, max: 100 }), wild),
        (mode, base, accent, contrast) => {
          const t = generateTheme({ ...inputs(mode), base, accent, contrast });
          const bad = contrastPairs(t, mode).filter((p) => !p.ok);
          expect(bad.map((p) => `${p.fg}/${p.bg}=${p.ratio.toFixed(2)}`)).toEqual([]);
        },
      ),
      { numRuns: 400 },
    );
  });

  it("never emits pure black canvas or pure white text; respects L bounds", () => {
    fc.assert(
      fc.property(modes, oklch, oklch, fc.integer({ min: 0, max: 100 }), (mode, base, accent, contrast) => {
        const t = generateTheme({ ...inputs(mode), base, accent, contrast });
        expect(t.canvas).not.toBe("#000000");
        for (const k of ["ink", "ink-muted", "ink-subtle", "ink-tertiary"] as const) {
          expect(t[k]).not.toBe("#ffffff");
        }
        if (mode === "dark") {
          expect(hexToOklch(t.canvas).l).toBeGreaterThanOrEqual(MIN_DARK_CANVAS_L - 0.006);
          expect(hexToOklch(t.ink).l).toBeLessThanOrEqual(MAX_INK_L + 0.003);
          for (const s of SURFACE_NAMES) expect(hexToOklch(t[s]).l).toBeLessThan(0.3);
        }
      }),
      { numRuns: 300 },
    );
  });

  it("dark surface ladder steps stay within +0.025..+0.047 L", () => {
    fc.assert(
      fc.property(oklch, oklch, fc.integer({ min: 0, max: 100 }), (base, accent, contrast) => {
        const t = generateTheme({ ...inputs("dark"), base, accent, contrast });
        const ls = SURFACE_NAMES.map((s) => hexToOklch(t[s]).l);
        for (let i = 1; i < ls.length; i++) {
          const d = ls[i]! - ls[i - 1]!;
          expect(d).toBeGreaterThan(0.025);
          expect(d).toBeLessThan(0.047);
        }
      }),
      { numRuns: 300 },
    );
  });

  it("text steps keep their order (ink > muted > subtle > tertiary) on the worst surface", () => {
    fc.assert(
      fc.property(modes, oklch, oklch, fc.integer({ min: 0, max: 100 }), (mode, base, accent, contrast) => {
        const t = generateTheme({ ...inputs(mode), base, accent, contrast });
        const r = (k: "ink" | "ink-muted" | "ink-subtle" | "ink-tertiary") =>
          contrastRatio(t[k], t["surface-4"]);
        expect(r("ink")).toBeGreaterThan(r("ink-muted"));
        expect(r("ink-muted")).toBeGreaterThan(r("ink-subtle"));
        expect(r("ink-subtle")).toBeGreaterThanOrEqual(r("ink-tertiary"));
      }),
      { numRuns: 200 },
    );
  });

  it("is deterministic", () => {
    const a = generateTheme(THEME_INPUTS.dark);
    expect(generateTheme(THEME_INPUTS.dark)).toEqual(a);
  });
});

describe("shipped themes", () => {
  const themes = buildThemes();
  it.each(THEME_IDS)("%s passes every opaque, glass and wash pair", (id) => {
    const mats = materialTokens(THEME_INPUTS[id], themes[id]);
    const all = contrastPairs(themes[id], THEME_INPUTS[id].mode, mats);
    expect(all.filter((p) => !p.ok)).toEqual([]);
    const opaque = all.filter((p) => SURFACE_NAMES.includes(p.bg as never));
    expect(opaque).toHaveLength(60);
    expect(all.some((p) => p.bg === "accent" && p.fg === "on-accent")).toBe(true);
    expect(all.some((p) => p.bg.startsWith("glass-chrome@"))).toBe(true);
    expect(all.some((p) => p.bg.startsWith("glass-overlay@"))).toBe(true);
  });

  it.each(THEME_IDS)("%s separates attention copper from gold by at least 35°", (id) => {
    const gold = hexToOklch(themes[id].accent).h;
    const copper = hexToOklch(themes[id]["status-attention"]).h;
    const raw = Math.abs(gold - copper);
    expect(Math.min(raw, 360 - raw)).toBeGreaterThanOrEqual(35);
  });

  it.each(THEME_IDS)("%s emits material tokens with required opacity floors", (id) => {
    const mats = materialTokens(THEME_INPUTS[id], themes[id]);
    expect(Object.keys(mats).sort()).toEqual([...MATERIAL_TOKEN_NAMES].sort());
    expect(mats["blur-chrome"]).toBe("16px");
    expect(mats["blur-overlay"]).toBe("24px");
    expect(mats["duration-sheet"]).toBe("240ms");
    const alpha = (v: string) => Number(/rgba\([^,]+,[^,]+,[^,]+,([0-9.]+)\)/.exec(v)?.[1]);
    const hc = id === "hc-dark";
    expect(alpha(mats["glass-chrome"])).toBeGreaterThanOrEqual(hc ? 0.96 : 0.82);
    expect(alpha(mats["glass-overlay"])).toBeGreaterThanOrEqual(hc ? 0.96 : 0.88);
    expect(mats["shadow-glass"]).toMatch(/var\(--sl-shadow|rgba|px/);
    expect(mats["gold-hairline"]).toContain("rgba(");
  });

  it("handles mid-luminance gold accent dead-zones without stalling on-accent", () => {
    fc.assert(
      fc.property(
        modes,
        fc.double({ min: 0.5, max: 0.8, noNaN: true }),
        fc.double({ min: 0, max: 0.18, noNaN: true }),
        fc.double({ min: 65, max: 100, noNaN: true }),
        fc.integer({ min: 0, max: 100 }),
        (mode, l, c, h, contrast) => {
          const t = generateTheme({
            ...inputs(mode),
            base: THEME_INPUTS[mode === "dark" ? "dark" : "light"].base,
            accent: { l, c, h },
            contrast,
          });
          expect(contrastRatio(t["on-accent"], t.accent)).toBeGreaterThanOrEqual(4.5);
          expect(contrastPairs(t, mode).every((p) => p.ok)).toBe(true);
        },
      ),
      { numRuns: 400 },
    );
  });

  it("dark ink stays under the 16:1 ceiling on the canvas", () => {
    for (const id of ["dark", "hc-dark"] as const) {
      expect(contrastRatio(themes[id].ink, themes[id].canvas)).toBeLessThanOrEqual(DARK_INK_CEILING);
    }
  });

  it("clamp helper tolerates NaN", () => {
    expect(clamp(NaN, 1, 2)).toBe(1);
  });
});

import {
  DEFAULT_APPEARANCE,
  generateCustom,
  parseAppearance,
  serializeAppearance,
  DEFAULT_CUSTOM,
  customInput,
} from "../src/appearance.ts";

describe("appearance cookie", () => {
  it("defaults to system and round-trips every choice", () => {
    expect(parseAppearance(undefined)).toEqual(DEFAULT_APPEARANCE);
    expect(DEFAULT_APPEARANCE.theme).toBe("system");
    for (const theme of ["system", "dark", "light", "hc-dark"] as const) {
      expect(parseAppearance(serializeAppearance({ theme }))).toEqual({ theme });
    }
    const a = { theme: "custom", custom: DEFAULT_CUSTOM } as const;
    expect(parseAppearance(serializeAppearance(a))).toEqual(a);
  });

  it("rejects garbage and clamps hostile custom values", () => {
    expect(parseAppearance("custom~x")).toEqual(DEFAULT_APPEARANCE);
    expect(parseAppearance("nope")).toEqual(DEFAULT_APPEARANCE);
    const p = parseAppearance("custom~9~9~9999~9~9~9999~999");
    expect(p.theme).toBe("custom");
    if (p.theme === "custom") {
      const { mode, tokens: t } = generateCustom(p.custom);
      expect(contrastPairs(t, mode).every((x) => x.ok)).toBe(true);
    }
  });
});

describe("art deco gold palette (web rewrite)", () => {
  const themes = buildThemes();
  const swatch = {
    dark: {
      canvas: "#0a0806",
      "surface-1": "#110e0a",
      "surface-2": "#19150e",
      "surface-3": "#221c13",
      "lining-faint": "#27231d",
      ink: "#e6e4e0",
      accent: "#dfb856",
      "on-accent": "#0b0906",
    },
    light: {
      canvas: "#f7f5f0",
      "surface-1": "#ffffff",
      "surface-2": "#f4f1ec",
      "surface-3": "#f1eee9",
      "lining-faint": "#e1d9cd",
      ink: "#25231e",
      accent: "#876002",
      "on-accent": "#f8f5ee",
    },
    "hc-dark": {
      canvas: "#080706",
      accent: "#f2cf6d",
      "on-accent": "#0a0907",
    },
  } as const;
  const TOLERANCE = 2;

  for (const id of THEME_IDS) {
    it(`${id} surfaces, line, ink and gold accents match the Art Deco swatches`, () => {
      for (const [k, hex] of Object.entries(swatch[id])) {
        const got = themes[id][k as keyof (typeof themes)[typeof id]];
        expect(deltaE(hex, got), `${id} ${k} ${got}`).toBeLessThanOrEqual(TOLERANCE);
      }
    });
  }

  it("uses a low-chroma warm tint in surfaces, linings and ink in dark, light or hc-dark", () => {
    const neutral = [
      ...SURFACE_NAMES,
      "lining-faint",
      "lining",
      "lining-strong",
      "lining-bright",
      "control",
      "ink",
      "ink-muted",
      "ink-subtle",
      "ink-tertiary",
      "ink-disabled",
    ] as const;
    for (const id of THEME_IDS) {
      for (const k of neutral) {
        const { c, h } = hexToOklch(themes[id][k]);
        expect(c, `${id} ${k} ${themes[id][k]}`).toBeLessThanOrEqual(0.025);
        if (c >= 0.003) {
          expect(h, `${id} ${k} ${themes[id][k]}`).toBeGreaterThan(40);
          expect(h, `${id} ${k} ${themes[id][k]}`).toBeLessThan(110);
        }
      }
    }
  });

  it("keeps dark canvas lightness at or above the floor and no pure white or black", () => {
    for (const id of ["dark", "hc-dark"] as const) {
      expect(hexToOklch(themes[id].canvas).l).toBeGreaterThanOrEqual(MIN_DARK_CANVAS_L - 0.006);
      expect(themes[id].canvas).not.toBe("#000000");
      expect(themes[id].ink).not.toBe("#ffffff");
    }
  });

  it("keeps gold as the only chromatic accent and attention as copper-tangerine", () => {
    expect(themes.dark.accent).toBe("#dfb856");
    expect(themes.light.accent).toBe("#876002");
    expect(themes["hc-dark"].accent).toBe("#f2cf6d");
    for (const id of THEME_IDS) {
      expect(themes[id]["status-attention"]).not.toBe(themes[id].accent);
    }
  });

  it("still tints surfaces, linings and ink for a deliberately tinted custom base", () => {
    for (const mode of ["dark", "light"] as const) {
      const base = { l: mode === "dark" ? 0.16 : 0.97, c: 0.03, h: 255 };
      const t = generateTheme({ ...THEME_INPUTS[mode], base });
      for (const k of ["surface-3", "lining", "ink-muted"] as const) {
        expect(hexToOklch(t[k]).c, `${mode} ${k} ${t[k]}`).toBeGreaterThan(0.004);
      }
    }
  });

  it("makes the default custom theme follow the gold dark inputs", () => {
    expect(DEFAULT_CUSTOM.base).toEqual(THEME_INPUTS.dark.base);
    const { tokens: t, materials } = generateCustom(DEFAULT_CUSTOM);
    expect(t.canvas).toBe(themes.dark.canvas);
    expect(t.accent).toBe(themes.dark.accent);
    expect(materials["gold-hairline"]).toBe(materialTokens(THEME_INPUTS.dark, themes.dark)["gold-hairline"]);
  });

  it("parses a legacy Dispatch custom cookie and harmonizes materials to its hue", () => {
    const p = parseAppearance("custom~0.16~0.006~65~0.68~0.15~245~30");
    expect(p.theme).toBe("custom");
    if (p.theme === "custom") {
      const g = generateCustom(p.custom);
      expect(g.materials["glass-chrome"]).toContain("rgba(");
      expect(g.materials["gold-hairline"]).toMatch(/rgba\(\d+,\d+,\d+,/);
      const custom = materialTokens(customInput(p.custom), g.tokens);
      expect(g.materials).toEqual(custom);
      const defaultHairline = materialTokens(THEME_INPUTS.dark, themes.dark)["gold-hairline"];
      expect(g.materials["gold-hairline"]).not.toBe(defaultHairline);
    }
  });
});

describe("motion tokens (DESIGN.md Motion, KTD2)", () => {
  it("keeps every duration inside 120-180 ms and the tokens ordered", () => {
    const values = MOTION_DURATIONS.map((n) => MOTION.duration[n]);
    for (const v of values) {
      expect(v).toBeGreaterThanOrEqual(MOTION_MIN_MS);
      expect(v).toBeLessThanOrEqual(MOTION_MAX_MS);
    }
    expect(values).toEqual([...values].sort((a, b) => a - b));
  });

  it("uses one easing, cubic-bezier(0.2, 0, 0, 1), with no overshoot", () => {
    expect(MOTION_EASING_CSS).toBe("cubic-bezier(0.2, 0, 0, 1)");
    const [, y1, , y2] = MOTION.easing;
    expect(y1).toBeGreaterThanOrEqual(0);
    expect(y2).toBeLessThanOrEqual(1);
  });

  it("emits the same values to CSS, JSON and Swift", () => {
    const css = buildCss();
    const json = JSON.parse(buildJson()) as { motion: { duration: Record<string, string>; easing: string } };
    const swift = buildSwift();
    expect(css).toContain("--sl-ease-standard: cubic-bezier(0.2, 0, 0, 1);");
    expect(json.motion.easing).toBe("cubic-bezier(0.2, 0, 0, 1)");
    expect(css).not.toMatch(/cubic-bezier\((?!0\.2, 0, 0, 1)/);
    for (const n of MOTION_DURATIONS) {
      const ms = MOTION.duration[n];
      expect(css).toContain(`--sl-duration-${n}: ${ms}ms;`);
      expect(json.motion.duration[n]).toBe(`${ms}ms`);
      expect(swift).toContain(`${n}: Double = ${ms / 1000}`);
    }
    expect(swift).toContain("(0.2, 0, 0, 1)");
  });
});

describe("scale tokens", () => {
  it("keeps spacing on a 4 px base and the agreed radius and type scales", () => {
    expect(Object.values(SPACING)).toEqual([4, 8, 12, 16, 24, 32]);
    for (const [k, v] of Object.entries(SPACING)) {
      expect(v % SPACING_BASE_PX).toBe(0);
      expect(Number(k) * SPACING_BASE_PX).toBe(v);
    }
    expect(Object.values(RADIUS)).toEqual([4, 6, 8, 10, 14]);
    expect(FONT_SCALE_PX).toEqual([11, 12, 13, 14, 15, 17, 24]);
  });

  it("emits the Tailwind theme with literal scale values and colour aliases", () => {
    const css = buildThemeCss();
    expect(css).toContain("--spacing: 4px;");
    expect(css).toContain("--spacing-3: 12px;");
    expect(css).toContain("--radius-md: 8px;");
    expect(css).toContain("--text-body: 13px;");
    expect(css).toContain("--text-2xs: 11px;");
    expect(css).toContain("--color-urgent: var(--sl-status-urgent);");
    expect(css).toContain("--color-urgent-soft: var(--sl-status-urgent-soft);");
    expect(css).toContain("--duration-base: 150ms;");
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i);
  });

  it("emits the scales to JSON and Swift", () => {
    const json = JSON.parse(buildJson()) as {
      spacing: { steps: Record<string, string> };
      radius: Record<string, string>;
      type: Record<string, { size: string }>;
    };
    const swift = buildSwift();
    expect(json.spacing.steps["3"]).toBe("12px");
    expect(json.radius.md).toBe("8px");
    expect(Object.values(json.type).map((t) => t.size)).toEqual(Object.values(TYPE).map((t) => `${t.size}px`));
    expect(swift).toContain("public static let step3: Double = 12.0");
    expect(swift).toContain("public enum SilverLiningRadius");
    expect(swift).toContain("public static let md: Double = 8.0");
    expect(swift).toContain("public static let size2xl = SilverLiningTypeStep(size: 24.0");
    expect(swift).toContain("public enum SilverLiningMotion");
  });
});

describe("material emission", () => {
  it("emits material vars, utilities and deterministic fallbacks only in silver-lining.css", () => {
    const css = buildCss();
    for (const name of MATERIAL_TOKEN_NAMES) {
      expect(css).toContain(`--sl-${name}: var(--sl-${name})` .replace(`: var(--sl-${name})`, ":"));
    }
    for (const cls of [
      ".sl-glass-chrome",
      ".sl-glass-overlay",
      ".sl-glass-popover",
      ".sl-bezel-deco",
      ".sl-sheen-gold",
      ".sl-ambient-bloom",
    ]) {
      expect(css).toContain(cls);
    }
    expect(css).toContain("@media (prefers-reduced-transparency: reduce)");
    expect(css).toContain("@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)))");
    expect(css).toContain("@media (forced-colors: active)");
    expect(css).toContain("--sl-duration-sheet: 240ms;");
    expect(css).toContain("--sl-blur-chrome: 16px;");
    expect(css).toContain("--sl-blur-overlay: 24px;");
  });

  it("exposes materials in tokens.json without polluting color-only theme tokens or Swift", () => {
    const json = JSON.parse(buildJson()) as {
      version: number;
      motion: { duration: Record<string, string> };
      materials: { tokens: string[]; durationSheet: string; themes: Record<string, Record<string, string>> };
      themes: Record<string, { tokens: Record<string, string> }>;
    };
    expect(json.version).toBe(2);
    expect(json.materials.durationSheet).toBe("240ms");
    expect(json.materials.tokens).toEqual([...MATERIAL_TOKEN_NAMES]);
    expect(Object.keys(json.themes.dark!.tokens)).toHaveLength(32);
    for (const id of THEME_IDS) {
      expect(json.materials.themes[id]!["duration-sheet"]).toBe("240ms");
      for (const v of Object.values(json.themes[id]!.tokens)) {
        expect(v).toMatch(/^(#[0-9a-f]{6}|rgba\(\d+,\d+,\d+,[0-9.]+\))$/);
      }
    }
    expect(json.motion.duration).toEqual({ fast: "120ms", base: "150ms", slow: "180ms" });
    const swift = buildSwift();
    expect(swift).toContain("public static let tokenNames: [String] = [");
    expect((swift.match(/public let [a-zA-Z0-9]+: String/g) ?? []).length).toBe(32);
    expect(swift).not.toContain("glassChrome");
    expect(buildThemeCss()).toContain("--shadow-glass: var(--sl-shadow-glass);");
    expect(buildThemeCss()).toContain("--blur-overlay: var(--sl-blur-overlay);");
  });
});

describe("token parity", () => {
  const inSync = (rel: string) => GENERATED_FILES.find((f) => f.rel === rel)?.build();

  it("reports nothing when every checked-in file matches its generator", () => {
    expect(driftedFiles(inSync)).toEqual([]);
  });

  it("names the drifted file when a checked-in output differs", () => {
    const theme = "packages/silver-lining/theme.generated.css";
    const drifted = driftedFiles((rel) => (rel === theme ? inSync(rel)?.replace("--spacing-3: 12px", "--spacing-3: 13px") : inSync(rel)));
    expect(drifted.map((d) => d.rel)).toEqual([theme]);
  });

  it("treats a missing file as drift", () => {
    const swift = "apps/ios/Sources/TallylineCore/SilverLiningTokens.generated.swift";
    const drifted = driftedFiles((rel) => (rel === swift ? undefined : inSync(rel)));
    expect(drifted).toEqual([expect.objectContaining({ rel: swift, checkedIn: "missing" })]);
  });
});
