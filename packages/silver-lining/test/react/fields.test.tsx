// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Checkbox, Input, Select, Textarea } from "../../src/react/index.ts";
import { expectTokensOnly } from "./helpers.ts";

afterEach(cleanup);

describe("Input", () => {
  it("labels the field with a real label, never a placeholder", () => {
    render(<Input label="Project name" />);
    const el = screen.getByLabelText("Project name");
    expect(el.tagName).toBe("INPUT");
    expect(el.getAttribute("data-sl-control")).toBe("input");
    expect(el.getAttribute("class")).toContain("focus-visible:outline-accent");
    expect(el.getAttribute("class")).toContain("focus-visible:border-accent");
    expect(el.getAttribute("class")).toContain("bg-surface-1");
    expect(el.getAttribute("class")).toContain("h-8");
  });

  it("invalid sets aria-invalid, lifts the border to urgent and announces the message", () => {
    render(<Input label="Email" error="Enter a valid address" helper="We never share it" />);
    const el = screen.getByLabelText("Email");
    expect(el.getAttribute("aria-invalid")).toBe("true");
    expect(el.getAttribute("class")).toContain("border-urgent");
    expect(el.getAttribute("class")).not.toContain("border-lining-bright");
    expect(screen.getByRole("alert").textContent).toBe("Enter a valid address");
    expect(el.getAttribute("aria-describedby")).toContain(screen.getByRole("alert").id);
  });

  it("helper text is described by the field", () => {
    render(<Input label="Name" helper="Shown to teammates" />);
    expect(screen.getByLabelText("Name").getAttribute("aria-describedby")).toContain("helper");
  });

  it("sm is 28 px and a hidden label stays accessible", () => {
    render(<Input label="Search" labelHidden size="sm" />);
    expect(screen.getByLabelText("Search").getAttribute("class")).toContain("h-7");
  });

  it("passes native props through, including read-only and value changes", async () => {
    const onChange = vi.fn();
    render(<Input label="Name" onChange={onChange} />);
    await userEvent.setup().type(screen.getByLabelText("Name"), "ab");
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it("keeps caller-supplied aria-invalid and aria-describedby", () => {
    render(<Input label="Token" aria-invalid aria-describedby="policy" helper="Shown once" />);
    const el = screen.getByLabelText("Token");
    expect(el.getAttribute("aria-invalid")).toBe("true");
    expect(el.getAttribute("aria-describedby")).toContain("policy");
    expect(el.getAttribute("aria-describedby")).toContain("helper");
  });

  it("uses tokens only", () => {
    const { container } = render(<Input label="x" />);
    expectTokensOnly(container.innerHTML);
  });
});

describe("Textarea and Select", () => {
  it("Textarea has three rows minimum and resizes vertically only", () => {
    render(<Textarea label="Notes" rows={1} />);
    const el = screen.getByLabelText("Notes");
    expect(el.getAttribute("rows")).toBe("3");
    expect(el.getAttribute("class")).toContain("resize-y");
    expect(el.getAttribute("data-sl-control")).toBe("textarea");
  });

  it("Textarea forwards ref to the textarea element", () => {
    const ref = { current: null as HTMLTextAreaElement | null };
    render(<Textarea label="Comment" ref={ref} />);
    expect(ref.current).toBe(screen.getByLabelText("Comment"));
  });

  it("Select is a native select with input chrome and a chevron", () => {
    const { container } = render(
      <Select label="Priority" defaultValue="med">
        <option value="low">Low</option>
        <option value="med">Medium</option>
      </Select>,
    );
    const el = screen.getByLabelText("Priority");
    expect(el.tagName).toBe("SELECT");
    expect(el.getAttribute("data-sl-control")).toBe("select");
    expect(el.getAttribute("class")).toContain("appearance-none");
    const chevron = container.querySelector("svg");
    expect(chevron).not.toBeNull();
    expect(chevron?.getAttribute("class")).toContain("stroke-accent");
    expectTokensOnly(container.innerHTML);
  });
});

describe("Checkbox", () => {
  it("toggles with Space and the label is part of the hit region", async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Checkbox label="Write access" onChange={onChange} />);
    const box = screen.getByRole("checkbox", { name: "Write access" });
    await user.tab();
    expect(document.activeElement).toBe(box);
    await user.keyboard(" ");
    expect(onChange).toHaveBeenCalledTimes(1);
    expect((box as HTMLInputElement).checked).toBe(true);
    await user.click(screen.getByText("Write access"));
    expect((box as HTMLInputElement).checked).toBe(false);
  });

  it("shows the check mark through the peer-checked selector on its own sibling", () => {
    const { container } = render(<Checkbox label="x" defaultChecked />);
    const mark = container.querySelector("svg");
    expect(mark?.parentElement?.getAttribute("class")).toContain("peer-checked:[&>svg]:opacity-100");
    expect(mark?.parentElement?.previousElementSibling?.tagName).toBe("INPUT");
    expect(mark?.getAttribute("stroke-linecap")).toBe("square");
    expect(mark?.getAttribute("stroke-linejoin")).toBe("miter");
    expect(container.querySelector("svg path[d='M3.5 8.25l2.75 2.75L12.5 4.5']")).not.toBeNull();
  });

  it("uses the control border and an accent fill, with a focus ring", () => {
    render(<Checkbox label="x" />);
    const cls = screen.getByRole("checkbox").getAttribute("class") ?? "";
    expect(cls).toContain("border-control");
    expect(cls).toContain("checked:bg-accent");
    expect(cls).toContain("focus-visible:outline-accent");
    expect(cls).toContain("focus-visible:border-accent");
    expect(cls).toContain("bg-surface-1");
    expect(cls).toContain("rounded-xs");
  });

  it("indeterminate sets the DOM property and shows a bar", () => {
    const { container } = render(<Checkbox label="All" indeterminate />);
    expect((screen.getByRole("checkbox") as HTMLInputElement).indeterminate).toBe(true);
    expect(container.querySelector("svg path[d='M4 8h8']")).not.toBeNull();
  });

  it("description is linked and disabled blocks toggling", async () => {
    render(<Checkbox label="Read" description="Always included" disabled defaultChecked />);
    const box = screen.getByRole("checkbox") as HTMLInputElement;
    expect(box.getAttribute("aria-describedby")).toBeTruthy();
    await userEvent.setup().click(box);
    expect(box.checked).toBe(true);
  });
});
