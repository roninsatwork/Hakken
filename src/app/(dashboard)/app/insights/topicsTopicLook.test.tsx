import { cleanup, renderWithProviders as render, screen, waitFor, within } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useMutation, useQuery } from "convex/react";

import { answerQueries, convexPath } from "@/src/test/siteViewFixtures";
import { expectApprovedLook } from "@/src/test/lookOutline";
import TopicsLayout from "./[siteId]/topics/layout";
import TopicPage from "./[siteId]/topics/[topicKey]/page";
import TopicLinksPage from "./[siteId]/topics/[topicKey]/links/page";
import TopicQuestionsPage from "./[siteId]/topics/[topicKey]/questions/page";
import TopicAiOverviewsPage from "./[siteId]/topics/[topicKey]/ai-overviews/page";
import { keywordHref, sitePageHref, topicPartHref } from "./_components/topicHrefs";
import { linkRows, partShare, splitAddresses, type TopicDetail } from "./_components/topic/topicPageData";

/**
 * A measured topic's four boards in Topical Authority hold to the Topics canvas Anthony signed off on 6 December 2026
 * (`docs/plans/assets/insights-topics/main.tsx.txt`: "topic", "links", "questions" and "ai"): each page, rendered in
 * English with small figures in the shapes the reads return, reads as the outline saved beside its board, says its
 * main words and opens every name it shows. Since 9 December 2026 a topic is one page with one brief, written when the
 * page first opens; a topic not measured still has its brief, and one outside the business says so in its place.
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
  websiteId, host, keywords: [own ? 2 : 4, 6], ...(own ? { linkingWebsites: 3 } : {}), proof: [1, 2], fresh: [0, 2], ai: [own ? 1 : 2, 2],
  mainPage: own ? PAGE("/apps/") : null, pages: own ? [PAGE("/apps/"), PAGE("/hub/cost/"), PAGE("/ux/")] : [],
  ...(own ? { links: [{ from: PAGE("/apps/"), to: PAGE("/hub/cost/"), words: "app cost" }, { from: PAGE("/hub/cost/"), to: PAGE("/apps/"), words: "app developers" }], cutOff: [PAGE("/ux/")] } : {}),
});
const DETAIL = {
  host: OWN,
  build: BUILD,
  topic: TOPIC,
  group: { key: "apps", name: "Apps" },
  searchConsole: { from: "2026-09-05", to: "2026-12-04" },
  crawledOn: "2026-12-02",
  page: { path: "/apps/", isNew: false },
  parts: [part(OWN, "w0", true), part(A, "w1", false), part(B, "w2", false)],
  brief: { for: "p1", path: "/apps/", steps: [
    { title: "Catch up with rival-a", paragraphs: [`Add a part about cost to /apps/, as ${A}/app-agency/ has.`, "Then link it from /hub/cost/ in the words."] },
    { title: "Answer Google's questions", paragraphs: ["Answer how much an app costs."] },
  ] },
  briefWriting: false,
  briefFaults: 0,
};
const row = (keyword: string, volume: number, places: Array<[number, number, string]>) =>
  ({ keyword, volume, places: places.map(([site, position, page]) => ({ site, position, page })), sc: null });
const ROWS = [
  row("app developers", 1000, [[1, 1, "/app-agency/"], [0, 4, "/apps/"]]),
  row("app development company", 600, [[1, 2, "/app-agency/"], [2, 5, "/apps-b/"]]),
  row("hire app developer", 400, [[0, 12, "/apps/"]]),
  row("flutter app", 500, [[2, 3, "/flutter-b/"]]),
  row("flutter developer", 300, []),
  row("app developer jobs", 200, [[1, 8, "/jobs/"]]),
];
const QUESTIONS = [
  { question: "How much does an app cost?", times: 3, shownFor: "app developers" },
  { question: "Is Flutter good?", times: 2, shownFor: "flutter app" },
  { question: "How do I become an app developer?", times: 1, shownFor: "app developer jobs" },
  { question: "Who builds apps?", times: 1, shownFor: "app developers" },
];
const OVERVIEWS = {
  checked: 5,
  rows: [
    { keyword: "app developers", volume: 1000, quotes: [OWN, A], yourPages: ["/apps/"] },
    { keyword: "flutter app", volume: 500, quotes: [B], yourPages: [] },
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

const askBrief = vi.fn(async () => "ASKED");

beforeEach(() => {
  vi.mocked(useQuery).mockReset();
  askBrief.mockClear();
  vi.mocked(useMutation).mockReturnValue(askBrief as never);
  nav.search = "";
});
afterEach(cleanup);

describe("a measured topic's boards, as signed off on 6 December 2026", () => {
  it("the topic's own page: figures, the five parts and the brief for its one page", async () => {
    answer();
    const { container } = shown(<TopicPage />);
    await screen.findByRole("heading", { name: "App development" });
    expect(screen.getByText("How you do in App development, and the brief for its page.")).toBeInTheDocument();
    // The days the places were checked, never the day the build finished (8 December 2026).
    expect(screen.getByText("Checked between 27 November and 6 December")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Apps/ })).toHaveAttribute("href", "/app/insights/site_1/topics/group/apps");
    expect(screen.getByRole("link", { name: /Keywords you rank for/ })).toHaveTextContent("3 of 6");
    expect(screen.getByRole("link", { name: /Keywords you rank for/ })).toHaveAttribute("href", topicPartHref(SITE, KEY, "keywords"));
    expect(screen.getByRole("link", { name: /Missing keywords/ })).toHaveTextContent("Searched 900 times a month");
    expect(screen.getByRole("link", { name: /Missing keywords/ })).toHaveAttribute("href", topicPartHref(SITE, KEY, "missing"));
    // A page no other page of yours in the topic links to (8 December 2026: "2 or fewer" counted every page of 3).
    expect(screen.getByRole("link", { name: /Your pages with no links in/ })).toHaveTextContent("1 of 3");
    expect(screen.getByRole("link", { name: /Your pages with no links in/ })).toHaveAttribute("href", `${topicPartHref(SITE, KEY, "links")}?show=noIn#links`);
    expect(screen.getByRole("link", { name: /AI Overviews quoting you/ })).toHaveAttribute("href", `${topicPartHref(SITE, KEY, "ai-overviews")}?show=you#overviews`);
    expect(screen.getByText("The five parts of topical authority")).toBeInTheDocument();
    expect(screen.queryByText(/[Ss]ubtopic/)).not.toBeInTheDocument();
    // The brief: its page in the title, then the steps, every page named in them a link. No table on the page.
    expect(screen.getByText("The brief for /apps/")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Catch up with rival-a/ })).toHaveAttribute("aria-expanded", "true");
    expect(linkTo(`${A}/app-agency/`)).toContain(sitePageHref(SITE, KEY, A, "/app-agency/"));
    expect(linkTo("/hub/cost/")).toContain(sitePageHref(SITE, KEY, OWN, "/hub/cost/"));
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    // A brief already written isn't asked for again.
    expect(askBrief).not.toHaveBeenCalled();
    await expectApprovedLook(container, PLAN, "topic", "Insights → Topical Authority → a topic");
  });

  it("asks for the brief as the page opens, and says it's being written", async () => {
    answer({ ...DETAIL, brief: null, briefWriting: true });
    shown(<TopicPage />);
    expect(await screen.findByText("Writing this brief")).toBeInTheDocument();
    expect(screen.getByText("This takes a few minutes. The brief shows here once it's ready.")).toBeInTheDocument();
    await waitFor(() => expect(askBrief).toHaveBeenCalledWith({ siteId: SITE, topicKey: KEY }));
  });

  it("says a brief that couldn't be written can be asked for again", async () => {
    askBrief.mockImplementationOnce(async () => "NONE");
    answer({ ...DETAIL, brief: null, briefWriting: false });
    shown(<TopicPage />);
    expect(await screen.findByText("No brief yet")).toBeInTheDocument();
    expect(screen.getByText("It couldn't be written just now. It's tried again when you next open this page.")).toBeInTheDocument();
  });

  it("titles a new page's brief with its new address", async () => {
    answer({ ...DETAIL, page: { path: "/app-development/", isNew: true } });
    shown(<TopicPage />);
    expect(await screen.findByText("The brief for a new page at /app-development/")).toBeInTheDocument();
  });

  it("leaves out a box with no figure", async () => {
    const parts = (DETAIL.parts as Array<ReturnType<typeof part>>).map((entry) => ({ ...entry, ai: [0, 0] }));
    answer({ ...DETAIL, topic: { ...TOPIC, sites: figures([3, 5, 0]) }, parts });
    shown(<TopicPage />);
    await screen.findByRole("heading", { name: "App development" });
    expect(screen.queryByText("AI Overviews quoting you")).not.toBeInTheDocument();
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
    expect(screen.getByRole("link", { name: /^Questions/ })).toHaveTextContent("4");
    expect(screen.getByRole("link", { name: /About cost/ })).toHaveTextContent("1 of 4");
    expect(screen.getByRole("link", { name: /Shown for 2 keywords or more/ })).toHaveTextContent("2 of 4");
    const table = screen.getByRole("table");
    expect(within(table).getByText("How much does an app cost?")).toBeInTheDocument();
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
  it("still has its brief, and says why its five parts aren't measured", async () => {
    answer({ ...DETAIL, topic: { ...TOPIC, measured: false }, parts: [] });
    shown(<TopicPage />);
    expect(await screen.findByText("Each month your 10 most searched topics about your business get a full check. App development wasn't one of them at the last check.")).toBeInTheDocument();
    expect(screen.queryByText("The five parts of topical authority")).not.toBeInTheDocument();
    expect(screen.queryByText("Your pages with no links in")).not.toBeInTheDocument();
    expect(screen.getByText("The brief for /apps/")).toBeInTheDocument();
  });

  it("keeps its other boards shut, as they read the full check", async () => {
    answer({ ...DETAIL, topic: { ...TOPIC, measured: false }, parts: [] });
    shown(<TopicQuestionsPage />);
    expect(await screen.findByText("Left out of the full check")).toBeInTheDocument();
  });

  it("says a topic outside the business is left out, with no brief asked for", async () => {
    answer({ ...DETAIL, topic: { ...TOPIC, measured: false, inBusiness: false }, parts: [], brief: null });
    shown(<TopicPage />);
    expect(await screen.findByText("Not about your business")).toBeInTheDocument();
    expect(askBrief).not.toHaveBeenCalled();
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
    expect(await screen.findByText("The five parts of topical authority")).toBeInTheDocument();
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
