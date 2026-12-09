import { cleanup, fireEvent, renderWithProviders as render, screen, within } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useQuery } from "convex/react";

import { answerQueries, convexPath } from "@/src/test/siteViewFixtures";
import { expectApprovedLook } from "@/src/test/lookOutline";
import TopicsLayout from "./[siteId]/topics/layout";
import TopicPage from "./[siteId]/topics/[topicKey]/page";
import TopicLinksPage from "./[siteId]/topics/[topicKey]/links/page";
import TopicQuestionsPage from "./[siteId]/topics/[topicKey]/questions/page";
import TopicAiOverviewsPage from "./[siteId]/topics/[topicKey]/ai-overviews/page";
import TopicSubtopicsPage from "./[siteId]/topics/[topicKey]/subtopics/page";
import { keywordHref, sitePageHref, sitePagesHref, subtopicHref, topicPartHref } from "./_components/topicHrefs";
import { linkRows, partShare, planRows, splitAddresses, subtopicCover, type TopicDetail } from "./_components/topic/topicPageData";

/**
 * A measured topic's four boards in Topical Authority hold to the Topics canvas Anthony signed off on 6 December 2026
 * (`docs/plans/assets/insights-topics/main.tsx.txt`: "topic", "links", "questions" and "ai"): each page, rendered in
 * English with small figures in the shapes the reads return, reads as the outline saved beside its board, says its
 * main words and opens every name it shows. A topic not measured, and advice that failed, say so in its place.
 */

const nav = vi.hoisted(() => ({ pathname: "/app/insights/site_1/topics/app-development", search: "" }));

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ siteId: "site_1", topicKey: "app-development" }),
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));
// The app's top bar, which the Topics layout draws above every page: a stand-in that says it's there.
vi.mock("@/src/ui/components/layout/Header", () => ({ default: () => <div data-testid="top-bar" /> }));

const PLAN = "insights-topics";
const SITE = "site_1";
const KEY = "app-development";
const OWN = "ronins.co.uk";
const A = "rival-a.co.uk";
const B = "rival-b.co.uk";
const SITES = [{ websiteId: "w0", host: OWN }, { websiteId: "w1", host: A }, { websiteId: "w2", host: B }];
// Each website's places come from its own latest check: yours and rival A's on 27 November, rival B's on 6 December.
const CHECK_DAYS = [{ from: "2026-11-27", to: "2026-11-27" }, { from: "2026-11-27", to: "2026-11-27" }, { from: "2026-12-06", to: "2026-12-06" }];
const BUILD = { buildId: "b1", month: "2026-12", rankedOn: "2026-12-06", finishedAt: Date.UTC(2026, 11, 7, 12), sites: SITES, checkDays: CHECK_DAYS };

const figures = (ranked: number[]) => SITES.map((site, at) => ({ ...site, ranked: ranked[at], top10: Math.max(0, ranked[at] - 1), best: ranked[at] ? 2 : null, page: "/apps/", pages: 2, traffic: 10 }));
const TOPIC = {
  key: KEY, name: "App development", groupKey: "apps", inBusiness: true, from: "PAGES", keywords: 6, volume: 3000,
  sites: figures([3, 5, 4]), missing: 2, missingVolume: 900, links: [], measured: true,
};
const HOME = { host: OWN, build: BUILD, topics: [TOPIC], groups: [{ key: "apps", name: "Apps", topics: 1, pages: [2, 3, 2] }], pages: [2, 3, 2], waiting: { hosts: [], day: null, cut: [] } };

const PAGE = (path: string) => `https://${OWN}${path}`;
const part = (host: string, websiteId: string, own: boolean) => ({
  websiteId, host, coverage: [own ? 1 : 2, 2], keywords: [own ? 2 : 4, 6], ...(own ? { depth: [1, 2], linkingWebsites: 3 } : {}), proof: [1, 2], fresh: [0, 2], ai: [own ? 1 : 2, 2],
  mainPage: own ? PAGE("/apps/") : null, pages: own ? [PAGE("/apps/"), PAGE("/hub/cost/"), PAGE("/ux/")] : [],
  ...(own ? { links: [{ from: PAGE("/apps/"), to: PAGE("/hub/cost/"), words: "app cost" }, { from: PAGE("/hub/cost/"), to: PAGE("/apps/"), words: "app developers" }], cutOff: [PAGE("/ux/")] } : {}),
});
const subtopic = (key: string, mapId: string, name: string, target: string, keywords: number, volume: number, questions: string[], page: { kind: string; path?: string }) =>
  ({ key, mapId, name, target, keywords, volume, questions, wants: "To hire a firm", page, why: "Its own page" });
