// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { IconButton } from "../../src/react/index.ts";
import { expectTokensOnly } from "./helpers.ts";

afterEach(cleanup);

describe("IconButton", () => {
  it("is named by its label, shows it with the shortcut in a tooltip, and carries the contract", () => {
    const { container } = render(<IconButton label="Close panel" shortcut="Esc" icon={<svg />} />);
    const btn = screen.getByRole("button", { name: "Close panel" });
    expect(btn.getAttribute("data-sl-control")).toBe("icon-button");
    expect(btn.getAttribute("aria-keyshortcuts")).toBe("Esc");
    expect(btn.getAttribute("class")).toContain("focus-visible:outline-accent");
    expect(btn.getAttribute("class")).toContain("active:scale-[0.98]");
    expect(container.textContent).toContain("Close panel");
    expect(container.textContent).toContain("Esc");
    expectTokensOnly(container.innerHTML);
  });

  it("reveals the tooltip on hover and keyboard focus only", () => {
    const { container } = render(<IconButton label="Close" icon={<svg />} />);
    const tip = container.querySelector("[aria-hidden].hidden");
    expect(tip?.getAttribute("class")).toContain("sl-glass-popover");
    expect(tip?.getAttribute("class")).toContain("shadow-glass");
    expect(tip?.getAttribute("class")).toContain("max-w-[calc(100vw-1rem)]");
    expect(tip?.getAttribute("class")).toContain("whitespace-normal");
    expect(tip?.getAttribute("class")).toContain("group-hover:block");
    expect(tip?.getAttribute("class")).toContain("group-has-[:focus-visible]:block");
  });

  it("sizes md 32 px and sm 28 px", () => {
    render(<IconButton label="a" icon={<svg />} />);
    render(<IconButton label="b" size="sm" icon={<svg />} />);
    expect(screen.getByRole("button", { name: "a" }).getAttribute("class")).toContain("size-8");
    expect(screen.getByRole("button", { name: "b" }).getAttribute("class")).toContain("size-7");
  });

  it("ignores clicks when disabled", () => {
    const onClick = vi.fn();
    render(<IconButton label="x" icon={<svg />} disabled onClick={onClick} />);
    screen.getByRole("button").click();
    expect(onClick).not.toHaveBeenCalled();
  });
});
