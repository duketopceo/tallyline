// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Button, ButtonLink, buttonClass, type ButtonVariant } from "../../src/react/index.ts";
import { expectTokensOnly } from "./helpers.ts";

afterEach(cleanup);

const VARIANTS: ButtonVariant[] = ["primary", "secondary", "ghost", "danger"];

describe("Button variants and sizes", () => {
  for (const variant of VARIANTS) {
    for (const size of ["sm", "md"] as const) {
      it(`${variant} ${size} uses tokens only and carries the control contract`, () => {
        render(<Button variant={variant} size={size}>Save</Button>);
        const el = screen.getByRole("button", { name: "Save" });
        const cls = el.getAttribute("class") ?? "";
        expectTokensOnly(cls);
        expect(el.getAttribute("data-sl-control")).toBe("button");
        expect(cls).toContain("focus-visible:outline-accent");
        expect(cls).toContain("focus-visible:outline-2");
        expect(cls).toContain(size === "sm" ? "h-7" : "h-8");
        expect(cls).toContain("duration-(--duration-fast)");
        expect(cls).toContain("ease-standard");
        expect(cls).toContain("before:absolute");
        expect(cls).toContain("max-[480px]:before:min-w-11");
        expect(cls).toContain("active:scale-[0.98]");
        expect(cls).toContain("motion-reduce:active:scale-100");
        expect(cls).not.toContain("overflow-hidden");
        if (variant === "ghost") {
          expect(cls).not.toContain("after:bg-[var(--sl-specular-top)]");
        } else {
          expect(cls).toContain("after:bg-[var(--sl-specular-top)]");
        }
      });
    }
  }

  it("primary class list is stable", () => {
    expect(buttonClass({ variant: "primary", size: "md" })).toMatchInlineSnapshot(`"inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap rounded-sm text-body font-medium relative before:absolute before:left-1/2 before:top-1/2 before:h-full before:w-full before:-translate-x-1/2 before:-translate-y-1/2 max-[480px]:before:min-h-11 max-[480px]:before:min-w-11 pointer-coarse:before:min-h-11 pointer-coarse:before:min-w-11 active:scale-[0.98] motion-reduce:active:scale-100 transition-colors duration-(--duration-fast) ease-standard motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent h-8 px-3 py-1.5 border border-accent bg-accent text-on-accent hover:border-accent-hover hover:bg-accent-hover active:border-accent-pressed active:bg-accent-pressed after:pointer-events-none after:absolute after:inset-x-1 after:top-0 after:h-px after:bg-[var(--sl-specular-top)] sl-sheen-gold aria-disabled:bg-none disabled:bg-none aria-disabled:pointer-events-none aria-disabled:border aria-disabled:border-lining-faint aria-disabled:bg-transparent aria-disabled:text-ink-disabled aria-disabled:after:hidden disabled:pointer-events-none disabled:border disabled:border-lining-faint disabled:bg-transparent disabled:text-ink-disabled disabled:after:hidden"`);
  });
  it("secondary class list is stable", () => {
    expect(buttonClass({ variant: "secondary", size: "md" })).toMatchInlineSnapshot(`"inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap rounded-sm text-body font-medium relative before:absolute before:left-1/2 before:top-1/2 before:h-full before:w-full before:-translate-x-1/2 before:-translate-y-1/2 max-[480px]:before:min-h-11 max-[480px]:before:min-w-11 pointer-coarse:before:min-h-11 pointer-coarse:before:min-w-11 active:scale-[0.98] motion-reduce:active:scale-100 transition-colors duration-(--duration-fast) ease-standard motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent h-8 px-3 py-1.5 border border-lining bg-surface-2 text-ink hover:border-[var(--sl-gold-hairline)] hover:bg-surface-3 active:bg-surface-4 after:pointer-events-none after:absolute after:inset-x-1 after:top-0 after:h-px after:bg-[var(--sl-specular-top)] aria-disabled:pointer-events-none aria-disabled:border aria-disabled:border-lining-faint aria-disabled:bg-transparent aria-disabled:text-ink-disabled aria-disabled:after:hidden disabled:pointer-events-none disabled:border disabled:border-lining-faint disabled:bg-transparent disabled:text-ink-disabled disabled:after:hidden"`);
  });
  it("ghost class list is stable", () => {
    expect(buttonClass({ variant: "ghost", size: "sm" })).toMatchInlineSnapshot(`"inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap rounded-sm text-body font-medium relative before:absolute before:left-1/2 before:top-1/2 before:h-full before:w-full before:-translate-x-1/2 before:-translate-y-1/2 max-[480px]:before:min-h-11 max-[480px]:before:min-w-11 pointer-coarse:before:min-h-11 pointer-coarse:before:min-w-11 active:scale-[0.98] motion-reduce:active:scale-100 transition-colors duration-(--duration-fast) ease-standard motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent h-7 px-2.5 py-1 text-ink-subtle hover:bg-surface-2 hover:text-ink active:bg-surface-3 aria-disabled:pointer-events-none aria-disabled:border aria-disabled:border-lining-faint aria-disabled:bg-transparent aria-disabled:text-ink-disabled aria-disabled:after:hidden disabled:pointer-events-none disabled:border disabled:border-lining-faint disabled:bg-transparent disabled:text-ink-disabled disabled:after:hidden"`);
  });
  it("danger class list is stable", () => {
    expect(buttonClass({ variant: "danger", size: "md" })).toMatchInlineSnapshot(`"inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap rounded-sm text-body font-medium relative before:absolute before:left-1/2 before:top-1/2 before:h-full before:w-full before:-translate-x-1/2 before:-translate-y-1/2 max-[480px]:before:min-h-11 max-[480px]:before:min-w-11 pointer-coarse:before:min-h-11 pointer-coarse:before:min-w-11 active:scale-[0.98] motion-reduce:active:scale-100 transition-colors duration-(--duration-fast) ease-standard motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent h-8 px-3 py-1.5 border border-lining text-urgent hover:border-urgent hover:bg-urgent-soft active:bg-urgent-soft after:pointer-events-none after:absolute after:inset-x-1 after:top-0 after:h-px after:bg-[var(--sl-specular-top)] aria-disabled:pointer-events-none aria-disabled:border aria-disabled:border-lining-faint aria-disabled:bg-transparent aria-disabled:text-ink-disabled aria-disabled:after:hidden disabled:pointer-events-none disabled:border disabled:border-lining-faint disabled:bg-transparent disabled:text-ink-disabled disabled:after:hidden"`);
  });
  it("solid danger is the confirmation-dialog fill", () => {
    const cls = buttonClass({ variant: "danger", solid: true });
    expect(cls).toContain("bg-urgent");
    expect(cls).toContain("text-on-accent");
    expect(cls).toContain("after:bg-[var(--sl-specular-top)]");
    expectTokensOnly(cls);
  });
  it("only the danger variant takes the solid fill", () => {
    expect(buttonClass({ variant: "primary", solid: true })).not.toContain("bg-urgent");
  });

  it("primary carries the burnished gold sheen and drops it when inert", () => {
    const cls = buttonClass({ variant: "primary" });
    expect(cls).toContain("sl-sheen-gold");
    expect(cls).toContain("aria-disabled:bg-none");
    expect(cls).toContain("disabled:bg-none");
    expect(buttonClass({ variant: "primary", sheen: false })).not.toContain("sl-sheen-gold");
    render(<Button variant="primary" sheen={false}>Save</Button>);
    const flat = screen.getByRole("button", { name: "Save" });
    expect(flat.getAttribute("class")).not.toContain("sl-sheen-gold");
    cleanup();
    render(<Button variant="primary" disabled>Save</Button>);
    const el = screen.getByRole("button", { name: "Save" });
    expect(el.getAttribute("class")).not.toContain("sl-sheen-gold");
    expect(el.getAttribute("class")).toContain("aria-disabled:bg-none");
  });
  it("renders a leading icon hidden from the accessibility tree and a trailing keycap", () => {
    render(<Button icon={<svg data-testid="i" />} kbd="C">New</Button>);
    expect(screen.getByRole("button", { name: /New/ }).querySelector("kbd")?.textContent).toBe("C");
    expect(screen.getByTestId("i").closest("[aria-hidden]")).not.toBeNull();
  });
});

