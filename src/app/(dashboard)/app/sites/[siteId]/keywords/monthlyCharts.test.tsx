import { fireEvent, renderWithProviders as render, screen } from "@/src/test/renderWithProviders";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useQuery } from "convex/react";

import { answerQueries, convexPath } from "@/src/test/siteViewFixtures";
import { ukDay } from "@/convex/utils/calendarPeriods";
import { lastTwelveMonths } from "../../_components/YearChart";
import SitePagesPage from "./pages/page";
import SitePositionBandsPage from "./bands/page";
import SiteNewLostPage from "./new-lost/page";

const nav = vi.hoisted(() => ({ pathname: "/app/sites/site_1/keywords", search: "" }));

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
// Words are their keys: sites.yearChart.lines is the Compare menu.
vi.mock("next-intl", async () => (await import("@/src/test/screenMocks")).nextIntl());
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ siteId: "site_1" }),
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));

const MONTHS = lastTwelveMonths(ukDay());
const BANDS = { p01_03: 57, p04_10: 201, p11_20: 160, p21_50: 190, p51_up: 170 };
/** ronins.co.uk's own line, a check a month for its last three months, as dev held it in November 2026. */
const LINE = {
  websiteId: "site_1",
  host: "ronins.co.uk",
  isYou: true,
  before: null,
  points: MONTHS.slice(-3).map((month, index) => ({ day: `${month}-01`, lastDay: `${month}-27`, pages: 66 + index * 3, estimatedTraffic: 1_500 - index * 100, keywords: 778, allBands: BANDS })),
};

let pageNumber = 0;
function open(segment: string, answers: Record<string, unknown>) {
  pageNumber += 1;
  nav.pathname = `/app/sites/site_1/${segment}-${pageNumber}`;
  // Seven days chosen: none of these charts follows them.
  nav.search = "period=last7Days";
  vi.mocked(useQuery).mockImplementation(answerQueries({ "sites:getMySite": { host: "ronins.co.uk" }, ...answers }));
}

/** The arguments of every call the screen made to one query. */
function callsOf(name: string) {
  return vi.mocked(useQuery).mock.calls.filter(([reference, args]) => convexPath(reference).endsWith(name) && args !== "skip").map(([, args]) => args as Record<string, unknown>);
}

/**
 * Rankings are collected once a month (docs/plans/active/monthly-collection-plan-2026-11-30.md, part 2), so the charts
 * on Pages, Position bands and New and lost show the last 12 months, a point a month, whatever the dates say (Anthony,
 * 30 November 2026: "Pages, position bands and new and lost", then "Yes, build them").
 */
describe("the monthly charts on Organic search", () => {
  beforeEach(() => {
    vi.mocked(useQuery).mockReset();
  });

  it("Pages draws Overview's 12-month chart on its ranking pages and reads no dates at all", () => {
    open("keywords/pages", { "siteCharts:siteSeries": [LINE] });
    render(<SitePagesPage />);

    // Every line it asks for is by month from 12 months back, the eye's included: nothing here follows the dates.
    expect(callsOf("siteSeries").length).toBeGreaterThan(0);
    for (const args of callsOf("siteSeries")) expect(args).toMatchObject({ from: `${MONTHS[0]}-01`, to: ukDay(), step: "month" });
    expect(screen.getByRole("combobox", { name: "sites.yearChart.lines" })).toHaveValue("you");
    // The Show menu names itself alone (TickSelect, 1 December 2026); its tick is the chart's one line.
    fireEvent.click(screen.getByRole("button", { name: /sites\.yearChart\.show/ }));
    expect(screen.getByRole("checkbox", { name: "sites.pages.chartTitle" })).toBeChecked();
    expect(screen.getByText("sites.yearChart.hint.youUndated")).toBeInTheDocument();
  });

  it("Position bands draws the five bands over the last 12 months with a Positions menu", () => {
    open("keywords/bands", { "siteCharts:siteSeries": [LINE], "siteBands:listBandMoves": { rows: [], cut: null, day: null } });
    render(<SitePositionBandsPage />);

    expect(callsOf("siteSeries").some((args) => args.step === "month" && args.from === `${MONTHS[0]}-01` && args.withRivals === false)).toBe(true);
    expect(screen.getByRole("heading", { name: "sites.overview.positions" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /sites\.overview\.positionsPick/ })).toBeInTheDocument();
  });

  it("New and lost draws a bar a month for the last 12 months, its checks table still on the dates", () => {
    open("keywords/new-lost", { "siteChecks:siteChecks": { steps: [], newest: null } });
    render(<SiteNewLostPage />);

    const checks = callsOf("siteChecks");
    expect(checks.some((args) => args.step === "month" && args.from === `${MONTHS[0]}-01` && args.to === ukDay())).toBe(true);
    expect(checks.some((args) => args.from !== `${MONTHS[0]}-01`)).toBe(true);
    expect(screen.getByRole("heading", { name: "sites.newLost.chartTitle" })).toBeInTheDocument();
  });
});
