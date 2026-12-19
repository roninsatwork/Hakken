import { v } from "convex/values";

import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalAction, internalMutation, internalQuery, type ActionCtx } from "./_generated/server";
import { LISTS_OF } from "./searchConsoleApi";
import { shiftDay } from "./searchConsoleDays";
import { COLLECTED_SEARCH_TYPES } from "./searchConsoleSchema";
import { listsDue } from "./searchConsoleRunDays";
import { appError } from "./utils/appError";
import { DAYS_KEPT, firstDayKept } from "./utils/searchConsolePacks";

/**
 * When each kept day's lists were fetched (`searchConsoleDays.listsAt`), noted once for the days held before the
 * nightly run began noting it (data audit, 16 December 2026). Read from the day's lines themselves: the first part of
 * each list its kind keeps, and the earliest of their fetches, since a list fetched on its own later (the searches'
 * own lines, kept from 21 November 2026) doesn't make the day's other lists whole. A day with no lines is left: its
 * lists are fetched as missing (`linesMissingFrom`), or Google showed it nothing. The nightly run then fetches again only
 * the days whose lists came in before Google had finished them (`searchConsoleRunDays.ts:listsDue`).
 */

/** Days noted per call: each reads up to six lists' first parts for each kind shown, about 25 KB each. */
const DAYS_PER_CALL = 3;

const scopeArgs = { companyWebsiteId: v.id("companyWebsites"), country: v.optional(v.string()) };

type Scope = { companyWebsiteId: Id<"companyWebsites">; country?: string; newestDay: string };

/** One scope's days from `from` to `to`: each noted with the earliest fetch among its lists. */
export const noteListsAt = internalMutation({
  args: { ...scopeArgs, from: v.string(), to: v.string() },
  returns: v.number(),
  handler: async (ctx, args) => {
    // At most a call's days, so each read takes a fixed number of records.
    if (args.to > shiftDay(args.from, DAYS_PER_CALL - 1)) throw appError("INVALID_INPUT", `noteListsAt notes ${DAYS_PER_CALL} days a call at most.`);
    let noted = 0;
    const days = [];
    for (const searchType of COLLECTED_SEARCH_TYPES) {
      days.push(...await ctx.db
        .query("searchConsoleDays")
        .withIndex("by_hold_country_type_day", (q) => q
          .eq("companyWebsiteId", args.companyWebsiteId).eq("country", args.country).eq("searchType", searchType).gte("day", args.from).lte("day", args.to))
        .take(DAYS_PER_CALL));
    }
    for (const day of days) {
      if (day.listsAt !== undefined) continue;
      const lists = LISTS_OF[day.searchType].filter((list) => args.country === undefined || list !== "country");
      let earliest: number | null = null;
      for (const list of lists) {
        const first = await ctx.db
          .query("searchConsoleLists")
          .withIndex("by_hold_country_type_list_grain_start", (q) => q
            .eq("companyWebsiteId", args.companyWebsiteId).eq("country", args.country).eq("searchType", day.searchType).eq("list", list).eq("grain", "DAY").eq("start", day.day).eq("part", 0))
          .first();
        // A list Google had no rows for that day keeps no record (`linesHeldFrom`).
        if (first) earliest = earliest === null ? first.fetchedAt : Math.min(earliest, first.fetchedAt);
      }
      if (earliest === null) continue;
      await ctx.db.patch(day._id, { listsAt: earliest });
      noted += 1;
    }
    return noted;
  },
});

/**
 * The scopes with days held of the connections given: the main country's, and each country kept ready's. The connections
 * come from the shared read of every connection whose figures are kept (`searchConsoleSync.connectionsWithFigures`),
 * so no other read of the table goes round a hold (`websiteTenancyGuard.test.ts`).
 */
export const scopesHeld = internalQuery({
  args: { connectionIds: v.array(v.id("searchConsoleConnections")) },
  returns: v.array(v.object({ ...scopeArgs, newestDay: v.string() })),
  handler: async (ctx, args) => {
    const out: Scope[] = [];
    for (const connectionId of args.connectionIds) {
      const connection = await ctx.db.get(connectionId);
      if (!connection) continue;
      if (connection.newestDay) out.push({ companyWebsiteId: connection.companyWebsiteId, newestDay: connection.newestDay });
      for (const held of connection.countriesHeld ?? []) out.push({ companyWebsiteId: connection.companyWebsiteId, country: held.country, newestDay: held.newestDay });
    }
    return out;
  },
});

/** Every scope with days held, for the one-off runs by hand: each connection whose figures are kept, then its scopes. */
export async function everyScopeHeld(ctx: ActionCtx): Promise<Scope[]> {
  const connections = await ctx.runQuery(internal.searchConsoleSync.connectionsWithFigures, {});
  return await ctx.runQuery(internal.searchConsoleListsAt.scopesHeld, { connectionIds: connections.map((connection) => connection.connectionId) });
}

/** Notes every scope's 90 days kept, a few days a call. Run once by hand: `npx convex run searchConsoleListsAt:noteEverywhere`. */
export const noteEverywhere = internalAction({
  args: {},
  returns: v.object({ scopes: v.number(), noted: v.number() }),
  handler: async (ctx): Promise<{ scopes: number; noted: number }> => {
    const scopes: Scope[] = await everyScopeHeld(ctx);
    let noted = 0;
    for (const scope of scopes) {
      for (let from = firstDayKept(scope.newestDay); from <= scope.newestDay; from = shiftDay(from, DAYS_PER_CALL)) {
        const to = shiftDay(from, DAYS_PER_CALL - 1);
        const count: number = await ctx.runMutation(internal.searchConsoleListsAt.noteListsAt, {
          companyWebsiteId: scope.companyWebsiteId,
          ...(scope.country === undefined ? {} : { country: scope.country }),
          from,
          to: to < scope.newestDay ? to : scope.newestDay,
        });
        noted += count;
      }
    }
    return { scopes: scopes.length, noted };
  },
});

/**
 * The days of one scope's 90 kept whose lists the next nightly run fetches again (`listsDue`), by kind of result: read
 * to say what a run will ask of Google before it starts.
 */
export const listsDueDays = internalQuery({
  args: { ...scopeArgs, newestDay: v.string(), now: v.number() },
  returns: v.array(v.object({ searchType: v.string(), day: v.string() })),
  handler: async (ctx, args) => {
    const out: { searchType: string; day: string }[] = [];
    for (const searchType of COLLECTED_SEARCH_TYPES) {
      const days = await ctx.db
        .query("searchConsoleDays")
        .withIndex("by_hold_country_type_day", (q) => q
          .eq("companyWebsiteId", args.companyWebsiteId).eq("country", args.country).eq("searchType", searchType)
          .gte("day", firstDayKept(args.newestDay)).lte("day", args.newestDay))
        .take(DAYS_KEPT);
      for (const day of days) if (day.impressions > 0 && listsDue(day.day, day.listsAt, args.now)) out.push({ searchType, day: day.day });
    }
    return out;
  },
});
