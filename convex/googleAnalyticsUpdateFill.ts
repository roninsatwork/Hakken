import { v, type ObjectType } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, internalQuery, type ActionCtx, type MutationCtx, type QueryCtx } from "./_generated/server";
import { memoryNow } from "./utils/stepMemory";
import { askList, countryIdOf, dayFactsOf, failed, openSession } from "./googleAnalyticsCollect";
import { beginFillStep, fillStops, type FillArgs, type FillOutcome } from "./googleAnalyticsHistory";
import { askedAs, foldByKind } from "./googleAnalyticsLandingKinds";
import { EVERY_DEVICE, channelKey, groupKeys, packList, splitChannelKey, type ListRow } from "./googleAnalyticsLists";
import { numberPages } from "./googleAnalyticsPageNumbers";
import { writeBatches } from "./googleAnalyticsPageSeries";
import { PAGE_SERIES_LISTS, analyticsPackedRows, dayFactListValidator, pageSeriesListValidator, type DayFactList } from "./googleAnalyticsSchema";
import { pageKindsFrom } from "./utils/pageKinds";
import { spanKeyOf, spansToAsk } from "./updateChanges";
import { dayDevice, historyFloors } from "./utils/analyticsHistory";
import type { Days } from "./utils/updateChanges";

/**
 * The Google updates from before a website's days were held, asked of Google Analytics in the overnight run
 * (google-update-lengths-plan-2026-12-19.md, step 5b; Anthony, 19 December 2026: "can these be added to the overnight
 * download", then "Yes, add it"). After the night's figures are in, two updates a night for each home country, the newest
 * first: each one's two totals, for every list the charts draw. An update saved is never asked for again, so once they're
 * in this asks nothing. A website connected later gets its own the same way, over its first few nights.
 *
 * A watched step like the two-year fills (`googleAnalyticsHistory.ts`), in the same allowance: a fifth is kept back, an hour
 * that's spent is waited for inside the night, and what's left is for the next night. What it writes is what the nightly
 * save writes (`googleAnalyticsUpdateSpans.ts`), read the same way.
 */

/** The days Google may still change, as the nightly save has it. */
const SETTLE_DAYS = 2;
/** Parts of one total at most: 2,000 rows each, as the nightly save reads them. */
const MOST_PARTS = 50;

const spanValidator = v.object({ from: v.string(), to: v.string() });

/** How an update's pages are noted as saved, for the main home country or another (`pageSpansSaved`). */
export const savedMark = (span: string, country = "") => (country ? `${country}|${span}` : span);

/** Tonight's past updates for one home country: those whose days are older than the days held, and never saved. */
export async function pastSpansDue(ctx: { db: QueryCtx["db"] }, connection: Doc<"googleAnalyticsConnections">, newest: string, country: string): Promise<Days[]> {
  const floor = historyFloors(newest).day;
  return await spansToAsk(ctx, newest, SETTLE_DAYS, async (days) => {
    if (days.from >= floor || connection.pageSpansSaved?.includes(savedMark(spanKeyOf(days), country))) return "held";
    // Another home country's, saved from its days while they were held, has its own records and no mark.
    return country === "" || (await heldFor(ctx, connection.companyWebsiteId, "page", dayDevice(EVERY_DEVICE, country), days)) === null ? "ask" : "held";
  });
}

async function heldFor(ctx: { db: QueryCtx["db"] }, holdId: Id<"companyWebsites">, list: Doc<"googleAnalyticsUpdateSpans">["list"], device: string, days: Days) {
  return await ctx.db
    .query("googleAnalyticsUpdateSpans")
    .withIndex("by_hold_list_device_span", (q) => q.eq("companyWebsiteId", holdId).eq("list", list).eq("device", device).eq("span", spanKeyOf(days)))
    .first();
}

export const updateFillArgs = { spans: v.array(spanValidator) };
type UpdateFillArgs = FillArgs & ObjectType<typeof updateFillArgs>;

