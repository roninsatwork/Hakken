import type { Id } from "../_generated/dataModel";
import { readSiteMoneyPages } from "../moneyPageChecks";
import { pageKindChoicesOf } from "../pageKinds";
import { type SiteReader, findMySite } from "../siteAccess";
import { readOverviewGaps } from "../siteAiOverviewGaps";
import { readListCitedPages, readMentions, readShareOfVoice } from "../siteAi";
import { readBusinessesRecommended, readNotCitedPages } from "../siteAiApps";
import { readAiPageDetail } from "../siteAiPageDetail";
import { readKeywordAngle, readListAngles } from "../siteAngles";
import { readAnswerRecord } from "../siteAnswers";
import { readAnswerShown } from "../siteAnswerShown";
import { readBandMoves, readListBandMoves } from "../siteBands";
import { readRadarOverview, readRadarSources } from "../siteBrandRadar";
import { readBusinessDetail } from "../siteBusinessDetail";
import { readSiteAndRivals, readSiteSeries } from "../siteCharts";
import { readSiteChecks } from "../siteChecks";
import { readContentGap, readListRivals, readMarketMap, readOrganicCompetitorRecord } from "../siteCompetitors";
import { readSiteAudit } from "../siteCrawl";
import { readCrawlProblemPages } from "../siteCrawlDetail";
import { readSharedWithRival } from "../siteDiscovery";
import { readSearchPositionsAcross } from "../siteGoogle";
import { readKeywordFigures, readListKeywords, readListMoves, readListPages, readListSections, readPageFigures } from "../siteKeywords";
import { readListBrokenBacklinks, readListReferringDomains, readReferringDomainMonths } from "../siteLinkLists";
import { readBacklinkRecord, readLinkingWebsiteRecord } from "../siteLinkRecords";
import { readLinkListTotals } from "../siteLinks";
import { readMapRankings, readMapSearch, readRankingMonths } from "../siteLocalMaps";
import { readCompetitorMonths, readLocalMarket } from "../siteLocalMarket";
import { readBusinessProfile, readEveryOffice, readProfileMonths } from "../siteLocalProfile";
import { readOverviewExtras } from "../siteOverview";
import { readQuestionDetail, readWebsiteDetail } from "../siteRadarDetails";
import { readFeatureKeywords, readKeywordRecord, readPageRecord, readSharedSearches } from "../siteRecords";
import { readPageChecks } from "../sitePageChecks";
import { readCompetitorReviewMonths, readReviewsAgainstRivals, readWhatCustomersSay, readYourReviews } from "../siteReviews";
import { readRivalCitedPages } from "../siteRivalCited";
import { readRivalMoves } from "../siteRivalMoves";
import { readMySite } from "../sites";
import { periodSpan, spanBefore, stepOf, ukDay, type CalendarPeriod } from "../utils/calendarPeriods";
import {
  aiMentionsSeen, auditCheckNameFrom, auditSeen, engineNameFrom, marketMapRows, marketSeen, organicCompetitorSeen, overviewSeen,
  radarSeen, reviewsRivalsSeen, reviewsSeen, rivalSeen, shareSeen, sideBySideSeen,
} from "../utils/sees/eyeData/visibility";
import { bandSquareSees, bandsSees, keywordsSees, newLostSees, pageSees, pagesSees, readBandMove, searchSees, structureSees } from "../utils/sees/eyeData/visibilityKeywords";
import { backlinkSees, brokenLinksSees, linkingWebsiteSees, linkingWebsitesSees } from "../utils/sees/eyeData/visibilityLinkLists";
import { businessSees, mapSearchSees, mapsSees, nearbySees, officesSees, profileSees } from "../utils/sees/eyeData/visibilityLocal";
import { questionSees, sourceWebsiteSees, sourcesSees } from "../utils/sees/eyeData/visibilityRadar";
import { pageKindLabel } from "../utils/sees/eyeData/searchConsoleWords";
import { englishNames, englishWords } from "../utils/sees/serverWords";
import type { EyeBuilders, EyeReads, EyeRun } from "./types";

/**
 * Visibility's screens for a chat app's question, built as the screens build them
 * (ask-hakken-from-ai-chat-apps-plan-2026-11-21.md, Option B). The pattern is
 * Google Analytics Overview's (`googleAnalytics.ts`): the screens' own reader
 * helpers as reads, the screen's own pure figures function
 * (`utils/sees/eyeData/visibility.ts`, `visibilityBacklinks.ts`,
 * `visibilityKeywords.ts`), English words from `messages/en.json`
 * (`utils/sees/serverWords.ts`). A screen whose eye reads its query's answer as
 * it comes (Local, most of Brand radar, Your pages, the record screens) hands
 * on that answer.
 *
 * Each screen opens as a reader first sees it: every list on its first page of
 * 25 in its opening order, no filter, no search, no office chosen. A screen
 * about one thing (a feature, a rival, an answer, a page the assistants read, an
 * audit problem, a linking website, an anchor, a search, a page, a square of
 * Position bands, a map search, a business, a question, a source website) takes
 * it from the ask's key, and is null without one. Nothing is asked of
 * DataForSEO or Google: every read is of what's saved.
 */

