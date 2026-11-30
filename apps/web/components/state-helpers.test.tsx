import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { LoadingState } from "@/components/loading-state";

describe("state helpers delegate to the kit", () => {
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
