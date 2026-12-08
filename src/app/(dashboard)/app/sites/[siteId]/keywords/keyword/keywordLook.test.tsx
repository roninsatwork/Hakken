import { renderWithProviders as render, screen } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, it, vi } from "vitest";
import { useQuery } from "convex/react";

import { expectApprovedLook } from "@/src/test/lookOutline";
import { answerQueries } from "@/src/test/siteViewFixtures";
import { useScreenDay } from "@/src/test/realTime";
import SiteKeywordPage from "./page";

/**
 * A keyword's page holds to the look Anthony picked on 27 November 2026, Way 3 of the canvas "A keyword's page, new
 * look" (docs/plans/active/visibility-keyword-page-way-3-plan-2026-11-27.md): rendered with More Handles' door
 * handles in English, it reads as the outline saved beside the board in
 * docs/plans/assets/visibility-keyword-page-way-3/look/.
 */

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
vi.mock("next/navigation", () => ({
  usePathname: () => "/app/sites/site_1/keywords/keyword",
  useSearchParams: () => new URLSearchParams("keyword=door+handles&period=last6Months"),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ siteId: "site_1" }),
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));

const PLAN = "visibility-keyword-page-way-3";

const RECORD = {
  keyword: "door handles",
  rank: {
    band: "p11_20", change: 0, competitionLevel: "HIGH", cpc: 1, day: "2026-11-15", difficulty: 3, firstSeenDay: "2026-10-05",
    intent: "BUYING", page: "/door-handles.html", pageBacklinks: 3, pageRank: 187, pageReferringDomains: 1, position: 12,
    previousDay: "2026-10-05", previousPage: "/door-handles.html", previousPosition: 12, resultsCount: 206, searchIntent: "transactional",
    serpFeatures: ["popular_products", "people_also_ask", "local_pack"], status: "SAME", traffic: 266, trafficValue: 266,
    trend: [60500, 49500, 40500, 60500], url: "https://www.morehandles.co.uk/door-handles.html", volume: 49500,
  },
  search: {
    competitionLevel: "HIGH", cpc: 1, difficulty: 3, intent: "BUYING", resultsCount: 206, searchIntent: "transactional",
    serpFeatures: ["popular_products", "people_also_ask", "local_pack"], trend: [60500, 49500, 40500, 60500], volume: 49500,
  },
  tracked: null, checkedOnce: null, serp: null, features: [],
  rivals: [
    { siteId: "site_2", host: "handlestore.com", relationship: "TRACKED", position: 2, page: "/door-handles", day: "2026-11-15", checked: false },
    { siteId: "site_3", host: "doorhandlecompany.co.uk", relationship: "TRACKED", position: 4, page: "/", day: "2026-11-15", checked: false },
    { siteId: "site_4", host: "corston.com", relationship: "TRACKED", position: null, page: null, day: null, checked: false },
  ],
};
const checks = (position: number) => [
  { day: "2026-10-05", lastDay: "2026-10-05", position },
  { day: "2026-11-15", lastDay: "2026-11-15", position },
];

beforeEach(() => useScreenDay("2026-11-27"));
afterEach(() => vi.useRealTimers());

describe("a keyword's approved look", () => {
  it("Way 3", async () => {
    vi.mocked(useQuery).mockImplementation(answerQueries({
      "sites:getMySite": { host: "morehandles.co.uk", relationship: "OWNED", counts: {}, siteId: "site_1", rivalsNotChecked: [] },
      "siteRecords:keywordRecord": RECORD,
      "siteGoogle:searchPositionsAcross": [
        { siteId: "site_1", points: checks(12), weeklyBefore: null },
        { siteId: "site_2", points: checks(2), weeklyBefore: null },
        { siteId: "site_3", points: checks(4), weeklyBefore: null },
        { siteId: "site_4", points: [], weeklyBefore: null },
      ],
      "siteAngles:keywordAngle": null,
    }));
    const { container } = render(<SiteKeywordPage />);
    await screen.findByText("Tracked websites on this search");
    await expectApprovedLook(container, PLAN, "Keyword3", "Visibility → a keyword's page");
  });
});
