import { cleanup, renderWithProviders as render, screen, waitFor, within } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { useMutation, useQuery } from "convex/react";
import type { Id } from "@/convex/_generated/dataModel";

import { answerQueries } from "@/src/test/siteViewFixtures";
import { expectApprovedLook } from "@/src/test/lookOutline";
import { useScreenDay } from "@/src/test/realTime";
import { TopicsProvider } from "./_components/TopicsContext";
import { keywordHref, sitePageHref, sitePagesHref, subtopicHref, topicHref, topicPartHref, topicsHref, yourPageHref, yourPagesHref } from "./_components/topicHrefs";
import SubtopicPage from "./[siteId]/topics/[topicKey]/subtopics/[subtopicKey]/page";
import TopicKeywordsPage from "./[siteId]/topics/[topicKey]/keywords/page";
import TopicMissingPage from "./[siteId]/topics/[topicKey]/missing/page";
import TopicPagesPage from "./[siteId]/topics/[topicKey]/pages/page";
import TopicKeywordPage from "./[siteId]/topics/[topicKey]/keyword/page";
import TopicSitePage from "./[siteId]/topics/[topicKey]/page/page";
import YourPagesPage from "./[siteId]/topics/your-pages/page";
import YourPagePage from "./[siteId]/topics/your-pages/page/page";

/**
 * Topical Authority's detail screens hold to the Topics canvas Anthony signed off on 6 December 2026
 * (docs/plans/assets/insights-topics/, boards "subtopic", "subtopic2", "subtopic3", "keys", "missing", "pages",
 * "keyword", "page", "yourpages" and "yourpage"): each, rendered with a small topic build in English, reads as the
 * outline saved beside its board, says the board's words from the saved figures, and opens every name's detail.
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
  websiteId: `w${at}`, host: HOSTS[at], ranked: count, top10: count, best: count ? 1 : null, page: count ? "/apps/" : null, pages: count, traffic: 0,
}));
const TOPIC_ROW = {
  key: TOPIC, name: "App development", groupKey: "apps", inBusiness: true, from: "PAGES" as const, keywords: 6, volume: 2_250,
  sites: figures([2, 4, 4]), missing: 4, missingVolume: 1_250, links: [], measured: true,
};
const HOME = {
  host: "ronins.co.uk",
  build: BUILD,
  topics: [TOPIC_ROW],
  groups: [{ key: "apps", name: "Apps", topics: 1, pages: [1, 2, 2] }],
  pages: [1, 2, 2],  waiting: { hosts: [], day: null, cut: [] },
};

const place = (site: number, position: number, page: string) => ({ site, position, page });
/** The topic's keywords, most searched first, as `topicKeywordRows` sends them. */
const ROWS = [
  { keyword: "web app development", volume: 900, subtopicKey: "web-apps", places: [place(0, 5, "/web-application-development/"), place(1, 8, "/"), place(2, 1, "/web-app-development/")], sc: { shown: 1_200, position: 6.4, page: "/web-application-development/" } },
  { keyword: "flutter app", volume: 500, subtopicKey: "flutter", places: [place(1, 3, "/flutter-app-development/")], sc: null },
  { keyword: "web app agency", volume: 300, subtopicKey: "web-apps", places: [place(2, 2, "/web-app-development/")], sc: null },
  { keyword: "flutter developer", volume: 250, subtopicKey: "flutter", places: [place(1, 7, "/flutter-app-development/"), place(2, 12, "/flutter/")], sc: null },
  { keyword: "app developers manchester", volume: 200, subtopicKey: "other-cities", places: [place(1, 4, "/app-developers-manchester/")], sc: null },
  { keyword: "web application developers", volume: 100, subtopicKey: "web-apps", places: [place(0, 2, "/web-application-development/"), place(2, 4, "/web-app-development/")], sc: null },
];

const subtopic = (key: string, mapId: string, name: string, kind: "OWN" | "NEW" | "LEAVE", path: string | undefined, questions: string[]) => ({
  key, mapId, name, target: name.toLowerCase(), keywords: ROWS.filter((row) => row.subtopicKey === key).length, volume: 0, questions, wants: null,
  page: path ? { kind, path } : { kind }, why: null,
});

