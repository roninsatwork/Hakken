import { cleanup, renderWithProviders as render, screen, within } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { useQuery } from "convex/react";
import type { Id } from "@/convex/_generated/dataModel";

import { answerQueries } from "@/src/test/siteViewFixtures";
import { expectApprovedLook } from "@/src/test/lookOutline";
import { useScreenDay } from "@/src/test/realTime";
import { TopicsProvider } from "./_components/TopicsContext";
import { groupHref, groupSiteHref, groupSitePageHref, groupSitesHref, yourPageHref } from "./_components/topicHrefs";
import GroupPage from "./[siteId]/topics/group/[groupKey]/page";
import GroupSitesPage from "./[siteId]/topics/group/[groupKey]/websites/page";
import GroupSitePage from "./[siteId]/topics/group/[groupKey]/websites/site/page";
import GroupSitePagePage from "./[siteId]/topics/group/[groupKey]/websites/page/page";

/**
 * A group's websites hold to the Topics canvas's boards drawn on 7 December 2026 (docs/plans/assets/insights-topics/,
 * boards "sites", "site", "sitepages" and "sitepage"), after Anthony asked of lightflows.co.uk's keywords in Web design
 * "where can i see them and what pages they have": the group's page opens its websites, a tracked website opens its
 * keywords and pages, and its page opens its keywords there. Every name opens its detail.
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
const GROUP = "web";
const RIVAL = "lightflows.co.uk";
const HOSTS = ["ronins.co.uk", "chilliapple.co.uk", RIVAL];
/** Ronins and chilliapple.co.uk were checked on 27 November, though one of chilliapple.co.uk's places is from 26 September; lightflows.co.uk on 6 December. */
const CHECK_DAYS = [{ from: "2026-11-27", to: "2026-11-27" }, { from: "2026-09-26", to: "2026-11-27" }, { from: "2026-12-06", to: "2026-12-06" }];
const BUILD = {
  buildId: "build_1", month: "2026-12", rankedOn: "2026-12-06", finishedAt: Date.parse("2026-12-06T22:00:00Z"),
  sites: HOSTS.map((host, at) => ({ websiteId: `w${at}`, host })), checkDays: CHECK_DAYS,
};

const figures = (ranked: [number, number, number]) => ranked.map((count, at) => ({
  websiteId: `w${at}`, host: HOSTS[at], ranked: count, top10: count, best: count ? 2 : null, page: count ? "/web-design/" : null, pages: count, traffic: 0,
}));
const topic = (key: string, name: string, ranked: [number, number, number]) => ({
  key, name, groupKey: GROUP, inBusiness: true, from: "PAGES" as const, keywords: 3, volume: 1_000, sites: figures(ranked), missing: 1, missingVolume: 500, links: [], measured: true,
});
const HOME = {
  host: "ronins.co.uk",
  build: BUILD,
  topics: [topic("agency", "Web design agency", [1, 1, 3]), topic("wordpress", "WordPress agencies", [1, 1, 1])],
  groups: [{ key: GROUP, name: "Web design", topics: 2, pages: [2, 2, 2] }],
  pages: [2, 2, 2],
  waiting: { hosts: [] as string[], day: null as string | null, cut: [] as string[] },
};

const place = (site: number, position: number, page: string) => ({ site, position, page });
/** The group's keywords, most searched first, as `groupKeywords` sends them. */
const GROUP_READ = {
  host: "ronins.co.uk",
  build: BUILD,
  group: { key: GROUP, name: "Web design" },
  topics: [{ key: "agency", name: "Web design agency" }, { key: "wordpress", name: "WordPress agencies" }],
  keywords: [
    { keyword: "web design agency", topicKey: "agency", volume: 900, places: [place(2, 2, "/web-design-agency/"), place(0, 8, "/web-design/"), place(1, 12, "/")] },
    // The same page of lightflows.co.uk's, written without its closing slash.
    { keyword: "web design company", topicKey: "agency", volume: 500, places: [place(2, 1, "/web-design-agency")] },
    { keyword: "wordpress agency", topicKey: "wordpress", volume: 400, places: [place(0, 3, "/wordpress-development/"), place(2, 5, "/wordpress/")] },
    { keyword: "web design london", topicKey: "agency", volume: 300, places: [place(2, 25, "/web-design-agency/")] },
    { keyword: "wordpress developers", topicKey: "wordpress", volume: 200, places: [place(1, 4, "/wordpress/")] },
  ],
};

