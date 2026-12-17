import { cleanup, fireEvent, renderWithProviders as render, screen, waitFor } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useMutation, useQuery } from "convex/react";

import { answerQueries, convexPath } from "@/src/test/siteViewFixtures";
import SearchConsolePage from "./page";
import SearchConsolePerformancePage from "./[siteId]/page";
import SearchConsoleSearchesPage from "./[siteId]/keywords/page";
import SearchConsoleConnectionPage from "./[siteId]/connection/page";
import { STARTING_CONSOLE_LIMITS } from "@/src/test/searchConsoleLimits";
import { useScreenDay } from "@/src/test/realTime";
import { formatDay } from "../sites/_components/siteFormat";

const nav = vi.hoisted(() => ({ pathname: "/app/search-console/site_1", search: "", replace: vi.fn(), push: vi.fn() }));

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
// The shared mock, with the values a wording is given written after its key.
vi.mock("next-intl", async () => {
  const base = (await import("@/src/test/screenMocks")).nextIntl();
  return {
    ...base,
    useTranslations: (namespace: string) => {
      const t = (key: string, values?: Record<string, unknown>) => [`${namespace}.${key}`, ...Object.values(values ?? {})].join(" ");
      return Object.assign(t, { rich: t });
    },
  };
});
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ replace: nav.replace, push: nav.push, back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ siteId: "site_1" }),
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));
vi.mock("@/src/ui/components/layout/Header", () => ({ default: () => null }));

const CONNECTION = {
  status: "CONNECTED",
  signingIn: false,
  googleAccount: "owner@acme-shop.test",
  property: "sc-domain:acme-shop.test",
  permission: "siteOwner",
  choices: [],
  connectedAt: Date.parse("2026-09-27T10:00:00Z"),
  disconnectedAt: null,
  newestDay: "2026-09-26",
  oldestDay: "2025-05-26",
  countriesNewest: [],
  daysFrom: "2025-05-26",
  historyDone: true,
  historyWhole: true,
  collectingNow: false,
  clearing: false,
  lastCollectedAt: Date.parse("2026-09-27T10:02:00Z"),
  problem: null,
  attempt: null,
  analytics: null,
};

function status(overrides: Record<string, unknown> = {}, connection: Record<string, unknown> | null = {}) {
  return {
    configured: true,
    owned: true,
    canManage: true,
    host: "acme-shop.test",
    ownSites: [{ siteId: "site_1", host: "acme-shop.test" }],
    historyFrom: "2025-05-26", limits: STARTING_CONSOLE_LIMITS,
    connection: connection === null ? null : { ...CONNECTION, ...connection },
    ...overrides,
  };
}

const FIGURES = { clicks: 1284, impressions: 61920, ctr: 1284 / 61920, position: 21.4 };

const mutations = { begin: vi.fn(), choose: vi.fn(), disconnect: vi.fn() };

function answer(queries: Record<string, unknown>) {
  vi.mocked(useQuery).mockImplementation(answerQueries(queries));
  vi.mocked(useMutation).mockImplementation(((reference: unknown) => {
    const name = convexPath(reference);
    if (name.endsWith("beginSearchConsoleConnect")) return mutations.begin;
    if (name.endsWith("chooseSearchConsoleProperty")) return mutations.choose;
    if (name.endsWith("disconnectSearchConsole")) return mutations.disconnect;
    return vi.fn();
  }) as never);
}

/** Each test its own page, so the address writes of one never reach the next. */
let pageNumber = 0;
function at(path: string, search = "") {
  pageNumber += 1;
  nav.pathname = `${path}${path.endsWith("/") ? "" : "/"}#${pageNumber}`.replace("/#", "#");
  nav.search = search;
}

