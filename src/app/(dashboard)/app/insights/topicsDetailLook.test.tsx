import { cleanup, renderWithProviders as render, screen, within } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { useQuery } from "convex/react";
import type { Id } from "@/convex/_generated/dataModel";

import { answerQueries } from "@/src/test/siteViewFixtures";
import { expectApprovedLook } from "@/src/test/lookOutline";
import { useScreenDay } from "@/src/test/realTime";
import { TopicsProvider } from "./_components/TopicsContext";
import { groupSitePageHref, topicsHref, yourPageHref, yourPagesHref } from "./_components/topicHrefs";
import YourPagesPage from "./[siteId]/topics/your-pages/page";
import YourPagePage from "./[siteId]/topics/your-pages/page/page";

/**
 * Your pages and your page hold to the Topics canvas Anthony signed off on 6 December 2026
 * (docs/plans/assets/insights-topics/, boards "yourpages" and "yourpage"). A topic's pages and a keyword's went on 9
 * December 2026 (Anthony: "remove the detail pages for the sub topics down"), so a topic's or a keyword's name is plain
 * words, and a tracked website's page opens inside its group. Each, rendered with a small topic build in English, reads
 * as the outline saved beside its board and says the board's words from the saved figures.
 */

const nav = vi.hoisted(() => ({
  pathname: "/app/insights/site_1/topics",
  search: "",
  params: { siteId: "site_1" } as Record<string, string>,
}));

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => nav.params,
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));

const PLAN = "insights-topics";
const SITE = "site_1";
const TOPIC = "app-development";
const HOSTS = ["ronins.co.uk", "chilliapple.co.uk", "lightflows.co.uk"];
const BUILD = {
  buildId: "build_1", month: "2026-11", rankedOn: "2026-11-27", finishedAt: Date.parse("2026-12-01T05:00:00Z"),
  sites: HOSTS.map((host, at) => ({ websiteId: `w${at}`, host })),
};

/** A website's figures in a topic, in the build's order of websites. */
const figures = (ranked: [number, number, number]) => ranked.map((count, at) => ({
  websiteId: `w${at}`, host: HOSTS[at], ranked: count, top10: count, top3: count, best: count ? 1 : null, page: count ? "/apps/" : null, pages: count, traffic: 0,
}));
const TOPIC_ROW = {
  key: TOPIC, name: "App development", groupKey: "apps", inBusiness: true, from: "PAGES" as const, keywords: 6, volume: 2_250,
  sites: figures([2, 4, 4]), missing: 4, missingVolume: 1_250, links: [],
};
const HOME = {
  host: "ronins.co.uk",
  build: BUILD,
  topics: [TOPIC_ROW],
  groups: [{ key: "apps", name: "Apps", topics: 1, pages: [1, 2, 2] }],
  pages: [1, 2, 2],  waiting: { hosts: [], day: null, cut: [] },
};

const place = (site: number, position: number, page: string) => ({ site, position, page });
/** The topic's keywords, most searched first, with each website's place. */
const ROWS = [
  { keyword: "web app development", volume: 900, places: [place(0, 5, "/web-application-development/"), place(1, 8, "/"), place(2, 1, "/web-app-development/")], sc: { shown: 1_200, position: 6.4, page: "/web-application-development/" } },
  { keyword: "flutter app", volume: 500, places: [place(1, 3, "/flutter-app-development/")], sc: null },
  { keyword: "web app agency", volume: 300, places: [place(2, 2, "/web-app-development/")], sc: null },
  { keyword: "flutter developer", volume: 250, places: [place(1, 7, "/flutter-app-development/"), place(2, 12, "/flutter/")], sc: null },
  { keyword: "app developers manchester", volume: 200, places: [place(1, 4, "/app-developers-manchester/")], sc: null },
  { keyword: "web application developers", volume: 100, places: [place(0, 2, "/web-application-development/"), place(2, 4, "/web-app-development/")], sc: null },
];

