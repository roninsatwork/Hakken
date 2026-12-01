import { describe, expect, test } from "vitest";
import { expectEyeHolds } from "@/src/test/eyeHolds";
import { readFixture } from "@/src/test/readFixture";
import en from "@/messages/en.json";
import {
  bandsSees, keywordsSees, newLostSees, pagesSees, searchSees, structureSees, withoutGuessedMoney,
} from "./eyeData/visibilityKeywords";
import { findingWords, type Finding } from "./findings";
import { pageDataFor } from "./pageData";
import { pageFindings } from "./pageFindings";

const saved = readFixture("moreHandlesVisibilityLinksKeywords");

/**
 * Visibility's Backlinks and Keywords pages, on every period the date menu offers, on the figures the dev deployment held
 * on 3 November 2026 (ask-hakken-every-chart-page-plan-2026-11-03.md, section 10; Anthony, 2026-11-03: "we have a date
 * selection picker FFS … please add this to your tests"). More Handles (morehandles.co.uk) for every Backlinks page and
 * for A search; its rival doorhandlecompany.co.uk for the Keywords lists, as More Handles' own keyword list held no
 * searches that day (its copy and its check counted none, while its ranks hold some: a data fault, reported). Each page's
 * figures are built as the page builds them (`linkSees.ts`, `keywordSees.ts`), then cut as the eye cuts them.
 *
 * Visibility's figures come from checks on set days. Every website held one check, on 5 October, so nothing moved between
 * checks on any period: the findings set yours against your rivals' and parts against their whole. A period after the
 * check (This week, Last week, This month) shows the figures as they stood before its dates, as the Summary's boxes do.
 */

type Fixture = typeof saved;
type Period = Fixture["periods"]["lastMonth"];
const PERIODS = saved.periods as unknown as Record<string, Period>;
const U = saved.undated;
const NAMES = en.sites.seesNames;
const WHOLE = ["lastWeek", "lastMonth", "last3Months", "last6Months", "last12Months"] as const;
const BEGUN = ["thisWeek", "thisMonth"] as const;
const ALL = [...WHOLE, ...BEGUN] as const;

/** Never money, never Hakken's housekeeping: the words a finding must not hold. */
const NEVER = /(\$|£|€|cost|worth|cpc|per click|not sorted)/i;

/** The page's findings as its eye works them out, in the plain English sentences Jev reads. */
function said(screen: string, data: unknown): { findings: Finding[]; words: string[] } {
  expectEyeHolds(screen, data);
  const findings = pageFindings(screen, pageDataFor(data, screen));
  return { findings, words: findings.map(findingWords) };
}

/** The chart's lines, as the screens hand them: yours and each rival's. */
type Lines = Parameters<typeof keywordsSees>[2];
const series = (period: string) => PERIODS[period].series as unknown as Lines;
const dhcSeries = (period: string) => PERIODS[period].dhcSeries as unknown as Lines;

const PAGES: Record<string, { screen: string; dated: boolean; build: (period: string) => unknown; least: number; headline: RegExp }> = {
  searches: {
    screen: "visibility.keywords", dated: true, least: 4, headline: /^Searches that fell:/,
    build: (period) => keywordsSees(U.keywords as never, U.keywordFigures, series(period), { rivals: NAMES.rivals, rose: NAMES.rose, fell: NAMES.fell }),
  },
  bands: {
    screen: "visibility.keywordsBands", dated: true, least: 4, headline: /^morehandles\.co\.uk: of its searches on Google's first page/,
    build: (period) => bandsSees(series(period), U.bandMoves as never, U.bandMoved as never, { rivals: NAMES.rivals, pageOne: en.sites.bands.pageOne, pageTwo: en.sites.bands.pageTwo, closestOthers: NAMES.closestOthers }),
  },
  search: {
    screen: "visibility.keywordRecord", dated: true, least: 3, headline: /^morehandles\.co\.uk: place on Google 12/,
    build: (period) => searchSees(U.record as never, PERIODS[period].positions as never, null, "morehandles.co.uk", { rivals: NAMES.rivals, rivalsAbove: NAMES.rivalsAbove, rivalsMissing: NAMES.rivalsMissing }),
  },
  newLost: {
    // One check, its first: the page counts no moves of its own, so the supplier's across every search stand in, beside a
    // typical rival's share that fell. More Handles' new and fallen shares sit within three points of its rivals': no news.
    screen: "visibility.keywordsNewLost", dated: true, least: 3, headline: /^Searches ranked for: 2375 new and 0 lost/,
    build: (period) => newLostSees(PERIODS[period].checks as never, PERIODS[period].checksBefore as never, undefined, U.coverageMoves, series(period), { rivals: NAMES.rivals, rose: NAMES.rose, fell: NAMES.fell }),
  },
};