/** What the keyword list holds of every search the site ranks for (`sites.coverageOf`): the supplier's own moves across them all. */
type Coverage = { moves?: { fresh: number | null; up: number | null; down: number | null; lost: number | null } | null } | null;
type Site = { host: string; relationship: "OWNED" | "TRACKED"; checkDays: string[]; rivals: Array<{ siteId: Id<"companyWebsites">; host: string }>; coverage?: Coverage };

/** The open website's header, as its screens read it (`sites.getMySite`): only the parts the eye's figures name. */
async function siteForEye(reader: SiteReader, args: Record<string, unknown>): Promise<Site | null> {
  const site = await readMySite(reader, args.siteId as Id<"companyWebsites">);
  if (!site) return null;
  return {
    host: site.host,
    relationship: site.relationship,
    checkDays: site.checkDays,
    rivals: site.rivals.map((rival) => ({ siteId: rival.siteId, host: rival.host })),
    coverage: site.coverage,
  };
}

/** The website's Classifications, A to Z, as Top pages' Type column names a page's kind (`usePageKinds`); null for none. */
async function pageKindsForEye(reader: SiteReader, args: Record<string, unknown>) {
  const site = await findMySite(reader, args.siteId as Id<"companyWebsites">);
  return site ? await pageKindChoicesOf(reader, site.hold) : null;
}

/** Its own reads, by name: each one of the screens' reader helpers, which refuses a website that isn't the company's. */
const read = <Args,>(helper: (reader: SiteReader, args: Args) => Promise<unknown>) => (reader: SiteReader, args: Record<string, unknown>) => helper(reader, args as Args);

export const VISIBILITY_EYE_READS: EyeReads = {
  "vis.site": siteForEye,
  "vis.series": read(readSiteSeries),
  "vis.extras": read(readOverviewExtras),
  "vis.searchPositionsAcross": read(readSearchPositionsAcross),
  "vis.moves": read(readListMoves),
  "vis.featureKeywords": read(readFeatureKeywords),
  "vis.andRivals": read(readSiteAndRivals),
  "vis.rivals": read(readListRivals),
  "vis.rivalMoves": read(readRivalMoves),
  "vis.contentGap": read(readContentGap),
  "vis.marketMap": read(readMarketMap),
  "vis.organicCompetitor": read(readOrganicCompetitorRecord),
  "vis.sharedWithRival": read(readSharedWithRival),
  "vis.sharedSearches": read(readSharedSearches),
  "vis.rivalCited": read(readRivalCitedPages),
  "vis.answerRecord": read(readAnswerRecord),
  "vis.answerShown": read(readAnswerShown),
  "vis.businesses": read(readBusinessesRecommended),
  "vis.mentions": (reader, args) => readMentions(reader, args.siteId as Id<"companyWebsites">),
  "vis.notCited": read(readNotCitedPages),
  "vis.angles": read(readListAngles),
  "vis.share": read(readShareOfVoice),
  "vis.citedPages": read(readListCitedPages),
  "vis.aiPage": read(readAiPageDetail),
  "vis.reviews": read(readYourReviews),
  "vis.reviewsCompetitors": read(readCompetitorReviewMonths),
  "vis.reviewsRivals": read(readReviewsAgainstRivals),
  "vis.reviewsSay": read(readWhatCustomersSay),
  "vis.audit": read(readSiteAudit),
  "vis.problemPages": read(readCrawlProblemPages),
  "vis.moneyPages": read(readSiteMoneyPages),
  // Backlinks.
  "vis.linkTotals": read(readLinkListTotals),
  "vis.brokenBacklinks": read(readListBrokenBacklinks),
  "vis.referringDomains": read(readListReferringDomains),
  "vis.linkingWebsite": read(readLinkingWebsiteRecord),
  "vis.backlink": read(readBacklinkRecord),
  "vis.referringDomainMonths": read(readReferringDomainMonths),
  // Keywords.
  "vis.keywords": read(readListKeywords),
  "vis.keywordFigures": read(readKeywordFigures),
  "vis.bandMoves": read(readBandMoves),
  "vis.bandMoved": read(readListBandMoves),
  "vis.checks": read(readSiteChecks),
  "vis.keywordRecord": read(readKeywordRecord),
  "vis.keywordAngle": read(readKeywordAngle),
  "vis.pages": read(readListPages),
  "vis.pageFigures": read(readPageFigures),
  "vis.pageKinds": pageKindsForEye,
  "vis.pageRecord": read(readPageRecord),
  "vis.pageChecks": read(readPageChecks),
  "vis.sections": read(readListSections),
  // Local.
  "vis.localProfile": read(readBusinessProfile),
  "vis.localOffices": read(readEveryOffice),
  "vis.localMaps": read(readMapRankings),
  // Local rankings' and Local competitors' 12-month charts, reads of their own (local-redo-plan-2026-12-01.md).
  "vis.localMapsMonths": read(readRankingMonths),
  "vis.localProfileMonths": read(readProfileMonths),
  "vis.localMarketMonths": read(readCompetitorMonths),
  "vis.localMapSearch": read(readMapSearch),
  "vis.localMarket": read(readLocalMarket),
  "vis.business": read(readBusinessDetail),
  // Brand radar.
  "vis.radar": read(readRadarOverview),
  "vis.radarSources": read(readRadarSources),
  "vis.overviewGaps": read(readOverviewGaps),
  "vis.radarQuestion": read(readQuestionDetail),
  "vis.radarWebsite": read(readWebsiteDetail),
  // Your pages.
};

