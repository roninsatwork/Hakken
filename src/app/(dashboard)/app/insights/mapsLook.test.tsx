import { cleanup, fireEvent, renderWithProviders as render, screen, waitFor, within } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { useMutation, useQuery } from "convex/react";
import type { Id } from "@/convex/_generated/dataModel";
import { answerQueries } from "@/src/test/siteViewFixtures";
import { AccessLevelProvider } from "@/src/ui/components/screens/AccessLevel";
import { expectApprovedLook } from "@/src/test/lookOutline";
import { readFixture } from "@/src/test/readFixture";
import { useScreenDay } from "@/src/test/realTime";
import { MapsProvider } from "./_components/maps/MapsContext";
import { mapLinksHref, mapPageHref, mapPagesHref, mapPlanHref, mapSearchHref, mapTopicHref } from "./_components/maps/mapHrefs";
import MapsPage from "./[siteId]/topical-maps/page";
import MapTopicPage from "./[siteId]/topical-maps/topic/[groupKey]/page";
import MapPlanPage from "./[siteId]/topical-maps/topic/[groupKey]/plan/page";
import MapLinksPage from "./[siteId]/topical-maps/topic/[groupKey]/links/page";
import MapPagesPage from "./[siteId]/topical-maps/pages/page";
import MapPagePage from "./[siteId]/topical-maps/topic/[groupKey]/page/[pageKey]/page";
import MapSearchPage from "./[siteId]/topical-maps/topic/[groupKey]/page/[pageKey]/search/page";

/**
 * Topical Maps' pages hold to the full map's canvas, agreed on 11 December 2026 (docs/plans/assets/topical-maps/, boards
 * Main, Topic, Plan, Links, Pages, Write, Guide, Improve, Have and Search; topical-maps-full-map-plan-2026-12-11.md): each
 * page, rendered with the canvas's stand-in map in English, reads as the outline saved beside its board, says its words and
 * opens each name's detail.
 */

const nav = vi.hoisted(() => ({
  pathname: "/app/insights/site_1/topical-maps",
  search: "",
  params: { siteId: "site_1" } as Record<string, string>,
  push: (() => undefined) as (href: string) => void,
}));

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ replace: vi.fn(), push: (href: string) => nav.push(href), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => nav.params,
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));

const PLAN = "topical-maps";
const SITE = "site_1";
const TOPIC = "mobile-apps";
const HOME = readFixture("standInMapHome");
const PAGE = readFixture("standInMapPage");
const GUIDE = readFixture("standInMapGuide");
const IMPROVE = readFixture("standInMapImprove");
const HAVE = readFixture("standInMapHave");
const LINKS = readFixture("standInMapLinks");
let wide: MockInstance | null = null;

function answer(home: unknown = HOME, page: unknown = PAGE) {
  vi.mocked(useQuery).mockImplementation(answerQueries({
    "topicalMapScreens:mapHome": home,
    "topicalMapScreens:mapPage": page,
    "topicalMapScreens:mapLinks": LINKS,
    "topicScreens:topicWebsites": [{ siteId: SITE, host: "ronins.example", built: true }],
  }));
}
function at(path: string, search = "", params: Record<string, string> = { siteId: SITE }) {
  nav.pathname = path;
  nav.search = search;
  nav.params = params;
}
const atPage = (key: string, search = "") => at(`/app/insights/site_1/topical-maps/topic/${TOPIC}/page/${key}${search ? "/search" : ""}`, search, { siteId: SITE, groupKey: TOPIC, pageKey: key });
const renderPage = (page: React.ReactElement) => render(<MapsProvider siteId={SITE as Id<"companyWebsites">}>{page}</MapsProvider>);

beforeEach(() => {
  useScreenDay("2026-12-11");
  vi.mocked(useQuery).mockReset();
  vi.mocked(useMutation).mockReset();
  nav.push = () => undefined;
  // The maps and charts draw in real pixels at their measured width: give them a laptop's.
  wide = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({ width: 1_200, height: 0, top: 0, left: 0, right: 1_200, bottom: 0, x: 0, y: 0, toJSON: () => ({}) });
  answer();
});
afterEach(() => {
  cleanup();
  wide?.mockRestore();
  vi.useRealTimers();
});

