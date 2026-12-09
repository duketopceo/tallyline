// Which plan units does a merged pull request name? (KTD3, R10)
//
// Pure: no database, no network. Callers pass merged PRs in merge order and the
// plans of one repo. A first call without `changedFiles` reports which PRs need
// their changed files fetched; the caller fetches them and calls again.
//
// - `<SCOPE>-U<N>` or `<SCOPE> U<N>` names unit N of the plan with that scope (via "scoped")
// - a bare `U<N>` needs a disambiguator: the body cites the plan path ("path"),
//   only one plan in the repo has that unit ("sole_plan"), the changed files hold
//   exactly one candidate plan ("files"), or exactly one candidate is still
//   active, not landed or superseded ("active_plan")
// - anything still ambiguous warns and changes nothing
// - a PR whose body says `This reverts commit <sha>` removes the evidence of the
//   PR with that merge sha; a later PR naming the unit again restores it

export type EvidenceVia = "scoped" | "path" | "files" | "sole_plan" | "active_plan";

export interface UnitRefPr {
  number: number;
  title: string;
  body: string | null;
  mergeCommitSha: string | null;
  mergedAt: string;
  /** omit on the first pass; supply for the PRs listed in needsChangedFiles */
  changedFiles?: string[];
  /** false when changedFiles is a truncated list; filename disambiguation is then skipped. Default true. */
  changedFilesComplete?: boolean;
}

export interface UnitRefPlan {
  path: string;
  scope: string;
  status?: string | null | undefined;
  unitIds: string[];
}

export interface UnitEvidence {
  prNumber: number;
  mergeSha: string | null;
  mergedAt: string;
  via: EvidenceVia;
}

export interface UnitRefWarning {
  code: "ambiguous_unit_ref" | "unknown_unit_ref" | "incomplete_changed_files";
  prNumber: number;
  unit: string;
  candidates?: string[];
}

export interface UnitRefResult {
  /** plan path -> unit id (upper-case, `U3`) -> the latest surviving evidence */
  evidence: Record<string, Record<string, UnitEvidence>>;
  /** plan path -> unit id -> every surviving matched PR, in merge order (last is `evidence`) */
  allEvidence: Record<string, Record<string, UnitEvidence[]>>;
  /** PR numbers whose bare refs stay ambiguous until changed files are supplied */
  needsChangedFiles: number[];
  warnings: UnitRefWarning[];
}

