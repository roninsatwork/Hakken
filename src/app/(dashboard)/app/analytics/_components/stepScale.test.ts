import { describe, expect, test } from "vitest";
import { partMonth } from "../../sites/_components/datedRows";
import { capitalFirst, shareMoved } from "./analyticsFormat";
import { monthsMatch, splitAtMonths, stepKey } from "./stepScale";

/**
 * The bucket a chart point is drawn in (calendar periods audit, 2026-10-21): This Year's monthly charts began with a
 * "December 2025" holding only the week of 29 December to 4 January, three of whose days are December's.
 */
describe("a chart point's bucket", () => {
  test("a day is its own day, its week's Monday, or its month", () => {
    expect([stepKey("day", "2026-10-21"), stepKey("week", "2026-10-21"), stepKey("month", "2026-10-21")]).toEqual(["2026-10-21", "2026-10-19", "2026-10"]);
  });

  test("a week held whole that runs into the next month is the month most of its days are in", () => {
    expect(stepKey("month", "2025-12-29", "2026-01-04")).toBe("2026-01");
    expect(stepKey("month", "2026-03-30", "2026-04-05")).toBe("2026-04");
    expect(stepKey("month", "2026-09-28", "2026-10-04")).toBe("2026-10");
    expect(stepKey("month", "2026-06-26", "2026-07-02")).toBe("2026-06");
    // A week inside one month, and a month held whole, stay where they are; a week is still filed by its Monday.
    expect([stepKey("month", "2026-10-05", "2026-10-11"), stepKey("month", "2026-01-01", "2026-01-31")]).toEqual(["2026-10", "2026-01"]);
    expect(stepKey("week", "2025-12-29", "2026-01-04")).toBe("2025-12-29");
  });
});

/**
 * A month drawn from whole weeks (18 December 2026): "June" was 1 June to 5 July and the next month 28 days, so a line fell by
 * a third where the website's days had moved by half that.
 */
describe("a week shared between two months", () => {
  const week = { day: "2026-06-29", lastDay: "2026-07-05", visits: 700, events: [9, 0], rows: [{ channel: "Direct", visits: 70 }] };

  test("gives each month its own days' share, whole numbers that add up to the week", () => {
    const [june, july] = splitAtMonths("month", [week]);
    expect(june).toEqual({ day: "2026-06-29", lastDay: "2026-06-30", visits: 200, events: [3, 0], rows: [{ channel: "Direct", visits: 20 }] });
    expect(july).toEqual({ day: "2026-07-01", lastDay: "2026-07-05", visits: 500, events: [6, 0], rows: [{ channel: "Direct", visits: 50 }] });
    expect([stepKey("month", june.day, june.lastDay), stepKey("month", july.day, july.lastDay)]).toEqual(["2026-06", "2026-07"]);
  });

  test("leaves a week inside one month, a day, and any chart by day or week as they are", () => {
    const inside = { day: "2026-06-08", lastDay: "2026-06-14", visits: 5 };
    expect(splitAtMonths("month", [inside, { day: "2026-06-30", visits: 1 }])).toEqual([inside, { day: "2026-06-30", visits: 1 }]);
    expect(splitAtMonths("week", [week])).toEqual([week]);
    expect(splitAtMonths("day", [week])).toEqual([week]);
  });
});

describe("a year's first and last months, which hold part of one (18 December 2026)", () => {
  const span = (first: string, last: string) => ({ first, last });

  test("are never set against a different number of days", () => {
    expect(monthsMatch("month", span("2026-12-01", "2026-12-10"), span("2026-12-01", "2026-12-07"))).toBe(false);
    expect(monthsMatch("month", span("2025-12-08", "2025-12-31"), span("2025-12-01", "2025-12-31"))).toBe(false);
    // February beside a longer month is a whole one beside a whole one, and a day or a week is set as it always was.
    expect(monthsMatch("month", span("2026-02-01", "2026-02-28"), span("2026-01-01", "2026-01-31"))).toBe(true);
    expect(monthsMatch("week", span("2026-12-08", "2026-12-10"), span("2026-12-01", "2026-12-07"))).toBe(true);
  });

  test("are headed by their days on hover, and a whole month by its name", () => {
    expect(partMonth("month", "2026-12", "2026-12-01", "2026-12-10").readout).toMatch(/^1 Dec\S* – 10 Dec/);
    expect(partMonth("month", "2026-11", "2026-11-01", "2026-11-30")).toEqual({});
    expect(partMonth("week", "2026-12-07", "2026-12-07", "2026-12-10")).toEqual({});
  });
});

describe("a rate against the one before", () => {
  test("hasn't moved when both are written the same", () => {
    expect(shareMoved(0.02943, 0.02944)).toBe(0);
    expect(shareMoved(0.031, 0.029)).toBeCloseTo(0.002);
    expect([shareMoved(null, 0.1), shareMoved(0.1, null)]).toEqual([null, null]);
  });

  test("the dates before start a name with a capital", () => {
    expect([capitalFirst("the month before", "en"), capitalFirst("September", "en")]).toEqual(["The month before", "September"]);
  });
});
