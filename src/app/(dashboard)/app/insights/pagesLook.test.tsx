import { cleanup, fireEvent, renderWithProviders as render, screen, waitFor, within } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { useAction, useMutation, useQuery } from "convex/react";
import { openHakkenSees } from "@/src/test/openHakkenSees";
import { convexPath } from "@/src/test/siteViewFixtures";
import { expectApprovedLook } from "@/src/test/lookOutline";
import { useScreenDay } from "@/src/test/realTime";
import PagesPage from "./[siteId]/pages/page";
import PagePage from "./[siteId]/pages/page/page";

/**
 * Insights → Pages holds to the drawing Anthony approved on 15 December 2026 ("ok lets build it";
 * docs/plans/assets/insights-tracked-pages/, boards Tracked and Page; insights-pages-plan-2026-12-15.md): the list opens on
 * the pages tracked in Search Console, a section switched off takes its columns and its part with it, a row opens its
 * page, and a page's boxes follow Compare with. Google Analytics' part is its own page screen's Visitors each day chart
 * (Anthony, 15 December 2026: "i think we add this exact chart to replace the current google analytics section"). Stand-in
 * figures from the drawing, in English.
 */

const nav = vi.hoisted(() => ({
  pathname: "/app/insights/site_1/pages",
  search: "",
  params: { siteId: "site_1" } as Record<string, string>,
  push: vi.fn(),
  replace: vi.fn(),
}));

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ replace: (href: string) => nav.replace(href), push: (href: string) => nav.push(href), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => nav.params,
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));

const PLAN = "insights-tracked-pages";
const SITE = "site_1";
const ALL_ON = { searchConsole: true, analytics: true, clarity: true, generative: true, indexChecks: true };
const row = (key: string, title: string, clicks: number, visits: number, conversions: number, scrolled: number, cited: number) => ({
  key, address: `https://ronins.example${key}/`, title, kind: "Services", tracked: true, indexed: true, clicks, visits, conversions, scrolled, cited,
});
const ROWS = [
  row("/mobile-app-developers", "Mobile App Developers UK", 412, 655, 14, 46, 9),
  row("/app-developers-london", "App Developers London", 268, 402, 6, 52, 4),
  row("/web-design", "Web Design Agency", 231, 377, 5, 41, 6),
  row("/contact-us", "Contact us", 22, 188, 31, 72, 0),
];
const LIST = {
  rows: ROWS, total: ROWS.length, page: 1, pages: 1, size: 25, cut: null, preparing: false,
  sections: ALL_ON, kinds: [{ value: "k1", label: "Services" }, { value: "k2", label: "Guides" }], span: { from: "2026-11-01", to: "2026-11-30" },
  newest: "2026-12-14",
};
const figures = { clicks: 412, impressions: 9860, visits: 655, conversions: 14, scrolled: 46, siteScrolled: 51, clarityVisits: 655 };
const DETAIL = {
  address: "https://ronins.example/mobile-app-developers/",
  title: "Mobile App Developers UK",
  kind: "Services",
  indexed: true,
  checkedDay: "2026-12-14",
  span: { from: "2026-11-01", to: "2026-11-30" },
  newest: "2026-12-14",
  // Cited by AI counts each question once: the two questions whose three answers the table lists.
  figures: { ...figures, cited: 2 },
  then: null as null | Record<string, unknown>,
  analyticsPage: "~1",
  stuck: [
    { kind: "rage", count: 8, share: 1.2, siteShare: 0.8 },
    { kind: "back", count: 118, share: 18, siteShare: 22 },
  ],
  // A row is each assistant's newest answer to each question: five answers cited the page, three are listed.
  citations: {
    questions: 2,
    answers: 40,
    cited: 5,
    rows: [
      { question: "Which agencies build iPhone and Android apps?", engine: "perplexity", day: "2026-11-27", position: 1, pullId: "pull_2" },
      { question: "Who are the best mobile app developers in the UK?", engine: "chatgpt", day: "2026-11-24", position: 3, pullId: "pull_1" },
      { question: "Who are the best mobile app developers in the UK?", engine: "perplexity", day: "2026-11-20", position: 4, pullId: "pull_3" },
    ],
  },
  sections: ALL_ON,
};
const THEN = {
  // One question cited it in October, against two in November.
  before: { ...figures, clicks: 368, conversions: 12, scrolled: 44, cited: 1, span: { from: "2026-10-01", to: "2026-10-31" } },
  // Last year's clicks, every country's, and this year's on the same measure: 500 against 400.
  year: { ...figures, clicks: 400, clicksNow: 500, conversions: 12, scrolled: null, siteScrolled: null, cited: null, span: { from: "2025-11-01", to: "2025-11-30" } },
};
const DAYS = {
  grain: "day",
  points: Array.from({ length: 30 }, (_, at) => ({ day: `2026-11-${String(at + 1).padStart(2, "0")}`, clicks: 10 + (at % 7), impressions: 300, visits: 20 + (at % 5), conversions: at % 3 })),
  against: null,
  searchFrom: null,
  yearMissing: null,
  analyticsCoarse: false,
};
/**
 * The page's last 16 whole months: Search Console has no clicks for August 2025, which Google doesn't hold all of, and
 * November 2026 has 385 against 296 in November 2025.
 */
