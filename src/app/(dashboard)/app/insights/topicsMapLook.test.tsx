import { cleanup, fireEvent, renderWithProviders as render, screen, within } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { useQuery } from "convex/react";
import type { Id } from "@/convex/_generated/dataModel";

import { answerQueries } from "@/src/test/siteViewFixtures";
import { expectApprovedLook } from "@/src/test/lookOutline";
import { useScreenDay } from "@/src/test/realTime";
import { TopicsProvider } from "./_components/TopicsContext";
import TopicsPage from "./[siteId]/topics/page";
import GroupPage from "./[siteId]/topics/group/[groupKey]/page";
import EveryTopicPage from "./[siteId]/topics/every/page";
import { groupSiteHref, everyTopicHref, groupHref, groupSitePageHref, yourPagesHref, yourPageHref } from "./_components/topicHrefs";

/**
 * Topical Authority's Topics, a group's page and Every topic hold to the Topics canvas Anthony signed off on 6 December
 * 2026 (docs/plans/assets/insights-topics/, boards "way1", "group" and "alltopics"): each page, rendered with a small
 * topic build in English, reads as the outline saved beside its board, says the board's words, and opens each row's
 * detail. The Topics page shows one map at a time, picked from its Map menu.
 */

const nav = vi.hoisted(() => ({
  pathname: "/app/insights/site_1/topics",
  search: "",
  params: { siteId: "site_1" } as Record<string, string>,
  replace: (() => undefined) as (href: string) => void,
  push: (() => undefined) as (href: string) => void,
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

const PLAN = "insights-topics";
const SITE = "site_1";
const HOSTS = ["ronins.co.uk", "chilliapple.co.uk", "lightflows.co.uk"];

/** A website's figures in a topic, in the build's order of websites. */
const figures = (ranked: [number, number, number], page = "/apps/") => ranked.map((count, at) => ({
  websiteId: `w${at}`, host: HOSTS[at], ranked: count, top10: count, top3: Math.min(count, 2), best: count ? 3 : null, page: count ? page : null, pages: count ? 2 : 0, traffic: count === 1 ? 0 : count * 10,
}));
const topic = (key: string, name: string, groupKey: string, volume: number, ranked: [number, number, number], missing: number, inBusiness = true) => ({
  key, name, groupKey, inBusiness, from: "PAGES" as const, keywords: 10, volume, sites: figures(ranked, `/${key}/`), missing, missingVolume: missing * 100,
  links: key === "app-development" ? [{ key: "web-apps", shared: 4 }] : [],
});

const HOME = {
  host: "ronins.co.uk",
  build: {
    buildId: "build_1", month: "2026-11", rankedOn: "2026-11-27", finishedAt: Date.parse("2026-12-01T05:00:00Z"),
    sites: HOSTS.map((host, at) => ({ websiteId: `w${at}`, host })),
  },
  topics: [
    topic("app-development", "App development", "apps", 67_220, [3, 6, 2], 7),
    topic("web-apps", "What web apps are", "apps", 280_170, [1, 7, 0], 9),
    topic("app-costs", "App costs", "apps", 10_260, [9, 1, 0], 1),
    topic("web-design-agencies", "Web design agencies", "websites", 12_000, [2, 1, 8], 8),
    topic("wordpress-agencies", "WordPress agencies", "websites", 4_000, [0, 3, 0], 3),
    topic("cheap-flights", "Cheap flights", "travel", 90_000, [0, 1, 0], 1, false),
  ],
  groups: [
    { key: "apps", name: "Apps", topics: 3, pages: [4, 9, 2] },
    { key: "websites", name: "Websites", topics: 2, pages: [2, 3, 5] },
    { key: "travel", name: "Travel", topics: 1, pages: [0, 1, 0] },
  ],
  pages: [12, 30, 18],
  waiting: { hosts: [] as string[], day: null as string | null, cut: [] as string[] },
};

let wide: MockInstance | null = null;

function answer() {
  vi.mocked(useQuery).mockImplementation(answerQueries({ "topicScreens:topicsHome": HOME}));
}

function at(path: string, search = "", params: Record<string, string> = { siteId: SITE }) {
  nav.pathname = path;
  nav.search = search;
  nav.params = params;
}

/** A page inside the section's model, as its layout wraps it: the frame and the eye round it are the layout's own. */
function renderPage(page: React.ReactElement) {
  return render(<TopicsProvider siteId={SITE as Id<"companyWebsites">}>{page}</TopicsProvider>);
}

beforeEach(() => {
  useScreenDay("2026-12-06");
  vi.mocked(useQuery).mockReset();
  nav.replace = () => undefined;
  nav.push = () => undefined;
  // The maps draw in real pixels at their measured width: give them a laptop's.
  wide = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ width: 1_200, height: 0, top: 0, left: 0, right: 1_200, bottom: 0, x: 0, y: 0, toJSON: () => ({}) });
  answer();
});
afterEach(() => {
  cleanup();
  wide?.mockRestore();
  vi.useRealTimers();
});

describe("Topics, as drawn on 6 December 2026", () => {
  it("reads as the board, with its figures, the mind map and every group", async () => {
    at("/app/insights/site_1/topics");
    const { container } = renderPage(<TopicsPage />);
    await screen.findByText("Your topic map");
    await expectApprovedLook(container, PLAN, "way1", "Insights → Topical Authority → Topics");

    expect(screen.getByText("How fully ronins.co.uk and your tracked websites cover each topic on Google, sorted into groups.")).toBeInTheDocument();
    expect(screen.getByText("Last checked 27 November")).toBeInTheDocument();
    // Each box opens the list it counts. The first two count the key topics, not the topics in them (10 December 2026).
    expect(screen.getByRole("link", { name: /Key topics you rank in 2/ })).toHaveAttribute("href", "?groups=LEAD,BEHIND#groups");
    expect(screen.getByRole("link", { name: /Key topics you cover best 0/ })).toHaveAttribute("href", "?groups=LEAD#groups");
    expect(screen.getByRole("link", { name: /Missing keywords/ })).toHaveAttribute("href", `${everyTopicHref(SITE)}#topics`);
    expect(screen.getByRole("link", { name: /Your pages that rank/ })).toHaveAttribute("href", `${yourPagesHref(SITE)}?show=ranks#pages`);
    // The tracked website ranking in the most key topics, and the missing keywords' searches.
    expect(screen.getByRole("link", { name: /Key topics you rank in/ }).closest("[data-part=figure]")).toHaveTextContent("Two tracked websites rank in 2");
    expect(screen.getByText("Searched 2,800 times a month")).toBeInTheDocument();

    // The off-topic named is one of the website's own, not the canvas's sample.
    expect(screen.getByText("The groups where you miss the most keywords come first. Click a group to see its topics. 1 topic isn't about your business, so it's left out. It's Cheap flights.")).toBeInTheDocument();
    const table = screen.getByRole("table");
    expect(within(table).getByRole("link", { name: "Apps" })).toHaveAttribute("href", groupHref(SITE, "apps"));
    expect(within(table).queryByRole("link", { name: "Travel" })).toBeNull();
    // Apps' leader opens its page in the group, the one ranking in the group's topic it ranks for most.
    expect(within(table).getAllByRole("link", { name: "chilliapple.co.uk" })[0]).toHaveAttribute("href", groupSitePageHref(SITE, "apps", "chilliapple.co.uk", "/web-apps/"));

    // The mind map: the groups holding the topics worth most open, each topic named with no page of its own (9 December
    // 2026: "remove the detail pages for the sub topics down"). No subtopics on the map either.
    const map = container.querySelector('[data-map="mind"]') as HTMLElement;
    expect(within(map).getByText("App development")).toBeInTheDocument();
    expect(within(map).queryByRole("link", { name: /App development/ })).not.toBeInTheDocument();
    expect(within(map).queryByRole("link", { name: /Web app development/ })).not.toBeInTheDocument();
    expect(within(map).getByRole("button", { name: /Websites/ })).toHaveAttribute("aria-expanded", "true");
    // A group's name opens its page, its arrow opens and closes it, and you in the middle open your pages.
    expect(within(map).getByRole("link", { name: "Websites" })).toHaveAttribute("href", groupHref(SITE, "websites"));
    expect(within(map).getByRole("link", { name: /ronins\.co\.uk/ })).toHaveAttribute("href", yourPagesHref(SITE));
  });

  it("narrows its list of groups to the key topics a box counts, with Other never one of them (10 December 2026)", async () => {
    const other = { ...topic("odd-one", "Odd one", "other", 500, [9, 0, 0], 0) };
    vi.mocked(useQuery).mockImplementation(answerQueries({ "topicScreens:topicsHome": { ...HOME, topics: [...HOME.topics, other], groups: [...HOME.groups, { key: "other", name: "Other", topics: 1, pages: [1, 0, 0] }] } }));
    at("/app/insights/site_1/topics", "groups=BEHIND");
    renderPage(<TopicsPage />);
    const table = await screen.findByRole("table");
    expect(within(table).getByRole("link", { name: "Apps" })).toBeInTheDocument();
    expect(within(table).queryByRole("link", { name: "Other" })).toBeNull();
    expect(screen.getByRole("link", { name: /Key topics you rank in 2/ })).toBeInTheDocument();
    cleanup();
    at("/app/insights/site_1/topics", "groups=LEAD");
    renderPage(<TopicsPage />);
    expect(await screen.findByText("No group matches that.")).toBeInTheDocument();
    cleanup();
    at("/app/insights/site_1/topics");
    renderPage(<TopicsPage />);
    expect(within(await screen.findByRole("table")).getByRole("link", { name: "Other" })).toBeInTheDocument();
  });

  it("says on hover how many of each website's keywords are in Google's top 3, a group's added up (10 December 2026)", async () => {
    at("/app/insights/site_1/topics");
    const { container } = renderPage(<TopicsPage />);
    await screen.findByText("Your topic map");
    const map = container.querySelector('[data-map="mind"]') as HTMLElement;
    // Under the group's name, its bar and share: pointing there opens the hover.
    const bar = within(map).getByRole("link", { name: "Apps" }).parentElement?.nextElementSibling as HTMLElement;
    fireEvent.mouseMove(bar, { clientX: 100, clientY: 100 });
    const hover = screen.getByText("30 keywords, searched 357,650 times a month").parentElement as HTMLElement;
    expect([...hover.querySelectorAll("[data-readout-head]")].map((head) => head.textContent)).toEqual(["Covers", "Keywords", "Top 3", "Est. traffic"]);
    // ronins.co.uk: 13 of the 30 keywords, 2, 1 and 2 of them in the top 3 across its three topics, and 120 visits a month.
    expect(hover.textContent).toContain("ronins.co.uk43%135120");

    fireEvent.mouseLeave(bar);
    const leaf = within(map).getByText("App development").parentElement as HTMLElement;
    fireEvent.mouseMove(leaf, { clientX: 100, clientY: 100 });
    const one = screen.getByText("10 keywords, searched 67,220 times a month").parentElement as HTMLElement;
    expect([...one.querySelectorAll("[data-readout-head]")].map((head) => head.textContent)).toEqual(["Covers", "Keywords", "Top 3", "Est. traffic", "Pages"]);

    // A website that ranks with an estimate too small to save never reads as no visits.
    fireEvent.mouseLeave(leaf);
    fireEvent.mouseMove(within(map).getByText("What web apps are").parentElement as HTMLElement, { clientX: 100, clientY: 100 });
    expect((screen.getByText("10 keywords, searched 280,170 times a month").parentElement as HTMLElement).textContent).toContain("ronins.co.uk10%11<12");
  });

  it("swaps the mind map for the bubble map from the Map menu", async () => {
    at("/app/insights/site_1/topics");
    const asked: string[] = [];
    nav.replace = (href) => asked.push(href);
    const first = renderPage(<TopicsPage />);
    await screen.findByText("Your topic map");
    expect(first.container.querySelector('[data-map="mind"]')).not.toBeNull();
    expect(screen.getByText("Map: Mind map")).toBeInTheDocument();
    fireEvent.change(screen.getByRole("combobox", { name: "Map" }), { target: { value: "molecule" } });
    expect(asked).toEqual(["/app/insights/site_1/topics?map=molecule"]);
    first.unmount();

    at("/app/insights/site_1/topics", "map=molecule");
    const { container } = renderPage(<TopicsPage />);
    await screen.findByText("Map: Bubble map");
    expect(container.querySelector('[data-map="mind"]')).toBeNull();
    const bubbles = container.querySelector('[data-map="bubble"]') as HTMLElement;
    expect(within(bubbles).getByRole("link", { name: "App development" })).toBeInTheDocument();
    expect(screen.getByText("Size: Searches a month")).toBeInTheDocument();
    expect(screen.getByText(/Each bubble is a topic, sized by its searches a month\./)).toBeInTheDocument();
  });
});

describe("Topics' website menu (8 December 2026)", () => {
  it("lets a company with two websites pick the other, as Reports does", async () => {
    at("/app/insights/site_1/topics");
    vi.mocked(useQuery).mockImplementation(answerQueries({
      "topicScreens:topicsHome": HOME,
      "topicScreens:topicWebsites": [{ siteId: SITE, host: "ronins.co.uk", built: true }, { siteId: "site_2", host: "roninsapps.co.uk", built: false }],
    }));
    const asked: string[] = [];
    nav.push = (href) => asked.push(href);
    renderPage(<TopicsPage />);
    await screen.findByText("Your topic map");
    fireEvent.change(screen.getByRole("combobox", { name: "Website" }), { target: { value: "site_2" } });
    expect(asked).toEqual(["/app/insights/site_2/topics"]);
  });

  it("shows no menu for a company with one website", async () => {
    at("/app/insights/site_1/topics");
    vi.mocked(useQuery).mockImplementation(answerQueries({
      "topicScreens:topicsHome": HOME,
      "topicScreens:topicWebsites": [{ siteId: SITE, host: "ronins.co.uk", built: true }],
    }));
    renderPage(<TopicsPage />);
    await screen.findByText("Your topic map");
    expect(screen.queryByRole("combobox", { name: "Website" })).toBeNull();
  });
});

describe("A group's page, as drawn on 6 December 2026", () => {
  it("adds up its topics, says who covers them and lists its topics", async () => {
    at("/app/insights/site_1/topics/group/apps", "", { siteId: SITE, groupKey: "apps" });
    const { container } = renderPage(<GroupPage />);
    await screen.findByText("Who covers these topics");
    await expectApprovedLook(container, PLAN, "group", "Insights → Topical Authority → a group");

    expect(screen.getByText("How fully you and your tracked websites cover the topics in Apps on Google.")).toBeInTheDocument();
    expect(screen.getByText("chilliapple.co.uk covers 47%")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Topics Compared" })).toHaveAttribute("href", "/app/insights/site_1/topics");
    const table = screen.getByRole("table");
    // A topic has no page of its own: its name is plain words, and only Apps' topics are listed.
    expect(within(table).getByText("App development")).toBeInTheDocument();
    expect(within(table).queryByRole("link", { name: "App development" })).toBeNull();
    expect(within(table).queryByText("WordPress agencies")).toBeNull();
  });

  it("names the tracked websites its chart leaves out, and when they join", async () => {
    // kyan.com was added after the check, and the 21st tracked website is past the most one check compares.
    vi.mocked(useQuery).mockImplementation(answerQueries({
      "topicScreens:topicsHome": { ...HOME, waiting: { hosts: ["kyan.com", "cow-shed.com"], day: "2027-01-02", cut: ["tomandco.co.uk"] } },
    }));
    at("/app/insights/site_1/topics/group/apps", "", { siteId: SITE, groupKey: "apps" });
    renderPage(<GroupPage />);
    await screen.findByText("Who covers these topics");
    const said = (text: string) => screen.getAllByText((_, element) => element?.textContent?.includes(text) === true && element.children.length === 0).length > 0;
    expect(said("kyan.com and cow-shed.com weren't in your last check, so they're left out. They join the next one on 2 January 2027.")).toBe(true);
    expect(said("Only the 20 tracked websites added first can be in your topics, so tomandco.co.uk is left out.")).toBe(true);
  });

  it("shows the steps made from the pages themselves in place of the older advice, each page opening", async () => {
    vi.mocked(useQuery).mockImplementation(answerQueries({
      "topicScreens:topicsHome": HOME,
      "topicScreens:groupAdvice": {
        advice: { stand: "Where you stood.", steps: [] }, failed: null, faults: 0, running: false, again: false, advised: true, never: null,
        stepsIn: null,
        stand: ["You're ahead on \"web apps\", where /web-apps/ is number 3 and lightflows.co.uk is number 8."],
        steps: [{ title: "On /web-apps/, share your prices", paragraphs: ["See chilliapple.co.uk/app-costs/ for an example. lightflows.co.uk ranks for 2."] }],
      },
    }));
    at("/app/insights/site_1/topics/group/apps", "", { siteId: SITE, groupKey: "apps" });
    renderPage(<GroupPage />);
    expect(await screen.findByRole("button", { name: "On /web-apps/, share your prices" })).toBeInTheDocument();
    expect(within(document.querySelector('[data-part="step-list"]') as HTMLElement).getByRole("link", { name: "/web-apps/" })).toHaveAttribute("href", yourPageHref(SITE, "/web-apps/"));
    expect(screen.getByRole("link", { name: "chilliapple.co.uk/app-costs/" })).toHaveAttribute("href", groupSitePageHref(SITE, "apps", "chilliapple.co.uk", "/app-costs/"));
    expect(within(document.querySelector('[data-part="step-list"]') as HTMLElement).getByRole("link", { name: "lightflows.co.uk" })).toHaveAttribute("href", groupSiteHref(SITE, "apps", "lightflows.co.uk"));
    expect(screen.queryByText("Where you stood.")).toBeNull();
    // Where you stand comes first, above the steps, its pages and websites opening (10 December 2026).
    const stand = document.querySelector('[data-part="stand"]') as HTMLElement;
    expect(stand.textContent).toBe("You're ahead on \"web apps\", where /web-apps/ is number 3 and lightflows.co.uk is number 8.");
    expect(within(stand).getByRole("link", { name: "/web-apps/" })).toHaveAttribute("href", yourPageHref(SITE, "/web-apps/"));
    expect(within(stand).getByRole("link", { name: "lightflows.co.uk" })).toHaveAttribute("href", groupSiteHref(SITE, "apps", "lightflows.co.uk"));
    expect(stand.compareDocumentPosition(document.querySelector('[data-part="step-list"]') as HTMLElement) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    cleanup();

    // Topics shows what to do on every page, and a tracked website's page opens in the group it ranks in.
    at("/app/insights/site_1/topics");
    renderPage(<TopicsPage />);
    expect(await screen.findByText("What to do")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "chilliapple.co.uk/app-costs/" })).toHaveAttribute("href", groupSitePageHref(SITE, "apps", "chilliapple.co.uk", "/app-costs/"));
  });

  it("points to the group whose step covers its page, in place of the older advice", async () => {
    vi.mocked(useQuery).mockImplementation(answerQueries({
      "topicScreens:topicsHome": HOME,
      "topicScreens:groupAdvice": {
        advice: { stand: "Where you stood.", steps: [] }, steps: [], stand: [], stepsIn: { key: "websites", name: "Websites" }, failed: null, faults: 0, running: false, again: false, advised: true, never: null,
      },
    }));
    at("/app/insights/site_1/topics/group/apps", "", { siteId: SITE, groupKey: "apps" });
    renderPage(<GroupPage />);
    expect(await screen.findByText("See What to do in Websites")).toBeInTheDocument();
    expect(screen.getByText("One page on your website is for both Apps and Websites.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open Websites" })).toHaveAttribute("href", `${groupHref(SITE, "websites")}#what-to-do`);
    expect(screen.queryByText("Where you stood.")).toBeNull();
  });

  it("says it's being written again after the key topics change (10 December 2026)", async () => {
    vi.mocked(useQuery).mockImplementation(answerQueries({
      "topicScreens:topicsHome": HOME,
      "topicScreens:groupAdvice": { advice: null, steps: [], stand: [], stepsIn: null, unsure: false, failed: null, faults: 0, running: false, again: true, advised: false, never: null },
    }));
    at("/app/insights/site_1/topics/group/apps", "", { siteId: SITE, groupKey: "apps" });
    renderPage(<GroupPage />);
    expect(await screen.findByText("Your key topics have changed. What to do shows here once it's written.")).toBeInTheDocument();
  });

  it("says when the group isn't in the newest topics", async () => {
    at("/app/insights/site_1/topics/group/gone", "", { siteId: SITE, groupKey: "gone" });
    renderPage(<GroupPage />);
    expect(await screen.findByText("Group not found")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Topics Compared" })).toHaveAttribute("href", "/app/insights/site_1/topics");
  });
});

/** The topics a table lists, in its order: each row's first cell. */
const topicNames = (table: HTMLElement) => within(table).getAllByRole("row").slice(1).map((row) => within(row).getAllByRole("cell")[0]?.textContent ?? "");

describe("Every topic, as drawn on 6 December 2026", () => {
  it("shows where you stand in each group, then every topic in the business", async () => {
    at("/app/insights/site_1/topics/every");
    const { container } = renderPage(<EveryTopicPage />);
    await screen.findByText("Where you stand in each group");
    await expectApprovedLook(container, PLAN, "alltopics", "Insights → Topical Authority → Every topic");

    expect(screen.getByText("Every topic about your business, in every group. See how well you cover each one next to your tracked websites.")).toBeInTheDocument();
    const table = screen.getByRole("table");
    expect(within(table).getByText("WordPress agencies")).toBeInTheDocument();
    expect(within(table).queryByRole("link", { name: "WordPress agencies" })).toBeNull();
    expect(within(table).queryByText("Cheap flights")).toBeNull();
    // Most keywords missing first.
    const names = topicNames(table);
    expect(names[0]).toBe("What web apps are");
    // The topics left out are said, so the list never reads as every topic there is (8 December 2026).
    expect(screen.getByText(/1 topic isn't about your business, so it's left out\. It's Cheap flights\./)).toBeInTheDocument();
  });

  it("opens narrowed to the topics a box on Topics counts", async () => {
    // "Topics you cover best" opens it on the topics you lead.
    at("/app/insights/site_1/topics/every", "show=LEAD");
    renderPage(<EveryTopicPage />);
    await screen.findByText("Where you stand in each group");
    const table = screen.getByRole("table");
    const led = HOME.topics.filter((row) => row.inBusiness && row.sites[0]!.ranked > 0 && row.sites[0]!.ranked >= Math.max(...row.sites.map((site) => site.ranked))).map((row) => row.name);
    const listed = topicNames(table);
    expect(led.length).toBeGreaterThan(0);
    expect([...listed].sort()).toEqual([...led].sort());
  });
});
