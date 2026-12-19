import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalAction, internalMutation, internalQuery } from "./_generated/server";
import { forEachKeptPart } from "./searchConsoleKeptSums";
import { everyScopeHeld } from "./searchConsoleListsAt";
import { dayLineOf } from "./searchConsoleRollups";
import { listsSettled, listsSettleAt } from "./searchConsoleRunDays";
import { seenType } from "./searchConsoleSchema";
import { buildSeenDays } from "./searchConsoleSeenDays";
import { DAYS_KEPT, rowsOf } from "./utils/searchConsolePacks";

/**
 * New and lost's register brought back to the days Google has finished, once (Anthony's "A", 17 December 2026: "1
 * Agree"). From that day the nightly run notes a search or a page only from a day's finished lists (`listsSettled`).
 * This takes out what it had noted before from lists Google later changed: 9 of Ronins' 15,876 keywords on Last 3
 * months and 8 of More Handles' 48,580 had no impression on any day in 12 months ("knop door", new on 1 December and
 * lost on 15 December).
 *
 * For each website and home country, it reads the search-and-page lines kept from where they begin (`dayLineOf`), only
 * the days whose lists were fetched once Google had finished them, and sets each register entry by them:
 * - first shown inside the lines: its first and last day as the lines have them, or taken out when no finished day has
 *   it (a search Google showed on a day still settling is noted again once that day settles);
 * - first shown before the lines: its last day as the lines have it, when they have it at all.
 * Then it counts the register's days again whole (`buildSeenDays`). A day Google finished since the last nightly run
 * counts as not finished: the next run fetches it and notes it then (`listsDue`). A website with no finished day, or one
 * a nightly run has passed without fetching again, isn't being collected and is left whole, saying so.
 *
 * Nothing is asked of Google. Run by hand, counting first:
 * `npx convex run searchConsoleRegisterSettle:settleEverywhere '{"write":false}'`, then `'{"write":true}'`.
 */

/** Register entries read at a time: each is a key and two days. */
const ENTRIES_PER_READ = 2_000;
/** Entries changed or taken out in one call. */
const CHANGES_PER_CALL = 500;
/** Entries named in the report, for each scope, to check by hand against Search Console. */
const NAMED_IN_REPORT = 5;
/** Longer than a day: a day finished this long ago has had a nightly run (04:00 UK) pass since. */
const RUN_PASSED_MS = 30 * 60 * 60 * 1000;

type Kind = "query" | "page";
type Span = { first: string; last: string };
type Change = { key: string; first: string; last: string } | { key: string; drop: true };

const scopeArgs = { companyWebsiteId: v.id("companyWebsites"), country: v.optional(v.string()) };
const kindValidator = v.union(v.literal("query"), v.literal("page"));

/** One scope's lines: where they begin, and which of their days hold Google's finished lists. */
export const settledDays = internalQuery({
  args: { ...scopeArgs, newest: v.string(), now: v.number() },
  returns: v.object({ line: v.string(), settled: v.array(v.string()), dueAgain: v.array(v.string()) }),
  handler: async (ctx, args) => {
    const line = await dayLineOf(ctx.db, args.companyWebsiteId, args.country, args.newest);
    const days = await ctx.db
      .query("searchConsoleDays")
      .withIndex("by_hold_country_type_day", (q) => q
        .eq("companyWebsiteId", args.companyWebsiteId).eq("country", args.country).eq("searchType", "web").gte("day", line).lte("day", args.newest))
      .take(DAYS_KEPT + 1);
    const settled: string[] = [];
    const dueAgain: string[] = [];
    for (const day of days) {
      if (day.impressions === 0) continue;
      if (day.listsAt !== undefined && listsSettled(day.day, day.listsAt)) settled.push(day.day);
      // Finished at Google but not fetched again yet: the next nightly run fetches it.
      else if (args.now >= listsSettleAt(day.day)) dueAgain.push(day.day);
    }
    return { line, settled, dueAgain };
  },
});

