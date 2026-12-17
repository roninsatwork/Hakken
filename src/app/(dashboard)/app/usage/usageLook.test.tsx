import { act, cleanup, fireEvent, renderWithProviders as render, screen, within } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { usePaginatedQuery, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import type { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";

import { expectApprovedLook } from "@/src/test/lookOutline";
import { useScreenDay } from "@/src/test/realTime";
import { answerQueries } from "@/src/test/siteViewFixtures";
import UsageOverviewPage from "./page";
import UsageByWorkPage from "./work/page";
import UsageByWebsitePage from "./websites/page";
import UsageStatementPage from "./statement/page";
import UsageChargePage from "./charge/[chargeId]/page";

/**
 * Usage holds to the looks Anthony approved on the "Usage for your clients" canvas, version 14, on 23 November 2026
 * (docs/plans/active/usage-for-clients-plan-2026-11-23.md): each page, rendered with sample rows in English, reads as
 * the outline saved beside its board in docs/plans/assets/usage-for-clients/look/. Every table is lean, one line a
 * row, and each row opens its own page.
 */

const nav = vi.hoisted(() => ({ pathname: "/app/usage", search: "", params: {} as Record<string, string>, replace: vi.fn(), push: vi.fn() }));

vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ replace: nav.replace, push: nav.push, back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => nav.params,
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/ui/components/layout/Header", () => ({ default: () => null }));
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));

const PLAN = "usage-for-clients";
/** The Overview's look since its chart got its own dates (usage-chart-dates-plan-2026-12-02.md, Way 2). */
const CHART_PLAN = "usage-chart-dates";
const DAY = 86_400_000;
const OCT = Date.UTC(2026, 9, 1);
const own = { websiteId: "web_own" as Id<"websites">, host: "ronins.co.uk", relationship: "owned" as const, iconUrl: null };
const rival = { websiteId: "web_kota" as Id<"websites">, host: "kota.co.uk", relationship: "tracked" as const, iconUrl: null };

