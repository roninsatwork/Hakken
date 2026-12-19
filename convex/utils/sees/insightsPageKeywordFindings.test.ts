import { describe, expect, test } from "vitest";
import type { FunctionReturnType } from "convex/server";
import type { api } from "@/convex/_generated/api";
import { expectEyeHolds } from "@/src/test/eyeHolds";
import { readFixture } from "@/src/test/readFixture";
import { keywordEyeData } from "@/src/app/(dashboard)/app/insights/_components/pages/pageRanksFigures";
import { trackedOf } from "@/src/app/(dashboard)/app/insights/_components/pages/pageEye";
import { insightsPageFindings } from "./own/insightsPages";
import en from "@/messages/en.json";
import { findingWords } from "./findings";
import { pageDataFor } from "./pageData";
import { pageFindings } from "./pageFindings";

/**
 * Insights → Pages → a page → a keyword's eye (insights-page-tracked-ranks-plan-2026-12-18.md). It reads Ronins' saved
 * figures as dev held them on 18 December 2026 (`roninsInsightsPageKeyword.json`), its own domain written
 * `ronins.example`: "app designer uk", where three of seven tracked websites are above /mobile-app-developers/ and three
 * aren't on Google's page, and "ai agency", where /ai-agency/ is first. The page has no Dates menu: it shows
 * Visibility's newest check whatever the dates, so each keyword is its one period. Its rules are Visibility's keyword
 * screen's (`visibility.keywordRecord`), read from the same shape, so the two screens say the same about a keyword.
 */

const SCREEN = "insights.pageKeyword";
type Ready = Extract<FunctionReturnType<typeof api.insightsPageRanks.keywordRanks>, { state: "READY" }>;
type Ranks = FunctionReturnType<typeof api.insightsPageRanks.pageRanks>;
/** Two keywords' pages, and part 07 of /mobile-app-developers/: 17 of its 20 keywords with a tracked website above it. */
const HELD = readFixture("roninsInsightsPageKeyword") as { appDesignerUk: Ready; aiAgency: Ready; mobileAppDevelopersPage: Ranks };
const NAMES = { rivals: en.sites.seesNames.trackedTypical, rivalsAbove: en.sites.seesNames.trackedAbove, rivalsMissing: en.sites.seesNames.trackedMissing };

function said(read: Ready): string[] {
  const data = keywordEyeData(read, "ronins.example", NAMES);
  expectEyeHolds(SCREEN, data);
  const lines = pageFindings(SCREEN, pageDataFor(data, SCREEN)).map(findingWords);
  // `SHOW_FINDINGS=1 npx vitest run … --silent=false` prints the findings, to read them as a business owner would.
  if (process.env.SHOW_FINDINGS) console.log(`${SCREEN}: ${read.keyword}\n  ${lines.join("\n  ")}`);
  for (const line of lines) expect(line, line).not.toMatch(/\$|£|cost|worth|undefined|NaN|null/i);
  return lines;
}

describe(`${SCREEN}: the eye on a keyword's page`, () => {
  test("behind: the best tracked website, a typical one, those above and those Google didn't show", () => {
    const lines = said(HELD.appDesignerUk);
    expect(lines.length).toBeGreaterThanOrEqual(4);
    expect(lines.join("\n")).toContain("chilliapple.co.uk");
    expect(lines.join("\n")).toContain("Tracked websites ranking above you");
    expect(lines.join("\n")).toContain("Tracked websites with no place known");
  });

  test("first: against the next tracked website, and how many Google didn't show", () => {
    const lines = said(HELD.aiAgency);
    expect(lines.length).toBeGreaterThanOrEqual(3);
    expect(lines.join("\n")).toContain("ronins.example");
  });
});

describe("insights.page: part 07 on a page's eye", () => {
  test("says how many of the page's keywords a tracked website is above it on, out of them all", () => {
    const lines = insightsPageFindings({ tracked: trackedOf(HELD.mobileAppDevelopersPage) }).map(findingWords);
    expect(lines).toEqual(["Keywords where a tracked website is above this page: 17 of the keywords this page ranks for, 85%."]);
  });
});