function answer(overrides: Record<string, unknown> = {}) {
  vi.mocked(useQuery).mockImplementation(answerQueries({ "topicScreens:topicsHome": HOME, "topicGroupScreens:groupKeywords": GROUP_READ, ...overrides }));
}

function at(path: string, search = "") {
  nav.pathname = `/app/insights/${SITE}/topics/group/${GROUP}${path}`;
  nav.search = search;
  nav.params = { siteId: SITE, groupKey: GROUP };
}

/** A page inside the section's model, as its layout wraps it. */
function renderPage(page: React.ReactElement) {
  return render(<TopicsProvider siteId={SITE as Id<"companyWebsites">}>{page}</TopicsProvider>);
}

/** A figure box's link, by its label. */
const figure = (label: string) => screen.getByRole("link", { name: new RegExp(`^${label} →`) });
/** The keywords or pages a table shows, by their links in its first column. */
/** Each row's name, its first cell: a keyword is plain words since 9 December 2026. */
const names = (table: HTMLElement) => within(table).getAllByRole("row").slice(1).map((row) => within(row).getAllByRole("cell")[0]?.textContent ?? "");

let wide: MockInstance | null = null;

beforeEach(() => {
  useScreenDay("2026-12-07");
  vi.mocked(useQuery).mockReset();
  wide = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ width: 1_200, height: 0, top: 0, left: 0, right: 1_200, bottom: 0, x: 0, y: 0, toJSON: () => ({}) });
  answer();
});
afterEach(() => {
  cleanup();
  wide?.mockRestore();
  vi.useRealTimers();
});

describe("A group's page opens its websites", () => {
  it("has a button to each website's keywords and pages, and says the days its places come from", async () => {
    at("");
    renderPage(<GroupPage />);
    await screen.findByText("Who covers these topics");
    expect(screen.getByRole("link", { name: "See each website's keywords and pages" })).toHaveAttribute("href", groupSitesHref(SITE, GROUP));
    expect(screen.getByText("Checked between 26 September and 6 December")).toBeInTheDocument();
  });

  it("says one day when the build saved none, as one made before 7 December", async () => {
    answer({ "topicScreens:topicsHome": { ...HOME, build: { ...BUILD, checkDays: undefined } } });
    at("");
    renderPage(<GroupPage />);
    await screen.findByText("Who covers these topics");
    expect(screen.getByText("Last checked 6 December")).toBeInTheDocument();
  });
});

describe("The websites in a group, as drawn on 7 December 2026", () => {
  it("compares you with each tracked website, each opening its keywords and pages", async () => {
    at("/websites");
    const { container } = renderPage(<GroupSitesPage />);
    await screen.findByText("Where each website ranks");
    await expectApprovedLook(container, PLAN, "sites", "Insights → Topical Authority → a group → its websites");

    expect(screen.getByRole("heading", { name: "Websites in Web design" })).toBeInTheDocument();
    expect(screen.getByText("How many keywords you and each tracked website rank for in Web design, and with how many pages.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Web design" })).toHaveAttribute("href", groupHref(SITE, GROUP));
    expect(screen.getByText("Checked between 26 September and 6 December")).toBeInTheDocument();

    expect(figure("Tracked websites")).toHaveTextContent("2");
    expect(screen.getByText("2 rank in Web design")).toBeInTheDocument();
    // lightflows.co.uk ranks for 4 of the 5 keywords, you for 2, chilliapple.co.uk for 2.
    expect(figure("More keywords than you")).toHaveTextContent("1 of 2");
    expect(figure("More keywords than you")).toHaveTextContent("lightflows.co.uk ranks for 4");
    expect(figure("More in the top 3 than you")).toHaveTextContent("1 of 2");
    expect(figure("More in the top 3 than you")).toHaveTextContent("lightflows.co.uk has 2");
    // Its 4 keywords on 2 pages, your 2 on 2.
    expect(figure("Keywords for each of your pages that rank, on average")).toHaveTextContent("1");
    expect(figure("Keywords for each of your pages that rank, on average")).toHaveTextContent("lightflows.co.uk has 2");

    const table = screen.getByRole("table");
    // Most keywords first; you and chilliapple.co.uk tie on 2, so the names decide.
    expect(names(table)).toEqual([RIVAL, "chilliapple.co.uk", "ronins.co.uk (you)"]);
    expect(within(table).getByRole("link", { name: RIVAL })).toHaveAttribute("href", groupSiteHref(SITE, GROUP, RIVAL));
    // You open your own pages in the group, as each tracked website does (8 December 2026: "always the detail").
    expect(within(table).getByRole("link", { name: "ronins.co.uk (you)" })).toHaveAttribute("href", groupSiteHref(SITE, GROUP, "ronins.co.uk"));
  });
});

