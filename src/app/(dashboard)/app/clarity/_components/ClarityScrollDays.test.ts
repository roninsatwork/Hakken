import { describe, expect, test } from "vitest";
import { daysChartRows, perKey } from "@/src/ui/components/screens/DaysChart";
import { scrollLines, type ScrollDay } from "./ClarityScrollDays";

// /ai-consultancy/ on ronins.co.uk, 1 to 17 December 2026, as Clarity's page read gave them: how far down the page was
// read and its visits each day. The whole website's figures are made up, its visits included.
const PAGE: Array<[number | null, number]> = [[73.6, 3], [null, 0], [4, 1], [null, 0], [null, 0], [100, 1], [null, 0], [33.4, 2], [27, 1], [99, 1], [null, 0], [null, 0], [null, 0], [60, 1], [45.5, 2], [8, 3], [22.3, 3]];
const DAYS: ScrollDay[] = PAGE.map(([page, visits], at) => ({
  day: `2026-12-${String(at + 1).padStart(2, "0")}`, page, visits, website: at % 2 === 0 ? 30 : 40, websiteVisits: at % 2 === 0 ? 10 : 30,
}));

describe("how far down people read, each week", () => {
  const rows = daysChartRows("week", scrollLines(DAYS, "This page", "Your whole website"));

  test("a week a bar, from its Monday: 1 December 2026 is a Tuesday", () => {
    expect(rows.map((row) => [row.day, row.lastDay])).toEqual([["2026-12-01", "2026-12-06"], ["2026-12-07", "2026-12-13"], ["2026-12-14", "2026-12-17"]]);
  });

  test("the page's week is its days weighted by their visits, so one visit at 100% doesn't make the week", () => {
    expect(rows.map((row) => row.page)).toEqual([65, 48.2, 26.9]);
    expect(rows.map((row) => row[perKey("page")])).toEqual([5, 4, 9]);
  });

  test("the website's week is weighted by its own visits, never the page's", () => {
    // 1 to 6 December: three days at 30% with 10 visits each and three at 40% with 30, so 37.5%, not a plain 35%.
    expect(rows[0].website).toBe(37.5);
    expect(rows[0][perKey("website")]).toBe(120);
  });

  test("a week with no visit to the page has no bar for it, rather than a nought", () => {
    const quiet = DAYS.map((day) => (day.day >= "2026-12-07" && day.day <= "2026-12-13" ? { ...day, page: null, visits: 0 } : day));
    const [, week] = daysChartRows("week", scrollLines(quiet, "This page", "Your whole website"));
    expect(week.page).toBeNull();
    expect(week.website).not.toBeNull();
  });
});
