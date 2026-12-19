import { describe, expect, test } from "vitest";
import { daysChartRows, perKey, type DaysLine } from "./DaysChart";

const line = (key: string, points: Array<[string, number, string?]>, extra: Partial<DaysLine> = {}): DaysLine => ({
  key, name: key, colour: "#000", points: points.map(([day, value, lastDay]) => ({ day, value, ...(lastDay ? { lastDay } : {}) })), ...extra,
});

describe("a chart's rows", () => {
  test("a day is a row, in order, named by its day", () => {
    const rows = daysChartRows("day", [line("now", [["2026-10-02", 5], ["2026-10-01", 3]])]);
    expect(rows.map((row) => [row.day, row.now])).toEqual([["2026-10-01", 3], ["2026-10-02", 5]]);
  });

  test("days add up into their week, from its Monday, and into their month", () => {
    const days: Array<[string, number]> = [["2026-10-05", 1], ["2026-10-06", 2], ["2026-10-12", 4], ["2026-11-02", 8]];
    expect(daysChartRows("week", [line("now", days)]).map((row) => [row.day, row.now])).toEqual([["2026-10-05", 3], ["2026-10-12", 4], ["2026-11-02", 8]]);
    expect(daysChartRows("month", [line("now", days)]).map((row) => [row.day, row.now])).toEqual([["2026-10-01", 7], ["2026-11-01", 8]]);
  });

  test("a week held whole, on a daily chart, is drawn as its average, and says so", () => {
    const [row] = daysChartRows("day", [line("now", [["2026-10-05", 70, "2026-10-11"]])]);
    expect(row.now).toBe(10);
    expect(row.coarse).toBe(true);
    expect(row.lastDay).toBe("2026-10-11");
  });

  test("a line with no point in a step is nought, unless it has gaps", () => {
    const rows = daysChartRows("day", [line("now", [["2026-10-01", 3], ["2026-10-02", 5]]), line("page", [["2026-10-01", 1]]), line("before", [["2026-10-01", 2]], { gaps: true })]);
    expect(rows[1].page).toBe(0);
    expect(rows[1].before).toBeNull();
    expect(rows[0].before).toBe(2);
  });

  test("the span before can be laid under the dates, first under first, whatever its own dates", () => {
    const rows = daysChartRows("day", [line("now", [["2026-10-01", 3], ["2026-10-02", 5], ["2026-10-03", 7]]), line("was", [["2026-09-01", 1], ["2026-09-02", 2]], { under: true })]);
    expect(rows.map((row) => row.was)).toEqual([1, 2, null]);
    expect(rows.map((row) => row.day)).toEqual(["2026-10-01", "2026-10-02", "2026-10-03"]);
  });

  test("a line laid under makes no rows of its own", () => {
    expect(daysChartRows("day", [line("was", [["2026-09-01", 1]], { under: true })])).toEqual([]);
  });

  test("a figure for every 100 adds up both sides of each step, never averaged, and has none where there's nothing to divide by", () => {
    const per = (points: Array<[string, number, string?]>) => line("x", points).points;
    const rows = daysChartRows("day", [line("rate", [["2026-10-05", 2, "2026-10-11"], ["2026-10-12", 0]], { per: per([["2026-10-05", 80, "2026-10-11"], ["2026-10-12", 0]]) })]);
    // The week held whole stays 2.5 for every 100 on a daily chart: a rate isn't a sum to spread over seven days.
    expect(rows.map((row) => row.rate)).toEqual([2.5, null]);
    const months = daysChartRows("month", [line("rate", [["2026-10-01", 1], ["2026-10-02", 2]], { per: per([["2026-10-01", 40], ["2026-10-02", 60]]) })]);
    expect(months[0].rate).toBe(3);
  });

  test("a figure for every 100 laid under works out its own steps the same way", () => {
    const per = (points: Array<[string, number]>) => line("x", points).points;
    const rows = daysChartRows("day", [line("now", [["2026-10-01", 1], ["2026-10-02", 1]]), line("was", [["2026-09-01", 1], ["2026-09-02", 1]], { under: true, per: per([["2026-09-01", 50], ["2026-09-02", 0]]) })]);
    expect(rows.map((row) => row.was)).toEqual([2, null]);
  });

  test("a figure weighed by another, as Google weighs average position by impressions, over a week and laid under", () => {
    const per = (points: Array<[string, number]>) => line("x", points).points;
    // Place 2 on 100 impressions and place 10 on 300: the week sits at 8, not at the days' plain average of 6.
    const weighed = { per: per([["2026-10-05", 100], ["2026-10-06", 300]]), perScale: 1 };
    const [week] = daysChartRows("week", [line("place", [["2026-10-05", 2 * 100], ["2026-10-06", 10 * 300]], weighed)]);
    expect(week.place).toBe(8);
    const rows = daysChartRows("day", [line("now", [["2026-10-05", 1]]), line("was", [["2026-09-05", 4 * 50]], { under: true, per: per([["2026-09-05", 50]]), perScale: 1 })]);
    expect(rows[0].was).toBe(4);
  });
});

describe("a week's hover and its count", () => {
  test("a week names its days, and a line weighed by another keeps its count for the hover", () => {
    const per = line("x", [["2026-12-01", 3], ["2026-12-03", 1]]).points;
    const [row] = daysChartRows("week", [line("read", [["2026-12-01", 220.8], ["2026-12-03", 4]], { per, perScale: 1 })]);
    expect(row.readout).toBe("1 Dec – 3 Dec");
    expect(row.read).toBe(56.2);
    expect(row[perKey("read")]).toBe(4);
  });
});

describe("a year's part months (18 December 2026)", () => {
  test("a line laid under leaves out a month holding other days, and a part month's hover names its days", () => {
    const now = line("now", [["2025-12-08", 900, "2025-12-31"], ["2026-01-01", 1_200, "2026-01-31"], ["2026-12-01", 400, "2026-12-10"]]);
    const was = line("was", [["2024-12-01", 1_000, "2024-12-31"], ["2025-01-01", 1_100, "2025-01-31"], ["2025-12-01", 420, "2025-12-07"]], { under: true });
    const rows = daysChartRows("month", [now, was]);
    expect(rows.map((row) => row.was)).toEqual([null, 1_100, null]);
    expect(rows.map((row) => row.readout)).toEqual(["8 Dec – 31 Dec", undefined, "1 Dec – 10 Dec"]);
  });
});
