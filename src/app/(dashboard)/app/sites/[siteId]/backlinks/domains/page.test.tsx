import { renderWithProviders as render, screen, within } from "@/src/test/renderWithProviders";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useQuery } from "convex/react";

import { answerQueries } from "@/src/test/siteViewFixtures";
import SiteReferringDomainsPage from "./page";

const nav = vi.hoisted(() => ({ pathname: "/app/sites/site_1/backlinks/domains", search: "" }));

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
vi.mock("next-intl", async () => (await import("@/src/test/screenMocks")).nextIntl());
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ siteId: "site_1" }),
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));

const SITE = { host: "ronins.co.uk", siteId: "site_1", holds: [], checkDays: ["2026-12-02"], counts: {}, rivals: [] };

/** ronins.co.uk's two strongest linking websites, as the board drew them on 17 December 2026. */
const DOMAINS = {
  rows: [
    { domain: "mei.org.uk", rank: 264, backlinks: 1981, firstSeen: "2025-11-15", lostDate: null, status: "LIVE", spamScore: 0, day: "2026-12-02", brokenBacklinks: 0, referringPages: 1981, nofollowPages: 0 },
    { domain: "hurtwoodhouse.com", rank: 229, backlinks: 851, firstSeen: "2025-10-02", lostDate: null, status: "LIVE", spamScore: 25, day: "2026-12-02", brokenBacklinks: 0, referringPages: 851, nofollowPages: 0 },
  ],
  total: 2, page: 1, pages: 1, size: 25, cut: null, preparing: false, seen: { says: [], steps: [] },
};

/**
 * Referring domains' lean table (Seven tables made lean, 17 December 2026): the website and four more, under its numbered
 * bar. First seen is under the linking website's own title, which the row opens, and in the download.
 */
describe("Referring domains", () => {
  beforeEach(() => {
    vi.mocked(useQuery).mockReset();
    vi.mocked(useQuery).mockImplementation(answerQueries({ "sites:getMySite": SITE, "siteLinkLists:listReferringDomains": DOMAINS }));
  });

  it("is lean: Domain, Domain rank, Backlinks, Spam score and Status, under its numbered bar", async () => {
    render(<SiteReferringDomainsPage />);
    const table = await screen.findByRole("table");
    expect(within(table).getAllByRole("columnheader").map((cell) => cell.textContent?.trim()).filter(Boolean)).toEqual(["domain", "rank", "backlinks", "spam", "status"].map((key) => `sites.backlinksDomains.columns.${key}`));
    expect(within(table).queryByText("sites.backlinksDomains.columns.firstSeen")).toBeNull();
    expect(screen.getByRole("heading", { name: "sites.backlinksDomains.tableTitle" }).closest('[data-part="section-bar"]')).not.toBeNull();
    // Each website opens its own page.
    expect(within(table).getByRole("link", { name: "mei.org.uk" })).toHaveAttribute("href", expect.stringContaining("/app/sites/site_1/backlinks/domains/domain"));
  });
});
