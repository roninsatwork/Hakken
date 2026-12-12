import { cleanup, renderWithProviders as render, screen, waitFor } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAction, useMutation, useQuery } from "convex/react";

import { answerQueries } from "@/src/test/siteViewFixtures";
import { expectApprovedLook } from "@/src/test/lookOutline";
import { openHakkenSees } from "@/src/test/openHakkenSees";
import ReviewsPage from "./page";
import ReviewPage from "./review/page";
import CompetitorReviewsPage from "./rivals/page";
import ReviewSentimentPage from "./say/page";

/**
 * Visibility's Reviews screens hold to the looks Anthony approved on 1 December 2026 (docs/plans/active/reviews-redo-plan-
 * 2026-12-01.md; the canvas saved in docs/plans/assets/reviews-redo/, "Yes, build it"): each screen, rendered with sample
 * rows in English, reads as the outline saved beside its board in docs/plans/assets/reviews-redo/look/.
 */

const nav = vi.hoisted(() => ({ pathname: "/app/sites/site_1/reviews", search: "" }));

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ siteId: "site_1" }),
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));

const PLAN = "reviews-redo";
/** The lines of what code found in the page's figures, as the eye's panel shows them. */
const findingsInPanel = () => [...document.querySelectorAll("[data-part='sees-finding']")].map((line) => (line.textContent ?? "").trim());
const SITE = { host: "ronins.co.uk", placeLabel: "United Kingdom", counts: {} };
const OFFICES = [{ listingId: "office_1", name: "Ronins", town: "Guildford" }, { listingId: "office_2", name: "Ronins Group", town: "London" }];
const MONTHS = ["2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"];
const month = (total: number, step = 0) => MONTHS.map((entry, at) => ({ month: entry, new: step && at % 4 === 0 ? 1 : 0, total: total + (step ? Math.floor(at / 4) : 0) }));

const review = (id: string, day: string, stars: number, text: string | null, extra: Record<string, unknown> = {}) => ({
  listingId: "office_1", id, day, stars, text, name: "Sarah K.", guide: false, replyDay: null, replyRough: false, topics: ["team"], ...extra,
});

const YOURS = {
  offices: OFFICES,
  listings: [{ listingId: "office_1", source: "GOOGLE", town: "Guildford", rating: 4.9 }],
  figures: { googleRating: 4.9, otherRatings: [], total: 15, newIn: 0, waiting: 14, oldestWaitingDays: 1182, replied: 1, fiveStar: 0.87 },
  competitors: { count: 3, ratingLow: 4.9, ratingHigh: 5, fiveStar: 0.97, mostReplied: { name: "The Website Space", share: 1 } },
  months: month(15),
  years: month(15),
  topics: ["creativity", "project", "skills", "team"],
  rows: [
    review("r1", "2024-08-13", 5, null, { name: "Garry Davenport", guide: true }),
    review("r2", "2024-01-18", 5, "I've known Anthony and Ronins for just over a year, and working with them has always been a pleasure.", { name: "Jake Liddell", guide: true }),
    review("r3", "2023-09-06", 5, "The end result exceeded our expectations.", { name: "Gerardo Serrador", replyDay: "2023-10-09", replyRough: true }),
  ],
  seen: { says: [{ code: "waiting", a: 14, b: 1182 }, { code: "noneInYear" }], steps: [] },
};

const REVIEW = {
  found: true,
  office: { listingId: "office_1", name: "Ronins", town: "Guildford", source: "GOOGLE" },
  review: {
    id: "r2", day: "2024-01-18", stars: 5, text: "I've known Anthony and Ronins for just over a year, and working with them has always been a pleasure.",
    name: "Jake Liddell", guide: true, replyDay: null, replyRough: false, topics: [{ topic: "team", praise: true, praisedIn: 12 }],
  },
  average: 4.9,
  reviews: 15,
  profileUrl: "https://www.google.com/maps?cid=123",
};