beforeEach(() => {
  // Sunday 27 September: Google's newest day the Saturday before; the date menu opens on last month (calendar-periods-plan.md).
  useScreenDay("2026-09-27");
  vi.mocked(useQuery).mockReset();
  vi.mocked(useMutation).mockReset();
  nav.replace.mockClear();
  nav.push.mockClear();
  for (const fn of Object.values(mutations)) fn.mockReset().mockResolvedValue(null);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("the Search Console section", () => {
  it("lists the company's own websites, each with its connection and last thirty days", () => {
    at("/app/search-console");
    answer({
      "searchConsoleReads:listSearchConsoleSites": [
        { siteId: "site_1", host: "acme-shop.test", status: "CONNECTED", figures: FIGURES, from: "2026-08-28", to: "2026-09-26", lastCollectedAt: CONNECTION.lastCollectedAt },
        { siteId: "site_2", host: "acme-blog.test", status: "NOT_CONNECTED", figures: null, from: null, to: null, lastCollectedAt: null },
      ],
    });
    render(<SearchConsolePage />);
    expect(screen.getByText("acme-shop.test")).toBeInTheDocument();
    expect(screen.getByText("searchConsole.status.CONNECTED")).toBeInTheDocument();
    expect(screen.getByText("searchConsole.status.NOT_CONNECTED")).toBeInTheDocument();
    expect(screen.getByText("1,284")).toBeInTheDocument();
    fireEvent.click(screen.getByText("acme-shop.test"));
    expect(nav.push).toHaveBeenCalledWith("/app/search-console/site_1");
  });
});

describe("a website not connected", () => {
  it("offers an admin the way to connect", async () => {
    at("/app/search-console/site_1");
    mutations.begin.mockResolvedValue({ authorizeUrl: "https://dev.convex.site/api/search-console/oauth/authorize?state=abc" });
    answer({ "searchConsoleConnect:searchConsoleStatus": status({}, null) });
    render(<SearchConsolePerformancePage />);
    const connect = screen.getByRole("button", { name: "searchConsole.connect.button" });
    fireEvent.click(connect);
    await waitFor(() => expect(mutations.begin).toHaveBeenCalledWith({ siteId: "site_1" }));
  });

  it("tells anyone else to ask an admin, and says so when Search Console is not set up", () => {
    at("/app/search-console/site_1");
    answer({ "searchConsoleConnect:searchConsoleStatus": status({ canManage: false }, null) });
    const { unmount } = render(<SearchConsolePerformancePage />);
    expect(screen.getByText("searchConsole.connect.askAdmin")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "searchConsole.connect.button" })).not.toBeInTheDocument();
    unmount();

    answer({ "searchConsoleConnect:searchConsoleStatus": status({ configured: false }, null) });
    render(<SearchConsolePerformancePage />);
    expect(screen.getByText("searchConsole.connect.notSetUpTitle")).toBeInTheDocument();
  });
});

