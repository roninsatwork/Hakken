import { renderWithProviders as render, screen } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, it, vi } from "vitest";
import { useQuery } from "convex/react";

import { expectApprovedLook } from "@/src/test/lookOutline";
import { convexPath } from "@/src/test/siteViewFixtures";
import { useScreenDay } from "@/src/test/realTime";
import SiteOverviewPage from "./page";

/**
 * Visibility's Overview holds to the look Anthony approved on 28 November 2026, "Overview · Way 1 · The whole page" on
 * the canvas "Visibility Overview, three ways" (docs/plans/active/visibility-overview-way-1-plan-2026-11-28.md):
 * rendered in English, it reads as the outline saved beside the board in docs/plans/assets/visibility-overview-way-1/look/.
 */

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
vi.mock("next/navigation", () => ({
  usePathname: () => "/app/sites/site_1",
  useSearchParams: () => new URLSearchParams(""),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ siteId: "site_1" }),
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));

const PLAN = "visibility-overview-way-1";

const check = (day: string, extra: Record<string, unknown> = {}) => ({
  day, lastDay: day, rankedUp: 0, rankedDown: 0, rankedNew: 0, rankedLost: 0,
  estimatedTraffic: 899, rankedKeywordsTotal: 740, keywords: 740, domainRank: 291, backlinks: 6441, brokenBacklinks: 1,
  referringDomains: 486, linkingDomains: 503, aiOverviewRefs: 119, pages: 73,
  allBands: { p01_03: 57, p04_10: 201, p11_20: 150, p21_50: 192, p51_up: 140 },
  intentSplit: { branded: { searches: 9, visits: 52 }, buying: { searches: 438, visits: 438 }, researching: { searches: 288, visits: 398 }, other: { searches: 5, visits: 11 } },
  ai: [{ engine: "chatgpt", asked: 10, named: 1, recommended: 0 }, { engine: "perplexity", asked: 10, named: 5, recommended: 0 }],
  ...extra,
});
const line = (points: unknown[]) => [{ websiteId: "web_1", host: "ronins.co.uk", isYou: true, before: check("2026-09-29", { estimatedTraffic: 1896 }), points }];
const MONTHS = ["2025-12", "2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"];

beforeEach(() => useScreenDay("2026-11-28"));
afterEach(() => vi.useRealTimers());

describe("Visibility → Overview's approved look", () => {
  it("Way 1, the whole page", async () => {
    vi.mocked(useQuery).mockImplementation(((reference: unknown, args: unknown) => {
      if (args === "skip") return undefined;
      const name = convexPath(reference);
      if (name.endsWith("sites:getMySite")) return { host: "ronins.co.uk", relationship: "OWNED", counts: { questionsSetUp: true }, siteId: "site_1", latestDay: "2026-11-27", rivalsNotChecked: [], coverage: { whole: true, searches: { held: 784, total: 784 }, visits: { held: 1547, total: 1547 } }, holds: [] };
      if (name.endsWith("siteCharts:siteSeries")) {
        const step = (args as { step: string }).step;
        return step === "month" ? line(MONTHS.map((month) => ({ ...check(`${month}-01`), lastDay: `${month}-28` }))) : line([check("2026-10-05"), check("2026-10-12")]);
      }
      if (name.endsWith("siteOverview:overviewExtras")) {
        return {
          homePageRank: 411, aiOverviewPages: 34, aiOverviewCapped: false, assistants: [],
          pages: { total: 73, visits: 1547, capped: false, kinds: [], classified: null, visitBands: [{ band: "to100", pages: 71, visits: 770 }] },
          competitors: { found: 9, read: 56, readOf: 9855, you: { keywords: 784, visits: 1547 }, rivals: [{ siteId: "site_2", host: "chilliapple.co.uk", keywords: 1517, shared: 196, sharedVisits: 318, visits: 4847 }] },
        };
      }
      return undefined;
    }) as never);
    const { container } = render(<SiteOverviewPage />);
    await screen.findByText("Search and AI answers");
    await expectApprovedLook(container, PLAN, "OverviewWay1", "Visibility → Overview");
  });
});
