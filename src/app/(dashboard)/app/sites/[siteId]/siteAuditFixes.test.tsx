import { fireEvent, renderWithProviders as render, screen, within } from "@/src/test/renderWithProviders";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useQuery } from "convex/react";

import { answerQueries, convexPath } from "@/src/test/siteViewFixtures";
import SiteMarketMapPage from "./competitors/map/page";
import SiteRivalPage from "./competitors/rival/page";
import SitePositionBandsPage from "./keywords/bands/page";
import SiteNewLostPage from "./keywords/new-lost/page";
import SiteAnswersForward from "./ai/answers/page";
import SiteAnswerPage from "./ai/answers/answer/page";
import SiteSideBySidePage from "./competitors/page";
import { OverviewPanels } from "./OverviewPanels";

/**
 * What the screen audit of 2026-09-26 found, fixed on the screens
 * (docs/plans/active/sites-audit-fixes-plan.md). Each test is shaped like the
 * case that found it.
 */

const nav = vi.hoisted(() => ({ pathname: "/app/sites/site_1", search: "", replace: vi.fn() }));

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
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
  useRouter: () => ({ replace: nav.replace, push: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ siteId: "site_1" }),
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));
vi.mock("@/src/ui/components/layout/Header", () => ({ default: () => null }));

const hold = (siteId: string, host: string, relationship: "OWNED" | "TRACKED", ofHost: string | null = null) => ({ siteId, host, relationship, ofHost });

/** A company with two sites of its own: a.com, with a competitor, and b.com, outside a.com's group. */
const SITE = {
  ...hold("site_1", "a.com", "OWNED"),
  holds: [hold("site_1", "a.com", "OWNED"), hold("site_rival", "rival.com", "TRACKED", "a.com"), hold("site_b", "b.com", "OWNED")],
  rivals: [hold("site_rival", "rival.com", "TRACKED", "a.com")],
  checkDays: ["2026-09-26"],
  counts: {},
};

let pageNumber = 0;
function openAt(pathname: string, search: string, answers: Record<string, unknown>) {
  pageNumber += 1;
  nav.pathname = `${pathname}?n=${pageNumber}`;
  nav.search = search;
  vi.mocked(useQuery).mockImplementation(answerQueries({ "sites:getMySite": SITE, ...answers }));
}

describe("a competitor's comparison (1.1)", () => {
  beforeEach(() => {
    vi.mocked(useQuery).mockReset();
    window.localStorage.clear();
  });

  // Organic competitors came off on 1 December 2026 (organic-suggested-removal-2026-12-01.md): Competitor overview's rows
  // open a competitor's comparison only for the websites beside this one.
  it("opens only for the websites beside this one, not every website the company holds", () => {
    openAt("/app/sites/site_1/competitors/map", "", {
      "siteCompetitors:marketMap": [
        { host: "a.com", role: "YOU", kind: null, keywords: 100, traffic: 500, sharedKeywords: null, day: "2026-09-26" },
        { host: "rival.com", role: "RIVAL", kind: null, keywords: 90, traffic: 400, sharedKeywords: 40, day: "2026-09-26" },
        { host: "b.com", role: "RIVAL", kind: null, keywords: 80, traffic: 300, sharedKeywords: 30, day: "2026-09-26" },
      ],
    });
    render(<SiteMarketMapPage />);

    expect(screen.getByRole("link", { name: "rival.com" }).getAttribute("href")).toContain("rival=site_rival");
    // The company's other own site is in the list, but compares with nothing here.
    expect(screen.getByText("b.com")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "b.com" })).toBeNull();
  });

  it("says a website outside the group is not one beside this one, and never asks for a comparison", () => {
    openAt("/app/sites/site_1/competitors/rival", "rival=site_b", {});
    render(<SiteRivalPage />);

    expect(screen.getByText("sites.rivalRecord.notFoundTitle")).toBeInTheDocument();
    const asked = vi.mocked(useQuery).mock.calls.filter(([, args]) => args !== "skip").map(([reference]) => convexPath(reference));
    expect(asked).not.toContain("siteRecords:sharedSearches");
    expect(asked).not.toContain("siteCompetitors:listRivals");
  });
});

