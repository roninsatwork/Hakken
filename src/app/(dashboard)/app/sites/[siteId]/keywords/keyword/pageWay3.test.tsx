import { renderWithProviders as render, screen, within } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useQuery } from "convex/react";

import { answerQueries } from "@/src/test/siteViewFixtures";
import { useScreenDay } from "@/src/test/realTime";
import SiteKeywordPage from "./page";

// The dates chosen live in the address, as the dates menu writes them: each test sets its own.
const address = vi.hoisted(() => ({ search: "" }));

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
// The shared mock, with the values a wording is given written after its key.
vi.mock("next-intl", async () => {
  const base = (await import("@/src/test/screenMocks")).nextIntl();
  return {
    ...base,
    useTranslations: (namespace: string) => {
      const t = (key: string, values?: Record<string, unknown>) => [`${namespace}.${key}`, ...Object.values(values ?? {})].join(" ");
      return Object.assign(t, { rich: t, has: () => true });
    },
  };
});
vi.mock("next/navigation", () => ({
  usePathname: () => "/app/sites/site_1/keywords/keyword",
  useSearchParams: () => new URLSearchParams(address.search),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ siteId: "site_1" }),
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));

/** More Handles' "door handles" as dev held it on 27 November 2026: checked on 5 October and 15 November. */
const RANK = {
  band: "p11_20", change: 0, competitionLevel: "HIGH", cpc: 1, day: "2026-11-15", difficulty: 3, firstSeenDay: "2026-10-05",
  intent: "BUYING", page: "/door-handles.html", pageBacklinks: 3, pageRank: 187, pageReferringDomains: 1, position: 12,
  previousDay: "2026-10-05", previousPage: "/door-handles.html", previousPosition: 12, resultsCount: 206, searchIntent: "transactional",
  serpFeatures: ["popular_products", "local_pack"], status: "SAME", traffic: 266, trafficValue: 266, trend: [40500, 60500],
  url: "https://www.morehandles.co.uk/door-handles.html", volume: 49500,
};
const RECORD = {
  keyword: "door handles",
  rank: RANK,
  search: { competitionLevel: "HIGH", cpc: 1, difficulty: 3, intent: "BUYING", resultsCount: 206, searchIntent: "transactional", serpFeatures: ["popular_products", "local_pack"], trend: [40500, 60500], volume: 49500 },
  tracked: null, checkedOnce: null, serp: null, features: [],
  rivals: [
    { siteId: "site_2", host: "handlestore.com", relationship: "TRACKED", position: 2, page: "/door-handles", day: "2026-11-15", checked: false },
    { siteId: "site_3", host: "corston.com", relationship: "TRACKED", position: null, page: null, day: null, checked: false },
  ],
};
const checks = (position: number) => [
  { day: "2026-10-05", lastDay: "2026-10-05", position },
  { day: "2026-11-15", lastDay: "2026-11-15", position },
];
const LINES = [
  { siteId: "site_1", points: checks(12), weeklyBefore: null },
  { siteId: "site_2", points: checks(2), weeklyBefore: null },
  { siteId: "site_3", points: [], weeklyBefore: null },
];

/** The page in the dates the address chooses, with the lines the read gives for those dates. */
function open(dates: string, lines = LINES, rivalsNotChecked: string[] = []) {
  address.search = `keyword=door+handles&${dates}`;
  vi.mocked(useQuery).mockImplementation(answerQueries({
    "sites:getMySite": { host: "morehandles.co.uk", relationship: "OWNED", counts: {}, siteId: "site_1", rivalsNotChecked },
    "siteRecords:keywordRecord": RECORD,
    "siteGoogle:searchPositionsAcross": lines,
    "siteAngles:keywordAngle": null,
  }));
  render(<SiteKeywordPage />);
}

const inOctober = (lines: typeof LINES) => lines.map((line) => ({ ...line, points: line.points.filter((point) => point.lastDay.startsWith("2026-10")) }));

/**
 * The keyword page Anthony picked on 27 November 2026 (Way 3; visibility-keyword-page-way-3-plan-2026-11-27.md): every
 * figure from a check follows the dates menu ("the screen needs to reflect the time period in scope"), the estimates
 * say so, the tracked websites sit in a lean table and on the chart, and the page that ranks and where else it shows
 * are gone.
 */
