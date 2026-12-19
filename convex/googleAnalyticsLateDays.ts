import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalQuery, type ActionCtx } from "./_generated/server";
import { DAYS_PER_STEP, ask, collectDays, type CollectTarget, type Session, type StepResult } from "./googleAnalyticsCollect";
import { dayOf, unpackPart, type PackedPart } from "./googleAnalyticsLists";
import { collectPageDays } from "./googleAnalyticsPageSeries";
import { connectionOf } from "./googleAnalyticsRows";
import type { GoogleFailure } from "./googleApi";
import { shiftDay } from "./searchConsoleDays";
import { ANALYTICS_DAYS_KEPT, historyFloors } from "./utils/analyticsHistory";

/**
 * Days Google sent late. A run asks for the newest days again while they settle (`REFETCH_DAYS`), and a day Google still has
 * nothing for by then is kept as a day with no visits. One shop's 12 November 2026 was kept so for good: Google sent no rows
 * for it on the 13th, 14th and 15th, and had 993 visits for it later (18 December 2026).
 *
 * So each run asks Google for the visits of every day held with none, in one ask however many there are and only while there
 * are some, and collects again the days it has visits for now. A day that really had nobody stays as it is.
 */

/** Days in a row, from the first to the last. */
export type DaySpan = { from: string; to: string };

/** Days as spans of days in a row, oldest first, each no longer than `most`. */
export function spansOf(days: readonly string[], most: number = DAYS_PER_STEP): DaySpan[] {
  const out: DaySpan[] = [];
  for (const day of [...days].sort()) {
    const last = out.at(-1);
    if (last && shiftDay(last.to, 1) === day && shiftDay(last.from, most) > day) last.to = day;
    else out.push({ from: day, to: day });
  }
  return out;
}

/** The days held with no visits before `before`, the first of the days a run asks for anyway, as far back as days are kept. */
export const blankDays = internalQuery({
  args: { companyWebsiteId: v.id("companyWebsites"), before: v.string() },
  returns: v.array(v.string()),
  handler: async (ctx, args) => {
    const newest = (await connectionOf(ctx, args.companyWebsiteId))?.newestDay;
    if (!newest) return [];
    const days = await ctx.db
      .query("googleAnalyticsDays")
      .withIndex("by_hold_list_device_day", (q) => q.eq("companyWebsiteId", args.companyWebsiteId).eq("list", "total").eq("device", "").gte("day", historyFloors(newest).day).lt("day", args.before))
      .take(ANALYTICS_DAYS_KEPT);
    return days.filter((day) => (unpackPart(day as PackedPart)[0]?.visits ?? 0) === 0).map((day) => day.day);
  },
});

/** The days held with no visits that Google has visits for now. Nothing is asked where every day held has some. */
export async function lateDays(ctx: ActionCtx, session: Session, target: CollectTarget, before: string): Promise<{ ok: true; spans: DaySpan[] } | GoogleFailure> {
  const blank: string[] = await ctx.runQuery(internal.googleAnalyticsLateDays.blankDays, { companyWebsiteId: target.companyWebsiteId, before });
  if (blank.length === 0) return { ok: true, spans: [] };
  const answer = await ask(session, target.property!, {
    startDate: blank[0], endDate: blank[blank.length - 1], dimensions: ["date"], metrics: ["sessions"], hostNames: target.addresses, countries: [target.country],
  });
  if (!answer.ok) return answer;
  const visited = new Set(answer.rows.filter((row) => (row.values[0] ?? 0) > 0).map((row) => dayOf(row.keys[0] ?? "")));
  return { ok: true, spans: spansOf(blank.filter((day) => visited.has(day))) };
}

/** Late days collected again as a run collects any day: every list and each page, for the main home country and each other that holds them. */
export async function collectLateDays(ctx: ActionCtx, session: Session, connectionId: Id<"googleAnalyticsConnections">, target: CollectTarget, span: DaySpan): Promise<StepResult> {
  let rows = 0;
  const others = target.countryHistory.filter((one) => target.others.includes(one.country) && one.oldestDay !== undefined && one.oldestDay <= span.from && one.newestDay !== undefined && one.newestDay >= span.to);
  for (const { country, pagesHeld } of [{ country: undefined, pagesHeld: target.pagesHeld }, ...others]) {
    const days = await collectDays(ctx, session, connectionId, target, span, undefined, country);
    if (!days.ok) return days;
    rows += days.rows;
    if (!pagesHeld) continue;
    const pages = await collectPageDays(ctx, session, connectionId, target, span, country);
    if (!pages.ok) return pages;
    rows += pages.rows;
  }
  return { ok: true, rows, requests: session.requests };
}
