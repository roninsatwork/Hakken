import { cleanup, fireEvent, renderWithProviders as render, screen, within } from "@/src/test/renderWithProviders";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useQuery } from "convex/react";

import { answerQueries, convexPath } from "@/src/test/siteViewFixtures";
import { ukDay } from "@/convex/utils/calendarPeriods";
import { lastTwelveMonths } from "../../_components/YearChart";
import SiteKeywordsPage from "./page";

const nav = vi.hoisted(() => ({ pathname: "/app/sites/site_1/keywords", search: "", replace: vi.fn() }));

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
  useRouter: () => ({ replace: nav.replace, push: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ siteId: "site_1" }),
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));

/** A row of the list as the server sends it: ronins.co.uk's, as dev held them on 2026-09-26. */
function keywordRow(keyword: string, fields: { volume: number; cpc: number | null; traffic: number; page: string }) {
  return {
    _id: `rank_${keyword}`, keyword, position: 1, previousPosition: 1, change: 0, status: "SAME", band: "p01_03",
    url: null, previousPage: null, intent: "BUYING", day: "2026-09-26", firstSeenDay: "2026-09-01",
    difficulty: 20, trend: [], trafficValue: null, serpFeatures: [], ...fields,
  };
}

const LIST = {
  rows: [
    keywordRow("ai agency london", { volume: 110, cpc: 11.82, traffic: 38, page: "/ai-agency/" }),
    keywordRow("brand identity prism kapferer", { volume: 880, cpc: null, traffic: 0, page: "/hub/kapferer-brand-identity-prism/" }),
  ],
  total: 807, page: 1, pages: 33, size: 25, cut: null, preparing: false,
};

const SITE = { host: "ronins.co.uk", checkDays: ["2026-09-26", "2026-09-24"], counts: { keywords: 807, keywordsStored: 807 } };

/** Each test its own page, so the address writes of one never reach the next. */
let pageNumber = 0;
function openAt(search = "", list = LIST) {
  pageNumber += 1;
  nav.pathname = `/app/sites/site_1/keywords-${pageNumber}`;
  nav.search = search;
  nav.replace.mockClear();
  vi.mocked(useQuery).mockImplementation(answerQueries({ "sites:getMySite": SITE, "siteKeywords:listKeywords": list, "siteCharts:siteSeries": [] }));
  return render(<SiteKeywordsPage />);
}

/** The address the last write asked for. */
function lastWrite(): URLSearchParams {
  return new URLSearchParams(String(nav.replace.mock.calls.at(-1)?.[0] ?? "").split("?")[1] ?? "");
}

/** What the page last asked the server for. */
function lastListArgs(): Record<string, unknown> {
  const call = vi.mocked(useQuery).mock.calls.filter(([reference]) => convexPath(reference).endsWith("listKeywords")).at(-1);
  return (call?.[1] ?? {}) as Record<string, unknown>;
}

/**
 * The Keywords page laid out like Ahrefs' Organic keywords (Anthony,
 * 2026-09-26): the filters as compact chips on the search box's row, the
 * count, comparison and download in the table's own top bar, the order chosen
 * by pressing a heading, and what a click costs.
 */
