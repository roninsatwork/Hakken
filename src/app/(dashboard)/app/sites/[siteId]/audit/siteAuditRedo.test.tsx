import { cleanup, renderWithProviders as render, screen, within } from "@/src/test/renderWithProviders";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useMutation, useQuery } from "convex/react";
import { answerQueries } from "@/src/test/siteViewFixtures";
import SiteAuditProblemPage from "./problem/page";
import SiteAuditPagePage from "./page/page";
import PageLinkersPage from "./page/links/page";

/**
 * The site audit redo's screens (site-audit-redo-plan-2026-11-30.md): a problem's page lists each link where links are
 * the problem, and a page's own site audit shows its figures beside a typical page's and what's wrong on it.
 */
const nav = vi.hoisted(() => ({ pathname: "/app/sites/site_1/audit/problem", search: "" }));
vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ siteId: "site_1" }),
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));

const SITE = { host: "ronins.co.uk", placeLabel: "United Kingdom", counts: {}, siteId: "site_1", relationship: "OWNED" };
const AUDIT = {
  day: "2026-11-02", pagesCrawled: 176, maxPages: 1_000, pagesFound: 176, onPageScore: 95, linksInternal: 3_000, linksExternal: 120,
  cms: null, server: null, turnedAway: null,
  issues: [{ check: "https_to_http_links", pages: 2, severity: "ERROR" }, { check: "broken_links", pages: 1, severity: "ERROR" }],
};
const YEAR = [{ day: "2026-11-02", pagesCrawled: 176, onPageScore: 95, errors: 2, warnings: 0, notices: 0, issues: AUDIT.issues.map(({ check, pages }) => ({ check, pages })) }];
const figures = { redirectTo: null, loadMs: 300, sizeBytes: 325_000, words: 5_321, textRate: 0.1, duplicateMetaTags: [] };

/** A page's own site audit. */
const HUB_SEO = {
  day: "2026-11-02", page: "/hub/seo/", url: "https://ronins.co.uk/hub/seo/", statusCode: 200, score: 94.65, loadMs: 300, sizeBytes: 325_442, words: 5_321, inboundLinks: 11,
  redirectTo: null, duplicateMetaTags: ["generator"], textRate: 0.099, pagesAnswered: 160,
  typical: { score: 98.17, loadMs: 495, sizeBytes: 267_189, words: 1_804, inboundLinks: 14 },
  problems: [
    { check: "broken_links", severity: "ERROR", pages: 5 },
    { check: "duplicate_meta_tags", severity: "WARNING", pages: 158 },
  ],
  brokenLinks: [{ to: "https://ronins.co.uk/gone/", statusCode: 404 }],
  insecureLinks: [],
  history: [{ day: "2026-11-02", errors: 1, warnings: 1, notices: 0 }],
};
/** Its harmonic centrality, 12th of 176, from two pages that link to it and one 2 clicks away. */
const REACH = {
  state: "READY",
  shown: { day: "2026-12-19", pages: 176, read: 176, leftOut: 0, fromSitemap: true, auditWhole: true, auditDay: "2026-11-02", typicalLinks: 4, typicalDepth: 2 },
  page: { page: "/hub/seo/", read: true, rank: 12, links: 2, depth: 2, clicks: [2, 1, 0, 5], menuOnly: 3, noLinks: null },
  near: [{ page: "/seo-agency/", clicks: 1, words: "SEO guide" }, { page: "/hub/", clicks: 1, words: null }, { page: "/", clicks: 2, words: null }],
  nearCut: null,
};

function at(pathname: string, search: string, queries: Record<string, unknown>) {
  nav.pathname = pathname;
  nav.search = search;
  vi.mocked(useQuery).mockImplementation(answerQueries({ "sites:getMySite": SITE, "siteCrawl:siteAudit": AUDIT, "siteCrawl:siteAuditYear": YEAR, "sitePageReach:pageReach": null, ...queries }));
  vi.mocked(useMutation).mockImplementation((() => vi.fn(async () => null)) as never);
}