/** The day lists a span still lacks, or null once its pages are noted: it's all in. */
export const listsLeft = internalQuery({
  args: { connectionId: v.id("googleAnalyticsConnections"), country: v.string(), span: spanValidator, lists: v.array(dayFactListValidator) },
  returns: v.union(v.null(), v.array(dayFactListValidator)),
  handler: async (ctx, args) => {
    const connection = await ctx.db.get(args.connectionId);
    if (!connection || connection.pageSpansSaved?.includes(savedMark(spanKeyOf(args.span), args.country))) return null;
    const left: DayFactList[] = [];
    for (const list of args.lists) if (!(await heldFor(ctx, connection.companyWebsiteId, list, dayDevice(EVERY_DEVICE, args.country), args.span))) left.push(list);
    return left;
  },
});

/** A connection still on the property it was asked of, whose figures aren't being cleared. */
async function stillOn(ctx: MutationCtx, connectionId: Id<"googleAnalyticsConnections">, property: string) {
  const connection = await ctx.db.get(connectionId);
  return connection && connection.property === property && !connection.clearing ? connection : null;
}

async function removeHeld(ctx: MutationCtx, holdId: Id<"companyWebsites">, list: Doc<"googleAnalyticsUpdateSpans">["list"], device: string, span: string) {
  const held = await ctx.db
    .query("googleAnalyticsUpdateSpans")
    .withIndex("by_hold_list_device_span", (q) => q.eq("companyWebsiteId", holdId).eq("list", list).eq("device", device).eq("span", span))
    .take(MOST_PARTS);
  for (const row of held) await ctx.db.delete(row._id);
}

const partsValidator = v.array(v.object(analyticsPackedRows));

/** One day list's totals over a span, every device's at once, in place of any held. */
export const writeSpanList = internalMutation({
  args: { connectionId: v.id("googleAnalyticsConnections"), property: v.string(), span: spanValidator, list: dayFactListValidator, records: v.array(v.object({ device: v.string(), parts: partsValidator })) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const connection = await stillOn(ctx, args.connectionId, args.property);
    if (!connection) return null;
    const span = spanKeyOf(args.span);
    for (const { device, parts } of args.records) {
      await removeHeld(ctx, connection.companyWebsiteId, args.list, device, span);
      for (const [at, part] of parts.entries()) {
        await ctx.db.insert("googleAnalyticsUpdateSpans", { companyWebsiteId: connection.companyWebsiteId, list: args.list, device, span, to: args.span.to, firstKey: String(at).padStart(4, "0"), ...part });
      }
    }
    return null;
  },
});

/** Some of a page list's totals over a span, in their keys' order; the first write takes the place of any held. */
export const writeSpanPages = internalMutation({
  args: { connectionId: v.id("googleAnalyticsConnections"), property: v.string(), span: spanValidator, list: pageSeriesListValidator, device: v.string(), first: v.boolean(), parts: partsValidator },
  returns: v.null(),
  handler: async (ctx, args) => {
    const connection = await stillOn(ctx, args.connectionId, args.property);
    if (!connection) return null;
    const span = spanKeyOf(args.span);
    if (args.first) await removeHeld(ctx, connection.companyWebsiteId, args.list, args.device, span);
    for (const part of args.parts) {
      await ctx.db.insert("googleAnalyticsUpdateSpans", { companyWebsiteId: connection.companyWebsiteId, list: args.list, device: args.device, span, to: args.span.to, firstKey: part.keys[0] ?? "", ...part });
    }
    return null;
  },
});

/** Every list of a span in: its pages can be read, and it's never asked for again. */
export const noteSpanSaved = internalMutation({
  args: { connectionId: v.id("googleAnalyticsConnections"), property: v.string(), country: v.string(), span: spanValidator },
  returns: v.null(),
  handler: async (ctx, args) => {
    const connection = await stillOn(ctx, args.connectionId, args.property);
    if (!connection) return null;
    const saved = new Set([...(connection.pageSpansSaved ?? []), savedMark(spanKeyOf(args.span), args.country)]);
    await ctx.db.patch(connection._id, { pageSpansSaved: [...saved], updatedAt: Date.now() });
    return null;
  },
});