const MONTH_LIST = ["2025-08", "2025-09", "2025-10", "2025-11", "2025-12", "2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"];
const MONTHS = {
  now: "2026-11",
  year: "2025-11",
  months: MONTH_LIST.map((month, at) => ({
    month,
    clicks: at === 0 ? null : month === "2026-11" ? 385 : month === "2025-11" ? 296 : 250 + at * 5,
    impressions: at === 0 ? null : 9_000 + at * 100,
    visits: 400 + at * 10,
    conversions: month === "2026-11" ? 31 : 20,
    searchMissing: at === 0 ? "tooOld" : null,
    analyticsMissing: null,
  })),
};
const KEYWORDS = { span: { from: "2026-11-01", to: "2026-11-30" }, rows: [{ keyword: "mobile app developers", clicks: 96, impressions: 1840, position: 5.2 }, { keyword: "app developers uk", clicks: 61, impressions: 1320, position: 6.8 }], cut: null };

/** Part 07: a tracked website above the page on one of its keywords, at Visibility's newest check (18 December 2026). */
const RANKS = {
  state: "READY", keywords: 20, read: 20, day: "2026-11-27",
  websites: [{ siteId: "site_2", host: "rival.example", checked: true }],
  rows: [{ keyword: "app designer uk", volume: 590, position: 16, page: "/mobile-app-developers/", day: "2026-11-27", above: [{ siteId: "site_2", host: "rival.example", position: 1, page: "/apps/", day: "2026-11-27" }], below: [] }],
};

/** Part 08: how easy the page is to get to, as Site audit counts it (internal-links-build-plan-2026-12-19.md). */
const REACH = {
  state: "READY",
  shown: { day: "2026-12-12", pages: 142, read: 142, leftOut: 0, fromSitemap: true, auditWhole: true, auditDay: "2026-12-02", typicalLinks: 8, typicalDepth: 2 },
  page: { page: "/mobile-app-developers/", read: true, rank: 12, links: 2, depth: 1, clicks: [2, 1, 0, 0], menuOnly: 3, noLinks: null },
  near: [{ page: "/app-developers-london/", clicks: 1, words: "app developers" }, { page: "/hub/apps/", clicks: 1, words: "our team" }, { page: "/", clicks: 2, words: null }],
  nearCut: null,
};

let asked: Array<{ name: string; args: Record<string, unknown> }> = [];
/** True while the page compared with the period before is still on its way. */
let beforeLoading = false;
let wide: MockInstance | null = null;

