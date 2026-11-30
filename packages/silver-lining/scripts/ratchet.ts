// Zero-tolerance comparison for `pnpm lint:design`: no allowlist and no baseline exist.
// A single violation in any file fails the gate.

/**
 * Report key. The three token rules keep their per-file key (the sum of all three).
 * Every Design v1 rule reports on its own as `file#rule`.
 */
const LEGACY_RULES = new Set(["silver-lining/no-raw-color", "silver-lining/no-offscale-font", "silver-lining/no-palette-color", ""]);
export function ruleKey(file: string, rule: string): string {
  return LEGACY_RULES.has(rule) ? file : `${file}#${rule.replace(/^silver-lining\//, "")}`;
}

export interface ViolationFailure {
  file: string;
  message: string;
}

export function violationFailures(counts: ReadonlyMap<string, number>): ViolationFailure[] {
  const out: ViolationFailure[] = [];
  for (const [f, n] of counts) {
    if (n > 0) out.push({ file: f, message: `FAIL ${f}: ${n} violation${n === 1 ? "" : "s"}. Fix them; there is no allowlist.` });
  }
  return out;
}
