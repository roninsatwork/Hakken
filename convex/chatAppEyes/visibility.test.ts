import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { expectEyeHolds } from "@/src/test/eyeHolds";
import { readFixture } from "@/src/test/readFixture";
import { useFixedDay } from "@/src/test/realTime";
import type { Id } from "../_generated/dataModel";
import { ukDay, type CalendarPeriod } from "../utils/calendarPeriods";
import en from "@/messages/en.json";
import {
  aiMentionsSeen, auditCheckNameFrom, auditSeen, marketMapRows, marketSeen, organicCompetitorSeen, overviewSeen, radarSeen, reviewsRivalsSeen,
  newestVoice, reviewsSeen, rivalSeen, shareSeen, sideBySideSeen,
} from "../utils/sees/eyeData/visibility";
import { bandSquareSees, bandsSees, keywordsSees, newLostSees, pageSees, pagesSees, searchSees, structureSees } from "../utils/sees/eyeData/visibilityKeywords";
import { backlinkSees, brokenLinksSees, linkingWebsiteSees, linkingWebsitesSees } from "../utils/sees/eyeData/visibilityLinkLists";
import { businessSees, mapSearchSees, mapsSees, nearbySees, officesSees, profileSees } from "../utils/sees/eyeData/visibilityLocal";
import { questionSees, sourceWebsiteSees, sourcesSees } from "../utils/sees/eyeData/visibilityRadar";
import { findingWords } from "../utils/sees/findings";
import { pageDataFor } from "../utils/sees/pageData";
import { pageFindings } from "../utils/sees/pageFindings";
import { englishWords } from "../utils/sees/serverWords";
import { VISIBILITY_EYE_READS, VISIBILITY_EYES } from "./visibility";
import type { EyeRun } from "./types";

/**
 * Visibility's screens built on the server for a chat app's question (ask-hakken-from-ai-chat-apps-plan-2026-11-21.md,
 * Option B) hand the eye what the screens hand it, built by the same functions in the screens' own English words, and
 * so find the screens' own findings. The reads answer from More Handles' saved figures (`moreHandlesVisibility.json`,
 * saved on 3 November 2026, the day each test runs on, and Last 2 weeks' on 6 December, the day its test runs on), the same
 * `convex/utils/sees/visibilityPeriods.test.ts` reads.
 */

type Row = Record<string, unknown>;
type Range = { from: string; to: string; step: "day" | "week" | "month"; before: { from: string; to: string } };
const HELD = readFixture<{ periods: Record<string, Row & { range: Range }>; undated: Record<string, never> }>("moreHandlesVisibility");
const UNDATED = HELD.undated;
/**
 * The share read's newest answers: each website's count of the questions whose newest answer named it, and the
 * questions each assistant answered. The figures of 3 November came before these were kept, so they're More Handles'
 * on dev on 17 December 2026, beside the older counts.
 */
const NEWEST: Record<string, { answered: number; latest: Record<string, number> }> = {
  chatgpt: { answered: 10, latest: { "morehandles.co.uk": 3, "hiatt-hardware.com": 1, "ironmongerydirect.co.uk": 1 } },
  perplexity: { answered: 10, latest: { "morehandles.co.uk": 3, "doorhandlecompany.co.uk": 1, "handles4u.co.uk": 2, "ironmongerydirect.co.uk": 1 } },
  gemini: { answered: 10, latest: { "morehandles.co.uk": 2, "hiatt-hardware.com": 1, "doorhandlecompany.co.uk": 1, "corston.com": 3, "handles4u.co.uk": 1, "ironmongerydirect.co.uk": 5 } },
  claude: { answered: 10, latest: { "morehandles.co.uk": 5, "hiatt-hardware.com": 1, "doorhandlecompany.co.uk": 2, "handlestore.com": 1, "tradefit.uk": 1, "handles4u.co.uk": 1 } },
};
type ShareRow = { engine: string; asked: number; lastDay: string | null; sites: Array<{ host: string; isYou: boolean; named: number }> };
const SHARE = (UNDATED.share as ShareRow[]).map((engine) => ({
  ...engine,
  answered: NEWEST[engine.engine].answered,
  sites: engine.sites.map((entry) => ({ ...entry, latest: NEWEST[engine.engine].latest[entry.host] ?? 0 })),
}));
const PERIODS: readonly CalendarPeriod[] = ["thisWeek", "lastWeek", "last2Weeks", "thisMonth", "lastMonth", "last3Months", "last6Months", "last12Months"];
/**
 * Last 2 weeks' dated answers were read on dev on 6 December 2026, the rest on 3 November: each period's test runs on the
 * day its answers were read, so its screens ask for the dates those answers hold.
 */
const READ_ON: Partial<Record<CalendarPeriod, string>> = { last2Weeks: "2026-12-06" };
const SITE = "site" as Id<"companyWebsites">;
const HOST = "morehandles.co.uk";

/** More Handles' header as its screens read it: one ranking check, its rivals by their Sites ids. */
const HEADER = {
  host: HOST,
  relationship: "OWNED",
  checkDays: ["2026-10-05"],
  rivals: (UNDATED.andRivals as Array<{ host: string; isYou: boolean }>).filter((row) => !row.isYou).map((row) => ({ siteId: `hold-${row.host}`, host: row.host })),
};

