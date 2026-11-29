import { buttonClass, fieldClass } from "@tallyline/silver-lining/react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import * as accountUi from "@/components/account/ui";
import * as settingsUi from "@/components/settings/ui";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { LoadingState } from "@/components/loading-state";

describe("settings/ui and account/ui share the kit", () => {
  it("export the same control classes, built by the kit", () => {
    for (const ui of [settingsUi, accountUi]) {
      expect(ui.primaryBtn).toBe(buttonClass({ variant: "primary" }));
      expect(ui.ghostBtn).toBe(buttonClass({ variant: "secondary" }));
      expect(ui.dangerBtn).toBe(buttonClass({ variant: "danger" }));
      expect(ui.field).toBe(`mt-1 ${fieldClass()}`);
    }
    expect(settingsUi.Panel).toBe(accountUi.Panel);
    expect(settingsUi.Notice).toBe(accountUi.Notice);
  });

  it("Panel renders a hairline section, not a card", () => {
    const html = renderToStaticMarkup(<settingsUi.Panel title="Tokens" id="t">body</settingsUi.Panel>);
    expect(html).toContain('data-sl-control="section"');
    expect(html).toContain('aria-labelledby="t"');
    expect(html).not.toMatch(/rounded-md|bg-surface-1|shadow/);
  });

  it("Panel danger tone lights the rule", () => {
    const html = renderToStaticMarkup(<accountUi.Panel title="Delete account" tone="danger" />);
    expect(html).toContain("border-lining-bright");
  });
});

describe("primitives state helpers delegate to the kit", () => {
  it("ErrorState renders the kit panel with a retry link", () => {
    const html = renderToStaticMarkup(<ErrorState title="Cycles did not load" detail="The API did not answer." actionLabel="Retry" actionHref="/cycle" />);
    expect(html).toContain('data-sl-control="error-state"');
    expect(html).toContain('href="/cycle"');
    expect(html).toContain("The API did not answer.");
  });

  it("ErrorState renders a retry button when given a callback", () => {
    const html = renderToStaticMarkup(<ErrorState title="t" detail="d" actionLabel="Retry" onAction={() => undefined} />);
    expect(html).toContain("<button");
  });

  it("EmptyState renders the kit empty state with the brand mark", () => {
    const html = renderToStaticMarkup(<EmptyState title="Triage is clear" detail="Nothing waiting." />);
    expect(html).toContain('data-sl-control="empty-state"');
    expect(html).toContain("Triage is clear");
  });

  it("LoadingState is an aria-busy skeleton region, never a spinner", () => {
    const html = renderToStaticMarkup(<LoadingState label="loading roadmap…" />);
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('data-sl-control="skeleton-rows"');
    expect(html).not.toMatch(/spin/i);
  });
});
