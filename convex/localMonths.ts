import type { Doc, Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { readListingActivity, readListingWeeks } from "./localListings";

/**
 * Visibility's Local pages month by month, for their 12-month charts (local-redo-plan-2026-12-01.md): where each
 * business ranked on Google Maps, what it posted and changed on its profile, and its rating and photos. Every figure is
 * read from what each run already saved: the map checks, kept 13 months (L4), each profile's activity, and its weekly
 * readings. A month with nothing read is null, never 0, so a chart leaves it empty.
 */

type Reader = { db: QueryCtx["db"] };

/** The local pack: the first three businesses Google Maps shows for a search. */
export const LOCAL_PACK = 3;

/** The last map check in each month, for one search from one map point. */
async function checksByMonth(ctx: Reader, point: string, keyword: string, months: readonly string[]): Promise<Map<string, Doc<"mapChecks">>> {
  const first = months[0];
  const byMonth = new Map<string, Doc<"mapChecks">>();
  if (!first) return byMonth;
  const checks = await ctx.db
    .query("mapChecks")
    .withIndex("by_point_keyword_day", (q) => q.eq("point", point).eq("keyword", keyword).gte("day", `${first}-01`))
    .collect();
  for (const check of checks.sort((left, right) => left.day.localeCompare(right.day))) byMonth.set(check.day.slice(0, 7), check);
  return byMonth;
}

export type MapMonth = { month: string; inPack: number | null; average: number | null };

/**
 * Each business's place on the map, month by month, over the searches an office is checked for: how many of them it
 * was in the local pack for, and its average local rank where it showed at all. A month with no check is null.
 */
export async function mapMonths(
  ctx: Reader,
  point: string,
  searches: readonly string[],
  listingIds: readonly Id<"listings">[],
  months: readonly string[],
): Promise<Map<Id<"listings">, MapMonth[]>> {
  const bySearch = await Promise.all(searches.map((keyword) => checksByMonth(ctx, point, keyword, months)));
  const result = new Map<Id<"listings">, MapMonth[]>();
  for (const listingId of listingIds) {
    result.set(listingId, months.map((month) => {
      const checks = bySearch.flatMap((byMonth) => (byMonth.has(month) ? [byMonth.get(month)!] : []));
      if (checks.length === 0) return { month, inPack: null, average: null };
      const places = checks.flatMap((check) => {
        const at = check.listingIds.indexOf(listingId);
        return at >= 0 ? [at + 1] : [];
      });
      return {
        month,
        inPack: places.filter((place) => place <= LOCAL_PACK).length,
        average: places.length > 0 ? Math.round((places.reduce((sum, place) => sum + place, 0) / places.length) * 10) / 10 : null,
      };
    }));
  }
  return result;
}

/**
 * Each business's local rank for one search, month by month: null where the month had no check or the business
 * wasn't among those read. A search's own page draws it, best rank at the top.
 */
export async function searchRankMonths(
  ctx: Reader,
  point: string,
  keyword: string,
  listingIds: readonly Id<"listings">[],
  months: readonly string[],
): Promise<Map<Id<"listings">, Array<{ month: string; rank: number | null }>>> {
  const byMonth = await checksByMonth(ctx, point, keyword, months);
  return new Map(listingIds.map((listingId) => [listingId, months.map((month) => {
    const check = byMonth.get(month);
    const at = check ? check.listingIds.indexOf(listingId) : -1;
    return { month, rank: at >= 0 ? at + 1 : null };
  })]));
}

const POSTED = new Set(["POST", "OFFER", "EVENT"]);

export type ActivityMonth = { month: string; posts: number | null; changes: number | null };

/**
 * A profile's posts and profile changes, month by month. Posts carry Google's own dates, so every month has a count.
 * Changes are seen as each reading is filed, so a month before the profile was first read is null.
 */
export async function activityMonths(ctx: Reader, listingId: Id<"listings">, months: readonly string[]): Promise<ActivityMonth[]> {
  const [lines, weeks] = await Promise.all([readListingActivity(ctx, listingId), readListingWeeks(ctx, listingId)]);
  const firstRead = weeks[0]?.day.slice(0, 7) ?? null;
  const posts = new Map<string, number>();
  const changes = new Map<string, number>();
  for (const line of lines) {
    if (line.kind === "QUESTION") continue;
    const into = POSTED.has(line.kind) ? posts : changes;
    into.set(line.day.slice(0, 7), (into.get(line.day.slice(0, 7)) ?? 0) + 1);
  }
  // A rating moving or photos added, seen between two weekly readings, is a change too (as Rival activity counted it).
  for (let at = 1; at < weeks.length; at += 1) {
    const [was, now] = [weeks[at - 1], weeks[at]];
    const moved = (was.rating !== undefined && now.rating !== undefined && was.rating !== now.rating)
      || (was.photos !== undefined && now.photos !== undefined && now.photos > was.photos);
    if (moved) changes.set(now.day.slice(0, 7), (changes.get(now.day.slice(0, 7)) ?? 0) + 1);
  }
  return months.map((month) => ({
    month,
    posts: posts.get(month) ?? 0,
    changes: firstRead !== null && month >= firstRead ? changes.get(month) ?? 0 : null,
  }));
}

export type ProfileMonth = { month: string; rating: number | null; photos: number | null };

/** A profile's rating and photos at the last reading in each month: null before it was first read. */
export async function profileMonths(ctx: Reader, listingId: Id<"listings">, months: readonly string[]): Promise<ProfileMonth[]> {
  const weeks = await readListingWeeks(ctx, listingId);
  const last = new Map<string, (typeof weeks)[number]>();
  for (const week of weeks) last.set(week.day.slice(0, 7), week);
  return months.map((month) => {
    const week = last.get(month);
    return { month, rating: week?.rating ?? null, photos: week?.photos ?? null };
  });
}