/** Reviews and Competitor reviews read the last 12 months whatever the dates (reviews-redo-plan-2026-12-01.md): one answer each. */
const MONTHS_12 = ["2025-12", "2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"];
const REVIEWS_ANSWER = {
  offices: [{ listingId: "l1", name: "More Handles", town: "Leeds" }],
  figures: { googleRating: 4.3, otherRatings: [], total: 90, newIn: 12, waiting: 30, oldestWaitingDays: 40, replied: 60, fiveStar: 0.55 },
  competitors: { count: 2, ratingLow: 4.5, ratingHigh: 4.8, fiveStar: 0.8, mostReplied: { name: "Handles 4 U", share: 0.95 } },
  months: MONTHS_12.map((month, at) => ({ month, new: at % 2, total: 78 + at })),
  years: MONTHS_12.map((month, at) => ({ month, new: at % 2, total: 78 + at })),
  topics: ["fitting"],
  rows: Array.from({ length: 90 }, (_, at) => ({ day: "2026-06-01", stars: at % 5 === 0 ? 2 : 5 })),
};
const THEIRS_ANSWER = {
  newIn: 40,
  lines: [{ key: "l2", name: "Handles 4 U", months: MONTHS_12.map((month, at) => ({ month, new: 3, total: 380 + at * 3 })) }],
};
const RIVALS_ANSWER = {
  months: MONTHS_12,
  rows: [
    { name: "More Handles", source: "GOOGLE", you: true, rating: 4.3, reviews: 90, newIn: 12, replied: 0.6, newest: "2026-11-20", stars: [10, 5, 5, 20, 50] },
    { name: "Handles 4 U", source: "GOOGLE", you: false, rating: 4.8, reviews: 410, newIn: 40, replied: 0.95, newest: "2026-11-28", stars: [5, 5, 10, 40, 350] },
    { name: "Door Handle Company", source: "GOOGLE", you: false, rating: 4.5, reviews: 160, newIn: 14, replied: 0.5, newest: "2026-11-02", stars: [8, 8, 14, 30, 100] },
  ],
  lines: [
    { name: "More Handles", total: MONTHS_12.map((_, at) => 78 + at), new: MONTHS_12.map((_, at) => at % 2) },
    { name: "Handles 4 U", total: MONTHS_12.map((_, at) => 377 + at * 3), new: MONTHS_12.map(() => 3) },
  ],
};

/** A run answering each read from the saved figures, noting every read it was asked for; a read with nothing saved answers null. */
function runFor(period: CalendarPeriod, asked: string[] = [], header: Row = HEADER): EyeRun {
  const held = HELD.periods[period];
  const answers: Record<string, (args: Row) => unknown> = {
    "vis.site": () => header,
    "vis.series": (args) => (args.withRivals ? held.seriesRivals : args.from === held.range.before.from ? held.seriesBefore : held.series),
    "vis.extras": () => UNDATED.extras,
    "vis.moves": () => UNDATED.movesUp,
    "vis.andRivals": () => UNDATED.andRivals,
    "vis.rivals": () => UNDATED.rivals,
    // Competitor comparison reads last month's moves whatever the dates (competitor-comparison-plan-2026-12-01.md).
    "vis.rivalMoves": (args) => HELD.periods[args.period as CalendarPeriod].rivalMoves,
    "vis.marketMap": () => UNDATED.map,
    "vis.sharedWithRival": () => UNDATED.sharedAll,
    "vis.sharedSearches": () => UNDATED.shared,
    "vis.rivalCited": () => UNDATED.cited,
    "vis.mentions": () => UNDATED.aiMentions,
    "vis.share": () => SHARE,
    "vis.reviews": () => REVIEWS_ANSWER,
    "vis.reviewsCompetitors": () => THEIRS_ANSWER,
    "vis.reviewsRivals": () => RIVALS_ANSWER,
    "vis.audit": () => UNDATED.audit,
  };
  return async (read, args) => {
    if (!(read in VISIBILITY_EYE_READS)) throw new Error(`There's no read called ${read}.`);
    asked.push(read);
    return answers[read]?.(args) ?? null;
  };
}

const build = (screen: string, period: CalendarPeriod, key?: string, asked: string[] = [], header: Row = HEADER) =>
  VISIBILITY_EYES[screen](runFor(period, asked, header), { siteId: SITE, period, ...(key ? { key } : {}) });

/** The page's findings, in words, held to the eye's promises (`src/test/eyeHolds.ts`). */
function findingsOf(screen: string, data: unknown): string[] {
  expectEyeHolds(screen, data);
  return pageFindings(screen, pageDataFor(data, screen)).map(findingWords);
}

const engine = (name: string) => ({ chatgpt: "ChatGPT", perplexity: "Perplexity", claude: "Claude", ai_mode: "Google AI Mode" } as Record<string, string>)[name]
  ?? name.charAt(0).toUpperCase() + name.slice(1);
/** The audit checks' names are the screen's own words, as the audit page reads them. */
const check = auditCheckNameFrom(englishWords("sites.audit"));

