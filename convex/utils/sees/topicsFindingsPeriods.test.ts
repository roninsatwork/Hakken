import { describe, expect, test } from "vitest";
import { expectEyeHolds } from "@/src/test/eyeHolds";
import { readFixture } from "@/src/test/readFixture";
import { topicsModel, type TopicsHome } from "@/src/app/(dashboard)/app/insights/_components/topicsModel";
import { PART_KEYS, type TopicDetail } from "@/src/app/(dashboard)/app/insights/_components/topic/topicPageData";
import { topicEyeData, topicsEyeData } from "@/src/app/(dashboard)/app/insights/_components/topicsEye";
import { findingWords } from "./findings";
import { pageDataFor } from "./pageData";
import { pageFindings } from "./pageFindings";

/**
 * Topical Authority's eye on its four pages (8 December 2026; AGENTS.md, "What Hakken Sees On A Screen"). It reads
 * Ronins' topic map as dev held it on 8 December 2026 (`roninsTopicsHome.json`, the Topics pages' one read, and
 * `roninsTopicDetail.json`, one topic's page), handed to the eye the way each page hands it (`topicsEye.ts`). Its own domain is written `ronins.example`, as in every
 * fixture.
 *
 * The map is checked once a month and its pages have no date menu: whatever period another page was left on, the eye
 * reads the same month. Each period is still tested, so a page given a date menu one day can't quietly find less.
 */

type Period = "thisWeek" | "lastWeek" | "last2Weeks" | "thisMonth" | "lastMonth" | "last3Months" | "last6Months" | "last12Months";
const PERIODS: readonly Period[] = ["thisWeek", "lastWeek", "last2Weeks", "thisMonth", "lastMonth", "last3Months", "last6Months", "last12Months"];

const MODEL = topicsModel(readFixture("roninsTopicsHome") as TopicsHome);
const DETAIL = readFixture("roninsTopicDetail") as TopicDetail;
const PART_NAMES: Record<(typeof PART_KEYS)[number], string> = {
  coverage: "Coverage", keywords: "Page one", depth: "Depth", proof: "Proof", outside: "Links in", fresh: "Up to date", ai: "AI Overviews",
};
const firstGroup = [...MODEL.groups].sort((a, b) => b.topics.length - a.topics.length)[0]!;

const PAGES: ReadonlyArray<{ screen: string; data: () => unknown; headline: RegExp }> = [
  { screen: "insights.topics", data: () => topicsEyeData(MODEL, MODEL.topics, MODEL.groups, MODEL.pageCounts.all), headline: /topics/i },
  { screen: "insights.everyTopic", data: () => topicsEyeData(MODEL, MODEL.topics, null, MODEL.pageCounts.all), headline: /topics/i },
  {
    screen: "insights.topicGroup",
    data: () => ({
      group: firstGroup.name,
      ...topicsEyeData(MODEL, firstGroup.topics, null, Object.fromEntries(MODEL.sites.map((site) => [site, firstGroup.sites[site]?.pages ?? 0]))),
    }),
    headline: /topics/i,
  },
  { screen: "insights.topic", data: () => topicEyeData(DETAIL, MODEL, (key) => PART_NAMES[key]), headline: /keywords/i },
];

/** Each finding in words, with the eye held to its promises on the page. */
function said(screen: string, data: unknown): string[] {
  expectEyeHolds(screen, data);
  const lines = pageFindings(screen, pageDataFor(data, screen)).map(findingWords);
  // `SHOW_FINDINGS=1 npx vitest run … --silent=false` prints the findings, to read them as a business owner would.
  if (process.env.SHOW_FINDINGS) console.log(`${screen}\n  ${lines.join("\n  ")}`);
  return lines;
}

for (const page of PAGES) {
  describe(`${page.screen}: the eye finds its headline and four things on every period`, () => {
    const data = page.data();
    for (const period of PERIODS) {
      test(period, () => {
        const lines = said(page.screen, data);
        expect(lines.length, lines.join("\n")).toBeGreaterThanOrEqual(4);
        expect(lines[0], lines.join("\n")).toMatch(page.headline);
        for (const line of lines) {
          expect(line, line).not.toMatch(/\$|£|cost|worth|spend|per click|cpc|visits|conversions/i);
          expect(line, line).not.toMatch(/undefined|NaN|null/);
        }
      });
    }
  });
}

describe("what the Topics eye is handed", () => {
  test("a share of 1% stays 1%: the eye never reads a whole percent as a fraction", () => {
    // Ronins ranks for 1 of Ecommerce web design's 129 keywords. Named a plain "share", the eye's reader took the 1 for a
    // fraction and handed the writer 100% (Ronins' first press, 8 December 2026).
    const data = pageDataFor(topicsEyeData(MODEL, MODEL.topics, MODEL.groups, MODEL.pageCounts.all), "insights.topics") as { topicsMissing: Array<Record<string, unknown>> };
    const ecommerce = data.topicsMissing.find((row) => row.name === "Ecommerce web design");
    expect(ecommerce?.keywordSharePercent).toBe(1);
    for (const row of data.topicsMissing) expect(Object.keys(row).filter((key) => /share$/i.test(key))).toEqual([]);
  });
});
