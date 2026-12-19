import { v, type Infer, type ObjectType } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { mainForm, newestOf, ownSite, ownsAddress, pageKey, sectionsOf } from "./insightsPagesRead";
import { BookShelf } from "./searchConsolePeriodBooks";
import { readPeriod } from "./searchConsolePeriodReads";
import { listPageArgs, listPageResult, pageOfList, preparingPage, sortDirectionArg, type ListSorts } from "./siteListPages";
import { sitemapDates } from "./sitemapParts";
import { pagesStampOf, sitemapFound, sitemapReadingOf } from "./sitemaps";
import { tenantQuery } from "./tenantFunctions";
import type { Site } from "./websiteSiteRows";
import { yourPageFiles } from "./yourPages";
import { calendarPeriodValidator, ukDay, type CalendarPeriod } from "./utils/calendarPeriods";
import { csvLine } from "./utils/csv";
import { AGES, ageReader, bulkDaysOf, changedDay, isOldAge, type Age } from "./utils/freshness";
import { normalisePage } from "./utils/pageClassification";
import { compareSortValues, compareText } from "./utils/sortOrder";
import { wordStartMatcher } from "./utils/wordStarts";

/**
 * Insights → Freshness (docs/plans/active/sitemap-and-freshness-plan-2026-12-18.md, step 7): when each page of one of the
 * company's own websites last changed, and which old ones people still find on Google.
 *
 * A page's clicks are Google's for it and its section links together, as on Insights → Pages → a page. Search Console's own
 * Pages lists a section link ("/guide/#prices") as a row of its own, so a page with any shows fewer impressions there.
 *
 * Nothing is kept for it. The pages are the website's one page list, as Insights → Pages reads it; each page's date is its
 * sitemap's; the clicks and impressions are the main home country's own pages (`countryPage`), the list Pages and Search
 * Console's Pages read; and its long-tail clicks are kept beside them by Search Console's nightly build. The ages are one rule (`utils/freshness.ts`), on the UK day.
 */

type Reader = { db: QueryCtx["db"] };

const nullableNumber = v.union(v.number(), v.null());
const spanValidator = v.object({ from: v.string(), to: v.string() });
const ageValidator = v.union(...AGES.map((age) => v.literal(age)));

/** A page with its date, its age and Google's figures: each null while Search Console keeps none for the dates. */
export type FreshPage = {
  key: string;
  page: string;
  changed: string | null;
  age: Age;
  clicks: number | null;
  was: number | null;
  impressions: number | null;
  longTail: number | null;
  longTailWas: number | null;
};

/** Whether the pages have dates, and why not: no sitemap found, not looked for yet, one that couldn't be opened, or one that gives none. */
const datesValidator = v.union(v.literal("DATED"), v.literal("NO_SITEMAP"), v.literal("NOT_READ"), v.literal("NOT_OPENED"), v.literal("NO_DATES"));
type Dates = Infer<typeof datesValidator>;

/** Why none of the pages has a date, from the website's sitemap reading. */
function whyNoDates(reading: Doc<"siteSitemaps"> | null): Exclude<Dates, "DATED"> {
  if (!reading) return "NOT_READ";
  if (reading.files.some((file) => !file.problem)) return "NO_DATES";
  // Found and too big to read, or the website not reached: there may well be dates in it.
  return sitemapFound(reading) || reading.problem === "UNREACHABLE" ? "NOT_OPENED" : "NO_SITEMAP";
}

export type FreshRead = {
  pages: FreshPage[];
  dates: Dates;
  /** The day the sitemap was last read: the dates are as it said then. */
  readDay: string | null;
  span: { from: string; to: string } | null;
  /** The dates before, where Google's figures for them are kept; null otherwise. */
  before: { from: string; to: string } | null;
  newest: string | null;
  searchConsole: boolean;
  /** How many days are shared by too many pages to be trusted. */
  bulkDays: number;
};