const SUMMARY: NonNullable<FunctionReturnType<typeof api.creditUsage.usageSummary>> = {
  month: "2026-10",
  startsAt: OCT,
  endsAt: Date.UTC(2026, 10, 1),
  days: 31,
  today: 20,
  plan: { granted: 1000, left: 457, endsAt: Date.UTC(2026, 10, 1) },
  bought: { left: 0, nextEndsAt: null, nextEndsLeft: 0 },
  owed: 0,
  used: 543,
  counting: 0,
  byDay: [49, 16, 4, 4, 117, 21, 9, 6, 9, 4, 4, 124, 9, 16, 4, 6, 4, 4, 124, 9, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  previous: { month: "2026-09", granted: 1000, byDay: Array.from({ length: 30 }, () => 16), used: 480 },
  nextPlan: 1000,
  packs: null,
  kinds: [
    { kind: "aiAnswers", credits: 300, runs: 3, people: 0, counting: 0 },
    { kind: "rankings", credits: 104, runs: 26, people: 0, counting: 0 },
    { kind: "keywordResearch", credits: 90, runs: 18, people: 2, counting: 0 },
    { kind: "sees", credits: 24, runs: 3, people: 1, counting: 0 },
    { kind: "assistant", credits: 14, runs: 14, people: 1, counting: 0 },
    { kind: "backlinks", credits: 10, runs: 1, people: 0, counting: 0 },
  ],
  websites: [
    { website: own, credits: 427, runs: 25, people: 1, counting: 0, kinds: ["rankings", "aiAnswers", "sees", "backlinks"], previousCredits: 390 },
    { website: null, credits: 104, runs: 32, people: 2, counting: 0, kinds: ["keywordResearch", "assistant"], previousCredits: 60 },
    { website: rival, credits: 12, runs: 3, people: 0, counting: 0, kinds: ["rankings"], previousCredits: 30 },
  ],
  sections: [
    { section: "visibility", credits: 414, runs: 30, counting: 0, pages: 0 },
    { section: "keywordResearch", credits: 90, runs: 18, counting: 0, pages: 0 },
    { section: "searchConsole", credits: 24, runs: 3, counting: 0, pages: 2 },
    { section: "assistant", credits: 14, runs: 14, counting: 0, pages: 0 },
  ],
  lines: [],
  prices: [],
  forecast: { booked: 152, pace: 55, leftAtEnd: 250 },
};

type Line = FunctionReturnType<typeof api.creditUsage.usageStatement>["page"][number];
const line = (id: string, at: number, extra: Partial<Line>): Line => ({
  id: id as never,
  at,
  entry: "charge" as const,
  kind: null,
  source: null,
  website: null,
  user: null,
  how: "scheduled" as const,
  units: 0,
  out: 0,
  in: 0,
  balance: null,
  detail: null,
  reason: null,
  before: null,
  counting: false,
  from: [{ source: "plan" as const, month: "2026-10", startsAt: OCT }],
  batch: null,
  section: null,
  screen: null,
  page: null,
  app: null,
  tool: null,
  period: null,
  ...extra,
});

/** The month's figures, as `usageStatementTotals` gives them. */
const TOTALS: NonNullable<FunctionReturnType<typeof api.creditUsage.usageStatementTotals>> = {
  month: "2026-10",
  opening: 37,
  closing: 957,
  planIn: 1000,
  otherIn: 0,
  used: 40,
  ended: 37,
  counting: 0,
  people: [{ userId: "user_anthony" as Id<"users">, name: "Anthony Basker" }, { userId: "user_priya" as Id<"users">, name: "Priya Shah" }],
};

/** The month's lines, as the statement's pages give them. */
const LINES = [
  line("c1", OCT, { entry: "ended", source: "plan", how: "automatic", out: 37, balance: 0, from: [{ source: "plan", month: "2026-09", startsAt: Date.UTC(2026, 8, 1) }], batch: { source: "plan", month: "2026-09", startsAt: Date.UTC(2026, 8, 1), endsAt: OCT } }),
  line("c2", OCT, { entry: "grant", source: "plan", how: "automatic", in: 1000, balance: 1000, from: [], batch: { source: "plan", month: "2026-10", startsAt: OCT, endsAt: Date.UTC(2026, 10, 1) } }),
  line("c3", OCT + 2 * 3_600_000, { kind: "rankings", section: "visibility", website: own, user: "Anthony Basker", units: 1000, out: 4, balance: 996 }),
  line("c4", OCT + 6 * 3_600_000, { kind: "sees", section: "searchConsole", screen: "searchConsole.ctrCurve", website: own, user: "Anthony Basker", how: "byHand", units: 1, out: 8, balance: 988 }),
  line("c5", OCT + 10 * 3_600_000, { kind: "keywordResearch", section: "keywordResearch", user: "Priya Shah", how: "byHand", units: 2, out: 10, balance: 978, detail: "“web design agency bradford”, “shopify web design”" }),
  line("c6", OCT + 19 * DAY, { kind: "assistant", section: "assistant", user: "Anthony Basker", how: "byHand", units: 1, out: 1, balance: 977, detail: "Pages losing most clicks" }),
];

/** The chart's days: October's, as the summary's, and one in September. */
const DAYS: NonNullable<FunctionReturnType<typeof api.creditUsage.usageDays>> = {
  days: [{ day: "2026-09-15", credits: 30 }, ...SUMMARY.byDay.slice(0, 20).map((credits, index) => ({ day: `2026-10-${String(index + 1).padStart(2, "0")}`, credits })).filter((row) => row.credits > 0)],
  counting: 0,
  today: "2026-10-20",
};

function at(pathname: string, search = "", params: Record<string, string> = {}) {
  nav.pathname = pathname;
  nav.search = search;
  nav.params = params;
}

/** The statement's pages: every line at once, and nothing more to read. */
function pagesOf(lines: Line[]) {
  vi.mocked(usePaginatedQuery).mockImplementation(((_query: unknown, args: unknown) => (args === "skip"
    ? { results: [], status: "LoadingFirstPage", isLoading: true, loadMore: vi.fn() }
    : { results: lines, status: "Exhausted", isLoading: false, loadMore: vi.fn() })) as never);
}

function answers(extra: Record<string, unknown> = {}) {
  vi.mocked(useQuery).mockImplementation(answerQueries({
    "creditUsage:usageSummary": SUMMARY,
    "creditUsage:usageStatementTotals": TOTALS,
    "creditUsage:usageCharge": LINES[3],
    "creditUsage:usageDays": DAYS,
    ...extra,
  }));
}

beforeEach(() => {
  // The figures end on 20 October 2026, so the chart's This month is October.
  useScreenDay("2026-10-20");
  vi.mocked(useQuery).mockReset();
  nav.push.mockReset();
  answers();
  pagesOf(LINES);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/** The rows of the page's table, its heading row left out. */
const bodyRows = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);

describe("Usage's approved looks", () => {
  it("Overview", async () => {
    at("/app/usage");
    const { container } = render(<UsageOverviewPage />);
    await screen.findByText("Credits by website");
    await expectApprovedLook(container, CHART_PLAN, "Way2", "Usage → Overview");
  });

  it("By work", async () => {
    at("/app/usage/work", "section=searchConsole");
    let container!: HTMLElement;
    await act(async () => {
      ({ container } = render(<UsageByWorkPage />));
    });
    await screen.findByText("Presses of the eye");
    await expectApprovedLook(container, PLAN, "ByWork", "Usage → By work");
  });

  it("By website", async () => {
    at("/app/usage/websites", "website=web_own");
    let container!: HTMLElement;
    await act(async () => {
      ({ container } = render(<UsageByWebsitePage />));
    });
    await screen.findByText("Credits this month");
    await expectApprovedLook(container, PLAN, "ByWebsite", "Usage → By website");
  });

  it("Statement", async () => {
    at("/app/usage/statement");
    const { container } = render(<UsageStatementPage />);
    await screen.findByText("Opening balance", { selector: "span" });
    await expectApprovedLook(container, PLAN, "Statement", "Usage → Statement");
  });

  it("A charge", async () => {
    at("/app/usage/charge/c4", "from=%2Fapp%2Fusage%2Fstatement", { chargeId: "c4" });
    const { container } = render(<UsageChargePage />);
    await screen.findByText("Paid from");
    await expectApprovedLook(container, PLAN, "Charge", "Usage → a charge");
  });
});

describe("Usage's pages", () => {
  it("the menu holds Usage's pages, each section switched on and each website, with the month's credits", async () => {
    at("/app/usage");
    render(<UsageOverviewPage />);
    await screen.findByText("Credits by website");
    const menu = screen.getByRole("navigation", { name: "Usage" });
    for (const name of ["Overview", "Statement", "Visibility", "Keyword research", "Search Console", "Ask Hakken", "ronins.co.uk", "Not tied to a website", "kota.co.uk"]) {
      expect(within(menu).getAllByText(name).length).toBeGreaterThan(0);
    }
    // Coming up was removed on 2 December 2026 (usage-for-clients-plan-2026-11-23.md, "Changes since").
    expect(within(menu).queryByText("Coming up")).toBeNull();
    expect(within(menu).getByRole("link", { name: /Search Console/ }).getAttribute("href")).toBe("/app/usage/work?section=searchConsole");
  });

  it("the chart has its own Dates menu: a month a bar a day, 3 months a bar a week, 12 a bar a month, the month menu left alone", async () => {
    at("/app/usage");
    render(<UsageOverviewPage />);
    expect(await screen.findByText("Credits each day")).toBeTruthy();
    expect(screen.getByText("How many credits you used each day in October.")).toBeTruthy();
    fireEvent.change(screen.getByRole("combobox", { name: "Dates" }), { target: { value: "last3Months" } });
    expect(nav.replace).toHaveBeenLastCalledWith("/app/usage?chart=last3Months");
    cleanup();
    // A month chosen above moves the boxes and the table, never the chart.
    at("/app/usage", "month=2026-09&chart=last3Months");
    render(<UsageOverviewPage />);
    expect(await screen.findByText("Credits each week")).toBeTruthy();
    expect(screen.getByText("How many credits you used each week in the last 3 months.")).toBeTruthy();
    cleanup();
    at("/app/usage", "chart=last12Months");
    render(<UsageOverviewPage />);
    expect(await screen.findByText("Credits each month")).toBeTruthy();
    expect(screen.getByText("How many credits you used each month in the last 12 months.")).toBeTruthy();
  });

  it("the Overview's boxes: used against the month before, what's left and next month's credits", async () => {
    at("/app/usage");
    render(<UsageOverviewPage />);
    await screen.findByText("Credits by website");
    expect(screen.getByText("Used in October")).toBeTruthy();
    expect(screen.getByText("480 in September")).toBeTruthy();
    expect(screen.getByText("Left now")).toBeTruthy();
    expect(screen.getByText("457")).toBeTruthy();
    expect(screen.getByText("Next month")).toBeTruthy();
  });

  it("the Overview's websites: one line each beside the month before, sorted by heading, work tied to no website last, each opening its charges", async () => {
    at("/app/usage");
    render(<UsageOverviewPage />);
    await screen.findByText("Credits by website");
    const hosts = () => bodyRows().map((row) => /(Not tied to a website|[a-z0-9-]+\.[a-z.]+)$/.exec(within(row).getAllByRole("cell")[0].textContent ?? "")?.[1]);
    expect(within(screen.getByRole("table")).getByText("September")).toBeTruthy();
    expect(hosts()).toEqual(["ronins.co.uk", "kota.co.uk", "Not tied to a website"]);
    fireEvent.click(bodyRows()[1]);
    expect(nav.push).toHaveBeenLastCalledWith("/app/usage/websites?website=web_kota");
    fireEvent.click(within(screen.getByRole("table")).getByRole("button", { name: /September/ }));
    expect(String(nav.replace.mock.lastCall?.[0])).toContain("usageWebsites.sort=before");
  });

  it("a collection under way counts in: used says so, and it comes off what's left", async () => {
    answers({ "creditUsage:usageSummary": { ...SUMMARY, counting: 20, byDay: SUMMARY.byDay } });
    at("/app/usage");
    render(<UsageOverviewPage />);
    await screen.findByText("Credits by website");
    expect(screen.getByText("563")).toBeTruthy();
    expect(screen.getByText("437")).toBeTruthy();
  });

  it("a month gone by says what ended unused and what came in", async () => {
    answers({ "creditUsage:usageSummary": { ...SUMMARY, today: null, forecast: null } });
    at("/app/usage", "month=2026-10");
    render(<UsageOverviewPage />);
    await screen.findByText("Credits by website");
    expect(screen.getByText("Ended unused")).toBeTruthy();
    expect(screen.getByText("Came in")).toBeTruthy();
    expect(screen.queryByText("Left now")).toBeNull();
  });

  it("the statement opens and closes on the month's balances, one line a row, each line opening its own page", async () => {
    at("/app/usage/statement");
    render(<UsageStatementPage />);
    await screen.findByText("Opening balance", { selector: "span" });
    const rows = bodyRows();
    expect(within(rows[0]).getByText("Opening balance")).toBeTruthy();
    expect(within(rows[1]).getByText("September’s plan credits ended")).toBeTruthy();
    // What the second line said is on the line's own page now.
    expect(screen.queryByText(/from October’s plan/)).toBeNull();
    fireEvent.click(rows[3]);
    expect(nav.push).toHaveBeenLastCalledWith("/app/usage/charge/c3?from=%2Fapp%2Fusage%2Fstatement");
    expect(within(rows[3]).getByRole("link", { name: "Rankings" }).getAttribute("href")).toBe("/app/usage/charge/c3?from=%2Fapp%2Fusage%2Fstatement");
  });

  it("the statement reads a page at a time: more to come says so, and its filters and order are asked of the server", async () => {
    const loadMore = vi.fn();
    vi.mocked(usePaginatedQuery).mockImplementation((() => ({ results: LINES, status: "CanLoadMore", isLoading: false, loadMore })) as never);
    at("/app/usage/statement");
    render(<UsageStatementPage />);
    await screen.findByText("Opening balance", { selector: "span" });
    expect(screen.getByText("There are more lines on the pages after this one.")).toBeTruthy();
    // The month closes only on its last page.
    expect(screen.queryByText("Balance now", { selector: "span.font-medium" })).toBeNull();
    fireEvent.change(screen.getByLabelText("User"), { target: { value: "user_priya" } });
    expect(vi.mocked(usePaginatedQuery).mock.lastCall?.[1]).toMatchObject({ userId: "user_priya", order: "asc" });
    fireEvent.click(screen.getByRole("button", { name: /When/ }));
    expect(vi.mocked(usePaginatedQuery).mock.lastCall?.[1]).toMatchObject({ order: "desc" });
  });

  it("By work reads its section's charges, each named by the eye's page, a conversation's title or the work", async () => {
    at("/app/usage/work", "section=searchConsole");
    await act(async () => {
      render(<UsageByWorkPage />);
    });
    await screen.findByText("Presses of the eye");
    expect(screen.getByText("On 2 pages")).toBeTruthy();
    expect(vi.mocked(usePaginatedQuery).mock.lastCall?.[1]).toMatchObject({ section: "searchConsole", chargesOnly: true });
    const names = bodyRows().map((row) => within(row).getAllByRole("cell")[0].textContent);
    expect(names).toEqual(expect.arrayContaining(["Click rate by position", "Pages losing most clicks", "Rankings"]));
  });

  it("an old By work address lands on the section its kind of work counts under", async () => {
    at("/app/usage/work", "kind=rankings");
    await act(async () => {
      render(<UsageByWorkPage />);
    });
    await screen.findByText("Checks run");
    expect(vi.mocked(usePaginatedQuery).mock.lastCall?.[1]).toMatchObject({ section: "visibility" });
  });

  it("a charge's own page says what its row used to: the page, the website, who, how, which plan paid and the balance after", async () => {
    at("/app/usage/charge/c4", "from=%2Fapp%2Fusage%2Fwork%3Fsection%3DsearchConsole", { chargeId: "c4" });
    render(<UsageChargePage />);
    await screen.findByText("Paid from");
    for (const text of ["Click rate by position", "Search Console", "Anthony Basker", "By hand", "October’s plan", "988"]) expect(screen.getAllByText(text).length).toBeGreaterThan(0);
    expect(screen.getByRole("link", { name: /By work/ }).getAttribute("href")).toBe("/app/usage/work?section=searchConsole");
  });

  it("a charge counted again says what it is now and was, on its own page", async () => {
    answers({ "creditUsage:usageCharge": line("c8", OCT + 19 * DAY, { entry: "recount", kind: "rankings", section: "visibility", website: own, user: "Anthony Basker", how: "automatic", units: 1, before: 1000, in: 3, balance: 981, reason: "recounted" }) });
    at("/app/usage/charge/c8", "", { chargeId: "c8" });
    render(<UsageChargePage />);
    expect(await screen.findByText("Counted again: Rankings")).toBeTruthy();
    expect(screen.getByText("Given back to")).toBeTruthy();
  });

  it("a charge that isn't the company's says so, and the way back is the Statement", async () => {
    answers({ "creditUsage:usageCharge": null });
    at("/app/usage/charge/nope", "from=https%3A%2F%2Fevil.example", { chargeId: "nope" });
    render(<UsageChargePage />);
    expect(await screen.findByText("Charge not found")).toBeTruthy();
    // The back row comes first, before Usage's menu, which has its own Statement.
    expect(screen.getAllByRole("link", { name: /Statement/ })[0].getAttribute("href")).toBe("/app/usage/statement");
  });
});

// A company on a plan (plans-and-credit-packs-plan-2026-12-02.md, the Usage board): no next month's free credits; what's
// left and when more come; its monthly pack, which opens Credits; and a warning once it runs low.
describe("Usage for a company on a plan", () => {
  const ON_PLAN = { ...SUMMARY, packs: { leftNow: 144, monthlyPack: { priceGBP: 25, credits: 500 }, nextPackAt: Date.UTC(2026, 10, 1) } };
  beforeEach(() => {
    vi.mocked(useQuery).mockImplementation(answerQueries({ "creditUsage:usageSummary": ON_PLAN }));
  });

  it("shows what's left, the monthly pack and the warning, with no free credits next month", () => {
    render(<UsageOverviewPage />);
    expect(screen.getByText("144")).toBeInTheDocument();
    expect(screen.getByText(/500 more come on/)).toBeInTheDocument();
    expect(screen.getByText("Your monthly pack")).toBeInTheDocument();
    expect(screen.getByText("£25, added on the 1st")).toBeInTheDocument();
    expect(screen.getByText(/Your credits are running low/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "See packs" })).toHaveAttribute("href", "/app/usage/credits");
    expect(screen.queryByText("Next month")).not.toBeInTheDocument();
  });

  it("says when credits have run out, and when more come", () => {
    vi.mocked(useQuery).mockImplementation(answerQueries({ "creditUsage:usageSummary": { ...ON_PLAN, packs: { ...ON_PLAN.packs, leftNow: 0 } } }));
    render(<UsageOverviewPage />);
    expect(screen.getByText(/Your credits have run out/)).toBeInTheDocument();
  });
});