describe("Performance", () => {
  it("shows the four figures against the days before, the day chart, and out of every 100 clicks the searches Google hides", () => {
    at("/app/search-console/site_1");
    answer({
      "searchConsoleConnect:searchConsoleStatus": status(),
      "searchConsoleReads:searchConsolePerformance": {
        days: [{ day: "2026-09-26", clicks: 40, impressions: 2000, ctr: 0.02, position: 21 }],
        totals: FIGURES,
        previous: { clicks: 1178, impressions: 59540, ctr: 1178 / 59540, position: 22.6 },
        named: 1041,
        daysBefore: [{ day: "2026-07-26", clicks: 30, impressions: 1900, ctr: 30 / 1900, position: 22 }],
      },
      "searchConsoleTopKeywords:searchConsoleTopKeywords": {
        rows: [{ key: "door handles", clicks: 40, impressions: 9000, position: 9.1, brand: false }],
        brand: { now: { brandClicks: 41, nonBrandClicks: 1000, brandImpressions: 900, nonBrandImpressions: 40000 }, before: null },
        preparing: false, current: true, named: 1041, listed: 1, comparable: false, live: false, from: "2026-08-01", to: "2026-08-31",
      },
    });
    render(<SearchConsolePerformancePage />);
    expect(screen.getByText("1,284")).toBeInTheDocument();
    expect(screen.getByText("61,920")).toBeInTheDocument();
    // The month set against by its name, as Classifications and Tracked pages say it, never "the month before" (data audit, 16 December 2026).
    expect(screen.getByText(/^searchConsole\.services\.boxes\.more 9\.0% July$/)).toBeInTheDocument();
    expect(screen.queryByText(/common\.periods\.versus/)).not.toBeInTheDocument();
    expect(screen.getByText(/^searchConsole\.performance\.days\.title/)).toBeInTheDocument();
    // Out of every 100 clicks: brand searches, the others Google names, and the 243 Google hides.
    expect(screen.getByText("searchConsole.performance.squares.groups.brand")).toBeInTheDocument();
    expect(screen.getByText("searchConsole.performance.squares.groups.named")).toBeInTheDocument();
    expect(screen.getByText("searchConsole.performance.squares.groups.hidden")).toBeInTheDocument();
    // The dots read the keywords Google showed most, for the dates chosen.
    const keywords = vi.mocked(useQuery).mock.calls.filter(([reference]) => convexPath(reference).endsWith("searchConsoleTopKeywords")).at(-1)?.[1];
    expect(keywords).toMatchObject({ searchType: "web", from: "2026-08-01", to: "2026-08-31", period: "lastMonth" });
    // A quick pick ends on Google's newest day, not today.
    const asked = vi.mocked(useQuery).mock.calls.filter(([reference]) => convexPath(reference).endsWith("searchConsolePerformance")).at(-1)?.[1];
    expect(asked).toMatchObject({ searchType: "web", from: "2026-08-01", to: "2026-08-31", period: "lastMonth" });
    // Its sixteen months are all in: nothing more to say.
    expect(screen.queryByText(/searchConsole\.historyFilling/)).not.toBeInTheDocument();
  });

  it("says where its days start while Google's 16 months are still coming in (search-console-first-collection-plan.md, SF5)", () => {
    at("/app/search-console/site_1");
    answer({
      "searchConsoleConnect:searchConsoleStatus": status({}, { historyWhole: false, daysFrom: "2026-06-29", oldestDay: "2026-06-29" }),
      "searchConsoleReads:searchConsolePerformance": { days: [], totals: FIGURES, previous: null, named: null },
    });
    render(<SearchConsolePerformancePage />);
    expect(screen.getByText(/searchConsole\.historyFilling/)).toBeInTheDocument();
  });

  it("says it for a country kept ready too, from that country's own first day (SF3)", () => {
    at("/app/search-console/site_1", "country=moz");
    answer({
      "searchConsoleConnect:searchConsoleStatus": status({}, { countriesNewest: [{ country: "moz", newestDay: "2026-09-26", daysFrom: "2026-06-29", historyWhole: false }] }),
      "searchConsoleReads:searchConsolePerformance": { days: [], totals: FIGURES, previous: null, named: null },
    });
    render(<SearchConsolePerformancePage />);
    expect(screen.getByText(/searchConsole\.historyFilling/)).toBeInTheDocument();
  });

  it("names the first day Google holds when the days before start earlier (Anthony, 17 December 2026: \"yes agree\")", () => {
    at("/app/search-console/site_1", "period=last6Months");
    answer({
      "searchConsoleConnect:searchConsoleStatus": status(),
      "searchConsoleReads:searchConsolePerformance": { days: [], totals: FIGURES, previous: null, named: null },
      // Last 6 months to 26 September is set against 27 September 2025 to 26 March 2026; Google holds the website from 10
      // January, inside the days before, so the notice over the page says nothing.
      "searchConsoleSpans:searchConsoleFirstDayHeld": { day: "2026-01-10", days: 260 },
    });
    render(<SearchConsolePerformancePage />);
    expect(screen.getAllByText(/^searchConsole\.figures\.heldFrom /).length).toBeGreaterThan(0);
    expect(screen.queryByText(/^searchConsole\.figures\.nothingBefore /)).not.toBeInTheDocument();
    expect(screen.queryByText("searchConsole.figures.noBefore")).not.toBeInTheDocument();
    const asked = vi.mocked(useQuery).mock.calls.filter(([reference]) => convexPath(reference).endsWith("searchConsoleFirstDayHeld")).map(([, args]) => args).filter((args) => args !== "skip");
    expect(asked.at(-1)).toMatchObject({ siteId: "site_1", to: "2026-09-26" });
  });

  it("leaves Google's first day to the notice over the page when that says it, and says there's nothing to compare with", () => {
    at("/app/search-console/site_1", "period=last6Months");
    answer({
      "searchConsoleConnect:searchConsoleStatus": status(),
      "searchConsoleReads:searchConsolePerformance": { days: [], totals: FIGURES, previous: null, named: null },
      // Last 6 months from 27 March; Google holds the website from 1 August.
      "searchConsoleSpans:searchConsoleFirstDayHeld": { day: "2026-08-01", days: 57 },
    });
    render(<SearchConsolePerformancePage />);
    expect(screen.getAllByText(/^searchConsole\.figures\.nothingBefore /).length).toBeGreaterThan(0);
    expect(screen.queryByText(/^searchConsole\.figures\.heldFrom /)).not.toBeInTheDocument();
  });

  it("says the days before aren't held yet while Google's 16 months are still coming in", () => {
    at("/app/search-console/site_1", "period=last6Months");
    answer({
      "searchConsoleConnect:searchConsoleStatus": status({}, { historyWhole: false, daysFrom: "2026-04-23", oldestDay: "2026-04-23" }),
      "searchConsoleReads:searchConsolePerformance": { days: [], totals: FIGURES, previous: null, named: null },
      "searchConsoleSpans:searchConsoleFirstDayHeld": { day: "2026-04-23", days: 157 },
    });
    render(<SearchConsolePerformancePage />);
    expect(screen.getAllByText("searchConsole.figures.noBefore").length).toBeGreaterThan(0);
    expect(screen.queryByText(/^searchConsole\.figures\.heldFrom /)).not.toBeInTheDocument();
  });

  it("says a newly connected website's first 90 days are coming in now (SF1)", () => {
    at("/app/search-console/site_1");
    answer({ "searchConsoleConnect:searchConsoleStatus": status({}, { newestDay: null, oldestDay: null, daysFrom: null, lastCollectedAt: null, collectingNow: true }) });
    render(<SearchConsolePerformancePage />);
    expect(screen.getByText("searchConsole.connection.collectingTitle")).toBeInTheDocument();
    expect(screen.queryByText("searchConsole.connection.nothingCollectedTitle")).not.toBeInTheDocument();
  });
});

