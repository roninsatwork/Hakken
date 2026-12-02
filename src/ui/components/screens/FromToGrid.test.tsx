import { render, screen } from "@testing-library/react";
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
      legend={[{ key: "up", label: "Moved up a band", colour: CHART_SERIES_TEAL }, { key: "stayed", label: "Stayed" }]}
    />,
  );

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
    expect(screen.getByTitle("47 searches stayed in 1–3")).toHaveTextContent("47");
    expect(screen.getByTitle("No searches stayed in 4–10")).toHaveTextContent("0");
    expect(screen.queryByRole("link", { name: "No searches from Not ranking to 4–10" })).toBeNull();
    expect(screen.getAllByText("·")).toHaveLength(1);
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
