import { describe, expect, test } from "vitest";
import type { FunctionReturnType } from "convex/server";
import type { api } from "@/convex/_generated/api";
import { expectEyeHolds } from "@/src/test/eyeHolds";
import { readFixture } from "@/src/test/readFixture";
import { pairEyeData } from "@/src/app/(dashboard)/app/insights/_components/cannibalisation/pairEye";
import { findingWords } from "./findings";
import { pageDataFor } from "./pageData";
import { pageFindings } from "./pageFindings";

/**
 * Insights → Cannibalisation → a pair's page's eye (insights-cannibalisation-plan-2026-12-16.md; AGENTS.md, "What
 * Hakken Sees On A Screen"). It reads Ronins' /web-design-london/ and /custom-web-design-agency/ as dev held them on
 * 16 December 2026 (`roninsCannibalisationPair.json`): the pair's own read and its days for every period the Dates menu
 * offers, handed to the eye as the page hands it (`pairEye.ts`). Its own domain is written `ronins.example`, as in every
 * fixture.
 *
 * This week held one day, 14 December: no swap can be counted on one day, so it finds less, but the pair still shares
 * 110 keywords that day. Every period finds which page Google showed most and at least two more things.
 */

type Period = "thisWeek" | "lastWeek" | "last2Weeks" | "thisMonth" | "lastMonth" | "last3Months" | "last6Months" | "last12Months";
const PERIODS: readonly Period[] = ["thisWeek", "lastWeek", "last2Weeks", "thisMonth", "lastMonth", "last3Months", "last6Months", "last12Months"];
const SCREEN = "insights.cannibalisationPair";

type Detail = FunctionReturnType<typeof api.insightsCannibalisation.pairDetail>;
type Days = FunctionReturnType<typeof api.insightsCannibalisation.pairDays>;
const HELD = readFixture("roninsCannibalisationPair") as Record<Period, { detail: Detail; days: Days }>;

/** Each period's dates by name, as the page's menu says them. */
const DATES: Record<Period, string> = {
  thisWeek: "this week", lastWeek: "last week", last2Weeks: "the last 2 weeks", thisMonth: "December", lastMonth: "November 2026",
  last3Months: "the last 3 months", last6Months: "the last 6 months", last12Months: "the last 12 months",
};

const handed = (period: Period) => pairEyeData(HELD[period].detail, HELD[period].days, DATES[period]);

/** Each finding in words, with the eye held to its promises on the page. */
function said(data: unknown): string[] {
  expectEyeHolds(SCREEN, data);
  const lines = pageFindings(SCREEN, pageDataFor(data, SCREEN)).map(findingWords);
  // `SHOW_FINDINGS=1 npx vitest run … --silent=false` prints the findings, to read them as a business owner would.
  if (process.env.SHOW_FINDINGS) console.log(`${SCREEN}\n  ${lines.join("\n  ")}`);
  return lines;
}

describe(`${SCREEN}: the eye finds which page Google showed most and more on every period`, () => {
  for (const period of PERIODS) {
    test(period, () => {
      const lines = said(handed(period));
      for (const line of lines) {
        expect(line, line).not.toMatch(/\$|£|cost|worth|spend|per click|cpc/i);
        expect(line, line).not.toMatch(/undefined|NaN|null|showings/);
      }
      // The headline and at least four things, on every period the date menu offers (AGENTS.md, "What Hakken Sees").
      expect(lines.length, lines.join("\n")).toBeGreaterThanOrEqual(5);
      expect(lines.join("\n"), lines.join("\n")).toMatch(/Keywords Google showed \/(web-design-london|custom-web-design-agency)\/ for more than the other page/);
    });
  }
});

describe("what the pair's eye is handed", () => {
  test("whole percents stay whole: no field the eye would read as a fraction", () => {
    const data = pageDataFor(handed("lastMonth"), SCREEN) as Record<string, unknown>;
    const fields = (value: unknown): string[] => (Array.isArray(value) ? value.flatMap(fields) : value && typeof value === "object" ? Object.entries(value).flatMap(([key, inner]) => [key, ...fields(inner)]) : []);
    expect(fields(data).filter((key) => /(rate|share|ctr)$/i.test(key))).toEqual([]);
  });

  test("the days Google swapped them are counted from the chart's days, every keyword added together", () => {
    const data = handed("lastMonth");
    expect(data?.daysHeld).toBe(30);
    expect(data?.swapDays).toBeGreaterThan(0);
  });

  test("a pair that isn't one in the dates hands the eye nothing", () => {
    expect(pairEyeData({ ...HELD.lastMonth.detail, pair: null }, HELD.lastMonth.days, DATES.lastMonth)).toBeNull();
  });
});
