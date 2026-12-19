import { describe, expect, test } from "vitest";
import { expectEyeHolds } from "@/src/test/eyeHolds";
import { readFixture } from "@/src/test/readFixture";
import { CALENDAR_PERIODS, type MenuPeriod } from "../calendarPeriods";
import type { Age } from "../freshness";
import { freshnessEye, monthsSince, type FreshnessSeen } from "./eyeData/freshness";
import { findingWords } from "./findings";
import { pageDataFor } from "./pageData";
import { pageFindings } from "./pageFindings";

/**
 * Insights → Freshness's eye on every period the Dates menu offers (sitemap-and-freshness-plan-2026-12-18.md, step 8), on
 * ronins.co.uk's and morehandles.co.uk's figures as dev held them on 19 December 2026: a small website with every date to be
 * trusted, and a shop of 15,688 pages of which 7,267 share one date. More Handles' long-tail clicks came in that night, so
 * its figures hold none.
 */
type Read = { ages: FreshnessSeen["ages"]; oldMost: FreshnessSeen["oldMost"]; oldFell: FreshnessSeen["oldFell"]; bulkDays: number; searchConsole: boolean; before: object | null; longTailKept: FreshnessSeen["longTailKept"] };
const HELD = readFixture("freshness") as Record<"ronins" | "handles", Record<MenuPeriod, Read>>;
const NAMES: Record<Age, string> = { under3: "Under 3 months", to6: "3 to 6 months", to12: "6 to 12 months", to24: "1 to 2 years", over24: "Over 2 years", bulk: "All at once", none: "No date" };

const eyeOf = (read: Read, over: Partial<FreshnessSeen> = {}) => freshnessEye(
  { ages: read.ages, oldMost: read.oldMost, oldFell: read.oldFell, bulkDays: read.bulkDays, searchConsole: read.searchConsole, comparable: read.before !== null, longTailKept: read.longTailKept, ...over },
  { website: "shop.example", dates: "1 to 17 December", datesBefore: "1 to 17 November", today: "2026-12-19", nameOf: (age) => NAMES[age], dayOf: (day) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) },
);

function said(data: unknown): string[] {
  expectEyeHolds("insights.freshness", data);
  const lines = pageFindings("insights.freshness", pageDataFor(data, "insights.freshness")).map(findingWords);
  // `SHOW_FINDINGS=1 npx vitest run … --silent=false` prints the findings, to read them as a business owner would.
  if (process.env.SHOW_FINDINGS) console.log(lines.map((line) => `  ${line}`).join("\n"));
  for (const line of lines) expect(line, line).not.toMatch(/undefined|NaN|null|\$|£/);
  return lines;
}

describe("Insights → Freshness's eye", () => {
  test.each(CALENDAR_PERIODS.flatMap((period) => (["ronins", "handles"] as const).map((site) => [site, period] as const)))("%s, %s: the page's headline and at least four things", (site, period) => {
    if (process.env.SHOW_FINDINGS) console.log(`${site} ${period}`);
    const lines = said(eyeOf(HELD[site][period]));
    expect(lines.length, lines.join("\n")).toBeGreaterThanOrEqual(5);
    expect(lines.join("\n")).toMatch(/Pages over a year old: .*pages with a date/);
    // The old page people see most is named.
    expect(lines.join("\n")).toContain(HELD[site][period].oldMost[0].page);
  });

  test("with Search Console off it still says how old the pages are, and nothing of Google's", () => {
    const lines = said(eyeOf(HELD.handles.lastMonth, { searchConsole: false }));
    expect(lines.length).toBeGreaterThanOrEqual(4);
    expect(lines.join("\n")).not.toMatch(/click|impression|Google/i);
  });

  test("a website with no dates hands it nothing", () => {
    const none = HELD.ronins.thisMonth.ages.map((one) => (one.age === "none" ? one : { ...one, pages: 0 }));
    expect(eyeOf({ ...HELD.ronins.thisMonth, ages: none })).toBeNull();
  });

  test("whole months since a page last changed", () => {
    expect([monthsSince("2025-11-01", "2026-12-19"), monthsSince("2025-12-20", "2026-12-19"), monthsSince("2026-12-19", "2026-12-19")]).toEqual([13, 11, 0]);
  });
});