/** A page of one kind's register, in key order. */
export const registerPage = internalQuery({
  args: { ...scopeArgs, kind: kindValidator, cursor: v.union(v.string(), v.null()) },
  returns: v.object({
    entries: v.array(v.object({ key: v.string(), firstDay: v.string(), lastDay: v.string() })),
    cursor: v.string(),
    done: v.boolean(),
  }),
  handler: async (ctx, args) => {
    const page = await ctx.db
      .query("searchConsoleSeen")
      .withIndex("by_hold_country_type_kind_key", (q) => q
        .eq("companyWebsiteId", args.companyWebsiteId).eq("country", args.country).eq("searchType", seenType("web")).eq("kind", args.kind))
      .paginate({ numItems: ENTRIES_PER_READ, cursor: args.cursor });
    return {
      entries: page.page.map((entry) => ({ key: entry.key, firstDay: entry.firstDay, lastDay: entry.lastDay })),
      cursor: page.continueCursor,
      done: page.isDone,
    };
  },
});

/** Entries set to their finished days, or taken out. The day counts are counted again whole afterwards. */
export const applyChanges = internalMutation({
  args: {
    ...scopeArgs,
    kind: kindValidator,
    changes: v.array(v.union(
      v.object({ key: v.string(), first: v.string(), last: v.string() }),
      v.object({ key: v.string(), drop: v.literal(true) }),
    )),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    for (const change of args.changes) {
      const held = await ctx.db
        .query("searchConsoleSeen")
        .withIndex("by_hold_country_type_kind_key", (q) => q
          .eq("companyWebsiteId", args.companyWebsiteId).eq("country", args.country).eq("searchType", seenType("web")).eq("kind", args.kind).eq("key", change.key))
        .unique();
      if (!held) continue;
      if ("drop" in change) await ctx.db.delete(held._id);
      else await ctx.db.patch(held._id, { firstDay: change.first, lastDay: change.last });
    }
    return null;
  },
});

/** What one entry becomes by the finished lines: unchanged (null), set to new days, or taken out. */
export function settledEntry(entry: { key: string; firstDay: string; lastDay: string }, seen: Span | undefined, line: string): Change | null {
  if (entry.firstDay >= line) {
    if (!seen) return { key: entry.key, drop: true };
    return seen.first === entry.firstDay && seen.last === entry.lastDay ? null : { key: entry.key, first: seen.first, last: seen.last };
  }
  // First shown before the lines begin: only its last day can be read from them, and only when they hold it.
  if (!seen || seen.last === entry.lastDay) return null;
  return { key: entry.key, first: entry.firstDay, last: seen.last };
}

type ScopeReport = {
  companyWebsiteId: Id<"companyWebsites">;
  country: string | null;
  line: string;
  settledDays: number;
  left: string | null;
  query: { read: number; dropped: number; waiting: number; moved: number; named: string[] };
  page: { read: number; dropped: number; waiting: number; moved: number; named: string[] };
};

/** `waiting`: of those taken out, the ones shown only on days still settling, noted again once each is finished. */
const kindReport = v.object({ read: v.number(), dropped: v.number(), waiting: v.number(), moved: v.number(), named: v.array(v.string()) });

