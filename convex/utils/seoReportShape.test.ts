import { describe, expect, it } from "vitest";
import {
  assembleBody,
  daysBetween,
  EMPTY_ANALYTICS,
  EMPTY_SEARCH,
  reportDates,
  reportWeeks,
  shiftDay,
  weekStart,
  type GatherInput,
} from "./seoReportShape";
import type { Id } from "../_generated/dataModel";

describe("the SEO Report's dates", () => {
  it("covers the 30 days up to the day before it runs, against the 30 before those", () => {
    expect(reportDates("2026-12-04")).toEqual({ from: "2026-11-04", to: "2026-12-03", beforeFrom: "2026-10-05", beforeTo: "2026-11-03" });
  });

  it("holds 30 days in each span, across a month's end and a year's", () => {
    for (const runDay of ["2026-03-01", "2027-01-01", "2028-03-01"]) {
      const dates = reportDates(runDay);
      expect(daysBetween(dates.from, dates.to)).toHaveLength(30);
      expect(daysBetween(dates.beforeFrom, dates.beforeTo)).toHaveLength(30);
      expect(shiftDay(dates.beforeTo, 1)).toBe(dates.from);
    }
  });

  it("starts a week on its Monday", () => {
    expect(weekStart("2026-12-03")).toBe("2026-11-30");
    expect(weekStart("2026-11-30")).toBe("2026-11-30");
    expect(weekStart("2026-12-06")).toBe("2026-11-30");
  });

  it("draws 13 whole weeks, oldest first, the last ending on or before the last day held", () => {
    // Ronins, 8 December 2026: Search Console's newest day a Sunday. The weeks are the 90 days', 7 September on.
    const weeks = reportWeeks("2026-12-06");
    expect(weeks).toHaveLength(13);
    expect(weeks.at(-1)).toBe("2026-11-30");
    expect(weeks[0]).toBe("2026-09-07");
    for (const [at, week] of weeks.entries()) if (at > 0) expect(shiftDay(weeks[at - 1], 7)).toBe(week);
    // A Monday holds one day of its week, and a Thursday four: neither week is drawn until it's whole.
    expect(reportWeeks("2026-12-07")).toEqual(weeks);
    expect(reportWeeks("2026-12-03").at(-1)).toBe("2026-11-23");
    expect(reportWeeks("2026-12-03")[0]).toBe("2026-08-31");
  });
});

describe("assembling a report from its parts", () => {
  const input: GatherInput = {
    companyId: "company" as Id<"companies">,
    companyWebsiteId: "held" as Id<"companyWebsites">,
    websiteId: "website" as Id<"websites">,
    host: "example.co.uk",
    dates: reportDates("2026-12-04"),
    weeks: reportWeeks("2026-12-03"),
  };

  it("says which sources were connected and puts each part's box on the summary", () => {
    const body = assembleBody(
      input,
      { connected: true, ...EMPTY_SEARCH, searchConsoleTo: "2026-12-01", clicks: { now: 120, before: 100 } },
      { connected: false, ...EMPTY_ANALYTICS },
      { aiSearches: true, namedInAi: { now: 8, before: 7 }, leaderboards: [], aiAnswers: { questions: 10, named: { now: 8, before: 7 }, mostNamed: null, checks: [] }, rows: [] },
      { clarity: false, siteHealth: { score: null, problems: 0, notIndexed: 0, audits: [] }, reading: null, coreUpdates: [], rows: [] },
    );
    expect(body.connected).toEqual({ analytics: false, searchConsole: true, clarity: false, aiSearches: true });
    expect(body.dates.searchConsoleTo).toBe("2026-12-01");
    expect(body.summary).toEqual({ paragraphs: [], organicVisits: null, conversions: null, clicks: { now: 120, before: 100 }, namedInAi: { now: 8, before: 7 } });
    expect(body.aiAnswers.questions).toBe(10);
    expect(body.reading).toBeNull();
    expect(body.conversionsMap).toBeNull();
  });

  it("puts Google Analytics' weeks beside each tracked page's clicks, and leaves a page it doesn't have as it was", () => {
    const lines = [{ page: "https://example.co.uk/a/", clicks: [3, null] }, { page: "https://example.co.uk/b/", clicks: [1, 2] }];
    const body = assembleBody(
      input,
      { connected: true, ...EMPTY_SEARCH, trackedPages: { pages: 2, clicks: { now: 6, before: null }, weeks: ["2026-11-24", "2026-12-01"], lines } },
      { connected: true, ...EMPTY_ANALYTICS, trackedWeeks: [{ page: "https://example.co.uk/a/", visits: [10, 12], conversions: [1, 0] }] },
      { aiSearches: false, namedInAi: null, leaderboards: [], aiAnswers: { questions: 0, named: { now: 0, before: null }, mostNamed: null, checks: [] }, rows: [] },
      { clarity: false, siteHealth: { score: null, problems: 0, notIndexed: 0, audits: [] }, reading: null, coreUpdates: [], rows: [] },
    );
    expect(body.trackedPages.lines).toEqual([
      { page: "https://example.co.uk/a/", clicks: [3, null], visits: [10, 12], conversions: [1, 0] },
      { page: "https://example.co.uk/b/", clicks: [1, 2] },
    ]);
  });

  it("names every table cut short and keeps each Google update as it stood", () => {
    const update = { id: "update" as Id<"googleUpdates">, startedOn: "2026-11-24", finishedOn: null, expectedDays: 14, comingIn: "2026-12" };
    const body = assembleBody(
      input,
      { connected: true, ...EMPTY_SEARCH, cut: ["keywords", "quickWins"] },
      { connected: true, ...EMPTY_ANALYTICS },
      { aiSearches: false, namedInAi: null, leaderboards: [], aiAnswers: { questions: 0, named: { now: 0, before: null }, mostNamed: null, checks: [] }, rows: [] },
      { clarity: false, siteHealth: { score: null, problems: 0, notIndexed: null, audits: [] }, reading: null, coreUpdates: [update.id], updateFacts: [update], rows: [], cut: ["readPages"] },
    );
    expect(body.cutParts).toEqual(["keywords", "quickWins", "readPages"]);
    expect(body.updateFacts).toEqual([update]);
    expect(body.siteHealth.notIndexed).toBeNull();
  });

  it("names no table when none was cut short", () => {
    const body = assembleBody(
      input,
      { connected: true, ...EMPTY_SEARCH },
      { connected: true, ...EMPTY_ANALYTICS },
      { aiSearches: false, namedInAi: null, leaderboards: [], aiAnswers: { questions: 0, named: { now: 0, before: null }, mostNamed: null, checks: [] }, rows: [] },
      { clarity: false, siteHealth: { score: null, problems: 0, notIndexed: 0, audits: [] }, reading: null, coreUpdates: [], rows: [] },
    );
    expect(body.cutParts).toEqual([]);
    expect(body.updateFacts).toBeUndefined();
  });
});
