import type { Doc, Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { readClarityPeriod, type ClarityPeriodRead } from "./clarity";
import { slotKey } from "./googleAnalyticsLists";
import { connectionOf as analyticsConnectionOf, conversionsOf, countedOf, eachSlotPart, eachSlotRow, type Counted } from "./googleAnalyticsRows";
import { ADDRESS_RECORDS_IN_A_QUERY, decodePages, refsWhere } from "./holdPageRefs";
import { readPageSeries, twinGroups } from "./googleAnalyticsPageSeries";
import { readPageKinds } from "./pageKinds";
import { titlesOf } from "./pageTitles";
import { readPeriod } from "./searchConsolePeriodReads";
import { daysSpanned, shiftDays } from "./utils/stepScale";
import { trackedKeys } from "./searchConsoleTracking";
import { trackedPageDays } from "./searchConsoleTrackedDays";
import { requireMySite, listHold } from "./siteAccess";
import { ANSWERS_A_PAIR } from "./generativePages";
import { citedSourcesOf } from "./siteAnswers";
import { CITED_PAGES_PER_QUESTION, QUESTIONS_FOR_CITED_PAGES, askedQuestions, citedBetween } from "./siteFigures";
import type { AiEngine } from "./seoAiEngines";
import type { TenantQueryCtx } from "./tenantFunctions";
import { insightsOn } from "./topicResults";
import { appError } from "./utils/appError";
import { periodSpan, sameDatesYearBefore, spanBefore, ukDay, type CalendarPeriod } from "./utils/calendarPeriods";
import { addUpBy, unpackTotals } from "./utils/clarityPacks";
import { measuresOf, sumTotals, type ClarityMeasures, type ClarityTotals } from "./utils/clarityRows";
import { MENU_FEATURES, type MenuFeature } from "./utils/coreModules";
import { menuFeaturesFor } from "./utils/featureSwitchReads";
import { isWebPage } from "./utils/holdPagesJoin";
import { normalisePage } from "./utils/pageClassification";
import { onWebsite } from "./utils/sitemapReading";
import { urlIsOnHost } from "./utils/urlParts";
import { isTrackedHold } from "./utils/websitePairing";
import { connectionOf as sourceConnectionOf, stateOf, type Source } from "./websiteSources";
import type { Site } from "./websiteSiteRows";

/**
 * Insights → Pages, read (docs/plans/active/insights-pages-plan-2026-12-15.md, "What the screens read"): every page of
 * one of the company's own websites, each section's figures for it joined by the page's key. Each section's whole
 * period is read once a request, as its own lists read it, and only the figures needed: never a read per page in a
 * loop. Nothing is asked of Google, and nothing is written. The functions the screens call are in `insightsPages.ts`.
 */

type Reader = { db: QueryCtx["db"] };
type HoldId = Id<"companyWebsites">;

/**
 * Pages checked in Google read for the list's In Google column, at most: one small record a page. A website with more
 * pages checked shows the rest as not checked.
 */
export const INDEX_CHECKS_READ = 10_000;

/**
 * Records of a website's page list read to find one page's numbers inside a query, at most: 250 addresses each, so
 * 100,000 addresses. A page past them has no Google Analytics figures on its own page.
 */
export const ADDRESS_RECORDS_READ = ADDRESS_RECORDS_IN_A_QUERY;

/** The Kind filter's value for a page not sorted into any classification (`NOT_SORTED` in `yourPages.ts`). */
export const NOT_SORTED_VALUE = "none";

/**
 * A page's key: its path, lower case, with no host, query or `#`, and a trailing slash taken off ("/" stays), so
 * `/mobile-app-developers/` and `https://www.example.com/Mobile-App-Developers` are one page.
 */
export function pageKey(address: string): string {
  const path = normalisePage(address);
  return path.length > 1 ? path.replace(/\/+$/, "") || "/" : path;
}

/**
 * Whether one form of a page's path is its main one rather than another: the form a sitemap lists, else the form with
 * its slash. One website's list holds `/ai-agency/` from its sitemap and `/ai-agency` from Google, each sorted apart.
 */
export function mainForm(page: string, listed: boolean, other: string, otherListed: boolean): boolean {
  if (listed !== otherListed) return listed;
  return page.endsWith("/") && !other.endsWith("/");
}

/** An address that is a page of the website: on one of its hosts (or a path), and not a file such as a PDF. */
export function ownsAddress(address: string, host: string): boolean {
  return onWebsite(address, host) && isWebPage(address);
}

/** Dates as `from` to `to`, both days in. */

// ---------------------------------------------------------------------------------------------------------------------
// Whose website, and which sections are on
// ---------------------------------------------------------------------------------------------------------------------

/** One of the caller's company's own websites, while the company has Insights: refused otherwise, as Topical Maps are. */
export async function ownSite(ctx: TenantQueryCtx, siteId: HoldId): Promise<Site> {
  const site = await requireMySite(ctx, siteId);
  if (isTrackedHold(site.hold)) throw appError("NOT_FOUND", "That website isn't one your company owns.");
  if (!(await insightsOn(ctx, site.hold.companyId))) throw appError("NOT_FOUND", "Insights is switched off for this company.");
  return site;
}

/** Which sections' figures the screens show: each on only while the company has it and its connection is on. */
export type PagesSections = { searchConsole: boolean; analytics: boolean; clarity: boolean; generative: boolean; indexChecks: boolean };

/** A source connected (or waiting to be connected again, its figures still held) and not switched off. */
async function sourceOn(ctx: Reader, source: Source, holdId: HoldId): Promise<boolean> {
  const connection = await sourceConnectionOf(ctx, source, holdId);
  if (!connection || connection.switchedOff === true) return false;
  const state = stateOf(connection.status);
  return state === "CONNECTED" || state === "CONNECT_AGAIN";
}

/**
 * The sections on for a website (the contract's `sections`): Search Console, Google Analytics and Microsoft Clarity
 * while the company has them and the website's connection is on; Generative Search while the company has it; the In
 * Google checks while Search Console is on and its page checks have run.
 */
export async function sectionsOf(ctx: Reader, companyId: Id<"companies">, holdId: HoldId): Promise<PagesSections> {
  const features = new Set<MenuFeature>(await menuFeaturesFor(ctx, companyId));
  const searchConsole = features.has(MENU_FEATURES.searchConsole) && (await sourceOn(ctx, "SEARCH_CONSOLE", holdId));
  const analytics = features.has(MENU_FEATURES.googleAnalytics) && (await sourceOn(ctx, "GOOGLE_ANALYTICS", holdId));
  const clarity = features.has(MENU_FEATURES.clarity) && (await sourceOn(ctx, "CLARITY", holdId));
  const generative = features.has(MENU_FEATURES.generativeSearch);
  const checked = searchConsole ? await ctx.db.query("pageIndexDays").withIndex("by_hold_day", (q) => q.eq("companyWebsiteId", holdId)).first() : null;
  return { searchConsole, analytics, clarity, generative, indexChecks: checked !== null };
}

/**
 * The newest whole day any of the website's sections reaches, and Search Console's own. On a Monday Search Console
 * reaches only Saturday while Analytics and Clarity hold Sunday, so "This week" still has their day to show.
 */
export async function newestOf(ctx: Reader, holdId: HoldId, sections: PagesSections): Promise<{ newest: string | null; searchConsole: string | null }> {
  const searchConsole = sections.searchConsole ? (await sourceConnectionOf(ctx, "SEARCH_CONSOLE", holdId))?.newestDay ?? null : null;
  const analytics = sections.analytics ? (await analyticsConnectionOf(ctx, holdId))?.newestDay ?? null : null;
  const clarity = sections.clarity ? (await sourceConnectionOf(ctx, "CLARITY", holdId))?.newestDay ?? null : null;
  const held = [searchConsole, analytics, clarity].filter((day): day is string => day !== null).sort();
  return { newest: held.at(-1) ?? null, searchConsole };
}

/** The dates a period covers as the website's newest day reaches, and the dates before them; null with nothing held. */
export function spansOf(period: CalendarPeriod, newest: string | null): { now: { from: string; to: string }; before: { from: string; to: string }; year: { from: string; to: string } } | null {
  if (!newest) return null;
  const now = periodSpan(period, ukDay(), newest);
  if (!now) return null;
  const before = spanBefore(period, now);
  // The same dates last year (Anthony, 15 December 2026: "if a chart has a comparison it needs the same period last year").
  const year = sameDatesYearBefore(period, now);
  return { now: { from: now.from, to: now.to }, before: { from: before.from, to: before.to }, year: { from: year.from, to: year.to } };
}

// ---------------------------------------------------------------------------------------------------------------------
// The list
// ---------------------------------------------------------------------------------------------------------------------

/** A page of the list with every figure the screens show or sort by, a section off or not kept giving null. */
export type ListedPage = {
  key: string;
  /** The page as the website's own list names it (its slash kept), else as Search Console or Analytics did: for its title. */
  path: string;
  address: string;
  kind: string | null;
  kindValue: string;
  tracked: boolean;
  indexed: boolean | null;
  clicks: number | null;
  visits: number | null;
  conversions: number | null;
  scrolled: number | null;
  cited: number | null;
};

type Gathered = {
  key: string;
  path: string;
  /** The address the most clicks (or visits) came to, and how many: a page's busiest form is the one shown. */
  address: string | null;
  addressWeight: number;
  kind: string | null;
  kindValue: string;
  clicks: number;
  visits: number;
  conversions: number;
  clarity: ClarityTotals | null;
};

export type PagesRead = {
  pages: ListedPage[];
  kinds: Array<{ value: string; label: string }>;
  /** The page's dates: the period as the newest day any section holds reaches. The chart draws these days. */
  span: { from: string; to: string } | null;
  /** That newest day, for the Dates menu, so its dates are the page's. */
  newest: string | null;
  sections: PagesSections;
};

/**
 * Each page's conversions, every device, for a period: the events the company counts on each page, from the same list
 * Google Analytics' All pages and page screens read (`page`). Null while the list isn't kept for the dates. `keep`
 * narrows it to some pages' numbers.
 */
async function conversionsByRef(ctx: Reader, holdId: HoldId, counted: readonly Counted[], period: CalendarPeriod, which: "NOW" | "BEFORE", keep?: (ref: string) => boolean) {
  const byRef = new Map<string, { conversions: number; views: number }>();
  const events = new Set(counted.map((event) => event.eventName));
  const held = await eachSlotPart(ctx, holdId, slotKey("page", period, which, ""), { events, ...(keep ? { keep } : {}) }, (rows) => {
    for (const row of rows) {
      const sums = byRef.get(row.key) ?? { conversions: 0, views: 0 };
      sums.conversions += conversionsOf(row, counted).conversions;
      sums.views += row.views;
      byRef.set(row.key, sums);
    }
  });
  return held ? { byRef, from: held.from, to: held.to } : null;
}

/**
 * Every page of a website once, with its figures for the period from each section on (the contract's `pagesList`,
 * before it's searched, filtered, sorted and cut): its own list of pages (`yourPages`), with any page that had clicks,
 * visits or a Clarity visit added. Null while the website's list of pages is not built yet.
 */
export async function readPages(ctx: Reader, site: Site, period: CalendarPeriod, copy: {
  rows: Array<{ page: string; file: string | null; group: string | null; groupId: string | null }>;
  groupBy: "CLASSIFICATION" | "KIND";
  groups: Array<{ value: string; label: string }>;
}): Promise<PagesRead> {
  const holdId = site.hold._id;
  const host = site.website.host;
  const sections = await sectionsOf(ctx, site.hold.companyId, holdId);
  const classified = copy.groupBy === "CLASSIFICATION";
  const pages = new Map<string, Gathered>();
  const extras: string[] = [];
  const pageOf = (key: string, path: string): Gathered => {
    const held = pages.get(key);
    if (held) return held;
    extras.push(key);
    const added: Gathered = { key, path, address: null, addressWeight: -1, kind: null, kindValue: NOT_SORTED_VALUE, clicks: 0, visits: 0, conversions: 0, clarity: null };
    pages.set(key, added);
    return added;
  };
  // A page the website's list holds under both forms of its path is one page, named and sorted as its main form.
  const forms = new Map<string, (typeof copy.rows)[number]>();
  for (const row of copy.rows) {
    const key = pageKey(row.page);
    const held = forms.get(key);
    if (!held || mainForm(row.page, row.file !== null, held.page, held.file !== null)) forms.set(key, row);
  }
  for (const [key, row] of forms) {
    const kind = classified ? row.group : null;
    pages.set(key, { key, path: row.page, address: null, addressWeight: -1, kind, kindValue: classified ? row.groupId ?? NOT_SORTED_VALUE : NOT_SORTED_VALUE, clicks: 0, visits: 0, conversions: 0, clarity: null });
  }
  const weigh = (page: Gathered, address: string, weight: number) => {
    if (weight > page.addressWeight) {
      page.address = address;
      page.addressWeight = weight;
    }
  };

  // Search Console: the period's pages in the main home country, as its own Pages screen reads them since 18 November
  // 2026 (`countryPage`; Anthony, 15 December 2026: "UK, like Search Console").
  let clicksKept = false;
  if (sections.searchConsole) {
    const read = await readPeriod(ctx, holdId, "web", "countryPage", period, "NOW");
    if (read) {
      clicksKept = true;
      for (const row of read.rows) {
        if (!ownsAddress(row.key, host)) continue;
        const key = pageKey(row.key);
        if (!pages.has(key) && row.clicks <= 0) continue;
        const page = pageOf(key, normalisePage(row.key));
        page.clicks += row.clicks;
        weigh(page, row.key, row.clicks);
      }
    }
  }

  // Google Analytics: visits that began on each page, and the conversions on it, every device: the lists its own
  // Landing pages and All pages screens read.
  let visitsKept = false;
  let conversionsKept = false;
  const connection = sections.analytics ? await analyticsConnectionOf(ctx, holdId) : null;
  if (sections.analytics && connection) {
    const visitsByRef = new Map<string, number>();
    const held = await eachSlotRow(ctx, holdId, slotKey("landing", period, "NOW", ""), [], (ref, visits) => {
      visitsByRef.set(ref, (visitsByRef.get(ref) ?? 0) + visits);
    });
    visitsKept = held !== null;
    const conversionsOf_ = await conversionsByRef(ctx, holdId, countedOf(connection), period, "NOW");
    conversionsKept = conversionsOf_ !== null;
    const refs = [...new Set([...visitsByRef.keys(), ...(conversionsOf_?.byRef.keys() ?? [])])];
    const addresses = await decodePages(ctx, holdId, refs);
    refs.forEach((ref, at) => {
      const address = addresses[at];
      if (!address || !ownsAddress(address, host)) return;
      const key = pageKey(address);
      const visits = visitsByRef.get(ref) ?? 0;
      if (!pages.has(key) && visits <= 0) return;
      const page = pageOf(key, normalisePage(address));
      page.visits += visits;
      page.conversions += conversionsOf_?.byRef.get(ref)?.conversions ?? 0;
      if (page.addressWeight < 0 || !page.address) weigh(page, address, 0);
    });
  }

  // Microsoft Clarity: each page's visits and how far down they read, every device.
  let clarityKept = false;
  if (sections.clarity) {
    const read = await readClarityPeriod(ctx, holdId, period, { withPages: true });
    if (read) {
      clarityKept = true;
      const paths = new Map<string, string>();
      for (const row of read.pages) if (row.page && !paths.has(pageKey(row.page))) paths.set(pageKey(row.page), normalisePage(row.page));
      for (const [key, totals] of addUpBy(read.pages, (row) => (row.page ? pageKey(row.page) : null))) {
        if (!pages.has(key) && totals.visits <= 0) continue;
        pageOf(key, paths.get(key) ?? key).clarity = totals;
      }
    }
  }

  // One set of dates for the menu, the chart and its words: each section's figures are its own screen's for the period.
  const newest = await newestOf(ctx, holdId, sections);
  const span = spansOf(period, newest.newest)?.now ?? null;

  // Generative Search: the company's questions whose answers cited each page in the dates, as the page counts them. A
  // question counts once however often it was answered (Anthony, 16 December 2026: "this 6 is misleading").
  const cited = sections.generative && span
    ? await citedBetween(ctx, site.website._id, listHold(site), site.place, QUESTIONS_FOR_CITED_PAGES, span, pageKey)
    : new Map<string, { answers: number; questions: number }>();

  // In Google: each page's last check, a check Google gave no answer to counting as none.
  const indexed = new Map<string, boolean>();
  if (sections.indexChecks) {
    const checks = await ctx.db.query("pageIndexChecks").withIndex("by_hold_page", (q) => q.eq("companyWebsiteId", holdId)).take(INDEX_CHECKS_READ);
    for (const check of checks) {
      if (check.problem !== undefined) continue;
      const key = pageKey(check.page);
      indexed.set(key, indexed.get(key) === true || check.indexed);
    }
  }

  const tracked = new Set((await trackedKeys(ctx, holdId, "page")).map(pageKey));

  // A page found only in a section's figures is sorted by the website's classifications as its own pages are.
  if (classified && extras.length > 0) {
    const kinds = await readPageKinds(ctx, holdId, { pages: [] });
    if (kinds) {
      for (const key of extras) {
        const page = pages.get(key)!;
        const own = kinds.kindOf(page.path);
        const name = kinds.nameOf(own);
        page.kind = name;
        page.kindValue = name === null ? NOT_SORTED_VALUE : own;
      }
    }
  }

  const displayHost = site.website.displayHost;
  const listed: ListedPage[] = [...pages.values()].map((page) => ({
    key: page.key,
    path: page.path,
    address: page.address ?? `https://${displayHost}${page.path}`,
    kind: page.kind,
    kindValue: page.kindValue,
    tracked: tracked.has(page.key),
    indexed: sections.indexChecks ? indexed.get(page.key) ?? null : null,
    clicks: clicksKept ? page.clicks : null,
    visits: visitsKept ? page.visits : null,
    conversions: conversionsKept ? page.conversions : null,
    scrolled: clarityKept ? (page.clarity ? measuresOf(page.clarity).scroll : null) : null,
    cited: sections.generative ? cited.get(page.key)?.questions ?? 0 : null,
  }));
  return { pages: listed, kinds: classified ? copy.groups : [], span, newest: newest.newest, sections };
}

/** The titles of the pages shown, one indexed read each, by key. */
export async function titlesFor(ctx: Reader, holdId: HoldId, pages: readonly ListedPage[]): Promise<Map<string, string>> {
  const titles = await titlesOf(ctx, holdId, pages.map((page) => page.path));
  return new Map(pages.flatMap((page) => {
    const title = titles.get(page.path);
    return title ? [[page.key, title] as const] : [];
  }));
}

// ---------------------------------------------------------------------------------------------------------------------
// One page
// ---------------------------------------------------------------------------------------------------------------------

/** A page's numbers on the website's page list, and its addresses there: every form of it (slash, www, http). */
export type PageBook = { refs: string[]; addresses: string[] };

/** A page's numbers on its website's page list, read whole inside a query (`ADDRESS_RECORDS_READ`). */
export async function pageBookOf(ctx: Reader, holdId: HoldId, host: string, key: string): Promise<PageBook> {
  const found = await refsWhere(ctx, holdId, (address) => onWebsite(address, host) && pageKey(address) === key);
  return { refs: found.map((page) => page.ref), addresses: found.map((page) => page.address) };
}

/** The figures a page's boxes show for one span, null where a section is off or nothing is kept. */
export type PageFigures = {
  clicks: number | null;
  impressions: number | null;
  visits: number | null;
  conversions: number | null;
  scrolled: number | null;
  siteScrolled: number | null;
  clarityVisits: number | null;
};

export const STUCK_KINDS = [
  { kind: "rage", field: "rage" },
  { kind: "dead", field: "dead" },
  { kind: "back", field: "quickBack" },
  { kind: "excessive", field: "excessive" },
  { kind: "errors", field: "errors" },
] as const;
export type StuckKind = (typeof STUCK_KINDS)[number]["kind"];

/**
 * Search Console's clicks and impressions for one page in a period's ready-made list: the main home country's web
 * results, as Search Console's own Pages screen shows the page (`countryPage`; Anthony, 15 December 2026: "UK, like
 * Search Console"). The chart's lines are every country's, the only page days Search Console keeps, and say so.
 */
async function searchFigures(ctx: Reader, holdId: HoldId, host: string, key: string, period: CalendarPeriod, which: "NOW" | "BEFORE") {
  const read = await readPeriod(ctx, holdId, "web", "countryPage", period, which);
  if (!read) return null;
  let clicks = 0;
  let impressions = 0;
  for (const row of read.rows) {
    if (!ownsAddress(row.key, host) || pageKey(row.key) !== key) continue;
    clicks += row.clicks;
    impressions += row.impressions;
  }
  return { clicks, impressions, from: read.from, to: read.to };
}

/** Google Analytics' visits that began on one page in a period's ready-made list, every device: its rows alone unpacked. */
async function landingVisits(ctx: Reader, holdId: HoldId, refs: ReadonlySet<string>, period: CalendarPeriod, which: "NOW" | "BEFORE") {
  let visits = 0;
  const held = await eachSlotPart(ctx, holdId, slotKey("landing", period, which, ""), { events: new Set<string>(), keep: (ref) => refs.has(ref) }, (rows) => {
    for (const row of rows) visits += row.visits;
  });
  return held ? { visits, from: held.from, to: held.to } : null;
}

export { trackedPageDays };

/** Search Console's clicks and impressions for a tracked page over dates, from the days it keeps for it: null when any isn't kept. */
/**
 * The page's dates and the same dates last year cut back to Search Console's newest day, the year by as many days, so a
 * tracked page's days are read only where Search Console has them. Null with Search Console holding none of the dates.
 */
export function searchUpTo(now: { from: string; to: string }, year: { from: string; to: string }, searchNewest: string | null) {
  if (!searchNewest || searchNewest < now.from) return null;
  if (now.to <= searchNewest) return { now, year };
  const cut = daysSpanned(searchNewest, now.to) - 1;
  return { now: { from: now.from, to: searchNewest }, year: { from: year.from, to: shiftDays(year.to, -cut) } };
}

async function trackedSearchOver(ctx: Reader, holdId: HoldId, key: string, span: { from: string; to: string }) {
  const days = await trackedPageDays(ctx, holdId, key, span.from, span.to);
  if (!days) return null;
  return days.reduce((sums, one) => ({ clicks: sums.clicks + one.clicks, impressions: sums.impressions + one.impressions }), { clicks: 0, impressions: 0 });
}

/**
 * Google Analytics' visits that began on a page (`landing`) or its conversions (`page`) over dates a year back, from the
 * page's own series, its numbers with and without the closing slash read once (`twinGroups`). Only weeks and months
 * kept wholly inside the dates count: one reaching past them would be a guess at its share, so the figure is null
 * instead (the plan's "never a part of the dates"), as it is when the dates aren't held at all.
 */
async function analyticsOver(ctx: Reader, connection: Doc<"googleAnalyticsConnections">, refs: readonly string[], list: "landing" | "page", span: { from: string; to: string }, counted: ReturnType<typeof countedOf>): Promise<number | null> {
  // A page not on Google Analytics' list has nothing kept, which isn't 0 ("Same as November 2025" was shown for it).
  if (refs.length === 0) return null;
  let total = 0;
  for (const group of await twinGroups(ctx, connection.companyWebsiteId, refs)) {
    const points = await readPageSeries(ctx, connection, list, group, "", span.from, span.to, "");
    if (!points) return null;
    // The points must cover every day of the dates, one after the next. A month mostly before the dates is left out
    // of the read, so its days inside them had no point and the box counted 0 (a week a year back).
    let next = span.from;
    for (const point of points) {
      if (point.end < span.from || point.start > span.to) continue;
      if (point.start !== next || point.end > span.to) return null;
      next = shiftDays(point.end, 1);
      total += list === "landing" ? point.row.visits : conversionsOf(point.row, counted).conversions;
    }
    if (next !== shiftDays(span.to, 1)) return null;
  }
  return total;
}

/**
 * The page's visits and conversions the same dates last year. Last 12 months is set against the 12 months before, which
 * Google Analytics keeps whole as its own list for them, as its screens compare (`BEFORE`); the other periods from the
 * page's own series.
 */
async function analyticsYear(ctx: Reader, holdId: HoldId, connection: Doc<"googleAnalyticsConnections"> | null, refs: readonly string[], refSet: ReadonlySet<string>, counted: ReturnType<typeof countedOf>, period: CalendarPeriod, span: { from: string; to: string }) {
  if (!connection) return { visits: null, conversions: null };
  if (period === "last12Months") {
    const landing = await landingVisits(ctx, holdId, refSet, period, "BEFORE");
    const converted = await conversionsByRef(ctx, holdId, counted, period, "BEFORE", (ref) => refSet.has(ref));
    return {
      visits: refs.length > 0 ? landing?.visits ?? null : null,
      conversions: refs.length > 0 && converted ? [...converted.byRef.values()].reduce((sum, one) => sum + one.conversions, 0) : null,
    };
  }
  return {
    visits: await analyticsOver(ctx, connection, refs, "landing", span, counted),
    conversions: await analyticsOver(ctx, connection, refs, "page", span, counted),
  };
}

/** Clarity's figures for one page and the whole website in a read period. */
function clarityFigures(read: ClarityPeriodRead, key: string): { page: ClarityMeasures; site: ClarityMeasures } {
  const page = sumTotals(read.pages.filter((row) => row.page !== null && pageKey(row.page) === key));
  const site = sumTotals(unpackTotals(read.first.site));
  return { page: measuresOf(page), site: measuresOf(site) };
}

export type PageDetailRead = {
  address: string;
  title: string | null;
  kind: string | null;
  indexed: boolean | null;
  checkedDay: string | null;
  /** The page's dates, as the list's: the chart draws these days, and the AI answers are counted in them. */
  span: { from: string; to: string } | null;
  /** The newest day any section holds, for the Dates menu. */
  newest: string | null;
  figures: PageFigures & { cited: number | null };
  /**
   * The dates compared with. `clicksNow` is set only against last year: this year's clicks on the same measure as last
   * year's (every country's, from the days kept for a tracked page), while the box shows the home country's.
   */
  then: (PageFigures & { cited: number | null; clicksNow?: number | null; span: { from: string; to: string } | null }) | null;
  /**
   * The page's number in Google Analytics' list of pages, the form with the most views: Google Analytics' own chart of
   * the page's visits is drawn from it. Null with Google Analytics off or the page not on its list.
   */
  analyticsPage: string | null;
  /** The page as Microsoft Clarity names it, for Clarity's own chart of how far down it's scrolled, or null. */
  clarityPage: string | null;
  stuck: Array<{ kind: StuckKind; count: number; share: number | null; siteShare: number | null }>;
  citations: PageCitations;
  sections: PagesSections;
  /**
   * The days each box's figure covers, its own section's: clicks Search Console's, visits Google Analytics', scroll
   * Clarity's. Each ends on its section's newest day, so a figure set beside another can say where it ends.
   */
  figureDays: { clicks: FigureSpan | null; visits: FigureSpan | null; scrolled: FigureSpan | null };
};

type FigureSpan = { from: string; to: string };

/** One AI answer to a tracked question that cited the page: where the page came in its sources, 1 first. */
export type PageCitation = { question: string; engine: AiEngine; day: string; position: number; pullId: Id<"seoDataPulls"> };
/**
 * The answers that cited the page in the dates: each assistant's newest for each question, a row each (Anthony, 16
 * December 2026: "i don't think we need the full history here", then "latest each"). With how many questions cited it,
 * how many times AI answered them and how many of those answers cited it (`cited`), every one counted.
 */
export type PageCitations = { questions: number; answers: number; cited: number; rows: PageCitation[] };

/** The website's own record of a page, under either form of its path. */
async function ownPageOf(ctx: Reader, holdId: HoldId, key: string): Promise<Doc<"holdPages"> | null> {
  let own: Doc<"holdPages"> | null = null;
  for (const page of key === "/" ? ["/"] : [`${key}/`, key]) {
    const held = await ctx.db.query("holdPages").withIndex("by_hold_page", (q) => q.eq("companyWebsiteId", holdId).eq("page", page)).first();
    if (held && (!own || mainForm(held.page, held.sitemapFile !== undefined, own.page, own.sitemapFile !== undefined))) own = held;
  }
  return own;
}

/** A page's last check in Google, under either form of its path: null when never checked or Google gave no answer. */
async function checkOf(ctx: Reader, holdId: HoldId, key: string): Promise<{ indexed: boolean; checkedDay: string } | null> {
  for (const page of key === "/" ? ["/"] : [`${key}/`, key]) {
    const check = await ctx.db.query("pageIndexChecks").withIndex("by_hold_page", (q) => q.eq("companyWebsiteId", holdId).eq("page", page)).first();
    if (check && check.problem === undefined) return { indexed: check.indexed, checkedDay: new Date(check.checkedAt).toISOString().slice(0, 10) };
  }
  return null;
}

type AskedPair = { prompt: string; engine: AiEngine; locationCode: number };

/**
 * The company's tracked questions whose answers ever cited one page, by Generative Search's own count of cited pages,
 * read once a page for its dates and the dates it's compared with. Only the company's own questions are read, so
 * another company's never count.
 */
async function citingPairsOf(ctx: Reader, site: Site, key: string): Promise<{ asked: AskedPair[]; ever: Set<string> }> {
  const asked = await askedQuestions(ctx, listHold(site), site.place, QUESTIONS_FOR_CITED_PAGES);
  const ever = new Set<string>();
  for (const pair of asked) {
    const rows = await ctx.db
      .query("siteCitedPages")
      .withIndex("by_site_question", (q) => q.eq("websiteId", site.website._id).eq("prompt", pair.prompt).eq("engine", pair.engine).eq("locationCode", pair.locationCode))
      .take(CITED_PAGES_PER_QUESTION);
    if (rows.some((row) => pageKey(row.page) === key)) ever.add(pairOf(pair));
  }
  return { asked, ever };
}

const pairOf = (pair: AskedPair) => `${pair.engine} ${pair.locationCode} ${pair.prompt}`;

/**
 * The answers to the company's tracked questions that cited one page in the dates (Anthony, 15 December 2026: "we need
 * to show the citations on this page as it's causing too many questions"): a row for each assistant's newest answer to
 * each question that cited it (16 December 2026: "latest each"), every other one counted in `cited`. Read as
 * Generative Search's own page screen reads a page's answers (`generativePage`): the questions whose answers ever cited
 * it (`citingPairsOf`), then each question's answers and each answer's sources. Also how many of those questions cited
 * the page in the dates, how many times AI answered them then, and how many times AI answered any question that ever
 * cited it (`asked`): none means those questions weren't asked in the dates, so there's nothing to compare with.
 */
async function citationsOf(ctx: Reader, site: Site, key: string, span: { from: string; to: string }, pairs: { asked: AskedPair[]; ever: Set<string> }): Promise<PageCitations & { asked: number }> {
  const host = site.website.host.toLowerCase().replace(/^www\./, "");
  const prompts = new Set(pairs.asked.filter((pair) => pairs.ever.has(pairOf(pair))).map((pair) => pair.prompt));
  const rows: PageCitation[] = [];
  const answered = new Map<string, number>();
  let cited = 0;
  for (const pair of pairs.asked) {
    if (!prompts.has(pair.prompt)) continue;
    // Every assistant's answers to a question that cited the page count, so "AI answered it 10 times" counts them all.
    const answers = await ctx.db
      .query("aiAnswers")
      .withIndex("by_question", (q) => q.eq("prompt", pair.prompt).eq("engine", pair.engine).eq("locationCode", pair.locationCode).gte("day", span.from).lte("day", span.to))
      .order("desc")
      .take(ANSWERS_A_PAIR);
    answered.set(pair.prompt, (answered.get(pair.prompt) ?? 0) + answers.length);
    if (!pairs.ever.has(pairOf(pair))) continue;
    // Newest first: the first answer that cited the page is the assistant's row for this question, the rest are counted.
    let newest = true;
    for (const answer of answers) {
      const at = (await citedSourcesOf(ctx, answer.pullId)).findIndex((url) => urlIsOnHost(url, host) && pageKey(url) === key);
      if (at < 0) continue;
      cited += 1;
      if (newest) rows.push({ question: pair.prompt, engine: pair.engine, day: answer.day, position: at + 1, pullId: answer.pullId });
      newest = false;
    }
  }
  const citing = new Set(rows.map((row) => row.question));
  rows.sort((left, right) => right.day.localeCompare(left.day) || left.engine.localeCompare(right.engine) || left.question.localeCompare(right.question));
  return {
    questions: citing.size,
    answers: [...citing].reduce((sum, question) => sum + (answered.get(question) ?? 0), 0),
    cited,
    rows,
    asked: [...answered.values()].reduce((sum, count) => sum + count, 0),
  };
}

/** The questions whose answers cited the page in the dates compared with, as the box counts them now; null when none was asked. */
async function citedThen(ctx: Reader, site: Site, key: string, span: { from: string; to: string } | null, pairs: { asked: AskedPair[]; ever: Set<string> } | null): Promise<number | null> {
  if (!span || !pairs) return null;
  const then = await citationsOf(ctx, site, key, span, pairs);
  return then.asked > 0 ? then.questions : null;
}

/**
 * One page's figures for a period and the period it's compared with (the contract's `pageDetail`). Null for a page the
 * website doesn't have: not on its list of pages, its page list or Clarity's pages for the dates.
 */
export async function readPageDetail(ctx: Reader, site: Site, period: CalendarPeriod, key: string, against: "nothing" | "before" | "year"): Promise<PageDetailRead | null> {
  const holdId = site.hold._id;
  const host = site.website.host;
  const sections = await sectionsOf(ctx, site.hold.companyId, holdId);
  const own = await ownPageOf(ctx, holdId, key);
  const book = await pageBookOf(ctx, holdId, host, key);
  const clarityNow = sections.clarity ? await readClarityPeriod(ctx, holdId, period, { withPages: true }) : null;
  // The page as Clarity names it, for Clarity's own chart of how far down it's scrolled: its address as written first.
  const clarityRows = clarityNow?.pages.filter((row) => row.page !== null && pageKey(row.page) === key) ?? [];
  const clarityHas = clarityRows.length > 0;
  const clarityPage = clarityRows.map((row) => row.page!).sort((a, b) => (a === (own?.page ?? "") ? -1 : b === (own?.page ?? "") ? 1 : a.localeCompare(b)))[0] ?? null;
  if (!own && book.refs.length === 0 && !clarityHas) return null;

  const path = own?.page ?? (book.addresses[0] ? normalisePage(book.addresses[0]) : key);
  const address = book.addresses.find((one) => one.startsWith("https://")) ?? book.addresses[0] ?? `https://${site.website.displayHost}${path}`;
  const title = (await titlesOf(ctx, holdId, [path])).get(path) ?? null;
  const kinds = await readPageKinds(ctx, holdId, { pages: [path] });
  const kind = kinds ? kinds.nameOf(kinds.kindOf(path, own?.sitemapFile)) : null;
  const check = sections.indexChecks ? await checkOf(ctx, holdId, key) : null;
  const refSet = new Set(book.refs);

  // These dates.
  const search = sections.searchConsole ? await searchFigures(ctx, holdId, host, key, period, "NOW") : null;
  const landing = sections.analytics ? await landingVisits(ctx, holdId, refSet, period, "NOW") : null;
  const connection = sections.analytics ? await analyticsConnectionOf(ctx, holdId) : null;
  const counted = connection ? countedOf(connection) : [];
  const inPage = (ref: string) => refSet.has(ref);
  const converted = connection ? await conversionsByRef(ctx, holdId, counted, period, "NOW", inPage) : null;
  const conversions = converted ? [...converted.byRef.values()].reduce((sum, one) => sum + one.conversions, 0) : null;
  // The form Google Analytics shows the page by: the one with the most views, or the first on its list.
  const viewed = converted ? [...converted.byRef.entries()].sort((left, right) => right[1].views - left[1].views)[0]?.[0] : undefined;
  const analyticsPage = connection ? viewed ?? book.refs[0] ?? null : null;
  const clarity = clarityNow ? clarityFigures(clarityNow, key) : null;
  const newest = await newestOf(ctx, holdId, sections);
  // The page's dates, the chart's: each box's figure is its own section's for the period, as its screen reads it.
  const spans = spansOf(period, newest.newest);
  const span = spans?.now ?? null;
  // Generative Search: the answers that cited the page in these dates, the page's table, and the questions they answered,
  // the box's count: a question counts once however often it was answered (Anthony, 16 December 2026).
  const pairs = sections.generative && span ? await citingPairsOf(ctx, site, key) : null;
  const read = pairs && span ? await citationsOf(ctx, site, key, span, pairs) : null;
  const citations: PageCitations = read ? { questions: read.questions, answers: read.answers, cited: read.cited, rows: read.rows } : { questions: 0, answers: 0, cited: 0, rows: [] };

  const figures = {
    clicks: search?.clicks ?? null,
    impressions: search?.impressions ?? null,
    visits: landing?.visits ?? null,
    conversions,
    scrolled: clarity?.page.scroll ?? null,
    siteScrolled: clarity?.site.scroll ?? null,
    clarityVisits: clarity?.page.visits ?? null,
    cited: sections.generative ? citations.questions : null,
  };

  // The dates compared with.
  let then: PageDetailRead["then"] = null;
  if (against === "before") {
    const searchBefore = sections.searchConsole ? await searchFigures(ctx, holdId, host, key, period, "BEFORE") : null;
    const landingBefore = sections.analytics ? await landingVisits(ctx, holdId, refSet, period, "BEFORE") : null;
    const convertedBefore = connection ? await conversionsByRef(ctx, holdId, counted, period, "BEFORE", inPage) : null;
    const clarityRead = clarityNow ? await readClarityPeriod(ctx, holdId, period, { before: true, withPages: true }) : null;
    // Clarity's days before count only when as many are kept as for these dates (`readBefore` in clarityScreens.ts).
    const clarityBefore = clarityRead && clarityNow && clarityRead.first.days >= clarityNow.first.days ? clarityFigures(clarityRead, key) : null;
    const beforeSpan = spans?.before ?? null;
    then = {
      clicks: searchBefore?.clicks ?? null,
      impressions: searchBefore?.impressions ?? null,
      visits: landingBefore?.visits ?? null,
      conversions: convertedBefore ? [...convertedBefore.byRef.values()].reduce((sum, one) => sum + one.conversions, 0) : null,
      scrolled: clarityBefore?.page.scroll ?? null,
      siteScrolled: clarityBefore?.site.scroll ?? null,
      clarityVisits: clarityBefore?.page.visits ?? null,
      cited: await citedThen(ctx, site, key, beforeSpan, pairs),
      span: beforeSpan,
    };
  }

  // The same dates last year: Search Console's clicks from the days it keeps for a tracked page, Google Analytics' visits
  // and conversions from the page's own series. Clarity keeps no page a year back.
  if (against === "year" && spans) {
    const yearSpan = spans.year;
    // The days kept for a tracked page are every country's, and the box is the home country's: last year is set against
    // this year's days from the same record, so the change is one measure's, and the box says so.
    // Search Console's newest day is often a day or two behind the page's: both spans end as many days early as its own.
    const searchSpans = searchUpTo(spans.now, yearSpan, newest.searchConsole);
    const searchYear = sections.searchConsole && searchSpans ? await trackedSearchOver(ctx, holdId, key, searchSpans.year) : null;
    const searchNow = searchYear && searchSpans ? await trackedSearchOver(ctx, holdId, key, searchSpans.now) : null;
    then = {
      clicks: searchNow ? searchYear?.clicks ?? null : null,
      impressions: searchNow ? searchYear?.impressions ?? null : null,
      clicksNow: searchNow?.clicks ?? null,
      ...(await analyticsYear(ctx, holdId, connection, book.refs, refSet, counted, period, yearSpan)),
      scrolled: null,
      siteScrolled: null,
      clarityVisits: null,
      cited: await citedThen(ctx, site, key, yearSpan, pairs),
      span: yearSpan,
    };
  }

  // What stopped people on the page, over the days Clarity kept. Its recordings aren't shown here (Anthony, 15 December
  // 2026: "Remove recordings"): beside where visitors get stuck they read as the same figures and can't be opened.
  const stuck = clarity
    ? STUCK_KINDS.map(({ kind: stuckKind, field }) => ({ kind: stuckKind, count: clarity.page[field], share: clarity.page.shares[field], siteShare: clarity.site.shares[field] }))
    : [];

  return {
    address,
    title,
    kind,
    indexed: check?.indexed ?? null,
    checkedDay: check?.checkedDay ?? null,
    span,
    newest: newest.newest,
    figures,
    then,
    analyticsPage,
    clarityPage,
    stuck,
    citations,
    sections,
    figureDays: {
      clicks: search ? { from: search.from, to: search.to } : null,
      visits: landing ? { from: landing.from, to: landing.to } : null,
      scrolled: clarityNow ? { from: clarityNow.first.from, to: clarityNow.first.to } : null,
    },
  };
}