const point = (day: string, figures: Record<string, unknown>) => ({
  day, lastDay: day, rankedUp: 0, rankedDown: 0, rankedNew: 0, rankedLost: 0, ai: [], ...figures,
});
const line = (points: unknown[]) => [{ websiteId: "website_1", host: "a.com", isYou: true, points, before: null }];

describe("moves between checks (1.3)", () => {
  beforeEach(() => {
    vi.mocked(useQuery).mockReset();
    window.localStorage.clear();
  });

  const check = (day: string, kind: string, held: number, moves: [number, number, number, number] | null) => ({
    day, lastDay: day, checks: 1, kind, checked: held, held,
    start: kind === "FIRST" || kind === "FIRST_LIST" ? kind : null,
    rankedNew: moves?.[0] ?? null, rankedUp: moves?.[1] ?? null, rankedDown: moves?.[2] ?? null, rankedLost: moves?.[3] ?? null,
  });
  const MOVES_PAGE = { rows: [], total: 0, page: 1, pages: 1, size: 25, cut: null, preparing: false };

  it("New and lost counts our own checks, marks the first one, and its newest numbers open the same moves", () => {
    const newest = check("2026-09-24", "WHOLE", 104, [5, 3, 2, 1]);
    openAt("/app/sites/site_1/keywords/new-lost", "", {
      "siteChecks:siteChecks": { steps: [check("2026-09-22", "FIRST", 100, null), newest], newest },
      "siteKeywords:listMoves": MOVES_PAGE,
    });
    render(<SiteNewLostPage />);

    // The checks table, newest first; the first check marked, with nothing counted as moves.
    const checks = screen.getAllByRole("table").at(-1) as HTMLElement;
    const rows = within(checks).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getAllByRole("cell").map((cell) => cell.textContent)).toEqual(expect.arrayContaining(["5", "3", "2", "1", "+5"]));
    expect(rows[1].textContent).toContain("sites.newLost.kinds.FIRST");
    expect(within(rows[1]).getAllByRole("cell").slice(1).map((cell) => cell.textContent)).toEqual(["–", "–", "–", "–", "–"]);

    // The figures count the newest check, read and not pressed; its list is the same moves, the most searched first, and
    // which move it lists is the list's own Show menu (2 December 2026: the figures had been tabs, a switch).
    const up = [...document.querySelectorAll('[data-part="figure"]')].find((figure) => figure.querySelector("[data-part-title]")?.textContent === "sites.newLost.tabNames.UP");
    expect(up?.textContent).toContain("3");
    expect(screen.queryByRole("tab")).toBeNull();
    const asked = vi.mocked(useQuery).mock.calls.filter(([reference, args]) => args !== "skip" && convexPath(reference) === "siteKeywords:listMoves");
    expect(asked.at(-1)?.[1]).toMatchObject({ status: "UP", sort: "volume" });
    fireEvent.change(screen.getByRole("combobox", { name: "sites.newLost.show" }), { target: { value: "NEW" } });
    expect(String(nav.replace.mock.calls.at(-1)?.[0])).toContain("direction=NEW");
  });

  it("New and lost says the whole list's first day was a start, not new rankings, and lists nothing", () => {
    const newest = check("2026-09-25", "FIRST_LIST", 3_339, null);
    openAt("/app/sites/site_1/keywords/new-lost", "", {
      "siteChecks:siteChecks": { steps: [check("2026-09-22", "FIRST", 100, null), newest], newest },
    });
    render(<SiteNewLostPage />);

    expect(screen.getByText(/sites.newLost.startNotes.FIRST_LIST 3339/)).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "sites.newLost.show" })).toBeNull();
    const asked = vi.mocked(useQuery).mock.calls.filter(([, args]) => args !== "skip").map(([reference]) => convexPath(reference));
    expect(asked).not.toContain("siteKeywords:listMoves");
  });

  const bands = { p01_03: 10, p04_10: 20, p11_20: 33, p21_50: 40, p51_up: 50 };

  const moves = {
    rankingDay: "2026-09-24",
    previousDay: "2026-09-23",
    start: null,
    bands,
    moves: [{ from: "p04_10", to: "p01_03", count: 2 }, { from: "none", to: "p51_up", count: 4 }],
    closest: { rows: [{ keyword: "seo agency", position: 11, volume: 900, traffic: 12, page: "/seo" }], total: 1 },
  };

  // The figures are the supplier's bands across every search the site ranks
  // for, as the menu counts them (sites-data-completeness-plan.md, §4.E): a
  // list held in part cannot give them. What moved is the list's own.
  it("Position bands heads with the bands across every search, and opens what it counts", () => {
    openAt("/app/sites/site_1/keywords/bands", "", {
      "siteCharts:siteSeries": line([
        point("2026-09-21", { keywords: 100, bands: { p01_03: 9, p04_10: 30, p11_20: 30, p21_50: 20, p51_up: 11 }, allBands: { ...bands, p01_03: 55 } }),
        point("2026-09-23", { keywords: 148, bands: { p01_03: 8, p04_10: 20, p11_20: 30, p21_50: 40, p51_up: 50 }, allBands: { ...bands, p01_03: 58 } }),
        point("2026-09-24", { keywords: 150, bands, allBands: { ...bands, p01_03: 61 } }),
      ]),
      "siteBands:bandMoves": moves,
      "siteBands:listBandMoves": { rows: [], cut: null, day: "2026-09-24" },
    });
    render(<SitePositionBandsPage />);

    // Page one across every search: 61 in the top 3 and 20 in 4–10.
    expect(screen.getByText("81")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /sites.bands.inTop3 61/ }).getAttribute("href")).toContain("band=p01_03");
    // Every check counts every search: none is left out.
    expect(screen.queryByText(/sites.bands.early/)).toBeNull();
    const asOf = screen.getByText(/sites.bands.asOfCompared/).textContent;
    expect(asOf).toContain("23 Sept");
    // A square of the grid opens the searches that made that move, on a screen of its own.
    const square = screen.getByRole("link", { name: /sites.bands.moves.cell 2/ });
    expect(square.getAttribute("href")).toContain("/keywords/bands/moved?");
    expect(square.getAttribute("href")).toContain("move=p04_10.p01_03");
    // Two moved into the list's top 3 and none left it: it holds 10, from 8.
    expect(screen.getByText(/sites.bands.moves.someChanged/).textContent).toContain("10 8");
  });

  it("Position bands without the bands across every search counts the list, leaving out the checks before it was whole", () => {
    openAt("/app/sites/site_1/keywords/bands", "", {
      "siteCharts:siteSeries": line([
        // The first days checked only the everyday hundred: left out of the figures. The chart that said so is the last
        // 12 months since 30 November 2026, Keywords' own (monthly-collection-plan-2026-11-30.md, part 2).
        point("2026-09-21", { keywords: 100, bands: { p01_03: 9, p04_10: 30, p11_20: 30, p21_50: 20, p51_up: 11 } }),
        point("2026-09-23", { keywords: 148, bands: { p01_03: 8, p04_10: 20, p11_20: 30, p21_50: 40, p51_up: 50 } }),
        point("2026-09-24", { keywords: 150, bands }),
      ]),
      "siteBands:bandMoves": moves,
      "siteBands:listBandMoves": { rows: [], cut: null, day: "2026-09-24" },
    });
    render(<SitePositionBandsPage />);

    expect(screen.getByText("30")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /sites.bands.inTop3 10/ }).getAttribute("href")).toContain("band=p01_03");
    // Compared with the last whole check before it, not with the everyday hundred.
    const asOf = screen.getByText(/sites.bands.asOfCompared/).textContent;
    expect(asOf).toContain("23 Sept");
    expect(asOf).not.toContain("21 Sept");
  });

  it("Position bands draws no grid for a start, with nothing to compare", () => {
    openAt("/app/sites/site_1/keywords/bands", "", {
      "siteCharts:siteSeries": line([point("2026-09-24", { keywords: 150, bands })]),
      "siteBands:bandMoves": {
        rankingDay: "2026-09-24", previousDay: "2026-09-22", start: "FIRST_LIST", bands, moves: [], closest: { rows: [], total: 0 },
      },
      "siteBands:listBandMoves": { rows: [], cut: null, day: "2026-09-24" },
    });
    render(<SitePositionBandsPage />);

    expect(screen.getByText(/sites.bands.moves.firstList/)).toBeInTheDocument();
    expect(screen.queryByText(/sites.bands.moves.legendUp/)).toBeNull();
  });
});

