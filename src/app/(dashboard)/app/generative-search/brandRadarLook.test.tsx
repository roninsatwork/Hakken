import { cleanup, renderWithProviders as render, screen } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAction, useMutation, useQuery } from "convex/react";

import { answerQueries } from "@/src/test/siteViewFixtures";
import { expectApprovedLook } from "@/src/test/lookOutline";
import BrandRadarOverviewPage from "./[siteId]/brand-radar/page";
import BrandRadarWebsitesPage from "./[siteId]/brand-radar/websites/page";
import BrandRadarGapsPage from "./[siteId]/brand-radar/gaps/page";
import BrandRadarQuestionPage from "./[siteId]/brand-radar/question/page";
import BrandRadarWebsitePage from "./[siteId]/brand-radar/website/page";
import BrandRadarPagePage from "./[siteId]/brand-radar/page/page";
import BrandRadarSearchPage from "./[siteId]/brand-radar/search/page";
import RadarGapsForward from "../sites/[siteId]/radar/gaps/page";
import RadarQuestionForward from "../sites/[siteId]/radar/question/page";
import { SiteMarks } from "../sites/_components/SiteMark";
import GenerativeSiteLayout from "./[siteId]/layout";
import { useSectionLinks } from "@/src/ui/components/screens/hakkenSeesStore";

/**
 * Brand radar's pages in Generative Search hold to the ways Anthony picked on the canvas "Brand radar, three ways" on
 * 26 November 2026 (docs/plans/active/brand-radar-generative-search-plan-2026-11-26.md; the boards in
 * docs/plans/assets/brand-radar-three-ways/): each page, rendered with sample figures in English, reads as the outline
 * saved beside its picked board. They took over Visibility's Brand radar looks the same day.
 */

const nav = vi.hoisted(() => ({ pathname: "/app/generative-search/site_1/brand-radar", search: "" }));

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ siteId: "site_1" }),
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));
// The top bar is the app's, held by its own tests.
vi.mock("@/src/ui/components/layout/Header", () => ({ default: () => null }));

const PLAN = "brand-radar-three-ways";
const SITE = { host: "ronins.co.uk", placeLabel: "United Kingdom", counts: {} };
const COST = "how much does a website cost in the uk";
const MONTHS = ["2026-08", "2026-09", "2026-10"];
const many = <T,>(count: number, make: (at: number) => T) => Array.from({ length: count }, (_, at) => make(at));

const business = (websiteId: string, host: string, mentions: number, you = false) => ({
  websiteId, host, you, mentions, before: mentions - 4, asks: mentions * 60, pagesCited: Math.round(mentions / 6), series: MONTHS.map((_, at) => mentions - (2 - at) * 3),
});
const OVERVIEW = {
  month: "2026-10",
  perCheckUsd: 0.3,
  months: MONTHS,
  yourCitedAnswers: 7,
  businesses: [business("w1", "brightsidedigital.co.uk", 121), business("w0", "ronins.co.uk", 64, true), business("w2", "kestrelcreative.co.uk", 60)],
  questions: many(60, (at) => ({ question: at === 0 ? COST : `question ${at}`, volume: 2_900 - at, you: at % 3 === 0 ? null : 1 + (at % 3), rivals: ["brightsidedigital.co.uk"], yourPage: null, tracked: at % 4 === 0 })),
  seen: { says: [], steps: [] },
};
const SOURCES = {
  month: "2026-10",
  yourPages: 6,
  yourTimes: 11,
  websites: many(30, (at) => ({
    host: at === 0 ? "clutch.co" : `site${at}.co.uk`,
    kind: (["DIRECTORY", "FORUM", "NEWS", "REVIEWS", "RIVAL", "WEBSITE"] as const)[at % 6],
    times: 86 - at, besideYou: at % 3, besideRivals: 40 - at, rivalsBeside: 2,
  })),
  pages: many(5, (at) => ({ url: `https://site${at}.co.uk/guide/`, host: `site${at}.co.uk`, kind: "RIVAL", times: 22 - at, citedFor: COST })),
  seen: { says: [], steps: [] },
};
const GAPS = {
  searches: 30,
  quotedBefore: 7,
  beforeDay: "2026-10-20",
  rows: many(30, (at) => ({
    keyword: at === 0 ? "how much does a website cost uk" : `search ${at}`,
    volume: 2_900 - at, position: at % 5 === 0 ? null : 1 + (at % 30), checked: "2026-11-02",
    overview: at % 7 !== 0, quotesYou: at % 4 === 0, quotes: ["brightsidedigital.co.uk", "clutch.co", "site1.co.uk", "site2.co.uk", "site3.co.uk"], yourPage: "/pricing/",
  })),
  seen: { says: [], steps: [] },
};
const QUESTION = {
  question: COST, found: true, volume: 2900, month: "2026-10", tracked: false,
  named: [{ host: "brightsidedigital.co.uk", you: false, place: 1, page: null }, { host: "ronins.co.uk", you: true, place: 2, page: "/pricing/" }],
  pages: many(7, (at) => ({ url: `https://site${at}.co.uk/cost/`, host: at === 0 ? "brightsidedigital.co.uk" : `site${at}.co.uk`, kind: at === 0 ? "RIVAL" : "DIRECTORY" })),
  seen: { says: [], steps: [] },
};
const WEBSITE = {
  host: "clutch.co", kind: "DIRECTORY", month: "2026-10", times: 86, besideYou: 12, besideRivals: 61, rivals: 2, linksTo: [], strength: null, asks: 8400, namesYou: 0,
  questions: many(19, (at) => ({ question: at === 0 ? COST : `question ${at}`, volume: 2900 - at * 100, named: [{ host: "brightsidedigital.co.uk", you: false }], page: "https://clutch.co/pricing/web-design" })),
  pages: many(4, (at) => ({ url: `https://clutch.co/uk/page-${at}`, times: 19 - at, besideYou: at, besideRivals: 15 - at })),
  businesses: [{ host: "ronins.co.uk", you: true, on: "NOT_LINKED", quotedBeside: 12 }, { host: "brightsidedigital.co.uk", you: false, on: "LINKS", quotedBeside: 34 }, { host: "kestrelcreative.co.uk", you: false, on: "LINKS", quotedBeside: 18 }],
  seen: { says: [], steps: [] },
};
const PAGE = {
  url: "https://brightsidedigital.co.uk/website-cost-guide/", host: "brightsidedigital.co.uk", path: "/website-cost-guide/", kind: "RIVAL", found: true, month: "2026-10", times: 14,
  questions: many(12, (at) => ({ question: at === 0 ? COST : `question ${at}`, volume: 2900 - at * 100, you: at % 3 === 0 ? 2 : null, yourPage: at % 2 === 0 ? "/pricing/" : null })),
};
const SEARCH = {
  keyword: "how much does a website cost uk", found: true, place: 4, checked: "2026-11-02", placeBefore: 6, checkedBefore: "2026-10-20", volume: 2900, overview: true,
  cites: ["clutch.co", "brightsidedigital.co.uk", "site1.co.uk"], citedBefore: ["clutch.co"], rivals: ["brightsidedigital.co.uk", "kestrelcreative.co.uk"],
  results: many(30, (at) => ({ position: at + 1, domain: at === 3 ? "ronins.co.uk" : at === 1 ? "clutch.co" : `result${at}.co.uk`, url: `https://result${at}.co.uk/page/`, isYou: at === 3 })),
};
const SETUP = { engines: ["chatgpt"], perQuestion: 2, perCheck: 6, left: 100, switchedOn: true, tracked: 1, limit: 10 };
const TRACKED = { rows: [], perCheck: 6, limit: 10 };

