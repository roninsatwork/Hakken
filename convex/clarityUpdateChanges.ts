import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { moduleQuery } from "./tenantFunctions";
import { MENU_FEATURES } from "./utils/coreModules";
import { requireMySite } from "./siteAccess";
import { checkedRange } from "./searchConsoleReads";
import { CLARITY_DAYS_KEPT, readPageRows } from "./clarity";
import { changesIn, spanKeyOf, spansToSave } from "./updateChanges";
import { SCROLL_STEP, sumTotals, type ClarityTotals, type ClarityTotalsRow } from "./utils/clarityRows";
import { unpackTotals } from "./utils/clarityPacks";
import { shiftDay } from "./utils/insightFacts";
import { daysIn, updateChangeValidator, type Days, type Parts } from "./utils/updateChanges";

/**
 * Microsoft Clarity's charts while a Google update ran, and on the days each is set against
 * (google-update-lengths-plan-2026-12-19.md). A day's figures are kept 180 days and Clarity gives only its last three, so each
 * finished update's two totals are built as a period's are (`buildSpan`, span UPDATE), every page on every device, before
 * their days go. Asks Clarity nothing.
 */

type HoldId = Id<"companyWebsites">;
type Reader = { db: QueryCtx["db"] };

/** Pages one chart draws at most: its ticked pages, and the whole website beside them. */
const MOST_PAGES = 10;

/** The totals still to build for a website's finished updates, booked one at a time as its periods are. */
export async function buildUpdateSpans(ctx: MutationCtx, holdId: HoldId, newest: string): Promise<void> {
  const floor = shiftDay(newest, -(CLARITY_DAYS_KEPT - 1));
  // A day kept is never asked for again, so an update is settled the day after it finishes.
  for (const days of await spansToSave(ctx, newest, 1)) {
    if (days.from < floor || (await recordOf(ctx, holdId, "UPDATE", spanKeyOf(days)))) continue;
    await ctx.scheduler.runAfter(0, internal.clarity.buildSpan, { holdId, span: "UPDATE", key: spanKeyOf(days), from: days.from, to: days.to });
  }
}

/** A day's or an update's first part: the website's own figures, and how many days it holds. */
async function recordOf(ctx: Reader, holdId: HoldId, span: "DAY" | "UPDATE", key: string) {
  return await ctx.db
    .query("clarityFigures")
    .withIndex("by_hold_span_part", (q) => q.eq("companyWebsiteId", holdId).eq("span", span).eq("part", 0).eq("key", key))
    .filter((q) => q.eq(q.field("kind"), undefined))
    .first();
}

const partsOf = (line: string, totals: ClarityTotals): Parts => ({ [`${line}:visits`]: totals.visits, [`${line}:read`]: totals.scrollSum / SCROLL_STEP, [`${line}:errors`]: totals.errors });

/** The website's and some pages' figures over a span, from its days or its saved total; null where a day is missing from both. */
async function claritySpan(ctx: Reader, holdId: HoldId, newest: string, pages: readonly string[], device: string | undefined, days: Days): Promise<Parts | null> {
  const key = spanKeyOf(days);
  const saved = await recordOf(ctx, holdId, "UPDATE", key);
  const own = (rows: readonly ClarityTotalsRow[]) => rows.filter((row) => !device || row.device === device);
  const read: Array<{ span: "DAY" | "UPDATE"; key: string; site: ClarityTotalsRow[] }> = [];
  if (saved) {
    // A morning Clarity gave nothing for: a total with a day missing would read as a fall.
    if (saved.days < daysIn(days)) return null;
    read.push({ span: "UPDATE", key, site: unpackTotals(saved.site) });
  } else {
    if (days.from < shiftDay(newest, -(CLARITY_DAYS_KEPT - 1))) return null;
    for (let day = days.from; day <= days.to; day = shiftDay(day, 1)) {
      const record = await recordOf(ctx, holdId, "DAY", day);
      if (!record) return null;
      read.push({ span: "DAY", key: day, site: unpackTotals(record.site) });
    }
  }
  const parts = partsOf("website", sumTotals(read.flatMap((one) => own(one.site))));
  for (const [at, page] of pages.entries()) {
    const rows: ClarityTotalsRow[] = [];
    for (const one of read) rows.push(...own(await readPageRows(ctx, holdId, one.span, undefined, one.key, page)));
    Object.assign(parts, partsOf(String(at), sumTotals(rows)));
  }
  return parts;
}

/** The whole website ("website:visits") and the pages a chart draws ("0:read"), during each update in its dates and before it. */
export const clarityUpdates = moduleQuery({
  module: MENU_FEATURES.clarity,
  args: { siteId: v.id("companyWebsites"), device: v.optional(v.string()), pages: v.array(v.string()), from: v.string(), to: v.string() },
  returns: v.array(updateChangeValidator),
  handler: async (ctx, args) => {
    checkedRange(args.from, args.to);
    const holdId = (await requireMySite(ctx, args.siteId)).hold._id;
    const connection = await ctx.db.query("clarityConnections").withIndex("by_hold", (q) => q.eq("companyWebsiteId", holdId)).first();
    const newest = connection?.newestDay;
    return await changesIn(ctx, args, newest, async (days) => await claritySpan(ctx, holdId, newest!, args.pages.slice(0, MOST_PAGES), args.device || undefined, days));
  },
});