const DETAIL = {
  host: OWN,
  build: BUILD,
  topic: TOPIC,
  group: { key: "apps", name: "Apps" },
  searchConsole: { from: "2026-09-05", to: "2026-12-04" },
  crawledOn: "2026-12-02",
  mainPage: "/apps/",
  mapFailed: null,
  subtopics: [
    subtopic("hire", "s1", "Hiring app developers", "app developers", 3, 2000, ["How much does an app cost?", "Who builds apps?"], { kind: "MAIN", path: "/apps/" }),
    subtopic("flutter", "s2", "Flutter apps", "flutter app", 2, 800, ["Is Flutter good?"], { kind: "NEW", path: "/flutter/" }),
    subtopic("jobs", "s3", "App developer jobs", "app developer jobs", 1, 200, ["How do I become an app developer?"], { kind: "LEAVE" }),
  ],
  parts: [part(OWN, "w0", true), part(A, "w1", false), part(B, "w2", false)],
  plan: [
    { id: "p1", path: "/apps/", kind: "MAIN", subtopics: ["s1"], keywords: [0, 1, 2], priority: "HIGH", theirs: { host: A, page: "/app-agency/" } },
    { id: "p2", path: "/flutter/", kind: "NEW", subtopics: ["s2"], keywords: [3, 4], priority: "MEDIUM", theirs: null },
  ],
  advice: {
    stand: [`You rank for 3 of the 6 keywords. ${A}/app-agency/ ranks for 5.`],
    steps: [
      { title: "Catch up on your main page", page: "p1", paragraphs: ["Add a part about cost to /apps/.", "Then link it from /hub/cost/ in the words."] },
      { title: "Make a page for Flutter apps", page: "p2", paragraphs: ["Make /flutter/ as rival-b has one."] },
    ],
    pages: [{ page: "p1", path: "/apps/", target: "app developers", why: "Win the main searches." }, { page: "p2", path: "/flutter/", target: "flutter app", why: "Answer Flutter." }],
  },
  adviceFaults: 0,
  adviceFailed: null,
  carriedFrom: null,
  briefs: [],
};
const row = (keyword: string, volume: number, subtopicKey: string, places: Array<[number, number, string]>) =>
  ({ keyword, volume, subtopicKey, places: places.map(([site, position, page]) => ({ site, position, page })), sc: null });
const ROWS = [
  row("app developers", 1000, "hire", [[1, 1, "/app-agency/"], [0, 4, "/apps/"]]),
  row("app development company", 600, "hire", [[1, 2, "/app-agency/"], [2, 5, "/apps-b/"]]),
  row("hire app developer", 400, "hire", [[0, 12, "/apps/"]]),
  row("flutter app", 500, "flutter", [[2, 3, "/flutter-b/"]]),
  row("flutter developer", 300, "flutter", []),
  row("app developer jobs", 200, "jobs", [[1, 8, "/jobs/"]]),
];
const QUESTIONS = [
  { question: "How much does an app cost?", subtopicKey: "hire", times: 3, shownFor: "app developers" },
  { question: "Is Flutter good?", subtopicKey: "flutter", times: 2, shownFor: "flutter app" },
  { question: "How do I become an app developer?", subtopicKey: "jobs", times: 1, shownFor: "app developer jobs" },
  { question: "Who builds apps?", subtopicKey: "hire", times: 1, shownFor: "app developers" },
];
const OVERVIEWS = {
  checked: 5,
  rows: [
    { keyword: "app developers", volume: 1000, subtopicKey: "hire", quotes: [OWN, A], yourPages: ["/apps/"] },
    { keyword: "flutter app", volume: 500, subtopicKey: "flutter", quotes: [B], yourPages: [] },
  ],
  quoted: [{ host: "clutch.co", count: 2 }, { host: A, count: 1 }],
  quotedTotal: 2,
};
/** Google's results are in for every keyword of the topic, unless a test says otherwise. */
const GOOGLE_IN = { checked: 6, keywords: 6, nextCheck: null };
const WEBSITES = [{ siteId: "site_1", host: "ronins.co.uk", built: true }];
const KINDS = {
  classifications: ["Guide", "Service page"],
  pages: [{ page: PAGE("/apps/"), classification: "Service page" }, { page: PAGE("/hub/cost/"), classification: "Guide" }, { page: PAGE("/ux/"), classification: null }],
};

