import { renderWithProviders as render, screen, within } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useQuery } from "convex/react";

import { answerQueries } from "@/src/test/siteViewFixtures";
import { useScreenDay } from "@/src/test/realTime";
import SitePageRecordPage from "./page";

// The dates chosen live in the address, as the dates menu writes them: each test sets its own.
const address = vi.hoisted(() => ({ search: "" }));

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
// The shared mock, with the values a wording is given written after its key.
vi.mock("next-intl", async () => {
  const base = (await import("@/src/test/screenMocks")).nextIntl();
  return {
    ...base,
    useTranslations: (namespace: string) => {
      const t = (key: string, values?: Record<string, unknown>) => [`${namespace}.${key}`, ...Object.values(values ?? {})].join(" ");
      return Object.assign(t, { rich: t, has: () => true });
    },
  };
});
vi.mock("next/navigation", () => ({
  usePathname: () => "/app/sites/site_1/keywords/pages/page",
  useSearchParams: () => new URLSearchParams(address.search),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ siteId: "site_1" }),
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));

const PAGE = "/cupboard-handles-knobs.html";
/** More Handles' /cupboard-handles-knobs.html as dev held it on 27 November 2026, cut to a few of its searches. */
const RECORD = {
  page: PAGE, kind: null, links: [], crawl: null, cited: { times: 0, questions: [] },
  rank: {
    url: `https://www.morehandles.co.uk${PAGE}`, keywords: 271, bestPosition: 2, top3: 16, traffic: 557.9, trafficValue: 491.6, topKeyword: "kitchen cupboard door handles",
    topKeywordVolume: 12_100, section: "/", pageRank: 154, referringDomains: 4, backlinks: 39, firstSeenDay: "2026-10-05", day: "2026-11-15", pageType: "CATEGORY",
  },
};
const BOTH = [
  { day: "2026-10-05", lastDay: "2026-10-05", ranking: 322, best: 1, pageOne: 57 },
  { day: "2026-11-09", lastDay: "2026-11-15", ranking: 271, best: 2, pageOne: 48 },
];
const SEARCHES = [
  { keyword: "cupboard door handle", position: 2, before: 2, volume: 320, traffic: 11 },
  { keyword: "cupboard and drawer handles", position: 3, before: 8, volume: 90, traffic: 4 },
  { keyword: "handles for kitchen cupboard doors", position: null, before: 13, volume: 12_100, traffic: null },
];
const TRACKED = [
  { siteId: "site_2", host: "handles4u.co.uk", steps: [{ day: "2026-10-05", lastDay: "2026-10-05", pageOne: 49 }, { day: "2026-11-09", lastDay: "2026-11-15", pageOne: 41 }] },
  { siteId: "site_3", host: "handlestore.com", steps: [{ day: "2026-10-05", lastDay: "2026-10-05", pageOne: 20 }, { day: "2026-11-09", lastDay: "2026-11-15", pageOne: 18 }] },
];
const CHECKS = { steps: BOTH, searches: SEARCHES, visitsDay: "2026-11-15", tracked: TRACKED, links: { live: 5, websites: 1, preparing: false }, cut: null };
const OCTOBER = { ...CHECKS, steps: [BOTH[0]], visitsDay: null, searches: SEARCHES.map((row) => ({ ...row, position: row.before, before: row.before, traffic: null })), tracked: TRACKED.map((site) => ({ ...site, steps: [site.steps[0]] })) };

const LOADING = Symbol("loading");
function open(dates: string, checks: unknown = CHECKS) {
  address.search = `path=${encodeURIComponent(PAGE)}&${dates}`;
  vi.mocked(useQuery).mockImplementation(answerQueries({
    "sites:getMySite": { host: "morehandles.co.uk", relationship: "OWNED", counts: {}, siteId: "site_1" },
    "siteRecords:pageRecord": RECORD,
    "sitePageChecks:pageChecks": checks === LOADING ? undefined : checks,
    "pageKinds:pageKindChoices": null,
  }));
  return render(<SitePageRecordPage />);
}

beforeEach(() => {
  vi.mocked(useQuery).mockReset();
  useScreenDay("2026-11-27");
});
afterEach(() => vi.useRealTimers());

