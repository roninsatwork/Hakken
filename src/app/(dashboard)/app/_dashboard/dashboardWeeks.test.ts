import { describe, expect, test } from "vitest";
import { chartDates } from "../sites/_components/datedRows";
import { weekOf, weeksOf } from "./dashboardWeeks";

/**
 * The client Dashboard's weekly charts (Clicks from Google each week, Clicks from Bing): days added up by their week, and
 * dated to the newest day, so Google's updates are marked up to the chart's last day.
 */

const DAYS = [
  { day: "2026-12-07", clicks: 4 },
  { day: "2026-12-13", clicks: 6 },
  { day: "2026-12-14", clicks: 3 },
  { day: "2026-12-16", clicks: 5 },
  { day: "2026-12-15", clicks: 2 },
];

describe("the Dashboard's weekly charts", () => {
  test("a day's week starts on its Monday", () => {
    expect([weekOf("2026-12-14"), weekOf("2026-12-16"), weekOf("2026-12-20")]).toEqual(["2026-12-14", "2026-12-14", "2026-12-14"]);
  });

  test("days add up by week, oldest first, each week dated to its newest day", () => {
    expect(weeksOf(DAYS, () => 0, (total, day) => total + day.clicks)).toEqual([
      { day: "2026-12-07", lastDay: "2026-12-13", total: 10 },
      { day: "2026-12-14", lastDay: "2026-12-16", total: 10 },
    ]);
  });

  test("the chart runs to its last day, so an update starting on Wednesday 16 December 2026 is marked", () => {
    const rows = weeksOf(DAYS, () => 0, (total, day) => total + day.clicks).map((week) => ({ day: week.day, lastDay: week.lastDay, value: week.total }));
    expect(chartDates(rows)).toEqual({ days: ["2026-12-07", "2026-12-14"], from: "2026-12-07", to: "2026-12-16" });
  });
});
