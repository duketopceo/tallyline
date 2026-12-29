// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Menu, type MenuItem } from "../../src/react/index.ts";

afterEach(cleanup);

function items(onSelect: () => void = () => undefined): MenuItem[] {
  return [
    { id: "dup", label: "Duplicate", onSelect },
    { id: "ren", label: "Rename", onSelect },
    { id: "del", label: "Delete", onSelect, destructive: true },
    { id: "arc", label: "Archive", onSelect, disabled: true },
  ];
}

async function openMenu(user: ReturnType<typeof userEvent.setup>) {
  const trigger = screen.getByRole("button", { name: "Actions" });
  await user.click(trigger);
  return trigger;
}

describe("Menu", () => {
  it("opens focused on the first item and exposes menu semantics", async () => {
    const user = userEvent.setup();
    render(<Menu label="Actions" items={items()} />);
    const trigger = await openMenu(user);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("menu")).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Duplicate" }));
  });

  it("ArrowDown moves the active item and skips disabled ones, wrapping at the end", async () => {
    const user = userEvent.setup();
    render(<Menu label="Actions" items={items()} />);
    await openMenu(user);
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Rename" }));
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Delete" }));
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Duplicate" }));
    await user.keyboard("{ArrowUp}");
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Delete" }));
  });

  it("Home and End jump to the first and last enabled item", async () => {
    const user = userEvent.setup();
    render(<Menu label="Actions" items={items()} />);
    await openMenu(user);
    await user.keyboard("{End}");
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Delete" }));
    await user.keyboard("{Home}");
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Duplicate" }));
  });

  it("Esc closes and returns focus to the trigger", async () => {
    const user = userEvent.setup();
    render(<Menu label="Actions" items={items()} />);
    const trigger = await openMenu(user);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('typing "de" focuses "Delete" (typeahead)', async () => {
    const user = userEvent.setup();
    render(<Menu label="Actions" items={items()} />);
    await openMenu(user);
    await user.keyboard("de");
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Delete" }));
  });

  it("typeahead restarts after a pause", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const user = userEvent.setup({ advanceTimers: () => undefined });
    render(<Menu label="Actions" items={items()} />);
    await openMenu(user);
    await user.keyboard("r");
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Rename" }));
    vi.setSystemTime(Date.now() + 2000);
    await user.keyboard("d");
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Duplicate" }));
    vi.useRealTimers();
  });

  it("Enter chooses, closes and returns focus to the trigger", async () => {
    const onSelect = vi.fn();
    const user = userEvent.setup();
    render(<Menu label="Actions" items={items(onSelect)} />);
    const trigger = await openMenu(user);
    await user.keyboard("{ArrowDown}{Enter}");
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("does not choose a disabled item", async () => {
    const onSelect = vi.fn();
    const user = userEvent.setup();
    render(<Menu label="Actions" items={items(onSelect)} />);
    await openMenu(user);
    await user.click(screen.getByRole("menuitem", { name: "Archive" }));
    expect(onSelect).not.toHaveBeenCalled();
  });

  it("ArrowDown on the trigger opens the menu", async () => {
    const user = userEvent.setup();
    render(<Menu label="Actions" items={items()} />);
    screen.getByRole("button", { name: "Actions" }).focus();
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("menu")).toBeTruthy();
  });

  it("closes on an outside pointer down", async () => {
    const user = userEvent.setup();
    render(
      <div>
        <Menu label="Actions" items={items()} />
        <p>outside</p>
      </div>,
    );
    await openMenu(user);
    await user.click(screen.getByText("outside"));
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("names the menu from its trigger even when the label is not a string", async () => {
    const user = userEvent.setup();
    render(<Menu label={<span>Actions</span>} items={items()} />);
    await user.click(screen.getByRole("button", { name: "Actions" }));
    expect(screen.getByRole("menu", { name: "Actions" })).toBeTruthy();
  });

  it("keeps at most one menu open", async () => {
    const user = userEvent.setup();
    render(
      <div>
        <Menu label="First" items={items()} />
        <Menu label="Second" items={items()} />
      </div>,
    );
    await user.click(screen.getByRole("button", { name: "First" }));
    await user.click(screen.getByRole("button", { name: "Second" }));
    expect(screen.getAllByRole("menu")).toHaveLength(1);
  });

  it("styles destructive items with the urgent token and enters with the frosted sheet motion", async () => {
    const user = userEvent.setup();
    render(<Menu label="Actions" items={items()} />);
    await openMenu(user);
    expect(screen.getByRole("menuitem", { name: "Delete" }).getAttribute("class")).toContain("text-urgent");
    const cls = screen.getByRole("menu").getAttribute("class") ?? "";
    expect(cls).toContain("sl-glass-overlay");
    expect(cls).toContain("sl-bezel-deco");
    expect(cls).toContain("shadow-glass");
    expect(cls).toContain("border-[var(--sl-gold-hairline)]");
    expect(cls).toContain("duration-(--sl-duration-sheet)");
    expect(cls).toContain("ease-standard");
    expect(cls).toContain("starting:opacity-0");
    expect(cls).toContain("starting:translate-y-1");
  });
});