describe("A tracked website in a group, as drawn on 7 December 2026", () => {
  it("lists every keyword it ranks for, its page and your place, every name opening its detail", async () => {
    at("/websites/site", `host=${RIVAL}`);
    const { container } = renderPage(<GroupSitePage />);
    await screen.findByText("Its places and yours");
    await expectApprovedLook(container, PLAN, "site", "Insights → Topical Authority → a group → a tracked website");

    expect(screen.getByRole("heading", { name: "lightflows.co.uk in Web design" })).toBeInTheDocument();
    expect(screen.getByText("The keywords lightflows.co.uk ranks for in Web design, the pages it ranks with and where you rank for the same keywords.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Websites in Web design" })).toHaveAttribute("href", groupSitesHref(SITE, GROUP));
    // Your places and its: 27 November to 6 December. chilliapple.co.uk's older place isn't on this page.
    expect(screen.getByText("Checked between 27 November and 6 December")).toBeInTheDocument();

    expect(figure("Keywords it ranks for")).toHaveTextContent("4");
    expect(figure("Keywords it ranks for")).toHaveTextContent("You rank for 2");
    expect(figure("Its pages that rank")).toHaveTextContent("2");
    expect(figure("Its pages that rank")).toHaveAttribute("href", `${groupSiteHref(SITE, GROUP, RIVAL, { show: "pages" })}#its`);
    expect(figure("In the top 3")).toHaveTextContent("You have 1");
    expect(figure("In the top 3")).toHaveAttribute("href", `${groupSiteHref(SITE, GROUP, RIVAL, { place: "top" })}#its`);
    expect(figure("Keywords you're missing")).toHaveTextContent("2");
    expect(figure("Keywords you're missing")).toHaveTextContent("Searched 800 times a month");
    expect(figure("Keywords you're missing")).toHaveAttribute("href", `${groupSiteHref(SITE, GROUP, RIVAL, { you: "missing" })}#its`);

    const table = screen.getByRole("table");
    expect(names(table)).toEqual(["web design agency", "web design company", "wordpress agency", "web design london"]);
    // A keyword and a topic have no page of their own since 9 December 2026: both are plain words.
    expect(within(table).queryByRole("link", { name: "web design agency" })).toBeNull();
    expect(within(table).getAllByText("Web design agency")[0]).toBeInTheDocument();
    expect(within(table).queryByRole("link", { name: "Web design agency" })).toBeNull();
    expect(within(table).getAllByRole("link", { name: "/web-design-agency/" })[0]).toHaveAttribute("href", groupSitePageHref(SITE, GROUP, RIVAL, "/web-design-agency/"));
    expect(within(table).getByRole("link", { name: "/wordpress/" })).toHaveAttribute("href", groupSitePageHref(SITE, GROUP, RIVAL, "/wordpress/"));
  });

  it("opens narrowed to the box's list: its top 3, or the keywords you're missing", async () => {
    at("/websites/site", `host=${RIVAL}&place=top`);
    const first = renderPage(<GroupSitePage />);
    await screen.findByText("Its places and yours");
    expect(names(screen.getByRole("table"))).toEqual(["web design agency", "web design company"]);
    first.unmount();

    at("/websites/site", `host=${RIVAL}&you=missing`);
    renderPage(<GroupSitePage />);
    await screen.findByText("Its places and yours");
    expect(names(screen.getByRole("table"))).toEqual(["web design company", "web design london"]);
  });

  it("lists its pages from the Show menu, the one with the most keywords first", async () => {
    at("/websites/site", `host=${RIVAL}&show=pages`);
    const { container } = renderPage(<GroupSitePage />);
    await screen.findByText("Its pages");
    await expectApprovedLook(container, PLAN, "sitepages", "Insights → Topical Authority → a group → a tracked website's pages");

    expect(screen.getByText("Show: Pages")).toBeInTheDocument();
    const table = screen.getByRole("table");
    // "/web-design-agency" and "/web-design-agency/" are one page, with 3 keywords.
    expect(names(table)).toEqual(["/web-design-agency/", "/wordpress/"]);
    expect(within(table).getByRole("link", { name: "/web-design-agency/" })).toHaveAttribute("href", groupSitePageHref(SITE, GROUP, RIVAL, "/web-design-agency/"));
  });

  it("says when the website isn't one of the build's", async () => {
    at("/websites/site", "host=nowhere.com");
    renderPage(<GroupSitePage />);
    expect(await screen.findByText("Website not found")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Websites in Web design" })).toHaveAttribute("href", groupSitesHref(SITE, GROUP));
  });
});

