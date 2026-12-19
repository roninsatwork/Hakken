import { cleanup, fireEvent, renderWithProviders as render, screen, within } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useQuery } from "convex/react";
import { convexPath } from "@/src/test/siteViewFixtures";
import { readFixture } from "@/src/test/readFixture";
import CentralityPage from "./[siteId]/centrality/page";
import GroupPage from "./[siteId]/centrality/group/page";
import ListPage from "./[siteId]/centrality/list/page";
import type { CentralityFigures, CentralityRead } from "./_components/centrality/centralityPages";

/**
 * Insights → Harmonic Centrality (internal-links-build-plan-2026-12-19.md; the canvas's boards Site, Big, Group, List and
 * None): the map and table of a website's pages, a big website's groups, and what each box opens. Ronins' own figures of
 * 19 December 2026, and a made-up big website, as no big one has been read yet.
 */
const nav = vi.hoisted(() => ({ pathname: "/app/insights/site_1/centrality", search: "", push: vi.fn(), replace: vi.fn() }));
vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ replace: (href: string) => nav.replace(href), push: (href: string) => nav.push(href), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ siteId: "site_1" }),
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));

const RONINS = readFixture("roninsCentrality") as { pages: CentralityRead; figures: NonNullable<CentralityFigures> };
/** 500 pages in two classifications and one in none: past the 400 a website's map opens on one by one. */
const bigPages: CentralityRead["pages"] = Array.from({ length: 500 }, (_, at) => ({
  key: at === 0 ? "/" : `/p${at}`, page: at === 0 ? "/" : `/p${at}/`, rank: at + 1, links: 500 - at, depth: at === 0 ? 0 : at < 50 ? 1 : at < 300 ? 2 : 5, noLinks: null, via: at === 0 ? null : at < 50 ? "/" : `/p${1 + (at % 49)}/`,
}));
const BIG = {
  pages: { ...RONINS.pages, shown: { ...RONINS.pages.shown!, pages: 500, read: 500 }, pages: bigPages },
  figures: { ...RONINS.figures, kinds: [{ value: "products", label: "Products" }, { value: "guides", label: "Guides" }], pages: bigPages.map((page, at) => ({ key: page.key, kind: at % 10 === 9 ? "none" : at < 450 ? "products" : "guides", clicks: at === 1 ? 25 : 0 })) },
};

function at(page: "" | "/group" | "/list", search: string, pages: unknown, figures: unknown) {
  nav.pathname = `/app/insights/site_1/centrality${page}`;
  nav.search = search;
  vi.mocked(useQuery).mockImplementation(((reference: unknown, args: unknown) => {
    if (args === "skip") return undefined;
    const name = convexPath(reference);
    if (name.endsWith("insightsCentrality:centralityPages")) return pages;
    if (name.endsWith("insightsCentrality:centralityFigures")) return figures;
    if (name.endsWith("insightsCentrality:pageCentralityLinkers")) return [{ page: "/ai-consultancy/", words: "Automations", rank: 23, depth: 1 }];
    if (name.endsWith("topicScreens:topicWebsites")) return [{ siteId: "site_1", host: "ronins.example", built: true }];
    return undefined;
  }) as never);
}
const box = (name: string) => screen.getByText(name, { selector: "[data-part=figure] *" }).closest('[data-part="figure"]') as HTMLElement;
const rowsOf = (heading: RegExp) => within(screen.getByRole("columnheader", { name: heading }).closest("table") as HTMLElement).getAllByRole("row").slice(1);
const cells = (row: HTMLElement) => within(row).getAllByRole("cell").map((cell) => cell.textContent);

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  nav.push.mockClear();
  nav.replace.mockClear();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("a website whose every page fits on the map", () => {
  it("shows its four boxes, the map with every page as a link, and the table with the easiest first", async () => {
    at("", "", RONINS.pages, RONINS.figures);
    render(<CentralityPage />);
    expect(await screen.findByText("How easy it is to get to each page on ronins.example.")).toBeInTheDocument();
    for (const [name, value] of [["Pages", "142"], ["1 click", "52"], ["2 or 3 clicks", "88"], ["No links found", "1"]]) expect(box(name)).toHaveTextContent(value);
    const links = within(screen.getByRole("list", { name: "Every page on the map" })).getAllByRole("link");
    expect(links).toHaveLength(142);
    expect(cells(rowsOf(/Centrality/)[0])).toEqual(["/ux-design-agency/", "1st", "1", "67", "4"]);
    expect(within(rowsOf(/Centrality/)[0]).getByRole("link").getAttribute("href")).toContain("/app/insights/site_1/pages/page?key=%2Fux-design-agency");
    expect(screen.getByTitle(/Google in November 2026/)).toBeInTheDocument();
  });

  it("each box opens the table narrowed to its own pages", async () => {
    at("", "", RONINS.pages, RONINS.figures);
    render(<CentralityPage />);
    await screen.findByText("No links found", { selector: "[data-part=figure] *" });
    expect(box("2 or 3 clicks").getAttribute("href")).toBe("/app/insights/site_1/centrality?depth=2%2C3#pages");
    expect(box("No links found").getAttribute("href")).toBe("/app/insights/site_1/centrality?links=NONE#pages");
    cleanup();
    at("", "links=NONE", RONINS.pages, RONINS.figures);
    render(<CentralityPage />);
    await screen.findByText("No links found", { selector: "[data-part=figure] *" });
    expect(rowsOf(/Centrality/).map((row) => cells(row)[0])).toEqual(["/creative-digital-agency/"]);
  });

  it("opens on the page asked for, with the pages that link to it, and narrows the map by classification", async () => {
    at("", "page=%2Fai-agency", RONINS.pages, RONINS.figures);
    render(<CentralityPage />);
    const card = await screen.findByRole("complementary", { name: "The page you picked" });
    expect(card).toHaveTextContent("1 click from home. 23 pages link to it, leaving out your menu and footer. Out of your 142 pages, it's the 19th easiest to get to.");
    expect(within(card).getByRole("link", { name: "Open the page" }).getAttribute("href")).toContain("key=%2Fai-agency");
    expect(within(card).getByRole("button", { name: /ai-consultancy/ })).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: /Classification/ })[0]);
    expect(screen.getByRole("checkbox", { name: "Content hub" })).toBeChecked();
  });

  it("says when some pages couldn't be read, and drops Google clicks without Search Console", async () => {
    at("", "", { ...RONINS.pages, shown: { ...RONINS.pages.shown!, read: 130 } }, { ...RONINS.figures, clicksKept: false });
    render(<CentralityPage />);
    expect(await screen.findByText("130 of your 142 pages could be read, so some links may be missing.")).toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: /Google clicks/ })).not.toBeInTheDocument();
  });
});

