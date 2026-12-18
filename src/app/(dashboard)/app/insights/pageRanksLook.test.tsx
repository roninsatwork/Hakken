import { cleanup, renderWithProviders as render, screen, waitFor, within } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { useAction, useMutation, useQuery } from "convex/react";
import { openHakkenSees } from "@/src/test/openHakkenSees";
import { convexPath } from "@/src/test/siteViewFixtures";
import { expectApprovedLook } from "@/src/test/lookOutline";
import { useScreenDay } from "@/src/test/realTime";
import PagePage from "./[siteId]/pages/page/page";
import KeywordPage from "./[siteId]/pages/keyword/page";

/**
 * Insights → Pages → a page's part 07 and a keyword's page hold to the boards Anthony approved on 18 December 2026
 * ("build part 07 and the keyword page"; docs/plans/assets/insights-page-tracked-ranks/, boards Page and Keyword;
 * insights-page-tracked-ranks-plan-2026-12-18.md): a row a keyword with a tracked website above the page, each opening
 * the keyword's page inside Insights, where your page opens its Insights page and a tracked website's opens its live page in a new tab.
 */

const nav = vi.hoisted(() => ({ pathname: "", search: "", params: { siteId: "site_1" } as Record<string, string> }));
vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => nav.params,
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));

const SITE = "site_1";
const ALL_OFF = { searchConsole: false, analytics: false, clarity: false, generative: false, indexChecks: false };
const DETAIL = {
  address: "https://ronins.example/mobile-app-developers/", title: "Mobile App Developers", kind: null, indexed: null, checkedDay: null,
  span: { from: "2026-11-01", to: "2026-11-30" }, newest: "2026-12-14",
  figures: { clicks: null, impressions: null, visits: null, conversions: null, scrolled: null, siteScrolled: null, clarityVisits: null, cited: null },
  then: null, analyticsPage: null, stuck: [], citations: { questions: 0, answers: 0, cited: 0, rows: [] }, sections: ALL_OFF,
};
/** Two keywords with a tracked website above the page: rival-a.example on both, rival-b.example on one, checked on its own day. */
const RANKS = {
  state: "READY", keywords: 20, read: 20, day: "2026-11-27", checked: true,
  websites: [{ siteId: "site_a", host: "rival-a.example", checked: true }, { siteId: "site_c", host: "rival-c.example", checked: true }, { siteId: "site_b", host: "rival-b.example", checked: true }],
  rows: [
    { keyword: "app designer uk", volume: 590, position: 16, page: "/mobile-app-developers/", day: "2026-11-27", above: [
      { siteId: "site_a", host: "rival-a.example", position: 1, page: "/apps/", day: "2026-11-27" },
      { siteId: "site_b", host: "rival-b.example", position: 7, page: "/agency/", day: "2026-11-02" },
    ], below: [
      { siteId: "site_c", host: "rival-c.example", position: 22, page: "/apps/", day: "2026-11-27" },
    ] },
    { keyword: "app building company", volume: 480, position: 11, page: "/mobile-app-developers/", day: "2026-11-27", above: [
      { siteId: "site_a", host: "rival-a.example", position: 3, page: "/build/", day: "2026-11-27" },
    ], below: [] },
    // Nobody above the page: a row all the same, its boxes leaving it out.
    { keyword: "app developers", volume: 320, position: 2, page: "/mobile-app-developers/", day: "2026-11-27", above: [], below: [
      { siteId: "site_c", host: "rival-c.example", position: 9, page: "/apps/", day: "2026-11-27" },
    ] },
  ],
};
const KEYWORD = {
  state: "READY", keyword: "app designer uk", from: "/mobile-app-developers/", volume: 590,
  yours: { position: 16, page: "/mobile-app-developers/", key: "/mobile-app-developers", day: "2026-11-27" },
  websites: RANKS.websites,
  tracked: [
    { siteId: "site_a", host: "rival-a.example", position: 1, page: "/apps/", day: "2026-11-27" },
    { siteId: "site_b", host: "rival-b.example", position: 22, page: "/agency/", day: "2026-11-27" },
    { siteId: "site_c", host: "rival-c.example", position: null, page: null, day: "2026-11-27" },
  ],
};

