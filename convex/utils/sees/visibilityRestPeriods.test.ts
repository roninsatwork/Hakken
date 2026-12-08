import { describe, expect, test } from "vitest";
import en from "@/messages/en.json";
import { expectEyeHolds } from "@/src/test/eyeHolds";
import { readFixture } from "@/src/test/readFixture";
import { bandSquareSees } from "./eyeData/visibilityKeywords";
import { backlinkSees, brokenLinksSees, linkingWebsiteSees, linkingWebsitesSees } from "./eyeData/visibilityLinkLists";
import { businessSees, mapSearchSees, mapsSees, nearbySees, officesSees, profileSees } from "./eyeData/visibilityLocal";
import { questionSees, sourceWebsiteSees, sourcesSees } from "./eyeData/visibilityRadar";
import { findingWords } from "./findings";
import { pageDataFor } from "./pageData";
import { pageFindings } from "./pageFindings";

/**
 * Sixteen Visibility screens whose eye found nothing until 22 November 2026 (visibility-16-eyes; AGENTS.md, "What Hakken
 * Sees On A Screen": "never weak, empty or broken on any page, for any dates"), on every period the date menu offers. Each
 * page's figures are built the way the page builds them (`eyeData/visibilityLinkLists.ts`, `visibilityLocal.ts`,
 * `visibilityRadar.ts`, `visibilityKeywords.ts`), in the screens' own English words, cut as the eye cuts them, and read by
 * its own rules (`own/visibilityLinkLists.ts`, `visibilityLocal.ts`, `visibilityRadar.ts`, `visibilityBandsAndPages.ts`).
 *
 * The figures are Ronins' (its address read as ronins.example, as the owner's own domain stays out of fixtures), as saved on dev on 22 November 2026 (`roninsVisibilityRest.json`). The
 * screens show the newest check, list or month whatever the dates, so their figures are the same on every period and must
 * find their headline and four things or more on each. One business counts its posts over the dates. Rival activity and
 * Your listings lost their eyes on 1 December 2026 (local-redo-plan-2026-12-01.md): the first folded into Local
 * competitors, and Citations is a setup page.
 */

type Row = Record<string, unknown>;
type Period = "thisWeek" | "lastWeek" | "last2Weeks" | "thisMonth" | "lastMonth" | "last3Months" | "last6Months" | "last12Months";
const PERIODS: readonly Period[] = ["thisWeek", "lastWeek", "last2Weeks", "thisMonth", "lastMonth", "last3Months", "last6Months", "last12Months"];
const HELD = readFixture("roninsVisibilityRest") as Record<string, never>;
const HOST = "ronins.example";

const names = en.sites.seesNames;
const kinds = en.sites.radar.sources.kinds as Record<string, string>;
const kindName = (kind: string) => kinds[kind] ?? kind;
const bands = en.sites.overview.bands as Record<string, string>;
const details = en.sites.local.profile.details.names as Record<string, string>;
const noAnchor = en.sites.backlinksAnchors.noAnchor;

/** Each finding in words, as Jev and the writer read them, with the eye held to its promises on the page. */
function said(screen: string, data: unknown): string[] {
  expect(data, `${screen}: the builder handed nothing`).toBeTruthy();
  expectEyeHolds(screen, data);
  const lines = pageFindings(screen, pageDataFor(data, screen)).map(findingWords);
  // `SHOW_FINDINGS=1 npx vitest run … --silent=false` prints every page's findings, to read them as a business owner would.
  if (process.env.SHOW_FINDINGS) console.log(`${screen}\n  ${lines.join("\n  ")}`);
  return lines;
}

/** Never guessed money, never a code or a gap where a name should be. */
function expectClean(lines: readonly string[]) {
  for (const line of lines) {
    expect(line, line).not.toMatch(/\$|£|cost|worth|spend|per click|cpc/i);
    expect(line, line).not.toMatch(/undefined|NaN|null|\bnav\b|\bYOURS\b|\bRIVAL\b|\bWEBSITE\b|\bFORUM\b|PHOTOS_ADDED|RATING_CHANGE/);
    expect(line, line).not.toMatch(/\b[0-9a-z]{32}\b/);
  }
}

/** A page's headline first among its findings, and at least `least` things in all. */
function expectHeadline(lines: readonly string[], headline: RegExp, least = 4) {
  expectClean(lines);
  expect(lines.length, lines.join("\n")).toBeGreaterThanOrEqual(least);
  expect(lines.some((line) => headline.test(line)), lines.join("\n")).toBe(true);
}