/** Every page of a website with its date and figures for the period: null while the website's page list isn't built yet. */
export async function readFreshness(ctx: Reader, site: Site, period: CalendarPeriod): Promise<FreshRead | null> {
  const holdId = site.hold._id;
  const listed = await yourPageFiles(ctx, holdId);
  if (!listed) return null;
  const sections = await sectionsOf(ctx, site.hold.companyId, holdId);
  // One page's forms, with its closing slash and without, are one page, named by its main form, as Insights → Pages.
  const names = new Map<string, { page: string; file: string | null }>();
  for (const row of listed) {
    const key = pageKey(row.page);
    const held = names.get(key);
    if (!held || mainForm(row.page, row.file !== null, held.page, held.file !== null)) names.set(key, row);
  }
  const pages = new Map<string, FreshPage>();
  const add = (key: string, page: string) => {
    const added: FreshPage = { key, page, changed: null, age: "none", clicks: null, was: null, impressions: null, longTail: null, longTailWas: null };
    pages.set(key, added);
    return added;
  };
  for (const [key, row] of names) add(key, row.page);

  // Each page's date, as its sitemap gave it: the newest of its forms'.
  const today = ukDay();
  const reading = await sitemapReadingOf(ctx, site.website._id);
  let dated = false;
  for (const row of reading ? await sitemapDates(ctx, site.website._id, pagesStampOf(reading)) : []) {
    const page = pages.get(pageKey(row.page));
    const changed = page ? changedDay(row.lastmod, today) : null;
    if (!page || changed === null) continue;
    dated = true;
    if (page.changed === null || changed > page.changed) page.changed = changed;
  }

  // Google's figures for the dates and the dates before, in the main home country, as Insights → Pages reads them.
  let span: FreshRead["span"] = null;
  let before: FreshRead["before"] = null;
  if (sections.searchConsole) {
    const shelf = new BookShelf(ctx);
    const now = await readPeriod(ctx, holdId, "web", "countryPage", period, "NOW", undefined, shelf);
    if (now) {
      span = { from: now.from, to: now.to };
      const held = now.rows.some((row) => row.longTail !== undefined);
      for (const page of pages.values()) Object.assign(page, { clicks: 0, impressions: 0, longTail: held ? 0 : null });
      for (const row of now.rows) {
        if (!ownsAddress(row.key, site.website.host)) continue;
        const key = pageKey(row.key);
        // A page the website's list doesn't have is added when people clicked to it, as Insights → Pages adds it.
        if (!pages.has(key) && row.clicks <= 0) continue;
        const page = pages.get(key) ?? Object.assign(add(key, normalisePage(row.key)), { clicks: 0, impressions: 0, longTail: held ? 0 : null });
        page.clicks! += row.clicks;
        page.impressions! += row.impressions;
        if (held) page.longTail! += row.longTail ?? 0;
      }
      const then = await readPeriod(ctx, holdId, "web", "countryPage", period, "BEFORE", undefined, shelf);
      if (then) {
        before = { from: then.from, to: then.to };
        const thenHeld = then.rows.some((row) => row.longTail !== undefined);
        for (const page of pages.values()) Object.assign(page, { was: 0, longTailWas: thenHeld ? 0 : null });
        for (const row of then.rows) {
          const page = ownsAddress(row.key, site.website.host) ? pages.get(pageKey(row.key)) : undefined;
          if (!page) continue;
          page.was! += row.clicks;
          if (thenHeld) page.longTailWas! += row.longTail ?? 0;
        }
      }
    }
  }

  const rows = [...pages.values()];
  const bulk = bulkDaysOf(rows.map((row) => row.changed));
  const ageOf = ageReader(today, bulk);
  for (const row of rows) row.age = ageOf(row.changed);
  return {
    pages: rows,
    dates: dated ? "DATED" : whyNoDates(reading),
    readDay: reading?.day ?? null,
    span,
    before,
    newest: (await newestOf(ctx, holdId, sections)).searchConsole,
    searchConsole: sections.searchConsole,
    bulkDays: bulk.size,
  };
}