describe("Keywords", () => {
  const row = {
    band: "1-3", previousPosition: null, positionChange: null, count: 2, top: "https://acme-shop.test/plumbers/", tracked: false,
    kind: null, volume: null, estimate: null, brand: false, usualCtr: null, expected: null, topShare: null, next: null, nextShare: null, verdict: null, gap: null,
  };
  const LIST = {
    rows: [
      { key: "plumber leeds", clicks: 8, impressions: 100, ctr: 0.08, position: 3, previousClicks: 2, change: 6, share: 0.6, ...row, tracked: true },
      { key: "emergency plumber", clicks: 3, impressions: 100, ctr: 0.03, position: 6, previousClicks: null, change: 3, share: 0.25, ...row, band: "4-10" },
    ],
    total: 2, page: 1, pages: 1, size: 25, cut: null, preparing: false, current: true, named: 11, listed: 2, comparable: true,
    live: false, from: "2026-08-28", to: "2026-09-26",
  };
  const TRACKING = { keywords: { count: 1, limit: 200 }, pages: { count: 0, limit: 100 } };

  it("reads the list a page at a time, ordered by the heading pressed, in the lean table: the keyword and five figures, one line each", () => {
    at("/app/search-console/site_1/keywords");
    answer({
      "searchConsoleConnect:searchConsoleStatus": status(),
      "searchConsoleLists:searchConsoleListPage": LIST,
      "searchConsoleTracking:searchConsoleTracking": TRACKING,
    });
    render(<SearchConsoleSearchesPage />);
    expect(screen.getByText("plumber leeds")).toBeInTheDocument();
    // The table rule (AGENTS.md "Tables are lean", 2026-11-17): Track, Pages and Top page are on the keyword's own screen.
    const headings = screen.getAllByRole("columnheader").map((heading) => heading.textContent?.replace(/\s+/g, "") ?? "");
    expect(headings).toEqual([
      "searchConsole.keywords.chart.tickHeading", "searchConsole.table.keyword", "searchConsole.table.clicks", "searchConsole.table.change",
      "common.table.impscommon.table.impressions", "searchConsole.table.ctr", "searchConsole.table.position",
    ]);
    // IMPS in the heading, with what the column counts on hover (Anthony, 17 December 2026: "called impressions IMPS").
    expect(screen.getByText("common.table.imps").parentElement).toHaveAttribute("title", "searchConsole.table.shownTitle");
    expect(screen.queryByText("/plumbers/")).toBeNull();
    expect(screen.queryByRole("checkbox", { name: /searchConsole\.track\./ })).toBeNull();
    const asked = vi.mocked(useQuery).mock.calls.filter(([reference]) => convexPath(reference).endsWith("searchConsoleListPage")).at(-1)?.[1];
    // The last thirty days, ending on Google's newest: a ready-made period, read on the server.
    expect(asked).toMatchObject({ dimension: "query", from: "2026-08-01", to: "2026-08-31", sort: "clicks", direction: "desc", page: 1, rows: 25 });

    fireEvent.click(screen.getByRole("button", { name: /searchConsole\.table\.position/ }));
    expect(new URLSearchParams(String(nav.replace.mock.calls.at(-1)?.[0]).split("?")[1]).get("sort")).toBe("position");
  });

  it("says when a long period had more searches than fit, and how many were left out, never in silence (18 November 2026)", () => {
    at("/app/search-console/site_1/keywords");
    answer({
      "searchConsoleConnect:searchConsoleStatus": status({}, { searchesLetGo: 12500 }),
      "searchConsoleLists:searchConsoleListPage": LIST,
      "searchConsoleTracking:searchConsoleTracking": TRACKING,
    });
    render(<SearchConsoleSearchesPage />);
    expect(screen.getByText("searchConsole.connection.searchesLetGo 12,500")).toBeInTheDocument();
    cleanup();
    // Every search fits: nothing said.
    at("/app/search-console/site_1/keywords");
    answer({
      "searchConsoleConnect:searchConsoleStatus": status(),
      "searchConsoleLists:searchConsoleListPage": LIST,
      "searchConsoleTracking:searchConsoleTracking": TRACKING,
    });
    render(<SearchConsoleSearchesPage />);
    expect(screen.queryByText(/searchConsole\.connection\.searchesLetGo/)).toBeNull();
  });

  it("says a newly connected website's lists are on their way", () => {
    at("/app/search-console/site_1/keywords");
    answer({
      "searchConsoleConnect:searchConsoleStatus": status(),
      "searchConsoleLists:searchConsoleListPage": { ...LIST, rows: [], total: 0, pages: 0, preparing: true, named: null, listed: 0, comparable: false, from: null, to: null },
    });
    render(<SearchConsoleSearchesPage />);
    expect(screen.getByText("searchConsole.table.preparing")).toBeInTheDocument();
  });
});

