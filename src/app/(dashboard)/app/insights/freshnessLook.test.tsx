import { act, cleanup, fireEvent, renderWithProviders as render, screen, within } from "@/src/test/renderWithProviders";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useConvex, useQuery } from "convex/react";
import { CALENDAR_PERIODS } from "@/convex/utils/calendarPeriods";
import { expectApprovedLook } from "@/src/test/lookOutline";
import { readFixture } from "@/src/test/readFixture";
import { useScreenDay } from "@/src/test/realTime";
import { convexPath } from "@/src/test/siteViewFixtures";
import InsightsFreshnessPage from "./[siteId]/freshness/page";

/**
 * Insights → Freshness as drawn on boards 5 to 7 (docs/plans/assets/sitemap-and-freshness/) and built on 19 December 2026:
 * ronins.co.uk's and morehandles.co.uk's own figures of that day, on every period, and a website with no dates.
 */
const nav = vi.hoisted(() => ({ search: "", push: vi.fn(), replace: vi.fn() }));
const asked = vi.hoisted(() => ({ list: [] as Array<Record<string, unknown>>, file: vi.fn() }));
vi.mock("convex/react", async () => (await import("@/src/test/screenMocks")).convexReact());
vi.mock("next/navigation", () => ({
  usePathname: () => "/app/insights/site_1/freshness",
  useSearchParams: () => new URLSearchParams(nav.search),
  useRouter: () => ({ replace: nav.replace, push: nav.push, back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ siteId: "site_1" }),
}));
vi.mock("next/link", async () => (await import("@/src/test/screenMocks")).nextLink());
vi.mock("@/src/context/SystemSettingsContext", () => ({ useSystemSettings: () => ({ platformName: "Hakken" }) }));

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- saved answers, shaped by the page that reads them
const HELD = readFixture("freshness") as Record<"ronins" | "handles", Record<string, any>>;
const ANSWER = HELD.ronins.thisMonth;

function open(answer: unknown, search = "period=thisMonth") {
  nav.search = search;
  asked.list = [];
  vi.mocked(useQuery).mockImplementation(((reference: unknown, args: unknown) => {
    const name = convexPath(reference);
    if (args === "skip") return undefined;
    if (name.endsWith("insightsFreshness:freshnessFigures")) return answer;
    if (name.endsWith("insightsFreshness:freshnessList")) {
      asked.list.push(args as Record<string, unknown>);
      return answer;
    }
    if (name.endsWith("topicScreens:topicWebsites")) return [{ siteId: "site_1", host: "ronins.example", built: true }];
    return undefined;
  }) as never);
  vi.mocked(useConvex).mockReturnValue({ query: asked.file } as never);
  return render(<InsightsFreshnessPage />);
}
const box = (name: string) => screen.getByText(name, { selector: "[data-part=figure] *" }).closest('[data-part="figure"]') as HTMLElement;