describe("the Keywords page", () => {
  beforeEach(() => {
    vi.mocked(useQuery).mockReset();
    window.localStorage.clear();
  });

  it("puts the search box and four compact filters on one row, and no sort dropdown", () => {
    openAt();

    const row = screen.getByPlaceholderText("sites.keywords.searchPlaceholder").closest("div.flex-wrap") as HTMLElement;
    for (const name of ["sites.keywords.bandFilter", "sites.common.intentFilter", "sites.keywords.statusFilter", "sites.keywords.kdFilter"]) {
      expect(within(row).getByRole("combobox", { name })).toBeInTheDocument();
    }
    expect(within(row).queryByRole("combobox", { name: "sites.keywords.sortLabel" })).not.toBeInTheDocument();
    expect(within(row).queryByRole("button", { name: /sites\.downloads/ })).not.toBeInTheDocument();
  });

  it("shows a chosen filter's choice on its chip", () => {
    openAt("band=p01_03&intent=BUYING");

    // The chip's words are split so the label can sit dimmer than the choice.
    const chipWords = (text: string) => (_: string, element: Element | null) =>
      element?.getAttribute("aria-hidden") === "true" && element.textContent === text;
    expect(screen.getByText(chipWords("sites.keywords.bandFilter: sites.overview.bands.p01_03"))).toBeInTheDocument();
    expect(screen.getByText(chipWords("sites.common.intentFilter: sites.common.intents.BUYING"))).toBeInTheDocument();
    expect(screen.getByText("sites.keywords.statusFilter")).toBeInTheDocument();
    expect(lastListArgs()).toMatchObject({ band: "p01_03", intent: "BUYING" });
  });

  it("puts the count and the comparison in the table's own top bar, and the download above the search", () => {
    // Anthony, 17 December 2026: "lets put download CSV above the search and filter bar".
    openAt();

    const card = screen.getByRole("table").parentElement?.parentElement as HTMLElement;
    expect(within(card).getByText("ui.tableBar.keywords 807")).toBeInTheDocument();
    expect(within(card).getByRole("combobox", { name: "sites.compare.label" })).toBeInTheDocument();
    expect(within(card).getByText("sites.compare.chipPrevious")).toBeInTheDocument();
    const download = screen.getByRole("button", { name: "sites.downloads.all" });
    expect(card.contains(download)).toBe(false);
    expect(download.closest('[data-part="table-download"]')).not.toBeNull();
  });

  it("opens on the best position first, and a heading orders the list its best first", () => {
    openAt("p=3");

    expect(lastListArgs()).toMatchObject({ sort: "position", direction: "asc" });
    expect(screen.getByRole("columnheader", { name: "sites.keywords.columns.position" })).toHaveAttribute("aria-sort", "ascending");

    fireEvent.click(screen.getByRole("button", { name: "sites.keywords.columns.volume" }));

    // Most searched first, which needs no direction in the address; back to page one.
    expect(lastWrite().get("sort")).toBe("volume");
    expect(lastWrite().has("dir")).toBe(false);
    expect(lastWrite().has("p")).toBe(false);
  });

  it("turns the order round when its heading is pressed again", () => {
    openAt("sort=volume");

    expect(lastListArgs()).toMatchObject({ sort: "volume", direction: "desc" });
    expect(screen.getByRole("columnheader", { name: "sites.keywords.columns.volume" })).toHaveAttribute("aria-sort", "descending");

    fireEvent.click(screen.getByRole("button", { name: "sites.keywords.columns.volume" }));

    expect(lastWrite().get("sort")).toBe("volume");
    expect(lastWrite().get("dir")).toBe("asc");
  });

  it("reads the direction from the address, and drops it for another heading", () => {
    openAt("sort=volume&dir=asc");

    expect(lastListArgs()).toMatchObject({ sort: "volume", direction: "asc" });

    fireEvent.click(screen.getByRole("button", { name: "sites.keywords.columns.traffic" }));

    expect(lastWrite().get("sort")).toBe("traffic");
    expect(lastWrite().has("dir")).toBe(false);
  });

  it("sorts by the keyword and its change too, but not by a compared day's position", () => {
    openAt();
    expect(screen.getByRole("button", { name: "sites.keywords.columns.keyword" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "sites.keywords.columns.change" })).toBeInTheDocument();
    cleanup();

    // "On {day}" is fetched for the rows on screen only, so cannot order the whole list.
    openAt("compare=2026-09-24");
    expect(screen.queryByRole("button", { name: /sites\.keywords\.columns\.compared/ })).not.toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /sites\.keywords\.columns\.compared/ })).not.toHaveAttribute("aria-sort");
  });

  // Every guessed money figure off (Anthony, 2026-11-03: "Yes, all of it"): no cost per click, in either view, nor its sort.
  it("never shows what a click costs, in either view", () => {
    openAt();
    expect(screen.queryByRole("columnheader", { name: "sites.keywords.columns.cpc" })).not.toBeInTheDocument();
    expect(screen.queryByText("$11.82")).not.toBeInTheDocument();
    cleanup();

    openAt("compare=2026-09-24");
    expect(screen.queryByRole("columnheader", { name: "sites.keywords.columns.cpc" })).not.toBeInTheDocument();
    cleanup();

    // An old address sorted by it opens on the list's own order.
    openAt("sort=cpc");
    expect(lastListArgs()).toMatchObject({ sort: "position" });
  });

  it("shows a visit estimate under one as “<1”, never rounded to 0 (Anthony, 2026-09-30)", () => {
    openAt("", {
      ...LIST,
      rows: [
        ...LIST.rows,
        // DataForSEO's 0.43 for 2nd place, a map box above the results.
        keywordRow("logo design companies london", { volume: 170, cpc: 14.22, traffic: 0.43, page: "/logo-design-agency/" }),
      ],
    });

    const column = screen.getAllByRole("columnheader").findIndex((cell) => cell.textContent === "sites.keywords.columns.traffic");
    const cells = screen.getAllByRole("row").slice(1).map((row) => within(row).getAllByRole("cell")[column]);
    expect(cells.map((cell) => cell.textContent)).toEqual(["38", "0", "<1"]);
  });

  // Rankings come once a month (docs/plans/active/monthly-collection-plan-2026-11-30.md, part 2; Anthony picked Way 1
  // on 30 November 2026): the chart is the last 12 months whatever the dates say, its bands picked in a Positions menu.
  it("charts the positions over the last 12 months, a point a month, whatever the dates, with a Positions menu", () => {
    openAt("period=last7Days");

    const months = lastTwelveMonths(ukDay());
    const chartCalls = vi.mocked(useQuery).mock.calls.filter(([reference, args]) => convexPath(reference).endsWith("siteSeries") && (args as { step?: string }).step === "month");
    expect(chartCalls.at(-1)?.[1]).toMatchObject({ from: `${months[0]}-01`, to: ukDay(), step: "month", withRivals: false });
    const card = screen.getByRole("heading", { name: "sites.overview.positions" }).closest("[data-part=\"chart-card\"]") as HTMLElement;
    expect(within(card).getByText("sites.overview.yearPositionsHint")).toBeInTheDocument();
    expect(within(card).getByRole("button", { name: /sites\.overview\.positionsPick/ })).toBeInTheDocument();
  });
});
