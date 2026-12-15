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
  figures: { ...figures, cited: 2, engines: ["chatgpt", "perplexity"] },
  then: null as null | Record<string, unknown>,
  analyticsPage: "~1",
  stuck: [
    { kind: "rage", count: 8, share: 1.2, siteShare: 0.8 },
    { kind: "back", count: 118, share: 18, siteShare: 22 },
  ],
  citations: {
    questions: 4,
    answers: 40,
    rows: [
      { question: "Which agencies build iPhone and Android apps?", engine: "perplexity", day: "2026-11-27", position: 1, pullId: "pull_2" },
      { question: "Who are the best mobile app developers in the UK?", engine: "chatgpt", day: "2026-11-24", position: 3, pullId: "pull_1" },
    ],
  },
  sections: ALL_ON,
};
const THEN = {
  before: { ...figures, clicks: 368, conversions: 12, scrolled: 44, cited: null, span: { from: "2026-10-01", to: "2026-10-31" } },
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
const KEYWORDS = { span: { from: "2026-11-01", to: "2026-11-30" }, rows: [{ keyword: "mobile app developers", clicks: 96, impressions: 1840, position: 5.2 }, { keyword: "app developers uk", clicks: 61, impressions: 1320, position: 6.8 }], cut: null };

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
    // An AI answer opened in its row, read as Generative Search's question pages read it.
    if (name.endsWith("generativeSearch:generativeAnswer")) return { text: "Try **Ronins** for apps built in London.", others: ["Northlight"], stance: "RECOMMENDED", linked: ["/mobile-app-developers/", "/contact/"], app: null };
    return undefined;
  }) as never);
}
// One function a name, the same each render, as Convex's own hook gives.
const actions: Record<string, () => Promise<unknown>> = {
  "insightsPages:pagesDays": async () => DAYS,
  "insightsPages:pageKeywords": async () => KEYWORDS,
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

  it("reads as the board: four boxes, the chart, a part for each section and the keywords", async () => {
    atPage();
    const { container } = render(<PagePage />);
    await screen.findByText("mobile app developers");
    await expectApprovedLook(container, PLAN, "Page", "Insights → Pages → a page");
    expect(screen.getByText("“Mobile App Developers UK”, a page on ronins.example.")).toBeInTheDocument();
    expect(screen.getByText("Checked with Google on 14 December 2026")).toBeInTheDocument();
    expect(screen.getByText("From 9,860 impressions")).toBeInTheDocument();
    // Each box jumps to the part behind its number, on this page.
    expect(screen.getByRole("link", { name: /^Clicks →/ }).getAttribute("href")).toMatch(/\?key=%2Fmobile-app-developers#keywords$/);
    expect(screen.getByRole("link", { name: /^Conversions →/ }).getAttribute("href")).toMatch(/#analytics$/);
    expect(screen.getByRole("link", { name: /^Average scroll depth →/ }).getAttribute("href")).toMatch(/#clarity$/);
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

  it("lists every time AI cited the page, each row opening to the answer, its pages opening here", async () => {
    atPage();
    render(<PagePage />);
    await screen.findByText("mobile app developers");
    expect(screen.getByText("Every time AI cited this page")).toBeInTheDocument();
    expect(screen.getByText("4 of your tracked questions cited this page in November. AI answered them 40 times. 2 of those answers cited this page.")).toBeInTheDocument();
    // Newest first, every row closed.
    const questions = screen.getAllByText(/^(Which agencies|Who are the best)/).map((cell) => cell.textContent);
    expect(questions).toEqual(["Which agencies build iPhone and Android apps?", "Who are the best mobile app developers in the UK?"]);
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
    fireEvent.click(screen.getAllByRole("button", { name: "Position" })[0]!);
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

  it("stays up while Compare with loads, keeping what Show has ticked", async () => {
    atPage();
    const { rerender } = render(<PagePage />);
    await screen.findByText("mobile app developers");
    fireEvent.click(screen.getByRole("button", { name: /^Show/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Impressions" }));
    expect(await screen.findByText("Clicks, impressions and visits each day")).toBeInTheDocument();
    beforeLoading = true;
    atPage("&compare=before");
    rerender(<PagePage />);
    expect(asked.filter((one) => one.name.endsWith("insightsPages:pageDetail")).at(-1)?.args).toMatchObject({ against: "before" });
    expect(screen.getByText("Clicks, impressions and visits each day")).toBeInTheDocument();
    expect(screen.getByText("mobile app developers")).toBeInTheDocument();
  });

  it("has its boxes follow Compare with", async () => {
    // The same dates last year (Anthony, 15 December 2026: "if a chart has a comparison it needs the same period last
    // year"). Search Console keeps last year's clicks for every country only, so the Clicks box sets this year's every
    // country's against them and says so.
    atPage("&compare=year");
    const { unmount } = render(<PagePage />);
    await screen.findByText("mobile app developers");
    expect(asked.filter((one) => one.name.endsWith("insightsPages:pageDetail")).at(-1)?.args).toMatchObject({ against: "year" });
    expect(await screen.findByText("▲ 25% on November 2025 in every country")).toBeInTheDocument();
    unmount();
    atPage("&compare=before");
    render(<PagePage />);
    expect(await screen.findByText("▲ 12% on October")).toBeInTheDocument();
    expect(screen.getByText("▲ 2 points higher than October")).toBeInTheDocument();
  });

  it("keeps naming the shown figures' own comparison while the next one loads", async () => {
    // Last year's figures stayed up under the new choice's words, as "on October", until the period before's came in.
    atPage("&compare=year");
    const { rerender } = render(<PagePage />);
    expect(await screen.findByText("▲ 25% on November 2025 in every country")).toBeInTheDocument();
    beforeLoading = true;
    atPage("&compare=before");
    rerender(<PagePage />);
    // Dimmed meanwhile, so they don't look current (tried on this page first, 15 December 2026).
    expect(screen.getByText("▲ 25% on November 2025 in every country").closest("[data-updating]")).toHaveAttribute("aria-busy", "true");
    expect(screen.queryByText(/on October/)).toBeNull();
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
    expect(ask.data).toMatchObject({ page: "/mobile-app-developers/" });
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