/** Each screen's figures, built as the screen builds them: the same whatever the date menu says. */
function screens(): Record<string, unknown> {
  return {
    // The charts' 12 months as each screen draws them, saved on 1 December 2026 (backlinks-charts-plan-2026-12-01.md).
    "visibility.backlinksDomains": linkingWebsitesSees(
      HELD.referringDomains,
      HELD.linkTotals,
      { linkingNow: names.linkingNow, stoppedLinking: names.stoppedLinking, referringDomainsYear: names.referringDomainsYear, domainRankYear: names.domainRankYear, lostYear: names.lostYear, newYear: names.newYear },
      HELD.referringDomainsYear,
    ),
    "visibility.backlinksDomain": linkingWebsiteSees(HELD.linkingWebsite, HELD.linkTotals, { noAnchor, followedHeld: names.followedHeld, lostHeld: names.lostHeld }, (HELD.referringDomains as { rows: never[] }).rows.slice(0, 10)),
    "visibility.backlinksBroken": brokenLinksSees(HELD.brokenBacklinks, HELD.linkTotals, { brokenLinks: names.brokenLinks, brokenFollowed: names.brokenFollowed, brokenWebsites: names.brokenWebsites, brokenSince: names.brokenSince }, HELD.brokenYear),
    "visibility.backlinksLink": backlinkSees(HELD.backlinkRecord, (HELD.backlinkRecord as { site: never }).site, { noAnchor, thisBacklink: names.thisBacklink, linksAverage: names.linksAverage, followedHeld: names.followedHeld, lostHeld: names.lostHeld }),
    "visibility.keywordsBandsMoved": bandSquareSees(HELD.bandMovedDown, HELD.bandMoves, { from: "p11_20", to: "p21_50" }, { square: `From ${bands.p11_20} to ${bands.p21_50}`, from: bands.p11_20, to: bands.p21_50 }),
    // The Local charts' 12 months, saved on 1 December 2026 (local-redo-plan-2026-12-01.md).
    "visibility.localProfile": profileSees({ ...(HELD.localProfile as Row), lines: (HELD.localProfileYear as { lines: never[] }).lines } as never, (detail) => details[detail] ?? detail, { searchesChecked: names.searchesChecked, rivalsAverage: names.rivalsAverage, reviewsAnswered: names.reviewsAnswered, detailsToFix: names.detailsToFix }),
    "visibility.localMaps": mapsSees({ ...(HELD.localMaps as Row), lines: (HELD.localMapsYear as { lines: never[] }).lines } as never, { searchesChecked: names.searchesChecked }),
    "visibility.localOffices": officesSees(HELD.localOffices, { yourOffices: names.yourOffices }),
    "visibility.localMapSearch": mapSearchSees(HELD.localMapSearch, "ai agency", { localPackAverage: names.localPackAverage }),
    "visibility.localMarket": nearbySees({ ...(HELD.localMarket as Row), lines: (HELD.localMarketYear as { lines: never[] }).lines } as never, { moreReviewsNearby: names.moreReviewsNearby }),
    "visibility.business": businessSees(HELD.businessAirSocial, "2026-11-22", { you: HOST }),
    "visibility.question": questionSees(HELD.radarQuestion, kindName, HOST, { yourRivals: names.yourRivals }),
    "visibility.radarSources": sourcesSees(HELD.radarSources, kindName, { namingYou: names.namingYou, neverBesideYou: names.neverBesideYou, besideRivals: names.besideRivals }),
    "visibility.website": sourceWebsiteSees(HELD.radarWebsite, kindName, { besideRivals: names.besideRivals, pagesNamingYou: names.pagesNamingYou }),
  };
}

/** Each screen's headline, as its first finding says it. */
const HEADLINES: Record<string, RegExp> = {
  "visibility.backlinksDomains": /^Websites linking to you now holds 9\d(\.\d)?% of the list's linking websites\.$/,
  "visibility.backlinksDomain": /^mei\.org\.uk holds 28\.1% of the list's links\.$/,
  "visibility.backlinksBroken": /^Broken links: 1 of all 6972 links, 0\.01%\.$/,
  "visibility.backlinksLink": /^This backlink: page rank/,
  "visibility.keywordsBandsMoved": /^From 11–20 to 21–50: searches 2, against 180 for 21–50\.$/,
  "visibility.localProfile": /^Ronins: searches in the local pack 0, against 2 for The searches checked\.$/,
  "visibility.localMaps": /^Ronins: searches in the local pack 0, against 2 for The searches checked\.$/,
  "visibility.localOffices": /^Your offices: searches in the local pack 1, against 6 for The searches checked\.$/,
  "visibility.localMapSearch": /^Ronins: reviews 15, against 37 for The local pack, on average\.$/,
  "visibility.localMarket": /^Businesses near you with more reviews holds 8\.3% of the list's businesses of your kind nearby\.$/,
  "visibility.business": /^Air Social: reviews 64, against 15 for ronins\.example\.$/,
  "visibility.question": /^ronins\.example holds 100% of the list's businesses the answer names\.$/,
  "visibility.radarSources": /^Websites cited in answers naming you holds 37\.8% of the list's websites\.$/,
  "visibility.website": /^reddit\.com: times cited beside you 35, against 101 for Beside your tracked websites\.$/,
};