describe("the pages beyond Google's own", () => {
  const row = {
    band: "4-10", previousPosition: 5.1, positionChange: 0.8, count: 2, top: "https://acme-shop.test/", tracked: false,
    kind: "BUYING", volume: 2400, estimate: null, brand: false, usualCtr: null, expected: null, topShare: null, next: null, nextShare: null, verdict: null, gap: null,
  };
  const summary = {
    rows: 1, of: 3, clicks: 43, impressions: 1541, tracked: 0, gaining: 1, losing: 0, gained: 12, lost: 0, volume: 2400, estimate: 0, expected: 0,
    high: 0, low: 0, pagesInvolved: null, pagesShown: null, bands: { "1-3": 0, "4-10": 1, "11-20": 0, "21-50": 0, "51+": 0 }, bandsBefore: null, brand: null,
    kinds: [{ kind: "BUYING", rows: 1, clicks: 43 }],
  };
  const LIST = {
    rows: [{ key: "ai agency", clicks: 43, impressions: 1541, ctr: 0.028, position: 4.3, previousClicks: 31, change: 12, share: 1, ...row }],
    total: 1, page: 1, pages: 1, size: 25, cut: null, preparing: false, current: true, named: 43, listed: 1, comparable: true,
    live: false, from: "2026-08-28", to: "2026-09-26", summary,
  };

  // Wins and losses was dropped on 2026-11-19 (Anthony: "Yes, drop it"): the eye's links, and old links forwarded by
  // next.config.ts, open Keywords sorted by Up or down, the most gained first, or with dir=asc the most lost.
  it.each([
    ["?sort=change", "desc"],
    ["?sort=change&dir=asc", "asc"],
  ])("Keywords opened at %s lists the keywords by their change in clicks", (search, direction) => {
    at("/app/search-console/site_1/keywords", search);
    answer({ "searchConsoleConnect:searchConsoleStatus": status(), "searchConsoleLists:searchConsoleListPage": LIST });
    render(<SearchConsoleSearchesPage />);
    expect(screen.getByText("ai agency")).toBeInTheDocument();
    const asked = vi.mocked(useQuery).mock.calls.filter(([reference]) => convexPath(reference).endsWith("searchConsoleListPage")).at(-1)?.[1];
    expect(asked).toMatchObject({ dimension: "query", sort: "change", direction });
  });
});

