import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CELL_PAD, ColumnWidth, FoldLines } from "./FoldLines";

/** The lines opened under a table's row sit under the table's own columns: each fixed column the same width in both. */
describe("FoldLines", () => {
  const rows = [{ name: "A guide", kind: "Guide" }, { name: "A case study", kind: "Case study" }];

  it("draws a line for each row, its name first, then each column at the table's width", () => {
    const { container } = render(<FoldLines rows={rows} rowKey={(row) => row.name} name={(row) => row.name} columns={[{ key: "kind", width: 120, cell: (row) => row.kind }, { key: "n", width: 100, align: "right", cell: () => "5" }]} />);
    const lines = container.querySelectorAll('[data-part="fold-lines"] > div');
    expect(lines).toHaveLength(2);
    expect(screen.getByText("A case study")).toBeInTheDocument();
    const cells = lines[0].querySelectorAll(":scope > div");
    expect((cells[1] as HTMLElement).style.width).toBe("120px");
    // The last column sits against the table's edge, as its cell does, and a right column lines up right.
    expect((cells[2] as HTMLElement).style.marginRight).toBe("-16px");
    expect(cells[2].className).toContain("text-right");
  });

  it("a table's cell gives its contents the same width, less the cell's padding", () => {
    const { container } = render(<ColumnWidth width={120} right>x</ColumnWidth>);
    const box = container.firstElementChild as HTMLElement;
    expect(box.style.width).toBe(`${120 - CELL_PAD}px`);
    expect(box.className).toContain("ml-auto");
  });
});
