import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { FollowCore, FollowPlan } from "@tallyline/types";
import { selQuery } from "@/lib/follow";
import { followCi, followCore, MOCK_NOW, PLAN_PATH } from "@/lib/follow-test-fixtures";
import type { RowNav } from "./panel";
import { PrDetail } from "./pr-detail";
import { UnitDetail } from "./unit-detail";

const nav: RowNav = {
  now: Date.parse(MOCK_NOW),
  selectedKey: null,
  tabKey: () => null,
  select: () => undefined,
  hrefFor: (sel) => `/projects/p${selQuery(sel)}`,
};

const OTHER_PLAN = "docs/plans/2026-01-03-001-feat-mobile-export-plan.md";
const basePlan = followCore.plans[0]!;
const otherUnit = { ...basePlan.units[1]!, title: "Mobile CSV writer", issueKey: "HBL-52" };
const otherPlan: FollowPlan = { ...basePlan, path: OTHER_PLAN, title: "Mobile export", units: [otherUnit] };
const otherPr = {
  ...followCore.pullRequests[2]!,
  number: 212,
  title: "feat(mobile): streaming CSV writer",
  planPath: OTHER_PLAN,
  runIds: [],
};
const core: FollowCore = {
  ...followCore,
  plans: [...followCore.plans, otherPlan],
  pullRequests: [...followCore.pullRequests, otherPr],
};

describe("Follow detail plan scope", () => {
  it("UnitDetail lists only the pull requests of the selected plan", () => {
    const html = renderToStaticMarkup(<UnitDetail core={core} plan={basePlan} unit={basePlan.units[1]!} nav={nav} />);
    expect(html).toContain("#112");
    expect(html).not.toContain("#212");
  });

  it("PrDetail links the unit inside the plan the pull request names", () => {
    const ci = {
      status: "ready" as const,
      data: followCi,
      error: null,
      staleAt: null,
      fetchedAt: Date.parse(MOCK_NOW),
      busy: false,
      reload: () => undefined,
    };
    const html = renderToStaticMarkup(<PrDetail core={core} pr={otherPr} ci={ci} noRepo={false} nav={nav} />);
    expect(html).toContain("Mobile CSV writer");
    expect(html).toContain(selQuery({ kind: "unit", planPath: OTHER_PLAN, unitId: "U2" }));
    expect(html).not.toContain(selQuery({ kind: "unit", planPath: PLAN_PATH, unitId: "U2" }));
  });
});
