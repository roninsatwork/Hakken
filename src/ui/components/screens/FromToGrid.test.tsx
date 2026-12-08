import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { CHART_RAMP_INK_ON_DARK, CHART_RAMP_INK_ON_LIGHT, CHART_SERIES_AMBER, CHART_SERIES_BLUE, CHART_SERIES_TEAL, CHART_SERIES_VIOLET, inkOn } from "@/src/ui/components/charts/chartPalette";
import { FromToGrid, type FromToCell } from "./FromToGrid";

vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());

const BANDS = [{ key: "top", label: "to 1–3" }, { key: "rest", label: "to 4–10" }];
const FROM = [{ key: "none", label: "from Not ranking" }, { key: "top", label: "from 1–3" }, { key: "rest", label: "from 4–10" }];
const squares: Record<string, FromToCell> = {
  "none.top": { count: 2, text: "2", label: "2 searches from Not ranking to 1–3", colour: CHART_SERIES_BLUE, href: "/moves/none.top" },
  "none.rest": { count: 0, text: "0", label: "No searches from Not ranking to 4–10", colour: CHART_SERIES_BLUE, href: "/moves/none.rest" },
  "top.top": { count: 47, text: "47", label: "47 searches stayed in 1–3" },
  "top.rest": { count: 5, text: "5", label: "5 searches from 1–3 to 4–10", colour: CHART_SERIES_AMBER, href: "/moves/top.rest" },
  "rest.top": { count: 4, text: "4", label: "4 searches from 4–10 to 1–3", colour: CHART_SERIES_TEAL, href: "/moves/rest.top" },
  "rest.rest": { count: 0, text: "0", label: "No searches stayed in 4–10" },
};

/**
 * How many went from one place to another (2 December 2026): Position bands' moves between Google's bands, drawn by
 * hand with its squares at a fifth of their colour until then. Painted at full strength now, as every chart is.
 */
describe("FromToGrid", () => {
  const draw = () => render(
    <FromToGrid
      rows={FROM}
      columns={BANDS}
      cell={(row, column) => squares[`${row}.${column}`] ?? null}
      readout={(row, column) => <p>{`Readout for ${row} to ${column}`}</p>}
      legend={[{ key: "up", label: "Moved up a band", colour: CHART_SERIES_TEAL }, { key: "stayed", label: "Stayed" }]}
    />,
  );
  const readout = () => document.querySelector('[data-part="mouse-readout"]');

  it("paints each move's square in its colour at full strength, opening its own records", () => {
    draw();
    const up = screen.getByRole("link", { name: "4 searches from 4–10 to 1–3" });
    expect(up).toHaveAttribute("href", "/moves/rest.top");
    expect(up.style.backgroundColor).toBe("rgb(20, 184, 166)");
    expect(up.style.opacity).toBe("");
    expect(up).toHaveTextContent("4");
  });

  it("says what stayed as a plain number, even nought, and a move nothing made as a dot", () => {
    draw();
    expect(screen.getByLabelText("47 searches stayed in 1–3")).toHaveTextContent("47");
    expect(screen.getByLabelText("No searches stayed in 4–10")).toHaveTextContent("0");
    expect(screen.queryByRole("link", { name: "No searches from Not ranking to 4–10" })).toBeNull();
    expect(screen.getAllByText("·")).toHaveLength(1);
  });

  it("opens the grid's readout below the mouse when a count is pointed at, never the browser's grey label", () => {
    // Anthony, 6 December 2026: "every chart needs a hover"; 7 December, Way 3 on the Topics canvas: "Build Way 3".
    const { container } = draw();
    expect(container.querySelector("[title]")).toBeNull();
    expect(readout()).toBeNull();
    const square = screen.getByRole("link", { name: "5 searches from 1–3 to 4–10" });
    fireEvent.mouseEnter(square);
    fireEvent.mouseMove(container.querySelector('[data-part="from-to-grid"] > div')!, { clientX: 40, clientY: 30 });
    expect(readout()).toHaveTextContent("Readout for top to rest");
    expect(screen.queryByRole("tooltip")).toBeNull();
    // Below the mouse, never above it, so it never covers the names along the top.
    expect((readout() as HTMLElement).style.top).toBe("44px");
    expect((readout() as HTMLElement).style.transform).toBe("");
  });

  it("outlines the count pointed at, steps the rest back and lights its row's and column's names", () => {
    draw();
    const square = screen.getByRole("link", { name: "5 searches from 1–3 to 4–10" });
    fireEvent.mouseEnter(square);
    expect(square.className).toContain("outline-foreground");
    expect(square.className).not.toContain("opacity-35");
    expect(screen.getByRole("link", { name: "4 searches from 4–10 to 1–3" }).className).toContain("opacity-35");
    expect(screen.getByLabelText("47 searches stayed in 1–3").className).toContain("opacity-35");
    expect(screen.getByText("from 1–3").className).toContain("text-foreground");
    expect(screen.getByText("to 4–10").className).toContain("text-foreground");
    expect(screen.getByText("from 4–10").className).toContain("text-secondary");
    expect(screen.getByText("to 1–3").className).toContain("text-secondary");
  });

  it("lets go on a dot, a name or leaving the grid, and keeps hold crossing the gaps between squares", () => {
    const { container } = draw();
    const area = container.querySelector('[data-part="from-to-grid"] > div')!;
    fireEvent.mouseEnter(screen.getByRole("link", { name: "5 searches from 1–3 to 4–10" }));
    fireEvent.mouseMove(area, { clientX: 40, clientY: 30 });
    expect(readout()).not.toBeNull();
    fireEvent.mouseEnter(screen.getByText("·"));
    expect(readout()).toBeNull();
    fireEvent.mouseEnter(screen.getByRole("link", { name: "4 searches from 4–10 to 1–3" }));
    expect(readout()).toHaveTextContent("Readout for rest to top");
    fireEvent.mouseEnter(screen.getByText("from Not ranking"));
    expect(readout()).toBeNull();
    fireEvent.mouseEnter(screen.getByLabelText("47 searches stayed in 1–3"));
    expect(readout()).toHaveTextContent("Readout for top to top");
    fireEvent.mouseLeave(area);
    expect(readout()).toBeNull();
  });

  it("opens the readout at a count with keyboard focus, and Escape or leaving it closes it", () => {
    draw();
    const square = screen.getByRole("link", { name: "2 searches from Not ranking to 1–3" });
    fireEvent.focus(square);
    expect(readout()).toHaveTextContent("Readout for none to top");
    expect(square.className).toContain("outline-foreground");
    fireEvent.keyDown(square, { key: "Escape" });
    expect(readout()).toBeNull();
    fireEvent.focus(square);
    fireEvent.blur(square);
    expect(readout()).toBeNull();
  });

  it("names its rows, its columns and each colour in words", () => {
    draw();
    for (const words of ["from Not ranking", "from 1–3", "from 4–10", "to 1–3", "to 4–10", "Moved up a band", "Stayed"]) {
      expect(screen.getByText(words)).toBeInTheDocument();
    }
  });

  it("writes a square's number in whichever ink reads on its colour", () => {
    expect(inkOn(CHART_SERIES_AMBER)).toBe(CHART_RAMP_INK_ON_LIGHT);
    expect(inkOn(CHART_SERIES_TEAL)).toBe(CHART_RAMP_INK_ON_LIGHT);
    expect(inkOn(CHART_SERIES_VIOLET)).toBe(CHART_RAMP_INK_ON_LIGHT);
    expect(inkOn("#1d4ed8")).toBe(CHART_RAMP_INK_ON_DARK);
  });
});
