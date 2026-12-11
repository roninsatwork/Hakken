import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import { purgeHoldDataLimits } from "./companyDataLimits";
import { purgeHoldFanOutLimits } from "./fanOutLimits";
import { purgeHoldProfile } from "./holdProfiles";
import { purgeHoldKeyTopics } from "./keyTopics";
import { purgeHoldMaps } from "./topicalMaps";
import { purgeHoldLocal } from "./localSweep";
import { purgeHoldClassifications } from "./pageClassifications";
import { requestListRecount } from "./siteListAi";
import { pairedOwnedHold } from "./utils/websitePairing";
import { purgeHoldMoves } from "./websiteMoves";

/**
 * One of a company's websites taken off its list, audited: Admin's Remove (`websites.removeCompanyWebsite`) and a
 * client's Stop tracking (`siteTracking.stopTrackingMine`) both come here, so the two can't leave different things
 * behind.
 *
 * The `websites` row survives, and so does what was collected for it: who a site competes with is a fact about the
 * market, not about this company's interest in it. What goes is only the hold, and what is the company's own about it.
 */
export async function removeHoldCore(ctx: MutationCtx, companyWebsite: Doc<"companyWebsites">, userId: Id<"users">, from?: string): Promise<void> {
  const id = companyWebsite._id;
  const website = await ctx.db.get(companyWebsite.websiteId);
  await purgeHoldMoves(ctx, id);
  await purgeHoldDataLimits(ctx, id);
  await purgeHoldFanOutLimits(ctx, id);
  await purgeHoldClassifications(ctx, id);
  await purgeHoldProfile(ctx, id);
  await purgeHoldKeyTopics(ctx, id);
  await purgeHoldMaps(ctx, id);
  await purgeHoldLocal(ctx, id);
  // The company's own searches, questions and AI lines for it go too; what
  // was collected stays with the website (docs/plans/active/
  // private-tracking-lists-plan.md, V9).
  await ctx.scheduler.runAfter(0, internal.websitePurge.purgeHoldListsInternal, { companyWebsiteId: id });
  // Its Search Console connection and figures are the company's alone, and go too, as do its fan-out angles.
  await ctx.scheduler.runAfter(0, internal.googleConnection.forgetHold, { companyWebsiteId: id });
  await ctx.scheduler.runAfter(0, internal.fanOutAngles.purgeHoldAngles, { holdId: id });
  // Its every page once (Your pages) goes with it.
  await ctx.scheduler.runAfter(0, internal.holdPages.purgeHoldPages, { holdId: id });
  // A rival that goes leaves the content gap of the site it was tracked
  // against as soon as it is read (`siteContentGap.ts`).
  const pairedWith = await pairedOwnedHold(ctx, companyWebsite);
  await ctx.db.delete(id);
  if (pairedWith) {
    // Nor is it counted in the answers to that site's questions any more.
    await requestListRecount(ctx, pairedWith._id);
  }

  await ctx.db.insert("auditLogs", {
    actorId: userId,
    actionType: "REMOVE_COMPANY_WEBSITE",
    entityId: id,
    entityType: "companyWebsites",
    companyId: companyWebsite.companyId,
    metadata: JSON.stringify({ host: website?.host, ...(from ? { from } : {}) }),
    timestamp: Date.now(),
  });
}