/** A calendar period's days on a Visibility screen and the step its charts draw in, as the Dates menu reads them (`parseSitePeriod`). */
function datesOf(period: CalendarPeriod) {
  const today = ukDay();
  const span = periodSpan(period, today, today) ?? { from: today, to: today, whole: false };
  const before = spanBefore(period, span);
  return { from: span.from, to: span.to, step: stepOf(period), before: { from: before.from, to: before.to } };
}

/**
 * The last 12 months a 12-month chart draws, whatever the dates (`lastTwelveMonths`, `useYearSeries`): this month and
 * the 11 before it, as `2025-12` … `2026-11`, and the days its series is read over.
 */
function yearOf() {
  const today = ukDay();
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7)) - 1;
  const months = Array.from({ length: 12 }, (_, index) => new Date(Date.UTC(year, month - 11 + index, 1)).toISOString().slice(0, 7));
  return { months, from: `${months[0]}-01`, to: today };
}

/** A list's first page as a screen opens it: 25 rows (`SITE_DEFAULT_ROWS`), in the given order. */
const firstPage = (sort: string, direction: "asc" | "desc") => ({ sort, direction, page: 1, rows: 25 });

/** A list a screen reads a page at a time, or null while its copy is still being built (the screen shows it loading). */
async function listPage(run: EyeRun, name: string, args: Record<string, unknown>) {
  const page = await run(name, args) as { preparing?: boolean } | null;
  return page && page.preparing !== true ? page : null;
}

const site = (run: EyeRun, siteId: Id<"companyWebsites">) => run("vis.site", { siteId }) as Promise<Site | null>;
const series = (run: EyeRun, siteId: Id<"companyWebsites">, dates: { from: string; to: string; step: string }, withRivals = false) =>
  run("vis.series", { siteId, from: dates.from, to: dates.to, step: dates.step, ...(withRivals ? { withRivals } : {}) }) as Promise<never[] | null>;
const engineName = () => engineNameFrom(englishWords("aiEngines"));
/** The names a Backlinks or Keywords screen hands its eye (`sites.seesNames`). */
const seesNames = () => englishWords("sites.seesNames");
/** A link with no words, as Anchors names it. */
const noAnchor = () => englishWords("sites.backlinksAnchors")("noAnchor");
/** A kind of website Google's AI quotes, as Brand radar's Sources names it ("Forum", "Rival"). */
const sourceKind = () => {
  const kinds = englishWords("sites.radar.sources.kinds");
  return (kind: string) => kinds(kind);
};

/** The website, when it's one of the company's own: a competitor's Backlinks lists aren't bought, and their screens show none (`useIsCompetitor`). */
async function ownSite(run: EyeRun, siteId: Id<"companyWebsites">) {
  const open = await site(run, siteId);
  return open && open.relationship !== "TRACKED" ? open : null;
}

