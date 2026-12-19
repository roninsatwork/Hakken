import { describe, expect, it } from "vitest";
import { stepped } from "./AnalyticsChart";

/**
 * A page's Time on page each week is its seconds over its visits for the week, never an average of each day's
 * (Seven tables made lean, 17 December 2026): `stepped` adds a page's seconds up as it adds its visits.
 */
describe("a page's chart steps its seconds with its visits", () => {
  it("adds each day's seconds into the week", () => {
    const days = [
      { day: "2026-12-07", visits: 2, engaged: 1, views: 3, conversions: 0, seconds: 60 },
      { day: "2026-12-08", visits: 8, engaged: 4, views: 9, conversions: 1, seconds: 540 },
    ];
    const [week] = stepped(days, "week");
    expect(week.visits).toBe(10);
    expect(week.seconds).toBe(600);
    // 600 seconds over 10 visits: a minute a visit, where averaging each day's would say 64 seconds.
    expect(Number(week.seconds) / Number(week.visits)).toBe(60);
    expect(week.time).toBe(60);
    expect(week.per100).toBe(10);
  });

  it("works a week held whole out from its sums, drawn by day", () => {
    // A week kept as one row (past 90 days), drawn by day: 3 visits, 1 conversion and 200 seconds. Spread over 7 days
    // and rounded, the averages would say 72 seconds and 25 for every 100; the week's own sums say 67 and 33.3.
    const [day] = stepped([{ day: "2026-01-05", lastDay: "2026-01-11", visits: 3, engaged: 2, views: 4, conversions: 1, seconds: 200 }], "day");
    expect(day.coarse).toBe(true);
    expect(day.time).toBe(67);
    expect(day.per100).toBe(33.3);
  });

  it("leaves seconds out where the days carry none, as the website's own chart's do", () => {
    const [day] = stepped([{ day: "2026-12-07", visits: 2, engaged: 1, conversions: 0 }], "day");
    expect(day).not.toHaveProperty("seconds");
  });
});
