import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation } from "./_generated/server";
import { readSiteDataLimits } from "./companyDataLimits";
import { KEYWORD_LIST_OPERATION_ID } from "./dataForSeoKeywordListOperations";
import { findSeoOperation } from "./dataForSeoRegistry";
import { appError } from "./utils/appError";
import { buildSeoIdempotencyKey } from "./seoIdempotency";
import { listLimitOf, listPagesFor, pagedListOf, pagedListParams, readListShape } from "./sitePagedLists";
import { DEFAULT_LOCATION_CODE } from "./utils/seoLocations";
import { isTrackedHold, pairedOwnedHold } from "./utils/websitePairing";

/** What a list's request costs, and each row it brings back: the last lists' 1,000 rows were $0.132 each. */
const REQUEST_USD = 0.012;
const ROW_USD = 0.00012;
/** A company's websites read for the tracked ones compared with this one. */
const HOLDS_READ = 500;
/** A list bought this recently, as long as this one would be, isn't bought again. */
const BOUGHT_WITHIN_MS = 28 * 24 * 60 * 60 * 1000;

/**
 * The full keyword lists of the websites tracked against one of a company's own, bought now rather than at its next
 * monthly collection, and nothing else with them. Run by hand, on Anthony's word (10 December 2026, for More Handles,
 * whose collection is switched off and whose tracked websites held only their top 1,000):
 *
 *   npx convex run trackedListsNow:buyTrackedLists '{"companyWebsiteId":"…","mostUsd":5,"buy":false}'
 *
 * `buy: false` only prices it. It buys nothing at all when the lists look like costing more than `mostUsd`. Each first
 * page is queued here and the rest follow as it's answered (`queueListPages`).
 */
export const buyTrackedLists = internalMutation({
  args: { companyWebsiteId: v.id("companyWebsites"), mostUsd: v.number(), buy: v.boolean() },
  returns: v.object({ usd: v.number(), queued: v.number(), lists: v.array(v.object({ host: v.string(), searches: v.number(), rows: v.number(), requests: v.number(), usd: v.number() })) }),
  handler: async (ctx, args) => {
    const own = await ctx.db.get(args.companyWebsiteId);
    const operation = findSeoOperation(KEYWORD_LIST_OPERATION_ID);
    const list = pagedListOf(KEYWORD_LIST_OPERATION_ID);
    if (!own || isTrackedHold(own) || !operation || !list) throw appError("INVALID_INPUT", "Give one of the company's own websites.");
    const place = own.locationCode ?? DEFAULT_LOCATION_CODE;
    const now = Date.now();
    const holds = await ctx.db.query("companyWebsites").withIndex("by_company_website", (q) => q.eq("companyId", own.companyId)).take(HOLDS_READ);

    const due = [];
    for (const hold of holds) {
      if (!isTrackedHold(hold) || (await pairedOwnedHold(ctx, hold))?._id !== own._id) continue;
      const website = await ctx.db.get(hold.websiteId);
      if (!website) continue;
      const reach = listLimitOf(list, await readSiteDataLimits(ctx, own.companyId, hold._id));
      const last = await ctx.db.query("seoDataPulls").withIndex("by_website_operation_submitted", (q) =>
        q.eq("websiteId", hold.websiteId).eq("operationId", operation.id).gte("submittedAt", now - BOUGHT_WITHIN_MS)).order("desc").first();
      if (last && last.status !== "FAILED" && (last.listReach ?? 0) >= reach) continue;
      const shape = await readListShape(ctx, hold.websiteId, place);
      const pages = listPagesFor(list, reach, shape);
      const asked = pages.reduce((sum, page) => sum + page.limit, 0);
      const rows = shape.totalRows === null ? asked : Math.min(asked, shape.totalRows);
      due.push({ website, reach, host: website.host, searches: Math.min(reach, shape.totalSearches ?? reach), rows, requests: pages.length, usd: pages.length * REQUEST_USD + rows * ROW_USD });
    }

    const usd = due.reduce((sum, one) => sum + one.usd, 0);
    const lists = due.map(({ host, searches, rows, requests, usd: cost }) => ({ host, searches, rows, requests, usd: cost }));
    if (!args.buy || usd > args.mostUsd) return { usd, queued: 0, lists };

    for (const { website, reach } of due) {
      const params = pagedListParams(operation.id, website.host, own.locationCode, { offset: 0, limit: 1_000 });
      if (!params) continue;
      const idempotencyKey = buildSeoIdempotencyKey({ operationId: operation.id, websiteId: website._id, params, cycleStartedAt: now });
      await ctx.db.insert("seoDataPulls", {
        operationId: operation.id, family: operation.family, mode: operation.mode, target: website.host, websiteId: website._id, companyId: own.companyId,
        taskArgsJson: JSON.stringify(params), status: "PENDING", tag: idempotencyKey, idempotencyKey, dueAt: now, attempts: 0, costUsd: 0, sandbox: false,
        listReach: reach, submittedAt: now,
      });
    }
    if (due.length > 0) await ctx.scheduler.runAfter(0, internal.seoAgentRuns.sendIfWaiting, {});
    return { usd, queued: due.length, lists };
  },
});
