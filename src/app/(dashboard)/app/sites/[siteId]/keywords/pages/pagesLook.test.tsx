import { renderWithProviders as render, screen } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, it, vi } from "vitest";
import { useQuery } from "convex/react";

import { expectApprovedLook } from "@/src/test/lookOutline";
import { answerQueries } from "@/src/test/siteViewFixtures";
import { useScreenDay } from "@/src/test/realTime";
import SitePagesPage from "./page";

/**
 * Top pages holds to the look Anthony kept on 27 November 2026 ("the pages overview page is good"), board "Main" of the
 * canvas "Top pages and a page's own page, new look" (docs/plans/active/visibility-top-pages-and-page-detail-plan-
 * 2026-11-27.md): today's layout with its table lean and its filters as tick lists, rendered in English, reads as the
 * outline saved in docs/plans/assets/visibility-top-pages-and-page-detail/look/.
 */

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
vi.mock("next/navigation", () => ({
  usePathname: () => "/app/sites/site_1/keywords/pages",
  useSearchParams: () => new URLSearchParams("period=last6Months"),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ siteId: "site_1" }),
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));

const ROW = {
  url: "https://www.morehandles.co.uk/cupboard-handles-knobs.html", section: "/", keywords: 271, bestPosition: 2, top3: 16, topKeyword: "kitchen cupboard door handles",
  topKeywordVolume: 12_100, firstSeenDay: "2026-10-05", day: "2026-11-15", aiEngines: [], aiTimes: 0, traffic: 558, trafficValue: null, pageRank: 154, referringDomains: 4, backlinks: 39,
};

beforeEach(() => useScreenDay("2026-11-27"));
afterEach(() => vi.useRealTimers());

describe("Top pages' approved look", () => {
  it("today's layout, lean", async () => {
    vi.mocked(useQuery).mockImplementation(answerQueries({
      "sites:getMySite": { host: "morehandles.co.uk", relationship: "OWNED", counts: {}, siteId: "site_1", holds: [], checkDays: ["2026-11-15"] },
      "pageKinds:pageKindChoices": [{ id: "class_cupboard", name: "Cupboard Handles", type: "PRODUCT" }],
      "siteKeywords:listSections": { rows: [{ section: "/" }, { section: "/hinges/" }] },
      "siteKeywords:listPages": { rows: [{ ...ROW, _id: "page_1", page: "/cupboard-handles-knobs.html", pageType: "CATEGORY", kind: "class_cupboard" }], total: 817, page: 1, pages: 33, size: 25, cut: null },
      "siteCharts:siteSeries": [{ isYou: true, host: "morehandles.co.uk", points: [{ day: "2026-11-09", lastDay: "2026-11-15", pages: 817, estimatedTraffic: 9905 }] }],
      "siteKeywords:pageFigures": null,
    }));
    const { container } = render(<SitePagesPage />);
    await screen.findByText("/cupboard-handles-knobs.html");
    await expectApprovedLook(container, "visibility-top-pages-and-page-detail", "Main", "Visibility → Top pages");
  });
});