/**
 * A page's own screen, as Anthony picked it on 27 November 2026 (Way 3, visibility-top-pages-and-page-detail-plan-
 * 2026-11-27.md): every figure from a check follows the dates menu, visits are known for the newest check alone, the
 * links count only those still pointing at it, and the chart sets the page beside its tracked websites.
 */
describe("a page's own screen, Way 3", () => {
  it("says it's a page on the website, and counts its searches against the first check in the dates", () => {
    open("period=last6Months");
    expect(screen.getByRole("heading", { name: PAGE })).toBeInTheDocument();
    expect(screen.getByText("sites.pageRecord.description morehandles.co.uk")).toBeInTheDocument();
    expect(screen.getByText("271")).toBeInTheDocument();
    expect(screen.getByText("ui.change.fewer 51")).toBeInTheDocument();
    expect(screen.getAllByText(/^ui\.change\.against 5 October\./).length).toBeGreaterThan(0);
    expect(screen.getByText("ui.change.worse 1 1")).toBeInTheDocument();
    expect(screen.getByText("558")).toBeInTheDocument();
    expect(screen.getByText("sites.pageRecord.figures.visitsOn 15 November")).toBeInTheDocument();
  });

  it("on dates holding one older check says so, and leaves out the visits known for the newest check alone", () => {
    open("period=custom&from=2026-10-01&to=2026-10-31", OCTOBER);
    expect(screen.getAllByText("sites.pageRecord.figures.checkedOnce 5 October.").length).toBe(2);
    expect(screen.queryByText("558")).not.toBeInTheDocument();
    expect(screen.getByText("sites.pageRecord.figures.onlyNewest 15 November")).toBeInTheDocument();
    expect(screen.getByText("sites.pageRecord.searches.at 5 October")).toBeInTheDocument();
  });

  // All backlinks, which listed one page's links, came off with the Backlinks trim (backlinks-trim-2026-11-30.md): the
  // count stays, and opens nothing.
  it("counts the websites whose links still point at it", () => {
    open("period=last6Months");
    expect(screen.getByText("sites.pageRecord.figures.links 5")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /sites\.pageRecord\.figures\.linkingShort/ })).toBeNull();
    expect(screen.getByText("sites.pageRecord.figures.linkingShort")).toBeInTheDocument();
  });

  it("draws the page beside its tracked websites, behind a tick list that says only Tracked websites", () => {
    open("period=last6Months");
    expect(screen.getByRole("button", { name: "sites.pageRecord.chart.tracked" })).toBeInTheDocument();
    expect(screen.getByText("sites.pageRecord.chart.title")).toBeInTheDocument();
  });

  it("lists only the searches it ranks for at the newest check in the dates, best placed first", () => {
    open("period=last6Months");
    const table = screen.getByRole("columnheader", { name: "sites.pageRecord.searches.keyword" }).closest("table") as HTMLElement;
    const rows = within(table).getAllByRole("row").slice(1).map((row) => row.textContent ?? "");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain("cupboard door handle");
    expect(screen.queryByText("handles for kitchen cupboard doors")).not.toBeInTheDocument();
  });

  it("says what's known about the page in one card, the checks in the dates among it", () => {
    open("period=last6Months");
    expect(screen.getByText("sites.pageRecord.about.auditNotReached")).toBeInTheDocument();
    // AI answers left this screen for Generative Search (site-audit-redo-plan-2026-11-30.md).
    expect(screen.queryByText("sites.pageRecord.about.ai")).not.toBeInTheDocument();
    expect(screen.getByText("5 October sites.pageRecord.about.and 15 November")).toBeInTheDocument();
    expect(screen.getByTitle("sites.pageRecord.about.estimated")).toHaveTextContent("sites.pageRecord.about.searchesAMonth 12,100");
  });

  it("while its checks are still coming, shows it's loading, never that nothing was checked", () => {
    open("period=last6Months", LOADING);
    expect(document.querySelector("[aria-busy='true']")).not.toBeNull();
    expect(screen.queryByText(/sites\.pageRecord\.figures\.notChecked/)).not.toBeInTheDocument();
  });

});