/** What each page hands its eye, built as the page builds it, with the page's own English names written out. */
function screenData(screen: string, period: CalendarPeriod): unknown {
  const held = HELD.periods[period];
  const own = (held.series as never[])[0];
  const rival = "ironmongerydirect.co.uk";
  switch (screen) {
    case "visibility.overview": return overviewSeen(own, UNDATED.extras, engine, { middle: "A typical tracked website", shared: "searches you share" });
    case "visibility.competitors": return sideBySideSeen(UNDATED.andRivals, UNDATED.rivals, held.seriesRivals as never, HELD.periods.lastMonth.rivalMoves as never, { middle: "The middle one of your tracked websites", youAbove: "Keywords where you rank above it" });
    case "visibility.competitorsMap": return marketSeen(marketMapRows(UNDATED.map as Array<{ role: string; kind: string | null }>, false) as never, { middle: "The website in the middle of your market", more: "Websites in your market with more visitors than you" });
    case "visibility.competitorsRival": {
      // What it did last month beside every competitor's average, as its page sets it.
      const moves = HELD.periods.lastMonth.rivalMoves as Array<{ host: string; newSearches: number; climbed: number; fell: number }>;
      const mine = moves.find((row) => row.host === rival);
      const average = (pick: (row: (typeof moves)[number]) => number) => Math.round(moves.reduce((sum, row) => sum + pick(row), 0) / moves.length);
      const lately = mine ? { newSearches: mine.newSearches, climbed: mine.climbed, fell: mine.fell, average: { newSearches: average((row) => row.newSearches), climbed: average((row) => row.climbed), fell: average((row) => row.fell) } } : undefined;
      return rivalSeen(rival, UNDATED.andRivals, (UNDATED.rivals as Array<{ host: string; verdict: string }>).find((row) => row.host === rival)?.verdict ?? null, UNDATED.sharedAll, "THEM", UNDATED.shared, held.seriesRivals as never, UNDATED.cited, { you: HOST, theyLead: `Keywords where ${rival} ranks above you`, competitorsAverage: "Your tracked websites on average" }, lately);
    }
    case "visibility.aiMentions": return aiMentionsSeen(UNDATED.aiMentions, own, engine, { never: "Questions no assistant names you on", warned: "Answers warning against you", before: "The check before" });
    case "visibility.aiShare": return shareSeen(newestVoice(SHARE), engine);
    case "visibility.reviews": return reviewsSeen(REVIEWS_ANSWER as never, THEIRS_ANSWER as never, { business: REVIEWS_ANSWER.offices[0].name });
    case "visibility.reviewsRivals": return reviewsRivalsSeen(RIVALS_ANSWER as never, (source) => ({ GOOGLE: "Google", TRUSTPILOT: "Trustpilot", TRIPADVISOR: "Tripadvisor" } as Record<string, string>)[source]);
    case "visibility.audit": return auditSeen(UNDATED.audit, own, check, { host: HOST, errors: "Pages with errors" });
  }
  throw new Error(`No screen data written for ${screen}.`);
}

/** Screens whose saved figures hold a comparison on every period: each finds its headline at least. */
const FINDING = ["visibility.overview", "visibility.competitors", "visibility.competitorsMap", "visibility.competitorsRival", "visibility.aiMentions", "visibility.aiShare"];
/** Screens whose saved figures are a single check, or none: they hand the eye the screen's own figures and must say nothing untrue. */
const QUIET = ["visibility.reviews", "visibility.reviewsRivals", "visibility.audit"];
/** Screens about one thing, and the thing a chat app names. */
const KEYED: Record<string, string> = { "visibility.competitorsRival": "ironmongerydirect.co.uk" };

describe("Visibility's screens built on the server, on More Handles' saved figures", () => {
  beforeEach(() => useFixedDay("2026-11-03"));
  afterEach(() => vi.useRealTimers());

  test("every read is one of Visibility's own, and every screen has an eye of its own", () => {
    expect(Object.keys(VISIBILITY_EYE_READS).filter((name) => !name.startsWith("vis."))).toEqual([]);
    expect(Object.keys(VISIBILITY_EYES).filter((screen) => !screen.startsWith("visibility."))).toEqual([]);
  });

  for (const period of PERIODS) {
    test(`${period}: each screen hands the eye what the screen hands it, and the screens that compare find their own findings`, async () => {
      if (READ_ON[period]) useFixedDay(READ_ON[period]);
      for (const screen of [...FINDING, ...QUIET]) {
        const built = await build(screen, period, KEYED[screen]);
        expect(built, screen).toEqual(screenData(screen, period));
        const lines = findingsOf(screen, built);
        if (FINDING.includes(screen)) expect(lines.length, `${screen}\n${lines.join("\n")}`).toBeGreaterThan(0);
        for (const line of lines) expect(line, line).not.toMatch(/\$|cost|worth|undefined|NaN|null/i);
      }
    });
  }

  test("Share of voice counts the newest answer to each question once, never every answer kept", async () => {
    // The saved figures have Perplexity naming morehandles.co.uk in 4 of 20 answers kept; its newest answers named it in 3 of 10 questions.
    const built = (await build("visibility.aiShare", "thisMonth")) as { voice: { engines: Array<{ name: string; asked: number; websites: Array<{ name: string; named: number }> }> } };
    const perplexity = built.voice.engines.find((one) => one.name === "Perplexity");
    expect(perplexity?.asked).toBe(10);
    expect(perplexity?.websites.find((one) => one.name === "morehandles.co.uk")?.named).toBe(3);
    // A summary not added up again since the newest answers were kept counts none, rather than every answer.
    expect(newestVoice([{ engine: "claude", asked: 40, lastDay: "2026-11-26", sites: [{ host: "morehandles.co.uk", isYou: true, named: 17 }] }]))
      .toEqual([{ engine: "claude", asked: 0, lastDay: "2026-11-26", sites: [{ host: "morehandles.co.uk", isYou: true, named: 0 }] }]);
  });

  test("a screen about one thing is built only for the thing named, and a rival by its address or its Sites id", async () => {
    for (const screen of ["visibility.googleFeature", "visibility.competitorsRival", "visibility.aiAnswer", "visibility.aiPage", "visibility.auditProblem"]) {
      expect(await build(screen, "lastMonth"), screen).toBeNull();
    }
    expect(await build("visibility.googleFeature", "lastMonth", "not_a_feature")).toBeNull();
    expect(await build("visibility.aiAnswer", "lastMonth", "not an id")).toBeNull();
    expect(await build("visibility.competitorsRival", "lastMonth", "nobody.example")).toBeNull();
    const byId = await build("visibility.competitorsRival", "lastMonth", "hold-ironmongerydirect.co.uk");
    expect(byId).toEqual(await build("visibility.competitorsRival", "lastMonth", "https://www.ironmongerydirect.co.uk/"));
    expect(byId).toEqual(screenData("visibility.competitorsRival", "lastMonth"));
  });

  test("a competitor's website has no Content gap or Site audit, as its screens say", async () => {
    for (const screen of ["visibility.competitorsGap", "visibility.audit"]) {
      const asked: string[] = [];
      expect(await build(screen, "lastMonth", undefined, asked, { ...HEADER, relationship: "TRACKED" }), screen).toBeNull();
      expect(asked, screen).toEqual(["vis.site"]);
    }
  });

  test("a screen whose read has nothing saved shows nothing", async () => {
    for (const screen of ["visibility.aiBusinesses", "visibility.aiRead", "visibility.aiSearched", "visibility.aiSources", "visibility.reviewsSay"]) {
      expect(await build(screen, "lastMonth"), screen).toBeNull();
    }
  });
});

