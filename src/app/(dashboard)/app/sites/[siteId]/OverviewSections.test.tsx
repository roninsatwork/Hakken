import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useQuery } from "convex/react";

import { renderWithProviders } from "@/src/test/renderWithProviders";
import { OverviewSections } from "./OverviewSections";

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
vi.mock("next-intl", async () => (await import("@/src/test/screenMocks")).nextIntl());
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("next/navigation", async () => (await import("@/src/test/screenMocks")).nextNavigation({ siteId: "site_1" }));
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));

type Extras = Parameters<typeof OverviewSections>[0]["extras"];

/** ronins.co.uk's four competitors, as dev held them on 2026-09-26, most searches shared first. */
const extras = {
  homePageRank: null,
  aiOverviewPages: 0,
  aiOverviewCapped: false,
  assistants: [],
  pages: { total: 0, visits: 0, capped: false, kinds: [], visitBands: [] },
  competitors: {
    found: 13,
    you: { keywords: 807, visits: 1937 },
    rivals: [
      { siteId: "hold_chilli", host: "chilliapple.co.uk", keywords: 1898, visits: 3044, shared: 203, sharedVisits: 214 },
      { siteId: "hold_pixel", host: "pixelfield.co.uk", keywords: 1405, visits: 1145, shared: 201, sharedVisits: 180 },
      { siteId: "hold_plug", host: "plugandplaydesign.co.uk", keywords: 1099, visits: 619, shared: 181, sharedVisits: null },
      { siteId: "hold_light", host: "lightflows.co.uk", keywords: 754, visits: 2158, shared: 170, sharedVisits: 1178 },
    ],
  },
} as unknown as Extras;

const card = () => screen.getByRole("heading", { name: "sites.overview.tracked.title" }).closest("[data-chart-frame],[data-chart-export-root]") as HTMLElement;
const hosts = () => within(card()).getAllByRole("link").map((link) => link.textContent).filter((text) => text?.includes(".co.uk"));
const count = () => within(card()).getByRole("combobox", { name: "sites.overview.tracked.count" }) as HTMLSelectElement;

/**
 * The tracked websites card's two counts (Anthony, 2026-09-26), in a Count menu since 28 November 2026 ("make this a
 * drop down too", visibility-overview-way-1-plan-2026-11-28.md): Searches, as it was, and Visits, the most visits first.
 * Each draws every site at its totals, every search it ranks for against its visits, the site among them (2026-09-27:
 * "it should be total traffic vs total keywords"), with the headings' hovers, the columns and the order following.
 */
describe("the Your tracked websites card", () => {
  it("opens on Searches: most searches shared first", () => {
    vi.mocked(useQuery).mockReturnValue({ host: "ronins.co.uk", rivalsNotChecked: [] } as never);
    renderWithProviders(<OverviewSections latest={null} extras={extras} />);

    expect(count().value).toBe("searches");
    expect(within(card()).getByText("sites.overview.tracked.hint")).toBeInTheDocument();
    expect(within(card()).getByTitle("sites.overview.tracked.hover.searches.shared")).toHaveTextContent("sites.overview.tracked.columns.shared");
    expect(hosts()).toEqual(["chilliapple.co.uk", "pixelfield.co.uk", "plugandplaydesign.co.uk", "lightflows.co.uk"]);
  });

  it("counts Visits: the hovers, the columns and the order follow", () => {
    vi.mocked(useQuery).mockReturnValue({ host: "ronins.co.uk", rivalsNotChecked: [] } as never);
    renderWithProviders(<OverviewSections latest={null} extras={extras} />);

    fireEvent.change(count(), { target: { value: "visits" } });

    expect(count().value).toBe("visits");
    expect(within(card()).getByTitle("sites.overview.tracked.hover.visits.shared")).toBeInTheDocument();
    expect(within(card()).queryByTitle("sites.overview.tracked.hover.searches.shared")).not.toBeInTheDocument();
    // The most visits in all first: the market's leaders, as its totals show them (Anthony, 2026-09-27).
    expect(hosts()).toEqual(["chilliapple.co.uk", "lightflows.co.uk", "pixelfield.co.uk", "plugandplaydesign.co.uk"]);
    expect(within(card()).getByText("sites.overview.tracked.unknown")).toBeInTheDocument();
  });
});
