import { cleanup, fireEvent, renderWithProviders as render, screen, within } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAction, useMutation, useQuery } from "convex/react";
import { convexPath } from "@/src/test/siteViewFixtures";
import { readFixture } from "@/src/test/readFixture";
import { useScreenDay } from "@/src/test/realTime";
import { openHakkenSees } from "@/src/test/openHakkenSees";
import { storyHref } from "../news/_components/NewsStory";
import ReportsPage from "./[siteId]/reports/page";
import ReportPage from "./[siteId]/reports/[reportId]/page";
import { REPORT_DETAILS, reportEyeLinks } from "./_components/reports/reportHrefs";

/**
 * Insights' Reports and the SEO Report (insights-seo-report-plan-2026-12-07.md, "The pages, part by part"), built from
 * the board Anthony agreed on 7 December 2026: the list opens each report from its Written day, and a report draws
 * its parts in his order from what it saved, its folds closed until a figure box or the fold's own row opens them.
 */

const nav = vi.hoisted(() => ({ params: { siteId: "site_1", reportId: "report_1" } as Record<string, string>, push: vi.fn() }));

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
vi.mock("next/navigation", () => ({
  usePathname: () => `/app/insights/${nav.params.siteId}/reports`,
  useSearchParams: () => new URLSearchParams(""),
  useRouter: () => ({ replace: vi.fn(), push: nav.push, back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => nav.params,
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));

type Saved = { report: { body: Record<string, unknown> & { connected: Record<string, boolean> } } & Record<string, unknown>; rows: Record<string, unknown[]>; updates: unknown[] };
const SAVED = readFixture<Saved>("seoReportStandIn");

const LIST = {
  host: "ronins.example",
  reports: [
    { reportId: "report_0", kind: "SEO", month: "2026-11", runDay: "2026-11-04", writtenAt: Date.UTC(2026, 10, 4, 6, 9) },
    { reportId: "report_1", kind: "SEO", month: "2026-12", runDay: "2026-12-04", writtenAt: Date.UTC(2026, 11, 4, 6, 12) },
  ],
};
const WEBSITES = [
  { siteId: "site_1", host: "ronins.example", written: true },
  { siteId: "site_2", host: "ronins.studio", written: false },
];

/** The Reading room's stories for the updates, Google's own words in each: the lead story reads its own. */
const STORIES: Record<string, unknown> = {
  item_1: {
    _id: "item_1", kind: "GOOGLE_UPDATE", sourceName: "Google", title: "November 2026 core update",
    summary: "Released the November 2026 core update.", url: "https://status.search.google.com/",
    publishedAt: Date.UTC(2026, 10, 10, 18), update: { startedOn: "2026-11-10", finishedOn: null, expectedDays: 14, comingIn: null },
  },
  item_2: {
    _id: "item_2", kind: "GOOGLE_UPDATE", sourceName: "Google", title: "December 2026 core update",
    summary: "Preannounced the December 2026 core update.", url: "https://status.search.google.com/",
    publishedAt: Date.UTC(2026, 10, 24, 20), update: { startedOn: "2026-11-24", finishedOn: null, expectedDays: 14, comingIn: "2026-12" },
  },
};
const DECEMBER_UPDATE = { _id: "update_2", itemId: "item_2", title: "December 2026 core update", startedOn: "2026-11-24", finishedOn: null, expectedDays: 14, comingIn: "2026-12" };

/** Every read the screens make, answered from the saved report; `asked` keeps which part's rows were read. */
function answer({ report = SAVED.report as unknown, websites = WEBSITES as unknown, updates = SAVED.updates as unknown, stories = STORIES as Record<string, unknown> } = {}) {
  const asked: string[] = [];
  vi.mocked(useQuery).mockImplementation(((reference: unknown, args: unknown) => {
    if (args === "skip") return undefined;
    const name = convexPath(reference);
    if (name === "seoReportReads:report") return report;
    if (name === "seoReportReads:listReports") return LIST;
    if (name === "seoReportReads:reportWebsites") return websites;
    if (name === "seoReportReads:reportUpdates") return updates;
    if (name === "news:getNewsItem") return stories[(args as { itemId: string }).itemId] ?? null;
    if (name === "seoReportReads:reportPartRows") {
      const { part } = args as { part: string };
      asked.push(part);
      return { rows: SAVED.rows[part] ?? [], cut: false };
    }
    return undefined;
  }) as never);
  return asked;
}

beforeEach(() => {
  useScreenDay("2026-12-07");
  vi.mocked(useQuery).mockReset();
  vi.mocked(useMutation).mockImplementation((() => vi.fn(async () => undefined)) as never);
  // The eye's writer never answers here: the page's own findings are what it says first.
  vi.mocked(useAction).mockImplementation((() => vi.fn(() => new Promise(() => undefined))) as never);
  nav.push.mockReset();
  window.history.replaceState(null, "", "/");
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("Reports, the list", () => {
  it("lists the monthly SEO Reports, newest first, the whole row opening the report", () => {
    answer();
    render(<ReportsPage />);

    // Only SEO Reports are listed here (Anthony, 17 December 2026: "This is not every report at all").
    expect(screen.getByText("Your monthly SEO Reports for ronins.example, newest first. Open one to read it.")).toBeInTheDocument();
    const headings = screen.getAllByRole("columnheader").map((cell) => cell.textContent);
    expect(headings.indexOf("Written")).toBeLessThan(headings.indexOf("Report"));
    expect(headings).not.toContain("Covers");

    const newest = screen.getByRole("link", { name: "4th December 2026 at 06:12" });
    const older = screen.getByRole("link", { name: "4th November 2026 at 06:09" });
    expect(newest).toHaveAttribute("href", "/app/insights/site_1/reports/report_1");
    expect(newest.compareDocumentPosition(older) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getAllByText("SEO Report")).toHaveLength(2);
    // The whole row opens it, and ends in an arrow (Anthony, 17 December 2026: "i dont want that text clickable only the row").
    const row = newest.closest("tr") as HTMLElement;
    expect(row).toHaveClass("cursor-pointer");
    fireEvent.click(within(row).getByText("SEO Report"));
    expect(nav.push).toHaveBeenCalledWith("/app/insights/site_1/reports/report_1");
    // No title bar over the table: the page's title names it.
    expect(document.querySelector('[data-part="table-bar"]')).toBeNull();
  });

  it("keeps its search and Type tick list in their own box above the table, and narrows by the search", () => {
    answer();
    render(<ReportsPage />);

    const controls = document.querySelector('[data-part="table-controls"]') as HTMLElement;
    expect(within(controls).getByPlaceholderText("Search reports…")).toBeInTheDocument();
    expect(within(controls).getByRole("button", { name: /^Type/ })).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText("Search reports…"), { target: { value: "November" } });
    expect(screen.queryByRole("link", { name: "4th December 2026 at 06:12" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "4th November 2026 at 06:09" })).toBeInTheDocument();
  });

  it("picks the website from a menu when the company owns more than one", () => {
    answer();
    render(<ReportsPage />);

    const menu = screen.getByRole("combobox", { name: "Website" });
    fireEvent.change(menu, { target: { value: "site_2" } });
    expect(nav.push).toHaveBeenCalledWith("/app/insights/site_2/reports");
  });

  it("has no website menu for a company with one website", () => {
    answer({ websites: WEBSITES.slice(0, 1) });
    render(<ReportsPage />);
    expect(screen.queryByRole("combobox", { name: "Website" })).not.toBeInTheDocument();
  });
});

describe("The SEO Report", () => {
  const ORDER = [
    "executive-summary", "core-updates", "leaderboards", "performance", "pages-up-and-down", "keywords-won-and-lost",
    "quick-wins", "leads", "ai-answers", "site-health", "tracked-pages", "how-people-read",
  ];

  it("draws its header, then every part in Anthony's order, How people read your pages last", () => {
    answer();
    render(<ReportPage />);

    expect(screen.getByRole("link", { name: /Reports/ })).toHaveAttribute("href", "/app/insights/site_1/reports");
    expect(screen.getByText("Written by Ask Hakken on 4th December 2026 at 06:12")).toBeInTheDocument();
    const parts = [...document.querySelectorAll("section[data-part]")].map((part) => part.getAttribute("data-part")).filter((part) => ORDER.includes(part ?? ""));
    expect(parts).toEqual(ORDER);
    // Volatility stands between the updates and the Leaderboards.
    const volatility = screen.getByText("Volatility, last 90 days");
    expect(document.querySelector('[data-part="core-updates"]')!.compareDocumentPosition(volatility) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(volatility.compareDocumentPosition(document.querySelector('[data-part="leaderboards"]')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("draws the eye under its header, reading the report as it was saved", async () => {
    answer();
    render(<ReportPage />);

    // The eye grows only once the page hands it the saved report (`HakkenSees`, "insights.seoReport"). Its words are
    // the writer's, which has no answer here.
    await openHakkenSees();
    expect(document.querySelector('[data-part="sees-eye"] button')).toHaveAttribute("aria-expanded", "true");
  });

  it("points the eye's steps at the report's own lists and Topical Authority, never another section", () => {
    answer();
    render(<ReportPage />);

    const links = reportEyeLinks("site_1", "report_1", (key) => key, { label: "Topical Authority", href: "/app/insights/site_1/topics" });
    expect(links.map((link) => link.href)).toEqual([
      ...REPORT_DETAILS.map((part) => `/app/insights/site_1/reports/report_1#${part.id}-details`),
      "/app/insights/site_1/topics",
    ]);
    // Each list a step opens is on the page, so the link opens its fold.
    for (const part of REPORT_DETAILS) expect(document.querySelector(`[data-part="${part.id}"]`), part.id).not.toBeNull();
  });

  it("gives the summary four boxes of facts, each against its own dates before, and no links", () => {
    answer();
    render(<ReportPage />);

    const summary = document.querySelector('[data-part="executive-summary"]') as HTMLElement;
    expect(within(summary).getByText("Your guides did best. They brought most of the new visits.")).toBeInTheDocument();
    expect(within(summary).getByText("Organic Search visits")).toBeInTheDocument();
    expect(within(summary).getByText("▲ 120 more than 5 Oct to 3 Nov")).toBeInTheDocument();
    // Search Console ends on its own newest day, 1 December.
    expect(within(summary).getByText("▲ 90 more than 3 Oct to 1 Nov")).toBeInTheDocument();
    expect(within(summary).getByText("Named in AI answers")).toBeInTheDocument();
    // Set against the AI check before the newest, as the AI answers part is, never the 30 days before.
    expect(within(summary).getByText("▲ 30 more than the October check")).toBeInTheDocument();
    expect(within(summary).queryAllByRole("link")).toHaveLength(0);
  });

  it("leads with the newest core update in its dates as the board draws it, the rest beside it, each opening its Reading room story", () => {
    answer({ updates: [DECEMBER_UPDATE, ...SAVED.updates] });
    render(<ReportPage />);

    const updates = document.querySelector('[data-part="core-updates"]') as HTMLElement;
    // The lead story: its title, Google's own words and where it stood on the day the report was written.
    expect(within(updates).getByRole("heading", { level: 2, name: "December 2026 core update" })).toBeInTheDocument();
    expect(within(updates).getByText("Preannounced the December 2026 core update.")).toBeInTheDocument();
    expect(within(updates).getByRole("link", { name: "December 2026 core update" })).toHaveAttribute("href", storyHref("item_2" as never));
    // Beside it, the rest, titled with the report's dates.
    const beside = within(updates).getByRole("complementary");
    expect(within(beside).getByText("4 November to 3 December")).toBeInTheDocument();
    expect(within(beside).getByRole("link", { name: /November 2026 core update/ })).toHaveAttribute("href", storyHref("item_1" as never));
    expect(within(beside).queryByText(/December 2026 core update/)).not.toBeInTheDocument();
    // Nothing past the Reading room (R19): no link to Google, none to Ask Hakken, none to every update.
    expect(within(updates).queryByText("Read Google's post")).not.toBeInTheDocument();
    expect(within(updates).queryByText(/about this/)).not.toBeInTheDocument();
    expect(within(updates).queryByText("All Google updates")).not.toBeInTheDocument();
  });

  it("lists a lone update beside its own story, and says so when its dates had none", () => {
    answer();
    const { unmount } = render(<ReportPage />);
    const updates = document.querySelector('[data-part="core-updates"]') as HTMLElement;
    expect(within(updates).getByRole("heading", { level: 2, name: "November 2026 core update" })).toBeInTheDocument();
    expect(within(within(updates).getByRole("complementary")).getByRole("link", { name: /November 2026 core update/ })).toHaveAttribute("href", storyHref("item_1" as never));
    unmount();

    answer({ report: { ...SAVED.report, body: { ...SAVED.report.body, coreUpdates: [] } } });
    render(<ReportPage />);
    const none = document.querySelector('[data-part="core-updates"]') as HTMLElement;
    expect(within(none).getByText("Google ran no core update from 4 November to 3 December.")).toBeInTheDocument();
    expect(within(none).queryByRole("heading", { level: 2 })).not.toBeInTheDocument();
  });

  it("ranks every website on four leaderboards, yours lit, with no search box", () => {
    answer();
    render(<ReportPage />);

    const boards = document.querySelector('[data-part="leaderboards"]') as HTMLElement;
    for (const title of ["Domain rank", "Estimated organic traffic", "Keywords in the top 3 positions", "Mentions in AI Overviews"]) {
      expect(within(boards).getAllByText(title).length).toBeGreaterThan(0);
    }
    expect(within(boards).getAllByText("ronins.example (you)")).toHaveLength(4);
    expect(within(boards).queryByRole("searchbox")).not.toBeInTheDocument();
    expect(within(boards).queryAllByRole("link")).toHaveLength(0);
  });

  it("keeps every fold closed, reading no rows until one opens", () => {
    const asked = answer();
    render(<ReportPage />);

    const folds = screen.getAllByRole("button", { name: /Details/ });
    expect(folds).toHaveLength(8);
    for (const fold of folds) expect(fold).toHaveAttribute("aria-expanded", "false");
    expect(asked).toEqual([]);
    expect(screen.queryByText("/blog/post-7/")).not.toBeInTheDocument();
  });

  it("opens a part's details from its figure box, on the report", async () => {
    const asked = answer();
    render(<ReportPage />);

    fireEvent.click(screen.getByRole("link", { name: /^Pages up/ }));
    expect(await screen.findByText("/blog/post-7/")).toBeInTheDocument();
    expect(asked).toContain("pages");
    const part = document.querySelector('[data-part="pages-up-and-down"]') as HTMLElement;
    expect(within(part).getByRole("button", { name: /Details/ })).toHaveAttribute("aria-expanded", "true");
    // Rows are plain words: nothing on the report opens another page.
    expect(within(part).queryByRole("link", { name: "/blog/post-7/" })).not.toBeInTheDocument();
  });

  it("names a page by its address, as every screen does, when Search Console saved its whole URL", async () => {
    // Since 16 December 2026: the path on the report's own website, 12px grey, one line cut, opening nothing (R11).
    const asked: string[] = [];
    const moved = SAVED.report.body.pagesMoved as Record<string, unknown>;
    const body = { ...SAVED.report.body, pagesMoved: { ...moved, biggestRise: { page: "https://www.ronins.example/web-design-london/", by: 19 } } };
    answer({ report: { ...SAVED.report, body } });
    const read = vi.mocked(useQuery).getMockImplementation()!;
    vi.mocked(useQuery).mockImplementation(((reference: unknown, args: unknown) => {
      if (convexPath(reference) !== "seoReportReads:reportPartRows" || (args as { part: string }).part !== "pages") return read(reference as never, args as never);
      asked.push("pages");
      return { rows: [{ part: "pages", page: "https://www.ronins.example/ai-agency/", clicks: 40, before: 10 }], cut: false };
    }) as never);
    render(<ReportPage />);

    const part = document.querySelector('[data-part="pages-up-and-down"]') as HTMLElement;
    expect(within(part).getAllByText("/web-design-london/").length).toBeGreaterThan(0);
    expect(within(part).queryByText(/https:\/\//)).toBeNull();
    fireEvent.click(screen.getByRole("link", { name: /^Pages up/ }));
    const name = await within(part).findByText("/ai-agency/");
    expect(asked).toContain("pages");
    expect(name).toHaveAttribute("title", "/ai-agency/");
    expect(name.className).toContain("text-[12px]");
    expect(name.className).toContain("text-secondary");
    expect(name.className).toContain("truncate");
    expect(within(part).queryByRole("link", { name: "/ai-agency/" })).not.toBeInTheDocument();
  });

  it("opens Site health's details on the pages Google left out from the Not indexed box", async () => {
    answer();
    render(<ReportPage />);

    fireEvent.click(screen.getByRole("link", { name: /^Not indexed/ }));
    expect(await screen.findByText("Crawled - currently not indexed")).toBeInTheDocument();
    expect(screen.getByText("Crawled - currently not indexed")).toHaveAttribute("data-words", "source");
  });

  it("opens a fold from its own row too, and names an audit's problems as Site audit does", async () => {
    answer();
    render(<ReportPage />);

    const part = document.querySelector('[data-part="site-health"]') as HTMLElement;
    fireEvent.click(within(part).getByRole("button", { name: /Details/ }));
    expect(await within(part).findByText("Images with no description (alt)")).toBeInTheDocument();
  });

  it("draws the busiest pages' names as plain words, as they open nothing", () => {
    answer();
    render(<ReportPage />);

    const name = screen.getByTitle("/hub/kapferer-brand-prism/");
    expect(name.className).toContain("text-foreground");
    expect(name.className).not.toContain("text-info");
  });

  it("says a source wasn't connected, in the source's own words", () => {
    const body = { ...SAVED.report.body, connected: { analytics: false, searchConsole: true, clarity: false, aiSearches: true }, reading: null };
    answer({ report: { ...SAVED.report, body } });
    render(<ReportPage />);

    expect(screen.getByText("Clarity isn't connected yet")).toBeInTheDocument();
    const summary = document.querySelector('[data-part="executive-summary"]') as HTMLElement;
    expect(within(summary).getAllByText("Not connected")).toHaveLength(2);
    const leads = document.querySelector('[data-part="leads"]') as HTMLElement;
    expect(within(leads).getByText("Not connected")).toBeInTheDocument();
  });

  /** A grid as the report saves it: Organic Search and Direct, a lead from each, and the 30 days before beside them. */
  const grid = (columns: Array<[string, string | null, number]>) => ({
    hasBefore: true,
    columns: columns.map(([key, name, visits]) => ({ key, name, visits, visitsBefore: visits - 10 })),
    rows: [
      { eventName: "generate_lead", name: "Asked for a quote", counted: true, cells: columns.map((_, at) => ({ visits: at === 0 ? 6 : 2, times: at === 0 ? 7 : 2, visitsBefore: 4, timesBefore: 4 })) },
      { eventName: "click_tel", name: null, counted: true, cells: columns.map(() => ({ visits: 1, times: 1, visitsBefore: 0, timesBefore: 0 })) },
    ],
  });
  const CONVERSIONS = {
    main: "gbr",
    kind: grid([["kind_service", "Service", 120], ["NOT_SORTED", null, 40]]),
    channel: grid([["Organic Search", null, 150], ["Direct", null, 40]]),
    device: grid([["desktop", null, 140], ["mobile", null, 50]]),
    country: grid([["", null, 160], ["fra", null, 30]]),
  };

  it("draws Conversions under Performance, as Google Analytics' map, named from what the report saved", () => {
    answer({ report: { ...SAVED.report, body: { ...SAVED.report.body, conversionsMap: CONVERSIONS } } });
    render(<ReportPage />);

    const parts = [...document.querySelectorAll("section[data-part]")].map((part) => part.getAttribute("data-part"));
    expect(parts.slice(parts.indexOf("performance"), parts.indexOf("performance") + 3)).toEqual(["performance", "conversions", "pages-up-and-down"]);
    const part = document.querySelector('[data-part="conversions"]') as HTMLElement;
    expect(within(part).getByText("Conversions by classification, channel, device or country")).toBeInTheDocument();
    // A conversion by the everyday name saved, else as Conversions names it; a Classification by its name, else Unclassified.
    expect(within(part).getByText("Asked for a quote")).toBeInTheDocument();
    expect(within(part).getByText("Service")).toBeInTheDocument();
    expect(within(part).getByText("Unclassified")).toBeInTheDocument();
    // Compare sets the 30 days beside the report's own 30 before, named by their dates.
    expect(within(part).getByRole("option", { name: "5 Oct to 3 Nov" })).toBeInTheDocument();
    // The main country is the "" column, named by the code the report saved.
    fireEvent.change(within(part).getByRole("combobox", { name: "Columns" }), { target: { value: "country" } });
    expect(within(part).getByText("United Kingdom")).toBeInTheDocument();
    expect(within(part).getByText("France")).toBeInTheDocument();
    // A square opens nothing: nothing on a report leaves the report.
    expect(within(part).queryAllByRole("link")).toHaveLength(0);
  });

  it("has no Conversions part on a report written before it saved one, and says Google Analytics wasn't connected", () => {
    answer();
    const { unmount } = render(<ReportPage />);
    expect(document.querySelector('[data-part="conversions"]')).toBeNull();
    unmount();

    const body = { ...SAVED.report.body, conversionsMap: null, connected: { ...SAVED.report.body.connected, analytics: false } };
    answer({ report: { ...SAVED.report, body } });
    render(<ReportPage />);
    expect(within(document.querySelector('[data-part="conversions"]') as HTMLElement).getByText("Not connected")).toBeInTheDocument();
  });

  it("draws Tracked pages' visits and conversions from Google Analytics, picked from a From menu as Performance's", () => {
    const tracked = SAVED.report.body.trackedPages as { lines: Array<{ page: string; clicks: number[] }> };
    const lines = tracked.lines.map((line, at) => (at === 0 ? { ...line, visits: line.clicks.map((value) => value * 2), conversions: line.clicks.map(() => 1) } : line));
    answer({ report: { ...SAVED.report, body: { ...SAVED.report.body, trackedPages: { ...tracked, lines } } } });
    render(<ReportPage />);

    const part = document.querySelector('[data-part="tracked-pages"]') as HTMLElement;
    expect(within(part).getByText("Clicks to your tracked pages, last 90 days")).toBeInTheDocument();
    // Search Console's clicks have no Count menu: Google Analytics' visits and conversions do.
    expect(within(part).queryByRole("combobox", { name: "Count" })).toBeNull();
    fireEvent.change(within(part).getByRole("combobox", { name: "From" }), { target: { value: "analytics" } });
    expect(within(part).getByText("Visits that started on your tracked pages, last 90 days")).toBeInTheDocument();
    fireEvent.change(within(part).getByRole("combobox", { name: "Count" }), { target: { value: "conversions" } });
    expect(within(part).getByText("Conversions from your tracked pages, last 90 days")).toBeInTheDocument();
    // Never a row of buttons to switch: drop-downs only.
    expect(within(part).queryAllByRole("tab")).toHaveLength(0);
  });

  it("says when a report saved no Google Analytics weeks for its tracked pages, or no Search Console weeks", () => {
    const tracked = SAVED.report.body.trackedPages as { lines: Array<{ page: string; clicks: Array<number | null> }> };
    const lines = tracked.lines.map((line) => ({ ...line, clicks: line.clicks.map(() => null) }));
    answer({ report: { ...SAVED.report, body: { ...SAVED.report.body, trackedPages: { ...tracked, lines } } } });
    render(<ReportPage />);

    const part = document.querySelector('[data-part="tracked-pages"]') as HTMLElement;
    expect(within(part).getByText("This report saved nothing from Search Console for this chart.")).toBeInTheDocument();
    fireEvent.change(within(part).getByRole("combobox", { name: "From" }), { target: { value: "analytics" } });
    expect(within(part).getByText("This report saved nothing from Google Analytics for this chart.")).toBeInTheDocument();
  });

  it("says Not indexed wasn't checked with Google yet, never 0, when no page was checked", () => {
    // Ronins' website had never been checked, and its report said "Google showed no problems" (8 December 2026).
    const health = SAVED.report.body.siteHealth as Record<string, unknown>;
    answer({ report: { ...SAVED.report, body: { ...SAVED.report.body, siteHealth: { ...health, notIndexed: null } } } });
    render(<ReportPage />);

    const part = document.querySelector('[data-part="site-health"]') as HTMLElement;
    expect(within(part).getByText("Not checked with Google yet.")).toBeInTheDocument();
    expect(within(part).queryByText("Google showed no problems with the pages checked so far.")).not.toBeInTheDocument();
    expect(within(part).queryByRole("link", { name: /^Not indexed/ })).not.toBeInTheDocument();
  });

  it("gives no score from an audit that read too few pages, and says how many it read", () => {
    const body = SAVED.report.body as Record<string, unknown>;
    answer({ report: { ...SAVED.report, body: { ...SAVED.report.body, pagesMoved: { ...(body.pagesMoved as object), up: 1300, down: 1700 }, siteHealth: { ...(body.siteHealth as object), pagesRead: 2 } } } });
    render(<ReportPage />);

    const part = document.querySelector('[data-part="site-health"]') as HTMLElement;
    expect(within(part).queryByText(/^\d+ of 100$/)).not.toBeInTheDocument();
    expect(within(part).getAllByText("The newest audit read only 2 pages.")).toHaveLength(1);
    expect(within(part).getByText("No score to show for these audits.")).toBeInTheDocument();
  });

  it("says an audit gave no score, never that there's no audit, and never 0 problems from no pages", () => {
    const body = SAVED.report.body as Record<string, unknown>;
    const shown = (over: object) => {
      answer({ report: { ...SAVED.report, body: { ...SAVED.report.body, siteHealth: { ...(body.siteHealth as object), newestDay: "2026-12-02", score: null, ...over } } } });
      render(<ReportPage />);
      const words = (document.querySelector('[data-part="site-health"]') as HTMLElement).textContent ?? "";
      cleanup();
      return words;
    };
    const unscored = shown({ pagesRead: 900 });
    expect(unscored).toContain("The newest audit gave no score.");
    expect(unscored).not.toContain("No site audit yet");
    const unread = shown({ pagesRead: 0, problems: 0 });
    expect(unread).toContain("The newest audit couldn't read any pages.");
    expect(unread).toMatch(/Problems found →–/);
  });

  it("compares no problem with an audit that read too few pages", async () => {
    const body = SAVED.report.body as Record<string, unknown>;
    const moves = async (beforePagesRead: number) => {
      answer({ report: { ...SAVED.report, body: { ...SAVED.report.body, pagesMoved: { ...(body.pagesMoved as object), up: 1300, down: 1700 }, siteHealth: { ...(body.siteHealth as object), pagesRead: 900, beforeDay: "2026-11-02", beforePagesRead } } } });
      render(<ReportPage />);
      const part = document.querySelector('[data-part="site-health"]') as HTMLElement;
      fireEvent.click(within(part).getByRole("button", { name: /Details/ }));
      await within(part).findAllByRole("row");
      const before = [...part.querySelectorAll("tbody tr")].map((row) => row.querySelectorAll("td")[2]?.textContent?.trim());
      const says = within(part).queryAllByText("The November audit read too few pages to compare.").length;
      cleanup();
      return { blank: before.length > 0 && before.every((words) => words === "–"), says };
    };
    expect(await moves(900)).toEqual({ blank: false, says: 0 });
    expect(await moves(1)).toEqual({ blank: true, says: 1 });
  });

  it("gives no position on a leaderboard only your website has a figure for", () => {
    const boards = SAVED.report.body.leaderboards as Array<{ isYou: boolean }>;
    const positions = () => [...document.querySelectorAll('[data-part="leaderboards"] table')].map((table) => [...table.querySelectorAll("tbody tr td:first-child")].filter((cell) => /^\d+$/.test(cell.textContent?.trim() ?? "")).length);
    answer({ report: { ...SAVED.report, body: { ...SAVED.report.body, leaderboards: boards.map((row) => ({ ...row, aiOverview: row.isYou ? 487 : null })) } } });
    render(<ReportPage />);
    expect(positions().slice(0, 3).every((count) => count > 1)).toBe(true);
    expect(positions()[3]).toBe(0);
  });

  it("doesn't set AI answers against a check with fewer answers", () => {
    const ai = SAVED.report.body.aiAnswers as { checks: Array<{ day: string; engines: unknown[] }> };
    const checks = ai.checks.map((check, at) => ({ ...check, engines: at === ai.checks.length - 1 ? check.engines : check.engines.slice(0, 1) }));
    answer({ report: { ...SAVED.report, body: { ...SAVED.report.body, summary: { ...(SAVED.report.body.summary as object), namedInAi: { now: 16, before: 14 } }, aiAnswers: { ...ai, checks } } } });
    render(<ReportPage />);
    const summary = document.querySelector('[data-part="executive-summary"]') as HTMLElement;
    expect(within(summary).getByText(/^The [A-Z][a-z]+ check had too few answers to compare\.$/)).toBeInTheDocument();
  });

  it("says 1 point, not 1 points", () => {
    const health = SAVED.report.body.siteHealth as { score: { now: number; before: number } };
    answer({ report: { ...SAVED.report, body: { ...SAVED.report.body, siteHealth: { ...health, score: { now: 82, before: 81 } } } } });
    render(<ReportPage />);

    const part = document.querySelector('[data-part="site-health"]') as HTMLElement;
    expect(within(part).getByText(/^▲ 1 point higher than/)).toBeInTheDocument();
    expect(within(part).queryByText(/1 points/)).not.toBeInTheDocument();
  });

  it("says from when the 90 days before start where Google Analytics keeps fewer days, and nothing when it keeps them all", () => {
    // Google Analytics kept 92 days as days until 7 December 2026: Ronins' report drew no dashed line and didn't say why.
    const performance = SAVED.report.body.performance as { analytics: Array<{ day: string }> };
    answer({ report: { ...SAVED.report, body: { ...SAVED.report.body, performance: { ...performance, analytics: performance.analytics.filter((day) => day.day >= "2026-09-03") } } } });
    render(<ReportPage />);

    const part = document.querySelector('[data-part="performance"]') as HTMLElement;
    expect(within(part).getByText("The figures start on 3 September, so the 90 days before are empty until then.")).toBeInTheDocument();
    fireEvent.change(within(part).getByRole("combobox", { name: "Compare with" }), { target: { value: "none" } });
    expect(within(part).queryByText(/^The figures start on/)).not.toBeInTheDocument();
    cleanup();

    answer();
    render(<ReportPage />);
    expect(within(document.querySelector('[data-part="performance"]') as HTMLElement).queryByText(/^The figures start on/)).not.toBeInTheDocument();
  });

  it("says there's nothing to compare with when Google Analytics keeps none of the 90 days before", () => {
    const performance = SAVED.report.body.performance as { analytics: Array<{ day: string }> };
    answer({ report: { ...SAVED.report, body: { ...SAVED.report.body, performance: { ...performance, analytics: performance.analytics.filter((day) => day.day >= "2026-10-01") } } } });
    render(<ReportPage />);

    const part = document.querySelector('[data-part="performance"]') as HTMLElement;
    expect(within(part).getByText("The figures start on 1 October, so there's nothing to compare with.")).toBeInTheDocument();
  });

  it("says the first day with a Volatility score where it falls inside the 90 days, and nothing when the scores fill them", () => {
    // Ronins' chart started on 7 October and blamed Google, which keeps 16 months: Hakken's own days had gone (8 December 2026).
    const volatility = SAVED.report.body.volatility as Array<{ day: string; score: number | null; up: number | null; down: number | null }>;
    answer({ report: { ...SAVED.report, body: { ...SAVED.report.body, volatility: volatility.map((row) => (row.day < "2026-10-07" ? { ...row, score: null, up: null, down: null } : row)) } } });
    render(<ReportPage />);

    // The chart's card has no part name of its own, and no other part says so on this report.
    expect(screen.getByText("The first day with a score is 7 October.")).toBeInTheDocument();
    expect(screen.queryByText(/aren't kept/)).not.toBeInTheDocument();
    cleanup();

    answer();
    render(<ReportPage />);
    expect(screen.queryByText(/^The first day with a score is/)).not.toBeInTheDocument();
  });

  it("says so when the report isn't the company's or isn't written", () => {
    answer({ report: null });
    render(<ReportPage />);
    expect(screen.getAllByText("This report isn't here").length).toBeGreaterThan(0);
  });
});
