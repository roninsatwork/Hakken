import { describe, expect, test } from "vitest";
import { expectEyeHolds } from "@/src/test/eyeHolds";
import { readFixture } from "@/src/test/readFixture";
import { mapsModel, type MapsHome } from "@/src/app/(dashboard)/app/insights/_components/maps/mapsModel";
import { linksEyeData, mapsEyeData, pageEyeData, planEyeData, topicEyeData } from "@/src/app/(dashboard)/app/insights/_components/maps/mapsEye";
import { findingWords } from "./findings";
import { pageDataFor } from "./pageData";
import { pageFindings } from "./pageFindings";

/**
 * Topical Maps' eye on its six pages (topical-maps-build-plan-2026-12-10.md, step 7; topical-maps-full-map-plan-2026-12-11.md,
 * step 9; AGENTS.md, "What Hakken Sees On A Screen"). It reads a website's map in the shape the pages read it
 * (`topicalMapScreens.mapHome`, `mapPage` and `mapLinks`), handed to the eye the way each page hands it (`mapsEye.ts`). It
 * reads two maps, both written `ronins.example` as in every fixture: the full map's canvas stand-ins for Ronins' nine key
 * topics (`standInMap*.json`: a page to write, a guide, a page to improve and a page you have), and Ronins' real map, made on
 * dev on 11 December 2026 before the full map (`roninsMapHome.json`, `roninsMapPage.json`, its "Mobile app development" page).
 * That map has no plan and no links, so its plan and links pages are read on the stand-ins alone, until Ronins' first full
 * map is made.
 *
 * A map is made once a month and its pages have no date menu: whatever period another page was left on, the eye reads the
 * same map. Each period is still tested, so a page given a date menu one day can't quietly find less.
 */

type Period = "thisWeek" | "lastWeek" | "last2Weeks" | "thisMonth" | "lastMonth" | "last3Months" | "last6Months" | "last12Months";
const PERIODS: readonly Period[] = ["thisWeek", "lastWeek", "last2Weeks", "thisMonth", "lastMonth", "last3Months", "last6Months", "last12Months"];

type PageRead = Parameters<typeof pageEyeData>[0];
const MODEL = mapsModel(readFixture("standInMapHome") as MapsHome)!;
const LINKS = readFixture<Parameters<typeof linksEyeData>[2]>("standInMapLinks");
const MAPS = [
  { name: "the stand-ins", model: MODEL, pages: ["standInMapPage", "standInMapGuide", "standInMapImprove", "standInMapHave"].map((name) => readFixture<PageRead>(name)), full: true },
  { name: "Ronins' real map", model: mapsModel(readFixture("roninsMapHome") as MapsHome)!, pages: [readFixture<PageRead>("roninsMapPage")], full: false },
];

const PAGES: ReadonlyArray<{ screen: string; name: string; data: () => unknown; headline: RegExp }> = MAPS.flatMap((map) => [
  { screen: "insights.topicalMaps", name: map.name, data: () => mapsEyeData(map.model), headline: /pages you have/i },
  { screen: "insights.mapPages", name: map.name, data: () => mapsEyeData(map.model), headline: /pages you have/i },
  { screen: "insights.topicalMap", name: map.name, data: () => topicEyeData(map.model, "mobile-apps"), headline: /pages you have/i },
  ...map.pages.map((page) => ({ screen: "insights.mapPage", name: `${map.name}, ${page.page.name}`, data: () => pageEyeData(page, map.model), headline: /searches google (showed|didn't show) you for/i })),
  ...(map.full ? [
    { screen: "insights.mapPlan", name: map.name, data: () => planEyeData(map.model, "mobile-apps"), headline: /pages to write/i },
    { screen: "insights.mapLinks", name: map.name, data: () => linksEyeData(map.model, "mobile-apps", LINKS), headline: /links you have/i },
  ] : []),
]);

/** Each finding in words, with the eye held to its promises on the page. */
function said(screen: string, data: unknown): string[] {
  expectEyeHolds(screen, data);
  const lines = pageFindings(screen, pageDataFor(data, screen)).map(findingWords);
  // `SHOW_FINDINGS=1 npx vitest run … --silent=false` prints the findings, to read them as a business owner would.
  if (process.env.SHOW_FINDINGS) console.log(`${screen}\n  ${lines.join("\n  ")}`);
  return lines;
}

for (const page of PAGES) {
  describe(`${page.screen}, ${page.name}: the eye finds its headline and four things on every period`, () => {
    const data = page.data();
    for (const period of PERIODS) {
      test(period, () => {
        const lines = said(page.screen, data);
        expect(lines.length, lines.join("\n")).toBeGreaterThanOrEqual(4);
        expect(lines[0], lines.join("\n")).toMatch(page.headline);
        for (const line of lines) {
          expect(line, line).not.toMatch(/\$|£|cost of|worth|spend|per click|cpc|visits|conversions/i);
          expect(line, line).not.toMatch(/undefined|NaN|null|\d{4}-\d{2}/);
        }
      });
    }
  });
}

describe("Topical Maps' eye on a map with nothing to write", () => {
  test("finds the pages you have, and names no page to write", () => {
    const done = { ...MODEL, pages: MODEL.pages.map((row) => ({ ...row, status: "HAVE" as const })) };
    const lines = said("insights.topicalMaps", mapsEyeData(done));
    expect(lines[0]).toMatch(/pages you have/i);
    expect(lines.join("\n")).not.toMatch(/to write/i);
  });
});