describe("Topical Maps, as the Main board", () => {
  it("reads as the board: four boxes on one line, the website's map and a row for each key topic", async () => {
    at("/app/insights/site_1/topical-maps");
    const { container } = renderPage(<MapsPage />);
    await screen.findByText("Your website's map");
    await expectApprovedLook(container, PLAN, "main", "Insights → Topical Maps");
    expect(screen.getByText("Every page each of your key topics needs on ronins.example. The pages that sell, and the guides and case studies that send readers to them.")).toBeInTheDocument();
    // Each box opens the list it counts; one page a person set opens that page.
    expect(screen.getByRole("link", { name: /^Searches you cover →.*18%/ })).toHaveAttribute("href", mapPagesHref(SITE));
    expect(screen.getByRole("link", { name: /^You have →/ })).toHaveAttribute("href", mapPagesHref(SITE, "have"));
    expect(screen.getByRole("link", { name: /^To write →/ })).toHaveAttribute("href", mapPagesHref(SITE, "write"));
    expect(screen.getByRole("link", { name: /^Changed by you →.*1/ })).toHaveAttribute("href", mapPageHref(SITE, TOPIC, "flutter-app-development"));
    const table = screen.getByRole("table");
    expect(within(table).getByRole("link", { name: "Mobile apps" })).toHaveAttribute("href", mapTopicHref(SITE, TOPIC));
    // The map: the website in the middle, each key topic opening its groups and each group its pages, as deep as they go.
    const map = container.querySelector('[data-map="pages"]') as HTMLElement;
    expect(within(map).getByRole("link", { name: /ronins\.example/ })).toHaveAttribute("href", mapPagesHref(SITE));
    expect(within(map).getByRole("link", { name: /^Web design/ })).toHaveAttribute("href", mapTopicHref(SITE, "web-design"));
  });

  it("shows a page's figures on hover, and opens and closes each level where it sits", async () => {
    at("/app/insights/site_1/topical-maps");
    const { container } = renderPage(<MapsPage />);
    await screen.findByText("Your website's map");
    const map = container.querySelector('[data-map="pages"]') as HTMLElement;
    // It starts with every box closed, only the key topics showing (12 December 2026): no page on it yet.
    expect(within(map).queryAllByRole("button", { name: /^Hide what's in / })).toEqual([]);
    expect(map.querySelector('a[href*="/page/"]')).toBeNull();
    const opener = within(map).getAllByRole("button", { name: /^Show what's in / })[0];
    fireEvent.click(opener);
    expect(opener).toHaveAttribute("aria-expanded", "true");
    const hider = within(map).getAllByRole("button", { name: /^Hide what's in / })[0];
    const before = within(map).getAllByRole("link").length;
    fireEvent.click(hider);
    expect(within(map).getAllByRole("link").length).toBeLessThan(before);
    fireEvent.click(screen.getByRole("button", { name: "Open every level" }));
    // Found by its address, not by role: a role query over every name on the whole map is slow.
    const page = map.querySelector<HTMLAnchorElement>('a[href*="/page/"]');
    expect(page).not.toBeNull();
    fireEvent.mouseMove(page as HTMLElement, { clientX: 100, clientY: 100 });
    expect(await screen.findByText("In your plan")).toBeInTheDocument();
  });

  // The whole map (11 December 2026: "i want a full and complete topiocal map in thje mindmap"): each key topic's main page is
  // on it, every page opens to the searches it's for, and one button opens every level.
  it("is the whole map: the main pages, every page's searches, and every level opened at once", async () => {
    at("/app/insights/site_1/topical-maps");
    const { container } = renderPage(<MapsPage />);
    await screen.findByText("Your website's map");
    const map = container.querySelector('[data-map="pages"]') as HTMLElement;
    // Counted by the links drawn, not by role: a role query over every name on the whole map is slow.
    const links = () => map.querySelectorAll("a").length;
    const linkTo = (href: string) => map.querySelector<HTMLAnchorElement>(`a[href="${href}"]`);
    const before = links();
    fireEvent.click(screen.getByRole("button", { name: "Open every level" }));
    // Every key topic, group, page and search: the 379 pages and each of their searches.
    expect(links()).toBeGreaterThanOrEqual(HOME.pages.length * 2);
    expect(linkTo(mapPageHref(SITE, TOPIC, TOPIC))).toHaveTextContent(/^Mobile apps/);
    const searchHref = `${mapPageHref(SITE, TOPIC, TOPIC)}/search?q=mobile%20app%20developers`;
    const search = linkTo(searchHref) as HTMLAnchorElement;
    expect(search).toHaveTextContent(/^mobile app developers/);
    fireEvent.mouseMove(search, { clientX: 100, clientY: 100 });
    expect(await screen.findByText("One of the searches Mobile apps is for.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close every level" }));
    // Closed again, it's as it started: the website and its key topics.
    expect(links()).toBe(before);
    // One page opens and closes its own searches where it sits.
    fireEvent.click(screen.getByRole("button", { name: "Open every level" }));
    fireEvent.click(screen.getByRole("button", { name: "Hide the searches for Mobile apps" }));
    expect(linkTo(searchHref)).toBeNull();
    expect(screen.getByRole("button", { name: "Open every level" })).toBeInTheDocument();
  });

  it("says a first map is being made, before there is one", async () => {
    answer({ host: "ronins.example", build: null, making: { startedAt: 0, stage: "PROPOSE", done: 3, topics: 9 }, stopped: null, topics: [], pages: [], covers: [] });
    at("/app/insights/site_1/topical-maps");
    renderPage(<MapsPage />);
    expect(await screen.findByText("Your first map is being made. 3 of 9 key topics are done so far.")).toBeInTheDocument();
  });
});

describe("A key topic's map, as the Topic board", () => {
  it("reads as the board: its cover month by month, its plan and links, its two-sided map and every page, with no What to do first", async () => {
    at(`/app/insights/site_1/topical-maps/topic/${TOPIC}`, "", { siteId: SITE, groupKey: TOPIC });
    const { container } = renderPage(<MapTopicPage />);
    await screen.findByText("See every month of your plan");
    await expectApprovedLook(container, PLAN, "topic", "Insights → Topical Maps → a key topic");
    expect(screen.getByText("Every page Mobile apps needs on your website. The pages that sell, and the guides and case studies that send readers to them.")).toBeInTheDocument();
    // What to do first is the eye's, when it's pressed (12 December 2026). The plan and the links open their own pages.
    expect(screen.queryByText("What to do first")).toBeNull();
    expect(screen.queryByRole("link", { name: "Improve Mobile apps." })).toBeNull();
    expect(screen.getByRole("link", { name: "See every month of your plan" })).toHaveAttribute("href", mapPlanHref(SITE, TOPIC));
    expect(screen.getByRole("link", { name: "See every link the map needs" })).toHaveAttribute("href", mapLinksHref(SITE, TOPIC));
    // The map's sides are named: pages that sell on the left, guides and case studies on the right.
    expect(screen.getByText("Pages that sell")).toBeInTheDocument();
    expect(screen.getByText("Guides and case studies")).toBeInTheDocument();
    // The key topic is in the middle, and its main page opens first among the pages that sell, with its searches.
    const map = container.querySelector('[data-map="pages"]') as HTMLElement;
    expect(within(map).getAllByRole("link").find((link) => link.getAttribute("href") === mapPageHref(SITE, TOPIC, TOPIC))).toHaveTextContent(/^Mobile apps/);
    expect(within(map).getByRole("link", { name: /^mobile app developers/ })).toBeInTheDocument();
    // Guides sit in the fold of the page that sells they send readers to, not in the list of rows.
    const table = screen.getByRole("table");
    expect(within(table).getByRole("link", { name: "iPhone app development" })).toHaveAttribute("href", mapPageHref(SITE, TOPIC, "iphone-app-development"));
    expect(within(table).queryByRole("link", { name: "How much does an iPhone app cost" })).toBeNull();
    fireEvent.click(within(table).getByRole("button", { name: "The pages under iPhone app development" }));
    const fold = container.querySelector('[data-part="fold-lines"]') as HTMLElement;
    expect(within(fold).getByRole("link", { name: "How much does an iPhone app cost" })).toHaveAttribute("href", mapPageHref(SITE, TOPIC, "how-much-does-an-iphone-app-cost"));
  });
});

describe("A key topic's plan, as the Plan board", () => {
  it("reads as the board: four boxes, the searches each month reaches and every page in the plan", async () => {
    vi.mocked(useMutation).mockReturnValue(vi.fn(async () => null) as never);
    at(`/app/insights/site_1/topical-maps/topic/${TOPIC}/plan`, "", { siteId: SITE, groupKey: TOPIC });
    const { container } = renderPage(<MapPlanPage />);
    await screen.findByText("Searches in your plan, month by month");
    await expectApprovedLook(container, PLAN, "plan", "Insights → Topical Maps → a key topic's plan");
    expect(screen.getByRole("link", { name: /^First month →.*January 2027/ })).toBeInTheDocument();
    const table = screen.getByRole("table");
    expect(within(table).getByRole("link", { name: "Mobile apps" })).toHaveAttribute("href", mapPageHref(SITE, TOPIC, TOPIC));
  });

  it("saves the pages a month for the website, and someone who can only read the page isn't offered it", async () => {
    const setPace = vi.fn(async () => null);
    vi.mocked(useMutation).mockReturnValue(setPace as never);
    at(`/app/insights/site_1/topical-maps/topic/${TOPIC}/plan`, "", { siteId: SITE, groupKey: TOPIC });
    renderPage(<MapPlanPage />);
    fireEvent.change(await screen.findByRole("combobox", { name: "Pages a month" }), { target: { value: "4" } });
    await waitFor(() => expect(setPace).toHaveBeenCalledWith({ siteId: SITE, pace: 4 }));
    cleanup();
    render(<AccessLevelProvider role="USER"><MapsProvider siteId={SITE as Id<"companyWebsites">}><MapPlanPage /></MapsProvider></AccessLevelProvider>);
    await screen.findByText("Searches in your plan, month by month");
    expect(screen.queryByRole("combobox", { name: "Pages a month" })).toBeNull();
  });
});

describe("A key topic's links, as the Links board", () => {
  it("reads as the board: three boxes, the links each page needs and every link, each page opening its own", async () => {
    at(`/app/insights/site_1/topical-maps/topic/${TOPIC}/links`, "", { siteId: SITE, groupKey: TOPIC });
    const { container } = renderPage(<MapLinksPage />);
    await screen.findByText("Links each page needs");
    await expectApprovedLook(container, PLAN, "links", "Insights → Topical Maps → a key topic's links");
    expect(screen.getByRole("link", { name: new RegExp(`^Links the map needs →.*${LINKS.length}`) })).toHaveAttribute("href", "#links");
    const table = screen.getByRole("table");
    expect(within(table).getAllByRole("link", { name: "iPhone app development" })[0]).toHaveAttribute("href", mapPageHref(SITE, TOPIC, "iphone-app-development"));
  });
});

describe("A map made before plans and links", () => {
  // Ronins' map on dev was made before the full map: its pages to write have no month and it has no links, which is never
  // "nothing to do" (11 December 2026).
  const old = { ...HOME, build: { ...HOME.build, full: false }, pages: HOME.pages.map((row: { month: string | null }) => ({ ...row, month: null })) };
  it("says its plan has no months, and its pages to write aren't planned rather than done", async () => {
    answer(old);
    at(`/app/insights/site_1/topical-maps/topic/${TOPIC}/plan`, "", { siteId: SITE, groupKey: TOPIC });
    renderPage(<MapPlanPage />);
    expect(await screen.findByText(/This map was made before plans, so none of its pages has a month/)).toBeInTheDocument();
    expect(screen.queryByText("Nothing to do on this map")).toBeNull();
    cleanup();
    at(`/app/insights/site_1/topical-maps/topic/${TOPIC}`, "", { siteId: SITE, groupKey: TOPIC });
    renderPage(<MapTopicPage />);
    expect((await screen.findAllByText("Not planned")).length).toBeGreaterThan(0);
    expect(screen.queryByText("There's nothing to write or improve on this map.")).toBeNull();
  });

  it("says it has no links, rather than none needed", async () => {
    answer(old);
    at(`/app/insights/site_1/topical-maps/topic/${TOPIC}/links`, "", { siteId: SITE, groupKey: TOPIC });
    renderPage(<MapLinksPage />);
    expect(await screen.findByText(/This map was made before links, so it has none/)).toBeInTheDocument();
  });
});

describe("Every page on your map, as the Pages board", () => {
  it("opens on the pages to write from the To write box, every key topic named", async () => {
    at("/app/insights/site_1/topical-maps/pages", "show=write");
    const { container } = renderPage(<MapPagesPage />);
    const table = await screen.findByRole("table");
    await expectApprovedLook(container, PLAN, "pages", "Insights → Topical Maps → Every page");
    expect(within(table).getAllByText("To write").length).toBeGreaterThan(0);
    // A page you have stays only for the pages to write folded under it.
    for (const have of within(table).queryAllByText("You have this")) expect(within(have.closest("tr") as HTMLElement).getByRole("button", { name: /^The pages under/ })).toBeInTheDocument();
    expect(within(table).getAllByRole("link", { name: "Mobile apps" }).map((link) => link.getAttribute("href"))).toContain(mapTopicHref(SITE, TOPIC));
  });

  it("opens on the pages a person set, from Changed by you", async () => {
    at("/app/insights/site_1/topical-maps/pages", "show=changed");
    renderPage(<MapPagesPage />);
    const table = await screen.findByRole("table");
    expect(within(table).getByRole("link", { name: "Flutter app development" })).toBeInTheDocument();
    expect(within(table).queryByRole("link", { name: "iPhone app development" })).toBeNull();
  });
});

describe("A page on a map, as the Write, Guide, Improve, Have and Search boards", () => {
  it("a page that sells, to write: its links, why it's there and its searches, with no brief, and saves the page a person says they have", async () => {
    const choose = vi.fn(async () => null);
    vi.mocked(useMutation).mockReturnValue(choose as never);
    atPage("iphone-app-development");
    const { container } = renderPage(<MapPagePage />);
    await screen.findByText("Why it's on your map");
    await expectApprovedLook(container, PLAN, "write", "Insights → Topical Maps → a page to write");
    expect(screen.getByText("A page that sells. It sits under Mobile apps.")).toBeInTheDocument();
    expect(screen.getByText(PAGE.why)).toBeInTheDocument();
    // What the page needs is the eye's, when it's pressed (12 December 2026).
    expect(screen.queryByText("What the page needs")).toBeNull();
    expect(screen.queryByText("Proof to add")).toBeNull();
    expect(screen.getByRole("link", { name: /^In your plan →.*June 2027/ })).toHaveAttribute("href", mapPlanHref(SITE, TOPIC));
    expect(screen.getByRole("link", { name: "See every link on the map." })).toHaveAttribute("href", mapLinksHref(SITE, TOPIC));
    const table = screen.getByRole("table");
    expect(within(table).getByRole("link", { name: "iphone app developers" })).toHaveAttribute("href", mapSearchHref(SITE, TOPIC, "iphone-app-development", "iphone app developers"));
    fireEvent.change(screen.getByRole("combobox", { name: "Your page for it" }), { target: { value: "/app-developers-london/" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Saved")).toBeInTheDocument();
    expect(choose).toHaveBeenCalledWith({ siteId: SITE, groupKey: TOPIC, key: "iphone-app-development", page: "/app-developers-london/" });
  });

  it("a guide to write names the page it sends readers to, and where its links go", async () => {
    answer(HOME, GUIDE);
    atPage("how-much-does-an-app-cost");
    const { container } = renderPage(<MapPagePage />);
    await screen.findByText("Why it's on your map");
    await expectApprovedLook(container, PLAN, "guide", "Insights → Topical Maps → a guide to write");
    expect(screen.getByText("A guide. It sends its readers to Mobile apps.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^It sends readers to →.*Mobile apps/ })).toHaveAttribute("href", mapPageHref(SITE, TOPIC, TOPIC));
    expect(screen.queryByText("What the page needs")).toBeNull();
  });

  it("a page to improve shows its place month by month, with What to change left to the eye", async () => {
    answer(HOME, IMPROVE);
    atPage("app-developers-london");
    const { container } = renderPage(<MapPagePage />);
    await screen.findByText("Your place on Google");
    await expectApprovedLook(container, PLAN, "improve", "Insights → Topical Maps → a page to improve");
    expect(screen.queryByText("What to change")).toBeNull();
    expect(screen.queryByText("Add a part on what an app costs in London.")).toBeNull();
    expect(screen.getByText(/If \/app-developers-london\/ isn.t your page for this, choose the right one and save/)).toBeInTheDocument();
    expect(screen.queryByText("Why it's on your map")).toBeNull();
  });

  it("a page you have, set by a person, says so", async () => {
    answer(HOME, HAVE);
    atPage("flutter-app-development");
    const { container } = renderPage(<MapPagePage />);
    await screen.findByText("Why it's on your map");
    await expectApprovedLook(container, PLAN, "have", "Insights → Topical Maps → a page you have");
    expect(screen.getByRole("link", { name: /^Your page →.*\/flutter-app-development\// })).toBeInTheDocument();
    expect(screen.queryByText("What the page needs")).toBeNull();
  });

  it("someone who can only read the page isn't asked to choose a page", async () => {
    atPage("iphone-app-development");
    render(<AccessLevelProvider role="USER"><MapsProvider siteId={SITE as Id<"companyWebsites">}><MapPagePage /></MapsProvider></AccessLevelProvider>);
    await screen.findByText("Why it's on your map");
    expect(screen.queryByText("Is this right?")).toBeNull();
    expect(screen.queryByRole("combobox", { name: "Your page for it" })).toBeNull();
  });

  it("a page a person said needs writing says so, not that they picked their closest page", async () => {
    answer(HOME, { ...PAGE, page: { ...PAGE.page, from: "PERSON", status: "WRITE" } });
    atPage("iphone-app-development");
    renderPage(<MapPagePage />);
    await screen.findByText("Why it's on your map");
    expect(screen.getByText("You said to write a new page for this")).toBeInTheDocument();
    expect(screen.getByText("You said this page needs writing. It stays that way each month while this page is on your map.")).toBeInTheDocument();
  });

  it("a map made with no Search Console figures says so, not that Google never showed the website", async () => {
    answer(HOME, { ...PAGE, searchConsole: false });
    atPage("iphone-app-development");
    renderPage(<MapPagePage />);
    await screen.findByText("Why it's on your map");
    expect(screen.getAllByText("Search Console had no figures when your map was made")[0]).toBeInTheDocument();
    expect(screen.getAllByTitle("Search Console had no figures when your map was made").length).toBeGreaterThan(0);
    expect(screen.queryByTitle(/no place for this search in the 3 months before/)).toBeNull();
  });

  it("a page with no searches says so, never that a figure is on its way", async () => {
    answer(HOME, { ...PAGE, searches: [], page: { ...PAGE.page, volume: null, searches: [] } });
    atPage("iphone-app-development");
    renderPage(<MapPagePage />);
    await screen.findByText("Why it's on your map");
    expect(screen.getByText("This page has no searches")).toBeInTheDocument();
    expect(screen.queryByText("None yet")).toBeNull();
  });

  it("a search's page names its place and the page it's for", async () => {
    answer(HOME, IMPROVE);
    atPage("app-developers-london", "q=app developers london");
    const { container } = renderPage(<MapSearchPage />);
    await screen.findByText(/^The page it's for/);
    await expectApprovedLook(container, PLAN, "search", "Insights → Topical Maps → a search");
    expect(screen.getByText("Google showed /app-developers-london/ most often")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /The page it's for.*App developers London/ })).toHaveAttribute("href", mapPageHref(SITE, TOPIC, "app-developers-london"));
  });
});
