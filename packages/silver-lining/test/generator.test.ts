import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { clamp, contrastRatio, deltaE, hexToOklch } from "../src/color.ts";
import {
  DARK_INK_CEILING,
  MAX_INK_L,
  MIN_DARK_CANVAS_L,
  SURFACE_NAMES,
  contrastPairs,
  generateTheme,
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
  it.each(THEME_IDS)("%s passes every pair", (id) => {
    const bad = contrastPairs(themes[id], THEME_INPUTS[id].mode).filter((p) => !p.ok);
    expect(bad).toEqual([]);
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

describe("dispatch palette (web rewrite)", () => {
  const themes = buildThemes();
  // Dispatch targets: warm graphite in dark, warm chalk in light. The
  // generator keeps contrast floors and ceilings, so outputs land near these.
  const swatch = {
    dark: {
      canvas: "#090806",
      "surface-1": "#110e0b",
      "surface-2": "#191511",
      "surface-3": "#221c16",
      "lining-faint": "#27231f",
      ink: "#e7e4e1",
    },
    light: {
      canvas: "#f6f3ee",
      "surface-1": "#fffdfa",
      "surface-2": "#efece7",
      "surface-3": "#e8e5e0",
      "lining-faint": "#dfd8cb",
      ink: "#1b1814",
    },
  } as const;
  const TOLERANCE = 4;

  for (const id of ["dark", "light"] as const) {
    it(`${id} surfaces, line and ink sit within tolerance of the swatch values`, () => {
      for (const [k, hex] of Object.entries(swatch[id])) {
        const got = themes[id][k as keyof (typeof themes)["dark"]];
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
        expect(c, `${id} ${k} ${themes[id][k]}`).toBeLessThanOrEqual(0.021);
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

  it("uses the owner's Azure accent, clamped for light contrast", () => {
    expect(themes.dark.accent).toBe("#339fee");
    expect(deltaE("#005fba", themes.light.accent)).toBeLessThanOrEqual(2);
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

  it("makes the default custom theme follow the neutral dark inputs", () => {
    expect(DEFAULT_CUSTOM.base).toEqual(THEME_INPUTS.dark.base);
    const { tokens } = generateCustom(DEFAULT_CUSTOM);
    expect(tokens.canvas).toBe(themes.dark.canvas);
    expect(tokens.accent).toBe(themes.dark.accent);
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
