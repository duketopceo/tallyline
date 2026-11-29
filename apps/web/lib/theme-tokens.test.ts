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
    const css = await build(["p-3", "gap-2", "rounded-md", "rounded-sm", "text-body", "text-xs", "bg-surface-1", "text-urgent"]);
    expect(css).toMatch(/--spacing-3:\s*12px/);
    expect(css).toMatch(/\.p-3\s*{\s*padding:\s*var\(--spacing-3\)/);
    expect(css).toMatch(/--spacing-2:\s*8px/);
    expect(css).toMatch(/--radius-md:\s*8px/);
    expect(css).toMatch(/\.rounded-md\s*{\s*border-radius:\s*var\(--radius-md\)/);
    expect(css).toMatch(/--radius-sm:\s*6px/);
    expect(css).toMatch(/--text-body:\s*13px/);
    expect(css).toMatch(/--text-xs:\s*12px/);
    expect(css).toMatch(/--color-surface-1:\s*var\(--sl-surface-1\)|background-color:\s*var\(--sl-surface-1\)/);
    expect(css).toMatch(/var\(--sl-status-urgent\)/);
  });
});
