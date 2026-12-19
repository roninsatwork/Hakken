import { cleanup, fireEvent, renderWithProviders as render, screen, waitFor } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAction, useMutation, useQuery } from "convex/react";

import { answerQueries, convexPath } from "@/src/test/siteViewFixtures";
import { SearchConsoleCountryPicker } from "./_components/SearchConsoleCountryPicker";
import SearchConsoleSiteLayout from "./[siteId]/layout";
import SearchConsolePerformancePage from "./[siteId]/page";
import SearchConsoleKeywordsPage from "./[siteId]/keywords/page";
import SearchConsolePagesPage from "./[siteId]/pages/page";
import SearchConsoleKeywordPage from "./[siteId]/keywords/keyword/page";
import SearchConsoleNewLostPage from "./[siteId]/new-and-lost/page";
import SearchConsoleBandsPage from "./[siteId]/position-bands/page";
import SearchConsolePlacesPage from "./[siteId]/countries-and-devices/page";
import { STARTING_CONSOLE_LIMITS } from "@/src/test/searchConsoleLimits";
import { useScreenDay } from "@/src/test/realTime";

/**
 * The country choice beside the date boxes (docs/plans/active/
 * search-console-plan.md §16; home countries only since 2026-10-06,
 * search-console-home-countries-plan.md): it offers the website's home
 * countries, its main one first; every page reads the country chosen — a
 * country kept ready from what is kept, or asked of Google before its first
 * collection — and the tables have no Country filter of their own.
 */