const SAY = {
  offices: OFFICES,
  reviews: 15,
  competitors: 3,
  withWords: 13,
  read: 13,
  unread: 0,
  topics: [
    { topic: "team", praise: 12, complaints: 0, complaintsThisYear: 0, competitors: 5, topCompetitor: { name: "Lightflows", reviews: 5 }, newest: "2024-01-18" },
    { topic: "skills", praise: 12, complaints: 0, complaintsThisYear: 0, competitors: 0, topCompetitor: null, newest: "2024-01-16" },
    { topic: "social media agency", praise: 0, complaints: 0, complaintsThisYear: 0, competitors: 9, topCompetitor: { name: "Air Social", reviews: 9 }, newest: null },
  ],
  seen: { says: [{ code: "praised", text: "team", a: 12 }], steps: [] },
};

const business = (listingId: string, name: string, extra: Record<string, unknown> = {}) => ({
  listingId, name, source: "GOOGLE", you: false, rating: 5, reviews: 65, newIn: 2, replied: 0.96, newest: "2026-11-03", stars: [0, 0, 1, 1, 63], ...extra,
});
const RIVALS = {
  offices: OFFICES,
  office: OFFICES[0],
  rows: [
    business("rival_1", "Air Social"),
    business("rival_2", "The Website Space", { rating: 4.9, reviews: 39, newIn: 3, replied: 1, newest: "2026-08-20", stars: [0, 0, 1, 0, 38] }),
    business("office_1", "Ronins", { you: true, rating: 4.9, reviews: 15, newIn: 0, replied: 0.07, newest: "2024-08-13", stars: [0, 0, 0, 2, 13] }),
  ],
  months: MONTHS,
  lines: [
    { listingId: "office_1", name: "Ronins", you: true, total: MONTHS.map(() => 15), new: MONTHS.map(() => 0) },
    { listingId: "rival_1", name: "Air Social", you: false, total: MONTHS.map((_, at) => 63 + (at > 9 ? at - 9 : 0)), new: MONTHS.map((_, at) => (at > 9 ? 1 : 0)) },
  ],
  seen: { says: [{ code: "place", a: 3, b: 3 }], steps: [] },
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

describe("Visibility → Reviews' approved looks", () => {
  it("Reviews", async () => {
    at("/app/sites/site_1/reviews", "office=office_1");
    answer({ "siteReviews:yourReviews": YOURS, "siteReviews:competitorReviewMonths": { newIn: 5, lines: [{ key: "rival_1", name: "Air Social", months: month(63, 1) }] } });
    const { container } = render(<ReviewsPage />);
    await screen.findByText("Jake Liddell");
    await expectApprovedLook(container, PLAN, "ReviewsNew", "Visibility → Reviews");
  });

  it("A review's own page", async () => {
    at("/app/sites/site_1/reviews/review", "review=office_1:r2");
    answer({ "siteReviews:reviewRecord": REVIEW });
    const { container } = render(<ReviewPage />);
    await screen.findByText("Jake Liddell");
    // The reply is written only when the eye is pressed, and shown in its panel (12 December 2026).
    expect(screen.queryByText("A reply you can post")).not.toBeInTheDocument();
    expect(screen.queryByText("Copy reply")).not.toBeInTheDocument();
    // Its eye, since 12 December 2026: what its boxes show, never the reviewer's name or words (eyeData/visibilityReview.ts).
    await openHakkenSees();
    await waitFor(() => expect(findingsInPanel()).toEqual(["Praise for team: 12 of the 15 reviews.", "This review: 5 star rating. Your average: 4.9."]));
    expect(findingsInPanel().join(" ")).not.toMatch(/Jake|Liddell|pleasure/);
    await expectApprovedLook(container, PLAN, "ReviewNew", "Visibility → Reviews → a review's own page");
  });

  it("Review sentiment", async () => {
    at("/app/sites/site_1/reviews/say", "office=office_1");
    answer({ "siteReviews:whatCustomersSay": SAY });
    const { container } = render(<ReviewSentimentPage />);
    await screen.findAllByText("Social media agency");
    await expectApprovedLook(container, PLAN, "SentimentNew", "Visibility → Reviews → Review sentiment");
  });

  it("Competitor reviews", async () => {
    at("/app/sites/site_1/reviews/rivals");
    answer({ "siteReviews:reviewsAgainstRivals": RIVALS });
    const { container } = render(<CompetitorReviewsPage />);
    await screen.findByText("Guildford office (you)");
    await expectApprovedLook(container, PLAN, "CompetitorsNew", "Visibility → Reviews → Competitor reviews");
  });
});
