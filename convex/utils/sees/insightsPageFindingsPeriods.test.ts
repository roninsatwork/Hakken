import { describe, expect, test } from "vitest";
import type { FunctionReturnType } from "convex/server";
import type { api } from "@/convex/_generated/api";
import { expectEyeHolds } from "@/src/test/eyeHolds";
import { readFixture } from "@/src/test/readFixture";
import { pageEyeData } from "@/src/app/(dashboard)/app/insights/_components/pages/pageEye";
import en from "@/messages/en.json";
import { findingWords } from "./findings";
import { pageDataFor } from "./pageData";
import { pageFindings } from "./pageFindings";

/**
 * Insights → Pages → one page's eye (15 December 2026; AGENTS.md, "What Hakken Sees On A Screen"). It reads Ronins'
 * /ai-agency/ as dev held it on 15 December 2026 (`roninsInsightsPage.json`): the page's own read and its keywords' for
 * every period the Dates menu offers, each set against the period before, handed to the eye as the page hands it
 * (`pageEye.ts`). Its own domain is written `ronins.example`, as in every fixture. Each period's keywords are cut to the
 * 60 with the most clicks and the 40 shown most of the rest; every search's totals are kept beside them.
 *
 * This week held one day, 14 December, with one visit and no Search Console day yet: too little to trust, so the eye
 * finds nothing rather than read a visit as a story. Every other period finds its headline and four things.
 */

type Period = "thisWeek" | "lastWeek" | "last2Weeks" | "thisMonth" | "lastMonth" | "last3Months" | "last6Months" | "last12Months";
const PERIODS: readonly Period[] = ["thisWeek", "lastWeek", "last2Weeks", "thisMonth", "lastMonth", "last3Months", "last6Months", "last12Months"];
const SCREEN = "insights.page";

type Detail = NonNullable<FunctionReturnType<typeof api.insightsPages.pageDetail>>;
type Keywords = FunctionReturnType<typeof api.insightsPages.pageKeywords> & { clicks: number; impressions: number };
const HELD = readFixture("roninsInsightsPage") as Record<Period, { detail: Detail; keywords: Keywords }>;

/** Each period's dates and the period before, by name, as the page's menu and Compare with say them. */
const NAMES: Record<Period, { now: string; comparedWith: string }> = {
  thisWeek: { now: "this week", comparedWith: "last week" },
  lastWeek: { now: "last week", comparedWith: "the week before" },
  last2Weeks: { now: "the last 2 weeks", comparedWith: "the 2 weeks before" },
  thisMonth: { now: "December", comparedWith: "1 to 14 November" },
  lastMonth: { now: "November", comparedWith: "October" },
  last3Months: { now: "the last 3 months", comparedWith: "the 3 months before" },
  last6Months: { now: "the last 6 months", comparedWith: "the 6 months before" },
  last12Months: { now: "the last 12 months", comparedWith: "the 12 months before" },
};

const STUCK = en.insights.pages.page.stuck;
const ENGINES: Record<string, string> = { chatgpt: en.aiEngines.chatgpt, claude: en.aiEngines.claude, gemini: en.aiEngines.gemini, perplexity: en.aiEngines.perplexity, ai_mode: en.aiEngines.aiMode };
/** The page's own words for each stuck kind and assistant. */
const WORDS = { stuck: (kind: keyof typeof STUCK) => STUCK[kind], engine: (engine: string) => ENGINES[engine] ?? engine };

/** The period's figures as the page hands them, with every search's totals the fixture kept. */
function handed(period: Period) {
  const { detail, keywords } = HELD[period];
  const data = pageEyeData(detail, keywords, NAMES[period], WORDS);
  return { ...data, keywordTotals: { clicks: keywords.clicks, impressions: keywords.impressions } };
}

/** Each finding in words, with the eye held to its promises on the page. */
function said(data: unknown): string[] {
  expectEyeHolds(SCREEN, data);
  const lines = pageFindings(SCREEN, pageDataFor(data, SCREEN)).map(findingWords);
  // `SHOW_FINDINGS=1 npx vitest run … --silent=false` prints the findings, to read them as a business owner would.
  if (process.env.SHOW_FINDINGS) console.log(`${SCREEN}\n  ${lines.join("\n  ")}`);
  return lines;
}

describe(`${SCREEN}: the eye finds its headline and four things on every period`, () => {
  for (const period of PERIODS) {
    test(period, () => {
      const lines = said(handed(period));
      for (const line of lines) {
        expect(line, line).not.toMatch(/\$|£|cost|worth|spend|per click|cpc/i);
        expect(line, line).not.toMatch(/undefined|NaN|null/);
      }
      if (period === "thisWeek") {
        expect(lines, lines.join("\n")).toEqual([]);
        return;
      }
      expect(lines.length, lines.join("\n")).toBeGreaterThanOrEqual(4);
      // The headline: how one of the page's own figures moved against the dates before.
      expect(lines[0], lines.join("\n")).toMatch(/rose|fell/);
    });
  }
});

describe("what the page's eye is handed", () => {
  test("whole percents stay whole: no field the eye would read as a fraction", () => {
    const data = pageDataFor(handed("lastMonth"), SCREEN) as Record<string, unknown>;
    const fields = (value: unknown): string[] => (Array.isArray(value) ? value.flatMap(fields) : value && typeof value === "object" ? Object.entries(value).flatMap(([key, inner]) => [key, ...fields(inner)]) : []);
    expect(fields(data).filter((key) => /(rate|share|ctr)$/i.test(key))).toEqual([]);
  });

  test("last year's clicks are set against this year's every country's, as the box says", () => {
    const { detail, keywords } = HELD.lastMonth;
    const then = { ...detail.then!, clicks: 40, clicksNow: 80 };
    const data = pageEyeData({ ...detail, then }, keywords, NAMES.lastMonth, WORDS);
    expect(data.figures.clicks).toEqual({ now: 80, before: 40 });
  });
});
