import { renderWithProviders as render, screen } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, it, vi } from "vitest";
import { useQuery } from "convex/react";

import { expectApprovedLook } from "@/src/test/lookOutline";
import { answerQueries } from "@/src/test/siteViewFixtures";
import { useScreenDay } from "@/src/test/realTime";
import SitePageRecordPage from "./page";

/**
 * A page's own screen holds to the look Anthony picked on 27 November 2026, Way 3 of the canvas "Top pages and a page's
 * own page, new look" (docs/plans/active/visibility-top-pages-and-page-detail-plan-2026-11-27.md): rendered with More
 * Handles' /cupboard-handles-knobs.html in English, it reads as the outline saved beside the board in
 * docs/plans/assets/visibility-top-pages-and-page-detail/look/.
 */

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
vi.mock("next/navigation", () => ({
  usePathname: () => "/app/sites/site_1/keywords/pages/page",
  useSearchParams: () => new URLSearchParams("path=%2Fcupboard-handles-knobs.html&period=last6Months"),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ siteId: "site_1" }),
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));

const PAGE = "/cupboard-handles-knobs.html";
const RECORD = {
  page: PAGE, kind: null, links: [], crawl: null, cited: { times: 0, questions: [] },
  rank: {
    url: `https://www.morehandles.co.uk${PAGE}`, keywords: 271, bestPosition: 2, top3: 16, traffic: 557.9, trafficValue: 491.6, topKeyword: "kitchen cupboard door handles",
    topKeywordVolume: 12_100, section: "/", pageRank: 154, referringDomains: 4, backlinks: 39, firstSeenDay: "2026-10-05", day: "2026-11-15", pageType: "CATEGORY",
  },
};
const CHECKS = {
  steps: [{ day: "2026-10-05", lastDay: "2026-10-05", ranking: 322, best: 1, pageOne: 57 }, { day: "2026-11-09", lastDay: "2026-11-15", ranking: 271, best: 2, pageOne: 48 }],
  searches: [{ keyword: "cupboard door handle", position: 2, before: 2, volume: 320, traffic: 11 }, { keyword: "cupboard and drawer handles", position: 3, before: 8, volume: 90, traffic: 4 }],
  visitsDay: "2026-11-15",
  tracked: [{ siteId: "site_2", host: "handles4u.co.uk", steps: [{ day: "2026-10-05", lastDay: "2026-10-05", pageOne: 49 }, { day: "2026-11-09", lastDay: "2026-11-15", pageOne: 41 }] }],
  links: { live: 5, websites: 1, preparing: false }, cut: null,
};

beforeEach(() => useScreenDay("2026-11-27"));
afterEach(() => vi.useRealTimers());

describe("a page's own screen's approved look", () => {
  it("Way 3", async () => {
    vi.mocked(useQuery).mockImplementation(answerQueries({
      "sites:getMySite": { host: "morehandles.co.uk", relationship: "OWNED", counts: {}, siteId: "site_1" },
      "siteRecords:pageRecord": RECORD,
      "sitePageChecks:pageChecks": CHECKS,
      "pageKinds:pageKindChoices": null,
    }));
    const { container } = render(<SitePageRecordPage />);
    await screen.findByText("Keywords in the top 10");
    await expectApprovedLook(container, "visibility-top-pages-and-page-detail", "Page3", "Visibility → a page's own page");
  });
});