describe("Button loading", () => {
  it("sets aria-busy, keeps the label in layout and ignores clicks", async () => {
    const onClick = vi.fn();
    render(<Button loading loadingLabel="Saving…" onClick={onClick}>Save</Button>);
    const el = screen.getByRole("button");
    expect(el.getAttribute("aria-busy")).toBe("true");
    expect(el.textContent).toContain("Saving…");
    // the real label stays in layout (invisible) so the width does not change
    expect(el.querySelector(".invisible")?.textContent).toBe("Save");
    await userEvent.setup().click(el);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("blocks form submission while loading", async () => {
    const onSubmit = vi.fn((e: { preventDefault: () => void }) => e.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <Button type="submit" loading>Save</Button>
      </form>,
    );
    await userEvent.setup().click(screen.getByRole("button"));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("uses an opacity pulse that stops under reduced motion, and no spinner", () => {
    render(<Button loading>Save</Button>);
    const el = screen.getByRole("button");
    expect(el.innerHTML).toContain("motion-safe:animate-pulse");
    expect(el.querySelector("svg")).toBeNull();
  });
});

describe("Button disabled", () => {
  it("uses aria-disabled, stays focusable and does not fire onClick", async () => {
    const onClick = vi.fn();
    render(<Button disabled onClick={onClick}>Delete</Button>);
    const el = screen.getByRole("button");
    expect(el.getAttribute("aria-disabled")).toBe("true");
    expect(el.hasAttribute("disabled")).toBe(false);
    el.focus();
    expect(document.activeElement).toBe(el);
    el.click();
    expect(onClick).not.toHaveBeenCalled();
  });

  it("fires onClick when enabled", async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Go</Button>);
    await userEvent.setup().click(screen.getByRole("button"));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe("ButtonLink", () => {
  it("renders an anchor with the button contract", () => {
    render(<ButtonLink href="/x" variant="primary">Open</ButtonLink>);
    const el = screen.getByRole("link", { name: "Open" });
    expect(el.getAttribute("data-sl-control")).toBe("button");
    expect(el.getAttribute("class")).toContain("focus-visible:outline-accent");
    expect(el.getAttribute("class")).toContain("sl-sheen-gold");
  });

  it("drops the sheen when the link is aria-disabled or opted out", () => {
    render(<ButtonLink href="/x" variant="primary" aria-disabled>Open</ButtonLink>);
    const el = screen.getByRole("link", { name: "Open" });
    expect(el.getAttribute("class")).not.toContain("sl-sheen-gold");
    cleanup();
    render(<ButtonLink href="/x" variant="primary" sheen={false}>Open</ButtonLink>);
    const flat = screen.getByRole("link", { name: "Open" });
    expect(flat.getAttribute("class")).not.toContain("sl-sheen-gold");
    expect(flat.getAttribute("class")).toContain("bg-accent");
  });
});

describe("Button server rendering", () => {
  it("attaches no event handler to an enabled button without onClick, so server components can render it", () => {
    const el = Button({ children: "Go" });
    expect(el.props.onClick).toBeUndefined();
  });

  it("an inert button carries no handler either, and never submits", () => {
    for (const inert of [{ loading: true }, { disabled: true }]) {
      const el = Button({ children: "Go", type: "submit", onClick: () => undefined, ...inert });
      expect(el.props.onClick).toBeUndefined();
      expect(el.props.type).toBe("button");
    }
  });
});