const APP = { key: TOPIC, name: "App development" };
const YOUR_PAGES = {
  host: "ronins.co.uk",
  auditDay: "2026-12-02",
  auditFound: 6,
  pages: [
    { page: "/", keywords: 3, best: 4, topics: 1, topic: APP, words: 900, depth: 0, linksIn: 40 },
    { page: "/web-application-development/", keywords: 2, best: 2, topics: 1, topic: APP, words: 1_800, depth: 1, linksIn: 25 },
    { page: "/about/", keywords: 0, best: null, topics: 0, topic: null, words: 400, depth: 1, linksIn: 30 },
    { page: "/hub/what-is-a-web-application/", keywords: 0, best: null, topics: 0, topic: null, words: 1_200, depth: 3, linksIn: 1 },
    { page: "/old-page/", keywords: 1, best: 9, topics: 1, topic: APP, words: null, depth: null, linksIn: null },
  ],
};
const YOUR_PAGE = {
  host: "ronins.co.uk",
  page: "/web-application-development/",
  rows: ROWS.filter((row) => row.places.some((at) => at.site === 0)).map(({ sc: _sc, ...row }) => ({ ...row, topicKey: TOPIC })),
  topics: [APP],
  mainTopic: APP,
  audit: { day: "2026-12-02", words: 1_800, depth: 1, linksIn: 25 },
};

const ANSWERS = {
  "topicScreens:topicsHome": HOME,
  "topicPageScreens:yourTopicPages": YOUR_PAGES,
  "topicPageScreens:yourTopicPage": YOUR_PAGE,
};

function answer(overrides: Record<string, unknown> = {}) {
  vi.mocked(useQuery).mockImplementation(answerQueries({ ...ANSWERS, ...overrides }));
}

function at(path: string, search = "", params: Record<string, string> = {}) {
  nav.pathname = `/app/insights/${SITE}/topics${path}`;
  nav.search = search;
  nav.params = { siteId: SITE, ...params };
}

/** A page inside the section's model, as its layout wraps it: the frame and the eye round it are the layout's own. */
function renderPage(page: React.ReactElement) {
  return render(<TopicsProvider siteId={SITE as Id<"companyWebsites">}>{page}</TopicsProvider>);
}

/** A figure box's link, by its label. */
const figure = (label: string) => screen.getByRole("link", { name: new RegExp(`^${label} →`) });

let wide: MockInstance | null = null;

beforeEach(() => {
  useScreenDay("2026-12-06");
  vi.mocked(useQuery).mockReset();
  // The charts draw in real pixels at their measured width: give them a laptop's.
  wide = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ width: 1_200, height: 0, top: 0, left: 0, right: 1_200, bottom: 0, x: 0, y: 0, toJSON: () => ({}) });
  answer();
});
afterEach(() => {
  cleanup();
  wide?.mockRestore();
  vi.useRealTimers();
});