describe("a keyword's page, Way 3", () => {
  beforeEach(() => {
    vi.mocked(useQuery).mockReset();
    useScreenDay("2026-11-27");
  });
  afterEach(() => vi.useRealTimers());

  it("says what Google shows and where this website and its tracked websites ranked, in the dates chosen", () => {
    open("period=last6Months");
    expect(screen.getByRole("heading", { name: "door handles" })).toBeInTheDocument();
    expect(screen.getByText("sites.keywordRecord.description")).toBeInTheDocument();
    expect(screen.getByText("sites.record.backTo sites.menu.pages.keywordsAll")).toBeInTheDocument();
  });

  it("names its estimates, and says the position hasn't moved across the checks in the dates", () => {
    open("period=last6Months");
    expect(screen.getByText("sites.keywordRecord.figures.volumeShort")).toBeInTheDocument();
    expect(screen.getByText("sites.keywordRecord.figures.traffic")).toBeInTheDocument();
    expect(screen.getByText("ui.change.noChange")).toBeInTheDocument();
    expect(screen.getByText("sites.keywordRecord.figures.againstCheck 5 October.")).toBeInTheDocument();
    // In its box, and in this website's row of the table, its Traffic (Seven tables made lean, 17 December 2026).
    expect(screen.getAllByText("266")).toHaveLength(2);
    expect(screen.getByRole("columnheader", { name: "sites.keywordRecord.rivals.traffic" })).toBeInTheDocument();
  });

  it("on dates holding one older check, says so, and leaves out what's known for the newest check alone", () => {
    open("period=custom&from=2026-10-01&to=2026-10-31", inOctober(LINES));
    expect(screen.getByText("sites.keywordRecord.figures.checkedOnce 5 October")).toBeInTheDocument();
    expect(screen.getByText("sites.keywordRecord.figures.onlyNewest 15 November")).toBeInTheDocument();
    expect(screen.queryByText("266")).not.toBeInTheDocument();
    expect(screen.getByText("sites.keywordRecord.rivals.onlyCheck 5 October")).toBeInTheDocument();
    expect(screen.getByText("sites.keywordRecord.chartHintTracked sites.keywordRecord.when.inMonth October")).toBeInTheDocument();
  });

  it("lists the tracked websites best first, this website lit among them, one with no position last", () => {
    open("period=last6Months");
    const table = screen.getByText("sites.keywordRecord.rivals.title").closest("[data-part='data-table'], section, div.rounded-lg") ?? document.body;
    const rows = within(table as HTMLElement).getAllByRole("row").slice(1).map((row) => row.textContent ?? "");
    expect(rows[0]).toContain("handlestore.com");
    expect(rows[1]).toContain("morehandles.co.uk");
    expect(rows[2]).toContain("corston.com");
    expect(screen.getByText("sites.keywordRecord.rivals.newestCheck 15 November")).toBeInTheDocument();
    expect(screen.getByTitle("sites.keywordRecord.rivals.notRanking")).toHaveTextContent("–");
  });

  it("says a tracked website not checked yet is just that, never that it doesn't rank, and names it under the chart", () => {
    open("period=last6Months", LINES, ["corston.com"]);
    expect(screen.getByTitle("sites.keywordRecord.about.notChecked")).toHaveTextContent("–");
    expect(screen.queryByTitle("sites.keywordRecord.rivals.notRanking")).not.toBeInTheDocument();
    expect(screen.getByText((_, element) => element?.tagName === "P" && element.textContent?.includes("sites.common.rivalsNotChecked") === true)).toBeInTheDocument();
  });

  it("draws the tracked websites on the chart behind a tick list that says only Tracked websites", () => {
    open("period=last6Months");
    expect(screen.getByRole("button", { name: "sites.keywordRecord.trackedWebsites" })).toBeInTheDocument();
  });

  it("has no card for the page that ranks, nor for where else the website shows", () => {
    open("period=last6Months");
    expect(screen.queryByText("sites.keywordRecord.rankingPage.title")).not.toBeInTheDocument();
    expect(screen.queryByText("sites.keywordRecord.rankingPage.linkingWebsites")).not.toBeInTheDocument();
    expect(screen.queryByText("sites.keywordRecord.features.title")).not.toBeInTheDocument();
  });

  it("leaves out Google's count of pages, which can't be listed (Anthony, 27 November 2026: \"Take it off\")", () => {
    open("period=last6Months");
    expect(screen.queryByText("sites.keywordRecord.about.results")).not.toBeInTheDocument();
    expect(screen.queryByText("206")).not.toBeInTheDocument();
  });

  it("says how many places the position moved across the checks in the dates", () => {
    open("period=last6Months", [{ siteId: "site_1", points: [{ day: "2026-10-05", lastDay: "2026-10-05", position: 15 }, { day: "2026-11-15", lastDay: "2026-11-15", position: 12 }], weeklyBefore: null }, ...LINES.slice(1)]);
    expect(screen.getByText("ui.change.better 3 3")).toBeInTheDocument();
    expect(screen.getByText("sites.keywordRecord.figures.againstCheck 5 October.")).toBeInTheDocument();
  });

  it("names each website's own newest check on a page it doesn't know for the dates", () => {
    // handlestore.com was last checked on 1 November, this website on 15 November: in October neither page is known.
    const rivals = [{ ...RECORD.rivals[0], day: "2026-11-01" }, RECORD.rivals[1]];
    const lines = [LINES[0], { siteId: "site_2", points: [{ day: "2026-10-05", lastDay: "2026-10-05", position: 2 }], weeklyBefore: null }, LINES[2]];
    address.search = "keyword=door+handles&period=custom&from=2026-10-01&to=2026-10-31";
    vi.mocked(useQuery).mockImplementation(answerQueries({
      "sites:getMySite": { host: "morehandles.co.uk", relationship: "OWNED", counts: {}, siteId: "site_1", rivalsNotChecked: [] },
      "siteRecords:keywordRecord": { ...RECORD, rivals },
      "siteGoogle:searchPositionsAcross": inOctober(lines),
      "siteAngles:keywordAngle": null,
    }));
    render(<SiteKeywordPage />);
    expect(screen.getByTitle("sites.keywordRecord.figures.onlyNewest 1 November")).toHaveTextContent("–");
    expect(screen.getAllByTitle("sites.keywordRecord.figures.onlyNewest 15 November").length).toBeGreaterThan(0);
  });

  it("never says a website the company owns is outside a top 1,000, since its own list may be longer", () => {
    address.search = "keyword=door+handles&period=last6Months";
    vi.mocked(useQuery).mockImplementation(answerQueries({
      "sites:getMySite": { host: "handlestore.com", relationship: "TRACKED", counts: {}, siteId: "site_1", rivalsNotChecked: [] },
      "siteRecords:keywordRecord": { ...RECORD, rivals: [{ siteId: "site_4", host: "morehandles.co.uk", relationship: "OWNED", position: null, page: null, day: null, checked: false }] },
      "siteGoogle:searchPositionsAcross": [LINES[0], { siteId: "site_4", points: [], weeklyBefore: null }],
      "siteAngles:keywordAngle": null,
    }));
    render(<SiteKeywordPage />);
    expect(screen.getByTitle("sites.keywordRecord.figures.notInHeld")).toHaveTextContent("–");
    expect(screen.queryByTitle("sites.keywordRecord.rivals.notRanking")).not.toBeInTheDocument();
  });

  it("on a tracked search outside the keyword list, says what the visits figure is, never a day it's known on", () => {
    address.search = "keyword=door+handles&period=last6Months";
    vi.mocked(useQuery).mockImplementation(answerQueries({
      "sites:getMySite": { host: "morehandles.co.uk", relationship: "OWNED", counts: {}, siteId: "site_1", rivalsNotChecked: [] },
      "siteRecords:keywordRecord": {
        ...RECORD, rank: null,
        tracked: { isActive: true, lastPosition: 12, bestPosition: 12, firstCheckedDay: "2026-10-05", lastCheckedDay: "2026-11-15" },
      },
      "siteGoogle:searchPositionsAcross": LINES,
      "siteAngles:keywordAngle": null,
    }));
    render(<SiteKeywordPage />);
    expect(screen.getByText("sites.keywordRecord.figures.trafficDetail")).toBeInTheDocument();
    expect(screen.queryByText(/sites\.keywordRecord\.figures\.onlyNewest/)).not.toBeInTheDocument();
  });

  it("while the websites' checks are still coming, shows it's loading, never that nothing was checked", () => {
    address.search = "keyword=door+handles&period=last6Months";
    vi.mocked(useQuery).mockImplementation(answerQueries({
      "sites:getMySite": { host: "morehandles.co.uk", relationship: "OWNED", counts: {}, siteId: "site_1", rivalsNotChecked: [] },
      "siteRecords:keywordRecord": RECORD,
      "siteGoogle:searchPositionsAcross": undefined,
      "siteAngles:keywordAngle": null,
    }));
    render(<SiteKeywordPage />);
    expect(document.querySelector("[aria-busy='true']")).not.toBeNull();
    expect(screen.queryByText(/sites\.keywordRecord\.figures\.notChecked/)).not.toBeInTheDocument();
    expect(screen.queryByText(/sites\.keywordRecord\.rivals\.notChecked/)).not.toBeInTheDocument();
  });

  it("shows each part of Google's results page as its own label", () => {
    open("period=last6Months");
    expect(screen.getByText("sites.common.features.popular_products")).toBeInTheDocument();
    expect(screen.getByText("sites.common.features.local_pack")).toBeInTheDocument();
  });
});