/** A website a chat app names, as a screen's address carries it: "example.com" of "https://example.com/page". */
const hostOfKey = (key: string) => key.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/[/?#].*$/, "");
/** A page a chat app names, as Top pages' rows carry it: its path, "/door-handles.html" of the whole address. */
function pathOfKey(key: string): string {
  const asked = key.trim();
  if (!/^https?:\/\//i.test(asked)) return asked;
  try {
    return new URL(asked).pathname || "/";
  } catch {
    return asked;
  }
}

// The reads' answers come back as the screens' own; each figures function checks the parts it reads.
type Any = never;

export const VISIBILITY_EYES: EyeBuilders = {
  // --- The website's Overview ---

  /** Overview (`sites/[siteId]/page.tsx`). */
  "visibility.overview": async (run, { siteId, period }) => {
    const dates = datesOf(period);
    const [own, extras] = await Promise.all([series(run, siteId, dates), run("vis.extras", { siteId })]);
    return overviewSeen(own?.[0], (extras ?? undefined) as Any, engineName(), englishNames("sites.overview.eye", ["middle", "shared"])) ?? null;
  },

  // --- Google results left Visibility on 30 November 2026 (google-results-removal-2026-11-30.md); a feature's searches,
  // which the Overview opens, stays. ---

  /** A search feature's searches (`google/features/feature`): the feature from the key. */
  "visibility.googleFeature": async (run, { siteId, key }) => {
    if (!key || !["ai_overview_reference", "featured_snippet", "local_pack"].includes(key)) return null;
    return await listPage(run, "vis.featureKeywords", { siteId, feature: key, ...firstPage("volume", "desc") });
  },

  // --- Competitors ---

  /** Side by side (`competitors`). */
  // Competitor comparison: the last 12 months and last month's moves, whatever the dates (competitor-comparison-plan-2026-12-01.md).
  "visibility.competitors": async (run, { siteId }) => {
    const year = yearOf();
    const [figures, rivals, lines, moves] = await Promise.all([
      run("vis.andRivals", { siteId }), run("vis.rivals", { siteId }), series(run, siteId, { from: year.from, to: year.to, step: "month" }, true), run("vis.rivalMoves", { siteId, period: "lastMonth" }),
    ]);
    if (!figures || !rivals) return null;
    return sideBySideSeen(figures as Any, rivals as Any, lines ?? undefined, (moves ?? undefined) as Any, englishNames("sites.sideBySide.eye", ["middle", "youAbove"]));
  },

  /** Content gap (`competitors/gap`): bought for a company's own websites only. */
  "visibility.competitorsGap": async (run, { siteId }) => {
    const open = await site(run, siteId);
    if (!open || open.relationship === "TRACKED") return null;
    return await listPage(run, "vis.contentGap", { siteId, ...firstPage("volume", "desc") });
  },

  /** Competitor overview, Market map until 1 December 2026 (`competitors/map`). */
  "visibility.competitorsMap": async (run, { siteId }) => {
    const rows = await run("vis.marketMap", { siteId }) as Array<{ role: string; kind: string | null }> | null;
    return rows ? marketSeen(marketMapRows(rows, false) as Any, englishNames("sites.marketMap.eye", ["middle", "more"])) : null;
  },

  /** An organic competitor's own page (`competitors/map/website`): a website found ranking for the same keywords, by its host. */
  "visibility.competitorsWebsite": async (run, { siteId, key }) => {
    if (!key) return null;
    const record = await run("vis.organicCompetitor", { siteId, host: key.trim() });
    return organicCompetitorSeen(record as Any, englishNames("sites.seesNames", ["keywordsInCommon", "moreVisitsBeside"])) ?? null;
  },

  /** A rival's own screen (`competitors/rival`): the rival from the key, its Sites id or its address. */
  "visibility.competitorsRival": async (run, { siteId, key }) => {
    if (!key) return null;
    const open = await site(run, siteId);
    const asked = key.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");
    const hold = open?.rivals.find((rival) => rival.siteId === key || rival.host.toLowerCase().replace(/^www\./, "") === asked);
    if (!open || !hold) return null;
    const rivalId = hold.siteId;
    const year = yearOf();
    const [figures, rivals, sharedAll, shared, trend, cited, moves] = await Promise.all([
      run("vis.andRivals", { siteId }),
      run("vis.rivals", { siteId }) as Promise<Array<{ host: string; verdict: string }> | null>,
      run("vis.sharedWithRival", { siteId, rivalId }) as Promise<number | null>,
      listPage(run, "vis.sharedSearches", { siteId, rivalId, lead: "THEM", ...firstPage("theirVisits", "desc") }),
      series(run, siteId, { from: year.from, to: year.to, step: "month" }, true),
      run("vis.rivalCited", { siteId, rivalId }),
      run("vis.rivalMoves", { siteId, period: "lastMonth" }) as Promise<Array<{ host: string; newSearches: number; climbed: number; fell: number }> | null>,
    ]);
    if (!figures || !shared) return null;
    const verdict = rivals?.find((row) => row.host === hold.host)?.verdict ?? null;
    const words = englishWords("sites.rivalRecord.eye");
    // What it did last month, beside every competitor's average, as its page sets it.
    const mine = moves?.find((row) => row.host === hold.host);
    const average = (pick: (row: { newSearches: number; climbed: number; fell: number }) => number) => (moves && moves.length > 0 ? Math.round(moves.reduce((sum, row) => sum + pick(row), 0) / moves.length) : null);
    const lately = mine ? { newSearches: mine.newSearches, climbed: mine.climbed, fell: mine.fell, average: { newSearches: average((row) => row.newSearches), climbed: average((row) => row.climbed), fell: average((row) => row.fell) } } : undefined;
    return rivalSeen(hold.host, figures as Any, verdict, sharedAll, "THEM", shared as Any, trend ?? undefined, (cited ?? undefined) as Any, { you: open.host, theyLead: words("theyLead", { rival: hold.host }), competitorsAverage: words("competitorsAverage") }, lately) ?? null;
  },


  // --- AI answers ---

  // Full answers (`ai/answers`) came off Visibility on 30 November 2026 (full-answers-removal-plan-2026-11-25.md, R5): a
  // question's page in Generative Search shows the same answers.

  /** An answer's own screen (`ai/answers/answer`): the answer from the key. */
  "visibility.aiAnswer": async (run, { siteId, key }) => {
    if (!key || !/^[a-z0-9]{32}$/.test(key)) return null;
    const [record, shown] = await Promise.all([run("vis.answerRecord", { siteId, answerId: key }), run("vis.answerShown", { siteId, answerId: key })]);
    return record && shown ? { record, shown } : null;
  },

  /** Businesses recommended (`ai/businesses`). */
  "visibility.aiBusinesses": async (run, { siteId }) => await run("vis.businesses", { siteId }),

  /** Mentions (`ai/mentions`). */
  "visibility.aiMentions": async (run, { siteId, period }) => {
    const [rows, own] = await Promise.all([run("vis.mentions", { siteId }), series(run, siteId, datesOf(period))]);
    return rows ? aiMentionsSeen(rows as Any, own?.[0], engineName(), englishNames("sites.aiMentions.eye", ["never", "warned", "before"])) : null;
  },

  /** Pages read, not cited (`ai/read`). */
  "visibility.aiRead": async (run, { siteId }) => await run("vis.notCited", { siteId }),

  /** A page the assistants read (`ai/read/page`): its address from the key. */
  "visibility.aiPage": async (run, { siteId, key }) => (key ? await run("vis.aiPage", { siteId, url: key }) : null),

  /** What the assistants searched (`ai/searched`). */
  "visibility.aiSearched": async (run, { siteId }) => await run("vis.angles", { siteId }),

  /** Share of voice (`ai/share-of-voice`). */
  "visibility.aiShare": async (run, { siteId }) => {
    const engines = await run("vis.share", { siteId });
    return engines ? shareSeen(engines as Any, engineName()) : null;
  },

  /** Cited pages (`ai/sources`). */
  "visibility.aiSources": async (run, { siteId }) => await run("vis.citedPages", { siteId }),

  // Web mentions came off Visibility on 30 November 2026, all three pages (web-mentions-removal-2026-11-30.md).

  // --- Reviews ---

  /** Reviews (`reviews`): every office together, the last 12 months whatever the dates. */
  "visibility.reviews": async (run, { siteId }) => {
    const [open, data, theirs] = await Promise.all([site(run, siteId), run("vis.reviews", { siteId }) as Promise<{ offices: Array<{ name: string }> } | null>, run("vis.reviewsCompetitors", { siteId })]);
    if (!data) return null;
    return reviewsSeen(data as Any, theirs as Any, { business: data.offices[0]?.name ?? open?.host ?? "" });
  },

  /** Competitor reviews (`reviews/rivals`): the first office, the last 12 months whatever the dates. */
  "visibility.reviewsRivals": async (run, { siteId }) => {
    const data = await run("vis.reviewsRivals", { siteId });
    if (!data) return null;
    const sources = englishWords("sites.reviews");
    const office = (data as { office: { town: string | null; name: string } | null }).office;
    return reviewsRivalsSeen(data as Any, (source) => sources(`sources.${source}`), office ? (office.town ? englishWords("sites.local")("officeOf", { town: office.town }) : office.name) : undefined);
  },

  /** Review sentiment (`reviews/say`): every office together. */
  "visibility.reviewsSay": async (run, { siteId }) => await run("vis.reviewsSay", { siteId }),

  // --- Site audit and Your assets. Paid search left Visibility on 30 November 2026 (paid-search-removal-2026-11-30.md). ---

  /** Site audit (`audit`): bought for a company's own websites only. */
  "visibility.audit": async (run, { siteId, period }) => {
    const open = await site(run, siteId);
    if (!open || open.relationship === "TRACKED") return null;
    const [audit, own, money] = await Promise.all([run("vis.audit", { siteId }), series(run, siteId, datesOf(period)), run("vis.moneyPages", { siteId })]);
    if (!audit) return null;
    return auditSeen(audit as Any, own?.[0], money, auditCheckNameFrom(englishWords("sites.audit")), { host: open.host, errors: englishWords("sites.audit.eye")("errors") });
  },

  /** An audit problem's pages (`audit/problem`): the check from the key. */
  "visibility.auditProblem": async (run, { siteId, key }) => {
    if (!key) return null;
    const [audit, found] = await Promise.all([run("vis.audit", { siteId }) as Promise<{ issues: Array<{ check: string }> } | null>, run("vis.problemPages", { siteId, check: key })]);
    if (!found) return null;
    return { check: key, issue: audit?.issues.find((entry) => entry.check === key) ?? null, found };
  },

  // Your assets (`assets`) and Your pages (`your-pages`) came off Visibility on 30 November 2026
  // (your-assets-and-pages-removal-2026-11-30.md).

  // --- Backlinks: Referring domains, a linking website and Broken backlinks. The other eight pages came off on 30
  // November 2026 (backlinks-trim-2026-11-30.md). ---

  /** Referring domains (`backlinks/domains`): the strongest first, the box's counts over the whole list, and every link counted. */
  "visibility.backlinksDomains": async (run, { siteId }) => {
    const year = yearOf();
    const [domains, totals, lines, months] = await Promise.all([
      listPage(run, "vis.referringDomains", { siteId, ...firstPage("rank", "desc") }),
      run("vis.linkTotals", { siteId }),
      series(run, siteId, { from: year.from, to: year.to, step: "month" }),
      run("vis.referringDomainMonths", { siteId, from: year.months[0], to: year.months[year.months.length - 1] }) as Promise<{ months: never[] } | null>,
    ]);
    const names = englishNames("sites.seesNames", ["linkingNow", "stoppedLinking", "referringDomainsYear", "domainRankYear", "lostYear", "newYear"]);
    // The two charts' 12 months, as the screen hands them (backlinks-charts-plan-2026-12-01.md).
    const chart = lines && months ? { series: ((lines[0] as { points?: never[] } | undefined)?.points ?? []), months: months.months } : undefined;
    return linkingWebsitesSees(domains as Any, totals as Any, names as Any, chart) ?? null;
  },

  /** A linking website's own screen (`backlinks/domains/domain`): the website from the key, beside every link counted. */
  "visibility.backlinksDomain": async (run, { siteId, key }) => {
    if (!key) return null;
    const [record, totals, strongest] = await Promise.all([
      run("vis.linkingWebsite", { siteId, domain: hostOfKey(key) }),
      run("vis.linkTotals", { siteId }),
      // The ten strongest websites linking here, which the screen's chart sets this one beside.
      listPage(run, "vis.referringDomains", { siteId, status: "LIVE", sort: "rank", direction: "desc", page: 1, rows: 10 }) as Promise<{ rows: never[] } | null>,
    ]);
    return linkingWebsiteSees(record as Any, totals as Any, { noAnchor: noAnchor(), ...englishNames("sites.seesNames", ["followedHeld", "lostHeld"]) } as Any, strongest?.rows) ?? null;
  },

  /** A backlink's own page (`backlinks/domains/domain/link`): the link by its id, beside its website's other links listed. */
  "visibility.backlinksLink": async (run, { siteId, key }) => {
    if (!key) return null;
    const record = await run("vis.backlink", { siteId, link: key.trim() }) as { link: { domainFrom: string } | null } | null;
    if (!record?.link) return null;
    const website = await run("vis.linkingWebsite", { siteId, domain: record.link.domainFrom });
    return backlinkSees(record as Any, website as Any, { noAnchor: noAnchor(), ...englishNames("sites.seesNames", ["thisBacklink", "linksAverage", "followedHeld", "lostHeld"]) } as Any) ?? null;
  },

  /** Broken backlinks (`backlinks/broken`): bought for a company's own websites only; the strongest linking website first. */
  "visibility.backlinksBroken": async (run, { siteId }) => {
    if (!(await ownSite(run, siteId))) return null;
    const year = yearOf();
    const [broken, totals, lines] = await Promise.all([
      listPage(run, "vis.brokenBacklinks", { siteId, ...firstPage("domainRank", "desc") }),
      run("vis.linkTotals", { siteId }),
      series(run, siteId, { from: year.from, to: year.to, step: "month" }),
    ]);
    const names = englishNames("sites.seesNames", ["brokenLinks", "brokenFollowed", "brokenWebsites", "brokenSince"]);
    return brokenLinksSees(broken as Any, totals as Any, names as Any, (lines?.[0] as { points?: never[] } | undefined)?.points) ?? null;
  },

  // --- Keywords ---

  /** Keywords (`keywords`): the best placed first, the whole list summed, and the lines on the dates. */
  "visibility.keywords": async (run, { siteId, period }) => {
    const [page, figures, lines] = await Promise.all([
      listPage(run, "vis.keywords", { siteId, ...firstPage("position", "asc") }), run("vis.keywordFigures", { siteId }), series(run, siteId, datesOf(period), true),
    ]);
    const names = seesNames();
    return keywordsSees((page ?? undefined) as Any, figures as Any, lines ?? undefined, { rivals: names("rivals"), rose: names("rose"), fell: names("fell") }) ?? null;
  },

  /** Position bands (`keywords/bands`): the lines on the dates, the moves between bands and the searches that made them. */
  "visibility.keywordsBands": async (run, { siteId, period }) => {
    const [lines, moves, moved] = await Promise.all([series(run, siteId, datesOf(period), true), run("vis.bandMoves", { siteId }), run("vis.bandMoved", { siteId })]);
    const names = seesNames();
    const bands = englishWords("sites.bands");
    return bandsSees(lines ?? undefined, (moves ?? undefined) as Any, (moved ?? undefined) as Any, { rivals: names("rivals"), pageOne: bands("pageOne"), pageTwo: bands("pageTwo"), closestOthers: names("closestOthers") }) ?? null;
  },

  /** One square of Position bands' grid (`keywords/bands/moved`): the move from the key, `p04_10.p01_03`, and each band's searches now. */
  "visibility.keywordsBandsMoved": async (run, { siteId, key }) => {
    const move = key ? readBandMove(key) : null;
    if (!move) return null;
    const [moved, moves] = await Promise.all([run("vis.bandMoved", { siteId, from: move.from, to: move.to }), run("vis.bandMoves", { siteId })]);
    const band = englishWords("sites.overview.bands");
    const square = englishWords("sites.bands");
    const names = move.from === "none"
      ? { square: square("cell.titleNew", { to: band(move.to) }), from: null, to: band(move.to) }
      : { square: square("cell.title", { from: band(move.from), to: band(move.to) }), from: band(move.from), to: band(move.to) };
    return bandSquareSees(moved as Any, moves as Any, move, names) ?? null;
  },

  /** New and lost keywords (`keywords/new-lost`): the checks on the dates and before, the newest check's moves up, each website's searches. */
  "visibility.keywordsNewLost": async (run, { siteId, period }) => {
    const dates = datesOf(period);
    const [open, checks, before, lines] = await Promise.all([
      site(run, siteId),
      run("vis.checks", { siteId, from: dates.from, to: dates.to, step: dates.step }) as Promise<{ newest: { kind: string } | null } | null>,
      run("vis.checks", { siteId, from: dates.before.from, to: dates.before.to, step: dates.step }),
      series(run, siteId, dates, true),
    ]);
    if (!checks) return null;
    // A newest check with nothing before it lists no moves, and the screen asks for none.
    const start = checks.newest === null || checks.newest.kind === "FIRST" || checks.newest.kind === "FIRST_LIST";
    const moves = start ? null : await listPage(run, "vis.moves", { siteId, status: "UP", ...firstPage("volume", "desc") });
    const names = seesNames();
    return newLostSees(checks as Any, (before ?? undefined) as Any, (moves ?? undefined) as Any, open?.coverage?.moves, lines ?? undefined, { rivals: names("rivals"), rose: names("rose"), fell: names("fell") }) ?? null;
  },

  /** A search's own screen (`keywords/keyword`): the search from the key, its place on the dates, and what the assistants did with it. */
  "visibility.keywordRecord": async (run, { siteId, period, key }) => {
    const keyword = key?.trim();
    if (!keyword) return null;
    const [open, record, fromAi] = await Promise.all([
      site(run, siteId),
      run("vis.keywordRecord", { siteId, keyword }) as Promise<{ keyword: string; rivals: ReadonlyArray<{ siteId: string }> } | null>,
      run("vis.keywordAngle", { siteId, keyword }),
    ]);
    if (!record) return null;
    const dates = datesOf(period);
    // This website's line and each tracked website's, in one read, as the page reads them (Way 3, 27 November 2026).
    const lines = (await run("vis.searchPositionsAcross", {
      siteIds: [siteId, ...record.rivals.map((rival) => rival.siteId)], keyword: record.keyword, from: dates.from, to: dates.to, step: dates.step,
    })) as Array<{ siteId: string; points: Array<{ day: string; lastDay: string; position: number | null }>; weeklyBefore: string | null }> | null;
    const own = lines?.find((line) => line.siteId === siteId);
    const positions = own ? [{ keyword: record.keyword, points: own.points, weeklyBefore: own.weeklyBefore }] : [];
    const names = seesNames();
    return searchSees(
      record as Any, positions as Any, fromAi as Any, open?.host ?? "",
      { rivals: names("trackedTypical"), rivalsAbove: names("trackedAbove"), rivalsMissing: names("trackedMissing") },
      lines ? { lines, dates: { from: dates.from, to: dates.to } } : undefined,
    ) ?? null;
  },

  /** Top pages (`keywords/pages`): the most searches first, every page summed, each kind of page by the name its Type column gives it. */
  "visibility.keywordsPages": async (run, { siteId, period }) => {
    const [open, page, figures, lines, choices] = await Promise.all([
      site(run, siteId), listPage(run, "vis.pages", { siteId, ...firstPage("keywords", "desc") }), run("vis.pageFigures", { siteId }), series(run, siteId, datesOf(period)),
      run("vis.pageKinds", { siteId }) as Promise<Array<{ id: string; name: string }> | null>,
    ]);
    const names = seesNames();
    const kindName = pageKindLabel(choices, englishWords("sites.common"));
    return pagesSees((page ?? undefined) as Any, figures as Any, lines ?? undefined, kindName, {
      website: open?.host ?? names("wholeWebsite"), itsSearches: names("itsSearches"), quietPages: names("quietPages"), topFive: names("topFive"), oneSearch: names("oneSearch"),
    }) ?? null;
  },

  /**
   * A page's own screen (`keywords/pages/page`, Way 3, 27 November 2026): the page from the key, its record and its
   * checks in the period's dates, built as the page builds them (`pageSees`), without guessed money.
   */
  "visibility.pageRecord": async (run, { siteId, period, key }) => {
    const page = key ? pathOfKey(key) : null;
    if (!page) return null;
    const dates = datesOf(period);
    const [record, checks] = await Promise.all([
      run("vis.pageRecord", { siteId, page }),
      run("vis.pageChecks", { siteId, page, from: dates.from, to: dates.to, step: dates.step }),
    ]);
    if (!record) return null;
    const names = seesNames();
    return pageSees(record as Any, checks as Any, { thisPage: englishWords("sites.pageRecord")("chart.thisPage"), rivals: names("trackedTypical") }, { from: dates.from, to: dates.to }) ?? null;
  },

  /** Site structure (`keywords/structure`): every section, each one's share worked out over them all. */
  "visibility.keywordsStructure": async (run, { siteId }) => {
    const answer = await run("vis.sections", { siteId });
    const names = seesNames();
    return structureSees((answer ?? undefined) as Any, { itsSearches: names("itsSearches"), wholeWebsite: names("wholeWebsite") }) ?? null;
  },

  // --- Local: every screen hands its eye what its read answers, for the first office where it shows one ---

  /** Business profile (`local`): each detail to put right by its name on the screen. */
  "visibility.localProfile": async (run, { siteId }) => {
    const details = englishWords("sites.local.profile.details");
    const [answer, chart] = await Promise.all([run("vis.localProfile", { siteId }), run("vis.localProfileMonths", { siteId })]);
    return profileSees((answer ? { ...(answer as Record<string, unknown>), lines: (chart as { lines?: unknown } | null)?.lines } : answer) as Any, (detail) => details(`names.${detail}`), englishNames("sites.seesNames", ["searchesChecked", "rivalsAverage", "reviewsAnswered", "detailsToFix"]) as Any) ?? null;
  },

  /** Google Maps (`local/maps`). */
  "visibility.localMaps": async (run, { siteId }) => {
    const [answer, chart] = await Promise.all([run("vis.localMaps", { siteId }), run("vis.localMapsMonths", { siteId })]);
    return mapsSees((answer ? { ...(answer as Record<string, unknown>), lines: (chart as { lines?: unknown } | null)?.lines } : answer) as Any, englishNames("sites.seesNames", ["searchesChecked"]) as Any) ?? null;
  },

  /** One search on Google Maps (`local/maps/search`): the search from the key. */
  "visibility.localMapSearch": async (run, { siteId, key }) => {
    if (!key?.trim()) return null;
    return mapSearchSees((await run("vis.localMapSearch", { siteId, keyword: key.trim() })) as Any, key.trim(), englishNames("sites.seesNames", ["localPackAverage"]) as Any) ?? null;
  },

  /** Every office (`local/offices`). */
  "visibility.localOffices": async (run, { siteId }) => officesSees((await run("vis.localOffices", { siteId })) as Any, englishNames("sites.seesNames", ["yourOffices"]) as Any) ?? null,

  /** Local market (`local/market`). */
  "visibility.localMarket": async (run, { siteId }) => {
    const [answer, chart] = await Promise.all([run("vis.localMarket", { siteId }), run("vis.localMarketMonths", { siteId })]);
    return nearbySees((answer ? { ...(answer as Record<string, unknown>), lines: (chart as { lines?: unknown } | null)?.lines } : answer) as Any, englishNames("sites.seesNames", ["moreReviewsNearby"]) as Any) ?? null;
  },

  /** One business (`local/market/business`): the business from the key, its address or its name, its posts counted to today. */
  "visibility.business": async (run, { siteId, key }) => {
    if (!key?.trim()) return null;
    const [open, answer] = await Promise.all([site(run, siteId), run("vis.business", { siteId, business: key.trim() })]);
    return businessSees(answer as Any, ukDay(), { you: open?.host ?? "" }) ?? null;
  },

  // --- Brand radar ---

  /** Overview (`radar`): each business against the month before, and the questions naming rivals and not you. */
  "visibility.radarOverview": async (run, { siteId }) => {
    const data = await run("vis.radar", { siteId });
    return data ? radarSeen(data as Any, englishNames("sites.radar.eye", ["rivalsNotYou"])) : null;
  },

  /** AI Overview gaps (`radar/gaps`). */
  "visibility.overviewGaps": async (run, { siteId }) => await run("vis.overviewGaps", { siteId }),

  /** One question (`radar/question`): the question from the key. */
  "visibility.question": async (run, { siteId, key }) => {
    if (!key?.trim()) return null;
    const [open, answer] = await Promise.all([site(run, siteId), run("vis.radarQuestion", { siteId, question: key.trim() })]);
    return questionSees(answer as Any, sourceKind(), open?.host ?? "", { yourRivals: seesNames()("yourRivals") }) ?? null;
  },

  /** Sources (`radar/sources`). */
  "visibility.radarSources": async (run, { siteId }) => sourcesSees((await run("vis.radarSources", { siteId })) as Any, sourceKind(), englishNames("sites.seesNames", ["namingYou", "neverBesideYou", "besideRivals"]) as Any) ?? null,

  /** One source website (`radar/sources/website`): the website from the key. */
  "visibility.website": async (run, { siteId, key }) => {
    if (!key) return null;
    return sourceWebsiteSees((await run("vis.radarWebsite", { siteId, host: hostOfKey(key) })) as Any, sourceKind(), englishNames("sites.seesNames", ["besideRivals", "pagesNamingYou"]) as Any) ?? null;
  },
};
