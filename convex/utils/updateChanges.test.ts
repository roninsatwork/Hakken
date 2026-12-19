import { describe, expect, test } from "vitest";
import { daysIn, movedBy, updateSpans } from "./updateChanges";

/** What a figure did while a Google update ran (google-update-lengths-plan-2026-12-19.md), on Google's real dates. */
describe("an update's days and the days it's set against", () => {
  test("a 15-day update goes back three whole weeks, so the same days of the week are compared and none is in both", () => {
    const spans = updateSpans({ startedOn: "2026-11-10", finishedOn: "2026-11-24" }, "2026-12-17")!;
    expect(spans).toEqual({ during: { from: "2026-11-10", to: "2026-11-24" }, before: { from: "2026-10-20", to: "2026-11-03" }, soFar: false });
    expect(daysIn(spans.during)).toBe(15);
  });

  test("a week or less goes back one week; one of exactly 7 days doesn't overlap itself", () => {
    expect(updateSpans({ startedOn: "2026-12-08", finishedOn: "2026-12-09" }, "2026-12-17")!.before).toEqual({ from: "2026-12-01", to: "2026-12-02" });
    expect(updateSpans({ startedOn: "2026-06-01", finishedOn: "2026-06-07" }, "2026-12-17")!.before).toEqual({ from: "2026-05-25", to: "2026-05-31" });
  });

  test("one still running, or whose last days aren't in yet, stops at the newest day and says so far", () => {
    expect(updateSpans({ startedOn: "2026-12-02", finishedOn: null }, "2026-12-17")).toMatchObject({ during: { to: "2026-12-17" }, soFar: true });
    expect(updateSpans({ startedOn: "2026-12-02", finishedOn: "2026-12-18" }, "2026-12-16")).toMatchObject({ during: { to: "2026-12-16" }, soFar: true });
    expect(updateSpans({ startedOn: "2026-12-02", finishedOn: "2026-12-18" }, "2026-12-18")).toMatchObject({ soFar: false });
  });

  test("nothing until the source has sent a day of it", () => {
    expect(updateSpans({ startedOn: "2026-12-18", finishedOn: null }, "2026-12-17")).toBeNull();
  });
});

describe("how far a figure moved", () => {
  test("a count and a rate by a percentage, an average position by places with up the better", () => {
    expect(movedBy(80, 100, "count")).toBe(-20);
    expect(movedBy(2.2, 2, "rate")).toBe(10);
    expect(movedBy(12.83, 14.04, "places")).toBe(1.2);
    expect(movedBy(14, 14, "places")).toBe(0);
  });

  test("nothing to set it against is never a percentage", () => {
    expect([movedBy(12, 0, "count"), movedBy(12, null, "count"), movedBy(null, 12, "places")]).toEqual([null, null, null]);
  });
});