const DETAIL = {
  host: "ronins.co.uk",
  build: BUILD,
  topic: TOPIC_ROW,
  group: { key: "apps", name: "Apps" },
  searchConsole: { from: "2026-09-05", to: "2026-12-04" },
  crawledOn: "2026-12-02",
  mainPage: "/mobile-app-developers/",
  mapFailed: null,
  subtopics: [
    subtopic("web-apps", "s1", "Web app development", "OWN", "/web-application-development/", ["What is a web app?", "How much does a web app cost?"]),
    subtopic("flutter", "s2", "Flutter app development", "NEW", "/flutter-app-development/", ["Is Flutter better than React?"]),
    subtopic("other-cities", "s3", "App developers in other UK cities", "LEAVE", undefined, []),
  ],
  parts: [{
    websiteId: "w0", host: "ronins.co.uk", coverage: [1, 2], keywords: [2, 6], proof: [0, 1], fresh: [0, 1], ai: [1, 3], mainPage: null,
    pages: ["https://ronins.co.uk/web-application-development/", "https://ronins.co.uk/mobile-app-developers/", "https://ronins.co.uk/ux-design-agency/"],
    links: [
      { from: "https://ronins.co.uk/mobile-app-developers/", to: "https://ronins.co.uk/web-application-development/", words: "Web Application Development" },
      { from: "https://ronins.co.uk/ux-design-agency/", to: "https://ronins.co.uk/web-application-development", words: "web apps" },
      { from: "https://ronins.co.uk/web-application-development/", to: "https://ronins.co.uk/ux-design-agency/", words: "UX design" },
    ],
  }],
  plan: [
    { id: "p1", path: "/web-application-development/", kind: "OWN" as const, subtopics: ["s1"], keywords: [0, 2, 5], priority: "HIGH" as const, theirs: { host: "lightflows.co.uk", page: "/web-app-development/" } },
    { id: "p2", path: "/flutter-app-development/", kind: "NEW" as const, subtopics: ["s2"], keywords: [1, 3], priority: "MEDIUM" as const, theirs: { host: "chilliapple.co.uk", page: "/flutter-app-development/" } },
  ],
  advice: null,
  adviceFaults: 0,
  adviceFailed: null,
  carriedFrom: null,
  briefsWriting: [] as string[],
  briefs: [
    { for: "p1", path: "/web-application-development/", steps: [
      { title: "Add the parts the top pages have", paragraphs: ["lightflows.co.uk/web-app-development/ has a part on support after launch.", "Link to it from /mobile-app-developers/ in its words."] },
      { title: "Show a web app you built", paragraphs: ["Show a figure from the client."] },
    ] },
    { for: "p2", path: "/flutter-app-development/", steps: [{ title: "Make the page at /flutter-app-development/", paragraphs: ["Only make it if you build Flutter apps."] }] },
    { for: "s3", path: null, steps: [{ title: "Don't make a page for now", paragraphs: ["Only make a city page if you have an office there."] }] },
  ],
};

const LINES = {
  from: "2025-12",
  to: "2026-11",
  lines: [
    { site: 0, points: [{ month: "2026-09", lastDay: "2026-09-29", position: 7 }, { month: "2026-11", lastDay: "2026-11-27", position: 5 }] },
    { site: 1, points: [] },
    { site: 2, points: [{ month: "2026-10", lastDay: "2026-10-12", position: 2 }, { month: "2026-11", lastDay: "2026-11-27", position: 1 }] },
  ],
};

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
  subtopics: [{ topicKey: TOPIC, key: "web-apps", name: "Web app development" }],
  pageFor: { topicKey: TOPIC, key: "web-apps", name: "Web app development" },
  mainTopic: APP,
  audit: { day: "2026-12-02", words: 1_800, depth: 1, linksIn: 25 },
};

