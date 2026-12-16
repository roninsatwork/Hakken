import { cleanup, renderWithProviders as render, screen, within } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { useAction, useQuery } from "convex/react";
import { convexPath } from "@/src/test/siteViewFixtures";
import { useScreenDay } from "@/src/test/realTime";
import PairsPage from "./[siteId]/cannibalisation/page";
import PairPage from "./[siteId]/cannibalisation/pair/page";
import KeywordPage from "./[siteId]/cannibalisation/keyword/page";

/**
 * Insights → Cannibalisation (insights-cannibalisation-plan-2026-12-16.md; the wireframe boards Pairs, Pair and Keyword):
 * the list of pairs, a pair's own page and a keyword they share. Every box opens the list or chart behind its number,
 * filtered to it, and every filter is kept in the address, so the way back from a keyword finds the table as it was. Every
 * page named opens its own Insights page. Stand-in figures for Ronins, in English.
 */

const nav = vi.hoisted(() => ({
  pathname: "/app/insights/site_1/cannibalisation",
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

const SITE = "site_1";
const SPAN = { from: "2026-11-01", to: "2026-11-30" };
const page = (path: string) => ({ key: path.replace(/\/$/, ""), address: `https://ronins.example${path}`, path });
const DESIGN = page("/web-design/");
const LONDON = page("/web-design-london/");
const SEO = page("/seo/");
const ROWS = [
  { a: DESIGN, b: LONDON, keywords: 109, swaps: 198, impressions: 9_860, clicks: 22, position: 18.4, pageOne: 5 },
  { a: SEO, b: page("/seo-london/"), keywords: 12, swaps: 0, impressions: 640, clicks: 3, position: 31.2, pageOne: 0 },
];
const LIST = { state: "READY", span: SPAN, newest: "2026-12-14", swapsCounted: true, rows: ROWS, cut: null, totals: { keywords: 121, clicks: 25, impressions: 10_500, swaps: 198 } };

const keyword = (text: string, a: number, b: number, position: number, above: boolean | null) => ({
  keyword: text, impressions: a + b, clicks: 1, a: { clicks: 1, impressions: a }, b: { clicks: 0, impressions: b }, swaps: 3, position,
  shownMost: a > b ? "a" : a < b ? "b" : "both", above,
});
const KEYWORDS = [
  keyword("web design agency", 600, 400, 8, true),
  keyword("website design", 100, 300, 14, false),
  keyword("web design london", 50, 250, 22, null),
];
const figures = (clicks: number) => ({ clicks, visits: 40, conversions: 2, scrolled: 30, cited: 1, title: null, lastDays: { clicks: "2026-11-30", visits: "2026-11-30", scrolled: "2026-11-30" } });
const SECTIONS = { searchConsole: true, analytics: true, clarity: true, generative: true, indexChecks: true };
const DETAIL = {
  state: "READY", span: SPAN, newest: "2026-12-14", sections: SECTIONS, swapsCounted: true,
  pair: { row: ROWS[0], keywords: KEYWORDS, cut: null, visibility: { checked: 2, above: 1 } },
  figures: { a: figures(19), b: figures(3) },
};
const KEYWORD = {
  state: "READY", span: SPAN, newest: "2026-12-14", swapsCounted: true, pair: { a: DESIGN, b: LONDON }, row: KEYWORDS[0],
  results: { day: "2026-12-12", results: [{ position: 3, domain: "rival.example", page: "/design/", key: null, whose: "TRACKED" }, { position: 8, domain: "ronins.example", page: "/web-design/", key: "/web-design", whose: "YOURS" }] },
};
const DAYS = {
  span: SPAN,
  cutFrom: null,
  days: Array.from({ length: 30 }, (_, at) => ({ day: `2026-11-${String(at + 1).padStart(2, "0")}`, a: { clicks: 1, impressions: 30 + (at % 4), positionSum: 300 }, b: { clicks: 0, impressions: 20 + (at % 6), positionSum: 260 } })),
};

let wide: MockInstance | null = null;

function answer(list: unknown = LIST, detail: unknown = DETAIL, oneKeyword: unknown = KEYWORD) {
  vi.mocked(useQuery).mockImplementation(((reference: unknown, args: unknown) => {
    if (args === "skip") return undefined;
    const name = convexPath(reference);
    if (name.endsWith("insightsCannibalisation:pairsList")) return list;
    if (name.endsWith("insightsCannibalisation:pairDetail")) return detail;
    if (name.endsWith("insightsCannibalisation:keywordDetail")) return oneKeyword;
    if (name.endsWith("topicScreens:topicWebsites")) return [{ siteId: SITE, host: "ronins.example", built: true }];
    return undefined;
  }) as never);
}
const actions: Record<string, () => Promise<unknown>> = {
  "insightsCannibalisation:pairDays": async () => DAYS,
  "insightsCannibalisationReads:pairSays": async () => ({ mapped: false, read: 0, a: null, b: null }),
};
const idle = () => new Promise(() => undefined);
function at(path: string, search = "") {
  nav.pathname = path;
  nav.search = search;
}
const query = (href: string | null) => new URLSearchParams((href ?? "").split("?")[1]?.split("#")[0] ?? "");

beforeEach(() => {
  useScreenDay("2026-12-15");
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

describe("the pairs", () => {
  it("lists each pair, opening its own page with the dates and the list as its way back", async () => {
    at("/app/insights/site_1/cannibalisation", "period=lastMonth");
    render(<PairsPage />);
    const table = within(await screen.findByRole("table"));
    expect(screen.getByText("Search Console's figures in November 2026.")).toBeInTheDocument();
    expect(table.getByText("URL changes")).toBeInTheDocument();
    expect(screen.queryByText(/swap/i)).toBeNull();
    const link = table.getAllByRole("link").find((one) => one.getAttribute("href")?.includes("/cannibalisation/pair?"));
    const opened = query(link?.getAttribute("href") ?? null);
    expect(opened.get("a")).toBe("/web-design");
    expect(opened.get("b")).toBe("/web-design-london");
    expect(opened.get("period")).toBe("lastMonth");
    expect(opened.get("back")).toBe("/app/insights/site_1/cannibalisation?period=lastMonth");
  });

  it("keeps its filters in the address: a pair with no keyword on page one is left out", async () => {
    at("/app/insights/site_1/cannibalisation", "google=one");
    render(<PairsPage />);
    const table = within(await screen.findByRole("table"));
    expect(table.getAllByRole("link").some((one) => one.getAttribute("href")?.includes("a=%2Fweb-design"))).toBe(true);
    expect(table.queryAllByRole("link").some((one) => one.getAttribute("href")?.includes("a=%2Fseo"))).toBe(false);
  });

  it("says when Google hasn't sent a day of This week yet, with no table", async () => {
    answer({ ...LIST, state: "WAITING", span: null, rows: [], totals: { keywords: 0, clicks: 0, impressions: 0, swaps: null } });
    at("/app/insights/site_1/cannibalisation", "period=thisWeek");
    render(<PairsPage />);
    expect(await screen.findByText(/Search Console/)).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
  });
});

describe("a pair's own page", () => {
  const atPair = (search = "") => at("/app/insights/site_1/cannibalisation/pair", `a=%2Fweb-design&b=%2Fweb-design-london${search}`);

  it("opens the table filtered to the keywords behind each box", async () => {
    atPair();
    render(<PairPage />);
    await screen.findByText("web design agency");
    const pageOne = screen.getByRole("link", { name: /^Keywords on page one/ }).getAttribute("href") ?? "";
    expect(query(pageOne).get("google")).toBe("one");
    expect(pageOne.endsWith("#keywords")).toBe(true);
    const above = screen.getByRole("link", { name: /^Keywords where a tracked website ranks above you/ }).getAttribute("href") ?? "";
    expect(query(above).get("tracked")).toBe("above");
  });

  it("filters its keywords from the address, so the way back from a keyword keeps them", async () => {
    // Past page one: "web design agency" averages 8th, so it's left out.
    atPair("&google=past");
    render(<PairPage />);
    await screen.findByText("website design");
    expect(screen.getByText("web design london")).toBeInTheDocument();
    expect(screen.queryByText("web design agency")).toBeNull();
  });

  it("filters to the keywords a tracked website ranks above you for", async () => {
    atPair("&tracked=above");
    render(<PairPage />);
    await screen.findByText("web design agency");
    expect(screen.queryByText("website design")).toBeNull();
    expect(screen.queryByText("web design london")).toBeNull();
  });
});

describe("a keyword they share", () => {
  const atKeyword = (search = "") => at("/app/insights/site_1/cannibalisation/keyword", `a=%2Fweb-design&b=%2Fweb-design-london&keyword=web+design+agency${search}`);

  it("links both pages' names to their own Insights pages, and opens the chart on each box's own figure", async () => {
    atKeyword();
    render(<KeywordPage />);
    await screen.findByRole("heading", { name: "web design agency" });
    for (const [path, key] of [["/web-design/", "/web-design"], ["/web-design-london/", "/web-design-london"]]) {
      const link = screen.getAllByRole("link", { name: path }).find((one) => one.getAttribute("href")?.startsWith("/app/insights/site_1/pages/page?"));
      expect(query(link?.getAttribute("href") ?? null).get("key"), path).toBe(key);
    }
    const clicks = screen.getByRole("link", { name: /^Clicks/ }).getAttribute("href") ?? "";
    expect(query(clicks).get("show")).toBe("clicks");
    expect(clicks.endsWith("#google")).toBe(true);
    expect(query(screen.getByRole("link", { name: /^Position/ }).getAttribute("href")).get("show")).toBe("position");
    // The search box is the results table's own, never the keyword.
    expect(screen.queryByDisplayValue("web design agency")).toBeNull();
  });
});