/** The Keywords lists on More Handles' rival, whose list the dev deployment held (1,000 searches, 139 pages, 24 sections). */
const RIVAL_PAGES: typeof PAGES = {
  searches: {
    screen: "visibility.keywords", dated: true, least: 4, headline: /^Searches that fell:/,
    build: (period) => keywordsSees(U.dhc.keywords as never, U.dhc.keywordFigures, dhcSeries(period), { rivals: NAMES.rivals, rose: NAMES.rose, fell: NAMES.fell }),
  },
  bands: {
    // Its top three and page two sit within three points of a typical rival's, which is no news: three things to say.
    screen: "visibility.keywordsBands", dated: true, least: 3, headline: /^doorhandlecompany\.co\.uk: of its searches on Google's first page/,
    build: (period) => bandsSees(dhcSeries(period), U.dhc.bandMoves as never, U.dhc.bandMoved as never, { rivals: NAMES.rivals, pageOne: en.sites.bands.pageOne, pageTwo: en.sites.bands.pageTwo, closestOthers: NAMES.closestOthers }),
  },
  newLost: {
    screen: "visibility.keywordsNewLost", dated: true, least: 4, headline: /^Searches ranked for: 1728 new and 0 lost/,
    build: (period) => newLostSees(PERIODS[period].dhcChecks as never, PERIODS[period].dhcChecksBefore as never, undefined, U.dhcCoverageMoves, dhcSeries(period), { rivals: NAMES.rivals, rose: NAMES.rose, fell: NAMES.fell }),
  },
  pages: {
    screen: "visibility.keywordsPages", dated: true, least: 4, headline: /^\/ holds/,
    build: (period) => pagesSees(U.dhc.pages as never, U.dhc.pageFigures, dhcSeries(period), (kind) => (en.sites.common.pageTypes as Record<string, string>)[kind] ?? kind, { website: "doorhandlecompany.co.uk", itsSearches: NAMES.itsSearches, quietPages: NAMES.quietPages, topFive: NAMES.topFive, oneSearch: NAMES.oneSearch }),
  },
  structure: {
    screen: "visibility.keywordsStructure", dated: false, least: 4, headline: /^\/ holds/,
    build: () => structureSees(U.dhc.sections as never, { itsSearches: NAMES.itsSearches, wholeWebsite: NAMES.wholeWebsite }),
  },
};

function checkPage(website: string, name: string, page: (typeof PAGES)[string]) {
  // An undated page shows the newest check whatever the dates: one run stands for every period.
  for (const period of page.dated ? ALL : (["lastMonth"] as const)) {
    test(`${website}: ${name} on ${page.dated ? period : "any period (the page shows the newest check)"}`, () => {
      const { findings, words } = said(page.screen, page.build(period));
      if (process.env.PRINT_FINDINGS) console.log(`\n${website} ${name} ${period}\n  ${words.join("\n  ")}`);
      const shown = words.join("\n");
      const begun = (BEGUN as readonly string[]).includes(period);
      expect(findings.length, shown).toBeGreaterThanOrEqual(begun ? Math.min(2, page.least) : page.least);
      expect(words.some((line) => page.headline.test(line)), shown).toBe(true);
      expect(words.some((line) => NEVER.test(line)), shown).toBe(false);
      // Every figure a finding names is keyed, and none is a code or an id.
      for (const finding of findings) {
        expect(finding.facts.length, finding.id).toBeGreaterThan(0);
        expect(String(finding.params.name ?? ""), finding.id).not.toMatch(/^[A-Z][A-Z0-9_]+$|^[0-9a-z]{31,37}$/);
      }
    });
  }
}

describe("Keywords find the biggest things on every period the date menu offers (dev figures, 3 November 2026)", () => {
  for (const [name, page] of Object.entries(PAGES)) checkPage("morehandles.co.uk", name, page);
  for (const [name, page] of Object.entries(RIVAL_PAGES)) checkPage("doorhandlecompany.co.uk", name, page);
});

// Every guessed money figure off (Anthony, 2026-11-03: "Yes, all of it"): the eye's writer and chat never read one either.
describe("no guessed money reaches the eye", () => {
  test("a keyword list's rows and a search's record are handed without what a click costs or what visits are worth", () => {
    const row = { keyword: "door handles", position: 12, change: 0, volume: 49500, traffic: 224.8, page: "/door-handles.html", status: "NEW", cpc: 0.97, trafficValue: 218 };
    const handed = JSON.stringify([
      keywordsSees({ rows: [row], total: 1, page: 1, pages: 1 }, null, [], { rivals: NAMES.rivals, rose: NAMES.rose, fell: NAMES.fell }),
      searchSees({ ...U.record, rank: { ...U.record.rank, cpc: 0.97, trafficValue: 218 } } as never, [], null, "morehandles.co.uk", { rivals: NAMES.rivals, rivalsAbove: NAMES.rivalsAbove, rivalsMissing: NAMES.rivalsMissing }),
      withoutGuessedMoney({ record: { rank: { cpc: 0.97, trafficValue: 218, traffic: 225 } }, keywords: { rows: [row] } }),
    ]);
    expect(handed).not.toMatch(/cpc|trafficValue/);
    expect(handed).toContain("224.8");
  });
});