function answer(detail: unknown = DETAIL, google: unknown = GOOGLE_IN, overviews: unknown = OVERVIEWS) {
  vi.mocked(useQuery).mockImplementation(answerQueries({
    "topicScreens:topicWebsites": WEBSITES,
    "topicScreens:topicsHome": HOME,
    "topicScreens:topicDetail": detail,
    "topicScreens:topicKeywordRows": ROWS,
    "topicSerpScreens:topicQuestions": QUESTIONS,
    "topicSerpScreens:topicAiOverviews": overviews,
    "topicSerpScreens:topicGoogleChecked": google,
    "topicSerpScreens:topicPageKinds": KINDS,
  }));
}

const shown = (page: React.ReactElement) => render(<TopicsLayout>{page}</TopicsLayout>);
const linkTo = (name: string) => screen.getAllByRole("link", { name }).map((link) => link.getAttribute("href"));

beforeEach(() => {
  vi.mocked(useQuery).mockReset();
  nav.search = "";
});
afterEach(cleanup);

describe("a measured topic's boards, as signed off on 6 December 2026", () => {
  it("the topic's own page: figures, the seven parts, what to do and the pages you need", async () => {
    answer();
    const { container } = shown(<TopicPage />);
    await screen.findByRole("heading", { name: "App development" });
    expect(screen.getByText("What to do to cover App development fully, and who covers each subtopic on Google.")).toBeInTheDocument();
    // The days the places were checked, never the day the build finished (8 December 2026).
    expect(screen.getByText("Checked between 27 November and 6 December")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Apps/ })).toHaveAttribute("href", "/app/insights/site_1/topics/group/apps");
    expect(screen.getByRole("link", { name: /Subtopics on page one/ })).toHaveTextContent("1 of 2");
    // Who covers each subtopic is a page of its own, opened from this box (9 December 2026: one table a page).
    expect(screen.getByRole("link", { name: /Subtopics on page one/ })).toHaveAttribute("href", topicPartHref(SITE, KEY, "subtopics"));
    expect(screen.getByRole("link", { name: /Keywords you rank for/ })).toHaveAttribute("href", topicPartHref(SITE, KEY, "keywords"));
    // A page no other page of yours in the topic links to (8 December 2026: "2 or fewer" counted every page of 3).
    expect(screen.getByRole("link", { name: /Your pages with no links in/ })).toHaveTextContent("1 of 3");
    expect(screen.getByRole("link", { name: /Your pages with no links in/ })).toHaveAttribute("href", `${topicPartHref(SITE, KEY, "links")}?show=noIn#links`);
    expect(screen.getByRole("link", { name: /AI Overviews quoting you/ })).toHaveAttribute("href", `${topicPartHref(SITE, KEY, "ai-overviews")}?show=you#overviews`);
    expect(screen.getByText("The seven parts of topical authority")).toBeInTheDocument();
    expect(container.querySelector('[data-part="from-to-grid"]')).toBeNull();
    // What to do: where you stand, then the steps, every page named in them a link.
    expect(linkTo(`${A}/app-agency/`)).toContain(sitePageHref(SITE, KEY, A, "/app-agency/"));
    expect(screen.getByRole("button", { name: /Catch up on your main page/ })).toHaveAttribute("aria-expanded", "true");
    expect(linkTo("/hub/cost/")).toContain(sitePageHref(SITE, KEY, OWN, "/hub/cost/"));
    // The pages you need: the target opens the brief, a new page's address too, and their page opens theirs.
    const table = screen.getByRole("table");
    expect(within(table).getByRole("link", { name: "app developers" })).toHaveAttribute("href", subtopicHref(SITE, KEY, "hire"));
    expect(within(table).getByRole("link", { name: "/flutter/" })).toHaveAttribute("href", subtopicHref(SITE, KEY, "flutter"));
    expect(within(table).getByRole("link", { name: `${A}/app-agency/` })).toHaveAttribute("href", sitePageHref(SITE, KEY, A, "/app-agency/"));
    await expectApprovedLook(container, PLAN, "topic", "Insights → Topical Authority → a topic");
  });

  it("who covers each subtopic, on a page of its own", async () => {
    answer();
    const { container } = shown(<TopicSubtopicsPage />);
    await screen.findByRole("heading", { name: "Subtopics in App development" });
    expect(screen.getByRole("link", { name: /App development/ })).toHaveAttribute("href", "/app/insights/site_1/topics/app-development");
    expect(screen.getByText("Who covers each subtopic")).toBeInTheDocument();
    // Each square opens its subtopic's brief; the subtopic left out has no row.
    // Each subtopic's name opens its brief, and each website's its pages in the topic (8 December 2026).
    expect(within(container.querySelector<HTMLElement>('[data-part="from-to-grid"]')!).getByRole("link", { name: "Hiring app developers" })).toHaveAttribute("href", subtopicHref(SITE, KEY, "hire"));
    expect(within(container.querySelector<HTMLElement>('[data-part="from-to-grid"]')!).getByRole("link", { name: A })).toHaveAttribute("href", sitePagesHref(SITE, KEY, A));
    const square = screen.getByLabelText(`${A} is on page one for 2 of the 3 keywords in Hiring app developers, with /app-agency/`);
    expect(square).toHaveAttribute("href", subtopicHref(SITE, KEY, "hire"));
    // Pointing at a square lists every website for its subtopic, in the seven parts' readout (Way 3, 7 December 2026).
    const grid = container.querySelector('[data-part="from-to-grid"] > div')!;
    fireEvent.mouseEnter(square);
    fireEvent.mouseMove(grid, { clientX: 200, clientY: 60 });
    const readout = within(container.querySelector<HTMLElement>('[data-part="mouse-readout"]')!);
    for (const words of ["Hiring app developers", "3 keywords", "On page one", "Page", `${OWN} (you)`, A, B, "1 of 3", "2 of 3", "/apps/", "/app-agency/", "/apps-b/"]) {
      expect(readout.getAllByText(words).length, words).toBeGreaterThan(0);
    }
    fireEvent.mouseLeave(grid);
    expect(container.querySelector('[data-part="mouse-readout"]')).toBeNull();
    expect(screen.queryByText("App developer jobs")).not.toBeInTheDocument();
    await expectApprovedLook(container, PLAN, "subtopics", "Insights → Topical Authority → a topic → its subtopics");
  });

  it("leaves out a box with no figure, and a tracked website that ranks for nothing in the topic", async () => {
    const parts = (DETAIL.parts as Array<ReturnType<typeof part>>).map((row) => ({ ...row, ai: [0, 0] }));
    answer({ ...DETAIL, topic: { ...TOPIC, sites: figures([3, 5, 0]) }, parts });
    shown(<TopicPage />);
    await screen.findByRole("heading", { name: "App development" });
    expect(screen.queryByText("AI Overviews quoting you")).not.toBeInTheDocument();
    cleanup();
    shown(<TopicSubtopicsPage />);
    await screen.findByRole("heading", { name: "Subtopics in App development" });
    const grid = within(document.querySelector<HTMLElement>('[data-part="from-to-grid"]')!);
    expect(grid.getByRole("link", { name: A })).toBeInTheDocument();
    expect(grid.queryByRole("link", { name: B })).not.toBeInTheDocument();
  });

  it("the links between your pages in the topic", async () => {
    answer();
    const { container } = shown(<TopicLinksPage />);
    await screen.findByRole("heading", { name: "Links between your App development pages" });
    expect(screen.getByRole("link", { name: /App development/ })).toHaveAttribute("href", "/app/insights/site_1/topics/app-development");
    expect(screen.getByRole("link", { name: /Pages with no links in/ })).toHaveTextContent("1 of 3");
    // Each box opens the table narrowed to the pages it counts.
    expect(screen.getByRole("link", { name: /Pages your main page links to/ })).toHaveAttribute("href", `${topicPartHref(SITE, KEY, "links")}?show=fromMain#links`);
    expect(screen.getByRole("link", { name: /Pages with no links in/ })).toHaveAttribute("href", `${topicPartHref(SITE, KEY, "links")}?show=noIn#links`);
    const table = screen.getByRole("table");
    expect(within(table).getByRole("link", { name: "/hub/cost/" })).toHaveAttribute("href", sitePageHref(SITE, KEY, OWN, "/hub/cost/"));
    expect(within(table).getByText("Service page")).toBeInTheDocument();
    expect(within(table).getByText("Unclassified")).toBeInTheDocument();
    await expectApprovedLook(container, PLAN, "links", "Insights → Topical Authority → a topic's links");
  });

  it("Google's questions on the topic", async () => {
    answer();
    const { container } = shown(<TopicQuestionsPage />);
    await screen.findByRole("heading", { name: "Google's questions on App development" });
    expect(screen.getByRole("link", { name: /Questions to answer/ })).toHaveTextContent("3 of 4");
    expect(screen.getByRole("link", { name: /About cost/ })).toHaveTextContent("1 of 4");
    expect(screen.getByRole("link", { name: /No page for now/ })).toHaveTextContent("1 of 4");
    const table = screen.getByRole("table");
    expect(within(table).getByText("How much does an app cost?")).toBeInTheDocument();
    expect(within(table).getAllByRole("link", { name: "Hiring app developers" })[0]).toHaveAttribute("href", subtopicHref(SITE, KEY, "hire"));
    expect(screen.getByRole("link", { name: /About cost/ })).toHaveAttribute("href", `${topicPartHref(SITE, KEY, "questions")}?show=cost#questions`);
    // Each question names the most searched keyword it was shown under, which opens it.
    expect(within(table).getAllByRole("link", { name: "app developers" })[0]).toHaveAttribute("href", keywordHref(SITE, KEY, "app developers"));
    await expectApprovedLook(container, PLAN, "questions", "Insights → Topical Authority → a topic's questions");
  });

  it("Google's AI Overviews on the topic's keywords", async () => {
    answer();
    const { container } = shown(<TopicAiOverviewsPage />);
    await screen.findByRole("heading", { name: "Google's AI Overviews on App development" });
    expect(screen.getByRole("link", { name: /Keywords with an AI Overview/ })).toHaveTextContent("2 of 5");
    expect(screen.getByRole("link", { name: /Quoting you/ })).toHaveTextContent("1 of 2");
    // Your pages quoted opens the keywords quoting you, each with the page of yours it quotes.
    expect(screen.getByRole("link", { name: /Your pages quoted/ })).toHaveAttribute("href", `${topicPartHref(SITE, KEY, "ai-overviews")}?show=you#overviews`);
    const table = screen.getByRole("table");
    expect(within(table).getByRole("link", { name: "/apps/" })).toHaveAttribute("href", sitePageHref(SITE, KEY, OWN, "/apps/"));
    expect(within(table).getByRole("link", { name: "flutter app" })).toHaveAttribute("href", keywordHref(SITE, KEY, "flutter app"));
    await expectApprovedLook(container, PLAN, "ai", "Insights → Topical Authority → a topic's AI Overviews");
  });
});

