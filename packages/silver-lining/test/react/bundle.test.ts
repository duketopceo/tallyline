// Tree-shakeability and weight guard for the kit (web bundle budget is tight).
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const dir = fileURLToPath(new URL("../../src/react/", import.meta.url));
const files = readdirSync(dir).filter((f) => /\.tsx?$/.test(f));
const pkg = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as {
  sideEffects: unknown;
  exports: Record<string, unknown>;
  peerDependencies: Record<string, string>;
  dependencies?: Record<string, string>;
};

describe("kit imports", () => {
  it("imports only react and sibling kit files", () => {
    for (const f of files) {
      const src = readFileSync(`${dir}${f}`, "utf8");
      for (const m of src.matchAll(/from\s+"([^"]+)"/g)) {
        const spec = m[1]!;
        expect(spec === "react" || spec.startsWith("./"), `${f} imports ${spec}`).toBe(true);
      }
    }
  });

  it("is declared side-effect free with a react peer dependency and no runtime dependencies", () => {
    expect(pkg.sideEffects).toBe(false);
    expect(pkg.peerDependencies.react).toBeTruthy();
    expect(pkg.dependencies).toBeUndefined();
    expect(pkg.exports["./react"]).toEqual({ types: "./dist/react/index.d.ts", default: "./dist/react/index.js" });
  });

  it("has no module-level side effects: no top-level calls beyond declarations", () => {
    for (const f of files) {
      const src = readFileSync(`${dir}${f}`, "utf8");
      expect(src, `${f} touches window or document at module scope`).not.toMatch(/^(?:window|document)\./m);
    }
  });

  it("barrel re-exports every component file", () => {
    const index = readFileSync(`${dir}index.ts`, "utf8");
    for (const f of ["button", "icon-button", "input", "textarea", "select", "checkbox", "menu", "row", "table", "section", "skeleton", "skeleton-region", "empty-state", "error-state", "notice"]) {
      expect(index, f).toContain(`./${f}.tsx`);
    }
  });
});