// --- Backlinks, Keywords and Brand radar, on More Handles' saved figures ---

type LinksPeriod = Record<string, never> & { range: Range };
/** The saved search's own checks in a period, as the fixture kept them (`vis.searchPositionsAcross` answers with them). */
const ownPoints = (held: LinksPeriod): unknown[] => (held.positions as { points?: unknown[] }[])[0]?.points ?? [];
const LINKS = readFixture<{ periods: Record<string, LinksPeriod>; undated: Record<string, never> & { dhc: Record<string, never> } }>("moreHandlesVisibilityLinksKeywords");
const U = LINKS.undated;
const NAMES = en.sites.seesNames;
/** The periods that have ended: each holds its whole span, as the Backlinks and Keywords every-period test reads them. */
const WHOLE: readonly CalendarPeriod[] = ["lastWeek", "last2Weeks", "lastMonth", "last3Months", "last6Months", "last12Months"];
/** More Handles' rival, whose keyword list the deployment held that day: Top pages and Site structure are read on it. */
const RIVAL = "doorhandlecompany.co.uk";

/** A run answering Backlinks' and Keywords' reads from the saved figures, More Handles' own or, with `rival`, its rival's lists. */
function linksRun(period: CalendarPeriod, rival = false, asked: string[] = []): EyeRun {
  const held = LINKS.periods[period];
  const dhc = U.dhc;
  const before = (args: Row) => args.from === held.range.before.from;
  const answers: Record<string, (args: Row) => unknown> = {
    "vis.site": () => ({ ...HEADER, host: rival ? RIVAL : HOST, coverage: { moves: rival ? U.dhcCoverageMoves : U.coverageMoves } }),
    "vis.series": () => (rival ? held.dhcSeries : held.series),
    "vis.andRivals": () => U.siteAndRivals,
    "vis.linkProfile": () => U.profile,
    "vis.linkProfiles": () => U.rivalProfiles,
    "vis.subnets": () => U.subnets,
    "vis.referringIps": () => U.ips,
    "vis.serverFigures": () => U.serverFigures,
    "vis.anchors": () => U.anchors,
    "vis.anchorFigures": () => U.anchorFigures,
    "vis.linkChanges": (args) => (before(args) ? held.changesBefore : held.changes),
    "vis.keywords": () => (rival ? dhc.keywords : U.keywords),
    "vis.keywordFigures": () => (rival ? dhc.keywordFigures : U.keywordFigures),
    "vis.bandMoves": () => (rival ? dhc.bandMoves : U.bandMoves),
    "vis.bandMoved": () => (rival ? dhc.bandMoved : U.bandMoved),
    "vis.checks": (args) => (rival ? (before(args) ? held.dhcChecksBefore : held.dhcChecks) : before(args) ? held.checksBefore : held.checks),
    "vis.keywordRecord": () => U.record,
    // This website's line, as the page reads it with its tracked websites' (Way 3): the fixture keeps only its own.
    "vis.searchPositionsAcross": (args) => [{ siteId: (args.siteIds as string[])[0], points: ownPoints(held), weeklyBefore: null }],
    "vis.pages": () => dhc.pages,
    "vis.pageFigures": () => dhc.pageFigures,
    "vis.sections": () => dhc.sections,
    "vis.radar": () => UNDATED.radar,
  };
  return async (read, args) => {
    if (!(read in VISIBILITY_EYE_READS)) throw new Error(`There's no read called ${read}.`);
    asked.push(read);
    return answers[read]?.(args) ?? null;
  };
}

