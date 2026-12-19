import { describe, expect, it } from "vitest";
import { chartBars, chartSpan } from "./CreditsChart";
import type { UsageWords } from "./usageWords";

// Usage → Overview's chart and its own dates (usage-chart-dates-plan-2026-12-02.md): which days each period covers, the
// bars it draws them in, and that each bar adds only its own days inside the dates.
const NOW = new Date("2026-10-20T12:00:00Z");
const words = {
  weekday: (at: number) => `day ${new Date(at).toISOString().slice(0, 10)}`,
  month: (month: string) => `month ${month}`,
  t: (key: string, values?: Record<string, unknown>) => `${key}${values?.day ? ` ${String(values.day)}` : ""}`,
} as unknown as UsageWords;
const total = (bars: Array<{ credits: number }>) => bars.reduce((sum, bar) => sum + bar.credits, 0);

describe("Usage's chart dates", () => {
  it("shows a month whole, a bar a day, and runs the longer periods to today in weeks or months", () => {
    expect(chartSpan("thisMonth", NOW)).toEqual({ from: "2026-10-01", to: "2026-10-31", step: "day", month: "2026-10" });
    expect(chartSpan("lastMonth", NOW)).toEqual({ from: "2026-09-01", to: "2026-09-30", step: "day", month: "2026-09" });
    expect(chartSpan("last3Months", NOW)).toMatchObject({ to: "2026-10-20", step: "week", month: null });
    expect(chartSpan("last6Months", NOW)).toMatchObject({ to: "2026-10-20", step: "week", month: null });
    expect(chartSpan("last12Months", NOW)).toMatchObject({ to: "2026-10-20", step: "month", month: null });
  });

  it("draws a month's every day, the days to come empty, each named in full", () => {
    const bars = chartBars(chartSpan("thisMonth", NOW), new Map([["2026-10-20", 9]]), words);
    expect(bars).toHaveLength(31);
    expect(bars.map((bar) => bar.label).slice(0, 3)).toEqual(["1", "2", "3"]);
    expect(bars[19]).toEqual({ label: "20", heading: "day 2026-10-20", credits: 9, day: "2026-10-20", lastDay: "2026-10-20" });
    expect(total(bars.slice(20))).toBe(0);
  });

  it("adds each week's and month's days, and only the days inside the dates", () => {
    const span = chartSpan("last3Months", NOW);
    const before = new Date(Date.parse(`${span.from}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
    const credits = new Map([[before, 5], ["2026-10-05", 3], ["2026-10-06", 4], ["2026-10-20", 1]]);
    const weeks = chartBars(span, credits, words);
    // The day before the dates is left out, though its week's bar starts before them.
    expect(total(weeks)).toBe(8);
    expect(weeks.find((bar) => bar.heading.startsWith("overview.weekStarting 5 October"))?.credits).toBe(7);
    const months = chartBars(chartSpan("last12Months", NOW), credits, words);
    expect(total(months)).toBe(13);
    expect(months.at(-1)).toMatchObject({ heading: "month 2026-10", credits: 8 });
  });
});