const ANSWERS = {
  "topicScreens:topicsHome": HOME,
  "topicScreens:topicDetail": DETAIL,
  "topicScreens:topicKeywordRows": ROWS,
  "topicPageScreens:topicKeywordShares": [{ keyword: "web app development", top: "/web-application-development/", next: "/hub/what-is-a-web-application/" }],
  "topicPageScreens:subtopicOverviews": { checked: 3, shown: 2, quoting: 1 },
  "topicPageScreens:topicKeywordLines": LINES,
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

describe("A subtopic's brief, as drawn on 6 December 2026", () => {
  it("briefs a page of yours to add to, every page it names opening that page", async () => {
    at(`/${TOPIC}/subtopics/web-apps`, "", { topicKey: TOPIC, subtopicKey: "web-apps" });
    const { container } = renderPage(<SubtopicPage />);
    await screen.findByText("Who covers it");
    await expectApprovedLook(container, PLAN, "subtopic", "Insights → Topical Authority → a subtopic's brief, a page of yours");

    expect(screen.getByRole("heading", { name: "Web app development" })).toBeInTheDocument();
    expect(screen.getByText("The brief for /web-application-development/, and the keywords it should target.")).toBeInTheDocument();
    expect(screen.getByText("High priority")).toBeInTheDocument();
    // The day the places were checked, never the day the build finished (8 December 2026).
    expect(screen.getByText("Last checked 27 November")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "App development" })).toHaveAttribute("href", topicHref(SITE, TOPIC));

    expect(figure("Keywords on page one")).toHaveTextContent("2 of 3");
    expect(figure("Google's questions")).toHaveAttribute("href", topicPartHref(SITE, TOPIC, "questions"));
    expect(figure("Google's questions")).toHaveTextContent("2");
    // Two of your pages link to it in their words; its link to itself and the menu aren't counted.
    expect(figure("Your pages linking to it")).toHaveTextContent("2");
    expect(figure("Your pages linking to it")).toHaveAttribute("href", topicPartHref(SITE, TOPIC, "links"));
    expect(figure("AI Overviews quoting you")).toHaveTextContent("1 of 2");
    expect(figure("AI Overviews quoting you")).toHaveAttribute("href", topicPartHref(SITE, TOPIC, "ai-overviews"));

    // The first step is open, and each page it names opens that page.
    expect(screen.getByRole("link", { name: "lightflows.co.uk/web-app-development/" })).toHaveAttribute("href", sitePageHref(SITE, TOPIC, "lightflows.co.uk", "/web-app-development/"));
    expect(screen.getByRole("link", { name: "/mobile-app-developers/" })).toHaveAttribute("href", sitePageHref(SITE, TOPIC, "ronins.co.uk", "/mobile-app-developers/"));
    expect(screen.getByRole("button", { name: /Show a web app you built/ })).toHaveAttribute("aria-expanded", "false");

    const table = screen.getByRole("table");
    expect(within(table).getByRole("link", { name: "web app agency" })).toHaveAttribute("href", keywordHref(SITE, TOPIC, "web app agency"));
    expect(within(table).getByText("Add it")).toBeInTheDocument();
    expect(within(table).getByText("Keep it")).toBeInTheDocument();
    expect(within(table).getByText("Lift it")).toBeInTheDocument();
    expect(within(table).queryByText("flutter app")).toBeNull();
  });

  it("briefs a new page", async () => {
    at(`/${TOPIC}/subtopics/flutter`, "", { topicKey: TOPIC, subtopicKey: "flutter" });
    const { container } = renderPage(<SubtopicPage />);
    await screen.findByText("Who covers it");
    await expectApprovedLook(container, PLAN, "subtopic2", "Insights → Topical Authority → a subtopic's brief, a new page");

    expect(screen.getByText("The brief for a new page at /flutter-app-development/, and the keywords it should target.")).toBeInTheDocument();
    expect(screen.getByText("Medium priority")).toBeInTheDocument();
    expect(figure("Keywords on page one")).toHaveTextContent("0 of 2");
    expect(figure("Your pages linking to it")).toHaveTextContent("None yet");
    expect(screen.getByText("Only make it if you build Flutter apps.")).toBeInTheDocument();
  });

  it("says why a subtopic left out has no page for now", async () => {
    at(`/${TOPIC}/subtopics/other-cities`, "", { topicKey: TOPIC, subtopicKey: "other-cities" });
    const { container } = renderPage(<SubtopicPage />);
    await screen.findByText("Who covers it");
    await expectApprovedLook(container, PLAN, "subtopic3", "Insights → Topical Authority → a subtopic left out");

    expect(screen.getByText("Why it has no page for now, and its keywords.")).toBeInTheDocument();
    expect(screen.getByText("No page for now")).toBeInTheDocument();
    expect(screen.getByText("Last checked 27 November")).toBeInTheDocument();
    expect(screen.queryByText("Keywords on page one")).toBeNull();
    expect(screen.getByText("Only make a city page if you have an office there.")).toBeInTheDocument();
    const table = screen.getByRole("table");
    expect(within(table).getByRole("link", { name: "/app-developers-manchester/" })).toHaveAttribute("href", sitePageHref(SITE, TOPIC, "chilliapple.co.uk", "/app-developers-manchester/"));
  });

  it("asks for a brief not written yet as the page opens, and says it's being written (9 December 2026)", async () => {
    at(`/${TOPIC}/subtopics/web-apps`, "", { topicKey: TOPIC, subtopicKey: "web-apps" });
    const askBrief = vi.fn(async () => "ASKED");
    vi.mocked(useMutation).mockReturnValue(askBrief as never);
    const advice = { stand: ["Where it stands."], steps: [], pages: [] };
    answer({ "topicScreens:topicDetail": { ...DETAIL, advice, briefs: [], briefsWriting: ["p1"] } });
    renderPage(<SubtopicPage />);
    expect(await screen.findByText("Writing this brief")).toBeInTheDocument();
    expect(screen.getByText("It takes about a minute. It shows here once it's ready.")).toBeInTheDocument();
    await waitFor(() => expect(askBrief).toHaveBeenCalledWith({ siteId: SITE, topicKey: TOPIC, briefId: "p1" }));
  });

  it("says when a subtopic has no brief, isn't in the topic or the topic isn't measured", async () => {
    at(`/${TOPIC}/subtopics/web-apps`, "", { topicKey: TOPIC, subtopicKey: "web-apps" });
    answer({ "topicScreens:topicDetail": { ...DETAIL, briefs: [] } });
    const first = renderPage(<SubtopicPage />);
    expect(await screen.findByText("No brief at the last check")).toBeInTheDocument();
    expect(screen.getByText("The keywords for Web app development are in the table below.")).toBeInTheDocument();
    expect(screen.getByRole("table")).toBeInTheDocument();
    first.unmount();

    at(`/${TOPIC}/subtopics/gone`, "", { topicKey: TOPIC, subtopicKey: "gone" });
    answer();
    const second = renderPage(<SubtopicPage />);
    expect(await screen.findByText("Subtopic not found")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "App development" })).toHaveAttribute("href", topicHref(SITE, TOPIC));
    second.unmount();

    answer({ "topicScreens:topicDetail": { ...DETAIL, topic: { ...TOPIC_ROW, measured: false }, subtopics: [], plan: [], briefs: [] } });
    renderPage(<SubtopicPage />);
    expect(await screen.findByText("Left out of the full check")).toBeInTheDocument();
  });
});