describe("A tracked website's page in a group, as drawn on 7 December 2026", () => {
  it("lists the keywords it ranks for in the group and where you rank for them", async () => {
    at("/websites/page", `host=${RIVAL}&path=${encodeURIComponent("/web-design-agency/")}`);
    const { container } = renderPage(<GroupSitePagePage />);
    await screen.findByText("Its places and yours");
    await expectApprovedLook(container, PLAN, "sitepage", "Insights → Topical Authority → a group → a tracked website's page");

    expect(screen.getByRole("heading", { name: "lightflows.co.uk/web-design-agency/" })).toBeInTheDocument();
    expect(screen.getByText("The keywords this lightflows.co.uk page ranks for in Web design, and where you rank for them.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "lightflows.co.uk in Web design" })).toHaveAttribute("href", groupSiteHref(SITE, GROUP, RIVAL));
    // Nothing opens their website: a click in Insights stays in Insights (Anthony, 6 December 2026).
    expect(screen.queryByRole("link", { name: "Open the page" })).toBeNull();
    expect(container.querySelector('a[href^="https://"]')).toBeNull();

    expect(figure("Keywords it ranks for")).toHaveTextContent("3");
    expect(figure("Keywords it ranks for")).toHaveTextContent("You rank for 1 of them");
    expect(figure("Topics it ranks in")).toHaveTextContent("Of the 2 in Web design");
    expect(figure("In the top 3")).toHaveTextContent("2");
    expect(figure("In the top 3")).toHaveTextContent("You're in the top 3 for none of its keywords");
    expect(figure("Your page")).toHaveAttribute("href", yourPageHref(SITE, "/web-design/"));
    expect(figure("Your page")).toHaveTextContent("Ranks for 1 of the same keywords");

    const table = screen.getByRole("table");
    expect(names(table)).toEqual(["web design agency", "web design company", "web design london"]);
    expect(within(table).getByRole("link", { name: "/web-design/" })).toHaveAttribute("href", yourPageHref(SITE, "/web-design/"));
  });

  it("opens on its top 3 from the box, and says when the page ranks for none of the group's keywords", async () => {
    at("/websites/page", `host=${RIVAL}&path=${encodeURIComponent("/web-design-agency/")}&place=top`);
    const first = renderPage(<GroupSitePagePage />);
    await screen.findByText("Its places and yours");
    expect(names(screen.getByRole("table"))).toEqual(["web design agency", "web design company"]);
    first.unmount();

    at("/websites/page", `host=${RIVAL}&path=${encodeURIComponent("/about/")}`);
    renderPage(<GroupSitePagePage />);
    expect(await screen.findByText("Page not found")).toBeInTheDocument();
    expect(screen.getByText("This page ranked for none of the keywords in Web design at the last check.")).toBeInTheDocument();
  });
});
