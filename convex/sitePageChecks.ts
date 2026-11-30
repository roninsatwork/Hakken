import { v, type ObjectType } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { moduleQuery } from "./tenantFunctions";
import { MENU_FEATURES } from "./utils/coreModules";
import { myRivals, requireMySite, type SiteReader } from "./siteAccess";
import { pointsBetween } from "./positionHistory";
import { bucketOf, stepValidator, type Step } from "./siteFigures";
import { readKeywordCopy } from "./siteKeywordCopy";
import { linksCopyKey, readListCopy } from "./siteListCopies";
import { LINK_COPY_FIELDS } from "./siteLinkLists";
import { pagePath } from "./utils/siteShapes";

/**
 * A page's own screen, as Anthony picked it on 27 November 2026 (Way 3,
 * visibility-top-pages-and-page-detail-plan-2026-11-27.md): every figure from
 * a check follows the dates menu. This reads, for the dates chosen, each
 * check's searches the page ranked for, its best position and how many it had
 * on page one; each tracked website's page-one count on those same searches;
 * and the links still pointing at the page.
 *
 * A check's searches are the page's at that check, wherever they rank now: a
 * search that moved to another page since still counts for the check it was
 * here at (five on More Handles' /cupboard-handles-knobs.html between 5 October
 * and 15 November). They're found in the website's compact keyword copy by the
 * page now, lost ones among them, and by the page at the check before
 * (`by_site_previous_page`), then each one's own saved checks. The links are
 * counted from the compact copy of every link, so none is left uncounted.
 */

/**
 * The most searches one page's checks read, the most searched first. Each is a
 * read of its saved checks in the dates, a month a record, so a year of 500 is
 * about 6,500 records. The biggest page on More Handles has 271; above this the
 * answer says how many were left out (`cut`).
 */
export const MAX_PAGE_SEARCHES = 500;
/** Google's first page: positions 1 to 10. */
const PAGE_ONE = 10;
const MAX_PATH = 2_000;

const pageChecksArgs = { siteId: v.id("companyWebsites"), page: v.string(), from: v.string(), to: v.string(), step: stepValidator };

const stepFigures = v.object({ day: v.string(), lastDay: v.string(), ranking: v.number(), best: v.union(v.number(), v.null()), pageOne: v.number() });

export const pageChecks = moduleQuery({
  module: MENU_FEATURES.visibility,
  args: pageChecksArgs,
  returns: v.object({
    /** Each step of the dates that holds a check, oldest first. */
    steps: v.array(stepFigures),
    /** The page's searches: where each stood with this page at the newest and first step, or null where it wasn't here. */
    searches: v.array(v.object({
      keyword: v.string(),
      position: v.union(v.number(), v.null()),
      before: v.union(v.number(), v.null()),
      volume: v.union(v.number(), v.null()),
      traffic: v.union(v.number(), v.null()),
    })),
    /** The newest check the searches' visits are from: known for it alone. */
    visitsDay: v.union(v.string(), v.null()),
    /** Each tracked website with a place on any of these searches: how many it had on page one at each step. */
    tracked: v.array(v.object({
      siteId: v.id("companyWebsites"),
      host: v.string(),
      steps: v.array(v.object({ day: v.string(), lastDay: v.string(), pageOne: v.number() })),
    })),
    /** The links still pointing at the page, and the websites they're from, from the copy of every link the website keeps. */
    links: v.object({ live: v.number(), websites: v.number(), preparing: v.boolean() }),
    /** Searches left out past `MAX_PAGE_SEARCHES`. */
    cut: v.union(v.number(), v.null()),
  }),
  handler: async (ctx, args) => await readPageChecks(ctx, args),
});

type Spot = { day: string; lastDay: string; position: number | null };

/** A search's checks in the dates, each step at its last check: its position with `page`, or null where it ranked with another. */
async function stepsOf(ctx: SiteReader, websiteId: Id<"websites">, place: number, keyword: string, page: string | null, args: { from: string; to: string; step: Step }) {
  const read = await pointsBetween(ctx, { websiteId, keyword, locationCode: place }, args.from, args.to);
  const bySteps = new Map<string, Spot>();
  for (const point of read) {
    if (point.kind !== "LIST") continue;
    const here = page === null || (point.url !== null && pagePath(point.url) === page);
    bySteps.set(bucketOf(point.day, args.step), { day: bucketOf(point.day, args.step), lastDay: point.day, position: here ? point.position : null });
  }
  return bySteps;
}

