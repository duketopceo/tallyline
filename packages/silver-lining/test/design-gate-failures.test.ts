import { describe, expect, it } from "vitest";
import { describeFailures, PROBE_NAMES, type ProbeResult } from "../../../tools/e2e/lib/describe-failures.ts";

const clean = (): ProbeResult => Object.fromEntries(PROBE_NAMES.map((p) => [p, [] as string[]])) as ProbeResult;

describe("design gate failure summariser", () => {
  it("produces no failures for a clean probe result", () => {
    expect(describeFailures(clean())).toEqual([]);
  });

  it("produces a failure for a single violation", () => {
    const result = { ...clean(), overflow: ["div.wide: 1600px > 1440px"] };
    const failures = describeFailures(result);
    expect(failures).toHaveLength(1);
    expect(failures[0]).toContain("overflow: 1 violation(s)");
    expect(failures[0]).toContain("div.wide");
  });

  it("reports every probe that failed", () => {
    const failures = describeFailures({ ...clean(), axe: ["image-alt"], fonts: ["Inter blocked"] });
    expect(failures).toHaveLength(2);
  });
});
