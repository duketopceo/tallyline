// Pure ratchet comparison for `pnpm lint:design`: a file may never exceed its allowlist
// count, and when it drops below the allowlist must be lowered in the same change.
export interface Entry {
  count: number;
  tracking: string;
}

/**
 * Ratchet key. The three token rules keep their original per-file key (the sum of all
 * three), so the existing baselines stay valid. Every Design v1 rule is baselined on its own
 * as `file#rule`: a shrunk count for one rule can never hide a new violation of another.
 */
const LEGACY_RULES = new Set(["silver-lining/no-raw-color", "silver-lining/no-offscale-font", "silver-lining/no-palette-color", ""]);
export function ruleKey(file: string, rule: string): string {
  return LEGACY_RULES.has(rule) ? file : `${file}#${rule.replace(/^silver-lining\//, "")}`;
}

export interface RatchetFailure {
  file: string;
  kind: "over" | "under";
  message: string;
}

export function ratchetFailures(counts: ReadonlyMap<string, number>, files: Record<string, Entry>): RatchetFailure[] {
  const out: RatchetFailure[] = [];
  for (const [f, n] of counts) {
    const a = files[f]?.count ?? 0;
    if (n > a) {
      out.push({
        file: f,
        kind: "over",
        message: `FAIL ${f}: ${n} violations, allowlist permits ${a}. Fix the violation, do not raise the baseline.`,
      });
    }
  }
  for (const [f, e] of Object.entries(files)) {
    const n = counts.get(f) ?? 0;
    if (n < e.count) {
      out.push({
        file: f,
        kind: "under",
        message: `FAIL ${f}: now ${n} violations but allowlist says ${e.count}. Lower it (pnpm lint:design --update-allowlist); the count may only go down.`,
      });
    }
  }
  return out;
}
