import { cleanup, fireEvent, renderWithProviders as render, screen, waitFor, within } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { figureAbout } from "@/src/test/figureAbout";
import { useScreenDay } from "@/src/test/realTime";
import { useAction, useMutation, useQuery } from "convex/react";

import { answerQueries, convexPath } from "@/src/test/siteViewFixtures";
import { expectApprovedLook } from "@/src/test/lookOutline";
import { CHART, CONVERSIONS, CONVERSIONS_LINES, CONVERSIONS_MAP, CONVERSIONS_PAGES, COUNTRY_CHOICES, DAYS_BEFORE, EVENT_LIST, NOTHING_COUNTED, OVERVIEW, ROW, STATUS, list, statusWith } from "@/src/test/googleAnalyticsFixtures";
import { allPagesSees, landingSees } from "@/convex/utils/sees/analytics";
import GoogleAnalyticsPage from "./page";
import AnalyticsOverviewPage from "./[siteId]/page";
import AnalyticsFunnelPage from "./[siteId]/funnel/page";
import AnalyticsAllPagesPage from "./[siteId]/all-pages/page";
import AnalyticsConversionsPage from "./[siteId]/conversions/page";
import AnalyticsEventScreen from "./[siteId]/events/event/page";
import AnalyticsConversionPagesPage from "./[siteId]/conversions/pages/page";
import AnalyticsTrackingHealthPage from "./[siteId]/tracking-health/page";
import AnalyticsTrackingCheckPage from "./[siteId]/tracking-health/check/page";
import AnalyticsConnectionPage from "./[siteId]/connection/page";
import AnalyticsAddressesPage from "./[siteId]/connection/addresses/page";
import { findSaid, openHakkenSees } from "@/src/test/openHakkenSees";

/**
 * Google Analytics' screens hold to the looks Anthony agreed and locked on
 * 2026-10-09 (docs/plans/active/google-analytics-plan.md §11; a picture of
 * each in docs/plans/assets/google-analytics/), as changed by the review
 * canvas he signed off on 2026-10-10 (§15): What Hakken sees under every
 * title with figures, Overview's visits a day, Landing pages' one line a row, All pages' conversions with their value, and
 * Conversions' What counts and Where they came from. Each screen, rendered
 * with sample figures in English, reads as the outline saved in
 * docs/plans/assets/google-analytics/look/.
 */

const nav = vi.hoisted(() => ({ pathname: "/app/analytics/site_1", search: "" }));

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ siteId: "site_1" }),
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));
vi.mock("@/src/ui/components/layout/Header", () => ({ default: () => null }));

const PLAN = "google-analytics";

/** The lines of what code found in the page's figures, as the eye's panel shows them. */
const findingsInPanel = () => [...document.querySelectorAll("[data-part='sees-finding']")].map((line) => (line.textContent ?? "").trim());

function answer(queries: Record<string, unknown>) {
  vi.mocked(useQuery).mockImplementation(answerQueries(queries));
  vi.mocked(useMutation).mockImplementation((() => vi.fn()) as never);
  vi.mocked(useAction).mockImplementation((() => vi.fn(() => new Promise(() => undefined))) as never);
}

function at(path: string, search = "") {
  nav.pathname = path;
  nav.search = search;
}