function answer(queries: Record<string, unknown>) {
  vi.mocked(useQuery).mockImplementation(answerQueries({ "sites:getMySite": SITE, "generativeAsk:askSetup": SETUP, "generativeAsk:trackedQuestions": TRACKED, ...queries }));
  vi.mocked(useMutation).mockImplementation((() => vi.fn(async () => null)) as never);
  vi.mocked(useAction).mockImplementation((() => vi.fn(() => new Promise(() => undefined))) as never);
}

function at(path: string, search = "") {
  nav.pathname = path;
  nav.search = search;
}

beforeEach(() => {
  vi.mocked(useQuery).mockReset();
  vi.mocked(useMutation).mockReset();
  vi.mocked(useAction).mockReset();
});
afterEach(cleanup);

describe("Brand radar's picked ways, as drawn on 26 November 2026", () => {
  it("Overview, way 1", async () => {
    at("/app/generative-search/site_1/brand-radar");
    answer({ "siteBrandRadar:radarOverview": OVERVIEW });
    const { container } = render(<BrandRadarOverviewPage />);
    await screen.findByText(COST, { selector: "a" });
    await expectApprovedLook(container, PLAN, "Main", "Generative Search → Brand radar → Overview");
  });

  it("Websites AI cites, way 3", async () => {
    at("/app/generative-search/site_1/brand-radar/websites");
    answer({ "siteBrandRadar:radarSources": SOURCES, "siteBrandRadar:radarOverview": OVERVIEW });
    const { container } = render(<BrandRadarWebsitesPage />);
    await screen.findByText("clutch.co", { selector: "a" });
    await expectApprovedLook(container, PLAN, "Websites3", "Generative Search → Brand radar → Websites AI cites");
  });

  it("AI Overview gaps, way 2", async () => {
    at("/app/generative-search/site_1/brand-radar/gaps");
    answer({ "siteAiOverviewGaps:overviewGaps": GAPS });
    const { container } = render(<BrandRadarGapsPage />);
    await screen.findByText("search 1", { selector: "a" });
    await expectApprovedLook(container, PLAN, "Searches2", "Generative Search → Brand radar → AI Overview gaps");
  });

  it("a question's page, way 2", async () => {
    at("/app/generative-search/site_1/brand-radar/question", `question=${encodeURIComponent(COST)}`);
    answer({ "siteRadarDetails:questionDetail": QUESTION });
    const { container } = render(<BrandRadarQuestionPage />);
    await screen.findByText("site1.co.uk/cost/");
    await expectApprovedLook(container, PLAN, "Question2", "Generative Search → Brand radar → a question");
  });

  it("a website's page, way 2", async () => {
    at("/app/generative-search/site_1/brand-radar/website", "website=clutch.co");
    answer({ "siteRadarDetails:websiteDetail": WEBSITE });
    const { container } = render(<BrandRadarWebsitePage />);
    await screen.findByText(COST, { selector: "a" });
    await expectApprovedLook(container, PLAN, "Website2", "Generative Search → Brand radar → a website AI cites");
  });

  it("a page's page, way 2", async () => {
    at("/app/generative-search/site_1/brand-radar/page", `url=${encodeURIComponent(PAGE.url)}`);
    answer({ "siteBrandRadarRecords:pageDetail": PAGE });
    const { container } = render(<BrandRadarPagePage />);
    await screen.findByText(COST, { selector: "a" });
    await expectApprovedLook(container, PLAN, "Page2", "Generative Search → Brand radar → a page AI cites");
  });

  it("a search's page, way 2", async () => {
    at("/app/generative-search/site_1/brand-radar/search", `keyword=${encodeURIComponent(SEARCH.keyword)}`);
    answer({ "siteBrandRadarRecords:searchDetail": SEARCH });
    const { container } = render(<BrandRadarSearchPage />);
    await screen.findByText("result0.co.uk");
    await expectApprovedLook(container, PLAN, "Search2", "Generative Search → Brand radar → one of your searches");
  });
});