/** What each page hands its eye on More Handles' figures, built as the page builds it, with the page's own English names written out. */
function linksScreenData(screen: string, period: CalendarPeriod): unknown {
  const held = LINKS.periods[period];
  const dhc = U.dhc;
  switch (screen) {
    case "visibility.keywords": return keywordsSees(U.keywords, U.keywordFigures, held.series, { rivals: NAMES.rivals, rose: NAMES.rose, fell: NAMES.fell });
    case "visibility.keywordsBands": return bandsSees(held.series, U.bandMoves, U.bandMoved, { rivals: NAMES.rivals, pageOne: en.sites.bands.pageOne, pageTwo: en.sites.bands.pageTwo, closestOthers: NAMES.closestOthers });
    case "visibility.keywordsNewLost": return newLostSees(held.checks, held.checksBefore, undefined, U.coverageMoves, held.series, { rivals: NAMES.rivals, rose: NAMES.rose, fell: NAMES.fell });
    case "visibility.keywordRecord": return searchSees(
      U.record, [{ keyword: (U.record as { keyword: string }).keyword, points: ownPoints(held), weeklyBefore: null }] as never, null, HOST,
      { rivals: NAMES.trackedTypical, rivalsAbove: NAMES.trackedAbove, rivalsMissing: NAMES.trackedMissing },
      { lines: [{ siteId: SITE, points: ownPoints(held) as never }], dates: { from: held.range.from, to: held.range.to } },
    );
    case "visibility.keywordsPages": return pagesSees(dhc.pages, dhc.pageFigures, held.dhcSeries, (kind) => (en.sites.common.pageTypes as Record<string, string>)[kind] ?? "–", {
      website: RIVAL, itsSearches: NAMES.itsSearches, quietPages: NAMES.quietPages, topFive: NAMES.topFive, oneSearch: NAMES.oneSearch,
    });
    case "visibility.keywordsStructure": return structureSees(dhc.sections, { itsSearches: NAMES.itsSearches, wholeWebsite: NAMES.wholeWebsite });
    case "visibility.radarOverview": return radarSeen(UNDATED.radar, { rivalsNotYou: en.sites.radar.eye.rivalsNotYou });
  }
  throw new Error(`No screen data written for ${screen}.`);
}

/** Screens read on More Handles' own figures, and those read on its rival's lists; each finds its own findings on every period. */
const OWN_SCREENS = [
  "visibility.keywords", "visibility.keywordsBands", "visibility.keywordsNewLost", "visibility.keywordRecord",
];
const RIVAL_SCREENS = ["visibility.keywordsPages", "visibility.keywordsStructure"];
const LINKS_KEYED: Record<string, string> = { "visibility.keywordRecord": "door handles" };

describe("Backlinks, Keywords and Brand radar built on the server, on More Handles' saved figures", () => {
  beforeEach(() => useFixedDay("2026-11-03"));
  afterEach(() => vi.useRealTimers());

  for (const period of WHOLE) {
    test(`${period}: each screen hands the eye what the screen hands it, and finds its own findings`, async () => {
      if (READ_ON[period]) useFixedDay(READ_ON[period]);
      for (const screen of [...OWN_SCREENS, ...RIVAL_SCREENS]) {
        const rival = RIVAL_SCREENS.includes(screen);
        const built = await VISIBILITY_EYES[screen](linksRun(period, rival), { siteId: SITE, period, ...(LINKS_KEYED[screen] ? { key: LINKS_KEYED[screen] } : {}) });
        expect(built, screen).toEqual(linksScreenData(screen, period));
        const lines = findingsOf(screen, built);
        expect(lines.length, `${screen}\n${lines.join("\n")}`).toBeGreaterThan(0);
        for (const line of lines) expect(line, line).not.toMatch(/\$|£|cost|worth|cpc|undefined|NaN|null/i);
      }
    });
  }

  test("Brand radar hands the eye what its screen hands it: quiet on More Handles' empty months, and its findings where AI answers name the group", async () => {
    const quiet = await VISIBILITY_EYES["visibility.radarOverview"](linksRun("lastMonth"), { siteId: SITE, period: "lastMonth" });
    expect(quiet).toEqual(linksScreenData("visibility.radarOverview", "lastMonth"));
    expect(findingsOf("visibility.radarOverview", quiet)).toEqual([]);
    // Three months by hand, as `convex/utils/sees/visibilityPeriods.test.ts` holds Brand radar's rules to.
    const radar = {
      months: ["2026-08", "2026-09", "2026-10"],
      businesses: [
        { host: HOST, you: true, mentions: 28, before: 40, asks: 5200, pagesCited: 3, series: [44, 40, 28] },
        { host: "handles4u.co.uk", you: false, mentions: 45, before: 30, asks: 7000, pagesCited: 12, series: [25, 30, 45] },
        { host: "ironmongerydirect.co.uk", you: false, mentions: 60, before: 58, asks: 9000, pagesCited: 20, series: [55, 58, 60] },
      ],
      questions: Array.from({ length: 30 }, (_, at) => ({ question: `Which door handles ${at}?`, volume: 1000 - at * 20, you: at % 3 === 0 ? 2 : null, rivals: at % 2 === 0 ? ["handles4u.co.uk"] : [], yourPage: null, tracked: false })),
    };
    const built = await VISIBILITY_EYES["visibility.radarOverview"](echoRun(HEADER, [], { "vis.radar": radar }), { siteId: SITE, period: "lastMonth" });
    expect(built).toEqual(radarSeen(radar, { rivalsNotYou: en.sites.radar.eye.rivalsNotYou }));
    const lines = findingsOf("visibility.radarOverview", built);
    expect(lines.some((line) => /^handles4u\.co\.uk: times AI answers name it rose/.test(line)), lines.join("\n")).toBe(true);
  });

  test("New and lost keywords reads no moves after a first check, as its screen asks for none", async () => {
    const asked: string[] = [];
    await VISIBILITY_EYES["visibility.keywordsNewLost"](linksRun("lastMonth", false, asked), { siteId: SITE, period: "lastMonth" });
    expect(asked).not.toContain("vis.moves");
  });
});

