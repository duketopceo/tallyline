// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Table, type Column } from "../../src/react/index.ts";
import { expectTokensOnly } from "./helpers.ts";

afterEach(cleanup);

interface Run { id: string; title: string; duration: string; checks: number }
const rows: Run[] = [
  { id: "r1", title: "Wire the follow read model into the project screen with a long title", duration: "4m", checks: 12 },
  { id: "r2", title: "Second", duration: "1h 02m", checks: 3 },
];
const columns: Column<Run>[] = [
  { key: "id", header: "Run", width: "6rem", mono: true, cell: (r) => r.id },
  { key: "title", header: "Title", width: "40%", cell: (r) => r.title },
  { key: "duration", header: "Duration", width: "7rem", numeric: true, sortable: true, cell: (r) => r.duration },
  { key: "checks", header: "Checks", width: "5rem", numeric: true, cell: (r) => r.checks },
];

describe("Table", () => {
  it("gives numeric columns tabular-nums, right alignment and mono", () => {
    render(<Table label="Runs" columns={columns} rows={rows} rowKey={(r) => r.id} />);
    const cells = screen.getAllByRole("cell");
    const duration = cells.find((c) => c.textContent === "4m");
    expect(duration?.getAttribute("class")).toContain("tabular-nums");
    expect(duration?.getAttribute("class")).toContain("text-right");
    expect(duration?.getAttribute("class")).toContain("font-mono");
    expect(screen.getByRole("table").getAttribute("class")).toContain("tabular-nums");
    expect(screen.getByRole("columnheader", { name: "Checks" }).getAttribute("class")).toContain("text-right");
  });

  it("has a sticky 32 px header, fixed layout and fixed widths", () => {
    const { container } = render(<Table label="Runs" columns={columns} rows={rows} rowKey={(r) => r.id} />);
    expect(container.querySelector("thead")?.getAttribute("class")).toContain("sticky");
    expect(container.querySelector("thead tr")?.getAttribute("class")).toContain("h-8");
    const table = screen.getByRole("table");
    expect(table.getAttribute("class")).toContain("table-fixed");
    expect(table.getAttribute("class")).toContain("border-separate");
    expect(table.getAttribute("class")).toContain("border-spacing-0");
    expect(screen.getByRole("columnheader", { name: "Run" }).getAttribute("class")).toContain("sl-glass-chrome");
    expect([...container.querySelectorAll("col")].map((c) => (c as HTMLElement).style.width)).toEqual(["6rem", "40%", "7rem", "5rem"]);
  });

  it("truncates long cells and carries a title", () => {
    render(<Table label="Runs" columns={columns} rows={rows} rowKey={(r) => r.id} />);
    const cell = screen.getByTitle(rows[0]!.title);
    expect(cell.getAttribute("class")).toContain("truncate");
  });

  it("scrolls horizontally only inside a labelled region at 480 px and narrower", () => {
    render(<Table label="Runs" columns={columns} rows={rows} rowKey={(r) => r.id} />);
    const region = screen.getByRole("region", { name: "Runs" });
    const cls = region.getAttribute("class") ?? "";
    expect(cls).toContain("overflow-x-clip");
    expect(cls).toContain("max-[480px]:overflow-x-auto");
    expect(cls).not.toMatch(/(^|\s)overflow-x-(auto|scroll)/);
    expect(region.getAttribute("tabindex")).toBe("0");
    expect(region.hasAttribute("data-scroll-x")).toBe(true);
  });

  it("uses hairline rows with separate border spacing, no zebra, gaps or vertical cell borders", () => {
    const { container } = render(<Table label="Runs" columns={columns} rows={rows} rowKey={(r) => r.id} />);
    const html = container.innerHTML;
    expect(html).not.toMatch(/odd:|even:|divide-x|space-y|gap-y/);
    for (const tr of container.querySelectorAll("tbody tr")) {
      expect(tr.getAttribute("class")).toContain("border-lining-faint");
      expect(tr.getAttribute("class")).toContain("h-9");
      expect(tr.getAttribute("class")).toContain("scroll-mt-10");
    }
    for (const td of container.querySelectorAll("td")) {
      const cls = td.getAttribute("class") ?? "";
      expect(cls).toContain("border-b border-lining-faint");
      expect(cls).not.toMatch(/(?:^|\s)border-(?:l|r|x)(?:-|\s|$)/);
    }
    for (const th of container.querySelectorAll("th")) {
      expect(th.getAttribute("class")).toContain("sl-glass-chrome");
      expect(th.getAttribute("class")).toContain("border-b border-lining-faint");
    }
    expectTokensOnly(html);
  });

  it("marks the sorted header with aria-sort and reports sort clicks", async () => {
    const onSort = vi.fn();
    render(<Table label="Runs" columns={columns} rows={rows} rowKey={(r) => r.id} sort={{ key: "duration", direction: "ascending" }} onSortChange={onSort} />);
    const header = screen.getByRole("columnheader", { name: /Duration/ });
    expect(header.getAttribute("aria-sort")).toBe("ascending");
    await userEvent.setup().click(within(header).getByRole("button"));
    expect(onSort).toHaveBeenCalledWith("duration");
  });

  it("styles the selected row with the row selected state", () => {
    const { container } = render(<Table label="Runs" columns={columns} rows={rows} rowKey={(r) => r.id} selectedKey="r2" />);
    const selected = container.querySelector("tbody tr[data-selected]");
    expect(selected?.getAttribute("class")).toContain("bg-accent-soft");
    expect(selected?.getAttribute("class")).toContain("border-l-accent");
    expect(selected?.getAttribute("class")).toContain("font-semibold");
  });

  it("honours row density", () => {
    const { container } = render(<Table label="Runs" columns={columns} rows={rows} rowKey={(r) => r.id} density="compact" />);
    expect(container.querySelector("tbody tr")?.getAttribute("class")).toContain("h-8");
  });
});