describe("Full answers' old address (R2)", () => {
  beforeEach(() => {
    vi.mocked(useQuery).mockReset();
    nav.replace.mockClear();
  });

  it("opens the question's page in Generative Search, the question, assistant and dates kept", () => {
    openAt("/app/sites/site_1/ai/answers", "question=best+bivvies&engine=perplexity&period=lastMonth", {});
    render(<SiteAnswersForward />);
    expect(nav.replace).toHaveBeenCalledWith("/app/generative-search/site_1/mentions/question?question=best+bivvies&engine=perplexity&period=lastMonth");
  });

  it("opens Mentions with no question named", () => {
    openAt("/app/sites/site_1/ai/answers", "period=lastMonth", {});
    render(<SiteAnswersForward />);
    expect(nav.replace).toHaveBeenCalledWith("/app/generative-search/site_1/mentions?period=lastMonth");
  });
});

describe("one answer's own page (B2)", () => {
  beforeEach(() => {
    vi.mocked(useQuery).mockReset();
    window.localStorage.clear();
  });

  it("an answer past the 90 days its wording is kept says so, with its sources", () => {
    const old = { _id: "a".repeat(32) };
    openAt("/app/sites/site_1/ai/answers/answer", `answer=${old._id}`, {
      "siteAnswers:answerRecord": {
        prompt: "best carp rods", engine: "chatgpt", day: "2026-06-01", text: null,
        sources: [{ url: "https://elsewhere.com/best", page: null }], stance: "NAMED", names: [], searches: [],
      },
      // Asked through the model: what an app shows beside an answer is not there (discovery plan, step 3).
      "siteAnswerShown:answerShown": { askedAs: "MODEL", others: [], named: { place: null, of: 0 }, businesses: [], read: [], searches: [] },
    });
    render(<SiteAnswerPage />);
    expect(screen.getByText("sites.aiAnswers.wordingNotKept")).toBeInTheDocument();
    // Its header no longer says "word for word": who it named and cited is what is left.
    expect(screen.getByText(/^sites.answerRecord.descriptionNotKept/)).toBeInTheDocument();
    expect(screen.getByText("sites.aiAnswers.stances.NAMED")).toBeInTheDocument();
    // Another website's page by its website and path since 16 December 2026, the whole address on hover.
    expect(screen.getByText("elsewhere.com/best")).toHaveAttribute("title", "https://elsewhere.com/best");
  });
});