beforeEach(() => {
  useScreenDay("2026-12-19");
  nav.push.mockReset();
  nav.replace.mockReset();
  asked.file.mockReset().mockResolvedValue("Page,Last changed\n/terms/,2023-09-20");
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("Insights → Freshness", () => {
  it("its look: four boxes, the chart and the pages, the oldest first", async () => {
    const { container } = open(ANSWER);
    expect(await screen.findByText("When each page on ronins.example last changed, and which old ones people still find on Google.")).toBeInTheDocument();
    await expectApprovedLook(container, "sitemap-and-freshness", "Freshness", "Insights → Freshness");
    for (const [name, value] of [["Old pages", "91"], ["Their clicks", "4"], ["Long-tail", "0"], ["Fresh pages", "14"]]) expect(box(name)).toHaveTextContent(value);
    expect(box("Their clicks")).toHaveTextContent("▼ 9 fewer");
    expect(box("Their clicks")).toHaveTextContent("Compared with 1 to 17 November.");
    expect(asked.list.at(-1)).toMatchObject({ siteId: "site_1", sort: "changed", direction: "asc", page: 1 });
    expect(screen.getByText("20 Sept 2023")).toBeInTheDocument();
    expect(screen.getByTitle("The date in your sitemap, read on 19 December")).toBeInTheDocument();
    // Nothing on it says what to do: that's the eye's.
    expect(container).not.toHaveTextContent(/what to do|you should|update this/i);
  });

  it("a box opens the table on the pages behind its number, and a row opens the page's own page in Insights", async () => {
    open(ANSWER, "period=lastMonth&q=hub&p=3");
    await screen.findByText("Their clicks", { selector: "[data-part=figure] *" });
    const href = (name: string) => decodeURIComponent(box(name).getAttribute("href") ?? "");
    expect(href("Old pages")).toBe("/app/insights/site_1/freshness?period=lastMonth&age=to24,over24&sort=changed#pages");
    expect(href("Long-tail")).toBe("/app/insights/site_1/freshness?period=lastMonth&age=to24,over24&sort=longTail#pages");
    expect(href("Fresh pages")).toBe("/app/insights/site_1/freshness?period=lastMonth&age=under3&sort=clicks#pages");
    const link = screen.getByRole("link", { name: "/terms/" });
    expect(link.getAttribute("href")).toContain("/app/insights/site_1/pages/page?key=%2Fterms&period=lastMonth&back=");
    fireEvent.click(screen.getByText("20 Sept 2023"));
    expect(nav.push).toHaveBeenCalledWith(link.getAttribute("href"));
  });

  it("asks for the ages ticked, and downloads the list as it's shown", async () => {
    open(ANSWER, "age=to24,over24&sort=clicks");
    expect(asked.list.at(-1)).toMatchObject({ ages: ["to24", "over24"], sort: "clicks", direction: "desc" });
    const saved = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:x");
    vi.spyOn(URL, "revokeObjectURL").mockReturnValue(undefined);
    await act(async () => {
      fireEvent.click(within(document.getElementById("pages") as HTMLElement).getByRole("button", { name: "Download" }));
    });
    expect(asked.file.mock.calls[0][1]).toMatchObject({ ages: ["to24", "over24"], sort: "clicks", headers: { changed: "Last changed", impressions: "Impressions" } });
    expect(saved).toHaveBeenCalled();
  });

  it.each(CALENDAR_PERIODS.flatMap((period) => [["ronins", period], ["handles", period]] as const))("%s draws on %s, saying only what it holds", async (site, period) => {
    const answer = HELD[site][period];
    const { container } = open(answer, `period=${period}`);
    await screen.findByText("Their clicks", { selector: "[data-part=figure] *" });
    expect(container).not.toHaveTextContent(/NaN|undefined|Invalid/);
    // With nothing kept to compare with, the box shows its figure alone.
    if (!answer.before) expect(box("Their clicks")).not.toHaveTextContent(/[▲▼]/);
    if (!answer.longTailKept.before) expect(box("Long-tail")).not.toHaveTextContent(/[▲▼]/);
    if (!answer.longTailKept.now) expect(box("Long-tail")).toHaveTextContent("–");
    const shared = screen.queryByText(/All at once is 7,267 pages that share just 1 date\./);
    if (site === "handles") expect(shared).toBeInTheDocument();
    else expect(shared).toBeNull();
  });

  it("with no dates it says why, leaves out the boxes and the chart, and opens on clicks", async () => {
    const none = { ...ANSWER, dates: "NO_SITEMAP", ages: ANSWER.ages.map((one: { age: string; pages: number }) => ({ ...one, pages: one.age === "none" ? 7 : 0 })), rows: ANSWER.rows.map((row: object) => ({ ...row, changed: null, age: "none" })) };
    const { container } = open(none);
    expect(await screen.findByText("No sitemap was found for ronins.example, so its pages have no dates. An admin can add the sitemap's address in Settings, under Your websites.")).toBeInTheDocument();
    await expectApprovedLook(container, "sitemap-and-freshness", "NoDates", "Insights → Freshness, with no sitemap");
    expect(screen.queryByText("Old pages")).toBeNull();
    expect(asked.list.at(-1)).toMatchObject({ sort: "clicks", direction: "desc" });
    expect(screen.getAllByText("No date").length).toBeGreaterThan(0);
    cleanup();
    open({ ...none, dates: "NOT_OPENED" });
    expect(screen.getByText(/^The sitemap on ronins\.example couldn't be opened, so its pages have no dates\. An admin can add/)).toBeInTheDocument();
    cleanup();
    open({ ...none, dates: "NO_DATES" });
    expect(screen.getByText("The sitemap for ronins.example doesn't say when its pages last changed, so there are no dates to show.")).toBeInTheDocument();
  });

  it("without Search Console every word of Google's goes", async () => {
    const { container } = open({ ...ANSWER, searchConsole: false, span: null, before: null });
    await screen.findByText("Old pages", { selector: "[data-part=figure] *" });
    expect(screen.queryByText("Their clicks")).toBeNull();
    expect(within(container.querySelector("thead") as HTMLElement).getAllByRole("columnheader").map((cell) => cell.textContent?.trim()).filter(Boolean)).toEqual(["Page", "Last changed"]);
    expect(screen.queryByText("Show")).toBeNull();
    expect(screen.getByText("When each page on ronins.example last changed.")).toBeInTheDocument();
    expect(screen.queryByText("Dates")).toBeNull();
    expect(container).not.toHaveTextContent(/Google|click/i);
  });

  it("leaves out Up or down with nothing before to set it against, and says when Google's figures aren't in", async () => {
    const { container } = open(HELD.ronins.last12Months, "period=last12Months");
    await screen.findByText("Old pages", { selector: "[data-part=figure] *" });
    expect(within(container.querySelector("thead") as HTMLElement).queryByText("Up or down")).toBeNull();
    cleanup();
    open({ ...ANSWER, span: null, before: null });
    expect(screen.getByText("Search Console hasn't sent its figures for these dates yet.")).toBeInTheDocument();
  });

  // The audit of 19 December 2026: every sort, search and tick took the boxes and chart off the page, which jumped to the top.
  it("keeps the boxes and the chart while the table, or other dates' figures, are on their way", async () => {
    const view = open(ANSWER);
    await screen.findByText("Their clicks", { selector: "[data-part=figure] *" });
    const waiting = (figures: boolean) => vi.mocked(useQuery).mockImplementation(((reference: unknown) => {
      const name = convexPath(reference);
      if (name.endsWith("insightsFreshness:freshnessFigures")) return figures ? undefined : ANSWER;
      return name.endsWith("topicScreens:topicWebsites") ? [{ siteId: "site_1", host: "ronins.example", built: true }] : undefined;
    }) as never);
    nav.search = "period=thisMonth&sort=clicks";
    waiting(false);
    view.rerender(<InsightsFreshnessPage />);
    expect(box("Their clicks")).toHaveTextContent("4");
    nav.search = "period=lastMonth";
    waiting(true);
    view.rerender(<InsightsFreshnessPage />);
    // Still the old dates' figures, and still said to be.
    expect(box("Their clicks")).toHaveTextContent("Compared with 1 to 17 November.");
  });
});