beforeEach(() => {
  // A fixed day, the one after the fixtures' newest: the screens' calendar periods count from today (AGENTS.md, "A test whose rows carry fixed days runs on a fixed day").
  useScreenDay("2026-10-09");
  vi.mocked(useQuery).mockReset();
  vi.mocked(useMutation).mockReset();
  vi.mocked(useAction).mockReset();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("Google Analytics' approved looks", () => {
  it("1 · your websites", async () => {
    at("/app/analytics");
    answer({
      "googleAnalyticsReads:analyticsSites": [{
        siteId: "site_1", host: "acme-shop.test", iconUrl: null, status: "CONNECTED", visits: 2412, conversions: 23, lastCollectedAt: 1,
        visitsBefore: 2225, conversionsBefore: 19, counting: true, failing: 2, checks: 8, unknownShare: null,
      }],
    });
    const { container } = render(<GoogleAnalyticsPage />);
    await screen.findByText("acme-shop.test");
    // No eye: a list of the company's websites is no one website's figures (Anthony, 2026-11-03: "We dont need the eye on
    // non website data related pages"). Never money (the same day: "Take money off").
    expect(screen.queryByText(/£/)).toBeNull();
    await expectApprovedLook(container, PLAN, "Main", "Google Analytics → your websites");
  });

  /** Overview's reads as the page asks them (overview-new-page-plan-2026-11-06.md). */
  function overviewAnswers(shop: boolean) {
    const row = (key: string, visits: number, name: string | null = null) => ({
      key, name, visits, stayed: visits / 2, views: visits * 2, length: visits * 90, bought: shop ? visits / 50 : 0, conversions: visits / 50, did: [visits / 10, visits / 20, visits / 50], times: [visits / 10, visits / 20, visits / 50],
      visitsBefore: visits - 50, stayedBefore: visits / 2, viewsBefore: visits * 2, boughtBefore: shop ? visits / 50 : 0, conversionsBefore: visits / 50, didBefore: [visits / 10, visits / 20, visits / 50], timesBefore: [visits / 10, visits / 20, visits / 50],
    });
    const events = (shop ? ["add_to_cart", "begin_checkout", "purchase"] : ["click_tel", "generate_lead", "click_email"]).map((name) => ({ name, counted: true }));
    return {
      "googleAnalyticsConnect:googleAnalyticsStatus": statusWith({ shop }),
      "googleAnalyticsReads:analyticsOverview": shop ? { ...OVERVIEW, now: { ...OVERVIEW.now, purchases: 40 }, before: { ...OVERVIEW.before, purchases: 38 } } : OVERVIEW,
      "googleAnalyticsChartReads:analyticsChart": CHART,
      "googleAnalyticsChartReads:analyticsPeriodBeforeChart": DAYS_BEFORE,
      "googleAnalyticsOverviewSplits:analyticsOverviewSplit": { collecting: false, everyDevice: false, hasBefore: true, events, rows: [row("Organic Search", 1000), row("Direct", 620)] },
      "googleAnalyticsReads:analyticsListPage": list([{ ...ROW, visitsBefore: 200, bounceRate: 0.4 }], { from: "2026-10-01", to: "2026-10-31", spanBefore: { from: "2026-09-01", to: "2026-09-30" } }),
      "googleAnalyticsPageKindViews:analyticsPageKindViews": { waiting: false, sorted: true, views: 6120, unplaced: 0, kinds: [] },
    };
  }

  it("2 · Overview, a shop", async () => {
    at("/app/analytics/site_1");
    answer(overviewAnswers(true));
    const { container } = render(<AnalyticsOverviewPage />);
    await screen.findByText("2,412");
    await screen.findByText("Who visits, and who buys");
    await screen.findByText("Top pages");
    await expectApprovedLook(container, "overview-new-page", "Overview", "Google Analytics → Overview, a shop");
  });

  it("2 · Overview, a service business", async () => {
    at("/app/analytics/site_1");
    answer(overviewAnswers(false));
    const { container } = render(<AnalyticsOverviewPage />);
    await screen.findByText("Who visits, and who gets in touch");
    await screen.findByText("Top pages");
    await expectApprovedLook(container, "overview-new-page", "OverviewService", "Google Analytics → Overview, a service business");
  });

  /** Funnel's reads as the page asks them, for its tests. */
  function funnelAnswers() {
    const flowRow = { ...ROW, onward: 46, next: { key: "~1", page: "https://www.acme-shop.test/checkout/cart/", share: 0.93 } };
    return {
      "googleAnalyticsConnect:googleAnalyticsStatus": STATUS,
      "googleAnalyticsReads:analyticsListPage": list([flowRow], {
        seen: landingSees([{ ...ROW, label: "/ai-agency/" }], { groups: false, device: "", everyDevice: null }),
        from: "2026-10-01", to: "2026-10-31", spanBefore: { from: "2026-09-01", to: "2026-09-30" },
      }),
      "googleAnalyticsReads:analyticsOverview": { now: { visits: 35_739, views: 152_926, conversions: 27_273, engaged: 22_327 }, before: { visits: 37_507, views: 167_878, conversions: 28_623, engaged: 24_762 } },
      "googleAnalyticsPageKindViews:analyticsPageKindViews": { waiting: false, sorted: true, views: 152_926, unplaced: 0, kinds: [{ kind: "SHOP_PAGES", name: null, views: 31_144, viewsBefore: 37_294, pages: 406 }, { kind: "k1", name: "Blog", views: 2_610, viewsBefore: 1_002, pages: 40 }] },
      "googleAnalyticsChartReads:analyticsChart": CHART,
      "googleAnalyticsChartReads:analyticsPeriodBeforeChart": DAYS_BEFORE,
      "googleAnalyticsFlowReads:analyticsLandingFlow": {
        held: true, from: "2026-10-01", to: "2026-10-31", counting: true, onward: 46, left: 109, starts: [ROW.key],
        nodes: [
          { id: "0:g:k1", column: 0, kind: "k1", name: "Blog", more: 0, address: null, visits: 300, left: 200, conversions: 2 },
          { id: "1:~1", column: 1, kind: null, name: null, more: 0, address: "/checkout/cart/", visits: 43, left: 23, conversions: 0 },
          { id: "2:~2", column: 2, kind: null, name: null, more: 0, address: "/checkout/", visits: 6, left: 6, conversions: 1 },
          { id: "3:~3", column: 3, kind: null, name: null, more: 0, address: "/checkout/onepage/success/", visits: 3, left: 3, conversions: 1 },
          { id: "4:~4", column: 4, kind: null, name: null, more: 0, address: "/", visits: 1, left: 1, conversions: 0 },
        ],
        bands: [
          { from: "0:g:k1", to: "1:~1", visits: 43, conversions: 1 },
          { from: "1:~1", to: "2:~2", visits: 6, conversions: 1 },
          { from: "2:~2", to: "3:~3", visits: 3, conversions: 1 },
          { from: "3:~3", to: "4:~4", visits: 1, conversions: 0 },
        ],
        ticked: [{ key: ROW.key, id: `0:${ROW.key}`, address: ROW.label, visits: 155, visitsBefore: 100, left: 109, conversions: 1, routes: [{ from: `0:${ROW.key}`, to: "1:~1", visits: 20, conversions: 0 }, { from: "1:~1", to: "2:~2", visits: 6, conversions: 1 }, { from: "2:~2", to: "3:~3", visits: 3, conversions: 1 }, { from: "3:~3", to: "4:~4", visits: 1, conversions: 0 }] }],
      },
    };
  }

  it("5 · Funnel: four boxes, people who left straight away each day, the route chart, then the table with its tick boxes (funnel-way-1-plan-2026-11-05.md)", async () => {
    at("/app/analytics/site_1/funnel");
    answer(funnelAnswers());
    const { container } = render(<AnalyticsFunnelPage />);
    await screen.findByText("Where people went next");
    const figures = (await screen.findByText("Pages a visit")).closest("[data-part='figures']") as HTMLElement;
    expect(within(figures).getByText("37.5%")).toBeInTheDocument();
    expect(within(figures).getByText("It was 34.0% in September.")).toBeInTheDocument();
    expect(await screen.findByText("People who left straight away, each day")).toBeInTheDocument();
    // Pages by their addresses, in five columns, with a group's own grey edge said in the key: "Basket" until 16 December 2026.
    expect(screen.getByText("Fifth page")).toBeInTheDocument();
    expect(screen.getByText("A grey edge means a group of pages")).toBeInTheDocument();
    expect(within(document.querySelector("[data-part='page-flow']") as HTMLElement).getAllByText("/checkout/cart/").length).toBeGreaterThan(0);
    // The page most went to next is a link to its own screen, its share beside it.
    const next = screen.getByRole("link", { name: "/checkout/cart/" });
    expect(next.getAttribute("href")).toContain("/all-pages/page?");
    expect(next.getAttribute("href")).toContain("key=%7E1");
    expect(next.closest("td")).toHaveTextContent("/checkout/cart/· 93%");
    // A tick box on the table, ticked as the page opens, and no Show menu: the table is pages only.
    expect(screen.getByRole("checkbox", { name: /on the chart/ })).toBeChecked();
    expect(screen.queryByRole("option", { name: "Classifications" })).toBeNull();
    await expectApprovedLook(container, "funnel-way-1", "Way1", "Google Analytics → Funnel");
  });

  it("Funnel's chart is only what's ticked: the page, its own figures, and where its visitors went (Anthony, 2026-11-05: \"i have 1 item selected on the table and the funnel is full\")", async () => {
    at("/app/analytics/site_1/funnel");
    answer(funnelAnswers());
    render(<AnalyticsFunnelPage />);
    await screen.findByText("Fifth page");
    const chart = document.querySelector("[data-part='page-flow']") as HTMLElement;
    // No group of pages in the first column, though the whole website has one.
    expect(within(chart).queryByText(/^Blog/)).toBeNull();
    // The headings are this page's own: 155 visits, 109 left, 46 stayed.
    expect(within(chart).getByText(/155 visits.*109 left here/)).toBeInTheDocument();
    expect(within(chart).getByText("46 visits")).toBeInTheDocument();
    expect(within(chart).getAllByText("/checkout/cart/").length).toBeGreaterThan(0);
    expect(screen.getByText("1 of 10 on the chart")).toBeInTheDocument();
  });

  it("Funnel with nothing ticked: a message and a button, and no chart", async () => {
    at("/app/analytics/site_1/funnel", "plot=none");
    answer(funnelAnswers());
    render(<AnalyticsFunnelPage />);
    await screen.findByText("Nothing is ticked. Tick a page in the table to see where people went next.");
    expect(document.querySelector("[data-part='page-flow']")).toBeNull();
    expect(screen.getByText("0 of 10 on the chart")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Clear all" })).toBeDisabled();
    expect(screen.getAllByRole("button", { name: "Select top 10" })).toHaveLength(2);
  });

  it("6 · All pages: four boxes, a map of pages, Views each day, then the table with its menus on one line and no money (all-pages-way-6-plan-2026-11-04.md)", async () => {
    at("/app/analytics/site_1/all-pages");
    const moves = { all: 162, gains: 33, dropped: 6, static: 20, none: 103 };
    answer({
      "googleAnalyticsConnect:googleAnalyticsStatus": STATUS,
      "googleAnalyticsReads:analyticsListPage": list([{ ...ROW, key: "~0", visitsBefore: 40 }], {
        seen: allPagesSees([{ ...ROW, label: "/ai-agency/" }], true, { counts: moves, quiet: ["/web-design-surrey/"] }),
        moves,
        from: "2026-10-01", to: "2026-10-31", spanBefore: { from: "2026-09-01", to: "2026-09-30" },
        bands: { busyVisits: 50, busy: 170, busyFewer: 101, quiet: 9_134, quietMore: 2_202 },
        concentration: { pagesForHalf: 219, pagesForHalfBefore: 223, noViews: 4_100, noViewsBefore: 5_731 },
        shop: { pages: 406, views: 31_144, viewsBefore: 37_294 },
        groupTotals: null,
      }),
      "googleAnalyticsReads:analyticsOverview": { now: { visits: 35_739, views: 152_926, conversions: 10, engaged: 20 }, before: { visits: 37_507, views: 167_878, conversions: 11, engaged: 21 } },
      "googleAnalyticsPageKindViews:analyticsPageKindViews": {
        waiting: false, sorted: true, views: 152_926, unplaced: 0,
        kinds: [
          { kind: "SHOP_PAGES", name: null, views: 31_144, viewsBefore: 37_294, pages: 406 },
          { kind: "k1", name: "Electrical", views: 2_610, viewsBefore: 1_002, pages: 40 },
          { kind: "NOT_SORTED", name: null, views: 16_882, viewsBefore: 17_437, pages: 900 },
        ],
      },
      "googleAnalyticsChartReads:analyticsChart": CHART,
      "googleAnalyticsPageReads:analyticsPagesDaily": { pages: [{ ref: "~0", address: ROW.label, title: "AI agency", points: [{ day: "2026-10-07", views: 20, visits: 9, conversions: 1 }, { day: "2026-10-08", views: 31, visits: 12, conversions: 0 }] }] },
    });
    const { container } = render(<AnalyticsAllPagesPage />);
    await screen.findAllByText("/ai-agency/");
    // The boxes: the whole website's page views and pages a visit, then busy and quiet out of how many.
    const figures = (await screen.findByText("Busy, falling")).closest("[data-part='figures']") as HTMLElement;
    expect(within(figures).getByText("152,926")).toBeInTheDocument();
    // Under the number only the move; what it's set against is in the box's (i) (docs/design-system/components/Figure).
    expect(within(figures).getByText("▼ 8.9% fewer")).toBeInTheDocument();
    expect(within(figures).getByText("4.5 in September")).toBeInTheDocument();
    expect(within(figures).getByText("Out of 170 pages with 50 visits or more.")).toBeInTheDocument();
    expect(within(figures).getByText("Out of 9,134 pages with under 50 visits.")).toBeInTheDocument();
    // The map's words, and Views each day opening on the whole website with no page ticked.
    await screen.findByText("A map of your pages");
    expect(screen.getByText(/Each box is one of your 40 most viewed pages.*Orange boxes got more views than in September, and grey boxes got fewer\./)).toBeInTheDocument();
    expect(await screen.findByText("Views each day")).toBeInTheDocument();
    expect(screen.getByText("Tick a page in the table to draw it here.")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Your whole website" })).toHaveValue("on");
    expect(screen.getByRole("checkbox", { name: /Draw .* on the chart/ })).not.toBeChecked();
    // The same ticks in two menus, opening with the shop's own pages left out; the moves are ticks too (18 December 2026).
    const classifications = screen.getAllByRole("button", { name: /Classification/ });
    expect(classifications.map((menu) => menu.textContent)).toEqual([expect.stringContaining("All but search and account pages"), expect.stringContaining("All but search and account pages")]);
    fireEvent.click(classifications[1]);
    const picks = within(screen.getByRole("group", { name: "Classification" }));
    expect(picks.getByRole("checkbox", { name: "Search and account pages" })).not.toBeChecked();
    fireEvent.click(classifications[1]);
    // No count in a filter (Anthony, 26 November 2026): the footer says how many.
    const movesMenu = screen.getAllByRole("button", { name: /Every page/ })[0];
    fireEvent.click(movesMenu);
    expect(screen.getByRole("checkbox", { name: "Gained views" })).toBeChecked();
    fireEvent.click(movesMenu);
    // The lean table (Seven tables made lean, 17 December 2026): Page, Visits, Views with their Up or down, Conversions.
    // The move is the views' since 18 December 2026: it was the conversions', so ronins.co.uk's home page read "–" in a
    // month its views went from 142 to 81. Time on page is on the page's own screen.
    const table = screen.getByRole("table");
    expect(within(table).getAllByRole("columnheader").map((cell) => cell.textContent?.trim())).toEqual([expect.any(String), "Page", "Visits", "Views", "Up or down", "Conversions"]);
    expect(within(table).getAllByText("Up or down")).toHaveLength(1);
    expect(within(table).queryByText("Time on page")).toBeNull();
    expect(screen.getByRole("heading", { name: "Every page" })).toBeInTheDocument();
    expect(screen.queryByText(/a gain or drop is/)).toBeNull();
    expect(screen.queryByText(/£/)).toBeNull();
    await expectApprovedLook(container, "all-pages-way-6", "Way6", "Google Analytics → All pages");
  });

  // Conversions with Events merged in (ga-conversions-visitors-plan.md CV2, drawn and approved 2026-10-14), and the
  // visits needed for one conversion under Conversions by page classification (Anthony, 2026-10-20: "go").
  // The canvas "Conversions page, three ways", board "Main", approved 2026-10-30 (conversions-and-agents-build-plan-2026-10-30.md, phase 2).
  it("7 · Conversions: four figures against the month before, the visits for one, the map, then what counts", async () => {
    at("/app/analytics/site_1/conversions");
    answer({
      "googleAnalyticsConnect:googleAnalyticsStatus": STATUS,
      "googleAnalyticsReads:analyticsConversions": CONVERSIONS,
      "googleAnalyticsChartReads:analyticsChart": CHART,
      "googleAnalyticsChartReads:analyticsPeriodBeforeChart": DAYS_BEFORE,
      "googleAnalyticsEventReads:analyticsEvents": EVENT_LIST,
      "googleAnalyticsConversionsMap:analyticsConversionsMap": CONVERSIONS_MAP,
      "searchConsoleCountries:searchConsoleCountryChoices": COUNTRY_CHOICES,
    });
    const { container } = render(<AnalyticsConversionsPage />);
    await screen.findByText("What counts as a conversion");
    // The figures: every conversion, the biggest (no shop here), its rate in every hundred visits, the next biggest.
    const figures = screen.getByText("Conversions", { selector: "[data-part='figure'] *" }).closest("[data-part='figures']") as HTMLElement;
    expect(within(figures).getByText("23")).toBeInTheDocument();
    expect(within(figures).getByText("▲ 21.1% more")).toBeInTheDocument();
    expect(figureAbout("Conversions", figures)).toContain("Compared with the month before.");
    expect(within(figures).getAllByText("Contact form sent")).toHaveLength(1);
    expect(within(figures).getByText("14")).toBeInTheDocument();
    // 14 of 2,412 visits, from 11 of 2,225 the month before.
    expect(within(figures).getByText("Conversion rate")).toBeInTheDocument();
    expect(within(figures).getByText("0.6%")).toBeInTheDocument();
    expect(within(figures).getByText("▲ Up from 0.5%")).toBeInTheDocument();
    expect(within(figures).getByText("Phone number clicked")).toBeInTheDocument();
    // The line opens on the visits it took for one of the biggest conversion.
    await screen.findByText("Visits it took for one contact form sent, day by day");
    const map = (await screen.findByText("Service")).closest("[data-part='conversions-map']") as HTMLElement;
    // Visits, the start: the contact form from Service pages, twelve visits.
    expect(within(map).getByLabelText("Contact form sent → Service 12")).toHaveTextContent("12");
    // A square opens the pages behind it, carrying this screen to come back to.
    expect(within(map).getByLabelText("Contact form sent → Service 12").closest("a")).toHaveAttribute("href", "/app/analytics/site_1/conversions/pages?event=generate_lead&by=kind&key=service&from=conversions");
    // What counts: only the events that count, never what each was worth (Anthony, 2026-11-03: "Take money off"), opening the conversion's own screen.
    const table = screen.getByRole("table");
    expect(within(table).queryByRole("columnheader", { name: /Worth/ })).toBeNull();
    expect(within(table).queryByText("page_view")).toBeNull();
    expect(within(table).queryByText(/£/)).toBeNull();
    expect(within(table).getByRole("link", { name: "Contact form sent" })).toHaveAttribute("href", "/app/analytics/site_1/events/event?key=generate_lead");
    // Conversions counted as the boxes count them, with every time it happened beside them: ronins.co.uk's rows added up to
    // 77 under a box that said 71 (18 December 2026).
    const cells = within(within(table).getByRole("link", { name: "Contact form sent" }).closest("tr")!).getAllByRole("cell").map((cell) => cell.textContent);
    expect(cells.slice(1, 3)).toEqual(["14", "16"]);
    expect(screen.getByText("1 event")).toBeInTheDocument();
    // What left the page on the canvas: the flow, the lines by kind, what people did before, the key events not counted.
    expect(screen.queryByText("Conversions over time by kind")).toBeNull();
    expect(screen.queryByText("What people did before converting")).toBeNull();
    expect(screen.queryByText("Key events not counted")).toBeNull();
    await expectApprovedLook(container, "conversions-page", "Main", "Google Analytics → Conversions");
  });

  it("7 · the pages behind a square: each landing page of the column that converted, the most first, back to Conversions", async () => {
    at("/app/analytics/site_1/conversions/pages", "event=generate_lead&by=kind&key=service&from=conversions%3FmapCount%3Drate");
    answer({
      "googleAnalyticsConnect:googleAnalyticsStatus": STATUS,
      "googleAnalyticsConversionsMap:analyticsConversionsPages": CONVERSIONS_PAGES,
      "searchConsoleCountries:searchConsoleCountryChoices": COUNTRY_CHOICES,
    });
    const { container } = render(<AnalyticsConversionPagesPage />);
    await screen.findByText("Contact form sent → Service");
    // Each page by its address, its title on hover (16 December 2026).
    expect(screen.getByRole("link", { name: "/cupboard-handles/" })).toHaveAttribute("title", "Cupboard handles\n/cupboard-handles/");
    screen.getByRole("link", { name: "/door-handles/" });
    // Back goes to Conversions as it stood, Count and all.
    expect(screen.getByRole("link", { name: "Conversions" })).toHaveAttribute("href", "/app/analytics/site_1/conversions?mapCount=rate");
    // A page opens its own screen, and comes back here.
    const pageLink = screen.getByRole("link", { name: "/cupboard-handles/" }).getAttribute("href") ?? "";
    expect(pageLink).toContain("/app/analytics/site_1/all-pages/page?");
    expect(pageLink).toContain("key=%7E1");
    expect(pageLink).toContain("from=conversions%2Fpages");
    await expectApprovedLook(container, "ga-conversions-visitors", "Conversion pages", "Google Analytics → Conversions → the pages behind a square");
  });

  it("7 · the Conversions map: Count turns the squares into a rate or times, Compare adds each square's change", async () => {
    // Each choice lives in the address (`mapCount`, `mapBy`, `mapCompare`): the screen is opened at each.
    const mapAt = async (search: string) => {
      cleanup();
      at("/app/analytics/site_1/conversions", search);
      answer({
      "googleAnalyticsConnect:googleAnalyticsStatus": STATUS,
      "googleAnalyticsReads:analyticsConversions": CONVERSIONS,
      "googleAnalyticsChartReads:analyticsChart": CHART,
      "googleAnalyticsChartReads:analyticsPeriodBeforeChart": DAYS_BEFORE,
      "googleAnalyticsEventReads:analyticsEvents": EVENT_LIST,
      "googleAnalyticsConversionsMap:analyticsConversionsMap": CONVERSIONS_MAP,
      "googleAnalyticsConversionsMap:analyticsConversionsByKindChart": CONVERSIONS_LINES,
      "searchConsoleCountries:searchConsoleCountryChoices": COUNTRY_CHOICES,
    });
      render(<AnalyticsConversionsPage />);
      return (await screen.findByText("Service")).closest("[data-part='conversions-map']") as HTMLElement;
    };
    // A rate of the column's visits: 12 of 1,200 is 1.0%; 5 of 1,200 is 0.4%.
    let map = await mapAt("mapCount=rate");
    expect(within(map).getByLabelText("Contact form sent → Service 1.0% 12 of 1,200 visits")).toHaveTextContent("1.0%");
    expect(within(map).getByLabelText("Phone number clicked → Service 0.4% 5 of 1,200 visits")).toHaveTextContent("0.4%");
    // Times: the phone clicks happened eight times in five visits.
    map = await mapAt("mapCount=events");
    expect(within(map).getByLabelText("Phone number clicked → Service 8")).toHaveTextContent("8");
    // Compared with the month before: the contact form up from nine to twelve; the phone clicks new.
    map = await mapAt("mapCompare=before");
    expect(within(map).getByLabelText("Contact form sent → Service 12 the month before 9 (▲ 33.3%)")).toHaveTextContent("▲ 33.3%");
    expect(within(map).getByLabelText("Phone number clicked → Service 5 the month before 0 (new)")).toHaveTextContent("new");
    // The dropdowns name their choices.
    const card = map.closest("[data-chart-export-root]") as HTMLElement;
    expect(within(card).getByLabelText("Count")).toHaveValue("visits");
    expect(within(card).getByLabelText("Compare")).toHaveValue("before");
  });

  it("7 · one conversion, day by day: the month before is read only when asked for", async () => {
    const asked = () => vi.mocked(useQuery).mock.calls.filter(([reference]) => convexPath(reference).endsWith("analyticsPeriodBeforeChart"));
    at("/app/analytics/site_1/conversions");
    answer({
      "googleAnalyticsConnect:googleAnalyticsStatus": STATUS,
      "googleAnalyticsReads:analyticsConversions": CONVERSIONS,
      "googleAnalyticsChartReads:analyticsChart": CHART,
      "googleAnalyticsChartReads:analyticsPeriodBeforeChart": DAYS_BEFORE,
      "googleAnalyticsEventReads:analyticsEvents": EVENT_LIST,
      "googleAnalyticsConversionsMap:analyticsConversionsMap": CONVERSIONS_MAP,
      "googleAnalyticsConversionsMap:analyticsConversionsByKindChart": CONVERSIONS_LINES,
      "searchConsoleCountries:searchConsoleCountryChoices": COUNTRY_CHOICES,
    });
    render(<AnalyticsConversionsPage />);
    await screen.findByText("Visits it took for one contact form sent, day by day");
    expect(asked().length).toBeGreaterThan(0);
    expect(asked().every(([, args]) => args === "skip")).toBe(true);
    cleanup();
    // Weeks chosen, its title says weeks.
    at("/app/analytics/site_1/conversions", "step=week");
    render(<AnalyticsConversionsPage />);
    await screen.findByText("Visits it took for one contact form sent, week by week");
    screen.getByText("Last month. The fewer visits it takes, the better.");
    cleanup();
    vi.mocked(useQuery).mockClear();
    at("/app/analytics/site_1/conversions", "timeCompare=before");
    answer({
      "googleAnalyticsConnect:googleAnalyticsStatus": STATUS,
      "googleAnalyticsReads:analyticsConversions": CONVERSIONS,
      "googleAnalyticsChartReads:analyticsChart": CHART,
      "googleAnalyticsChartReads:analyticsPeriodBeforeChart": DAYS_BEFORE,
      "googleAnalyticsEventReads:analyticsEvents": EVENT_LIST,
      "googleAnalyticsConversionsMap:analyticsConversionsMap": CONVERSIONS_MAP,
      "googleAnalyticsConversionsMap:analyticsConversionsByKindChart": CONVERSIONS_LINES,
      "searchConsoleCountries:searchConsoleCountryChoices": COUNTRY_CHOICES,
    });
    render(<AnalyticsConversionsPage />);
    await screen.findByText("Visits it took for one contact form sent, day by day");
    await waitFor(() => expect(asked().some(([, args]) => args !== "skip")).toBe(true));
  });

  // The canvas "Conversions page, three ways", board "Conversion", approved 2026-10-30 (conversions-and-agents-build-plan-2026-10-30.md, phase 3).
  it("7 · a conversion's own screen: three figures, day by day, a line per channel, when people convert", async () => {
    at("/app/analytics/site_1/events/event", "key=generate_lead");
    const hours = Array.from({ length: 7 }, (_, day) => Array.from({ length: 24 }, (_, hour) => (hour >= 9 && hour <= 17 ? day + 1 : 0)));
    answer({
      "googleAnalyticsConnect:googleAnalyticsStatus": STATUS,
      "googleAnalyticsReads:analyticsConversions": CONVERSIONS,
      "googleAnalyticsEventReads:analyticsEvent": {
        eventName: "generate_lead", kind: "conversion", counted: true, detail: null,
        figures: { times: 16, timesBefore: 10, people: 14, peopleShare: 0.02, visits: 14, visitsBefore: 11, visitsShare: 0.006, conversions: 14, conversionsBefore: 11, everyTime: false, siteVisits: 2412, siteVisitsBefore: 2225 },
        points: CHART.points.map((point, index) => ({ day: point.day, times: index % 2 })), live: false, afterLive: false, about: [], pages: [], counting: true, after: null,
        seen: { says: [], steps: [] },
      },
      "googleAnalyticsEventReads:analyticsEventHours": { held: true, live: false, cells: hours, visitCells: hours, before: hours, visitsBefore: hours },
      "googleAnalyticsConversionsMap:analyticsConversionsByKindChart": CONVERSIONS_LINES,
      "googleAnalyticsChartReads:analyticsChart": CHART,
      "googleAnalyticsChartReads:analyticsPeriodBeforeChart": DAYS_BEFORE,
      "searchConsoleCountries:searchConsoleCountryChoices": COUNTRY_CHOICES,
    });
    const { container } = render(<AnalyticsEventScreen />);
    await screen.findByText("Counted as a conversion. Google calls it generate_lead.");
    expect(screen.getByRole("link", { name: "Back to Conversions" })).toHaveAttribute("href", "/app/analytics/site_1/conversions");
    // The figures, each against the month before: how many, counted once a visit as the Conversions page counts them; every
    // time it happened; its rate in every hundred visits — never its worth (Anthony, 2026-11-03: "Take money off").
    const figures = screen.getByText("Times", { selector: "[data-part='figure'] *" }).closest("[data-part='figures']") as HTMLElement;
    expect([...figures.querySelectorAll("[data-part='figure'] [data-part-title]")].map((label) => label.textContent)).toEqual(["Contact form sent", "Times", "Conversion rate"]);
    within(figures).getByText("14");
    within(figures).getByText("▲ 27.3% more");
    expect(figureAbout("Contact form sent", figures)).toContain("Google Analytics counts this once a visit, however many times it happens.");
    within(figures).getByText("16");
    within(figures).getByText("▲ 60.0% more");
    expect(figureAbout("Times", figures)).toContain("This counts times, not visits, so one visit can count more than once.");
    // Its rate is of the visits that did it: 14 in 2,412, never 16.
    expect(within(figures).getByText("0.6%")).toBeInTheDocument();
    expect(within(figures).getByText("▲ Up from 0.5%")).toBeInTheDocument();
    expect(within(figures).queryByText(/£/)).toBeNull();
    // The share of each day's visits that did it (with Show and Compare), a line per channel, and when people convert, Monday first.
    await screen.findByText("Contact form sent, day by day");
    screen.getByText("Last month. The share of visits that did this.");
    await screen.findByText("Contact form sent a day, a line per channel");
    const when = (await screen.findByText("When people convert")).closest("[data-chart-export-root]") as HTMLElement;
    await expectApprovedLook(container, "conversions-page", "Conversion", "Google Analytics → a conversion's own screen");
    // The days are in a menu of tick boxes, never a row of them over the chart (18 December 2026).
    expect(within(when).queryByRole("checkbox")).toBeNull();
    fireEvent.click(within(when).getByRole("button", { name: /Days/ }));
    expect(within(when).getAllByRole("checkbox").map((box) => (box as HTMLInputElement).labels?.[0]?.textContent)).toEqual(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]);
  });

  it("18 · nothing counted yet", async () => {
    at("/app/analytics/site_1/conversions");
    answer({ "googleAnalyticsConnect:googleAnalyticsStatus": statusWith({ events: [] }), "googleAnalyticsReads:analyticsConversions": NOTHING_COUNTED, "googleAnalyticsEventReads:analyticsEvents": EVENT_LIST });
    const { container } = render(<AnalyticsConversionsPage />);
    await screen.findByText("Nothing counts as a conversion yet");
    await openHakkenSees();
    await findSaid(/Your property does record “Newsletter sign-up”/);
    await expectApprovedLook(container, PLAN, "NothingCounted", "Google Analytics → nothing counted yet");
  });

  it("9 · Tracking health", async () => {
    at("/app/analytics/site_1/tracking-health");
    answer({ "googleAnalyticsConnect:googleAnalyticsStatus": STATUS });
    const { container } = render(<AnalyticsTrackingHealthPage />);
    await screen.findByText("Events with no value");
    // The eye is back since 12 December 2026, to say what to do about a check when pressed (advice-in-ask-hakken-2026-12-12.md).
    await openHakkenSees();
    await waitFor(() => expect(findingsInPanel()).toContain("Visits from other websites: 61 of the 2,461 visits."));
    // Option 1 of its canvas, "The checklist" (ga-tracking-health-plan.md TH1, chosen 2026-10-15).
    await expectApprovedLook(container, "ga-tracking-health", "Checklist", "Google Analytics → Tracking health");
  });

  it("9 · a tracking health check's own screen: what it found, why it matters and the events it names, with what to do left to the eye", async () => {
    at("/app/analytics/site_1/tracking-health/check", "key=NEVER_HAPPENS");
    answer({
      "googleAnalyticsConnect:googleAnalyticsStatus": statusWith({
        health: { checkedAt: Date.parse("2026-10-15T02:22:00Z"), checks: [{ check: "NEVER_HAPPENS", passing: false, names: ["click_tel", "click_email"], count: 90 }] },
      }),
    });
    const { container } = render(<AnalyticsTrackingCheckPage />);
    await screen.findByText("Why it matters");
    // No fixed "How it gets fixed" line since 12 December 2026: the eye says what to do when pressed (advice-in-ask-hakken-2026-12-12.md).
    expect(screen.queryByText("How it gets fixed")).toBeNull();
    expect(screen.queryByText(/^Try each one yourself, then look for it in Google Analytics\./)).toBeNull();
    await openHakkenSees();
    // What the figures show, before any press: two of the three events counted (`own/googleAnalyticsTrackingHealth.ts`).
    await waitFor(() => expect(findingsInPanel()).toContain("Events that never happen: 2 of the 3 events."));
    await expectApprovedLook(container, "ga-tracking-health", "Check", "Google Analytics → a tracking health check");
  });

  it("9 · Tracking health: what each conversion really is, as ronins.co.uk was before 2026-10-13", async () => {
    at("/app/analytics/site_1/tracking-health");
    answer({
      "googleAnalyticsConnect:googleAnalyticsStatus": statusWith({
        // "contact" already a key event in Google Analytics, unticked here: it is only to be chosen (conversion-checks-plan.md CC3).
        events: [
          { eventName: "form_submission", counted: true, analyticsValue: null, hakkenValue: 20, lastThirtyDays: 7 },
          { eventName: "contact", counted: false, analyticsValue: null, hakkenValue: null, lastThirtyDays: 3 },
        ],
        health: {
          checkedAt: Date.parse("2026-10-13T04:00:00Z"),
          // Kept in the order the checks were added; listed the costliest first, as What Hakken sees names them.
          checks: [
            { check: "STRANGERS", passing: false, names: ["nclnet.org"], count: 39 },
            { check: "SOMETHING_ELSE", passing: false, names: ["form_submission"], others: ["click"], count: 7 },
            { check: "ENQUIRY_UNCOUNTED", passing: false, names: ["contact"], count: 179 },
            { check: "NEVER_HAPPENS", passing: false, names: ["live_chat_event", "phone_number_click"], count: 90 },
          ],
        },
      }),
    });
    render(<AnalyticsTrackingHealthPage />);
    await screen.findByText("Events that count the wrong thing");
    // One line a check: those not right first, the costliest first, then what has no effect on the figures.
    expect(screen.getAllByRole("row").slice(1).map((row) => row.querySelector("td")?.textContent)).toEqual([
      "Events that count the wrong thing", "Enquiries not counted", "Events that never happen", "Visits from other websites",
    ]);
    screen.getByText("Form sent matches Clicked a link to another website every day, so it's probably counting that, not enquiries.");
    screen.getByText("Contact happened 179 times in 12 months, but isn't counted.");
    // Its own screen says how to fix it, with the button to do it: a key event already, so it is only to be chosen.
    cleanup();
    at("/app/analytics/site_1/tracking-health/check", "key=ENQUIRY_UNCOUNTED");
    render(<AnalyticsTrackingCheckPage />);
    await screen.findAllByText("Not counted");
    expect(screen.getAllByRole("button", { name: "Choose your events" })).toHaveLength(1);
  });

  it("9 · Tracking health says which it is: no first page, or no channel (18 December 2026)", async () => {
    const health = (names?: string[]) => statusWith({ health: { checkedAt: Date.parse("2026-10-13T04:00:00Z"), checks: [{ check: "TOO_MUCH_UNKNOWN", passing: false, names, count: 30, share: 0.133 }] } });
    for (const [missing, box, found, why] of [
      [["FIRST_PAGE"], "These are the visits with a known first page.", "Google doesn't know the first page for 13 in 100 visits.", /Funnel lists it as Page not known/],
      [["CHANNEL"], "These are the visits with a known channel.", "Google doesn't know the channel for 13 in 100 visits.", /Channels lists it as Unassigned/],
      // Saved before which one was kept.
      [undefined, "These are the visits with a known channel and first page.", "Google doesn't know the channel or the first page for 13 in 100 visits.", /it can't be counted under the right one/],
    ] as const) {
      at("/app/analytics/site_1/tracking-health");
      answer({ "googleAnalyticsConnect:googleAnalyticsStatus": health(missing ? [...missing] : undefined) });
      render(<AnalyticsTrackingHealthPage />);
      await screen.findByText(found);
      screen.getByText("87 in 100");
      screen.getByText(box);
      cleanup();
      at("/app/analytics/site_1/tracking-health/check", "key=TOO_MUCH_UNKNOWN");
      render(<AnalyticsTrackingCheckPage />);
      expect((await screen.findAllByText(why)).length).toBeGreaterThan(0);
      cleanup();
    }
  });

  it("11 · not connected yet, Search Console connected", async () => {
    at("/app/analytics/site_1/connection");
    answer({ "googleAnalyticsConnect:googleAnalyticsStatus": { ...statusWith(null), searchConsole: { clicks: 367, impressions: 264_403 } } });
    const { container } = render(<AnalyticsConnectionPage />);
    await screen.findAllByText("Add Google Analytics");
    await openHakkenSees();
    await findSaid(/Search Console shows Google sent acme-shop\.test 367 clicks/);
    await expectApprovedLook(container, PLAN, "Connect", "Google Analytics → not connected yet");
  });

  it("12 · choose the property: one match shown for a yes", async () => {
    at("/app/analytics/site_1/connection");
    answer({
      "googleAnalyticsConnect:googleAnalyticsStatus": statusWith({
        status: "CHOOSING",
        choices: [
          { property: "properties/312456789", displayName: "Acme", accountName: "Acme Ltd", stream: "https://www.acme-shop.test", checked: true, addresses: ["www.acme-shop.test"], others: ["staging.acme-shop.test", "localhost"] },
          { property: "properties/111", displayName: "Another client", accountName: "Acme Ltd", stream: null, checked: true, addresses: [], others: [] },
          { property: "properties/222", displayName: "Old site", accountName: "Acme Ltd", stream: null, checked: true, addresses: [], others: [] },
        ],
      }),
    });
    const { container } = render(<AnalyticsConnectionPage />);
    await screen.findByText("Use this property");
    await expectApprovedLook(container, PLAN, "ChooseProperty", "Google Analytics → choose the property");
  });

  it("13 · choose what counts", async () => {
    at("/app/analytics/site_1/connection");
    answer({ "googleAnalyticsConnect:googleAnalyticsStatus": statusWith({ status: "COUNTING" }) });
    const { container } = render(<AnalyticsConnectionPage />);
    await screen.findByText("Your events");
    await expectApprovedLook(container, PLAN, "ChooseEvents", "Google Analytics → choose what counts");
  });

  it("13 · choose what counts: Google didn't answer when the events were read, said with when it asks again (ga-big-site-reliability-plan.md BR1)", async () => {
    at("/app/analytics/site_1/connection");
    answer({
      "googleAnalyticsConnect:googleAnalyticsStatus": statusWith({
        status: "COUNTING",
        events: null,
        problem: "GOOGLE_BUSY",
        problemDetail: "BUSY 503: The service is currently unavailable.",
        readAgainAt: Date.parse("2026-10-15T10:22:00Z"),
      }),
    });
    render(<AnalyticsConnectionPage />);
    await screen.findByText("Google didn't answer when your events were read, so they aren't listed yet.");
    screen.getByText(/asks again by itself at .*\. There's nothing for you to do\.$/);
    screen.getByText("Google said: BUSY 503: The service is currently unavailable.");
    expect(screen.queryByText(/^Looking for your events/)).toBeNull();
  });

  it("13 · choose what counts: an enquiry that is no key event, and a key event built from it (conversions-back-in-time-plan.md §6)", async () => {
    at("/app/analytics/site_1/connection");
    answer({
      "googleAnalyticsConnect:googleAnalyticsStatus": statusWith({
        status: "COUNTING",
        events: [
          { eventName: "form_submission", counted: true, analyticsValue: null, hakkenValue: 20, lastThirtyDays: 7, keyEvent: true, perVisit: false },
          { eventName: "contact", counted: true, analyticsValue: null, hakkenValue: 20, lastThirtyDays: 3, keyEvent: false, perVisit: false },
        ] as never,
        copies: [{ eventName: "form_submission", of: "contact" }],
      }),
    });
    render(<AnalyticsConnectionPage />);
    await screen.findByText("Your events");
    // Said on both, as either could be the one to stop counting: on each name's hover since the table went lean
    // (Seven tables made lean, 17 December 2026), and on each event's own page.
    expect(screen.getByText("Contact", { selector: "td span[title]" })).toHaveAttribute("title", expect.stringContaining("Same as Form sent"));
    expect(screen.queryByRole("columnheader", { name: "Worth knowing" })).toBeNull();
    screen.getByText(/^When you save, your last 92 days start coming in/);
  });

  it("13 · choose what counts: an event that is really link clicks is warned against, ticked or not", async () => {
    // Ronins on 2026-10-13: "Form sent" still matched its link clicks, and Tracking health advised counting it.
    at("/app/analytics/site_1/connection");
    answer({
      "googleAnalyticsConnect:googleAnalyticsStatus": statusWith({
        status: "COUNTING",
        events: [
          { eventName: "form_submission", counted: false, analyticsValue: null, hakkenValue: null, lastThirtyDays: 7, keyEvent: true, perVisit: false },
          { eventName: "contact", counted: true, analyticsValue: null, hakkenValue: 20, lastThirtyDays: 3, keyEvent: false, perVisit: false },
        ] as never,
        copies: [{ eventName: "form_submission", of: "click" }],
      }),
    });
    render(<AnalyticsConnectionPage />);
    await screen.findByText("Your events");
    expect(screen.getByText("Form sent", { selector: "td span[title]" })).toHaveAttribute("title", expect.stringContaining("Same as Clicked a link to another website, so it isn't an enquiry"));
  });

  it("13 · choose what counts: a shop on its own address ticked, its sales beside Purchase; a copy left out (conversion-addresses-plan.md)", async () => {
    // National Extension College on 2026-10-19: every course is bought on store.nec.ac.uk, and Purchase read 0.
    at("/app/analytics/site_1/connection");
    answer({
      "googleAnalyticsConnect:googleAnalyticsStatus": statusWith({
        status: "COUNTING",
        events: [
          { eventName: "purchase", counted: true, analyticsValue: 140, hakkenValue: null, lastThirtyDays: 0, keyEvent: true, perVisit: false },
          { eventName: "contact", counted: false, analyticsValue: null, hakkenValue: null, lastThirtyDays: 157, keyEvent: false, perVisit: false },
        ] as never,
        otherAddresses: ["store.acme-shop.test", "staging.acme-shop.test", "www-acme--shop-test.translate.goog"],
        addressesRead: [
          { host: "store.acme-shop.test", kind: "SAME_DOMAIN", reached: true, events: [{ eventName: "purchase", year: 2400, month: 210 }], counted: true, hakken: true },
          { host: "staging.acme-shop.test", kind: "COPY", reached: false, events: [{ eventName: "purchase", year: 12, month: 1 }], counted: false, hakken: false },
        ],
      }),
    });
    const save = vi.fn(async () => null);
    vi.mocked(useMutation).mockImplementation((() => save) as never);
    const { unmount } = render(<AnalyticsConnectionPage />);
    // Connection has one row that opens them (18 December 2026): one table a page.
    await screen.findByText("See which addresses count towards your figures.");
    expect(screen.getByRole("link", { name: "Your addresses" })).toHaveAttribute("href", expect.stringContaining("/app/analytics/site_1/connection/addresses"));
    // An event ticked here and not saved would be lost by leaving, so the row says to save first and opens nothing.
    const contact = screen.getAllByRole("checkbox").find((box) => !(box as HTMLInputElement).disabled)!;
    fireEvent.click(contact);
    screen.getByText("Save your events first, then choose which addresses count.");
    expect(screen.queryByRole("link", { name: "Your addresses" })).toBeNull();
    fireEvent.click(contact);
    expect(screen.getAllByRole("table").length).toBeLessThanOrEqual(3);
    // Purchase reads the shop's sales, as the shop's own address counts.
    expect(screen.getAllByText("210")).toHaveLength(1);
    unmount();
    at("/app/analytics/site_1/connection/addresses", "change=1");
    render(<AnalyticsAddressesPage />);
    await screen.findByText("store.acme-shop.test", { selector: "td > span" });
    screen.getByText("Part of your website, on its own address");
    // The test copy read for its events, and the translated copy with none.
    expect(screen.getAllByText("A test copy of your website")).toHaveLength(2);
    screen.getByRole("checkbox", { name: "www-acme--shop-test.translate.goog" });
    expect(screen.getAllByText("210")).toHaveLength(1);
    // The website's own address always counts: its tick can't be changed.
    expect(screen.getByRole("checkbox", { name: "www.acme-shop.test" })).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox", { name: "staging.acme-shop.test" }));
    fireEvent.click(screen.getByRole("button", { name: /^Save/ }));
    // The events are kept as they are, and a website still choosing them isn't connected by this.
    await waitFor(() => expect(save).toHaveBeenCalledWith({
      siteId: "site_1", events: [], addressesOnly: true,
      addresses: [{ host: "store.acme-shop.test", counted: true }, { host: "staging.acme-shop.test", counted: true }],
    }));
  });

  it("14 · Connection", async () => {
    at("/app/analytics/site_1/connection");
    answer({ "googleAnalyticsConnect:googleAnalyticsStatus": STATUS });
    const { container } = render(<AnalyticsConnectionPage />);
    await screen.findByText("Your events");
    screen.getByText(/^Your figures come from Google Analytics every morning\. This is covered by your subscription\.$/);
    screen.getByRole("button", { name: "Change" });
    // Ticks stay off until Change is pressed.
    expect(screen.getAllByRole("checkbox").every((box) => (box as HTMLInputElement).disabled)).toBe(true);
    expect(screen.queryByRole("button", { name: /^Save/ })).toBeNull();
    await expectApprovedLook(container, PLAN, "Connected", "Google Analytics → Connection");
  });

  it("17 · the first 92 days coming in", async () => {
    at("/app/analytics/site_1");
    answer({ "googleAnalyticsConnect:googleAnalyticsStatus": statusWith({ newestDay: null, historyDone: false, lastCollectedAt: null }) });
    const { container } = render(<AnalyticsOverviewPage />);
    await screen.findByText("Connected. Your last 92 days are coming in now.");
    await expectApprovedLook(container, PLAN, "FirstCollect", "Google Analytics → the first 90 days coming in");
  });
});