const ageFigures = v.object({
  age: ageValidator,
  pages: v.number(),
  clicks: v.number(),
  was: v.number(),
  impressions: v.number(),
  longTail: v.number(),
  longTailWas: v.number(),
});

/** Each age's pages and figures added up: the chart's bars and the boxes' figures. Every age, a nought too, so a gap is seen. */
export function addUpAges(pages: readonly FreshPage[]): Array<Infer<typeof ageFigures>> {
  const sums = new Map(AGES.map((age) => [age, { age, pages: 0, clicks: 0, was: 0, impressions: 0, longTail: 0, longTailWas: 0 }]));
  for (const page of pages) {
    const held = sums.get(page.age)!;
    held.pages += 1;
    for (const figure of ["clicks", "was", "impressions", "longTail", "longTailWas"] as const) held[figure] += page[figure] ?? 0;
  }
  return [...sums.values()];
}

/** Clicks up or down on the dates before; null where either isn't kept. */
export const movedBy = (page: Pick<FreshPage, "clicks" | "was">): number | null => (page.clicks === null || page.was === null ? null : page.clicks - page.was);

/** Old pages the eye is handed: the most shown, and those that lost the most clicks. */
const OLD_MOST_HANDED = 10;
const OLD_FELL_HANDED = 3;
const oldPageValidator = v.object({ key: v.string(), page: v.string(), changed: v.union(v.string(), v.null()), clicks: nullableNumber, was: nullableNumber, impressions: nullableNumber, longTail: nullableNumber });
const oldPage = (row: FreshPage) => ({ key: row.key, page: row.page, changed: row.changed, clicks: row.clicks, was: row.was, impressions: row.impressions, longTail: row.longTail });

const rowValidator = v.object({
  key: v.string(),
  page: v.string(),
  changed: v.union(v.string(), v.null()),
  age: ageValidator,
  clicks: nullableNumber,
  move: nullableNumber,
  impressions: nullableNumber,
  longTail: nullableNumber,
});

const SORT_KEYS = ["page", "changed", "clicks", "move", "impressions", "longTail"] as const;
type SortKey = (typeof SORT_KEYS)[number];

/** The headings, each sorting the whole list: the page A to Z, the oldest first, every figure the most first, blanks last. */
const SORTS: ListSorts<FreshPage, SortKey> = {
  page: { value: (row) => row.key, first: "asc" },
  changed: { value: (row) => row.changed, first: "asc" },
  clicks: { value: (row) => row.clicks, first: "desc" },
  move: { value: movedBy, first: "desc" },
  impressions: { value: (row) => row.impressions, first: "desc" },
  longTail: { value: (row) => row.longTail, first: "desc" },
};

const listArgs = {
  siteId: v.id("companyWebsites"),
  period: calendarPeriodValidator,
  search: v.optional(v.string()),
  /** The ages ticked; every one when left out. */
  ages: v.optional(v.array(ageValidator)),
  sort: v.optional(v.union(...SORT_KEYS.map((key) => v.literal(key)))),
  direction: sortDirectionArg,
};
type ListArgs = ObjectType<typeof listArgs>;

/** The pages the search and the ages ticked keep, in a heading's order. Pages level on it are listed by their impressions. */
function listOf(read: FreshRead, args: ListArgs): FreshPage[] {
  const matches = wordStartMatcher(args.search);
  const ages = args.ages ? new Set<Age>(args.ages) : null;
  // With no dates to open on, the list opens on its clicks.
  const sort = args.sort ?? (read.dates === "DATED" ? "changed" : "clicks");
  const column = SORTS[sort];
  const direction = args.direction ?? column.first;
  return read.pages
    .filter((row) => (!matches || matches(row.key, row.page)) && (!ages || ages.has(row.age)))
    .sort((left, right) => compareSortValues(column.value(left), column.value(right), direction)
      || (right.impressions ?? 0) - (left.impressions ?? 0) || compareText(left.key, right.key));
}

/**
 * The boxes', the chart's and the eye's figures, of the whole website: read apart from the list, so sorting, searching or
 * ticking the table never takes them off the screen. Null while the website's page list isn't built yet.
 */