describe("A topic's keywords, as drawn on 6 December 2026", () => {
  it("lists the keywords you rank for beside the tracked website ranking for most of them", async () => {
    at(`/${TOPIC}/keywords`, "", { topicKey: TOPIC });
    const { container } = renderPage(<TopicKeywordsPage />);
    await screen.findByText("Your places and lightflows.co.uk's");
    await expectApprovedLook(container, PLAN, "keys", "Insights → Topical Authority → Keywords you rank for");

    expect(screen.getByRole("heading", { name: "Keywords you rank for in App development" })).toBeInTheDocument();
    expect(screen.getByText("How many of these keywords you and lightflows.co.uk have in each place on Google. It ranks for more of them than any other tracked website.")).toBeInTheDocument();
    expect(screen.getByText("Most searched first. Near misses and pages that compete come from Search Console, 5 September to 4 December. Click a keyword to see who ranks for it.")).toBeInTheDocument();
    const table = screen.getByRole("table");
    expect(within(table).getByRole("link", { name: "web app development" })).toHaveAttribute("href", keywordHref(SITE, TOPIC, "web app development"));
    expect(within(table).getAllByRole("link", { name: "lightflows.co.uk" })[0]).toHaveAttribute("href", sitePageHref(SITE, TOPIC, "lightflows.co.uk", "/web-app-development/"));
    expect(within(table).getAllByRole("link", { name: "Web app development" })[0]).toHaveAttribute("href", subtopicHref(SITE, TOPIC, "web-apps"));
    expect(within(table).queryByText("flutter app")).toBeNull();
  });

  it("lists the keywords you're missing", async () => {
    at(`/${TOPIC}/missing`, "", { topicKey: TOPIC });
    const { container } = renderPage(<TopicMissingPage />);
    await screen.findByText("Your places and chilliapple.co.uk's");
    await expectApprovedLook(container, PLAN, "missing", "Insights → Topical Authority → Keywords you're missing");

    expect(screen.getByRole("heading", { name: "Keywords you're missing in App development" })).toBeInTheDocument();
    expect(screen.getByText("Keywords a tracked website ranks for and you don't.")).toBeInTheDocument();
    const table = screen.getByRole("table");
    expect(within(table).getByRole("link", { name: "flutter app" })).toBeInTheDocument();
    expect(within(table).queryByText("web app development")).toBeNull();
  });

  it("says when the topic isn't in the newest check", async () => {
    at("/gone/keywords", "", { topicKey: "gone" });
    answer({ "topicScreens:topicDetail": null, "topicScreens:topicKeywordRows": [], "topicPageScreens:topicKeywordShares": [] });
    renderPage(<TopicKeywordsPage />);
    expect(await screen.findByText("Topic not found")).toBeInTheDocument();
  });
});

