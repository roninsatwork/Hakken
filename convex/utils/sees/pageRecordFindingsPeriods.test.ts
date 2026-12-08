import { describe, expect, test } from "vitest";
import en from "@/messages/en.json";
import { expectEyeHolds } from "@/src/test/eyeHolds";
import { readFixture } from "@/src/test/readFixture";
import { findingWords } from "./findings";
import { pageDataFor } from "./pageData";
import { pageFindings } from "./pageFindings";
import { pageSees } from "./eyeData/visibilityKeywords";

type Fixture = { record: Parameters<typeof pageSees>[0]; periods: Record<string, { from: string; to: string; checks: Parameters<typeof pageSees>[1] }> };
const FIXTURE = readFixture("moreHandlesPageRecord") as unknown as Fixture;
const NAMES = { thisPage: en.sites.pageRecord.chart.thisPage, rivals: en.sites.seesNames.trackedTypical };

/** What a page's own screen hands its eye for a period, built as the screen builds it. */
function pageOn(period: string) {
  const { from, to, checks } = FIXTURE.periods[period];
  return pageDataFor(pageSees(FIXTURE.record, checks, NAMES, { from, to }), "visibility.pageRecord");
}
const said = (period: string) => pageFindings("visibility.pageRecord", pageOn(period)).map(findingWords);

/**
 * A page's own screen finds its biggest things on every period the dates menu offers, on More Handles'
 * /cupboard-handles-knobs.html as saved on 27 November 2026 (Way 3; Anthony: "remember to wire up the page to what hakken
 * sees too"; AGENTS.md: the eye is never weak, empty or broken, for any dates). The page was checked on 5 October and
 * 15 November: a period holding both compares them, one holding one sets the page beside its tracked websites, and one
 * holding neither says nothing rather than make something up, as the screen says "Not checked". Last 2 weeks was added on
 * 6 December 2026 with the dates it had on 27 November, 14 to 27 November, and its checks in them read that day: it holds
 * the 15 November check.
 */
describe("a page's own screen finds its biggest things on every period (More Handles, 27 November 2026)", () => {
  for (const period of ["last3Months", "last6Months", "last12Months"]) {
    test(`${period}: both checks, so its headline is the move in its searches, and at least four things`, () => {
      expectEyeHolds("visibility.pageRecord", pageOn(period));
      const lines = said(period);
      expect(lines.length, lines.join("\n")).toBeGreaterThanOrEqual(4);
      expect(lines[0], lines.join("\n")).toMatch(/^\/cupboard-handles-knobs\.html: searches ranked for/);
      expect(lines.some((line) => line.startsWith("This page: searches on Google's first page")), lines.join("\n")).toBe(true);
      for (const line of lines) expect(line, line).not.toMatch(/\$|£|cost|worth|cpc|undefined|NaN|null/i);
    });
  }

  for (const period of ["last2Weeks", "thisMonth", "lastMonth"]) {
    test(`${period}: one check, so the page beside its tracked websites`, () => {
      expectEyeHolds("visibility.pageRecord", pageOn(period));
      const lines = said(period);
      expect(lines.length, lines.join("\n")).toBeGreaterThanOrEqual(2);
      expect(lines.some((line) => line.startsWith("This page: searches on Google's first page")), lines.join("\n")).toBe(true);
    });
  }

  for (const period of ["thisWeek", "lastWeek"]) {
    test(`${period}: no check, so nothing made up`, () => {
      expect(said(period)).toEqual([]);
    });
  }
});
