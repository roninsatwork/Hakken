import { cleanup, renderWithProviders as render, screen, within } from "@/src/test/renderWithProviders";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useMutation, useQuery } from "convex/react";
import { answerQueries } from "@/src/test/siteViewFixtures";
import SiteAuditProblemPage from "./problem/page";
import SiteAuditPagePage from "./page/page";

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

function at(pathname: string, search: string, queries: Record<string, unknown>) {
  nav.pathname = pathname;
  nav.search = search;
  vi.mocked(useQuery).mockImplementation(answerQueries({ "sites:getMySite": SITE, "siteCrawl:siteAudit": AUDIT, "siteCrawl:siteAuditYear": YEAR, ...queries }));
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
      "siteCrawlDetail:crawlPageAudit": {
        day: "2026-11-02", page: "/hub/seo/", url: "https://ronins.co.uk/hub/seo/", statusCode: 200, score: 94.65, loadMs: 300, sizeBytes: 325_442, words: 5_321, inboundLinks: 11,
        redirectTo: null, duplicateMetaTags: ["generator"], textRate: 0.099,
        typical: { score: 98.17, loadMs: 495, sizeBytes: 267_189, words: 1_804, inboundLinks: 14 },
        problems: [
          { check: "broken_links", severity: "ERROR", pages: 5 },
          { check: "duplicate_meta_tags", severity: "WARNING", pages: 158 },
        ],
        brokenLinks: [{ to: "https://ronins.co.uk/gone/", statusCode: 404 }],
        insecureLinks: [],
        history: [{ day: "2026-11-02", errors: 1, warnings: 1, notices: 0 }],
      },
    });
    render(<SiteAuditPagePage />);
    await screen.findByText("Page score");
    expect(screen.getByText("Typical page 98")).toBeInTheDocument();
    expect(screen.getByText("Typical page 267 KB")).toBeInTheDocument();
    // A link to the website's own page reads as its path.
    expect(screen.getByTitle("Links to /gone/ · Not found (404)")).toBeInTheDocument();
    expect(screen.getByTitle("The generator tags appear twice")).toBeInTheDocument();
    expect(screen.getByText("Problems on this page")).toBeInTheDocument();
  });

  it("a page the newest site audit didn't reach says so", async () => {
    at("/app/sites/site_1/audit/page", `path=${encodeURIComponent("/gone/")}`, { "siteCrawlDetail:crawlPageAudit": null });
    render(<SiteAuditPagePage />);
    expect(await screen.findByText("The newest site audit didn't reach this page, so there's nothing to show for it yet.")).toBeInTheDocument();
  });
});
