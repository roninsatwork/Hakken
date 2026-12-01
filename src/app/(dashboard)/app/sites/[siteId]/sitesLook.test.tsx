import { cleanup, renderWithProviders as render, screen } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, it, vi } from "vitest";
import { useAction, useMutation, useQuery } from "convex/react";

import { answerQueries } from "@/src/test/siteViewFixtures";
import { expectApprovedLook } from "@/src/test/lookOutline";
import SiteAuditPage from "./audit/page";

/**
 * Visibility → Websites' screens hold to the looks Anthony approved
 * (design-drift-plan D4): each screen, rendered with sample rows in English,
 * reads as the outline saved beside its board (Site audit's in docs/plans/assets/site-audit-redo/look/). Tracked
 * fan-out queries' look went with Google results on 30 November 2026 (google-results-removal-2026-11-30.md).
 */

const nav = vi.hoisted(() => ({ pathname: "/app/sites/site_1", search: "" }));

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ siteId: "site_1" }),
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));

const SITE = { host: "acme-shop.test", placeLabel: "United Kingdom", counts: {} };

function answer(queries: Record<string, unknown>) {
  vi.mocked(useQuery).mockImplementation(answerQueries(queries));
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

describe("Visibility → Websites' approved looks", () => {
  it("Site audit, the newest site audit and each visit's problems over 12 months (site-audit-redo-plan-2026-11-30.md)", async () => {
    at("/app/sites/site_1/audit");
    answer({
      "sites:getMySite": { ...SITE, siteId: "site_1", relationship: "OWNED" },
      "siteCrawl:siteAudit": {
        day: "2026-09-28", pagesCrawled: 175, maxPages: 1_000, pagesFound: 175, onPageScore: 95, linksInternal: 3_000, linksExternal: 120,
        cms: "wp rocket", server: null, turnedAway: null, issues: [{ check: "https_to_http_links", pages: 8, severity: "ERROR" }],
      },
      "siteCrawl:siteAuditYear": [
        { day: "2026-09-28", pagesCrawled: 175, onPageScore: 95, errors: 4, warnings: 11, notices: 9, issues: [{ check: "https_to_http_links", pages: 8 }] },
      ],
    });
    const { container } = render(<SiteAuditPage />);
    await screen.findByText("Secure pages linking to insecure ones");
    await expectApprovedLook(container, "site-audit-redo", "SiteAudit", "Visibility → Websites → Site audit");
  });
});