describe("the site audit redo", () => {
  afterEach(() => cleanup());

  it("a problem's page gives each insecure link a row, and says what the problem is but not what to do (12 December 2026)", async () => {
    at("/app/sites/site_1/audit/problem", "check=https_to_http_links", {
      "siteCrawlDetail:crawlProblemPages": {
        rows: [
          { page: "/cookies/", url: "https://ronins.co.uk/cookies/", statusCode: 200, brokenLinks: [], insecureLinks: [{ to: "http://www.aboutcookies.org/" }, { to: "http://tools.google.com/dlpage/gaoptout" }], ...figures },
          { page: "/hub/seo/", url: "https://ronins.co.uk/hub/seo/", statusCode: 200, brokenLinks: [], insecureLinks: [{ to: "http://web.dev/" }], ...figures },
        ],
        cut: null,
      },
    });
    render(<SiteAuditProblemPage />);
    // Another website's page by its address, its "http://" kept, as that's the problem, opening on that website.
    expect((await screen.findByText("http://web.dev/")).closest("a")?.getAttribute("href")).toBe("http://web.dev/");
    expect(screen.getByText("http://aboutcookies.org/")).toBeInTheDocument();
    const table = screen.getByRole("columnheader", { name: /^Link/ }).closest("table") as HTMLElement;
    expect(within(table).getAllByRole("row").slice(1)).toHaveLength(3);
    // The address to change each to is the eye's advice, when it's pressed, never a column here.
    expect(screen.queryByText("https://web.dev/")).not.toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "Change to" })).not.toBeInTheDocument();
    // What it means, in the problem's own words, with nothing to do, and no Answered column.
    expect(screen.getByText("These pages have links that start with http, not https. People who click one may be told the page isn't secure.")).toBeInTheDocument();
    expect(screen.queryByText("Answered")).not.toBeInTheDocument();
  });

  it("a broken link's row says the answer it gave", async () => {
    at("/app/sites/site_1/audit/problem", "check=broken_links", {
      "siteCrawlDetail:crawlProblemPages": {
        rows: [{ page: "/hub/seo/", url: "https://ronins.co.uk/hub/seo/", statusCode: 200, brokenLinks: [{ to: "https://ronins.co.uk/gone/", statusCode: 404 }], insecureLinks: [], ...figures }],
        cut: null,
      },
    });
    render(<SiteAuditProblemPage />);
    // The website's own page by its path, opening its page in Discovery (16 December 2026).
    const gone = await screen.findByText("/gone/");
    expect(gone.closest("a")?.getAttribute("href")).toContain("keywords/pages/page");
    expect(screen.queryByText("https://ronins.co.uk/gone/")).not.toBeInTheDocument();
    expect(screen.getByText("Not found (404)")).toBeInTheDocument();
  });

  it("a page's own site audit shows its figures beside a typical page's, and what's wrong on it", async () => {
    at("/app/sites/site_1/audit/page", `path=${encodeURIComponent("/hub/seo/")}`, {
      "siteCrawlDetail:crawlPageAudit": HUB_SEO,
    });
    render(<SiteAuditPagePage />);
    await screen.findByText("Page score");
    expect(screen.getByText("Typical page 98")).toBeInTheDocument();
    expect(screen.getByText("Typical page 267 KB")).toBeInTheDocument();
    // A link to the website's own page reads as its path.
    expect(screen.getByTitle("Links to /gone/ · Not found (404)")).toBeInTheDocument();
    expect(screen.getByTitle("The generator tags appear twice")).toBeInTheDocument();
    expect(screen.getByText("Problems on this page")).toBeInTheDocument();
    // Without Insights its pages aren't read for links, so the menu's count stays and there's no part for them.
    expect(screen.getByText("Links in")).toBeInTheDocument();
    expect(screen.queryByText("Harmonic centrality")).not.toBeInTheDocument();
  });

  it("shows how easy the page is to get to, its internal links opening the pages that link to it (19 December 2026)", async () => {
    at("/app/sites/site_1/audit/page", `path=${encodeURIComponent("/hub/seo/")}`, { "siteCrawlDetail:crawlPageAudit": HUB_SEO, "sitePageReach:pageReach": REACH });
    render(<SiteAuditPagePage />);
    expect(await screen.findByText("Harmonic centrality")).toBeInTheDocument();
    expect(screen.getByText("12th")).toBeInTheDocument();
    // One number for internal links: the menu's count goes.
    expect(screen.queryByText("Links in")).not.toBeInTheDocument();
    expect(screen.getByText("Internal links").closest("a")?.getAttribute("href")).toContain("/audit/page/links?path=%2Fhub%2Fseo%2F");
    expect(screen.getByText("5 other pages are 4 clicks away or more.")).toBeInTheDocument();
    // Insights' map with this page picked.
    expect(screen.getByText("Centrality").closest("a")?.getAttribute("href")).toBe("/app/insights/site_1/centrality?page=%2Fhub%2Fseo%2F");
  });

  it("says why when nothing links to the page, when some pages couldn't be read and when the read failed", async () => {
    const page = (reach: unknown) => at("/app/sites/site_1/audit/page", `path=${encodeURIComponent("/hub/seo/")}`, { "siteCrawlDetail:crawlPageAudit": HUB_SEO, "sitePageReach:pageReach": reach });
    page({ ...REACH, shown: { ...REACH.shown, read: 170 }, page: { ...REACH.page, links: 0, clicks: [0, 0, 0, 0], noLinks: "MENU" }, near: [] });
    render(<SiteAuditPagePage />);
    expect(await screen.findByText("Only your menu or footer links to /hub/seo/.")).toBeInTheDocument();
    expect(screen.getByText("170 of your 176 pages could be read, so some links may be missing.")).toBeInTheDocument();
    cleanup();
    page({ state: "NONE", shown: null, page: null, near: [], nearCut: null });
    render(<SiteAuditPagePage />);
    expect(await screen.findByText("Nothing to show yet. Your pages are read after your next Site audit.")).toBeInTheDocument();
  });

  it("a page in the sitemap the site audit never reached still shows its place and why nothing links to it", async () => {
    at("/app/sites/site_1/audit/page", `path=${encodeURIComponent("/hub/seo/")}`, { "siteCrawlDetail:crawlPageAudit": null, "sitePageReach:pageReach": { ...REACH, page: { ...REACH.page, links: 0, depth: null, clicks: [0, 0, 0, 0], menuOnly: 175, noLinks: "NONE" }, near: [] } });
    render(<SiteAuditPagePage />);
    expect(await screen.findByText("The newest site audit didn't reach this page, so its score and problems aren't known.")).toBeInTheDocument();
    expect(screen.getByText("Site audit found no link to /hub/seo/ on your website.")).toBeInTheDocument();
    // Nothing gets there through the menu either, so it's never a count.
    expect(screen.queryByText("175")).not.toBeInTheDocument();
  });

  it("lists the pages that link to a page, with the words they link with, each opening its own site audit", async () => {
    at("/app/sites/site_1/audit/page/links", `path=${encodeURIComponent("/hub/seo/")}`, {
      "sitePageReach:pageLinkers": [{ page: "/hub/", words: "", rank: 40, depth: 1 }, { page: "/seo-agency/", words: "SEO guide", rank: 3, depth: 1 }],
    });
    render(<PageLinkersPage />);
    expect(await screen.findByText("The 2 pages that link to /hub/seo/, leaving out your menu and footer.")).toBeInTheDocument();
    const rows = screen.getAllByRole("row").slice(1);
    expect(rows.map((row) => within(row).getAllByRole("cell").map((cell) => cell.textContent))).toEqual([["/seo-agency/", "SEO guide", "3rd", "1"], ["/hub/", "A picture", "40th", "1"]]);
    expect(screen.getByText("/seo-agency/").closest("a")?.getAttribute("href")).toContain("/audit/page?path=%2Fseo-agency%2F");
  });

  it("a page the newest site audit didn't reach says so", async () => {
    at("/app/sites/site_1/audit/page", `path=${encodeURIComponent("/gone/")}`, { "siteCrawlDetail:crawlPageAudit": null });
    render(<SiteAuditPagePage />);
    expect(await screen.findByText("The newest site audit didn't reach this page, so there's nothing to show for it yet.")).toBeInTheDocument();
  });
});