const BARE_RE = /(?<![A-Za-z0-9_\-/.=#:@])U(\d+)(?![A-Za-z0-9_\-/])/gi;
const REVERT_RE = /This reverts commit ([0-9a-f]{7,40})\b/gi;
const REVERT_PR_RE = /^\s*Reverts\s+([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)#(\d+)\b/gim;
export const CLOSED_STATUSES = new Set(["landed", "superseded"]);

/** Plan status as compared against CLOSED_STATUSES: trimmed, lower-case, "" when absent. */
export const normStatus = (s: string | null | undefined): string => (s ?? "").trim().toLowerCase();

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const unitKey = (n: string) => `U${Number(n)}`;

function bareUnits(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(BARE_RE)) out.add(unitKey(m[1]!));
  return [...out];
}

const scopedRegex = (scope: string) =>
  new RegExp(String.raw`(?<![A-Za-z0-9])${escapeRe(scope)}[-\s]U(\d+)(?![A-Za-z0-9])`, "gi");

function scopedUnits(text: string, re: RegExp | null): string[] {
  if (!re) return [];
  const out = new Set<string>();
  for (const m of text.matchAll(re)) out.add(unitKey(m[1]!));
  return [...out];
}

const pathRegex = (path: string) =>
  new RegExp(String.raw`(?<![A-Za-z0-9_.\-/])${escapeRe(path)}(?![A-Za-z0-9_\-]|\.[A-Za-z0-9_\-])`);

export function revertedShas(body: string): string[] {
  return [...body.matchAll(REVERT_RE)].map((m) => m[1]!.toLowerCase());
}

/** PR numbers a GitHub UI revert body (`Reverts owner/repo#N`) negates; other repos are ignored when `repo` is given. */
export function revertedPrNumbers(body: string, repo?: string): number[] {
  const want = repo?.toLowerCase();
  return [...body.matchAll(REVERT_PR_RE)]
    .filter((m) => want === undefined || m[1]!.toLowerCase() === want)
    .map((m) => Number(m[2]));
}

interface Entry extends UnitEvidence {
  plan: string;
  unit: string;
}

export function resolveUnitRefs(prs: UnitRefPr[], plans: UnitRefPlan[], repo?: string): UnitRefResult {
  const unitsByPlan = new Map(plans.map((p) => [p.path, new Set(p.unitIds.map((u) => unitKey(u.slice(1))))]));
  const scopedRes = new Map(plans.map((p) => [p, p.scope ? scopedRegex(p.scope) : null]));
  const pathRes = new Map<string, RegExp>();
  const citesPath = (body: string, path: string): boolean => {
    let re = pathRes.get(path);
    if (!re) {
      re = pathRegex(path);
      pathRes.set(path, re);
    }
    return re.test(body);
  };
  const warnings: UnitRefWarning[] = [];
  const needsChangedFiles: number[] = [];
  const entries: Entry[] = [];

  const warn = (w: UnitRefWarning) => {
    if (!warnings.some((x) => x.code === w.code && x.prNumber === w.prNumber && x.unit === w.unit)) {
      warnings.push(w);
    }
  };

  for (const pr of prs) {
    const body = pr.body ?? "";
    const reverts = revertedShas(body);
    const revertedPrs = revertedPrNumbers(body, repo);
    if (reverts.length > 0 || revertedPrs.length > 0) {
      for (const sha of reverts) {
        for (let i = entries.length - 1; i >= 0; i--) {
          const mergeSha = entries[i]!.mergeSha?.toLowerCase();
          if (mergeSha && mergeSha.startsWith(sha)) entries.splice(i, 1);
        }
      }
      for (const n of revertedPrs) {
        for (let i = entries.length - 1; i >= 0; i--) {
          if (entries[i]!.prNumber === n) entries.splice(i, 1);
        }
      }
      continue;
    }

    const text = `${pr.title}\n${body}`;
    const matched = new Set<string>();
    const add = (plan: string, unit: string, via: EvidenceVia) => {
      const key = `${plan}\u0000${unit}`;
      if (matched.has(key)) return;
      matched.add(key);
      entries.push({
        plan,
        unit,
        prNumber: pr.number,
        mergeSha: pr.mergeCommitSha,
        mergedAt: pr.mergedAt,
        via,
      });
    };

    const hasUnitText = /U\d/i.test(text);
    const scopedHandled = new Set<string>();
    for (const plan of hasUnitText ? plans : []) {
      for (const unit of scopedUnits(text, scopedRes.get(plan)!)) {
        if (unitsByPlan.get(plan.path)!.has(unit)) {
          add(plan.path, unit, "scoped");
          scopedHandled.add(`${plan.path}\u0000${unit}`);
        } else {
          warn({ code: "unknown_unit_ref", prNumber: pr.number, unit });
        }
      }
    }

    let pendingFiles = false;
    for (const unit of hasUnitText ? bareUnits(text) : []) {
      const candidates = plans.filter((p) => unitsByPlan.get(p.path)!.has(unit));
      if (candidates.length === 0) {
        warn({ code: "unknown_unit_ref", prNumber: pr.number, unit });
        continue;
      }
      if (candidates.some((c) => scopedHandled.has(`${c.path}\u0000${unit}`))) continue;

      const cited = candidates.filter((c) => citesPath(body, c.path));
      if (cited.length === 1) {
        add(cited[0]!.path, unit, "path");
        continue;
      }
      if (candidates.length === 1) {
        add(candidates[0]!.path, unit, "sole_plan");
        continue;
      }
      if (!pr.changedFiles) {
        pendingFiles = true;
        continue;
      }
      if (pr.changedFilesComplete === false) {
        warn({ code: "incomplete_changed_files", prNumber: pr.number, unit });
      } else {
        const files = new Set(pr.changedFiles);
        const touched = candidates.filter((c) => files.has(c.path));
        if (touched.length === 1) {
          add(touched[0]!.path, unit, "files");
          continue;
        }
      }
      const active = candidates.filter((c) => !CLOSED_STATUSES.has(normStatus(c.status)));
      if (active.length === 1) {
        add(active[0]!.path, unit, "active_plan");
        continue;
      }
      warn({
        code: "ambiguous_unit_ref",
        prNumber: pr.number,
        unit,
        candidates: candidates.map((c) => c.path),
      });
    }
    if (pendingFiles) needsChangedFiles.push(pr.number);
  }

  const evidence: UnitRefResult["evidence"] = {};
  const allEvidence: UnitRefResult["allEvidence"] = {};
  for (const e of entries) {
    const ev: UnitEvidence = { prNumber: e.prNumber, mergeSha: e.mergeSha, mergedAt: e.mergedAt, via: e.via };
    (evidence[e.plan] ??= {})[e.unit] = ev;
    ((allEvidence[e.plan] ??= {})[e.unit] ??= []).push(ev);
  }
  return { evidence, allEvidence, needsChangedFiles, warnings };
}
