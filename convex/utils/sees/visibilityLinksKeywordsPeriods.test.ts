import { describe, expect, test } from "vitest";
import { expectEyeHolds } from "@/src/test/eyeHolds";
import { readFixture } from "@/src/test/readFixture";
import en from "@/messages/en.json";
import {
  bandsSees, keywordsSees, newLostSees, pagesSees, searchSees, structureSees, trackedSearchesSees, withoutGuessedMoney,
} from "./eyeData/visibilityKeywords";
import { searchVerdict } from "../trackingVerdicts";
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
 *
 * Last 2 weeks came into the date menu on 6 December 2026, and its dated answers (each website's lines, its checks and the
 * search's places) were read on dev that day: 23 November to 6 December, after a second check on 15 November. The lists
 * and records beside them are 3 November's, as for every other period.
 */

type Fixture = typeof saved;
type Period = Fixture["periods"]["lastMonth"];
const PERIODS = saved.periods as unknown as Record<string, Period>;
const U = saved.undated;
const NAMES = en.sites.seesNames;
const WHOLE = ["lastWeek", "last2Weeks", "lastMonth", "last3Months", "last6Months", "last12Months"] as const;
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
    // The screen lists the searches that moved once the newest check isn't the first. Only Last 2 weeks, read on dev
    // after the second check on 15 November, carries that list (`dhcMoves`); the older periods' lists had none.
    build: (period) => newLostSees(PERIODS[period].dhcChecks as never, PERIODS[period].dhcChecksBefore as never, PERIODS[period].dhcMoves as never, U.dhcCoverageMoves, dhcSeries(period), { rivals: NAMES.rivals, rose: NAMES.rose, fell: NAMES.fell }),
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

/**
 * NEC's 25 tracked searches (nec.ac.uk) as `siteGoogle.listSearches` answered on dev on 5 December 2026: each search's
 * place at its newest check, 2 November 2026, the place at the check before, 20 October, and its best. Tracked searches has
 * no dates menu (clients-mix-build-plan-2026-12-05.md): it shows each search's newest check, so one run stands for every
 * period. Its verdict is worked out as the server works it out, on the day after the check.
 */
const NEC_TRACKED: ReadonlyArray<[keyword: string, now: number | null, before: number | null, best: number | null]> = [
  ["national extension college", 1, 5, 1], ["online gcse courses", 3, 1, 1], ["online a levels", 1, 3, 1], ["a levels online", 1, 3, 1],
  ["gcse online courses", 9, 1, 1], ["homeschool online uk", 47, 38, 38], ["home schooling uk online", 4, 39, 4], ["online gcses", 28, 2, 2],
  ["online a level courses", 1, 1, 1], ["online secondary schools uk", null, 63, 63], ["online gcse courses uk", 7, 1, 1],
  ["can you do gcses online", 2, 2, 2], ["gcse courses", 88, 2, 2], ["a level biology online", 3, 3, 3], ["functional skills", null, 5, 5],
  ["online learning gcse", 53, 1, 1], ["best online homeschooling uk", null, null, null], ["national extension college reviews", 1, 3, 1],
  ["is national extension college legit", 1, 1, 1], ["nec exam centres list uk", null, null, null], ["nec fast track a level", 2, 1, 1],
  ["nec ucas predicted grades", null, null, null], ["retake gcse maths online nec", 16, 1, 1], ["distance learning courses", 5, 8, 5],
  ["gcse maths resit", null, 18, 18],
];
const NEC_ROWS = NEC_TRACKED.map(([keyword, now, before, best]) => ({
  keyword,
  isActive: true,
  verdict: searchVerdict({ firstCheckedDay: "2026-10-20", everRanked: best !== null, ...(now !== null ? { lastPosition: now } : {}), ...(before !== null ? { previousPosition: before } : {}) }, "2026-11-03"),
  lastPosition: now,
  previousPosition: before,
  lastCheckedDay: "2026-11-02",
}));
const TRACKED_NAMES = {
  pageOne: NAMES.trackedPageOne, topThree: NAMES.trackedTopThree, notFound: NAMES.trackedNotFound, dropped: NAMES.trackedDropped, paused: NAMES.trackedPaused,
};

describe("Tracked searches find the biggest things at the newest check (NEC's tracked searches on dev, 5 December 2026)", () => {
  test("nec.ac.uk: its first page, top three, the searches not in the top 100, those that fell and the biggest moves", () => {
    const { findings, words } = said("visibility.keywordsTracked", trackedSearchesSees(NEC_ROWS, 1000, TRACKED_NAMES));
    if (process.env.PRINT_FINDINGS) console.log(`\nnec.ac.uk tracked\n  ${words.join("\n  ")}`);
    const shown = words.join("\n");
    expect(findings.length, shown).toBeGreaterThanOrEqual(5);
    expect(words[0], shown).toMatch(/^Searches on page one of Google: 14 of the searches checked/);
    expect(shown).toMatch(/Searches not in Google's top 100: 6 of the searches checked/);
    expect(shown).toMatch(/Searches that fell more than 3 places: 10 of the searches checked/);
    expect(shown).toMatch(/^gcse courses: place in search results 88, from 2/m);
    expect(shown).toMatch(/^home schooling uk online: place in search results 4, from 39/m);
    expect(words.some((line) => NEVER.test(line)), shown).toBe(false);
    for (const finding of findings) expect(finding.facts.length, finding.id).toBeGreaterThan(0);
  });

  // ronins.co.uk's four, as its first press read them on 5 December 2026: its one first-page search is also its one in the
  // top three, and the eye said so twice ("That search for ai agency gives you 1 search in Google's top three").
  test("ronins.co.uk: the first page names its one search, and the top three isn't said again", () => {
    const rows = ([["ai agency", 1, 1, 1], ["ai agency london", null, null, 1], ["venture studio london", null, null, 4], ["web design surrey", null, 6, 6]] as const)
      .map(([keyword, now, before, best]) => ({
        keyword,
        isActive: true,
        verdict: searchVerdict({ firstCheckedDay: "2026-10-20", everRanked: best !== null, ...(now !== null ? { lastPosition: now } : {}), ...(before !== null ? { previousPosition: before } : {}) }, "2026-12-03"),
        lastPosition: now,
        previousPosition: before,
        lastCheckedDay: "2026-12-02",
      }));
    const { findings, words } = said("visibility.keywordsTracked", trackedSearchesSees(rows, 1000, TRACKED_NAMES));
    if (process.env.PRINT_FINDINGS) console.log(`\nronins.co.uk tracked\n  ${words.join("\n  ")}`);
    const shown = words.join("\n");
    expect(findings[0]?.params.other, shown).toBe("ai agency");
    expect(findings.map((finding) => finding.id).some((id) => id.includes("topThree")), shown).toBe(false);
    expect(shown).toMatch(/Searches not in Google's top 100: 3 of the searches checked/);
  });

  test("a paused search is counted apart, and three searches checked is the least the rules read", () => {
    const paused = NEC_ROWS.map((row, index) => (index < 2 ? { ...row, isActive: false } : row));
    const handed = trackedSearchesSees(paused, 1000, TRACKED_NAMES);
    expect(handed?.tracked).toMatchObject({ searches: 25, checked: 23, paused: 2 });
    expect(said("visibility.keywordsTracked", handed).words[0]).toBe("Searches on page one of Google: 12 of the searches checked, 52.2%.");
    expect(said("visibility.keywordsTracked", trackedSearchesSees(NEC_ROWS.slice(0, 2), 1000, TRACKED_NAMES)).findings).toEqual([]);
  });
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
