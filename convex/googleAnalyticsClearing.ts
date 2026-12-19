import type { MutationCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";

/**
 * A website's Google Analytics figures cleared a batch at a time, for
 * `googleAnalyticsCollect.clearFigures` (another property chosen, or another
 * main country) and `purgeFigures` (a website the company no longer holds).
 * Moved out of `googleAnalyticsCollect.ts` on 2026-12-02, when clearing what
 * Google said is left (`googleAnalyticsQuotaSeen`) took that file past the
 * thousand lines a backend module may have (`src/module-size-drift.test.ts`).
 */

/**
 * Parts of a ready-made list removed a call: each up to 2,000 rows, a few hundred KB, read to be deleted — twelve
 * stay well inside a call's 16 MB (collection-reliability-plan.md, RR3; 64 and 64 more passed it on a big website).
 */
export const PARTS_PER_DELETE = 12;

/** Records removed a call when a website's figures go. */
const CLEAR_PER_CALL = 200;

/** Some of a website's figures gone — its days, ready-made lists, live lists and page titles; true when none is left. */
export async function clearSome(ctx: MutationCtx, companyWebsiteId: Id<"companyWebsites">): Promise<boolean> {
  let done = true;
  const days = await ctx.db.query("googleAnalyticsDays").withIndex("by_hold_list_day_device", (q) => q.eq("companyWebsiteId", companyWebsiteId)).take(CLEAR_PER_CALL);
  const periods = await ctx.db.query("googleAnalyticsPeriods").withIndex("by_hold_key_slot_part", (q) => q.eq("companyWebsiteId", companyWebsiteId)).take(PARTS_PER_DELETE);
  const slots = await ctx.db.query("googleAnalyticsPeriodSlots").withIndex("by_hold_key", (q) => q.eq("companyWebsiteId", companyWebsiteId)).take(CLEAR_PER_CALL);
  const live = await ctx.db.query("googleAnalyticsLive").withIndex("by_hold_ask_part", (q) => q.eq("companyWebsiteId", companyWebsiteId)).take(CLEAR_PER_CALL);
  const titles = await ctx.db.query("googleAnalyticsTitles").withIndex("by_hold_page", (q) => q.eq("companyWebsiteId", companyWebsiteId)).take(CLEAR_PER_CALL);
  // The channels' weeks and months, and each page over time (ga-stored-figures-plan.md SF2, SF5).
  const history = await ctx.db.query("googleAnalyticsHistory").withIndex("by_hold_grain_start", (q) => q.eq("companyWebsiteId", companyWebsiteId)).take(CLEAR_PER_CALL);
  const updateSpans = await ctx.db.query("googleAnalyticsUpdateSpans").withIndex("by_hold_to", (q) => q.eq("companyWebsiteId", companyWebsiteId)).take(PARTS_PER_DELETE);
  const pageSeries = await ctx.db.query("googleAnalyticsPageSeries").withIndex("by_hold_last", (q) => q.eq("companyWebsiteId", companyWebsiteId)).take(CLEAR_PER_CALL);
  // What Google said is left: the last property's, never the next one's (SF18).
  const quotaSeen = await ctx.db.query("googleAnalyticsQuotaSeen").withIndex("by_hold", (q) => q.eq("companyWebsiteId", companyWebsiteId)).take(CLEAR_PER_CALL);
  for (const row of [...days, ...periods, ...slots, ...live, ...titles, ...history, ...updateSpans, ...pageSeries, ...quotaSeen]) await ctx.db.delete(row._id);
  if (days.length === CLEAR_PER_CALL || periods.length === PARTS_PER_DELETE || slots.length === CLEAR_PER_CALL || live.length === CLEAR_PER_CALL
    || titles.length === CLEAR_PER_CALL || history.length === CLEAR_PER_CALL || pageSeries.length === CLEAR_PER_CALL || updateSpans.length === PARTS_PER_DELETE) done = false;
  return done;
}
