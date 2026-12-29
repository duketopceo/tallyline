// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  Button,
  EmptyState,
  ErrorState,
  Notice,
  Row,
  Section,
  Skeleton,
  SkeletonRegion,
  SkeletonRows,
} from "../../src/react/index.ts";
import { expectTokensOnly } from "./helpers.ts";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("ErrorState", () => {
  it("shows the reason and calls onRetry", async () => {
    const onRetry = vi.fn();
    render(<ErrorState title="Could not load runs" reason="The API answered 503. Try again in a moment." onRetry={onRetry} />);
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain("The API answered 503");
    expect(alert.getAttribute("class")).toContain("border-lining-bright");
    expect(alert.getAttribute("class")).toContain("border-l-2");
    expect(alert.getAttribute("class")).toContain("border-l-urgent");
    await userEvent.setup().click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("supports a custom recovery label and an in-flight state", () => {
    render(<ErrorState title="Signed out" reason="Your session expired." retryLabel="Re-authenticate" onRetry={() => undefined} retrying />);
    expect(screen.getByRole("button").getAttribute("aria-busy")).toBe("true");
  });

  it("uses tokens only and never auto-dismisses", () => {
    vi.useFakeTimers();
    const { container } = render(<ErrorState title="t" reason="r" onRetry={() => undefined} />);
    expectTokensOnly(container.innerHTML);
    act(() => vi.advanceTimersByTime(60_000));
    expect(screen.getByRole("alert")).toBeTruthy();
  });
});

describe("Notice", () => {
  it("attention is an alert too, because it asks for an action", () => {
    render(<Notice tone="attention" title="Key missing" />);
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toContain("!");
    expect(alert.getAttribute("class")).toContain("border-l-attention");
    expect(alert.getAttribute("class")).toContain("border-l-2");
  });

  it("is an alert for errors and a status when healthy, never colour alone", () => {
    render(<Notice tone="error" title="Failed">Why</Notice>);
    expect(screen.getByRole("alert").textContent).toContain("✕");
    expect(screen.getByRole("alert").getAttribute("class")).toContain("border-l-urgent");
    cleanup();
    render(<Notice tone="healthy" title="Saved" />);
    expect(screen.getByRole("status").textContent).toContain("✓");
    expect(screen.getByRole("status").getAttribute("class")).toContain("border-l-healthy");
  });
});

describe("EmptyState", () => {
  it("renders headline, reason and one action, centred", () => {
    const { container } = render(<EmptyState title="No runs yet" reason="Runs appear once an agent starts work." action={<Button>Connect agent</Button>} />);
    expect(screen.getByRole("heading", { name: "No runs yet" })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "No runs yet" }).getAttribute("class")).toContain("font-display");
    expect(container.querySelector("svg path.stroke-accent")).not.toBeNull();
    expect(container.textContent).toContain("Runs appear once an agent starts work.");
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(container.firstElementChild?.getAttribute("class")).toContain("items-center");
    expectTokensOnly(container.innerHTML);
  });

  it("compact form drops the headline", () => {
    render(<EmptyState title="No runs" reason="Nothing here yet." compact action={<Button>Clear filter</Button>} />);
    expect(screen.queryByRole("heading")).toBeNull();
    expect(screen.getByText("Nothing here yet.")).toBeTruthy();
  });
});

describe("Skeleton", () => {
  it("pulses by opacity only and stops under reduced motion", () => {
    const { container } = render(<Skeleton shape="block" width="50%" />);
    const el = container.firstElementChild as HTMLElement;
    expect(el.getAttribute("class")).toContain("motion-safe:animate-pulse");
    expect(el.getAttribute("class")).toContain("sl-sheen-gold");
    expect(el.getAttribute("class")).toContain("bg-surface-2");
    expect(el.style.width).toBe("50%");
    expect(el.getAttribute("aria-hidden")).toBe("true");
    expectTokensOnly(container.innerHTML);
  });

  it("SkeletonRows matches the loaded row height, count and column widths", () => {
    const { container } = render(<SkeletonRows rows={5} columns={["6rem", "40%", "7rem"]} />);
    const rowsEl = [...container.querySelectorAll("[data-sl-control='skeleton-rows'] > div")];
    expect(rowsEl).toHaveLength(5);
    for (const r of rowsEl) {
      expect(r.getAttribute("class")).toContain("h-9");
      expect([...r.children].map((c) => (c as HTMLElement).style.width)).toEqual(["6rem", "40%", "7rem"]);
    }
  });

  it("region is aria-busy and adds the slow line and Retry after four seconds", () => {
    vi.useFakeTimers();
    const onRetry = vi.fn();
    render(
      <SkeletonRegion label="Loading runs" onRetry={onRetry}>
        <Skeleton />
      </SkeletonRegion>,
    );
    const region = screen.getByRole("status", { name: "Loading runs" });
    expect(region.getAttribute("aria-busy")).toBe("true");
    expect(screen.queryByText(/Still loading/)).toBeNull();
    act(() => vi.advanceTimersByTime(4000));
    expect(screen.getByText("Still loading. The server is slow to answer.")).toBeTruthy();
    screen.getByRole("button", { name: "Retry" }).click();
    expect(onRetry).toHaveBeenCalled();
  });

  it("the slow-load line offers Retry even without an onRetry (reloads the page)", () => {
    vi.useFakeTimers();
    render(
      <SkeletonRegion label="Loading">
        <Skeleton />
      </SkeletonRegion>,
    );
    act(() => vi.advanceTimersByTime(4000));
    expect(screen.getByRole("button", { name: "Retry" })).toBeTruthy();
  });

  it("Section without an id still names its region from the heading", () => {
    render(<Section title="Tokens">x</Section>);
    expect(screen.getByRole("region", { name: "Tokens" })).toBeTruthy();
  });

  it("never renders a spinner", () => {
    const { container } = render(
      <SkeletonRegion label="Loading">
        <SkeletonRows rows={2} columns={["50%"]} />
      </SkeletonRegion>,
    );
    expect(container.innerHTML).not.toMatch(/spin|spinner/i);
  });
});

