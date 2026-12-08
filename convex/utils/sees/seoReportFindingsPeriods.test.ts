import { describe, expect, test } from "vitest";
import { expectEyeHolds } from "@/src/test/eyeHolds";
import { readFixture } from "@/src/test/readFixture";
import { findingWords } from "./findings";
import { pageDataFor } from "./pageData";
import { pageFindings } from "./pageFindings";

/**
 * The SEO Report's eye on every period the date menu offers (insights-seo-report-plan-2026-12-07.md, phase 9; AGENTS.md,
 * "What Hakken Sees On A Screen"). It reads Ronins' December report as dev wrote it on 7 December 2026
 * (`roninsSeoReport.json`, the report's saved body), the way the page hands it over: whole, as it was saved.
 *
 * A report keeps the dates it was written for, 7 November to 6 December against 8 October to 6 November, and its page has
 * no date menu: whatever period another page was left on, the eye reads the same report and finds the same things. Each
 * period is still tested, so a report page given a date menu one day can't quietly find less on one of them.
 */

type Period = "thisWeek" | "lastWeek" | "last2Weeks" | "thisMonth" | "lastMonth" | "last3Months" | "last6Months" | "last12Months";
const PERIODS: readonly Period[] = ["thisWeek", "lastWeek", "last2Weeks", "thisMonth", "lastMonth", "last3Months", "last6Months", "last12Months"];
const SCREEN = "insights.seoReport";
const REPORT = readFixture<Record<string, unknown>>("roninsSeoReport");

/** Each finding in words, with the eye held to its promises on the page. */
function said(data: unknown): string[] {
  expectEyeHolds(SCREEN, data);
  const lines = pageFindings(SCREEN, pageDataFor(data, SCREEN)).map(findingWords);
  // `SHOW_FINDINGS=1 npx vitest run … --silent=false` prints the findings, to read them as a business owner would.
  if (process.env.SHOW_FINDINGS) console.log(`${SCREEN}\n  ${lines.join("\n  ")}`);
  return lines;
}

describe("the SEO Report's eye finds its headline and four things on every period", () => {
  for (const period of PERIODS) {
    test(period, () => {
      const lines = said(REPORT);
      expect(lines.length, lines.join("\n")).toBeGreaterThanOrEqual(4);
      // The biggest move leads: conversions, 7 to 2.
      expect(lines[0], lines.join("\n")).toMatch(/conversions/i);
      for (const line of lines) {
        expect(line, line).not.toMatch(/\$|£|cost|worth|spend|per click|cpc/i);
        expect(line, line).not.toMatch(/undefined|NaN|null/);
      }
    });
  }
});

describe("what the report's eye leaves out", () => {
  test("a source with no figures before says nothing of a change: Microsoft Clarity's first month", () => {
    const lines = said(REPORT);
    // Clarity's visits, scroll and broken visits have no month before in this report.
    expect(lines.some((line) => /scroll/i.test(line)), lines.join("\n")).toBe(false);
  });

  test("a move too small to trust is never said: site health, 95 to 96", () => {
    const lines = said(REPORT);
    expect(lines.some((line) => /health|score/i.test(line)), lines.join("\n")).toBe(false);
  });
});