export const settleEverywhere = internalAction({
  args: { write: v.boolean(), companyWebsiteId: v.optional(v.id("companyWebsites")) },
  returns: v.array(v.object({
    companyWebsiteId: v.id("companyWebsites"),
    country: v.union(v.string(), v.null()),
    line: v.string(),
    settledDays: v.number(),
    left: v.union(v.string(), v.null()),
    query: kindReport,
    page: kindReport,
  })),
  handler: async (ctx, args): Promise<ScopeReport[]> => {
    const now = Date.now();
    const scopes: Array<{ companyWebsiteId: Id<"companyWebsites">; country?: string; newestDay: string }> = await everyScopeHeld(ctx);
    const reports: ScopeReport[] = [];
    for (const scope of scopes) {
      if (args.companyWebsiteId && scope.companyWebsiteId !== args.companyWebsiteId) continue;
      const country = scope.country;
      const where = { companyWebsiteId: scope.companyWebsiteId, ...(country === undefined ? {} : { country }) };
      const days: { line: string; settled: string[]; dueAgain: string[] } = await ctx.runQuery(internal.searchConsoleRegisterSettle.settledDays, { ...where, newest: scope.newestDay, now });
      const report: ScopeReport = {
        companyWebsiteId: scope.companyWebsiteId,
        country: country ?? null,
        line: days.line,
        settledDays: days.settled.length,
        left: null,
        query: { read: 0, dropped: 0, waiting: 0, moved: 0, named: [] },
        page: { read: 0, dropped: 0, waiting: 0, moved: 0, named: [] },
      };
      reports.push(report);
      // No finished day held: nothing to set the register by, so it's left whole (a website not collected since lists
      // were timed, such as one switched off before 16 December 2026).
      if (days.settled.length === 0) {
        report.left = "no finished days held";
        continue;
      }
      // A finished day a nightly run has passed without fetching again: the website isn't being collected, so a search
      // seen only that day would never be noted again. A day finished since the last run is fetched by the next one.
      const stuck = days.dueAgain.filter((day) => now - listsSettleAt(day) > RUN_PASSED_MS);
      if (stuck.length > 0) {
        report.left = `${stuck.length} finished days not fetched again, from ${stuck[0]}`;
        continue;
      }
      // Each search's and page's first and last finished day in the lines.
      const settled = new Set(days.settled);
      const newestSettled = days.settled[days.settled.length - 1];
      const seen: Record<Kind, Map<string, Span>> = { query: new Map(), page: new Map() };
      const note = (into: Map<string, Span>, key: string, day: string) => {
        const was = into.get(key);
        if (!was) into.set(key, { first: day, last: day });
        else {
          if (day < was.first) was.first = day;
          if (day > was.last) was.last = day;
        }
      };
      await forEachKeptPart(ctx, scope.companyWebsiteId, country, "web", "pair", scope.newestDay, (part) => {
        if (!settled.has(part.start)) return;
        for (const row of rowsOf(part.packed)) {
          note(seen.query, row.key, part.start);
          if (row.page) note(seen.page, row.page, part.start);
        }
      }, { from: days.line, to: scope.newestDay });
      for (const kind of ["query", "page"] as const) {
        const changes: Change[] = [];
        for (let cursor: string | null = null; ;) {
          const page: { entries: Array<{ key: string; firstDay: string; lastDay: string }>; cursor: string; done: boolean } = await ctx.runQuery(
            internal.searchConsoleRegisterSettle.registerPage, { ...where, kind, cursor },
          );
          report[kind].read += page.entries.length;
          for (const entry of page.entries) {
            const change = settledEntry(entry, seen[kind].get(entry.key), days.line);
            if (!change) continue;
            changes.push(change);
            if ("drop" in change) {
              report[kind].dropped += 1;
              if (entry.firstDay > newestSettled) report[kind].waiting += 1;
              else if (report[kind].named.length < NAMED_IN_REPORT) report[kind].named.push(`${entry.key} (${entry.firstDay} to ${entry.lastDay})`);
            } else {
              report[kind].moved += 1;
              if (report[kind].named.length < NAMED_IN_REPORT) report[kind].named.push(`moved: ${entry.key} (${entry.firstDay} to ${entry.lastDay} → ${change.first} to ${change.last})`);
            }
          }
          if (page.done) break;
          cursor = page.cursor;
        }
        if (!args.write) continue;
        for (let start = 0; start < changes.length; start += CHANGES_PER_CALL) {
          await ctx.runMutation(internal.searchConsoleRegisterSettle.applyChanges, { ...where, kind, changes: changes.slice(start, start + CHANGES_PER_CALL) });
        }
      }
      if (args.write) await buildSeenDays(ctx, { companyWebsiteId: scope.companyWebsiteId, country, searchType: "web" }, Date.now());
    }
    return reports;
  },
});