function answer(list: unknown = LIST, detail: unknown = DETAIL) {
  vi.mocked(useQuery).mockImplementation(((reference: unknown, args: unknown) => {
    if (args === "skip") return undefined;
    const name = convexPath(reference);
    asked.push({ name, args: args as Record<string, unknown> });
    if (name.endsWith("insightsPages:pagesList")) return list;
    if (name.endsWith("insightsPages:pageDetail")) {
      const against = (args as { against: "nothing" | "before" | "year" }).against;
      if (against === "before" && beforeLoading) return undefined;
      return detail && against !== "nothing" ? { ...(detail as object), then: THEN[against] } : detail;
    }
    // Google Analytics' own chart of the page, read as its page screen reads it.
    if (name.endsWith("googleAnalyticsConnect:googleAnalyticsStatus")) return { connection: { newestDay: "2026-11-30", status: "CONNECTED" } };
    if (name.endsWith("topicScreens:topicWebsites")) return [{ siteId: SITE, host: "ronins.example", built: true }];
    if (name.endsWith("insightsPageRanks:pageRanks")) return RANKS;
    if (name.endsWith("insightsCentrality:pageCentrality")) return REACH;
    // An AI answer opened in its row, read as Generative Search's question pages read it.
    if (name.endsWith("generativeSearch:generativeAnswer")) return { text: "Try **Ronins** for apps built in London.", others: ["Northlight"], stance: "RECOMMENDED", linked: ["/mobile-app-developers/", "/contact/"], app: null };
    return undefined;
  }) as never);
}
// One function a name, the same each render, as Convex's own hook gives.
const actions: Record<string, () => Promise<unknown>> = {
  "insightsPages:pagesDays": async () => DAYS,
  "insightsPages:pageKeywords": async () => KEYWORDS,
  "insightsPageMonths:pageMonths": async () => MONTHS,
};
const idle = () => new Promise(() => undefined);
function at(path: string, search = "") {
  nav.pathname = path;
  nav.search = search;
}
const listAsk = () => asked.filter((one) => one.name.endsWith("insightsPages:pagesList")).at(-1)?.args;

beforeEach(() => {
  useScreenDay("2026-12-15");
  asked = [];
  beforeLoading = false;
  vi.mocked(useQuery).mockReset();
  vi.mocked(useAction).mockImplementation(((reference: unknown) => actions[convexPath(reference)] ?? idle) as never);
  nav.push = vi.fn();
  nav.replace = vi.fn();
  nav.params = { siteId: SITE };
  // The charts draw in real pixels at their measured width: give them a laptop's.
  wide = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ width: 1_200, height: 0, top: 0, left: 0, right: 1_200, bottom: 0, x: 0, y: 0, toJSON: () => ({}) });
  answer();
});
afterEach(() => {
  cleanup();
  wide?.mockRestore();
  vi.useRealTimers();
});

describe("Pages, as the Tracked board", () => {
  it("reads as the board, and opens on the pages tracked in Search Console", async () => {
    at("/app/insights/site_1/pages");
    const { container } = render(<PagesPage />);
    await screen.findByText("/mobile-app-developers/");
    await expectApprovedLook(container, PLAN, "Tracked", "Insights → Pages");
    expect(screen.getByText("Every page on ronins.example, with its figures side by side. The table opens on the pages you track in Search Console.")).toBeInTheDocument();
    // "auto filter by tracked": the one tick list that doesn't open with every choice ticked.
    expect(listAsk()).toMatchObject({ siteId: SITE, period: "lastMonth", tracked: ["TRACKED"], sort: "clicks", direction: "desc" });
    expect(listAsk()).not.toHaveProperty("kinds");
    expect(listAsk()).not.toHaveProperty("google");
    const table = screen.getByRole("table");
    for (const heading of ["Clicks", "Visits", "Conversions", "Scroll depth", "Cited"]) expect(within(table).getByText(heading)).toBeInTheDocument();
    expect(screen.getByText("Clicks and visits each day")).toBeInTheDocument();
  });

  it("leaves out the columns of a section switched off", async () => {
    answer({ ...LIST, sections: { ...ALL_ON, clarity: false, generative: false } });
    at("/app/insights/site_1/pages");
    render(<PagesPage />);
    const table = within(await screen.findByRole("table"));
    await table.findByText("/mobile-app-developers/");
    expect(table.getByText("Visits")).toBeInTheDocument();
    expect(table.queryByText("Scroll depth")).toBeNull();
    expect(table.queryByText("Cited")).toBeNull();
  });

  it("opens a row's own page, inside Insights, with the way back to the list", async () => {
    at("/app/insights/site_1/pages", "compare=before");
    render(<PagesPage />);
    const link = await screen.findByRole("link", { name: "/mobile-app-developers/" });
    const href = link.getAttribute("href") ?? "";
    expect(href.startsWith("/app/insights/site_1/pages/page?")).toBe(true);
    const query = new URLSearchParams(href.split("?")[1]);
    expect(query.get("key")).toBe("/mobile-app-developers");
    expect(query.get("compare")).toBe("before");
    expect(query.get("back")).toBe("/app/insights/site_1/pages?compare=before");
    fireEvent.click(screen.getByText("/web-design/").closest("tr") as HTMLElement);
    expect(nav.push).toHaveBeenCalledWith(expect.stringContaining("key=%2Fweb-design"));
  });
});

