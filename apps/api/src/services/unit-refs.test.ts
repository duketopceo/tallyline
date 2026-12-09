import { describe, expect, it } from "vitest";
import { resolveUnitRefs, type UnitRefPlan, type UnitRefPr } from "./unit-refs";

const P = "docs/plans/p-plan.md";
const Q = "docs/plans/q-plan.md";
const plan = (path: string, scope: string, unitIds: string[], status?: string): UnitRefPlan => ({
  path,
  scope,
  unitIds,
  status,
});
let n = 0;
const pr = (over: Partial<UnitRefPr> & { title: string }): UnitRefPr => {
  n += 1;
  return {
    number: over.number ?? n,
    body: null,
    mergeCommitSha: over.mergeCommitSha ?? `${String(n).padStart(2, "0")}abcdef0123456789abcdef0123456789abcdef`.slice(0, 40),
    mergedAt: `2026-01-${String(n % 28 + 1).padStart(2, "0")}T00:00:00Z`,
    ...over,
  };
};

describe("resolveUnitRefs", () => {
  it("matches a scoped ref, case-insensitively", () => {
    const plans = [plan(P, "KP", ["U3"]), plan(Q, "KQ", ["U3"])];
    const r = resolveUnitRefs([pr({ number: 1, title: "feat: x (kp-U3)" })], plans);
    expect(r.evidence[P]?.U3).toMatchObject({ prNumber: 1, via: "scoped" });
    expect(r.evidence[Q]).toBeUndefined();
    expect(r.warnings).toEqual([]);
  });

  it("matches a space-separated plan-scope ref like (one-surface U3)", () => {
    const plans = [plan(P, "one-surface", ["U3"]), plan(Q, "close-the-gap", ["U3"])];
    const r = resolveUnitRefs([pr({ number: 7, title: "feat(web): thing (one-surface U3)" })], plans);
    expect(r.evidence[P]?.U3).toMatchObject({ prNumber: 7, via: "scoped" });
    expect(r.evidence[Q]).toBeUndefined();
    expect(r.needsChangedFiles).toEqual([]);
    expect(r.warnings).toEqual([]);
  });

  it("does not treat an unrelated word before a bare unit as a scope", () => {
    const plans = [plan(P, "one-surface", ["U3"]), plan(Q, "close-the-gap", ["U3"])];
    const r = resolveUnitRefs([pr({ number: 8, title: "feat: surface U3" })], plans);
    expect(r.evidence[P]).toBeUndefined();
    expect(r.needsChangedFiles).toEqual([8]);
  });

  it("matches a bare ref when one plan has the unit", () => {
    const r = resolveUnitRefs([pr({ number: 2, title: "feat: x (U3)" })], [plan(P, "KP", ["U3"])]);
    expect(r.evidence[P]?.U3?.via).toBe("sole_plan");
    expect(r.needsChangedFiles).toEqual([]);
  });

  it("AE2: two candidates, no disambiguator, warns and changes nothing", () => {
    const plans = [plan(P, "KP", ["U3"]), plan(Q, "KQ", ["U3"])];
    const first = resolveUnitRefs([pr({ number: 3, title: "fix: U3" })], plans);
    expect(first.needsChangedFiles).toEqual([3]);
    expect(first.warnings).toEqual([]);
    const second = resolveUnitRefs([pr({ number: 3, title: "fix: U3", changedFiles: ["src/a.ts"] })], plans);
    expect(second.evidence).toEqual({});
    expect(second.needsChangedFiles).toEqual([]);
    expect(second.warnings).toEqual([
      { code: "ambiguous_unit_ref", prNumber: 3, unit: "U3", candidates: [P, Q] },
    ]);
  });

  it("AE1 and files: changed files holding exactly one candidate plan match it", () => {
    const plans = [plan(P, "KP", ["U3"]), plan(Q, "KQ", ["U3"])];
    const r = resolveUnitRefs([pr({ number: 40, title: "feat: thing (U3)", changedFiles: [P, "src/a.ts"] })], plans);
    expect(r.evidence[P]?.U3).toMatchObject({ prNumber: 40, via: "files" });
  });

  it("matches a bare ref when the body cites the plan path", () => {
    const plans = [plan(P, "KP", ["U3"]), plan(Q, "KQ", ["U3"])];
    const r = resolveUnitRefs([pr({ number: 5, title: "feat: x (U3)", body: `Implements ${P}` })], plans);
    expect(r.evidence[P]?.U3).toMatchObject({ prNumber: 5, via: "path" });
    expect(r.needsChangedFiles).toEqual([]);
  });

  it("does not match U30 for U3 and ignores issue keys", () => {
    const r = resolveUnitRefs(
      [pr({ title: "feat: TLY-42 and U30" })],
      [plan(P, "KP", ["U3"])],
    );
    expect(r.evidence).toEqual({});
    expect(r.warnings).toEqual([expect.objectContaining({ code: "unknown_unit_ref", unit: "U30" })]);
  });

  it("warns unknown_unit_ref when no plan has the unit", () => {
    const r = resolveUnitRefs([pr({ number: 6, title: "feat: (U9)" })], [plan(P, "KP", ["U3"])]);
    expect(r.warnings).toEqual([{ code: "unknown_unit_ref", prNumber: 6, unit: "U9" }]);
  });

  it("warns on a scoped ref to a unit the plan lacks", () => {
    const r = resolveUnitRefs([pr({ number: 7, title: "feat: KP-U9" })], [plan(P, "KP", ["U3"])]);
    expect(r.warnings).toEqual([{ code: "unknown_unit_ref", prNumber: 7, unit: "U9" }]);
  });

  it("tie-breaks to the single non-landed candidate", () => {
    const plans = [plan(P, "KP", ["U3"], "landed"), plan(Q, "KQ", ["U3"], "active")];
    const r = resolveUnitRefs([pr({ number: 8, title: "feat: U3", changedFiles: [] })], plans);
    expect(r.evidence[Q]?.U3).toMatchObject({ prNumber: 8, via: "active_plan" });
    expect(r.evidence[P]).toBeUndefined();
  });

  it("stays ambiguous when two candidates are both active", () => {
    const plans = [plan(P, "KP", ["U3"], "active"), plan(Q, "KQ", ["U3"])];
    const r = resolveUnitRefs([pr({ number: 9, title: "feat: U3", changedFiles: [] })], plans);
    expect(r.warnings[0]?.code).toBe("ambiguous_unit_ref");
  });

  it("revert removes evidence and a later re-land restores it", () => {
    const plans = [plan(P, "KP", ["U3"])];
    const orig = pr({ number: 40, title: "feat: (U3)", mergeCommitSha: "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678" });
    const revert = pr({
      number: 41,
      title: 'Revert "feat: (U3)"',
      body: "This reverts commit a1b2c3d4e5f60718293a4b5c6d7e8f9012345678.",
    });
    const reland = pr({ number: 42, title: "feat: (U3) again", mergeCommitSha: "ffffffffffffffffffffffffffffffffffffffff" });
    expect(resolveUnitRefs([orig], plans).evidence[P]?.U3?.prNumber).toBe(40);
    expect(resolveUnitRefs([orig, revert], plans).evidence).toEqual({});
    expect(resolveUnitRefs([orig, revert, reland], plans).evidence[P]?.U3?.prNumber).toBe(42);
  });

  it("revert by a 7-character prefix sha removes evidence", () => {
    const plans = [plan(P, "KP", ["U3"])];
    const orig = pr({ number: 50, title: "feat: (U3)", mergeCommitSha: "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678" });
    const revert = pr({ number: 51, title: "Revert U3", body: "This reverts commit a1b2c3d." });
    expect(resolveUnitRefs([orig, revert], plans).evidence).toEqual({});
  });

  it("a revert of an unrelated sha leaves evidence", () => {
    const plans = [plan(P, "KP", ["U3"])];
    const orig = pr({ number: 52, title: "feat: (U3)", mergeCommitSha: "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678" });
    const revert = pr({ number: 53, title: "Revert", body: "This reverts commit deadbeefcafe." });
    expect(resolveUnitRefs([orig, revert], plans).evidence[P]?.U3?.prNumber).toBe(52);
  });

  it("a GitHub UI revert body (Reverts owner/repo#N) negates PR N and is never evidence itself", () => {
    const plans = [plan(P, "KP", ["U3"])];
    const orig = pr({ number: 60, title: "feat: (U3)" });
    const revert = pr({ number: 61, title: 'Revert "feat: (U3)"', body: "Reverts duketopceo/kate#60" });
    expect(resolveUnitRefs([orig, revert], plans, "duketopceo/kate").evidence).toEqual({});
    const reland = pr({ number: 62, title: "feat: (U3) again" });
    expect(resolveUnitRefs([orig, revert, reland], plans, "duketopceo/kate").evidence[P]?.U3?.prNumber).toBe(62);
  });

  it("a Reverts body naming another repo leaves evidence in place", () => {
    const plans = [plan(P, "KP", ["U3"])];
    const orig = pr({ number: 63, title: "feat: (U3)" });
    const revert = pr({ number: 64, title: 'Revert "other"', body: "Reverts someone/else#63" });
    expect(resolveUnitRefs([orig, revert], plans, "duketopceo/kate").evidence[P]?.U3?.prNumber).toBe(63);
  });

  it("matches several units in one title", () => {
    const r = resolveUnitRefs([pr({ number: 10, title: "feat: x (U2, U3)" })], [plan(P, "KP", ["U1", "U2", "U3"])]);
    expect(Object.keys(r.evidence[P] ?? {}).sort()).toEqual(["U2", "U3"]);
  });

  it("does not expand ranges", () => {
    const r = resolveUnitRefs([pr({ number: 11, title: "feat: U1-U4" })], [plan(P, "KP", ["U1", "U2", "U3", "U4"])]);
    expect(r.evidence[P]?.U2).toBeUndefined();
    expect(r.evidence[P]?.U3).toBeUndefined();
  });

  it("reads unit ids from the body and accepts case variants", () => {
    const r = resolveUnitRefs([pr({ number: 12, title: "feat: x", body: "Finishes u3." })], [plan(P, "KP", ["U3"])]);
    expect(r.evidence[P]?.U3?.prNumber).toBe(12);
  });

  it("ignores unit ids inside words and URLs", () => {
    const r = resolveUnitRefs(
      [pr({ title: "feat: menu3 and U3x", body: "see https://example.com/docs/U3 and a.U3 and file_U3" })],
      [plan(P, "KP", ["U3"])],
    );
    expect(r.evidence).toEqual({});
    expect(r.warnings).toEqual([]);
  });

  it("does not treat a .md.bak filename as a plan citation", () => {
    const plans = [plan(P, "KP", ["U3"]), plan(Q, "KQ", ["U3"])];
    const r = resolveUnitRefs([pr({ number: 8, title: "feat: x (U3)", body: `see ${P}.bak` })], plans);
    expect(r.evidence[P]).toBeUndefined();
    expect(r.needsChangedFiles).toEqual([8]);
  });

  it("keeps a path citation at the end of a sentence or in a markdown link", () => {
    const plans = [plan(P, "KP", ["U3"]), plan(Q, "KQ", ["U3"])];
    const a = resolveUnitRefs([pr({ number: 9, title: "feat: x (U3)", body: `Implements ${P}.` })], plans);
    expect(a.evidence[P]?.U3).toMatchObject({ prNumber: 9, via: "path" });
    const b = resolveUnitRefs([pr({ number: 10, title: "feat: x (U3)", body: `[plan](${P})` })], plans);
    expect(b.evidence[P]?.U3).toMatchObject({ prNumber: 10, via: "path" });
  });

  it("skips filename disambiguation when the changed-file list is incomplete", () => {
    const plans = [plan(P, "KP", ["U3"]), plan(Q, "KQ", ["U3"])];
    const r = resolveUnitRefs(
      [pr({ number: 11, title: "feat: x (U3)", changedFiles: [P], changedFilesComplete: false })],
      plans,
    );
    expect(r.evidence[P]).toBeUndefined();
    expect(r.warnings).toContainEqual({ code: "incomplete_changed_files", prNumber: 11, unit: "U3" });
    expect(r.warnings).toContainEqual({ code: "ambiguous_unit_ref", prNumber: 11, unit: "U3", candidates: [P, Q] });
  });

  it("returns every surviving PR in allEvidence and the latest in evidence", () => {
    const plans = [plan(P, "KP", ["U3"])];
    const r = resolveUnitRefs(
      [pr({ number: 40, title: "feat: a (KP-U3)" }), pr({ number: 41, title: "feat: b (KP-U3)" })],
      plans,
    );
    expect(r.evidence[P]?.U3?.prNumber).toBe(41);
    expect(r.allEvidence[P]?.U3?.map((e) => e.prNumber)).toEqual([40, 41]);
  });
});
