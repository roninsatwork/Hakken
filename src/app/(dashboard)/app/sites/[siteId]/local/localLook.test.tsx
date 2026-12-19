import { cleanup, fireEvent, renderWithProviders as render, screen } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAction, useMutation, useQuery } from "convex/react";

import { answerQueries, convexPath } from "@/src/test/siteViewFixtures";
import { expectApprovedLook } from "@/src/test/lookOutline";
import LocalProfilePage from "./page";
import LocalOfficesPage from "./offices/page";
import LocalMapsPage from "./maps/page";
import LocalMapSearchPage from "./maps/search/page";
import LocalMarketPage from "./market/page";
import LocalListingsPage from "./listings/page";

/**
 * Visibility's Local screens hold to the looks Anthony approved on the canvas "Local, redone"
 * (docs/plans/active/local-redo-plan-2026-12-01.md; design-drift-plan D4): each screen, rendered with sample rows in
 * English, reads as the outline saved beside its board in docs/plans/assets/local-redo/look/. Every office side by side
 * wasn't redrawn (L7), so it keeps the outline of the first Local canvas, in docs/plans/assets/discovery-local-reputation-ai/.
 */

const nav = vi.hoisted(() => ({ pathname: "/app/sites/site_1/local", search: "" }));

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ siteId: "site_1" }),
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
// The 12-month chart names the platform in its download.
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));

const PLAN = "local-redo";
const FIRST_PLAN = "discovery-local-reputation-ai";
/** Twelve months, the newest last, with a figure only in the last two before this one: as Local's first months read. */
const MONTHS = ["2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"];
const months = <Point extends Record<string, number | null>>(recent: Point, none: Point) => MONTHS.map((month) => ({ month, ...(month === "2026-10" || month === "2026-11" ? recent : none) }));
const SITE = { host: "ronins.co.uk", placeLabel: "United Kingdom", counts: {} };

const row = (id: string, name: string, extra: Record<string, unknown> = {}) => ({
  listingId: id, source: "GOOGLE", name, address: "Parallel House, 32 London Rd, Guildford GU1 2AB", town: "Guildford",
  category: "Web Designer", websiteHost: `${id}.co.uk`, rating: 4.8, reviews: 127, photos: 34, claimed: true,
  url: `https://www.google.com/maps?cid=${id}`, ...extra,
});
const OFFICES = [{ listingId: "office_1", name: "Ronins", town: "Guildford" }, { listingId: "office_2", name: "Ronins Group", town: "London" }];
const DETAIL = (detail: string, verdict: string, text: string | null = null) => ({ detail, verdict, text, other: null, count: null, of: null, average: null, days: null });

const PROFILE = {
  offices: OFFICES,
  office: {
    row: row("office_1", "Ronins"),
    readAt: Date.UTC(2026, 9, 8),
    figures: { rivalsRating: 4.6, reviewsGained: 6, mapBox: { inBox: 4, of: 12 }, rivalsPhotos: 61 },
    details: [DETAIL("CLAIMED", "GOOD"), DETAIL("CATEGORY", "GOOD", "Web Designer"), DETAIL("PHOTOS", "FIX")],
    alsoLookAt: [
      { key: "office_1", listingId: "office_1", name: "Ronins", websiteHost: "ronins.co.uk", category: "Web Designer", rating: 4.8, reviews: 127, photos: 34, booking: false, mapBox: 4, you: true, watched: false },
      { key: "b1", listingId: "b1", name: "Brightside Digital", websiteHost: "brightside.co.uk", category: "Web Designer", rating: 4.9, reviews: 212, photos: 96, booking: true, mapBox: 9, you: false, watched: true },
    ],
    topics: [{ topic: "website design", reviews: 31 }, { topic: "communication", reviews: 18 }],
  },
};

const EVERY_OFFICE = {
  offices: [
    { ...row("office_1", "Ronins"), mapBox: { inBox: 4, of: 12 }, toFix: 3, reviewsGained: 6 },
    { ...row("office_2", "Ronins Group", { town: "London" }), mapBox: { inBox: 2, of: 9 }, toFix: 2, reviewsGained: 2 },
  ],
  searches: [
    { keyword: "web design agency london", volume: 1_900, places: [null, 9], top: ["Studio Eleven"] },
    { keyword: "seo agency", volume: 140, places: [6, 14], top: ["Kestrel Creative", "Studio Eleven"] },
  ],
};