describe("a topic whose Google results aren't all in yet", () => {
  const NONE_IN = /^Google's results for App development aren't in yet\. They come with your next check on 2 January( 2027)?\.$/;

  it("says how many are in and when the rest come, on the AI Overviews and the topic's own page", async () => {
    answer(DETAIL, { checked: 5, keywords: 6, nextCheck: "2027-01-02" });
    shown(<TopicAiOverviewsPage />);
    // The next check is in 2027, so its year is written while the clock says 2026.
    expect(await screen.findByText(/^Google's results are in for 5 of the 6 keywords in App development\. The rest come with your next check on 2 January( 2027)?\.$/)).toBeInTheDocument();
    cleanup();
    shown(<TopicPage />);
    await screen.findByRole("heading", { name: "App development" });
    expect(screen.getByRole("link", { name: /AI Overviews quoting you/ })).toHaveTextContent("Not all of Google's results are in yet.");
  });

  it("draws a dash, never 0 of 0, while none are in", async () => {
    answer(DETAIL, { checked: 0, keywords: 6, nextCheck: "2027-01-02" }, { checked: 0, rows: [], quoted: [], quotedTotal: 0 });
    shown(<TopicAiOverviewsPage />);
    expect(await screen.findByText(NONE_IN)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Keywords with an AI Overview/ })).toHaveTextContent("–");
    expect(screen.getByRole("link", { name: /Quoting you/ })).toHaveTextContent("–");
    expect(screen.queryByText(/0 of 0/)).not.toBeInTheDocument();
    // The empty table says the keywords aren't checked yet, never that Google showed none (8 December 2026).
    expect(screen.getByText("Not checked with Google yet.")).toBeInTheDocument();
    expect(screen.queryByText(/Google showed no AI Overview/)).not.toBeInTheDocument();
    cleanup();
    shown(<TopicQuestionsPage />);
    expect(await screen.findByText(NONE_IN)).toBeInTheDocument();
  });

  it("says nothing once every keyword has its results", async () => {
    answer();
    shown(<TopicAiOverviewsPage />);
    await screen.findByRole("heading", { name: "Google's AI Overviews on App development" });
    expect(screen.queryByText(/^Google's results (for|are in)/)).not.toBeInTheDocument();
  });
});

describe("a topic without the full check", () => {
  it("says a topic not measured this month has no plan, and draws no board", async () => {
    answer({ ...DETAIL, topic: { ...TOPIC, measured: false }, parts: [], plan: [], advice: null, subtopics: [] });
    shown(<TopicPage />);
    expect(await screen.findByText("Left out of the full check")).toBeInTheDocument();
    expect(screen.queryByText("The seven parts of topical authority")).not.toBeInTheDocument();
  });

  it("says a topic's map failed, and keeps the run log's reason off the screen", async () => {
    answer({ ...DETAIL, topic: { ...TOPIC, measured: false }, mapFailed: "The map broke the rules twice.", parts: [], plan: [], advice: null, subtopics: [] });
    shown(<TopicQuestionsPage />);
    expect(await screen.findByText("No advice at the last check")).toBeInTheDocument();
    expect(screen.queryByText(/The map broke the rules twice/)).not.toBeInTheDocument();
  });

  it("says the advice failed, and still lists the pages you need", async () => {
    answer({ ...DETAIL, advice: null, adviceFailed: "The AI was too busy." });
    shown(<TopicPage />);
    expect(await screen.findByText("No advice at the last check")).toBeInTheDocument();
    expect(screen.queryByText(/The AI was too busy/)).not.toBeInTheDocument();
    expect(screen.getByText("The pages you need")).toBeInTheDocument();
  });

  it("says a topic that isn't in the newest check isn't there", async () => {
    answer(null);
    shown(<TopicPage />);
    expect(await screen.findByText("Topic not found")).toBeInTheDocument();
  });
});

describe("the frame round every Topics page (8 December 2026)", () => {
  it("draws the app's top bar, where the eye and the bell are, above the page", async () => {
    answer();
    shown(<TopicPage />);
    expect(await screen.findByText("The seven parts of topical authority")).toBeInTheDocument();
    expect(screen.getByTestId("top-bar")).toBeInTheDocument();
  });

  it("says a website the company doesn't hold isn't found, and never reads its topics", async () => {
    vi.mocked(useQuery).mockImplementation(answerQueries({
      "topicScreens:topicWebsites": [{ siteId: "site_2", host: "other.co.uk", built: true }],
      "websiteWorkspace:workspaceHoldingWebsite": null,
    }));
    shown(<TopicPage />);
    expect(await screen.findByText("Website not found")).toBeInTheDocument();
    expect(screen.getByTestId("top-bar")).toBeInTheDocument();
    const asked = vi.mocked(useQuery).mock.calls.map(([reference]) => convexPath(reference));
    expect(asked).not.toContain("topicScreens:topicsHome");
  });
});

describe("the topic's sums", () => {
  const detail = DETAIL as unknown as TopicDetail;

  it("counts each subtopic's keywords on page one by website, and leaves out what's left out", () => {
    const covers = subtopicCover(detail, ROWS);
    expect(covers.map((cover) => cover.key)).toEqual(["hire", "flutter"]);
    expect(covers[0]).toMatchObject({ top10: [1, 2, 1], page: ["/apps/", "/app-agency/", "/apps-b/"] });
  });

  it("works out each page's missed searches from the keywords you don't rank for", () => {
    const plan = planRows(detail, ROWS);
    expect(plan.map((entry) => [entry.target, entry.subtopicKey, entry.missed])).toEqual([["app developers", "hire", 600], ["flutter app", "flutter", 800]]);
  });

  it("counts each page's links in and out, most linked first", () => {
    expect(linkRows(detail.parts[0]).map((entry) => [entry.path, entry.linksIn, entry.linksOut])).toEqual([["/apps/", 1, 1], ["/hub/cost/", 1, 1], ["/ux/", 0, 0]]);
  });

  it("leaves a part with nothing to count unmeasured, never 0%", () => {
    expect(partShare([0, 0])).toBeNull();
    expect(partShare(undefined)).toBeNull();
    expect(partShare([1, 4])).toBe(25);
    expect(partShare([0, 4])).toBe(0);
  });

  it("picks out the pages named in the advice", () => {
    expect(splitAddresses("See rival-a.co.uk/x/ and /apps/, 24/7.").filter((entry) => entry.address).map((entry) => entry.text)).toEqual(["rival-a.co.uk/x/", "/apps/"]);
  });
});