/** pageChecks's answer for the company the reader carries: the screen's, and a chat app's question's (`chatAppEyes/visibility.ts`). */
export async function readPageChecks(ctx: SiteReader, args: ObjectType<typeof pageChecksArgs>) {
  const site = await requireMySite(ctx, args.siteId);
  const page = args.page.slice(0, MAX_PATH);
  const websiteId = site.website._id;
  const place = site.place;

  // The page's searches now, lost ones among them, from the website's compact keyword copy; and those it had at the
  // check before that rank with another page today. The most searched are read, up to `MAX_PAGE_SEARCHES`.
  const [copy, before, linkCopy] = await Promise.all([
    readKeywordCopy(ctx, websiteId, place),
    ctx.db.query("siteKeywordRanks")
      .withIndex("by_site_previous_page", (q) => q.eq("websiteId", websiteId).eq("locationCode", place).eq("previousPage", page))
      .take(MAX_PAGE_SEARCHES),
    readListCopy(ctx, "links", linksCopyKey(websiteId), LINK_COPY_FIELDS),
  ]);
  type Candidate = { keyword: string; page: string; volume: number | null; traffic: number | null; day: string };
  const byKeyword = new Map<string, Candidate>();
  for (const row of copy?.rows ?? []) {
    if (row.page === page && !byKeyword.has(row.keyword)) byKeyword.set(row.keyword, { keyword: row.keyword, page: row.page, volume: row.volume, traffic: row.traffic, day: row.day });
  }
  for (const row of before) {
    if (!byKeyword.has(row.keyword)) byKeyword.set(row.keyword, { keyword: row.keyword, page: row.page, volume: row.volumeKnown ? row.volume : null, traffic: row.traffic ?? null, day: row.day });
  }
  const all = [...byKeyword.values()].sort((left, right) => (right.volume ?? -1) - (left.volume ?? -1) || left.keyword.localeCompare(right.keyword));
  const candidates = all.slice(0, MAX_PAGE_SEARCHES);

  const spots = new Map<string, Map<string, Spot>>();
  for (const row of candidates) spots.set(row.keyword, await stepsOf(ctx, websiteId, place, row.keyword, page, args));

  // Every step that holds a check, from any of the page's searches.
  const stepDays = new Map<string, string>();
  for (const bySteps of spots.values()) {
    for (const spot of bySteps.values()) if ((stepDays.get(spot.day) ?? "") < spot.lastDay) stepDays.set(spot.day, spot.lastDay);
  }
  const days = [...stepDays.keys()].sort();
  const steps = days.map((day) => {
    const positions = candidates.flatMap((row) => {
      const position = spots.get(row.keyword)?.get(day)?.position ?? null;
      return position === null ? [] : [position];
    });
    return {
      day,
      lastDay: stepDays.get(day) as string,
      ranking: positions.length,
      best: positions.length > 0 ? Math.min(...positions) : null,
      pageOne: positions.filter((position) => position <= PAGE_ONE).length,
    };
  });
  const first = days[0] ?? null;
  const last = days.at(-1) ?? null;
  const newestRankDay = candidates.reduce<string | null>((newest, row) => (newest === null || row.day > newest ? row.day : newest), null);
  const visitsDay = last !== null && stepDays.get(last) === newestRankDay ? newestRankDay : null;
  const searches = candidates.map((row) => ({
    keyword: row.keyword,
    position: last === null ? null : spots.get(row.keyword)?.get(last)?.position ?? null,
    before: first === null ? null : spots.get(row.keyword)?.get(first)?.position ?? null,
    volume: row.volume,
    // Visits are the newest check's alone: on other dates there's none to give.
    traffic: visitsDay !== null && row.page === page ? row.traffic ?? null : null,
  }));

  // Each tracked website's place on these same searches, where they're in its own list (its top 1,000), at each step.
  const tracked = [];
  const rankingAt = (keyword: string, day: string) => (spots.get(keyword)?.get(day)?.position ?? null) !== null;
  for (const rival of await myRivals(ctx, site)) {
    const copy = await readKeywordCopy(ctx, rival.website._id, place);
    if (!copy) continue;
    const held = copy.rows.filter((row) => byKeyword.has(row.keyword) && spots.has(row.keyword)).map((row) => row.keyword);
    if (held.length === 0) continue;
    const counts = new Map<string, { lastDay: string; pageOne: number }>();
    for (const keyword of held) {
      for (const spot of (await stepsOf(ctx, rival.website._id, place, keyword, null, args)).values()) {
        const entry = counts.get(spot.day) ?? { lastDay: spot.lastDay, pageOne: 0 };
        if (spot.lastDay > entry.lastDay) entry.lastDay = spot.lastDay;
        if (spot.position !== null && spot.position <= PAGE_ONE && rankingAt(keyword, spot.day)) entry.pageOne += 1;
        counts.set(spot.day, entry);
      }
    }
    const rivalSteps = days.filter((day) => counts.has(day)).map((day) => ({ day, lastDay: counts.get(day)!.lastDay, pageOne: counts.get(day)!.pageOne }));
    if (rivalSteps.some((step) => step.pageOne > 0)) tracked.push({ siteId: rival.hold._id, host: rival.website.displayHost, steps: rivalSteps });
  }

  // A lost link no longer points at the page. Every link the website keeps is in the copy; while it's being built
  // (`preparing`), none can be counted yet.
  const live = (linkCopy?.rows ?? []).filter(([, , , , pageTo, , status]) => pageTo === page && status !== "LOST");
  const linkingWebsites = new Set(live.map(([, domainFrom]) => domainFrom as string));
  return {
    steps,
    searches,
    visitsDay,
    tracked,
    links: { live: live.length, websites: linkingWebsites.size, preparing: linkCopy === null },
    cut: all.length > MAX_PAGE_SEARCHES ? all.length - MAX_PAGE_SEARCHES : null,
  };
}