describe("Row and Section are flat", () => {
  it("Row has a hairline rule, a 36 px default height and no shadow or radius", () => {
    const { container } = render(<Row>Content</Row>);
    const cls = container.firstElementChild?.getAttribute("class") ?? "";
    expect(cls).toContain("h-9");
    expect(cls.split(" ")).toEqual(expect.arrayContaining(["border-b", "border-lining-faint"]));
    expect(cls).toContain("scroll-mt-10");
    expect(cls).toContain("focus-visible:-outline-offset-2");
    expect(cls).not.toMatch(/shadow|rounded|backdrop|sl-glass/);
    expectTokensOnly(cls);
  });

  it("Row selected uses the accent-soft wash and a stronger weight", () => {
    const { container } = render(<Row selected>Content</Row>);
    const cls = container.firstElementChild?.getAttribute("class") ?? "";
    expect(cls).toContain("bg-accent-soft");
    expect(cls).toContain("border-l-accent");
    expect(cls).toContain("font-semibold");
    expect(cls).toContain("text-ink");
    expect(cls).not.toMatch(/shadow|backdrop|sl-glass/);
  });

  it("Row density maps to 32, 36 and 40 px and never exceeds 40", () => {
    const heights = (["compact", "default", "comfortable"] as const).map((density) => {
      const { container, unmount } = render(<Row density={density}>x</Row>);
      const cls = container.firstElementChild?.getAttribute("class") ?? "";
      unmount();
      return /(?:^|\s)h-(8|9|10)(?:\s|$)/.exec(cls)?.[1];
    });
    expect(heights).toEqual(["8", "9", "10"]);
  });

  it("Section is a heading over a hairline with no card chrome", () => {
    const { container } = render(
      <Section title="Tokens" count={3} action={<Button size="sm" variant="ghost">Add</Button>}>
        body
      </Section>,
    );
    const cls = container.firstElementChild?.getAttribute("class") ?? "";
    expect(cls.split(" ")).toEqual(expect.arrayContaining(["border-t", "border-lining-faint"]));
    expect(cls).not.toMatch(/shadow|rounded|bg-|backdrop|sl-glass/);
    expect(screen.getByRole("heading", { name: "Tokens" })).toBeTruthy();
    expect(container.textContent).toContain("3");
    expect(container.querySelector("header [aria-hidden] .border-accent")).not.toBeNull();
    expect(container.querySelector("header [aria-hidden] .bg-accent")).not.toBeNull();
  });
});

describe("ErrorState link retry", () => {
  it("renders a link for server components that cannot pass a callback", () => {
    render(<ErrorState title="Issues did not load" reason="The API did not answer." retryHref="/issues" />);
    const link = screen.getByRole("link", { name: "Retry" });
    expect(link.getAttribute("href")).toBe("/issues");
    expect(link.getAttribute("data-sl-control")).toBe("button");
    expect(screen.getByRole("alert").textContent).toContain("The API did not answer.");
  });
});

describe("token guard", () => {
  it("allows only the exact press scale tokens and still rejects arbitrary scale and transform motion", () => {
    expect(() => expectTokensOnly("active:scale-[0.98] motion-reduce:active:scale-100")).not.toThrow();
    expect(() => expectTokensOnly("scale-105")).toThrow();
    expect(() => expectTokensOnly("active:scale-105")).toThrow();
    expect(() => expectTokensOnly("transition-transform")).toThrow();
  });
});

describe("EmptyState mark", () => {
  it("replaces the default tally strokes when a mark is given", () => {
    const { container } = render(<EmptyState title="t" reason="r" mark={<i data-testid="mark" />} />);
    expect(screen.getByTestId("mark")).toBeTruthy();
    expect(container.querySelector("svg")).toBeNull();
  });
});