/** A step of the past updates' fill (`googleAnalyticsSteps.fillUpdates`): each list written as it comes, so a step stopped part way asks only for what's left. */
export async function fillUpdatesStep(ctx: ActionCtx, args: UpdateFillArgs): Promise<FillOutcome> {
  const begun = await beginFillStep(ctx, "GA_FILL_UPDATES", args);
  if (!begun.go) return begun.outcome;
  const none = async (problem: string): Promise<FillOutcome> => {
    await ctx.runMutation(internal.collectionSteps.closeChain, { ...memoryNow(), key: begun.watched.key, ...(begun.watched.booking !== undefined ? { booking: begun.watched.booking } : {}) });
    return { ok: false, pieces: 0, rows: 0, requests: 0, problem };
  };
  const country = args.country ?? "";
  const target = await ctx.runQuery(internal.googleAnalyticsCollect.collectTarget, { connectionId: args.connectionId });
  if (!target?.property) return await none("Not connected, or no days collected yet.");
  if (country && !target.others.includes(country)) return await none("Not one of the website's home countries.");
  const opened = await openSession(ctx, args.connectionId);
  if (!opened.ok) return await none(opened.problem);
  const { session } = opened;
  const asking = country ? { ...target, country: countryIdOf(country) } : target;
  const of = { connectionId: args.connectionId, property: target.property };
  let rows = 0;
  const step = fillStops(ctx, begun.again, args.nightFrom, () => ({ pieces: args.spans.length, rows, requests: session.requests }), begun.watched);
  for (const span of args.spans) {
    const left = await ctx.runQuery(internal.googleAnalyticsUpdateFill.listsLeft, { connectionId: args.connectionId, country, span, lists: dayFactsOf(target) });
    if (left === null) continue;
    for (const list of left) {
      if (step.timeUp()) return await step.handOn();
      const asked = await askList(session, asking, askedAs(list), ["deviceCategory"], span);
      if (!asked.ok) return await step.stopped(failed(session, asked));
      const setup = list === "landingKind" ? await ctx.runQuery(internal.pageKinds.pageKindSetupOf, { holdId: target.companyWebsiteId }) : null;
      const devices = new Map<string, ListRow[]>([[EVERY_DEVICE, []]]);
      for (const [group, groupRows] of asked.groups) devices.set(groupKeys(group)[0], list === "landingKind" ? foldByKind(groupRows, setup ? pageKindsFrom(setup) : null, target.origin) : groupRows);
      rows += [...devices.values()].reduce((sum, one) => sum + one.length, 0);
      await ctx.runMutation(internal.googleAnalyticsUpdateFill.writeSpanList, {
        ...of, span, list, records: [...devices].map(([device, own]) => ({ device: dayDevice(device, country), parts: packList(askedAs(list), own, target.events) })),
      });
      await step.piece(`${list}, ${spanKeyOf(span)}`, args);
    }
    for (const list of PAGE_SERIES_LISTS) {
      if (step.timeUp()) return await step.handOn();
      const asked = await askList(session, asking, list, [], span);
      if (!asked.ok) return await step.stopped(failed(session, asked));
      const numbered = await numberPages(ctx, target, [...asked.groups.values()].flat(), list);
      // Keyed as the nightly save keys them: the page, then its channel where the list has one.
      const own = numbered.flatMap((row) => {
        const { channel, source } = splitChannelKey(row.key);
        return channel === "(not set)" ? [] : [{ ...row, key: source ? channelKey(channel, source) : row.key }];
      });
      rows += own.length;
      const batches = writeBatches(packList("series", own, target.events).map((part) => ({ part })));
      for (const [at, batch] of batches.entries()) {
        await ctx.runMutation(internal.googleAnalyticsUpdateFill.writeSpanPages, { ...of, span, list, device: dayDevice(EVERY_DEVICE, country), first: at === 0, parts: batch.map(({ part }) => part) });
      }
    }
    await ctx.runMutation(internal.googleAnalyticsUpdateFill.noteSpanSaved, { ...of, country, span });
    await step.piece(`every page, ${spanKeyOf(span)}`, args);
  }
  return await step.done({ ok: true, pieces: args.spans.length, rows, requests: session.requests });
}
