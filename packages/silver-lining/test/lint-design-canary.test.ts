import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runLintDesign } from "../scripts/lint-design.ts";

// Behavioural canary: the real lint:design pipeline run against a temp tree must fail on a
// violating file and pass on a clean one. Guards against the gate silently scanning nothing.
describe("lint:design pipeline canary", () => {
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "lint-design-canary-"));
    mkdirSync(join(root, "apps/web/components"), { recursive: true });
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    rmSync(root, { recursive: true, force: true });
  });

  const write = (rel: string, text: string) => writeFileSync(join(root, rel), text);

  it("passes on a token-only component", async () => {
    write("apps/web/components/ok.tsx", `export const X = () => <div className="bg-surface-1 text-ink" />;\n`);
    const result = await runLintDesign({ root });
    expect(result.failed, result.messages.join("\n")).toBe(false);
  });

  it.each([
    ["a raw hex colour", `export const X = () => <div style={{ color: "#ff0000" }} className="p-2" />;\n`],
    ["an off-scale text size", `export const X = () => <div className="text-[13px]" />;\n`],
    ["a palette colour", `export const X = () => <div className="bg-red-600" />;\n`],
  ])("fails on %s in a component", async (_name, source) => {
    write("apps/web/components/bad.tsx", source);
    const result = await runLintDesign({ root });
    expect(result.failed, result.messages.join("\n")).toBe(true);
  });

  it("passes on tokenized material utilities and CSS", async () => {
    write(
      "apps/web/components/material.tsx",
      `export const X = () => (
        <div className="sl-bezel-deco">
          <div className="sl-glass-overlay sl-sheen-gold shadow-glass" role="dialog" />
          <div className="sticky top-0 sl-glass-chrome shadow-lift" />
          <div className="sl-ambient-bloom" />
        </div>
      );\n`,
    );
    write(
      "apps/web/components/material.css",
      `.sl-glass-chrome { backdrop-filter: blur(var(--sl-blur-chrome)) saturate(1.4); box-shadow: inset 0 1px 0 var(--sl-specular-top); }\n`,
    );
    const result = await runLintDesign({ root });
    expect(result.failed, result.messages.join("\n")).toBe(false);
  });

  it.each([
    ["raw glass", `export const X = () => <div className="backdrop-blur-md" />;\n`],
    ["raw gradient", `export const X = () => <div className="bg-gradient-to-r from-accent to-urgent" />;\n`],
  ])("fails on %s", async (_name, source) => {
    write("apps/web/components/bad.tsx", source);
    const result = await runLintDesign({ root });
    expect(result.failed, result.messages.join("\n")).toBe(true);
  });

  it.each([
    ["raw colour", `.a { color: #ff0000; }\n`],
    ["raw gradient", `.hero { background: linear-gradient(red, blue); }\n`],
    ["raw backdrop blur", `.card { backdrop-filter: blur(8px); }\n`],
  ])("fails on a %s in CSS", async (_name, css) => {
    write("apps/web/components/bad.css", css);
    const result = await runLintDesign({ root });
    expect(result.failed, result.messages.join("\n")).toBe(true);
  });
});