describe("A page's own page, as the Page board", () => {
  const atPage = (search = "") => at("/app/insights/site_1/pages/page", `key=%2Fmobile-app-developers${search}`);

  it("reads as the board: four boxes, the months, the chart, a part for each section and the keywords", async () => {
    atPage();
    const { container } = render(<PagePage />);
    await screen.findByText("mobile app developers");
    await screen.findByText("Clicks each month");
    // The board Anthony approved on 16 December 2026 ("this is good lets build this"): the months straight under the boxes.
    // Part 07 from the board of 18 December 2026 ("build part 07 and the keyword page"), Search Console now 08.
    await expectApprovedLook(container, "insights-page-tracked-ranks", "Page", "Insights → Pages → a page");
    expect(screen.getByText("“Mobile App Developers UK”, a page on ronins.example.")).toBeInTheDocument();
    expect(screen.getByText("Checked with Google on 14 December 2026")).toBeInTheDocument();
    expect(screen.getByText("From 9,860 impressions")).toBeInTheDocument();
    // Each question counts once in its box, and the line under it says how many of their answers cited the page.
    // Three answers, to two questions: the box's 2 is the questions (16 December 2026).
    expect(screen.getByText("In 5 of 40 answers to 2 questions")).toBeInTheDocument();
    // Each box jumps to the part behind its number, on this page.
    expect(screen.getByRole("link", { name: /^Clicks →/ }).getAttribute("href")).toMatch(/\?key=%2Fmobile-app-developers#keywords$/);
    expect(screen.getByRole("link", { name: /^Conversions →/ }).getAttribute("href")).toMatch(/#analytics$/);
    expect(screen.getByRole("link", { name: /^Scroll depth →/ }).getAttribute("href")).toMatch(/#clarity$/);
    expect(screen.getByRole("link", { name: /^Cited by AI →/ }).getAttribute("href")).toMatch(/#answers$/);
    expect(container.querySelector("#keywords")).not.toBeNull();
    // The way back is the list.
    expect(screen.getByRole("link", { name: "Pages" })).toHaveAttribute("href", "/app/insights/site_1/pages");
    expect(screen.getByText("In November 2026.")).toBeInTheDocument();
    // Google Analytics' part is its own page screen's chart, for the page's number on its list.
    expect(container.querySelector("#analytics")).not.toBeNull();
    expect(screen.getByText("Visitors each day")).toBeInTheDocument();
    expect(asked.find((one) => one.name.endsWith("googleAnalyticsPageChannels:analyticsPageChannelExplorer"))?.args).toMatchObject({ siteId: SITE, page: "~1", period: "lastMonth" });
  });

  it("lists each assistant's newest answer that cited the page, each row opening to the answer, its pages opening here", async () => {
    atPage();
    render(<PagePage />);
    await screen.findByText("mobile app developers");
    expect(screen.getByText("AI answers that cited this page")).toBeInTheDocument();
    expect(screen.getByText("Each row is the newest answer from one assistant that cited this page in November. An assistant can have a row for each question.")).toBeInTheDocument();
    // Newest first, every row closed.
    const questions = screen.getAllByText(/^(Which agencies|Who are the best)/).map((cell) => cell.textContent);
    expect(questions).toEqual(["Which agencies build iPhone and Android apps?", "Who are the best mobile app developers in the UK?", "Who are the best mobile app developers in the UK?"]);
    expect(screen.queryByText("Ronins")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Read ChatGPT's answer on 24 November" }));
    expect(await screen.findByText("Recommended you")).toBeInTheDocument();
    expect(asked.find((one) => one.name.endsWith("generativeSearch:generativeAnswer"))?.args).toMatchObject({ siteId: SITE, prompt: "Who are the best mobile app developers in the UK?", pullId: "pull_1" });
    // A page the answer linked to opens its own page here, in Insights, with the same dates.
    expect(screen.getByRole("link", { name: "/contact/" }).getAttribute("href")).toBe("/app/insights/site_1/pages/page?key=%2Fcontact%2F");
  });

  it("keeps its two tables apart in the address", async () => {
    atPage();
    render(<PagePage />);
    await screen.findByText("mobile app developers");
    // The answers table is first: its order is its own, so the keywords keep theirs.
    // Where the page came in the answer's list of sources: a source, never a Google position (16 December 2026).
    fireEvent.click(screen.getAllByRole("button", { name: "Source" })[0]!);
    expect(nav.replace).toHaveBeenLastCalledWith(expect.stringContaining("answers.sort=position"));
    expect(nav.replace.mock.lastCall?.[0]).not.toMatch(/[?&]sort=/);
  });

  it("names the page's own dates in its Dates menu, to the newest day held", async () => {
    atPage();
    render(<PagePage />);
    await screen.findByText("mobile app developers");
    fireEvent.click(screen.getByRole("button", { name: /^Dates/ }));
    expect(await screen.findByText("15 Sept – 14 Dec")).toBeInTheDocument();
    expect(screen.queryByText("16 Sept – 15 Dec")).toBeNull();
  });

  it("stays up while the dates change, keeping what Show has ticked", async () => {
    atPage();
    const { rerender } = render(<PagePage />);
    await screen.findByText("mobile app developers");
    await screen.findByText("Clicks each month");
    fireEvent.click(screen.getByRole("button", { name: /^Show/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Impressions" }));
    expect(await screen.findByText("Clicks, impressions and visits each day")).toBeInTheDocument();
    beforeLoading = true;
    atPage("&period=lastWeek");
    rerender(<PagePage />);
    expect(asked.filter((one) => one.name.endsWith("insightsPages:pageDetail")).at(-1)?.args).toMatchObject({ period: "lastWeek", against: "before" });
    expect(screen.getByText("Clicks, impressions and visits each day")).toBeInTheDocument();
    // The boxes keep the last dates' figures, dimmed, while the new ones come.
    expect(screen.getByText("From 9,860 impressions").closest("[data-updating]")).toHaveAttribute("aria-busy", "true");
  });

  it("draws the month still going after the whole months, and its dates run to the newest day", async () => {
    // Anthony, 18 December 2026, of a page on This month whose bars stopped at November: "if the date range shows this
    // month then surely we need show this month", then "Add December".
    actions["insightsPageMonths:pageMonths"] = async () => ({ ...MONTHS, soFar: { month: "2026-12", to: "2026-12-17", clicks: 40, impressions: 5_000, visits: 120, conversions: 4 } });
    try {
      atPage("&period=thisMonth");
      render(<PagePage />);
      // November 2026 and November 2025 stay the two in colour: half a month is never set against a whole one.
      expect(await screen.findByText("August 2025 to 17 December 2026. The bars in colour are November 2026 and November 2025.")).toBeInTheDocument();
    } finally {
      actions["insightsPageMonths:pageMonths"] = async () => MONTHS;
    }
  });

  it("sets the last whole month against the same month a year back in its bars, and no day chart has Compare with", async () => {
    // Anthony, 16 December 2026: "we should remove the compare figures off these charts i think if we are doing the
    // vertical bar charts thing", then of the drawing "this is good lets build this".
    atPage("&period=lastWeek");
    const { container } = render(<PagePage />);
    await screen.findByText("mobile app developers");
    // Whatever the dates, the bars end on the last whole month.
    expect(await screen.findByText("Clicks each month")).toBeInTheDocument();
    // The hint says the months and which two are in colour, as Search Console's Performance chart says its dates
    // (Anthony, 16 December 2026, of a hint that read out the figures: "this ... text is not what we do"). Figures are
    // each bar's hover.
    expect(screen.getByText("August 2025 to November 2026. The bars in colour are November 2026 and November 2025.")).toBeInTheDocument();
    expect(container.querySelector("#months")?.textContent).not.toMatch(/%/);
    // Show offers each figure the sections switched on keep, one at a time.
    // The months' Show comes first on the page.
    fireEvent.change(screen.getAllByRole("combobox", { name: "Show" })[0]!, { target: { value: "visits" } });
    expect(await screen.findByText("Visits each month")).toBeInTheDocument();
    expect(screen.getByText("August 2025 to November 2026. The bars in colour are November 2026 and November 2025.")).toBeInTheDocument();
    // Neither day chart offers Compare with, and the boxes say what each number means.
    expect(container.querySelector('[data-part-label="Compare with"]')).toBeNull();
    expect(screen.getByText("From 9,860 impressions")).toBeInTheDocument();
    expect(screen.queryByText(/ on October| on November 2025/)).toBeNull();
    // The months are read once, for the page, and the boxes still read the period before for the eye.
    expect(asked.filter((one) => one.name.endsWith("insightsPages:pageDetail")).every((one) => one.args.against === "before")).toBe(true);
  });

  it("says when Search Console hasn't kept the page's months yet, and opens on visits till it has", async () => {
    const empty = { ...MONTHS, months: MONTHS.months.map((month) => ({ ...month, clicks: null, impressions: null, searchMissing: "notKept" })) };
    actions["insightsPageMonths:pageMonths"] = async () => empty;
    try {
      atPage();
      render(<PagePage />);
      await screen.findByText("mobile app developers");
      // With no clicks kept, the bars open on the first figure that has some.
      expect(await screen.findByText("Visits each month")).toBeInTheDocument();
      fireEvent.change(screen.getAllByRole("combobox", { name: "Show" })[0]!, { target: { value: "clicks" } });
      // With no bar to draw, the chart says why in its place.
      expect(await screen.findByText("Search Console's figures from August 2025 to November 2026 aren't in yet. They come in overnight.")).toBeInTheDocument();
    } finally {
      actions["insightsPageMonths:pageMonths"] = async () => MONTHS;
    }
  });

  it("names only the months when Google Analytics hasn't got all of the last month yet", async () => {
    const short = { ...MONTHS, months: MONTHS.months.map((month) => (month.month >= "2026-10" ? { ...month, visits: null, conversions: null, analyticsMissing: "notIn" } : month)) };
    actions["insightsPageMonths:pageMonths"] = async () => short;
    try {
      atPage();
      render(<PagePage />);
      await screen.findByText("mobile app developers");
      fireEvent.change(screen.getAllByRole("combobox", { name: "Show" })[0]!, { target: { value: "visits" } });
      // No bar for the last month: only last year's is in colour, and why the last month has none is its hover.
      expect(await screen.findByText("August 2025 to November 2026. The bar in colour is November 2025. There's no bar for November 2026.")).toBeInTheDocument();
    } finally {
      actions["insightsPageMonths:pageMonths"] = async () => MONTHS;
    }
  });

  it("says when the months didn't load, and holds their place while they load", async () => {
    let finish: (value: unknown) => void = () => undefined;
    actions["insightsPageMonths:pageMonths"] = () => new Promise((resolve) => { finish = resolve; });
    try {
      atPage();
      const { container } = render(<PagePage />);
      await screen.findByText("mobile app developers");
      expect(container.querySelector("#months [aria-busy='true']")).not.toBeNull();
      finish(MONTHS);
      expect(await screen.findByText("Clicks each month")).toBeInTheDocument();
    } finally {
      actions["insightsPageMonths:pageMonths"] = async () => MONTHS;
    }
    actions["insightsPageMonths:pageMonths"] = async () => { throw new Error("down"); };
    try {
      atPage();
      render(<PagePage />);
      await screen.findAllByText("mobile app developers");
      expect(await screen.findByText("This didn't load. Try again in a moment.")).toBeInTheDocument();
    } finally {
      actions["insightsPageMonths:pageMonths"] = async () => MONTHS;
    }
  });

  it("offers only Search Console's figures in the bars with Google Analytics switched off", async () => {
    answer(LIST, { ...DETAIL, sections: { ...ALL_ON, analytics: false } });
    atPage();
    const { container } = render(<PagePage />);
    expect(await screen.findByText("Clicks each month")).toBeInTheDocument();
    const show = container.querySelector("#months select") as HTMLSelectElement;
    expect([...show.options].map((option) => option.value)).toEqual(["clicks", "impressions"]);
  });

  it("leaves out the box and the part of a section switched off", async () => {
    answer(LIST, { ...DETAIL, sections: { ...ALL_ON, clarity: false } });
    atPage();
    const { container } = render(<PagePage />);
    await screen.findByText("mobile app developers");
    expect(screen.queryByText("Microsoft Clarity")).toBeNull();
    expect(screen.queryByText(/^Average scroll depth/)).toBeNull();
    expect(container.querySelector("#clarity")).toBeNull();
    expect(screen.getByText("Google Analytics")).toBeInTheDocument();
  });

  it("leaves out clicks everywhere with Search Console switched off", async () => {
    answer(LIST, { ...DETAIL, sections: { ...ALL_ON, searchConsole: false } });
    atPage();
    render(<PagePage />);
    // Each box's label ends with the arrow to its part.
    expect(await screen.findByText(/^Average scroll depth/)).toBeInTheDocument();
    expect(screen.getByText(/^Cited by AI/)).toBeInTheDocument();
    expect(screen.queryByText(/^Clicks/)).toBeNull();
    expect(screen.queryByText(/come from Search Console/)).toBeNull();
  });

  it("hands the eye the page's own figures, and its steps link only inside Insights", async () => {
    // Anthony, 15 December 2026: "it needs an eye for Ask Hakken to work". Opening it asks for the words once.
    const askSees = vi.fn(async () => ({ key: "k", status: "RESEARCHING" }));
    vi.mocked(useMutation).mockImplementation((() => askSees) as never);
    atPage();
    render(<PagePage />);
    await screen.findByText("mobile app developers");
    await openHakkenSees();
    await waitFor(() => expect(askSees).toHaveBeenCalled());
    const ask = (askSees.mock.calls[0] as unknown as [{ screen: string; data: Record<string, unknown>; links: Array<{ href: string }> }])[0];
    expect(ask.screen).toBe("insights.page");
    expect(ask.data).toMatchObject({ page: "/mobile-app-developers/", months: { month: "November 2026", yearBack: "November 2025", figures: { clicks: { now: 385, before: 296 } } } });
    for (const link of ask.links) expect(link.href).toMatch(/^\/app\/insights\//);
  });

  it("says when the website has no such page", async () => {
    answer(LIST, null);
    atPage();
    render(<PagePage />);
    expect(await screen.findByText("Page not found")).toBeInTheDocument();
    expect(screen.getByText("This page isn't one of ronins.example's pages.")).toBeInTheDocument();
  });
});
