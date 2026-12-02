import { fireEvent, renderWithProviders as render, screen, within } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CHART_SERIES_AMBER, CHART_SERIES_ORANGE } from "@/src/ui/components/charts/chartPalette";
import { useScreenDay } from "@/src/test/realTime";
import { RIVAL_COLOURS, type SiteSeries } from "@/src/ui/components/charts/SiteCharts";
import { YearChart, lastTwelveMonths } from "./YearChart";

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
vi.mock("next/navigation", async () => (await import("@/src/test/screenMocks")).nextNavigation({ siteId: "site_1" }));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));

// The lines the chart is handed, written out: the chart itself draws nothing at jsdom's width of nothing.
vi.mock("@/src/ui/components/charts/SiteCharts", async (original) => ({
  ...(await original<typeof import("@/src/ui/components/charts/SiteCharts")>()),
  SiteLineChart: ({ series }: { series: SiteSeries[] }) => (
    <ul aria-label="Lines drawn">{series.map((line) => <li key={line.key} data-colour={line.colour}>{`${line.name}${line.dashed ? " (dashed)" : ""}`}</li>)}</ul>
  ),
}));

beforeEach(() => useScreenDay("2026-11-28"));
afterEach(() => vi.useRealTimers());

/**
 * A website and its competitors, each a solid line (Anthony, 2 December 2026: "the brightness needs to be similar"). Thin
 * dashed rivals drew Visibility's charts faint beside Generative Search's, and a dashed line means an earlier period
 * everywhere else in the app. Yours is orange wherever it comes in the list, and no rival takes amber beside it.
 */
describe("a website beside its competitors", () => {
  it("draws every website solid, yours in orange and the rest in the rivals' colours", () => {
    render(
      <YearChart
        title="Your profile over time"
        exportName="local"
        host="ronins.co.uk"
        months={lastTwelveMonths("2026-11-28")}
        measures={[{ key: "rating", name: "Average rating" }]}
        opening={["rating"]}
        openingLines="tracked"
        own={() => 5}
        tracked={{
          websites: [
            { key: "w1", name: "lightflows.co.uk", isYou: false },
            { key: "w2", name: "chilliapple.co.uk", isYou: false },
            { key: "w3", name: "pixelfield.co.uk", isYou: false },
            { key: "w4", name: "ronins.co.uk", isYou: true },
          ],
          measures: ["rating"],
          value: () => 4,
        }}
      />,
    );
    const lines = within(screen.getByRole("list", { name: "Lines drawn" })).getAllByRole("listitem");
    expect(lines.map((line) => line.textContent)).toEqual(["lightflows.co.uk", "chilliapple.co.uk", "pixelfield.co.uk", "ronins.co.uk (you)"]);
    expect(lines.map((line) => line.dataset.colour)).toEqual([RIVAL_COLOURS[0], RIVAL_COLOURS[1], RIVAL_COLOURS[2], CHART_SERIES_ORANGE]);
    expect(RIVAL_COLOURS).not.toContain(CHART_SERIES_ORANGE);
    expect(RIVAL_COLOURS).not.toContain(CHART_SERIES_AMBER);
  });

  it("keeps each website's colour when another is ticked off", () => {
    render(
      <YearChart
        title="Competitor comparison"
        exportName="competitors"
        host="ronins.co.uk"
        months={lastTwelveMonths("2026-11-28")}
        measures={[{ key: "visits", name: "Organic traffic" }]}
        opening={["visits"]}
        openingLines="tracked"
        own={() => 5}
        tracked={{
          websites: [{ key: "w1", name: "ronins.co.uk", isYou: true }, { key: "w2", name: "chilliapple.co.uk", isYou: false }, { key: "w3", name: "pixelfield.co.uk", isYou: false }],
          measures: ["visits"],
          value: () => 4,
        }}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /^Websites/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: "chilliapple.co.uk" }));
    const pixelfield = within(screen.getByRole("list", { name: "Lines drawn" })).getAllByRole("listitem").find((line) => line.textContent === "pixelfield.co.uk");
    expect(pixelfield?.dataset.colour).toBe(RIVAL_COLOURS[1]);
  });
});
