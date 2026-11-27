import { cleanup, renderWithProviders as render, screen } from "@/src/test/renderWithProviders";
import { fireEvent, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useMutation, useQuery } from "convex/react";
import { answerQueries } from "@/src/test/siteViewFixtures";
import { structureFacts, type ListRow, type ReviewInput } from "@/convex/utils/structureReview";
import SiteStructureReviewPage from "./page";

/**
 * Site structure review's screen (site-structure-review-plan-2026-11-26.md phase 4), as the canvas drew it (version 8):
 * the page opens with every section closed to one line; a section opens to its words, charts and tables; a page's row
 * opens to what we found and what to do. A super admin approves; the client's users see only an approved review.
 */

const nav = vi.hoisted(() => ({ search: "site=hold_1" }));
vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
vi.mock("next/navigation", () => ({
  usePathname: () => "/app/insights/site-structure",
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({}),
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));

const SITE = "https://www.shop.test";
const row = (key: string, clicks: number, impressions: number, position: number, extra: Partial<ListRow> = {}): ListRow => ({ key, clicks, impressions, positionSum: position * impressions, ...extra });
const INPUT: ReviewInput = {
  span: { from: "2025-11-26", to: "2026-11-25" }, recent: { from: "2026-08-27", to: "2026-11-25" }, before: { from: "2026-05-28", to: "2026-08-26" },
  analytics: { from: "2025-11-26", to: "2026-11-25" }, saleWord: "SALES", currency: "GBP",
  pages: [
    row(`${SITE}/door-handles`, 300, 60_000, 14, { top: "door handles" }),
    row(`${SITE}/door-handles/on-a-rose`, 120, 9_000, 9, { top: "door handles on a rose" }),
    row(`${SITE}/blog/fit-a-latch`, 250, 30_000, 6, { top: "tubular latch" }),
  ],
  recentPages: [row(`${SITE}/door-handles/on-a-rose`, 50, 3_000, 9)],
  beforePages: [row(`${SITE}/door-handles/on-a-rose`, 20, 2_000, 10)],
  keywords: [
    row("door handles", 200, 50_000, 14, { top: `${SITE}/door-handles`, volume: 49_500 }),
    row("tubular latch", 90, 9_000, 6, { top: `${SITE}/blog/fit-a-latch`, volume: 1_900 }),
  ],
  pairs: [
    { keyword: "door handles", page: `${SITE}/door-handles`, clicks: 150, impressions: 40_000 },
    { keyword: "door handles", page: `${SITE}/door-handles/on-a-rose`, clicks: 50, impressions: 10_000 },
  ],
  landing: [{ path: "/door-handles/on-a-rose", visits: 2_400, sales: 24, worth: 609_700 }],
  kindOf: (path) => (path.startsWith("/door-handles") ? { id: "door", name: "Door handles" } : { id: "blog", name: "Blog" }),
  typeOf: (path) => (path.startsWith("/blog") ? "ARTICLE" : "CATEGORY"),
  titleOf: (path) => (path === "/door-handles/on-a-rose" ? "Door handles on a rose" : null),
};
const FACTS = structureFacts(INPUT);
const REVIEW = {
  review: { _id: "review_1", status: "WAITING", host: "www.shop.test", startedAt: 1, place: "DONE", madeAt: Date.UTC(2026, 10, 26), approvedAt: null, failedWhy: null },
  facts: FACTS,
  sections: [
    { id: "stands", closed: "Category pages bring most of your clicks.", paragraphs: ["Your category pages lead the way."] },
    { id: "sharing", closed: "Two door handle pages share one keyword.", paragraphs: ["Both pages show for door handles."] },
    { id: "door", closed: "Your Door handles page sits at position 14.", paragraphs: ["It leads for door handles."] },
  ],
  pages: [{ path: "/door-handles/on-a-rose", label: "CHANGE", found: "This page shares door handles with its parent.", do: ["Keep it for handles on a rose."] }],
  plan: {
    steps: [{ at: 1, when: "FIRST", title: "Give each page its own keyword", sections: ["sharing"], issue: "Two pages share a keyword.", pages: ["/door-handles/on-a-rose"], tasks: ["Pick one page.", "Link the other to it."], searches: 49_500 }],
    first: { says: ["One change would help most."], steps: [{ step: 1, words: "Give each page its own keyword." }] },
    tidy: ["Give every new page its own keyword."],
  },
};
const answer = (over: Record<string, unknown>) => ({ team: true, client: "Shop Ltd", shown: REVIEW, making: null, failed: null, ...over });

beforeEach(() => {
  nav.search = "site=hold_1";
  vi.mocked(useMutation).mockImplementation((() => vi.fn()) as never);
});
afterEach(() => {
  cleanup();
  vi.mocked(useQuery).mockReset();
  vi.mocked(useMutation).mockReset();
});

describe("Site structure review", () => {
  it("opens with every section closed to its main point, waiting for the team's approval", () => {
    vi.mocked(useQuery).mockImplementation(answerQueries({ "structureReviews:structureReview": answer({}) }));
    render(<SiteStructureReviewPage />);
    expect(screen.getByRole("heading", { name: "Site structure review" })).toBeInTheDocument();
    expect(screen.getByText("Waiting for your approval")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Approve and send to Shop Ltd" })).toBeInTheDocument();
    expect(screen.getByText("What to change first")).toBeInTheDocument();
    for (const line of ["Category pages bring most of your clicks.", "Two door handle pages share one keyword.", "Your Door handles page sits at position 14."]) {
      expect(screen.getByText(line)).toBeInTheDocument();
    }
    // Closed: no section's words, charts or tables are drawn.
    expect(screen.queryByText("It leads for door handles.")).toBeNull();
    expect(screen.queryByText("Door handles, page by page")).toBeNull();
  });

  it("opens a section to its words, charts and pages, and a page's row to what we found and what to do", () => {
    vi.mocked(useQuery).mockImplementation(answerQueries({ "structureReviews:structureReview": answer({}) }));
    render(<SiteStructureReviewPage />);
    fireEvent.click(screen.getByRole("button", { name: /Door handles.*Your Door handles page sits/ }));
    expect(screen.getByText("It leads for door handles.")).toBeInTheDocument();
    expect(screen.getByText("Where the keywords for Door handles sit on Google")).toBeInTheDocument();
    const table = screen.getByText("Door handles, page by page").closest("[data-part='table']") ?? document.body;
    expect(within(table as HTMLElement).getByText("Change it")).toBeInTheDocument();
    expect(screen.queryByText("This page shares door handles with its parent.")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Open Door handles on a rose" }));
    expect(screen.getByText("This page shares door handles with its parent.")).toBeInTheDocument();
    expect(screen.getByText("Keep it for handles on a rose.")).toBeInTheDocument();
  });

  it("shows a client's user only the approved review, with nothing to make or approve", () => {
    vi.mocked(useQuery).mockImplementation(answerQueries({ "structureReviews:structureReview": answer({ team: false, shown: { ...REVIEW, review: { ...REVIEW.review, status: "APPROVED", approvedAt: Date.UTC(2026, 10, 27) } } }) }));
    render(<SiteStructureReviewPage />);
    expect(screen.queryByText("Waiting for your approval")).toBeNull();
    expect(screen.queryByRole("button", { name: /Approve and send/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Make/ })).toBeNull();
    // The screen is the review: there is no PDF (26 November 2026).
    expect(screen.queryByRole("button", { name: /PDF/ })).toBeNull();
  });

  it("asks the team to make the first review, and says when one is being made", () => {
    vi.mocked(useQuery).mockImplementation(answerQueries({ "structureReviews:structureReview": answer({ shown: null }) }));
    render(<SiteStructureReviewPage />);
    expect(screen.getByRole("button", { name: "Make a review" })).toBeInTheDocument();
    cleanup();
    vi.mocked(useQuery).mockImplementation(answerQueries({ "structureReviews:structureReview": answer({ shown: null, making: { ...REVIEW.review, status: "MAKING", place: "PAGES:2", madeAt: null } }) }));
    render(<SiteStructureReviewPage />);
    expect(screen.getByText("Writing what we found on each page.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Make a review" })).toBeNull();
  });

  it("tells a client's user the review isn't ready yet", () => {
    vi.mocked(useQuery).mockImplementation(answerQueries({ "structureReviews:structureReview": answer({ team: false, shown: null }) }));
    render(<SiteStructureReviewPage />);
    expect(screen.getByText("Your site structure review isn't ready yet.")).toBeInTheDocument();
  });
});