const nav = vi.hoisted(() => ({ pathname: "/app/search-console/site_1", search: "", replace: vi.fn(), push: vi.fn() }));

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
// The shared mock, with the values a wording is given written after its key.
vi.mock("next-intl", async () => {
  const base = (await import("@/src/test/screenMocks")).nextIntl();
  return {
    ...base,
    useTranslations: (namespace: string) => {
      const t = (key: string, values?: Record<string, unknown>) => [`${namespace}.${key}`, ...Object.values(values ?? {})].join(" ");
      return Object.assign(t, { rich: t, has: () => false });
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
  historyDone: true,
  clearing: false,
  lastCollectedAt: Date.parse("2026-09-27T10:02:00Z"),
  problem: null,
  attempt: null,
};

const STATUS = {
  configured: true,
  owned: true,
  canManage: true,
  host: "acme-shop.test",
  ownSites: [{ siteId: "site_1", host: "acme-shop.test" }],
  historyFrom: "2025-05-26", limits: STARTING_CONSOLE_LIMITS,
  connection: CONNECTION,
};

const FIGURES = { clicks: 1284, impressions: 61920, ctr: 1284 / 61920, position: 21.4 };
const PERFORMANCE = { days: [{ day: "2026-09-26", clicks: 40, impressions: 2000, ctr: 0.02, position: 21 }], totals: FIGURES, previous: null, named: null, live: false };

const ROW = {
  key: "plumber leeds", clicks: 8, impressions: 100, ctr: 0.08, position: 3, previousClicks: 2, change: 6, share: 0.6,
  band: "1-3", previousPosition: null, positionChange: null, count: 2, top: "https://acme-shop.test/plumbers/", tracked: false,
  kind: null, volume: null, estimate: null, brand: false, usualCtr: null, expected: null, topShare: null, next: null, nextShare: null, verdict: null, gap: null,
};
const SUMMARY = {
  rows: 1, of: 1, clicks: 8, impressions: 100, tracked: 0, gaining: 1, losing: 0, gained: 6, lost: 0, volume: 0, estimate: 0, expected: 0,
  high: 0, low: 0, pagesInvolved: null, pagesShown: null, bands: { "1-3": 1, "4-10": 0, "11-20": 0, "21-50": 0, "51+": 0 }, bandsBefore: null, brand: null, kinds: [],
};
const LIST = {
  rows: [ROW], total: 1, page: 1, pages: 1, size: 25, cut: null, preparing: false, current: true, named: 8, listed: 1, comparable: true,
  live: false, from: "2026-08-28", to: "2026-09-26", summary: SUMMARY,
};
const TRACKING = { keywords: { count: 0, limit: 200 }, pages: { count: 0, limit: 100 } };

/** The actions a test answers, by the end of their name; any other is kept here by its whole name when first used, and never answers. */
let actions: Record<string, ReturnType<typeof vi.fn>> = {};

function answer(queries: Record<string, unknown>) {
  vi.mocked(useQuery).mockImplementation(answerQueries(queries));
  vi.mocked(useMutation).mockImplementation((() => vi.fn()) as never);
  vi.mocked(useAction).mockImplementation(((reference: unknown) => {
    const name = convexPath(reference);
    const match = Object.keys(actions).find((suffix) => name.endsWith(suffix));
    if (match) return actions[match];
    actions[name] = vi.fn(() => new Promise(() => undefined));
    return actions[name];
  }) as never);
}

/** The questions put to Google live so far, by name. */
function askedOfGoogle(): string[] {
  return Object.entries(actions).filter(([name, action]) => /Live/.test(name) && action.mock.calls.length > 0).map(([name]) => name);
}

/** What a read was last asked, by the end of its name. */
function askedOf(suffix: string): Array<Record<string, unknown>> {
  return vi.mocked(useQuery).mock.calls
    .filter(([reference, args]) => convexPath(reference).endsWith(suffix) && args !== "skip")
    .map(([, args]) => args as Record<string, unknown>);
}

/** The address the page last wrote. */
function written(): URLSearchParams {
  return new URLSearchParams(String(nav.replace.mock.calls.at(-1)?.[0]).split("?")[1] ?? "");
}

/** Each test its own page, so the address writes of one never reach the next. */
let pageNumber = 0;
function at(path: string, search = "") {
  pageNumber += 1;
  nav.pathname = `${path}#${pageNumber}`;
  nav.search = search;
}

beforeEach(() => {
  // Sunday 27 September: Google's newest day the Saturday before; the date menu opens on last month (calendar-periods-plan.md).
  useScreenDay("2026-09-27");
  vi.mocked(useQuery).mockReset();
  vi.mocked(useMutation).mockReset();
  vi.mocked(useAction).mockReset();
  nav.replace.mockClear();
  nav.push.mockClear();
  actions = {};
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("the country choice", () => {
  it("offers the website's home countries only: its main one first, which every page opens on, then those kept ready beside it (2026-10-06)", () => {
    at("/app/search-console/site_1");
    answer({ "searchConsoleCountries:searchConsoleCountryChoices": { main: "gbr", ready: ["irl", "usa"] } });
    render(<SearchConsoleCountryPicker />);
    const select = screen.getByRole("combobox", { name: "searchConsole.country.label" }) as HTMLSelectElement;
    expect(select.value).toBe("");
    expect([...select.options].map((option) => [option.value, option.textContent])).toEqual([["", "United Kingdom"], ["irl", "Ireland"], ["usa", "United States"]]);
    expect(select.querySelectorAll("optgroup")).toHaveLength(0);

    fireEvent.change(select, { target: { value: "irl" } });
    expect(written().get("country")).toBe("irl");
  });

  it("an address naming the main country, or one not kept, reads as the main one; choosing it takes the country out of the address", () => {
    answer({ "searchConsoleCountries:searchConsoleCountryChoices": { main: "gbr", ready: ["irl"] } });
    for (const named of ["gbr", "moz"]) {
      at("/app/search-console/site_1", `country=${named}`);
      const { unmount } = render(<SearchConsoleCountryPicker />);
      expect((screen.getByRole("combobox", { name: "searchConsole.country.label" }) as HTMLSelectElement).value).toBe("");
      unmount();
    }
    at("/app/search-console/site_1", "country=irl");
    render(<SearchConsoleCountryPicker />);
    const select = screen.getByRole("combobox", { name: "searchConsole.country.label" }) as HTMLSelectElement;
    expect(select.value).toBe("irl");
    fireEvent.change(select, { target: { value: "" } });
    expect(written().has("country")).toBe(false);
  });

  it("sits beside the date boxes on every page of a website", () => {
    at("/app/search-console/site_1", "country=irl");
    answer({
      "searchConsoleConnect:searchConsoleStatus": STATUS,
      "searchConsoleCountries:searchConsoleCountryChoices": { main: "gbr", ready: ["irl"] },
    });
    render(<SearchConsoleSiteLayout><p>the page</p></SearchConsoleSiteLayout>);
    expect(screen.getByRole("combobox", { name: "searchConsole.country.label" })).toBeInTheDocument();
    // The Dates menu's chip names itself and its choice (sees-header-and-rolling-dates-plan.md): This month, as Google has
    // sent 26 September (Anthony, 17 December 2026).
    expect(screen.getByRole("button", { name: /^common\.periods\.label: common\.periods\.thisMonth/ })).toBeInTheDocument();
  });
});

describe("a period Google has sent none of yet", () => {
  it("shows the page's title and one plain line in place of the page, but leaves pages with days of their own alone (rule 9)", () => {
    // Monday 28 September: This week has begun, and Google's newest day is the Saturday before.
    useScreenDay("2026-09-28");
    answer({
      "searchConsoleConnect:searchConsoleStatus": STATUS,
      "searchConsoleCountries:searchConsoleCountryChoices": { main: "gbr", ready: [] },
    });
    at("/app/search-console/site_1/keywords", "period=thisWeek");
    nav.pathname = "/app/search-console/site_1/keywords";
    const { unmount } = render(<SearchConsoleSiteLayout><p>the page</p></SearchConsoleSiteLayout>);
    expect(screen.queryByText("the page")).not.toBeInTheDocument();
    expect(screen.getByText(/common\.periods\.noDaysYet/)).toBeInTheDocument();
    unmount();

    nav.pathname = "/app/search-console/site_1/volatility";
    render(<SearchConsoleSiteLayout><p>the page</p></SearchConsoleSiteLayout>);
    expect(screen.getByText("the page")).toBeInTheDocument();
  });
});

describe("a country the website keeps ready", () => {
  it("is passed to the figures and the list, read from what is kept, never asked of Google", () => {
    at("/app/search-console/site_1/keywords", "country=gbr");
    answer({
      "searchConsoleConnect:searchConsoleStatus": STATUS,
      "searchConsoleReads:searchConsolePerformance": PERFORMANCE,
      "searchConsoleLists:searchConsoleListPage": LIST,
      "searchConsoleTracking:searchConsoleTracking": TRACKING,
    });
    render(<SearchConsoleKeywordsPage />);
    expect(screen.getByText("plumber leeds")).toBeInTheDocument();
    expect(askedOf("searchConsoleListPage").at(-1)).toMatchObject({ dimension: "query", country: "gbr", from: "2026-08-01", to: "2026-08-31" });
    expect(askedOf("searchConsolePerformance").at(-1)).toMatchObject({ country: "gbr" });
    expect(askedOfGoogle()).toEqual([]);
  });

  it("a day behind all countries, reads its own ready-made figures: a period still going ends on its own newest day (drift fixes, 2026-10-03)", () => {
    at("/app/search-console/site_1/keywords", "country=gbr&period=thisMonth");
    answer({
      "searchConsoleConnect:searchConsoleStatus": { ...STATUS, connection: { ...STATUS.connection, countriesNewest: [{ country: "gbr", newestDay: "2026-09-25", daysFrom: "2025-05-26", historyWhole: true }] } },
      "searchConsoleReads:searchConsolePerformance": PERFORMANCE,
      "searchConsoleLists:searchConsoleListPage": LIST,
      "searchConsoleTracking:searchConsoleTracking": TRACKING,
    });
    render(<SearchConsoleKeywordsPage />);
    expect(askedOf("searchConsoleListPage").at(-1)).toMatchObject({ country: "gbr", from: "2026-09-01", to: "2026-09-25" });
    expect(askedOfGoogle()).toEqual([]);
  });

  it("on Countries and devices narrows the devices only: the countries are every country", () => {
    at("/app/search-console/site_1/countries-and-devices", "country=gbr");
    answer({
      "searchConsoleConnect:searchConsoleStatus": STATUS,
      "searchConsoleLists:searchConsoleSplitList": { rows: [], preparing: false, current: true, named: 0, listed: 0, comparable: true, live: false, from: null, to: null },
    });
    render(<SearchConsolePlacesPage />);
    const asked = askedOf("searchConsoleSplitList");
    const countries = asked.filter((args) => args.dimension === "country").at(-1);
    const devices = asked.filter((args) => args.dimension === "device").at(-1);
    expect(countries).toBeDefined();
    expect(countries).not.toHaveProperty("country");
    expect(devices).toMatchObject({ country: "gbr" });
  });
});

describe("a country the website does not keep ready", () => {
  it("asks Google for Performance's figures in that country", async () => {
    at("/app/search-console/site_1", "country=moz");
    actions = {
      searchConsoleLiveDays: vi.fn().mockResolvedValue({ ok: true, days: PERFORMANCE.days, totals: FIGURES, previous: null, named: null }),
    };
    answer({
      "searchConsoleConnect:searchConsoleStatus": STATUS,
      "searchConsoleReads:searchConsolePerformance": { days: [], totals: null, previous: null, named: null, live: true },
    });
    render(<SearchConsolePerformancePage />);
    expect(await screen.findByText("1,284")).toBeInTheDocument();
    expect(askedOf("searchConsolePerformance").at(-1)).toMatchObject({ country: "moz" });
    expect(actions.searchConsoleLiveDays).toHaveBeenCalledWith({ siteId: "site_1", searchType: "web", from: "2026-08-01", to: "2026-08-31", period: "lastMonth", country: "moz" });
  });

  it("asks Google for a list when the server says the country is not kept ready, once, whatever the search", async () => {
    at("/app/search-console/site_1/keywords", "country=moz");
    actions = {
      searchConsoleLiveDays: vi.fn().mockResolvedValue({ ok: true, days: [], totals: FIGURES, previous: null, named: null }),
      searchConsoleLiveList: vi.fn().mockResolvedValue({ ok: true, rows: [{ ...ROW, key: "plumber maputo" }, { ...ROW, key: "plumber beira" }], cut: null, named: 8, comparable: true, summary: SUMMARY }),
    };
    answer({
      "searchConsoleConnect:searchConsoleStatus": STATUS,
      "searchConsoleReads:searchConsolePerformance": { days: [], totals: null, previous: null, named: null, live: true },
      "searchConsoleLists:searchConsoleListPage": { ...LIST, rows: [], total: 0, pages: 0, named: null, listed: 0, summary: null, from: null, to: null, live: true },
      "searchConsoleTracking:searchConsoleTracking": TRACKING,
    });
    render(<SearchConsoleKeywordsPage />);
    expect(await screen.findByText("plumber maputo")).toBeInTheDocument();
    expect(actions.searchConsoleLiveList).toHaveBeenCalledWith(expect.objectContaining({ dimension: "query", country: "moz", from: "2026-08-01", to: "2026-08-31" }));
    expect(screen.getByText("searchConsole.table.asked")).toBeInTheDocument();
    // Google's pairs weren't cut, so no line says so.
    expect(screen.queryByText(/searchConsole\.table\.pairsCut/)).not.toBeInTheDocument();
    await waitFor(() => expect(actions.searchConsoleLiveDays).toHaveBeenCalledWith(expect.objectContaining({ country: "moz" })));

    // A search is worked out from Google's answer: neither the server nor Google is asked again.
    // Waited for by what it does — the other row goes — never for a fixed time,
    // which a busy run outlasts and then checks nothing (AGENTS.md, "Tests that never flake").
    fireEvent.change(screen.getByPlaceholderText("searchConsole.keywords.searchPlaceholder"), { target: { value: "maputo" } });
    await waitFor(() => expect(screen.queryByText("plumber beira")).not.toBeInTheDocument());
    expect(screen.getByText("plumber maputo")).toBeInTheDocument();
    expect(actions.searchConsoleLiveList).toHaveBeenCalledTimes(1);
    expect(askedOf("searchConsoleListPage").every((args) => !("q" in args))).toBe(true);
  });

  // Anthony, 18 November 2026: "add it for completeness". Google gives at most 50,000 keyword-and-page pairs an ask, and a
  // list built from them says so when it reached that, beside "Asked of Google for these dates".
  it("a list asked of Google whose keyword-and-page pairs stopped at Google's most says so, once", async () => {
    at("/app/search-console/site_1/keywords", "country=moz");
    actions = {
      searchConsoleLiveDays: vi.fn().mockResolvedValue({ ok: true, days: [], totals: FIGURES, previous: null, named: null }),
      searchConsoleLiveList: vi.fn().mockResolvedValue({ ok: true, rows: [{ ...ROW, key: "plumber maputo" }], cut: null, named: 8, comparable: true, summary: SUMMARY, pairsCut: 50_000 }),
    };
    answer({
      "searchConsoleConnect:searchConsoleStatus": STATUS,
      "searchConsoleReads:searchConsolePerformance": { days: [], totals: null, previous: null, named: null, live: true },
      "searchConsoleLists:searchConsoleListPage": { ...LIST, rows: [], total: 0, pages: 0, named: null, listed: 0, summary: null, from: null, to: null, live: true },
      "searchConsoleTracking:searchConsoleTracking": TRACKING,
    });
    render(<SearchConsoleKeywordsPage />);
    expect(await screen.findByText("plumber maputo")).toBeInTheDocument();
    expect(screen.getAllByText("searchConsole.table.pairsCut 50,000")).toHaveLength(1);
    await waitFor(() => expect(actions.searchConsoleLiveDays).toHaveBeenCalled());
  });

  // Review fixes, 18 November 2026: every list asked of Google that reached its 50,000 says so, once, in the same place,
  // by what it holds. A list of pages cut leaves its keywords short too: its line is said, never the pairs' beside it.
  it("a list of pages asked of Google whose pages stopped at Google's most says so, once, in place of the pairs' line", async () => {
    at("/app/search-console/site_1/pages", "country=moz");
    actions = {
      searchConsoleLiveDays: vi.fn().mockResolvedValue({ ok: true, days: [], totals: FIGURES, previous: null, named: null }),
      searchConsoleLiveList: vi.fn().mockResolvedValue({
        ok: true, rows: [[{ ...ROW, key: "https://acme-shop.test/maputo/" }]], cut: null, named: 8, comparable: true, summary: SUMMARY, pairsCut: 50_000, listCut: 50_000,
      }),
    };
    answer({
      "searchConsoleConnect:searchConsoleStatus": STATUS,
      "searchConsoleReads:searchConsolePerformance": { days: [], totals: null, previous: null, named: null, live: true },
      "searchConsoleLists:searchConsoleListPage": { ...LIST, rows: [], total: 0, pages: 0, named: null, listed: 0, summary: null, from: null, to: null, live: true },
      "searchConsoleTracking:searchConsoleTracking": TRACKING,
      "pageTitles:pageTitlesFor": [],
    });
    render(<SearchConsolePagesPage />);
    expect(await screen.findByText(/^searchConsole\.table\.pagesCut 50,000 /)).toBeInTheDocument();
    expect(screen.getAllByText(/searchConsole\.table\.pagesCut/)).toHaveLength(1);
    expect(screen.queryByText(/searchConsole\.table\.pairsCut/)).not.toBeInTheDocument();
    await waitFor(() => expect(actions.searchConsoleLiveDays).toHaveBeenCalled());
  });

  it("Countries and devices asked of Google say a cut list once each, by what it holds; a whole one says nothing", async () => {
    at("/app/search-console/site_1/countries-and-devices", "period=thisWeek");
    const live = (args: { dimension: string }) => Promise.resolve({
      ok: true, rows: [[{ ...ROW, key: args.dimension === "country" ? "gbr" : "MOBILE" }]], cut: null, named: 8, comparable: true, summary: SUMMARY,
      ...(args.dimension === "country" ? { listCut: 50_000 } : {}),
    });
    actions = { searchConsoleLiveList: vi.fn(live) };
    answer({
      "searchConsoleConnect:searchConsoleStatus": STATUS,
      "searchConsoleCountries:searchConsoleCountryChoices": { main: "gbr", ready: [] },
      "searchConsoleLists:searchConsoleSplitList": { rows: [], preparing: false, current: true, named: 0, listed: 0, comparable: true, live: true, from: null, to: null },
    });
    render(<SearchConsolePlacesPage />);
    expect(await screen.findByText(/^searchConsole\.table\.countriesCut 50,000 /)).toBeInTheDocument();
    expect(screen.getAllByText(/searchConsole\.table\.countriesCut/)).toHaveLength(1);
    expect(screen.queryByText(/searchConsole\.table\.devicesCut/)).not.toBeInTheDocument();
  });

  it("New and lost says the country isn't kept ready, in place of its figures, chart and table", () => {
    at("/app/search-console/site_1/new-and-lost", "country=moz");
    answer({
      "searchConsoleConnect:searchConsoleStatus": STATUS,
      "searchConsoleChanges:searchConsoleNewLost": {
        rows: [], total: 0, page: 1, pages: 0, size: 25, cut: null, preparing: false,
        counts: { newKeywords: 0, lostKeywords: 0, newPages: 0, lostPages: 0 }, periods: [], watchedFrom: null, notReady: true,
      },
    });
    render(<SearchConsoleNewLostPage />);
    expect(screen.getByText("searchConsole.country.notReady Mozambique")).toBeInTheDocument();
    expect(screen.queryByText("searchConsole.newLost.newKeywords")).not.toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(askedOf("searchConsoleNewLost").at(-1)).toMatchObject({ country: "moz" });
  });

  it("Position bands says so in place of its chart, and still lists the keywords", () => {
    at("/app/search-console/site_1/position-bands", "country=moz");
    actions = {
      searchConsoleLiveList: vi.fn(() => new Promise(() => undefined)),
    };
    answer({
      "searchConsoleConnect:searchConsoleStatus": STATUS,
      "searchConsoleLists:searchConsoleListPage": { ...LIST, rows: [], live: true },
      "searchConsolePeriods:searchConsoleChartFigures": { periods: [], step: "day", byWeek: false, reach: null, chartWeeks: 16, notReady: true, preparing: false, notBuilt: false },
    });
    render(<SearchConsoleBandsPage />);
    expect(screen.getByText("searchConsole.country.notReady Mozambique")).toBeInTheDocument();
    expect(screen.queryByText("searchConsole.bands.chartTitle")).not.toBeInTheDocument();
    expect(askedOf("searchConsoleChartFigures").at(-1)).toMatchObject({ country: "moz" });
    expect(actions.searchConsoleLiveList).toHaveBeenCalledWith(expect.objectContaining({ country: "moz" }));
  });
});

describe("one country choice per page", () => {
  it("the Keywords and Pages tables have no Country filter of their own", () => {
    for (const [path, Page] of [["keywords", SearchConsoleKeywordsPage], ["pages", SearchConsolePagesPage]] as const) {
      at(`/app/search-console/site_1/${path}`);
      answer({
        "searchConsoleConnect:searchConsoleStatus": STATUS,
        "searchConsoleReads:searchConsolePerformance": PERFORMANCE,
        "searchConsoleLists:searchConsoleListPage": LIST,
        "searchConsoleTracking:searchConsoleTracking": TRACKING,
      });
      const { unmount } = render(<Page />);
      // The table's own chips are there (Pages has no Device since 17 November 2026; its board leaves it off).
      expect(screen.getByRole("combobox", { name: "searchConsole.filters.tracked" })).toBeInTheDocument();
      expect(screen.queryByRole("combobox", { name: /country/i })).not.toBeInTheDocument();
      unmount();
    }
  });

  it("Pages follows the country: its boxes are the country's own figures, and its pages and their days are the country's (18 November 2026)", async () => {
    at("/app/search-console/site_1/pages", "country=irl");
    actions = {
      searchConsoleKeySeries: vi.fn().mockResolvedValue({ ok: true, days: PERFORMANCE.days, daysBefore: [], totals: FIGURES, previous: null, previousHeld: true }),
    };
    answer({
      "searchConsoleConnect:searchConsoleStatus": STATUS,
      "searchConsoleCountries:searchConsoleCountryChoices": { main: "gbr", ready: ["irl"] },
      "searchConsoleReads:searchConsolePerformance": PERFORMANCE,
      "searchConsoleLists:searchConsoleListPage": { ...LIST, rows: [{ ...ROW, key: "https://acme-shop.test/plumbers/" }] },
      "searchConsoleTracking:searchConsoleTracking": TRACKING,
      "pageTitles:pageTitlesFor": [],
    });
    render(<SearchConsolePagesPage />);
    // The boxes are Performance's read for the country, never the pages added up (8 clicks here, Google tying no page to
    // the searches it hides), and no line says how the page counts.
    expect(screen.getByText("1,284")).toBeInTheDocument();
    expect(askedOf("searchConsolePerformance").at(-1)).toMatchObject({ country: "irl" });
    expect(screen.queryByText(/everyCountry/)).not.toBeInTheDocument();
    // The pages are the country's own, and so are the days of the page ticked as it opens.
    expect(askedOf("searchConsoleListPage").at(-1)).toMatchObject({ dimension: "page", country: "irl", inCountry: true });
    await waitFor(() => expect(actions.searchConsoleKeySeries).toHaveBeenCalledWith(expect.objectContaining({ dimension: "page", key: "https://acme-shop.test/plumbers/", country: "irl" })));
  });

  // Review fixes, 18 November 2026: the squares and bands by Classification read the country's own pages, as Pages and
  // Demand by Classification do, so they count the country the boxes count.
  it("Performance follows the country: its Classifications are the country's own pages, and the squares say they're the clicks on your pages", () => {
    at("/app/search-console/site_1", "country=irl&squaresSplit=classification");
    answer({
      "searchConsoleConnect:searchConsoleStatus": STATUS,
      "searchConsoleCountries:searchConsoleCountryChoices": { main: "gbr", ready: ["irl"] },
      "searchConsoleReads:searchConsolePerformance": PERFORMANCE,
      "searchConsoleLists:searchConsoleListPage": { ...LIST, summary: { ...SUMMARY, kinds: [{ kind: "SERVICE", clicks: 8, impressions: 100, previousClicks: 2, rows: 1 }] } },
    });
    render(<SearchConsolePerformancePage />);
    expect(screen.getByText("1,284")).toBeInTheDocument();
    expect(askedOf("searchConsolePerformance").at(-1)).toMatchObject({ country: "irl" });
    expect(askedOf("searchConsoleListPage").filter((args) => args.dimension === "page").at(-1)).toMatchObject({ country: "irl", inCountry: true });
    // The 8 clicks on the country's pages, fewer than its 1,284: never "All your clicks", and never "every country".
    expect(screen.getByText(/^searchConsole\.services\.squaresHint searchConsole\.performance\.squares\.noun\.clicks \S+ 8$/)).toBeInTheDocument();
    expect(screen.queryByText(/note\.classification|everyCountry/)).not.toBeInTheDocument();
  });

  it("a keyword's own screen has no Country filter either, and asks for its days and pages in the country chosen", async () => {
    at("/app/search-console/site_1/keywords/keyword", "key=plumber+leeds&country=gbr");
    actions = {
      searchConsoleKeySeries: vi.fn().mockResolvedValue({ ok: true, days: PERFORMANCE.days, totals: FIGURES, previous: null, previousHeld: true }),
      searchConsoleKeySplits: vi.fn().mockResolvedValue({ ok: true, countries: [{ key: "gbr", clicks: 8, impressions: 100, share: 1 }], devices: [] }),
      // Its pages are asked of Google when it opens (keep-less-history-plan.md, 5.1).
      searchConsoleLiveList: vi.fn().mockResolvedValue({ ok: true, rows: [[{ ...ROW, key: "https://acme-shop.test/plumbers/" }]], cut: null, named: 8, comparable: true, summary: SUMMARY }),
    };
    answer({
      "searchConsoleConnect:searchConsoleStatus": STATUS,
      "searchConsoleTracking:searchConsoleTracking": TRACKING,
      "searchConsoleTracking:searchConsoleIsTracked": false,
    });
    render(<SearchConsoleKeywordPage />);
    expect(await screen.findByText("1,284")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "searchConsole.filters.device" })).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: /country/i })).not.toBeInTheDocument();
    expect(actions.searchConsoleKeySeries).toHaveBeenCalledWith(expect.objectContaining({ dimension: "query", key: "plumber leeds", country: "gbr" }));
    // Where the clicks came from is gone from a keyword's screen (2026-11-17, Way 2): its countries and devices aren't asked.
    expect(actions.searchConsoleKeySplits).not.toHaveBeenCalled();
    expect(actions.searchConsoleLiveList).toHaveBeenCalledWith(expect.objectContaining({ within: { kind: "query", key: "plumber leeds" }, country: "gbr" }));
  });
});

