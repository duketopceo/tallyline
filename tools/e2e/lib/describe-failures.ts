// Dependency-free so unit tests can import it without Playwright.
export const PROBE_NAMES = ["overflow", "clipping", "fonts", "kit-controls", "row-height", "axe"] as const;
export type ProbeName = (typeof PROBE_NAMES)[number];
export type ProbeResult = Record<ProbeName, string[]>;

export function describeFailures(result: ProbeResult): string[] {
  const out: string[] = [];
  for (const p of PROBE_NAMES) {
    const n = result[p].length;
    if (n > 0) out.push(`${p}: ${n} violation(s)\n    ${result[p].slice(0, 8).join("\n    ")}`);
  }
  return out;
}