/** A read that throws, as Convex's `useQuery` does when its query fails. */
const FAILS = Symbol("fails");
let ranks: unknown = RANKS;
let keyword: unknown = KEYWORD;
let wide: MockInstance | null = null;
beforeEach(() => {
  useScreenDay("2026-12-15");
  ranks = RANKS;
  keyword = KEYWORD;
  vi.mocked(useQuery).mockImplementation(((reference: unknown, args: unknown) => {
    if (args === "skip") return undefined;
    const name = convexPath(reference);
    if (name.endsWith("insightsPages:pageDetail")) return DETAIL;
    if (name.endsWith("topicScreens:topicWebsites")) return [{ siteId: SITE, host: "ronins.example", built: true }];
    if (name.endsWith("insightsPageRanks:pageRanks")) {
      if (ranks === FAILS) throw new Error("the read failed");
      return ranks;
    }
    if (name.endsWith("insightsPageRanks:keywordRanks")) {
      if (keyword === FAILS) throw new Error("the read failed");
      return keyword;
    }
    return undefined;
  }) as never);
  vi.mocked(useAction).mockImplementation((() => () => new Promise(() => undefined)) as never);
  wide = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ width: 1_200, height: 0, top: 0, left: 0, right: 1_200, bottom: 0, x: 0, y: 0, toJSON: () => ({}) });
});
afterEach(() => {
  cleanup();
  wide?.mockRestore();
  vi.useRealTimers();
});

describe("part 07, tracked websites on Google", () => {
  const atPage = () => {
    nav.pathname = "/app/insights/site_1/pages/page";
    nav.search = "key=%2Fmobile-app-developers&period=lastMonth&back=%2Fapp%2Finsights%2Fsite_1%2Fpages";
  };

  it("sums its boxes from the rows, and each row opens its keyword's page inside Insights with the way back", async () => {
    atPage();
    render(<PagePage />);
    const part = await screen.findByText("Tracked websites on Google");
    const section = part.closest("section") as HTMLElement;
    const boxes = within(section);
    // 3 keywords with a tracked website on Google: outranked on 2, leading on 1, and the page's best is 2, on app
    // developers, where nobody is above it ("Change the boxes", 18 December 2026).
    const opens = (name: RegExp) => new URL(boxes.getByRole("link", { name }).getAttribute("href") ?? "", "http://x");
    expect(opens(/^Keywords[\s\S]*3$/).searchParams.get("ranks")).toBeNull();
    expect(opens(/^Outranked on[\s\S]*2$/).searchParams.get("ranks")).toBe("outranked");
    expect(opens(/^You lead on[\s\S]*1$/).searchParams.get("ranks")).toBe("lead");
    expect(opens(/^You lead on[\s\S]*1$/).hash).toBe("#ahead");
    expect(boxes.getByRole("link", { name: /^Best position[\s\S]*2$/ })).toHaveAttribute("href", expect.stringContaining("keyword=app+developers"));
    expect(screen.getByText(/Visibility last checked your website on 27 November 2026\./)).toBeInTheDocument();
    // A keyword with no tracked website above the page still has its row.
    expect(boxes.getByRole("link", { name: /^app developers/ })).toBeInTheDocument();
    const row = boxes.getByRole("link", { name: /^app designer uk/ });
    const query = new URLSearchParams((row.getAttribute("href") ?? "").split("?")[1]);
    expect(row.getAttribute("href")?.startsWith("/app/insights/site_1/pages/keyword?")).toBe(true);
    expect(query.get("keyword")).toBe("app designer uk");
    expect(query.get("key")).toBe("/mobile-app-developers");
    expect(query.get("period")).toBe("lastMonth");
    expect(query.get("back")).toBe("/app/insights/site_1/pages");
    // Each keyword's searches a month, from Visibility, beside its name (Anthony, 18 December 2026: "Add volume").
    expect(section.querySelector('[data-part="rank-figure-heading"]')).toHaveAttribute("title", "How many times a month people search for the keyword on Google.");
    expect([...section.querySelectorAll('[data-part="rank-figure"]')].map((cell) => cell.textContent)).toEqual(["590", "480", "320"]);
  });

  it("shows only a box's keywords when its link chose them, and a box with nothing behind it opens nothing", async () => {
    atPage();
    nav.search += "&ranks=outranked";
    render(<PagePage />);
    const section = (await screen.findByText("Tracked websites on Google")).closest("section") as HTMLElement;
    const part = within(section);
    expect(part.getByRole("combobox", { name: "Show" })).toHaveValue("outranked");
    expect(part.getByRole("link", { name: /^app designer uk/ })).toBeInTheDocument();
    expect(part.getByRole("link", { name: /^app building company/ })).toBeInTheDocument();
    expect(part.queryByRole("link", { name: /^app developers/ })).toBeNull();
    cleanup();
    // Every tracked website above the page: You lead on is 0 and opens nothing, and its choice says there's none.
    ranks = { ...RANKS, rows: RANKS.rows.slice(0, 2) };
    nav.search = nav.search.replace("ranks=outranked", "ranks=lead");
    render(<PagePage />);
    const again = within((await screen.findByText("Tracked websites on Google")).closest("section") as HTMLElement);
    expect(again.queryByRole("link", { name: /^You lead on/ })).toBeNull();
    expect(again.getByText("No keywords to show for this choice.")).toBeInTheDocument();
  });

  it("draws the tracked websites below the page too, and colours only the websites it draws", async () => {
    atPage();
    const { container } = render(<PagePage />);
    await screen.findByText("Tracked websites on Google");
    const fills = [...container.querySelectorAll("#ahead [data-rank-dot]")].map((dot) => dot.getAttribute("fill"));
    // rival-a and rival-b above, rival-c below, then yours, drawn last so it sits on top. Each website takes its colour
    // by its place in Visibility's list (a, c, b), so rival-c below the page is violet and rival-b teal.
    expect(fills.slice(0, 4)).toEqual(["#3b82f6", "#14b8a6", "#8b5cf6", "#f97316"]);
  });

  it("says when no tracked website is above the page, and isn't drawn for a company without Visibility", async () => {
    ranks = { ...RANKS, rows: [] };
    atPage();
    const { unmount } = render(<PagePage />);
    expect(await screen.findByText("This page ranks for 20 keywords. No tracked website is on Google for any of them.")).toBeInTheDocument();
    unmount();
    ranks = { state: "OFF" };
    render(<PagePage />);
    await screen.findByText("/mobile-app-developers/");
    expect(screen.queryByText("Tracked websites on Google")).toBeNull();
  });
});