describe("Your pages, as drawn on 6 December 2026", () => {
  it("lists every page of yours that ranks or that the site audit found, with the topic each ranks in most", async () => {
    at("/your-pages");
    const { container } = renderPage(<YourPagesPage />);
    await screen.findByText("How far each page is from your home page");
    await expectApprovedLook(container, PLAN, "yourpages", "Insights → Topical Authority → Your pages");

    expect(screen.getByRole("link", { name: "Topics Compared" })).toHaveAttribute("href", topicsHref(SITE));
    expect(figure("Pages that open")).toHaveTextContent("4");
    expect(screen.getByText("Out of 6 pages the site audit found on 2 December")).toBeInTheDocument();
    // The home page ranks in a topic like any page (8 December 2026: "home in").
    expect(figure("Pages that rank in a topic")).toHaveTextContent("3");
    expect(screen.getByText("In 1 topic")).toBeInTheDocument();
    expect(figure("Pages that rank in none")).toHaveTextContent("2");
    expect(figure("3 clicks or more from home")).toHaveTextContent("1");
    // Each box opens the table narrowed to what it counts.
    expect(figure("Pages that open")).toHaveAttribute("href", `${yourPagesHref(SITE)}?reach=near,deep#pages`);
    expect(figure("Pages that rank in a topic")).toHaveAttribute("href", `${yourPagesHref(SITE)}?show=ranks#pages`);
    expect(figure("Pages that rank in none")).toHaveAttribute("href", `${yourPagesHref(SITE)}?show=none#pages`);
    expect(figure("3 clicks or more from home")).toHaveAttribute("href", `${yourPagesHref(SITE)}?reach=deep#pages`);
    const table = screen.getByRole("table");
    expect(within(table).getByRole("link", { name: "/" })).toHaveAttribute("href", yourPageHref(SITE, "/"));
    expect(within(table).getByRole("link", { name: "/web-application-development/" })).toHaveAttribute("href", yourPageHref(SITE, "/web-application-development/"));
    // A topic has no page of its own: its name is plain words.
    expect(within(table).getAllByText("App development")[0]).toBeInTheDocument();
    expect(within(table).queryByRole("link", { name: "App development" })).toBeNull();
  });

  it("opens narrowed to the pages a box counts", async () => {
    at("/your-pages", "show=none");
    const { unmount } = renderPage(<YourPagesPage />);
    const table = await screen.findByRole("table");
    expect(within(table).getAllByRole("link").map((link) => link.textContent)).toEqual(["/about/", "/hub/what-is-a-web-application/"]);
    unmount();
    at("/your-pages", "reach=deep");
    renderPage(<YourPagesPage />);
    const deep = await screen.findByRole("table");
    expect(within(deep).getAllByRole("link").map((link) => link.textContent)).toEqual(["/hub/what-is-a-web-application/"]);
  });

  it("opens \"Pages that open\" on the pages the site audit found, as many as the box says", async () => {
    at("/your-pages", "reach=near,deep");
    renderPage(<YourPagesPage />);
    const table = await screen.findByRole("table");
    const pages = within(table).getAllByRole("link").map((link) => link.textContent).filter((name) => name?.startsWith("/"));
    // The box says 4 (the test above): the 4 pages in the audit that open, the 2 it never reached left out.
    expect(pages).toHaveLength(4);
  });

  it("says when there's no topic build yet", async () => {
    at("/your-pages");
    answer({ "topicScreens:topicsHome": { host: "ronins.co.uk", build: null, topics: [], groups: [], pages: [], waiting: { hosts: [], day: null, cut: [] } }, "topicPageScreens:yourTopicPages": null });
    renderPage(<YourPagesPage />);
    expect(await screen.findByText("No topics yet")).toBeInTheDocument();
  });
});

describe("Your page, as drawn on 6 December 2026", () => {
  it("shows every keyword it ranks for, its length and the links to it", async () => {
    at("/your-pages/page", "path=%2Fweb-application-development%2F");
    const { container } = renderPage(<YourPagePage />);
    await screen.findByText("Its places and the tracked websites' best");
    await expectApprovedLook(container, PLAN, "yourpage", "Insights → Topical Authority → your page");

    expect(screen.getByRole("heading", { name: "ronins.co.uk/web-application-development/" })).toBeInTheDocument();
    expect(screen.getByText("Your page in App development. See every keyword it ranks for, its length and the links to it from your other pages.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Your pages" })).toHaveAttribute("href", yourPagesHref(SITE));
    expect(figure("Keywords it ranks for")).toHaveTextContent("2");
    expect(screen.getByText("In the top three for 1")).toBeInTheDocument();
    expect(figure("Words")).toHaveTextContent("1,800");
    expect(screen.getByText("Your home page links to it")).toBeInTheDocument();
    expect(figure("Links in")).toHaveTextContent("25");
    const table = screen.getByRole("table");
    // A keyword is plain words, and the tracked website in the best place opens its page inside the topic's group.
    expect(within(table).getByText("web app development")).toBeInTheDocument();
    expect(within(table).queryByRole("link", { name: "web app development" })).toBeNull();
    expect(within(table).getAllByRole("link", { name: "lightflows.co.uk" })[0]).toHaveAttribute("href", groupSitePageHref(SITE, "apps", "lightflows.co.uk", "/web-app-development/"));
  });

  it("says when the page isn't in the audit and ranks for nothing", async () => {
    at("/your-pages/page", "path=%2Fgone%2F");
    answer({ "topicPageScreens:yourTopicPage": { ...YOUR_PAGE, page: "/gone/", rows: [], mainTopic: null, audit: null } });
    renderPage(<YourPagePage />);
    expect(await screen.findByText("Page not found")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Your pages" })).toHaveAttribute("href", yourPagesHref(SITE));
  });
});
