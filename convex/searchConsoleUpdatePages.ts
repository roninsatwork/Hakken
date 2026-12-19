import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalMutation, internalQuery, type ActionCtx, type MutationCtx } from "./_generated/server";
import { decodePages } from "./holdPageRefs";
import type { ListStream } from "./searchConsoleKeptSums";
import { spanKey } from "./searchConsoleKeptSums";
import { pagePartsOf, weekFromLines } from "./searchConsoleReportWeeks";
import { pagePartValidator } from "./searchConsoleSchema";
import { spanKeyOf, spansToSave } from "./updateChanges";
import { HISTORY_REACH_DAYS } from "./utils/analyticsHistory";
import { unpackNumbers } from "./utils/searchConsolePacks";
import { shiftDay } from "./utils/insightFacts";
import type { Days } from "./utils/updateChanges";

/**
 * Every page's web clicks, impressions and place while a finished Google update ran, and on the days it's set against, every
 * country (google-update-lengths-plan-2026-12-19.md): Insights → Pages and the SEO Report draw a page past the 90 days its
 * lines are kept. Added up by the nightly build from the page lines it's reading anyway, as the report's weeks are
 * (`searchConsoleReportWeeks.ts`), once for each span, before those lines go. Kept two years. Nothing is asked of Google.
 */

/** Records read or removed at a time: each up to 2,000 pages. */
const PARTS_READ = 64;
/** Page records cleared on one call: each up to 2,000 pages, beside everything else the call clears. */
const CLEARED_PER_CALL = 8;
/** Days after an update's last before Google's lists for it are finished. */
const SETTLE_DAYS = 4;

/** The spans the night's build still has to add up: those not saved whose every day is inside the lines. */
export const pageSpansDue = internalQuery({
  args: { companyWebsiteId: v.id("companyWebsites"), newest: v.string(), dayLine: v.string() },
  returns: v.array(v.object({ from: v.string(), to: v.string() })),
  handler: async (ctx, args) => {
    const due: Days[] = [];
    for (const days of await spansToSave(ctx, args.newest, SETTLE_DAYS)) {
      if (days.from < args.dayLine) continue;
      const held = await ctx.db.query("searchConsoleUpdatePages").withIndex("by_hold_span", (q) => q.eq("companyWebsiteId", args.companyWebsiteId).eq("span", spanKeyOf(days))).first();
      if (!held) due.push(days);
    }
    return due;
  },
});

export const writePageSpan = internalMutation({
  args: { companyWebsiteId: v.id("companyWebsites"), span: v.object({ from: v.string(), to: v.string() }), fromPart: v.number(), parts: v.array(pagePartValidator) },
  returns: v.null(),
  handler: async (ctx, args) => {
    // Written again from the start, it takes the place of what a run stopped part way left.
    if (args.fromPart === 0) {
      const left = await ctx.db.query("searchConsoleUpdatePages").withIndex("by_hold_span", (q) => q.eq("companyWebsiteId", args.companyWebsiteId).eq("span", spanKeyOf(args.span))).take(PARTS_READ);
      for (const record of left) await ctx.db.delete(record._id);
    }
    for (const [at, part] of args.parts.entries()) {
      await ctx.db.insert("searchConsoleUpdatePages", { companyWebsiteId: args.companyWebsiteId, span: spanKeyOf(args.span), to: args.span.to, part: args.fromPart + at, ...part });
    }
    const old = await ctx.db.query("searchConsoleUpdatePages").withIndex("by_hold_to", (q) => q.eq("companyWebsiteId", args.companyWebsiteId).lt("to", shiftDay(args.span.to, -HISTORY_REACH_DAYS))).take(PARTS_READ);
    for (const record of old) await ctx.db.delete(record._id);
    return null;
  },
});

/** One span's pages, a few records a write. */
export async function savePageSpan(ctx: ActionCtx, companyWebsiteId: Id<"companyWebsites">, span: Days, rows: Parameters<typeof pagePartsOf>[2]): Promise<void> {
  const parts = await pagePartsOf(ctx, companyWebsiteId, rows);
  for (let at = 0; at < parts.length; at += 8) {
    await ctx.runMutation(internal.searchConsoleUpdatePages.writePageSpan, { companyWebsiteId, span, fromPart: at, parts: parts.slice(at, at + 8) });
  }
}

/** The nightly build's part: each span due, written from the page list's stream. */
export async function savePageSpans(ctx: ActionCtx, build: { companyWebsiteId: Id<"companyWebsites">; dayLine: string; listed: ListStream; spans: readonly Days[] }): Promise<void> {
  for (const span of build.spans) {
    if (!weekFromLines(span, build.dayLine, build.listed.daysRead)) continue;
    await savePageSpan(ctx, build.companyWebsiteId, span, build.listed.sums.get(spanKey(span))?.rows() ?? []);
  }
}

/** Some pages' saved figures over a span, by address; null when the span wasn't saved. A page not in it wasn't shown then. */
export const pageSpanRows = internalQuery({
  args: { companyWebsiteId: v.id("companyWebsites"), span: v.object({ from: v.string(), to: v.string() }), pages: v.array(v.string()) },
  returns: v.union(v.null(), v.array(v.object({ page: v.string(), clicks: v.number(), impressions: v.number() }))),
  handler: async (ctx, args) => {
    const wanted = new Set(args.pages);
    const rows: Array<{ page: string; clicks: number; impressions: number }> = [];
    const parts = await ctx.db.query("searchConsoleUpdatePages").withIndex("by_hold_span", (q) => q.eq("companyWebsiteId", args.companyWebsiteId).eq("span", spanKeyOf(args.span))).take(PARTS_READ);
    for (const part of parts) {
      const pages = await decodePages(ctx, args.companyWebsiteId, part.pages);
      const [clicks, impressions] = [unpackNumbers(part.clicks), unpackNumbers(part.impressions)];
      pages.forEach((page, at) => {
        if (wanted.has(page)) rows.push({ page, clicks: clicks[at] ?? 0, impressions: impressions[at] ?? 0 });
      });
    }
    return parts.length === 0 ? null : rows;
  },
});

/** Some of a website's saved update totals gone, the charts' and the pages', as its figures are cleared; true once none are left. */
export async function clearUpdateTotals(ctx: MutationCtx, companyWebsiteId: Id<"companyWebsites">): Promise<boolean> {
  const charts = await ctx.db.query("searchConsoleUpdateSpans").withIndex("by_hold_to", (q) => q.eq("companyWebsiteId", companyWebsiteId)).take(PARTS_READ);
  const pages = await ctx.db.query("searchConsoleUpdatePages").withIndex("by_hold_to", (q) => q.eq("companyWebsiteId", companyWebsiteId)).take(CLEARED_PER_CALL);
  for (const record of [...charts, ...pages]) await ctx.db.delete(record._id);
  return charts.length < PARTS_READ && pages.length < CLEARED_PER_CALL;
}