describe("the connection", () => {
  it("has the admin choose among the account's properties for the website", async () => {
    at("/app/search-console/site_1/connection");
    answer({
      "searchConsoleConnect:searchConsoleStatus": status({}, {
        status: "CHOOSING",
        property: null,
        newestDay: null,
        choices: [
          { property: "https://www.acme-shop.test/", permission: "siteFullUser" },
          { property: "https://acme-shop.test/blog/", permission: "siteOwner" },
        ],
      }),
    });
    render(<SearchConsoleConnectionPage />);
    fireEvent.click(screen.getByLabelText(/https:\/\/acme-shop\.test\/blog\//));
    fireEvent.click(screen.getByRole("button", { name: "searchConsole.connection.use" }));
    await waitFor(() => expect(mutations.choose).toHaveBeenCalledWith({ siteId: "site_1", property: "https://acme-shop.test/blog/" }));
  });

  it("asks a yes or a no in the kit's confirmation before disconnecting", async () => {
    at("/app/search-console/site_1/connection");
    answer({ "searchConsoleConnect:searchConsoleStatus": status() });
    render(<SearchConsoleConnectionPage />);
    expect(screen.getByText("searchConsole.connection.lines.domain acme-shop.test searchConsole.connection.permissions.siteOwner")).toBeInTheDocument();
    expect(screen.getByText("searchConsole.connection.disconnectHint no")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "searchConsole.connection.disconnect" }));
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("searchConsole.connection.confirm no");
    expect(screen.getByRole("button", { name: "searchConsole.connection.keep" })).toBeInTheDocument();
    expect(mutations.disconnect).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "searchConsole.connection.confirmDisconnect" }));
    await waitFor(() => expect(mutations.disconnect).toHaveBeenCalledWith({ siteId: "site_1" }));
  });

  it("says how the figures get here in plain lines, as Google Analytics' Connection does", () => {
    at("/app/search-console/site_1/connection");
    answer({
      "searchConsoleConnect:searchConsoleStatus": status({}, { analytics: "SAME", daysFrom: "2025-06-11", oldestDay: "2026-07-08" }),
      "searchConsoleConnect:searchConsoleLinesFrom": "2026-09-17",
    });
    render(<SearchConsoleConnectionPage />);
    expect(screen.getByText(/^searchConsole\.connection\.status\.working \S/)).toBeInTheDocument();
    expect(screen.getByText("searchConsole.connection.lines.source")).toBeInTheDocument();
    expect(screen.getByText(/^searchConsole\.connection\.lines\.last(Today|On) /)).toBeInTheDocument();
    // Its totals reach further back than each search and page: both are said.
    expect(screen.getByText(/^searchConsole\.connection\.lines\.history .+2025 .+2026$/)).toBeInTheDocument();
    // Each search and page goes back to where its lines begin, never to the oldest day collected, which never moves:
    // ronins.co.uk's said 8 Jul 2026 while its lines began on 17 Sep (data audit, 16 December 2026).
    const history = screen.getByText(/^searchConsole\.connection\.lines\.history /).textContent ?? "";
    expect(history).toContain(formatDay("2026-09-17"));
    expect(history).not.toContain(formatDay("2026-07-08"));
    expect(screen.getByText("searchConsole.connection.lines.older")).toBeInTheDocument();
    expect(screen.getByText("searchConsole.connection.lines.accountShared owner@acme-shop.test")).toBeInTheDocument();
    expect(screen.getByText("searchConsole.connection.lines.domain acme-shop.test searchConsole.connection.permissions.siteOwner")).toBeInTheDocument();
    // Google Analytics is connected too, so disconnecting says it stays.
    expect(screen.getByText("searchConsole.connection.disconnectHint yes")).toBeInTheDocument();
  });

  it("says a property on an address, and only how far back the kept figures go once disconnected", () => {
    at("/app/search-console/site_1/connection");
    answer({
      "searchConsoleConnect:searchConsoleStatus": status({}, { property: "https://www.acme-shop.test/", permission: "siteFullUser" }),
    });
    render(<SearchConsoleConnectionPage />);
    expect(screen.getByText("searchConsole.connection.lines.prefix https://www.acme-shop.test/ searchConsole.connection.permissions.siteFullUser")).toBeInTheDocument();
    expect(screen.getByText("searchConsole.connection.lines.account owner@acme-shop.test")).toBeInTheDocument();
    cleanup();

    answer({
      "searchConsoleConnect:searchConsoleStatus": status({}, { status: "DISCONNECTED", disconnectedAt: Date.parse("2026-09-28T10:00:00Z") }),
      "searchConsoleConnect:searchConsoleLinesFrom": null,
    });
    render(<SearchConsoleConnectionPage />);
    expect(screen.getByText(/^searchConsole\.connection\.lines\.historyOne /)).toBeInTheDocument();
    expect(screen.queryByText("searchConsole.connection.lines.source")).not.toBeInTheDocument();
    expect(screen.queryByText(/status\.working/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "searchConsole.connection.disconnect" })).not.toBeInTheDocument();
  });

  it("says why the last sign-in did not connect, with the account it was tried with", () => {
    at("/app/search-console/site_1/connection");
    answer({
      "searchConsoleConnect:searchConsoleStatus": status({}, {
        status: "CONNECTING",
        property: null,
        newestDay: null,
        attempt: { outcome: "NO_PROPERTY", account: "someone@gmail.test", at: Date.now() },
      }),
    });
    render(<SearchConsoleConnectionPage />);
    expect(screen.getByText("searchConsole.connection.attemptTitle.NO_PROPERTY acme-shop.test someone@gmail.test")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "searchConsole.connect.button" })).toBeInTheDocument();
  });
});