describe("charts in the dates and step chosen (2026-10-04)", () => {
  it("Position bands asks for the dates and step chosen, and says when days are drawn by week", () => {
    at("/app/search-console/site_1/position-bands", "period=last12Months&step=day");
    answer({
      "searchConsoleConnect:searchConsoleStatus": STATUS,
      "searchConsoleLists:searchConsoleListPage": LIST,
      "searchConsolePeriods:searchConsoleChartFigures": {
        periods: [{ start: "2026-09-21", lastDay: "2026-09-26", days: 6, length: 7, top3: 1, top10: 2, top20: 0, rest: 3, brandClicks: 0, otherClicks: 0 }],
        step: "week", byWeek: true, dayFrom: "2026-06-29", reach: null, chartWeeks: 16, notReady: false, preparing: false, notBuilt: false,
      },
    });
    render(<SearchConsoleBandsPage />);
    expect(askedOf("searchConsoleChartFigures").at(-1)).toMatchObject({ from: "2025-09-27", to: "2026-09-26", step: "day" });
    // Names the first day held as a day (7 December 2026).
    expect(screen.getByText(/^searchConsole\.chart\.byWeek .*29/)).toBeInTheDocument();
  });

  it("Position bands says how far the charts reach when the dates go further", () => {
    at("/app/search-console/site_1/position-bands", "period=last12Months&step=week");
    answer({
      "searchConsoleConnect:searchConsoleStatus": STATUS,
      "searchConsoleLists:searchConsoleListPage": LIST,
      "searchConsolePeriods:searchConsoleChartFigures": {
        periods: [{ start: "2026-06-08", lastDay: "2026-06-14", days: 7, length: 7, top3: 1, top10: 0, top20: 0, rest: 0, brandClicks: 0, otherClicks: 0 }],
        step: "week", byWeek: false, reach: "2026-06-08", chartWeeks: 16, notReady: false, preparing: false, notBuilt: false,
      },
    });
    render(<SearchConsoleBandsPage />);
    expect(screen.getByText(/^searchConsole\.chart\.reach 16 /)).toBeInTheDocument();
  });

  it("Position bands, Way 3: the country's own list, and 21 and below off at first where the dates reach weeks before the lines (2026-11-19)", () => {
    at("/app/search-console/site_1/position-bands", "country=gbr&period=last3Months");
    answer({
      "searchConsoleConnect:searchConsoleStatus": STATUS,
      // Last 3 months from 27 June; the lines a month later.
      "searchConsoleConnect:searchConsoleLinesFrom": "2026-07-28",
      "searchConsoleLists:searchConsoleListPage": LIST,
      "searchConsolePeriods:searchConsoleChartFigures": {
        periods: [{ start: "2026-09-21", lastDay: "2026-09-26", days: 6, length: 7, top3: 1, top10: 2, top20: 0, rest: 3, brandClicks: 0, otherClicks: 0 }],
        step: "week", byWeek: false, reach: null, chartWeeks: 16, notReady: false, preparing: false, notBuilt: false,
      },
    });
    const { container } = render(<SearchConsoleBandsPage />);
    expect(askedOf("searchConsoleListPage").at(-1)).toMatchObject({ dimension: "query", country: "gbr" });
    expect(askedOfGoogle()).toEqual([]);
    // The chart of each place on Google came off on Anthony's word the same day; MirrorBars stays a shared part.
    expect(container.querySelector('[data-part="mirror-bars"]')).toBeNull();
    // 21 and below is off at first, and the chart says why.
    expect(screen.getByText("searchConsole.bands.restOff")).toBeInTheDocument();
  });

  it("Position bands says nothing and shows 21 and below where the lines hold every week shown (Anthony, 17 December 2026: \"Long periods only\")", () => {
    at("/app/search-console/site_1/position-bands", "country=gbr&period=last3Months");
    answer({
      "searchConsoleConnect:searchConsoleStatus": STATUS,
      // Last 3 months from 27 June, the lines from 28 June: a day short, as ronins.co.uk's 16 September.
      "searchConsoleConnect:searchConsoleLinesFrom": "2026-06-28",
      "searchConsoleLists:searchConsoleListPage": LIST,
      "searchConsolePeriods:searchConsoleChartFigures": {
        periods: [{ start: "2026-09-21", lastDay: "2026-09-26", days: 6, length: 7, top3: 1, top10: 2, top20: 0, rest: 3, brandClicks: 0, otherClicks: 0 }],
        step: "week", byWeek: false, reach: null, chartWeeks: 16, notReady: false, preparing: false, notBuilt: false,
      },
    });
    render(<SearchConsoleBandsPage />);
    expect(screen.queryByText("searchConsole.bands.restOff")).toBeNull();
    expect(screen.queryByText("searchConsole.bands.restOn")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /ui\.seriesTicks\.show/ }));
    expect(screen.getByRole("checkbox", { name: "searchConsole.bands.below" })).toBeChecked();
  });

  it("New and lost asks for the step chosen", () => {
    at("/app/search-console/site_1/new-and-lost", "period=last12Months&step=month");
    answer({
      "searchConsoleConnect:searchConsoleStatus": STATUS,
      "searchConsoleChanges:searchConsoleNewLost": {
        rows: [], total: 0, page: 1, pages: 0, size: 25, cut: null, preparing: false, notReady: false, watchedFrom: null,
        counts: { newKeywords: 0, lostKeywords: 0, newPages: 0, lostPages: 0 },
        periods: [{ start: "2026-09-01", lastDay: "2026-09-26", gained: 2, lost: 1 }],
      },
    });
    render(<SearchConsoleNewLostPage />);
    expect(askedOf("searchConsoleNewLost").at(-1)).toMatchObject({ from: "2025-09-27", to: "2026-09-26", step: "month" });
  });
});