describe("Pages in a topic, as drawn on 6 December 2026", () => {
  it("counts each website's pages and lists them, home pages too (8 December 2026: \"home in\")", async () => {
    at(`/${TOPIC}/pages`, "", { topicKey: TOPIC });
    const { container } = renderPage(<TopicPagesPage />);
    await screen.findByText("Pages each website has in it");
    await expectApprovedLook(container, PLAN, "pages", "Insights → Topical Authority → Pages in a topic");

    expect(screen.getByRole("heading", { name: "Pages in App development" })).toBeInTheDocument();
    const table = screen.getByRole("table");
    expect(within(table).getByRole("link", { name: "lightflows.co.uk/web-app-development/" })).toHaveAttribute("href", sitePageHref(SITE, TOPIC, "lightflows.co.uk", "/web-app-development/"));
    expect(within(table).getByRole("link", { name: "ronins.co.uk/web-application-development/" })).toHaveAttribute("href", sitePageHref(SITE, TOPIC, "ronins.co.uk", "/web-application-development/"));
    expect(within(table).getByRole("link", { name: "chilliapple.co.uk/" })).toHaveAttribute("href", sitePageHref(SITE, TOPIC, "chilliapple.co.uk", "/"));
  });

  it("ticks one website alone when its link opens the page", async () => {
    at(`/${TOPIC}/pages`, "site=lightflows.co.uk", { topicKey: TOPIC });
    renderPage(<TopicPagesPage />);
    const table = await screen.findByRole("table");
    expect(within(table).getByRole("link", { name: "lightflows.co.uk/web-app-development/" })).toBeInTheDocument();
    expect(within(table).queryByRole("link", { name: "ronins.co.uk/web-application-development/" })).toBeNull();
  });
});

describe("A keyword, as drawn on 6 December 2026", () => {
  it("shows where each website stands and has stood at each check", async () => {
    at(`/${TOPIC}/keyword`, "k=web+app+development", { topicKey: TOPIC });
    const { container } = renderPage(<TopicKeywordPage />);
    await screen.findByText("Place over time");
    await expectApprovedLook(container, PLAN, "keyword", "Insights → Topical Authority → a keyword");

    expect(screen.getByRole("heading", { name: "web app development" })).toBeInTheDocument();
    expect(figure("Your place")).toHaveTextContent("5");
    expect(screen.getByText("lightflows.co.uk is 1st")).toBeInTheDocument();
    expect(figure("Searches a month")).toHaveAttribute("href", topicPartHref(SITE, TOPIC, "keywords"));
    expect(figure("In Search Console")).toHaveTextContent("6th");
    expect(figure("In Search Console")).toHaveAttribute("href", sitePageHref(SITE, TOPIC, "ronins.co.uk", "/web-application-development/"));
    expect(screen.getByText("Average, 5 September to 4 December")).toBeInTheDocument();
    expect(figure("Subtopic")).toHaveAttribute("href", subtopicHref(SITE, TOPIC, "web-apps"));
    expect(screen.getByText("You rank for 2 of its 3 keywords")).toBeInTheDocument();
    expect(screen.getByText(/The checks began in September\./)).toBeInTheDocument();

    const table = screen.getByRole("table");
    // A home page is the page Google showed, so it's named, not called "Not ranking".
    expect(within(table).getByRole("link", { name: "/" })).toHaveAttribute("href", sitePageHref(SITE, TOPIC, "chilliapple.co.uk", "/"));
    expect(within(table).getByRole("link", { name: "ronins.co.uk (you)" })).toHaveAttribute("href", sitePagesHref(SITE, TOPIC, "ronins.co.uk"));
  });

  it("says when the keyword isn't in the topic", async () => {
    at(`/${TOPIC}/keyword`, "k=cheap+flights", { topicKey: TOPIC });
    renderPage(<TopicKeywordPage />);
    expect(await screen.findByText("Keyword not found")).toBeInTheDocument();
  });
});