export const freshnessFigures = tenantQuery({
  args: { siteId: v.id("companyWebsites"), period: calendarPeriodValidator },
  returns: v.union(v.null(), v.object({
    dates: datesValidator,
    readDay: v.union(v.string(), v.null()),
    span: v.union(spanValidator, v.null()),
    before: v.union(spanValidator, v.null()),
    newest: v.union(v.string(), v.null()),
    searchConsole: v.boolean(),
    /** Whether long-tail clicks are kept for the dates, and for the dates before. */
    longTailKept: v.object({ now: v.boolean(), before: v.boolean() }),
    bulkDays: v.number(),
    ages: v.array(ageFigures),
    /** For the eye: the old pages shown most, and those whose clicks fell the most. */
    oldMost: v.array(oldPageValidator),
    oldFell: v.array(oldPageValidator),
  })),
  handler: async (ctx, args) => {
    const read = await readFreshness(ctx, await ownSite(ctx, args.siteId), args.period);
    if (!read) return null;
    const old = oldPagesShown(read.pages);
    return {
      dates: read.dates,
      readDay: read.readDay,
      span: read.span,
      before: read.before,
      newest: read.newest,
      searchConsole: read.searchConsole,
      longTailKept: { now: read.pages.some((row) => row.longTail !== null), before: read.pages.some((row) => row.longTailWas !== null) },
      bulkDays: read.bulkDays,
      ages: addUpAges(read.pages),
      oldMost: old.slice(0, OLD_MOST_HANDED).map(oldPage),
      oldFell: old.filter((row) => (movedBy(row) ?? 0) < 0).sort((left, right) => movedBy(left)! - movedBy(right)! || compareText(left.key, right.key)).slice(0, OLD_FELL_HANDED).map(oldPage),
    };
  },
});

/** One page of the list, searched, narrowed to the ages ticked and sorted whole. */
export const freshnessList = tenantQuery({
  args: { ...listArgs, ...listPageArgs },
  returns: listPageResult(rowValidator),
  handler: async (ctx, args) => {
    const read = await readFreshness(ctx, await ownSite(ctx, args.siteId), args.period);
    if (!read) return preparingPage(args.rows);
    const shown = pageOfList(listOf(read, args), args.page, args.rows);
    return { ...shown, rows: shown.rows.map((row) => ({ key: row.key, page: row.page, changed: row.changed, age: row.age, clicks: row.clicks, move: movedBy(row), impressions: row.impressions, longTail: row.longTail })) };
  },
});

/**
 * The whole list as a file, in the order and with the search and ages on screen. `headers` are the page's own words for
 * its columns. A column the screen leaves out, with no figures from Google or none before to set them against, is left out here too.
 */
export const freshnessFile = tenantQuery({
  args: { ...listArgs, headers: v.object({ page: v.string(), changed: v.string(), clicks: v.string(), move: v.string(), impressions: v.string(), longTail: v.string() }) },
  returns: v.string(),
  handler: async (ctx, args) => {
    const read = await readFreshness(ctx, await ownSite(ctx, args.siteId), args.period);
    if (!read) return "";
    const columns = ["page", "changed", ...(read.span ? ["clicks", ...(read.before ? ["move"] as const : []), "impressions", "longTail"] as const : [])] as const;
    const cell = (row: FreshPage, column: SortKey) => (column === "page" ? row.page : column === "move" ? movedBy(row) : row[column]);
    return [csvLine(columns.map((column) => args.headers[column])), ...listOf(read, args).map((row) => csvLine(columns.map((column) => cell(row, column))))].join("\n");
  },
});

/** The old pages with the most impressions for the dates, most first: what people still see of what nobody has changed. */
export const oldPagesShown = (pages: readonly FreshPage[]): FreshPage[] =>
  pages.filter((page) => isOldAge(page.age)).sort((left, right) => (right.impressions ?? 0) - (left.impressions ?? 0) || (right.clicks ?? 0) - (left.clicks ?? 0) || compareText(left.key, right.key));
