import { describe, expect, it } from "vitest";
import { stepFor, stepKey, whole, type StepSpan } from "./chartExplorerRule";

/**
 * The rule every configurable chart follows (`ChartExplorer`; screen-kit.md, "Configurable charts"): steps from the
 * dates, whole steps, a year before only for Last 12 months.
 */

const month = (key: string, last: string): StepSpan => ({ key, first: `${key}-01`, last });

describe("a configurable chart's rule", () => {
  it("steps by day for the weeks and months, by week for 3 and 6 months and by month for 12 (calendar-periods-plan.md, rule 8)", () => {
    expect(["thisWeek", "lastWeek", "thisMonth", "lastMonth"].map(stepFor)).toEqual(["day", "day", "day", "day"]);
    expect([stepFor("last3Months"), stepFor("last6Months"), stepFor("last12Months")]).toEqual(["week", "week", "month"]);
    expect([stepKey("2026-10-21", "day"), stepKey("2026-10-21", "week"), stepKey("2026-10-21", "month")]).toEqual(["2026-10-21", "2026-10-19", "2026-10"]);
  });

  it("calls a step whole only when it holds every one of its days", () => {
    expect(whole({ key: "2026-10-12", first: "2026-10-12", last: "2026-10-18" }, "week")).toBe(true);
    // The dates start on a Wednesday, or end on a Monday.
    expect(whole({ key: "2026-07-20", first: "2026-07-22", last: "2026-07-26" }, "week")).toBe(false);
    expect(whole({ key: "2026-10-19", first: "2026-10-19", last: "2026-10-19" }, "week")).toBe(false);
    expect(whole(month("2026-09", "2026-09-30"), "month")).toBe(true);
    expect(whole(month("2026-10", "2026-10-19"), "month")).toBe(false);
  });
});