const MAPS = {
  offices: OFFICES,
  office: OFFICES[0],
  depth: 20,
  figures: { inBox: 4, of: 12, inBoxChange: 1, averagePlace: 5.2, onMap: 10, notOnMap: 2, topMost: { name: "Brightside Digital", first: 5, you: false } },
  rows: [
    { keyword: "web design agency surrey", volume: 210, place: 1, change: 1, googlePosition: 2, top: "Ronins", topIsYou: true, checkedDay: "2026-10-08" },
    { keyword: "web design woking", volume: 90, place: 0, change: null, googlePosition: 18, top: "Woking Web Studio", topIsYou: false, checkedDay: "2026-10-08" },
  ],
};

const MAP_SEARCH = {
  office: OFFICES[0],
  keyword: "web design guildford",
  day: "2026-10-08",
  volume: 110,
  place: 2,
  change: 1,
  googlePosition: 3,
  boxRating: 4.8,
  boxReviews: 145,
  you: row("office_1", "Ronins"),
  businesses: [
    { ...row("b1", "Brightside Digital"), place: 1, reason: "Their website mentions \"web design guildford\"", you: false, watched: true, before: 1 },
    { ...row("office_1", "Ronins"), place: 2, reason: "31 reviews mention \"website design\"", you: true, watched: false, before: 3 },
  ],
  lines: [
    { key: "office_1", name: "Ronins", you: true, months: months({ rank: 2 }, { rank: null }) },
    { key: "b1", name: "Brightside Digital", you: false, months: months({ rank: 1 }, { rank: null }) },
  ],
};

const MARKET = {
  offices: OFFICES,
  km: 10,
  day: "2026-10-01",
  total: 64,
  rows: [
    { ...row("b1", "Brightside Digital"), metres: 1_200, mapBox: 9, you: false, watched: true },
    { ...row("b2", "Hilltop Websites", { websiteHost: null, claimed: false, reviews: 9 }), metres: 2_200, mapBox: 0, you: false, watched: false },
  ],
};

const LISTINGS = {
  on: true,
  ownSite: true,
  offices: [{ ...row("office_1", "Ronins"), linkedAt: Date.UTC(2026, 9, 1) }],
  rivals: [{ ...row("b1", "Brightside Digital"), againstTown: "Guildford", againstName: "Ronins", matched: false, linkedAt: Date.UTC(2026, 9, 1) }],
  finds: [{ source: "GOOGLE", name: "Ronins Guildford", looking: false, failed: false, total: null, rows: [{ ...row("b9", "Ronins Martial Arts"), linkedAs: null }] }],
  limits: { offices: 5, rivalsPerOffice: 5 },
};

const PROFILE_MONTHS = {
  lines: [
      { key: "office_1", name: "Ronins", you: true, months: months({ rating: 4.8, photos: 34, inPack: 4 }, { rating: null, photos: null, inPack: null }) },
      { key: "b1", name: "Brightside Digital", you: false, months: months({ rating: 4.9, photos: 96, inPack: 9 }, { rating: null, photos: null, inPack: null }) },
    ],
};
const MAPS_MONTHS = {
  lines: [
    { key: "office_1", name: "Ronins", you: true, months: months({ inPack: 4, average: 5.2 }, { inPack: null, average: null }) },
    { key: "b1", name: "Brightside Digital", you: false, months: months({ inPack: 9, average: 2.1 }, { inPack: null, average: null }) },
  ],
};
const MARKET_MONTHS = {
  lines: [
    { key: "office_1", name: "Ronins", you: true, months: months({ posts: 1, changes: 0 }, { posts: 0, changes: null }) },
    { key: "b1", name: "Brightside Digital", you: false, months: months({ posts: 4, changes: 2 }, { posts: 2, changes: null }) },
  ],
};

