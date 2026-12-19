import { describe, expect, test } from "vitest";
import { daysIn, grainEnd, historyFloors, homeOf, pointsBetween } from "./analyticsHistory";

/**
 * Google Analytics' channels over time (ga-stored-figures-plan.md SF2, SF2b):
 * a day for 92 days, a week to 12 months, a month to two years, nothing older;
 * a chart draws each date at the finest grain kept for it, no day twice.
 */

const NEWEST = "2026-10-12";

describe("where a day's figures are kept", () => {
  test("the floors: 92 days, a year back to its Monday, two years back to its month", () => {
    expect(historyFloors(NEWEST)).toEqual({ day: "2026-07-13", week: "2025-10-13", month: "2024-10-01" });
  });

  test("a day as a day, then in its week, then in its month, then nowhere", () => {
    expect(homeOf("2026-07-13", NEWEST)).toEqual({ grain: "day", start: "2026-07-13" });
    expect(homeOf("2026-07-12", NEWEST)).toEqual({ grain: "week", start: "2026-07-06" });
    expect(homeOf("2025-10-13", NEWEST)).toEqual({ grain: "week", start: "2025-10-13" });
    expect(homeOf("2025-10-12", NEWEST)).toEqual({ grain: "month", start: "2025-10-01" });
    expect(homeOf("2024-10-01", NEWEST)).toEqual({ grain: "month", start: "2024-10-01" });
    expect(homeOf("2024-09-30", NEWEST)).toBeNull();
  });

  test("a week's and a month's last day", () => {
    expect(grainEnd("week", "2026-07-13")).toBe("2026-07-19");
    expect(grainEnd("month", "2026-02-01")).toBe("2026-02-28");
  });
});

describe("the points a chart draws", () => {
  test("30 days: every day", () => {
    const points = pointsBetween("2026-09-13", NEWEST, NEWEST);
    expect(points).toHaveLength(30);
    expect(points.every((point) => point.grain === "day")).toBe(true);
  });

  test("12 months: the last 92 days by day, the rest by week, the week at the edge cut where the days begin", () => {
    const points = pointsBetween("2025-10-13", NEWEST, NEWEST);
    expect(points.filter((point) => point.grain === "day")).toHaveLength(92);
    expect(points.filter((point) => point.grain === "month")).toHaveLength(0);
    // The days begin on a Monday here: the week before them whole.
    expect(points.find((point) => point.start === "2026-07-06")).toEqual({ grain: "week", start: "2026-07-06", end: "2026-07-12" });
    // Every day of the dates once.
    expect(points.reduce((sum, point) => sum + daysIn(point), 0)).toBe(365);
    // Two days on, the days begin on a Wednesday: the week they begin in cut where they do.
    const later = pointsBetween("2025-10-15", "2026-10-14", "2026-10-14");
    const edge = later.find((point) => point.start === "2026-07-13");
    expect(edge).toEqual({ grain: "week", start: "2026-07-13", end: "2026-07-14" });
    expect(daysIn(edge!)).toBe(2);
    expect(later.filter((point) => point.grain === "day")).toHaveLength(92);
  });

  test("the 12 months before: by month, a month mostly inside the dates drawn whole", () => {
    const points = pointsBetween("2024-10-13", "2025-10-12", NEWEST);
    expect(points[0]).toEqual({ grain: "month", start: "2024-10-01", end: "2024-10-31" });
    expect(points).toHaveLength(13);
    expect(points.at(-1)).toEqual({ grain: "month", start: "2025-10-01", end: "2025-10-12" });
    expect(points.every((point) => point.grain === "month")).toBe(true);
  });

  test("the week two spans meet in is drawn in one of them, the one with most of its days (18 December 2026)", () => {
    const newest = "2026-12-10";
    const now = pointsBetween("2025-12-11", newest, newest);
    const before = pointsBetween("2024-12-11", "2025-12-10", newest);
    // 8 to 14 December: four of its days are in the last 12 months and three in the 12 before.
    expect(now[0]).toEqual({ grain: "week", start: "2025-12-08", end: "2025-12-14" });
    expect(before.at(-1)).toEqual({ grain: "month", start: "2025-12-01", end: "2025-12-07" });
    // Two days on it's the other way round, and still in one only.
    expect(pointsBetween("2025-12-13", "2026-12-12", "2026-12-12")[0].start).toBe("2025-12-15");
    expect(pointsBetween("2024-12-13", "2025-12-12", "2026-12-12").at(-1)!.start).toBe("2025-12-08");
  });

  test("whatever weekday or month end two spans meet on, the week or month between them is drawn once", () => {
    // Both spans end long before the newest day, so they meet inside weeks (2026) and inside months (2025).
    for (const [newest, meets] of [["2026-12-10", "2026-04-01"], ["2026-12-10", "2025-03-01"]] as const) {
      const day = (count: number) => new Date(Date.parse(`${meets}T00:00:00Z`) + count * 86_400_000).toISOString().slice(0, 10);
      for (let offset = 0; offset < 31; offset += 1) {
        const before = pointsBetween(day(offset - 90), day(offset - 1), newest);
        const now = pointsBetween(day(offset), day(offset + 89), newest);
        const starts = [...before, ...now].map((point) => point.start);
        expect([meets, offset, new Set(starts).size]).toEqual([meets, offset, starts.length]);
        // The next point starts the day after the last one ends: none is left out between them.
        expect(now[0].start).toBe(new Date(Date.parse(`${before.at(-1)!.end}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10));
      }
    }
  });
});
