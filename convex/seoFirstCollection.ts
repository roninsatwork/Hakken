import { v } from "convex/values";

import { internal } from "./_generated/api";
import { internalMutation } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import { openSeoCycle } from "./seoTools";
import { collectedOnItsOwn } from "./seoCollectionDue";
import { companyCollectionSchedule } from "./seoScheduleService";
import { companyHasFeature } from "./utils/featureSwitchReads";
import { MENU_FEATURES } from "./utils/coreModules";
import { pairedOwnedHold } from "./utils/websitePairing";

/**
 * A tracked site's first collection, the day it's added (Anthony, 6 December 2026, "First collection"). A site is
 * collected with the website it's compared with, on that website's day of the month, so one added on 6 December
 * waited until 2 January with nothing on any chart: kyan.com, cow-shed.com and tomandco.co.uk did. Now its own
 * figures are bought a few minutes after it's added, and from then on it comes in on the monthly day like the rest.
 *
 * It buys what the monthly collection buys for a tracked site and nothing else: none of the company's own figures,
 * questions or searches (`seoCollection.websiteSteps`), and no sitemaps, Search Console or topic sorting after it
 * (`seoCollectionQueue.finishSeoCycle`). It opens through `openSeoCycle`, so the one-collection-at-a-time rule
 * holds: while the company's collection is still sending, it waits and tries again. A site whose pair isn't collected
 * at all, or a company with Visibility off, buys nothing, and comes in when its pair's collection does.
 */

/** How long after a site is added its collection opens, so sites added together share one. */
export const FIRST_COLLECTION_DELAY_MS = 2 * 60 * 1000;
/** How long to wait while the company's collection is still sending, and how many times before the monthly day takes over. */
export const FIRST_COLLECTION_RETRY_MS = 30 * 60 * 1000;
export const FIRST_COLLECTION_TRIES = 48;
/** The most sites one first collection takes; more wait for the next. */
const WAITING_READ = 50;

/** A tracked site just added, marked waiting, and its collection booked. Nothing for a site with no website of the company's to pair. */
export async function askFirstCollection(ctx: MutationCtx, holdId: Id<"companyWebsites">, delayMs = FIRST_COLLECTION_DELAY_MS): Promise<void> {
  const hold = await ctx.db.get(holdId);
  if (!hold || !(await pairedOwnedHold(ctx, hold))) return;
  await ctx.db.patch(holdId, { firstCollection: "WAITING" });
  await ctx.scheduler.runAfter(delayMs, internal.seoFirstCollection.openFirstCollection, { companyId: hold.companyId, tries: 0 });
}

/** Tracked sites already added, given their first collection now: run by hand for the ones added before this came in. */
export const askFirstCollectionNow = internalMutation({
  args: { holdIds: v.array(v.id("companyWebsites")) },
  returns: v.null(),
  handler: async (ctx, args) => {
    for (const holdId of args.holdIds) await askFirstCollection(ctx, holdId, 0);
    return null;
  },
});

async function stopWaiting(ctx: MutationCtx, holds: readonly Doc<"companyWebsites">[]): Promise<void> {
  for (const hold of holds) await ctx.db.patch(hold._id, { firstCollection: undefined });
}

/**
 * The company's waiting sites, collected now: OPENED, NONE waiting, OFF (nothing to buy them with, so they wait for the
 * monthly day), WAITING for the collection still sending, or GAVE_UP after a day of that.
 */
export const openFirstCollection = internalMutation({
  args: { companyId: v.id("companies"), tries: v.number() },
  returns: v.union(v.literal("OPENED"), v.literal("NONE"), v.literal("OFF"), v.literal("WAITING"), v.literal("GAVE_UP")),
  handler: async (ctx, args) => {
    const waiting = await ctx.db
      .query("companyWebsites")
      .withIndex("by_company_first", (q) => q.eq("companyId", args.companyId).eq("firstCollection", "WAITING"))
      .take(WAITING_READ);
    if (waiting.length === 0) return "NONE";

    // Collected with the website it's compared with, while that one is collected at all.
    const schedule = await companyCollectionSchedule(ctx, args.companyId);
    const now = new Date();
    const due: Doc<"companyWebsites">[] = [];
    const off: Doc<"companyWebsites">[] = [];
    for (const hold of waiting) {
      const pair = await pairedOwnedHold(ctx, hold);
      if (pair && await collectedOnItsOwn(ctx, schedule, pair, now)) due.push(hold);
      else off.push(hold);
    }
    await stopWaiting(ctx, off);
    // A site's own figures are Visibility's: with it off there is nothing to buy.
    if (due.length === 0 || !(await companyHasFeature(ctx, args.companyId, MENU_FEATURES.visibility))) {
      await stopWaiting(ctx, due);
      return "OFF";
    }

    const opened = await openSeoCycle(ctx, { companyId: args.companyId, trigger: "FIRST", firstFor: due.map((hold) => hold.websiteId) });
    if (opened.ok) {
      await stopWaiting(ctx, due);
      return "OPENED";
    }
    // The company's collection is still sending: one at a time, so try again later, for a day at most.
    if (opened.cycleId && args.tries + 1 < FIRST_COLLECTION_TRIES) {
      await ctx.scheduler.runAfter(FIRST_COLLECTION_RETRY_MS, internal.seoFirstCollection.openFirstCollection, { companyId: args.companyId, tries: args.tries + 1 });
      return "WAITING";
    }
    await stopWaiting(ctx, due);
    return opened.cycleId ? "GAVE_UP" : "OFF";
  },
});