describe("Visibility's old Brand radar addresses", () => {
  it.each([
    [RadarGapsForward, "/app/sites/site_1/radar/gaps", "period=last3Months", "/app/generative-search/site_1/brand-radar/gaps?period=last3Months"],
    [RadarQuestionForward, "/app/sites/site_1/radar/question", "question=uk+homeschooling", "/app/generative-search/site_1/brand-radar/question?question=uk+homeschooling"],
  ] as const)("forward to Generative Search, the address kept whole (%#)", async (Forward, path, search, to) => {
    at(path, search);
    const replace = vi.fn();
    const navigation = await import("next/navigation");
    vi.spyOn(navigation, "useRouter").mockReturnValue({ replace, push: vi.fn(), back: vi.fn(), prefetch: vi.fn() } as never);
    render(<Forward />);
    expect(replace).toHaveBeenCalledWith(to);
  });
});

describe("the site marks' count of the rest", () => {
  it("draws the first few and counts the rest, naming each on hover", () => {
    const sites = ["a.example", "b.example", "c.example", "d.example", "e.example", "f.example"].map((host) => ({ key: host, host, owned: false }));
    const { container } = render(<SiteMarks sites={sites} label={(site) => site.host} most={4} />);
    expect(screen.getByText("+2")).toBeInTheDocument();
    expect(container.querySelectorAll('[data-part="site-marks"] > *')).toHaveLength(5);
  });
});

/** What the eye is offered to link its "Do first" steps to, as the page it's on publishes them. */
function OfferedLinks() {
  return <p data-testid="offered">{useSectionLinks().map((link) => link.href).join(" ")}</p>;
}

describe("Brand radar's records in the section's layout", () => {
  const LAYOUT_SITE = {
    siteId: "site_1", host: "ronins.co.uk", relationship: "OWNED", ofHost: null, ofSiteId: null, websiteId: "w0", placeLabel: "United Kingdom",
    holds: [{ siteId: "site_1", host: "ronins.co.uk", relationship: "OWNED", ofHost: null, ofSiteId: null, iconUrl: null }],
    checked: true, lastCheckedAt: Date.parse("2026-11-02T05:12:30Z"), latestDay: "2026-11-02", nextRunAt: null, heldFrom: "2026-10-05",
    counts: { aiNamed: 0, aiAsked: 0, questionsSetUp: false, questionsPaused: false },
  };

  it("a record draws no menu, yet hands its eye the section's pages to point its steps at", async () => {
    at("/app/generative-search/site_1/brand-radar/website", "website=clutch.co");
    answer({ "sites:getMySite": LAYOUT_SITE });
    render(<GenerativeSiteLayout><OfferedLinks /></GenerativeSiteLayout>);
    const offered = await screen.findByTestId("offered");
    expect(screen.queryByText("Brand radar", { selector: "h3, h4, span" })).toBeNull();
    expect(offered.textContent).toContain("/app/generative-search/site_1/brand-radar/websites");
    expect(offered.textContent).toContain("/app/generative-search/site_1/your-pages");
  });

  it("Websites AI cites keeps its header and menu: its address only starts like the record's", async () => {
    at("/app/generative-search/site_1/brand-radar/websites");
    answer({ "sites:getMySite": LAYOUT_SITE });
    render(<GenerativeSiteLayout><p>The page itself</p></GenerativeSiteLayout>);
    expect(await screen.findByRole("link", { name: "AI Overview gaps" })).toHaveAttribute("href", "/app/generative-search/site_1/brand-radar/gaps");
    expect(screen.getByText("The page itself")).toBeInTheDocument();
  });
});