describe("part 07's other states", () => {
  const atPage = () => {
    nav.pathname = "/app/insights/site_1/pages/page";
    nav.search = "key=%2Fmobile-app-developers";
  };

  it("says when its read failed, in its part alone, keeping its number", async () => {
    ranks = FAILS;
    atPage();
    const { container } = render(<PagePage />);
    expect(await screen.findByText("This didn't load. Try again in a moment.")).toBeInTheDocument();
    // The page's own boxes and parts stay: only part 07 failed.
    expect(screen.getByText("/mobile-app-developers/")).toBeInTheDocument();
    expect(container.querySelector("#ahead")?.textContent).toContain("Tracked websites on Google");
  });

  it("keeps its bar while it loads, so the parts after it keep their numbers", async () => {
    ranks = undefined;
    atPage();
    const { container } = render(<PagePage />);
    await screen.findByText("/mobile-app-developers/");
    expect(container.querySelector("#ahead")?.textContent).toContain("Tracked websites on Google");
  });

  it("says when Visibility hasn't checked the website yet, never that no keyword ranks", async () => {
    ranks = { ...RANKS, keywords: 0, read: 0, day: null, checked: false, rows: [] };
    atPage();
    render(<PagePage />);
    expect(await screen.findByText("Not checked yet")).toBeInTheDocument();
    expect(screen.getByText("Visibility hasn't checked ronins.example on Google yet. Any tracked website above this page will show after that first check.")).toBeInTheDocument();
  });

  it("says when only the most searched keywords were looked up", async () => {
    ranks = { ...RANKS, keywords: 300, read: 181 };
    atPage();
    render(<PagePage />);
    expect(await screen.findByText("These figures cover only the 181 most searched of the 300 keywords this page ranks for.")).toBeInTheDocument();
  });
});

describe("tracked websites Visibility hasn't checked yet", () => {
  it("names them under each chart, apart from those not on Google", async () => {
    const websites = [...RANKS.websites, { siteId: "site_d", host: "new-one.example", checked: false }, { siteId: "site_e", host: "new-two.example", checked: false }];
    ranks = { ...RANKS, websites };
    nav.pathname = "/app/insights/site_1/pages/page";
    nav.search = "key=%2Fmobile-app-developers";
    const { unmount } = render(<PagePage />);
    const said = "Visibility hasn't checked new-one.example and new-two.example on Google yet, so they have no positions to show.";
    expect(await screen.findByText(said)).toBeInTheDocument();
    unmount();
    keyword = { ...KEYWORD, websites };
    nav.pathname = "/app/insights/site_1/pages/keyword";
    nav.search = "keyword=app+designer+uk&key=%2Fmobile-app-developers";
    render(<KeywordPage />);
    expect(await screen.findByText(said)).toBeInTheDocument();
  });
});

