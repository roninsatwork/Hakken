import { fireEvent, renderWithProviders as render, screen } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useScreenDay } from "@/src/test/realTime";
import { YearBars } from "./YearBars";
import { YearChart, lastTwelveMonths } from "./YearChart";

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
vi.mock("next/navigation", async () => (await import("@/src/test/screenMocks")).nextNavigation({ siteId: "site_1" }));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));

beforeEach(() => useScreenDay("2026-11-28"));
afterEach(() => vi.useRealTimers());

const MONTHS = lastTwelveMonths("2026-11-28");
const MEASURES = [{ key: "visits", name: "Estimated visits" }, { key: "keywords", name: "Keywords" }, { key: "strength", name: "Website strength" }];
const own = (month: string, measure: string) => (month >= "2026-06" ? { visits: 900, keywords: 700, strength: 290 }[measure] ?? null : null);

/** This month and the 11 before it, whatever the dates say (visibility-overview-way-1-plan-2026-11-28.md). */
describe("the last 12 months", () => {
  it("runs from 11 months back to this month, across a year's end", () => {
    expect(lastTwelveMonths("2026-11-28")).toEqual(["2025-12", "2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"]);
    expect(lastTwelveMonths("2026-01-03")[0]).toBe("2025-02");
  });
});

/**
 * The year chart (Anthony, 28 November 2026: "make it a standard chart we can reuse"): its ways of drawing in a Compare
 * menu ("make this a drop down too please"), and the figures in a Show tick list, never a row of tick boxes ("too many
 * ticks that should be in a multi-select drop down").
 */
describe("the year chart", () => {
  const draw = (props: Partial<Parameters<typeof YearChart>[0]> = {}) => render(
    <YearChart title="Performance" exportName="site-performance" host="ronins.co.uk" months={MONTHS} measures={MEASURES} opening={["visits", "keywords"]} own={own} {...props} />,
  );

  it("opens on the website's own figures, the ones ticked to start named in the Show menu, and no tick boxes", () => {
    draw();
    expect(screen.getByRole("combobox", { name: "Compare" })).toHaveValue("you");
    // The Show menu names itself alone; its ticks are the two it opens on.
    fireEvent.click(screen.getByRole("button", { name: /^Show/ }));
    expect(screen.getByRole("checkbox", { name: "Estimated visits" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Keywords" })).toBeChecked();
    fireEvent.click(screen.getByRole("button", { name: /^Show/ }));
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.getByText("The last 12 months, whatever dates you choose. Each line has its own scale.")).toBeInTheDocument();
  });

  it("offers Competitors and Last year only when it has their figures", () => {
    draw();
    expect([...(screen.getByRole("combobox", { name: "Compare" }) as HTMLSelectElement).options].map((option) => option.value)).toEqual(["you"]);
  });

  it("draws one figure for the website and the websites it tracks, picked in a Websites tick list, and says so", () => {
    const told = vi.fn();
    draw({
      tracked: {
        websites: [{ key: "w1", name: "ronins.co.uk", isYou: true }, { key: "w2", name: "chilliapple.co.uk", isYou: false }],
        measures: ["visits", "keywords"],
        value: () => 100,
      },
      onLinesChange: told,
    });
    fireEvent.change(screen.getByRole("combobox", { name: "Compare" }), { target: { value: "tracked" } });
    expect(told).toHaveBeenCalledWith("tracked");
    expect(screen.getByRole("combobox", { name: "Show" })).toHaveValue("visits");
    // Only the figures counted the same way for every website.
    expect([...(screen.getByRole("combobox", { name: "Show" }) as HTMLSelectElement).options].map((option) => option.value)).toEqual(["visits", "keywords"]);
    expect(screen.getByRole("button", { name: "Websites: Every website" })).toBeInTheDocument();
    expect(screen.getByText("The last 12 months, whatever dates you choose.")).toBeInTheDocument();
  });

  it("sets this year against last, with one figure picked", () => {
    draw({ years: () => 5 });
    fireEvent.change(screen.getByRole("combobox", { name: "Compare" }), { target: { value: "years" } });
    expect(screen.getByRole("combobox", { name: "Show" })).toHaveValue("visits");
    expect(screen.getByText("This year against last year, month by month.")).toBeInTheDocument();
  });
});

/** The year's bars (Anthony, 28 November 2026: "keep this chart please and make it reusable"), its parts in a tick list. */
describe("the year's bars", () => {
  it("picks its parts in a tick list named by the page, every part ticked to start", () => {
    render(
      <YearBars
        title="Organic positions"
        exportName="site-positions"
        months={MONTHS}
        pick="Positions"
        parts={[{ key: "top", name: "1–3", colour: "#f97316" }, { key: "rest", name: "4–10", colour: "#3b82f6" }]}
        value={(month) => (month === "2026-11" ? 5 : null)}
      />,
    );
    expect(screen.getByRole("button", { name: "Positions" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Positions" }));
    expect(screen.getAllByRole("checkbox").map((box) => (box as HTMLInputElement).checked)).toEqual([true, true]);
  });

  it("says it fills in as checks come, with nothing in any month", () => {
    render(<YearBars title="Organic positions" exportName="site-positions" months={MONTHS} pick="Positions" parts={[{ key: "top", name: "1–3", colour: "#f97316" }]} value={() => null} />);
    expect(screen.queryByRole("img")).toBeNull();
  });
});
