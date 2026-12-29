import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { compile } from "tailwindcss";
import { describe, expect, it } from "vitest";

const themeFile = fileURLToPath(new URL("../../../packages/silver-lining/theme.generated.css", import.meta.url));

async function build(classes: string[]): Promise<string> {
  const compiler = await compile(`${readFileSync(themeFile, "utf8")}\n@tailwind utilities;`);
  return compiler.build(classes);
}

describe("generated Tailwind theme", () => {
  it("resolves spacing, radius and type utilities to token values", async () => {
    const themeSource = readFileSync(themeFile, "utf8");
    const css = await build([
      "p-3",
      "gap-2",
      "rounded-md",
      "rounded-sm",
      "text-body",
      "text-xs",
      "bg-surface-1",
      "text-urgent",
      "shadow-glass",
      "shadow-lift",
      "blur-chrome",
      "blur-overlay",
    ]);
    expect(css).toMatch(/--spacing-3:\s*12px/);
    expect(css).toMatch(/\.p-3\s*{\s*padding:\s*var\(--spacing-3\)/);
    expect(css).toMatch(/--spacing-2:\s*8px/);
    expect(css).toMatch(/--radius-md:\s*8px/);
    expect(css).toMatch(/\.rounded-md\s*{\s*border-radius:\s*var\(--radius-md\)/);
    expect(css).toMatch(/--radius-sm:\s*6px/);
    expect(css).toMatch(/--text-body:\s*13px/);
    expect(css).toMatch(/--text-xs:\s*12px/);
    expect(css).toMatch(/\.bg-surface-1\s*{\s*background-color:\s*var\(--sl-surface-1\)/);
    expect(css).toMatch(/var\(--sl-status-urgent\)/);
    expect(themeSource).toMatch(/--shadow-glass:\s*var\(--sl-shadow-glass\)/);
    expect(themeSource).toMatch(/--blur-chrome:\s*var\(--sl-blur-chrome\)/);
    expect(themeSource).toMatch(/--blur-overlay:\s*var\(--sl-blur-overlay\)/);
    expect(css).toMatch(/\.shadow-glass\s*{[^}]*var\(--sl-shadow-glass\)/);
    expect(css).toMatch(/\.shadow-lift\s*{[^}]*var\(--sl-shadow-lift\)/);
    expect(css).toMatch(/\.blur-chrome\s*{[^}]*var\(--sl-blur-chrome\)/);
    expect(css).toMatch(/\.blur-overlay\s*{[^}]*var\(--sl-blur-overlay\)/);
  });

  it("binds the self-hosted variable fonts with metric-adjusted fallbacks", () => {
    const globals = readFileSync(fileURLToPath(new URL("../app/globals.css", import.meta.url)), "utf8");
    const layout = readFileSync(fileURLToPath(new URL("../app/layout.tsx", import.meta.url)), "utf8");
    expect(globals).toMatch(/--font-display:\s*"Syne Variable"/);
    expect(globals).toMatch(/--font-sans:\s*"Plus Jakarta Sans Variable"/);
    expect(globals).toMatch(/--font-mono:\s*"JetBrains Mono Variable"/);
    for (const family of ["Syne Variable Fallback", "Plus Jakarta Sans Variable Fallback", "JetBrains Mono Variable Fallback"]) {
      expect(globals).toContain(`font-family: "${family}"`);
    }
    const fallbackMetrics = [
      ["Syne Variable Fallback", "98.4745%", "93.933%", "27.926%"],
      ["Plus Jakarta Sans Variable Fallback", "104.9796%", "98.8763%", "21.147%"],
      ["JetBrains Mono Variable Fallback", "99.9837%", "102.0166%", "30.0049%"],
    ] as const;
    for (const [family, sizeAdjust, ascent, descent] of fallbackMetrics) {
      const block = globals.match(new RegExp(`@font-face\\s*{[^}]*font-family: "${family}"[^}]*}`))?.[0];
      expect(block, `${family} fallback block`).toBeDefined();
      expect(block).toContain(`size-adjust: ${sizeAdjust}`);
      expect(block).toContain(`ascent-override: ${ascent}`);
      expect(block).toContain(`descent-override: ${descent}`);
      expect(block).toContain("line-gap-override: 0%");
    }
    expect(layout).toContain('import "@fontsource-variable/syne";');
    expect(layout).toContain('import "@fontsource-variable/plus-jakarta-sans";');
    expect(layout).toContain('import "@fontsource-variable/jetbrains-mono";');
    expect(layout).not.toMatch(/atkinson-hyperlegible-next|commit-mono/);
  });
});