describe("sixteen Visibility screens find their headline and four things on every period (Ronins, 22 November 2026)", () => {
  for (const period of PERIODS) {
    test(period, () => {
      // Every screen read first, then each held to its headline: a failure names every screen's findings, not the first.
      const read = Object.entries(screens()).map(([screen, data]) => [screen, said(screen, data)] as const);
      for (const [screen, lines] of read) expectHeadline(lines, HEADLINES[screen]);
    });
  }
});

describe("the screens' other shapes on Ronins' figures", () => {
  test("a square of searches new to the list has no place before, so it says each one's place now and the band it joined", () => {
    const lines = said("visibility.keywordsBandsMoved", bandSquareSees(HELD.bandMovedNew, HELD.bandMoves, { from: "none", to: "p04_10" }, { square: `Newly ranking in ${bands.p04_10}`, from: null, to: bands.p04_10 }));
    expectHeadline(lines, /^Newly ranking in 4–10: searches 1, against 182 for 4–10\.$/, 3);
    expect(lines.some((line) => /biggest (climb|drop)/.test(line)), lines.join("\n")).toBe(false);
  });

  test("a business that hasn't posted for years still sets its reviews and its map searches beside yours", () => {
    const lines = said("visibility.business", businessSees(HELD.businessWebsiteSpace, "2026-11-22", { you: HOST }));
    expectHeadline(lines, /^The Website Space: reviews 39, against 15 for ronins\.example\.$/, 3);
    expect(lines.some((line) => /posts on Google/.test(line)), lines.join("\n")).toBe(false);
  });

  test("the brand question names you first and sets your page among the reference and video pages it quotes", () => {
    const lines = said("visibility.question", questionSees(HELD.radarQuestionBrand, kindName, HOST, { yourRivals: names.yourRivals }));
    expectHeadline(lines, /^ronins\.example holds 100% of the list's businesses the answer names\.$/);
  });

  test("a linking website's screen hands its eye figures at last: before 22 November it handed none", () => {
    const handed = pageDataFor(screens()["visibility.backlinksDomain"], "visibility.backlinksDomain") as Row;
    expect(handed).toMatchObject({ linkingSite: { name: "mei.org.uk", backlinks: 1958 }, whole: { backlinks: 6972 } });
  });

  test("Sources names the place your rivals are quoted and you never are, never a rival's own site", () => {
    const lines = said("visibility.radarSources", screens()["visibility.radarSources"]);
    expect(lines).toContain("techradar.com: times cited beside you 0, against 34 for Beside your tracked websites.");
    expect(lines.some((line) => /^plugandplaydesign\.co\.uk: times cited beside you 0/.test(line)), lines.join("\n")).toBe(false);
  });

  test("a change to a profile is said with its own day, never as the span before", () => {
    const lines = said("visibility.business", screens()["visibility.business"]);
    expect(lines).toContain("Air Social: photos 103, against 95 for Air Social, before 2026-11-02.");
    expect(lines.some((line) => /photos (up|down) .* the span before/.test(line)), lines.join("\n")).toBe(false);
  });

  test("a screen with nothing saved hands its eye nothing, so it says nothing untrue", () => {
    expect(linkingWebsitesSees(null, null, { linkingNow: "", stoppedLinking: "" })).toBeUndefined();
    expect(linkingWebsiteSees(null, null, { noAnchor, followedHeld: "", lostHeld: "" })).toBeUndefined();
    expect(brokenLinksSees(undefined, null, { brokenLinks: "", brokenFollowed: "", brokenWebsites: "" })).toBeUndefined();
    expect(bandSquareSees(undefined, null, { from: "p11_20", to: "p21_50" }, { square: "", from: "", to: "" })).toBeUndefined();
    expect(profileSees({ office: null }, (detail) => detail, { searchesChecked: "", rivalsAverage: "", reviewsAnswered: "", detailsToFix: "" })).toBeUndefined();
    expect(mapsSees(null, { searchesChecked: "" })).toBeUndefined();
    expect(nearbySees(undefined, { moreReviewsNearby: "" })).toBeUndefined();
    expect(businessSees({ ...(HELD.businessAirSocial as Row), found: false } as never, "2026-11-22", { you: HOST })).toBeUndefined();
    expect(questionSees({ ...(HELD.radarQuestion as Row), found: false } as never, kindName, HOST, { yourRivals: "" })).toBeUndefined();
    expect(sourcesSees({ websites: [], yourTimes: null, yourPages: null }, kindName, { namingYou: "", neverBesideYou: "", besideRivals: "" })).toBeUndefined();
    expect(sourceWebsiteSees(null, kindName, { besideRivals: "", pagesNamingYou: "" })).toBeUndefined();
  });
});