describe("nothing known yet, and a competitor's AI (4.8, 4.9, 4.11)", () => {
  beforeEach(() => {
    vi.mocked(useQuery).mockReset();
    window.localStorage.clear();
  });

  it("a competitor's Overview says how many answers named it, never \"1 of 0\"", () => {
    openAt("/app/sites/site_rival", "", { "sites:getMySite": { ...SITE, counts: { questionsSetUp: true } } });
    const point = {
      day: "2026-09-25", lastDay: "2026-09-25", rankedUp: 0, rankedDown: 0, rankedNew: 0, rankedLost: 0,
      ai: [{ engine: "chatgpt" as const, asked: 0, named: 1, recommended: 0 }],
    };
    const extras = {
      homePageRank: null, aiOverviewPages: 0, aiOverviewCapped: false,
      assistants: [{ engine: "chatgpt", pages: 2 }, { engine: "perplexity", pages: null }],
      pages: { total: 0, visits: 0, capped: false, kinds: [], visitBands: [] },
      competitors: { found: 0, you: { keywords: null, visits: null }, rivals: [] },
    } as unknown as Parameters<typeof OverviewPanels>[0]["extras"];
    render(<OverviewPanels latest={point} before={null} extras={extras} year={[]} />);

    // Named by AI counts the answers to the company's questions that named it; it asks nothing itself, so no "out of".
    const named = screen.getByRole("link", { name: /sites\.overview\.cards\.search\.named/ });
    expect(named.textContent).toContain("1");
    expect(screen.queryByText(/cards\.search\.outOf/)).toBeNull();
  });

  // Decision 4 of ask-hakken-every-chart-page-plan-2026-11-03.md (Anthony, 2026-11-03: "Yes, all of it"). Paid searches
  // and paid visits left the Overview's top on 28 November 2026 at his word; Paid search still shows them.
  it("the Overview's top shows visits, never what they would be worth or the adverts' guessed cost", () => {
    openAt("/app/sites/site_1", "", { "sites:getMySite": { ...SITE, counts: {} } });
    const point = {
      day: "2026-09-25", lastDay: "2026-09-25", rankedUp: 0, rankedDown: 0, rankedNew: 0, rankedLost: 0, ai: [],
      estimatedTraffic: 11820, trafficValue: 12055, paidKeywords: 4, paidTraffic: 30, paidTrafficCost: 90,
    };
    const extras = {
      homePageRank: null, aiOverviewPages: 0, aiOverviewCapped: false, assistants: [],
      pages: { total: 0, visits: 0, capped: false, kinds: [], visitBands: [] },
      competitors: { found: 0, you: { keywords: null, visits: null }, rivals: [] },
    } as unknown as Parameters<typeof OverviewPanels>[0]["extras"];
    render(<OverviewPanels latest={point} before={null} extras={extras} year={[]} />);

    expect(screen.queryByText(/(worth|cost)/)).toBeNull();
    expect(document.body.textContent).not.toContain("$");
    const visits = screen.getByRole("link", { name: /sites\.overview\.cards\.search\.visits/ });
    expect(visits.textContent).toContain("11,820");
    expect(visits.getAttribute("href")).toContain("sort=traffic");
    expect(screen.getAllByRole("link").some((link) => (link.getAttribute("href") ?? "").includes("paid/"))).toBe(false);
  });

  const figures = (websiteId: string, host: string, isYou = false) => ({
    websiteId, host, isYou, day: "2026-09-24", keywords: 100, top3: 5, estimatedTraffic: 500, backlinks: 10, referringDomains: 4, domainRank: 30,
  });
  const rivalRow = (websiteId: string, host: string, rankedOn: number, beatsYouOn: number) => ({
    websiteId, host, relationship: "TRACKED", beatsYouOn, youBeatOn: 0, comparedOn: 100, rankedOn, namedInAnswers: 0, answersCounted: 0, lastSeenDay: null, verdict: "NOT_CHECKED",
  });

  // Competitor comparison, Side by side until 1 December 2026 (competitor-comparison-plan-2026-12-01.md): one lean table,
  // each website's traffic against the month before its newest check, and its view switch shows last month's moves.
  const monthly = (websiteId: string, host: string, isYou: boolean, august: number, september: number) => ({
    websiteId, host, isYou, before: null, points: [point("2026-08-01", { estimatedTraffic: august }), point("2026-09-01", { estimatedTraffic: september })],
  });
  const answers = {
    "siteCharts:siteAndRivals": [figures("w1", "a.com", true), figures("w_b", "b.com")],
    "siteCompetitors:listRivals": [rivalRow("w_b", "b.com", 60, 12)],
    "siteCharts:siteSeries": [monthly("w1", "a.com", true, 400, 500), monthly("w_b", "b.com", false, 650, 500)],
    "siteRivalMoves:rivalMoves": [{ siteId: "site_b", host: "b.com", newSearches: 9, climbed: 4, fell: 2, biggestNew: null, visits: 500, visitsBefore: 650, checked: true, lastCheck: "2026-09-24" }],
  };

  it("Competitor comparison sets each website's traffic against the month before, with no ranking column", () => {
    openAt("/app/sites/site_1/competitors", "", answers);
    render(<SiteSideBySidePage />);

    expect(screen.getByText("▲ 100")).toBeTruthy();
    expect(screen.getByText("▼ 150")).toBeTruthy();
    expect(screen.queryByText("sites.sideBySide.verdicts.NOT_CHECKED")).toBeNull();
    // The website, its four figures, and the tracked websites' move and stop buttons (clients-mix-build-plan-2026-12-05.md).
    expect(screen.getAllByRole("columnheader")).toHaveLength(6);
  });

  it("Competitor comparison's view switch shows what each competitor did last month", () => {
    openAt("/app/sites/site_1/competitors", "show=moves", answers);
    render(<SiteSideBySidePage />);

    const row = screen.getByText("b.com").closest("tr")!;
    expect(row.textContent).toContain("9");
    expect(row.textContent).toContain("▼ 150");
    expect(screen.queryByText("a.com")).toBeNull();
  });
});