function answer(queries: Record<string, unknown>) {
  vi.mocked(useQuery).mockImplementation(answerQueries({ "sites:getMySite": SITE, ...queries }));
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

describe("Visibility → Local's approved looks", () => {
  it("Google Business Profile", async () => {
    at("/app/sites/site_1/local");
    answer({ "siteLocalProfile:businessProfile": PROFILE, "siteLocalProfile:profileMonths": PROFILE_MONTHS });
    const { container } = render(<LocalProfilePage />);
    await screen.findByText("Claimed by you");
    await expectApprovedLook(container, PLAN, "ProfileNew", "Visibility → Local → Google Business Profile");
  });

  it("Business profile, every office", async () => {
    at("/app/sites/site_1/local/offices");
    answer({ "siteLocalProfile:everyOffice": EVERY_OFFICE, "siteLocalProfile:businessProfile": PROFILE });
    const { container } = render(<LocalOfficesPage />);
    await screen.findByText("seo agency");
    await expectApprovedLook(container, FIRST_PLAN, "ProfileOffices", "Visibility → Local → Business profile, every office");
  });

  it("Local rankings", async () => {
    at("/app/sites/site_1/local/maps");
    answer({ "siteLocalMaps:mapRankings": MAPS, "siteLocalMaps:rankingMonths": MAPS_MONTHS });
    const { container } = render(<LocalMapsPage />);
    await screen.findByText("web design woking");
    await expectApprovedLook(container, PLAN, "RankingsNew", "Visibility → Local → Local rankings");
  });

  it("A search's own page", async () => {
    at("/app/sites/site_1/local/maps/search", "keyword=web+design+guildford&office=office_1");
    answer({ "siteLocalMaps:mapSearch": MAP_SEARCH });
    const { container } = render(<LocalMapSearchPage />);
    await screen.findByText("Brightside Digital");
    await expectApprovedLook(container, PLAN, "SearchNew", "Visibility → Local → A search's own page");
  });

  // Rating and Reviews joined Local rank on the search's chart (Seven tables made lean, 17 December 2026). Their months are
  // read apart, and only once Show picks one, so opening the page reads no more than before.
  it("A search's chart asks for ratings and reviews only once Show picks one", async () => {
    at("/app/sites/site_1/local/maps/search", "keyword=web+design+guildford&office=office_1");
    vi.mocked(useQuery).mockImplementation(answerQueries({ "sites:getMySite": SITE, "siteLocalMaps:mapSearch": MAP_SEARCH, "siteLocalMaps:mapSearchProfileMonths": [
      { key: "office_1", name: "Ronins", you: true, months: months({ rating: 4.8, reviews: 30 }, { rating: 4.9, reviews: 31 }) },
      { key: "b1", name: "Brightside Digital", you: false, months: months({ rating: 5, reviews: 12 }, { rating: 5, reviews: 14 }) },
    ] }));
    render(<LocalMapSearchPage />);
    await screen.findByText("Brightside Digital");
    const show = screen.getAllByRole("combobox", { name: "Show" }).find((menu) => [...(menu as HTMLSelectElement).options].some((option) => option.value === "reviews")) as HTMLSelectElement;
    expect([...show.options].map((option) => option.textContent)).toEqual(["Local rank", "Rating", "Reviews"]);
    const profileAsks = () => vi.mocked(useQuery).mock.calls.filter(([reference, args]) => args !== "skip" && convexPath(reference).endsWith("mapSearchProfileMonths")).length;
    expect(profileAsks()).toBe(0);
    fireEvent.change(show, { target: { value: "reviews" } });
    expect(profileAsks()).toBeGreaterThan(0);
  });

  it("Local competitors", async () => {
    at("/app/sites/site_1/local/market");
    answer({ "siteLocalMarket:localMarket": MARKET, "siteLocalMarket:competitorMonths": MARKET_MONTHS });
    const { container } = render(<LocalMarketPage />);
    await screen.findByText("Hilltop Websites");
    await expectApprovedLook(container, PLAN, "CompetitorsNew", "Visibility → Local → Local competitors");
  });

  it("Citations", async () => {
    at("/app/sites/site_1/local/listings");
    answer({ "siteLocalListings:localListings": LISTINGS });
    const { container } = render(<LocalListingsPage />);
    await screen.findByText("Guildford office");
    await expectApprovedLook(container, PLAN, "ListingsNew", "Visibility → Local → Citations");
  });
});