describe("A website's page in a topic, as drawn on 6 December 2026", () => {
  it("shows a tracked website's page and where you rank for its keywords", async () => {
    at(`/${TOPIC}/page`, "host=lightflows.co.uk&path=%2Fweb-app-development%2F", { topicKey: TOPIC });
    const { container } = renderPage(<TopicSitePage />);
    await screen.findByText("Its places and yours");
    await expectApprovedLook(container, PLAN, "page", "Insights → Topical Authority → a tracked website's page");

    expect(screen.getByRole("heading", { name: "lightflows.co.uk/web-app-development/" })).toBeInTheDocument();
    expect(figure("Keywords it ranks for")).toHaveTextContent("3");
    expect(screen.getByText("You rank for 2 of them")).toBeInTheDocument();
    expect(screen.getByText("Of the 3 in App development")).toBeInTheDocument();
    expect(screen.getByText("You're first for none of its 3")).toBeInTheDocument();
    expect(figure("Your page")).toHaveAttribute("href", sitePageHref(SITE, TOPIC, "ronins.co.uk", "/web-application-development/"));
    const table = screen.getByRole("table");
    expect(within(table).getByRole("link", { name: "web app agency" })).toHaveAttribute("href", keywordHref(SITE, TOPIC, "web app agency"));
  });

  it("opens your own page as your page, back to the topic", async () => {
    at(`/${TOPIC}/page`, "host=ronins.co.uk&path=%2Fweb-application-development%2F", { topicKey: TOPIC });
    renderPage(<TopicSitePage />);
    expect(await screen.findByText("Its places and the tracked websites' best")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "App development" })).toHaveAttribute("href", topicHref(SITE, TOPIC));
  });

  it("says when the page ranks for none of the topic's keywords", async () => {
    at(`/${TOPIC}/page`, "host=lightflows.co.uk&path=%2Fgone%2F", { topicKey: TOPIC });
    renderPage(<TopicSitePage />);
    expect(await screen.findByText("Page not found")).toBeInTheDocument();
  });
});

describe("Your pages, as drawn on 6 December 2026", () => {
  it("lists every page of yours that ranks or that the site audit found, with the topic each ranks in most", async () => {
    at("/your-pages");
    const { container } = renderPage(<YourPagesPage />);
    await screen.findByText("How far each page is from your home page");
    await expectApprovedLook(container, PLAN, "yourpages", "Insights → Topical Authority → Your pages");

    expect(screen.getByRole("link", { name: "Topics" })).toHaveAttribute("href", topicsHref(SITE));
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
    expect(within(table).getAllByRole("link", { name: "App development" })[0]).toHaveAttribute("href", topicHref(SITE, TOPIC));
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
    expect(screen.getByText("Your page for web app development. See every keyword it ranks for, its length and the links to it from your other pages.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Your pages" })).toHaveAttribute("href", yourPagesHref(SITE));
    expect(figure("Keywords it ranks for")).toHaveTextContent("2");
    expect(screen.getByText("In the top three for 1")).toBeInTheDocument();
    expect(figure("Words")).toHaveTextContent("1,800");
    expect(screen.getByText("Your home page links to it")).toBeInTheDocument();
    expect(figure("Links in")).toHaveTextContent("25");
    const table = screen.getByRole("table");
    expect(within(table).getByRole("link", { name: "web app development" })).toHaveAttribute("href", keywordHref(SITE, TOPIC, "web app development"));
    expect(within(table).getAllByRole("link", { name: "Web app development" })[0]).toHaveAttribute("href", subtopicHref(SITE, TOPIC, "web-apps"));
  });

  it("says when the page isn't in the audit and ranks for nothing", async () => {
    at("/your-pages/page", "path=%2Fgone%2F");
    answer({ "topicPageScreens:yourTopicPage": { ...YOUR_PAGE, page: "/gone/", rows: [], pageFor: null, mainTopic: null, audit: null } });
    renderPage(<YourPagePage />);
    expect(await screen.findByText("Page not found")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Your pages" })).toHaveAttribute("href", yourPagesHref(SITE));
  });
});