describe("a keyword's page", () => {
  const atKeyword = () => {
    nav.pathname = "/app/insights/site_1/pages/keyword";
    nav.search = "keyword=app+designer+uk&key=%2Fmobile-app-developers&period=lastMonth&back=%2Fapp%2Finsights%2Fsite_1%2Fpages";
  };

  it("reads as the board: back to the page, four boxes, every website's dot and the page Google showed for each", async () => {
    atKeyword();
    const { container } = render(<KeywordPage />);
    await screen.findByText("Where each website ranks");
    await expectApprovedLook(container, "insights-page-tracked-ranks", "Keyword", "Insights → Pages → a page → a keyword");
    expect(container.querySelector('[data-part="back"]')).toHaveAttribute("href", "/app/insights/site_1/pages/page?key=%2Fmobile-app-developers&period=lastMonth&back=%2Fapp%2Finsights%2Fsite_1%2Fpages#ahead");
    expect(screen.getByText("Checked on 27 November 2026")).toBeInTheDocument();
    // Your 16th, rival-a's 1st, one website above you, 590 searches a month.
    expect(screen.getByRole("link", { name: /^Your position[\s\S]*16$/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^Top position[\s\S]*1$/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^Ahead of you[\s\S]*1$/ })).toBeInTheDocument();
    expect(screen.getByText("590")).toBeInTheDocument();
    // A website not on Google for it draws no dot and has no row.
    expect(container.querySelectorAll("[data-rank-dot]")).toHaveLength(3);
    const table = within(screen.getByRole("table"));
    expect(table.getAllByRole("row")).toHaveLength(4);
    // Your page opens its Insights page; a tracked website's opens its live page in a new tab ("Open their page").
    expect(table.getByRole("link", { name: "/mobile-app-developers/" }).getAttribute("href")).toContain("/app/insights/site_1/pages/page?key=%2Fmobile-app-developers");
    const theirs = table.getByRole("link", { name: "rival-a.example/apps/" });
    expect(theirs).toHaveAttribute("href", "https://rival-a.example/apps/");
    expect(theirs).toHaveAttribute("target", "_blank");
  });

  it("opens your page with the way back to the list this keyword was reached from", async () => {
    atKeyword();
    render(<KeywordPage />);
    const table = within(await screen.findByRole("table"));
    const href = table.getByRole("link", { name: "/mobile-app-developers/" }).getAttribute("href") ?? "";
    expect(new URLSearchParams(href.split("?")[1].split("#")[0]).get("back")).toBe("/app/insights/site_1/pages");
  });

  it("says when there's no keyword in its address, or its read failed", async () => {
    nav.pathname = "/app/insights/site_1/pages/keyword";
    nav.search = "key=%2Fmobile-app-developers";
    const { unmount } = render(<KeywordPage />);
    expect(await screen.findByText("No keyword was chosen. Pick a page in Pages, then a keyword under Tracked websites on Google.")).toBeInTheDocument();
    unmount();
    keyword = FAILS;
    atKeyword();
    render(<KeywordPage />);
    expect(await screen.findByText("This didn't load. Try again in a moment.")).toBeInTheDocument();
  });

  it("says when Visibility is off for the company", async () => {
    keyword = { state: "OFF" };
    atKeyword();
    render(<KeywordPage />);
    expect(await screen.findByText("Visibility is off for your company. So there are no positions to show.")).toBeInTheDocument();
  });

  it("hands the eye the keyword's figures, and its steps link only inside Insights", async () => {
    const askSees = vi.fn(async () => ({ key: "k", status: "RESEARCHING" }));
    vi.mocked(useMutation).mockImplementation((() => askSees) as never);
    atKeyword();
    render(<KeywordPage />);
    await screen.findByText("Where each website ranks");
    await openHakkenSees();
    await waitFor(() => expect(askSees).toHaveBeenCalled());
    const ask = (askSees.mock.calls[0] as unknown as [{ screen: string; data: Record<string, unknown>; links: Array<{ href: string }> }])[0];
    expect(ask.screen).toBe("insights.pageKeyword");
    // In the shape Visibility's keyword screen hands its eye, so the same rules read it.
    expect(ask.data).toMatchObject({ search: { name: "app designer uk", position: 16, volume: 590 }, websites: [{ name: "ronins.example", you: true, placeOnGoogle: 16 }, { name: "rival-a.example", placeOnGoogle: 1 }, { name: "rival-b.example", placeOnGoogle: 22 }, { name: "rival-c.example", you: false }] });
    for (const link of ask.links) expect(link.href).toMatch(/^\/app\/insights\//);
  });
});