// --- Screens that hand their eye what one read answers, or a page of it ---

/** A run answering each read with what it was asked, so a test sees which read a screen made and how it opened it. */
function echoRun(header: Row = HEADER, asked: string[] = [], answers: Record<string, unknown> = {}): EyeRun {
  return async (read, args) => {
    if (!(read in VISIBILITY_EYE_READS)) throw new Error(`There's no read called ${read}.`);
    asked.push(read);
    if (read === "vis.site") return header;
    return read in answers ? answers[read] : { read, args };
  };
}
const ask = (screen: string, run: EyeRun, key?: string) => VISIBILITY_EYES[screen](run, { siteId: SITE, period: "lastMonth", ...(key ? { key } : {}) });
const opening = (sort: string, direction: string) => ({ sort, direction, page: 1, rows: 25 });

/** Ronins' answers (its address read as ronins.example, as the owner's own domain stays out of fixtures) for the sixteen screens given rules of their own on 22 November 2026, as saved on dev that day. */
type RoninsSpan = { from: string; to: string };
const RONINS = readFixture<Record<string, never> & { activity: { lines: never[]; periods: Record<string, Row & { span: RoninsSpan; before: RoninsSpan }> } }>("roninsVisibilityRest");
const RONINS_HOST = "ronins.example";
/** An organic competitor's own page as its read answers it, from Ronins' market on 27 November 2026 (competitor-overview-plan-2026-12-01.md). */
const ORGANIC = {
  website: { host: "wedowebapps.co.uk", kind: "COMPETITOR", certainty: "NOT_SURE", keywords: 2232, traffic: 1711, sharedKeywords: 137, averagePosition: 38.1, day: "2026-11-27" },
  beside: [
    { host: RONINS_HOST, role: "YOU", keywords: 784, traffic: 1547, sharedKeywords: null },
    { host: "chilliapple.co.uk", role: "RIVAL", keywords: 1517, traffic: 4847, sharedKeywords: 196 },
    { host: "lightflows.co.uk", role: "RIVAL", keywords: 675, traffic: 1869, sharedKeywords: 179 },
    { host: "wedowebapps.co.uk", role: "FOUND", keywords: 2232, traffic: 1711, sharedKeywords: 137 },
  ],
};
/** A run answering each read from Ronins' saved answers, noting each read and what it was asked with. */
function roninsRun(asked: Array<[string, Row]>): EyeRun {
  const answers: Record<string, (args: Row) => unknown> = {
    "vis.site": () => ({ ...HEADER, host: RONINS_HOST }),
    "vis.linkTotals": () => RONINS.linkTotals,
    "vis.referringDomains": () => RONINS.referringDomains,
    "vis.brokenBacklinks": () => RONINS.brokenBacklinks,
    "vis.linkingWebsite": () => RONINS.linkingWebsite,
    // The 12-month charts' reads, saved on 1 December 2026 (backlinks-charts-plan-2026-12-01.md).
    "vis.series": () => [{ points: (RONINS.referringDomainsYear as { series: never[] }).series }],
    "vis.referringDomainMonths": () => ({ months: (RONINS.referringDomainsYear as { months: never[] }).months }),
    "vis.backlink": () => RONINS.backlinkRecord,
    "vis.organicCompetitor": () => ORGANIC,
    "vis.bandMoved": () => RONINS.bandMovedDown,
    "vis.bandMoves": () => RONINS.bandMoves,
    "vis.localProfile": () => RONINS.localProfile,
    "vis.localOffices": () => RONINS.localOffices,
    "vis.localMaps": () => RONINS.localMaps,
    "vis.localMarket": () => RONINS.localMarket,
    "vis.business": () => RONINS.businessAirSocial,
    "vis.radarQuestion": () => RONINS.radarQuestion,
    "vis.radarSources": () => RONINS.radarSources,
    "vis.radarWebsite": () => RONINS.radarWebsite,
  };
  return async (read, args) => {
    if (!(read in VISIBILITY_EYE_READS)) throw new Error(`There's no read called ${read}.`);
    asked.push([read, args]);
    return answers[read]?.(args) ?? null;
  };
}