describe("a big website", () => {
  it("opens on its groups, the most pages first, and each box opens a list of its pages", async () => {
    at("", "", BIG.pages, BIG.figures);
    render(<CentralityPage />);
    expect(await screen.findByText("Your pages in groups")).toBeInTheDocument();
    expect(rowsOf(/Page count/).map((row) => cells(row).slice(0, 2))).toEqual([["Products", "404"], ["Unclassified", "50"], ["Guides", "45"]]);
    expect(box("4 or more")).toHaveTextContent("200");
    expect(box("4 or more").getAttribute("href")).toContain("/app/insights/site_1/centrality/list?show=many");
    expect(within(rowsOf(/Page count/)[0]).getByRole("link").getAttribute("href")).toContain("/centrality/group?group=products");
  });

  it("a page asked for opens its own group's map", async () => {
    at("", "page=%2Fp460%2F", BIG.pages, BIG.figures);
    render(<CentralityPage />);
    await vi.dynamicImportSettled();
    expect(nav.replace.mock.calls[0][0]).toContain("/centrality/group?group=guides&page=%2Fp460%2F");
  });

  it("one group draws its easiest 400 with home, and its table has them all", async () => {
    at("/group", "group=products", BIG.pages, BIG.figures);
    render(<GroupPage />);
    expect(await screen.findByText("How easy it is to get to the 404 pages in this group on ronins.example.")).toBeInTheDocument();
    expect(screen.getByText("Your home page is in the middle. The map shows the 399 pages that are easiest to get to. The table has all 404.")).toBeInTheDocument();
    expect(within(screen.getByRole("list", { name: "Every page on the map" })).getAllByRole("link")).toHaveLength(400);
    expect(screen.getByText("Showing 1-25 of 404")).toBeInTheDocument();
  });

  it("a box's list names each page's classification and narrows to the ones ticked", async () => {
    at("/list", "show=many&kind=guides", BIG.pages, BIG.figures);
    render(<ListPage />);
    expect(await screen.findByText("4 or more clicks from home")).toBeInTheDocument();
    expect(screen.getByText("The 200 pages on ronins.example that are 4 or more clicks from your home page.")).toBeInTheDocument();
    expect(cells(rowsOf(/Centrality/)[0])).toEqual(["/p450/", "Guides", "451st", "50", "0"]);
    expect(screen.getByText("Showing 1-25 of 45")).toBeInTheDocument();
  });

  it("a group that's gone says so", async () => {
    at("/group", "group=gone", BIG.pages, BIG.figures);
    render(<GroupPage />);
    expect(await screen.findByText("No page on ronins.example is in this group now. Go back to see your groups.")).toBeInTheDocument();
  });
});

describe("a website with no map yet", () => {
  const none = { state: "NONE", shown: null, audit: null, pages: [] };
  it.each([
    ["no site audit", none, "Site audit hasn't been to ronins.example yet. The map shows here once it has."],
    ["an audit that couldn't open it", { ...none, audit: { day: "2026-10-20", pages: 1 } }, "Site audit couldn't open the pages on ronins.example on 20 October. The map shows here once it can."],
    ["pages not read yet", { ...none, audit: { day: "2026-12-02", pages: 90 } }, "The pages on ronins.example are read after the next Site audit. The map shows here then."],
    ["a read under way", { ...none, state: "READING" }, "The pages on ronins.example are being read now. The map shows here once they're in."],
    ["a read that failed", { ...none, state: "FAILED", audit: { day: "2026-12-02", pages: 90 } }, "The pages on ronins.example couldn't be read. They're tried again after the next Site audit."],
    ["Visibility off", { ...none, state: "OFF" }, "The map needs Site audit. That's part of Visibility, which is switched off for this company."],
  ])("says why: %s", async (_, pages, words) => {
    at("", "", pages, null);
    render(<CentralityPage />);
    expect(await screen.findByText(words)).toBeInTheDocument();
    expect(screen.queryByText("A map of your pages")).not.toBeInTheDocument();
  });
});