describe("Visibility's list and record screens hand their eye the screen's own read, as the screen opens it", () => {
  beforeEach(() => useFixedDay("2026-11-03"));
  afterEach(() => vi.useRealTimers());

  test("Backlinks' lists: their first page in their opening order, beside every link counted, built as their screens build them", async () => {
    const totals = ["vis.linkTotals", { siteId: SITE }];
    const lists: Record<string, [string, string, unknown]> = {
      "visibility.backlinksDomains": ["vis.referringDomains", "rank", linkingWebsitesSees(
        RONINS.referringDomains,
        RONINS.linkTotals,
        { linkingNow: NAMES.linkingNow, stoppedLinking: NAMES.stoppedLinking, referringDomainsYear: NAMES.referringDomainsYear, domainRankYear: NAMES.domainRankYear, lostYear: NAMES.lostYear, newYear: NAMES.newYear },
        RONINS.referringDomainsYear,
      )],
      "visibility.backlinksBroken": ["vis.brokenBacklinks", "domainRank", brokenLinksSees(
        RONINS.brokenBacklinks,
        RONINS.linkTotals,
        { brokenLinks: NAMES.brokenLinks, brokenFollowed: NAMES.brokenFollowed, brokenWebsites: NAMES.brokenWebsites, brokenSince: NAMES.brokenSince },
        (RONINS.referringDomainsYear as { series: never[] }).series,
      )],
    };
    for (const [screen, [read, sort, screenBuilds]] of Object.entries(lists)) {
      const asked: Array<[string, Row]> = [];
      expect(await ask(screen, roninsRun(asked)), screen).toEqual(screenBuilds);
      expect(asked, screen).toContainEqual([read, { siteId: SITE, ...opening(sort, "desc") }]);
      expect(asked, screen).toContainEqual(totals);
    }
  });

  test("a competitor's Backlinks lists aren't bought, and their screens show nothing", async () => {
    for (const screen of ["visibility.backlinksBroken"]) {
      const asked: string[] = [];
      expect(await ask(screen, echoRun({ ...HEADER, relationship: "TRACKED" }, asked)), screen).toBeNull();
      expect(asked, screen).toEqual(["vis.site"]);
    }
  });

  test("Local, Brand radar's Sources and Your pages hand their eye what their screens build from the same read", async () => {
    const kinds = en.sites.radar.sources.kinds as Record<string, string>;
    const details = en.sites.local.profile.details.names as Record<string, string>;
    const built: Record<string, [string, Row, unknown]> = {
      "visibility.localProfile": ["vis.localProfile", { siteId: SITE }, profileSees(RONINS.localProfile, (detail) => details[detail], { searchesChecked: NAMES.searchesChecked, rivalsAverage: NAMES.rivalsAverage, reviewsAnswered: NAMES.reviewsAnswered, detailsToFix: NAMES.detailsToFix })],
      "visibility.localMaps": ["vis.localMaps", { siteId: SITE }, mapsSees(RONINS.localMaps, { searchesChecked: NAMES.searchesChecked })],
      "visibility.localOffices": ["vis.localOffices", { siteId: SITE }, officesSees(RONINS.localOffices, { yourOffices: NAMES.yourOffices })],
      "visibility.localMarket": ["vis.localMarket", { siteId: SITE }, nearbySees(RONINS.localMarket, { moreReviewsNearby: NAMES.moreReviewsNearby })],
      "visibility.radarSources": ["vis.radarSources", { siteId: SITE }, sourcesSees(RONINS.radarSources, (kind) => kinds[kind], { namingYou: NAMES.namingYou, neverBesideYou: NAMES.neverBesideYou, besideRivals: NAMES.besideRivals })],
    };
    for (const [screen, [read, args, screenBuilds]] of Object.entries(built)) {
      const asked: Array<[string, Row]> = [];
      expect(screenBuilds, screen).toBeTruthy();
      expect(await ask(screen, roninsRun(asked)), screen).toEqual(screenBuilds);
      expect(asked, screen).toContainEqual([read, args]);
    }
    // AI Overview gaps still hands its eye its read's answer. Every office builds its own (local-redo-plan-2026-12-01.md).
    expect(await ask("visibility.overviewGaps", echoRun()), "visibility.overviewGaps").toEqual({ read: "vis.overviewGaps", args: { siteId: SITE } });
  });

  test("a screen about one thing reads the thing named, builds what its screen builds, and reads nothing without it", async () => {
    const kinds = en.sites.radar.sources.kinds as Record<string, string>;
    const keyed: Record<string, [string, string, Row, unknown]> = {
      "visibility.backlinksDomain": ["https://Mei.org.uk/a-page", "vis.linkingWebsite", { siteId: SITE, domain: "mei.org.uk" }, linkingWebsiteSees(RONINS.linkingWebsite, RONINS.linkTotals, { noAnchor: en.sites.backlinksAnchors.noAnchor, followedHeld: NAMES.followedHeld, lostHeld: NAMES.lostHeld }, (RONINS.referringDomains as { rows: never[] }).rows)],
      "visibility.backlinksLink": [" link123 ", "vis.backlink", { siteId: SITE, link: "link123" }, backlinkSees(RONINS.backlinkRecord, RONINS.linkingWebsite, { noAnchor: en.sites.backlinksAnchors.noAnchor, thisBacklink: NAMES.thisBacklink, linksAverage: NAMES.linksAverage, followedHeld: NAMES.followedHeld, lostHeld: NAMES.lostHeld })],
      "visibility.competitorsWebsite": [" wedowebapps.co.uk ", "vis.organicCompetitor", { siteId: SITE, host: "wedowebapps.co.uk" }, organicCompetitorSeen(ORGANIC, { keywordsInCommon: NAMES.keywordsInCommon, moreVisitsBeside: NAMES.moreVisitsBeside })],
      "visibility.keywordsBandsMoved": ["p11_20.p21_50", "vis.bandMoved", { siteId: SITE, from: "p11_20", to: "p21_50" }, bandSquareSees(RONINS.bandMovedDown, RONINS.bandMoves, { from: "p11_20", to: "p21_50" }, { square: "From 11–20 to 21–50", from: "11–20", to: "21–50" })],
      "visibility.business": ["airsocial.co.uk", "vis.business", { siteId: SITE, business: "airsocial.co.uk" }, null],
      "visibility.question": ["digital products agency", "vis.radarQuestion", { siteId: SITE, question: "digital products agency" }, questionSees(RONINS.radarQuestion, (kind) => kinds[kind], RONINS_HOST, { yourRivals: NAMES.yourRivals })],
      "visibility.website": ["https://www.reddit.com/r/diy", "vis.radarWebsite", { siteId: SITE, host: "www.reddit.com" }, sourceWebsiteSees(RONINS.radarWebsite, (kind) => kinds[kind], { besideRivals: NAMES.besideRivals, pagesNamingYou: NAMES.pagesNamingYou })],
    };
    for (const [screen, [key, read, args, screenBuilds]] of Object.entries(keyed)) {
      const asked: Array<[string, Row]> = [];
      const built = await ask(screen, roninsRun(asked), key);
      expect(asked, screen).toContainEqual([read, args]);
      // A business's posts count to today, as its screen counts them: the test's fixed day.
      expect(built, screen).toEqual(screenBuilds ?? businessSees(RONINS.businessAirSocial, ukDay(), { you: RONINS_HOST }));
      const none: Array<[string, Row]> = [];
      expect(await ask(screen, roninsRun(none)), screen).toBeNull();
      expect(none, screen).toEqual([]);
    }
    // A search's own page (local-redo-plan-2026-12-01.md): the search from the key, built as its page builds it.
    const SEARCH = {
      office: { listingId: "office_1", name: "Ronins", town: "Guildford" }, keyword: "door handles", day: "2026-11-27", volume: 590,
      place: 6, change: 2, googlePosition: 4, boxRating: 4.8, boxReviews: 60, you: { name: "Ronins", rating: 4.9, reviews: 15 },
      businesses: [{ name: "Air Social", rating: 5, reviews: 64, place: 1, before: 2, you: false, watched: true }], lines: [],
    };
    const searched: Array<[string, unknown]> = [];
    const searchRun: EyeRun = async (read, args) => {
      searched.push([read, args]);
      return read === "vis.site" ? HEADER : SEARCH;
    };
    expect(await ask("visibility.localMapSearch", searchRun, " door handles ")).toEqual(mapSearchSees(SEARCH as never, "door handles", { localPackAverage: NAMES.localPackAverage }));
    expect(searched).toContainEqual(["vis.localMapSearch", { siteId: SITE, keyword: "door handles" }]);
    expect(await ask("visibility.localMapSearch", echoRun())).toBeNull();
    for (const screen of ["visibility.keywordRecord", "visibility.pageRecord"]) expect(await ask(screen, echoRun()), screen).toBeNull();
    expect(await ask("visibility.keywordsBandsMoved", echoRun(), "p01_03.p01_03")).toBeNull();
    expect(await ask("visibility.keywordsBandsMoved", echoRun(), "page one")).toBeNull();
  });

  test("a page's own screen reads the page by its path, whole address or not, with its checks in the period's dates", async () => {
    // Way 3 (27 November 2026): the page's record and its checks in the dates, built as the page builds them.
    const RECORD = {
      page: "/door-handles.html", crawl: null, cited: { times: 0 }, links: [],
      rank: { traffic: 225, trafficValue: 218, cpc: 0.97, topKeyword: "door handles", topKeywordVolume: 49_500, section: "/", pageRank: 150, firstSeenDay: "2026-10-05", day: "2026-11-15" },
    };
    const CHECKS = {
      steps: [{ day: "2026-10-05", lastDay: "2026-10-05", ranking: 50, best: 3, pageOne: 10 }, { day: "2026-11-09", lastDay: "2026-11-15", ranking: 52, best: 2, pageOne: 12 }],
      searches: [{ keyword: "door handles", position: 12, before: 14, volume: 49_500, traffic: 266 }],
      visitsDay: "2026-11-15", tracked: [{ host: "handlestore.com", steps: [{ day: "2026-11-09", lastDay: "2026-11-15", pageOne: 30 }] }],
      links: { live: 5, websites: 1, preparing: false }, cut: null,
    };
    const calls: Array<[string, Row]> = [];
    const run: EyeRun = async (read, args) => {
      calls.push([read, args as Row]);
      return read === "vis.site" ? HEADER : read === "vis.pageRecord" ? RECORD : read === "vis.pageChecks" ? CHECKS : null;
    };
    const built = await ask("visibility.pageRecord", run, "https://morehandles.co.uk/door-handles.html");
    expect(calls.find(([read]) => read === "vis.pageRecord")?.[1]).toEqual({ siteId: SITE, page: "/door-handles.html" });
    const checksArgs = calls.find(([read]) => read === "vis.pageChecks")?.[1] as { from: string; to: string };
    expect(checksArgs).toMatchObject({ siteId: SITE, page: "/door-handles.html" });
    expect(built).toEqual(pageSees(RECORD, CHECKS, { thisPage: en.sites.pageRecord.chart.thisPage, rivals: NAMES.trackedTypical }, { from: checksArgs.from, to: checksArgs.to }));
    // No guessed money reaches the eye, whatever the record carries.
    expect(JSON.stringify(built)).not.toMatch(/cpc|trafficValue/);
  });
});
