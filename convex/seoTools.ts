import { v } from "convex/values";
import { MENU_FEATURES } from "./utils/coreModules";
import { companyHasFeature } from "./utils/featureSwitchReads";

import { internalMutation, internalQuery, type MutationCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import {
  describeSeoOperation,
  findSeoOperation,
  SEO_OPERATIONS,
  seoSiteOperationParams,
} from "./dataForSeoRegistry";
import { heldByOwnCadence } from "./seoHeldAnswers";
import { boughtForCompetitor } from "./seoBuyingRules";
import { isTrackedHold, pairedOwnedHold } from "./utils/websitePairing";
import { DEFAULT_LOCATION_CODE } from "./utils/seoLocations";
import { newestLinesOfWebsite } from "./positionHistory";
import { cyclePullIn } from "./seoCollectionQueue";
import { buildSeoIdempotencyKey } from "./seoIdempotency";
import { WEBSITE_IDENTITY_MESSAGES, readWebsiteHost } from "./utils/websiteIdentity";
import { appError } from "./utils/appError";
import type { Doc, Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";

/**
 * What the collecting agent can actually do.
 *
 * Four narrow doors, and the narrowness is the design. The agent opens a
 * cycle, asks for one thing, or reads numbers back; it never sends a request,
 * never sees a raw payload and never learns what another company watches.
 *
 * **The tenancy rule.** A website record is shared — one host is stored once,
 * for everyone tracking it — so the record implicitly knows that a company and
 * its rival both watch the same site. Nothing here may start from a website
 * and walk outward to its watchers. Every read goes through
 * `requireCompanyWebsite`, which resolves a host only through *this* company's
 * own join rows, so a host nobody here holds is indistinguishable from a host
 * that does not exist.
 *
 * **The injection rule.** SERP results are text from the open web, and a page
 * whose title reads as an instruction is a prompt injection waiting for an
 * agent to read it. No tool here returns result text: only positions, counts
 * and keywords we already asked about. That is not a filter to be got round;
 * the text is simply never in the reply.
 */

/**
 * Resolve a host this company is entitled to, or refuse identically to a host
 * that does not exist.
 *
 * Entitled means **held**: one of the company's own sites, or one it has chosen
 * to track. Both are `companyWebsites` rows carrying `companyId`, so one lookup
 * answers both. The lookup deliberately never queries `websites` first and
 * walks outward: starting there and filtering afterwards is the shape that
 * leaks, because the filter is one edit away from being dropped.
 *
 * It also read the host's competition graph for a while, so a rival any company
 * had asserted against a host this one held was entitled too. That is the
 * conflation Anthony rejected on 2026-09-22 — *"If someone else adds ronins as
 * competitor I don't care about that, that's up to them in their own
 * company"* — and here it decided more than a list: this door is what lets the
 * agent ask for a pull, so another company's assertion could spend this one's
 * money. Who competes with whom stays on the graph, for reading and suggesting;
 * what a company may buy is what it chose to hold.
 */
export async function requireCompanyWebsite(
  ctx: QueryCtx,
  companyId: Id<"companies">,
  host: string,
): Promise<{ websiteId: Id<"websites">; host: string; tracked: boolean; hold: Doc<"companyWebsites"> }> {
  const identity = readWebsiteHost(host);
  if (!identity.ok) {
    throw appError("INVALID_INPUT", WEBSITE_IDENTITY_MESSAGES[identity.problem]);
  }

  const website = await ctx.db
    .query("websites")
    .withIndex("by_host", (q) => q.eq("host", identity.host))
    .unique();

  const denial = appError(
    "NOT_FOUND",
    `This company does not hold ${identity.displayHost}. Add it as a website, or track it, first.`,
  );
  if (!website) throw denial;

  const held = await ctx.db
    .query("companyWebsites")
    .withIndex("by_company_website", (q) =>
      q.eq("companyId", companyId).eq("websiteId", website._id))
    .first();
  if (held) return { websiteId: website._id, host: website.host, tracked: isTrackedHold(held), hold: held };

  // Same words as "no such website", on purpose. A different message would
  // turn this into a way of asking which hosts the platform knows about.
  throw denial;
}

/** Every operation the agent may name, in the words it was written to read. */
export const listSeoOperations = internalQuery({
  args: {},
  returns: v.array(v.any()),
  handler: async () => SEO_OPERATIONS.map((operation) => describeSeoOperation(operation)),
});

/**
 * Open a company's collection. Only the Planner does, on its daily run, for
 * the websites whose day it is (monthly-collection-plan-2026-11-30.md): Collect
 * now and the agent tool that opened one by hand went on 2026-11-30. The one
 * other way is a tracked site's first collection, the day it's added
 * (`seoFirstCollection.ts`), which buys that site's own figures and nothing else.
 *
 * The one-open-cycle rule is why this must stay one function: a second copy
 * that forgot it would plan the same work twice, and the only thing between
 * that and a doubled bill would be the idempotency key, which is a safety net
 * rather than a plan.
 */
export async function openSeoCycle(
  ctx: MutationCtx,
  args: {
    companyId: Id<"companies">;
    agentRunId?: Id<"agentRuns">;
    trigger: "SCHEDULE" | "FIRST";
    /** A first collection's tracked sites. */
    firstFor?: Id<"websites">[];
  },
): Promise<{ ok: boolean; cycleId: Id<"seoCollectionCycles"> | null; message: string }> {
  {
    // Visibility and Generative Search both switched off for this company, for everyone or for it alone: nothing is
    // bought for it. With either on, its run buys that section's alone (data-follows-features-2026-11-25.md). Every way a
    // collection opens comes here (features-switches-plan-2026-11-21.md, FS8).
    if (!(await companyHasFeature(ctx, args.companyId, MENU_FEATURES.visibility))
      && !(await companyHasFeature(ctx, args.companyId, MENU_FEATURES.generativeSearch))) {
      return { ok: false, cycleId: null, message: "Visibility and Generative Search are switched off for this company, so nothing is collected." };
    }

    const schedule = await ctx.db
      .query("schedules")
      .withIndex("by_company_agent", (q) => q.eq("companyId", args.companyId))
      .first();

    const running = await openSeoCycleOf(ctx, args.companyId);

    // One collection with work still to send per company. A second would plan
    // the same work, and the only thing standing between that and a doubled
    // bill would be the idempotency key — which is a safety net, not a plan.
    if (running) {
      return {
        ok: false,
        cycleId: running._id,
        message: "A collection run for this company is already under way.",
      };
    }

    // The last run stopped at its ceiling: this one starts with the websites it
    // never reached, and goes round to the rest, so the same websites do not
    // miss out every run (sites-data-completeness-plan.md, B6).
    const last = await ctx.db
      .query("seoCollectionCycles")
      .withIndex("by_company_started", (q) => q.eq("companyId", args.companyId))
      .order("desc")
      .first();
    const startedAfter = last?.status === "CAPPED_PLAN" ? last.cursorCreatedAt : undefined;

    const cycleId = await ctx.db.insert("seoCollectionCycles", {
      companyId: args.companyId,
      ...(schedule ? { scheduleId: schedule._id } : {}),
      ...(args.agentRunId ? { agentRunId: args.agentRunId } : {}),
      trigger: args.trigger,
      ...(args.firstFor ? { firstFor: args.firstFor } : {}),
      status: "EXPANDING",
      plannedCount: 0,
      reusedCount: 0,
      sentCount: 0,
      readyCount: 0,
      failedCount: 0,
      totalCostUsd: 0,
      startedAt: Date.now(),
      ...(startedAfter !== undefined ? { startedAfter, cursorCreatedAt: startedAfter } : {}),
    });

    await ctx.scheduler.runAfter(0, internal.seoCollection.expandSeoCycle, {
      cycleId,
      ...(startedAfter !== undefined ? { cursorCreatedAt: startedAfter } : {}),
    });

    return {
      ok: true,
      cycleId,
      message: "Collection planned. The work list is being written; the DataForSEO Collector sends it on its next run.",
    };
  }
}

/**
 * The company's collection that still has requests to send — its work list
 * still being written, or requests waiting or being sent — if there is one.
 *
 * Only that holds up a new collection. One that has sent everything and only
 * waits for answers does not (Anthony, 2026-09-25): one late answer — a site
 * crawl, given up after `SEO_RESULT_TIMEOUT_MS` — kept Korda from collecting
 * at all, and answers still land on their own collection when they come.
 * Only the newest collection is read: a new one opens only once the one
 * before has nothing left to send, and nothing adds work to it after that.
 */
export async function openSeoCycleOf(
  ctx: { db: QueryCtx["db"] },
  companyId: Id<"companies">,
): Promise<Doc<"seoCollectionCycles"> | null> {
  const latest = await ctx.db
    .query("seoCollectionCycles")
    .withIndex("by_company_started", (q) => q.eq("companyId", companyId))
    .order("desc")
    .first();
  if (!latest) return null;
  if (latest.status === "EXPANDING") return latest;
  // Whatever its status — sending, collecting, capped at its plan limit
  // (which stops the planning, not the sending), or failed part-way — it is
  // open while any of its own requests are still to go. A capped one read as
  // finished let the next day's collection plan and buy the same calls again
  // (2026-09-25).
  return (await cyclePullIn(ctx, latest._id, ["PENDING", "CLAIMED"])) ? latest : null;
}

/**
 * Buy a website's two-year history by hand, once (`byHandOnly`, the two
 * history calls; dataForSeoLinkOperations.ts), run from the command line:
 *
 *   npx convex run seoTools:requestSeoPull '{"companyId":"…","host":"example.com","operationId":"ranking_history"}'
 *
 * Nothing else is bought by hand: each website's data comes in one complete
 * pull a month, on its own day (monthly-collection-plan-2026-11-30.md). Until
 * 2026-11-30 an agent tool reached this for any operation.
 *
 * Goes through the same reuse check as a scheduled cycle, so it cannot buy
 * something the platform already holds.
 */
export const requestSeoPull = internalMutation({
  args: {
    companyId: v.id("companies"),
    host: v.string(),
    operationId: v.string(),
    agentRunId: v.optional(v.id("agentRuns")),
  },
  returns: v.object({
    ok: v.boolean(),
    reused: v.boolean(),
    message: v.string(),
  }),
  handler: async (ctx, args) => {
    const operation = findSeoOperation(args.operationId);
    if (!operation) {
      throw appError(
        "INVALID_INPUT",
        `There is no operation called '${args.operationId}'. List the operations to see what can be asked.`,
      );
    }
    if (!operation.byHandOnly) {
      throw appError(
        "INVALID_INPUT",
        `${operation.id} comes in each website's monthly collection. Only the two-year history is bought by hand.`,
      );
    }

    const { websiteId, host, tracked } = await requireCompanyWebsite(ctx, args.companyId, args.host);
    // What a collection never buys for a competitor is not bought for one here either (`seoBuyingRules.ts`).
    if (tracked && !boughtForCompetitor(operation.id)) {
      return { ok: false, reused: false, message: `${host} is one of this company's tracked websites, and ${operation.id} is bought for a company's own websites only.` };
    }
    const params = seoSiteOperationParams(operation, host);
    const startedAt = Date.now();

    // A call with its own cadence — a weekly or monthly link list, the monthly
    // crawl — is held for it here too, exactly as a scheduled cycle holds it.
    if (operation.refresh && await heldByOwnCadence(ctx, operation, websiteId, new Date(startedAt), JSON.stringify(params))) {
      return {
        ok: true,
        reused: true,
        message: `${host} already has ${operation.id} from the last ${operation.refresh.everyDays} days, or one on its way; it is bought at most that often.`,
      };
    }
    const idempotencyKey = buildSeoIdempotencyKey({
      operationId: operation.id,
      websiteId,
      params,
      cycleStartedAt: startedAt,
    });

    const existing = await ctx.db
      .query("seoDataPulls")
      .withIndex("by_idempotency", (q) => q.eq("idempotencyKey", idempotencyKey))
      .first();
    if (existing) {
      return {
        ok: true,
        reused: true,
        message: `${host} was already asked this today; the answer will be the same one.`,
      };
    }

    await ctx.db.insert("seoDataPulls", {
      operationId: operation.id,
      family: operation.family,
      mode: operation.mode,
      target: host,
      websiteId,
      companyId: args.companyId,
      taskArgsJson: JSON.stringify(params),
      status: "PENDING",
      tag: idempotencyKey,
      idempotencyKey,
      dueAt: startedAt,
      attempts: 0,
      costUsd: 0,
      sandbox: false,
      ...(args.agentRunId ? { agentRunId: args.agentRunId } : {}),
      submittedAt: startedAt,
    });

    // Queued, and sent now: a Collector sending takes it in; with none going, one starts (2026-10-05).
    await ctx.scheduler.runAfter(0, internal.seoAgentRuns.sendIfWaiting, {});
    return {
      ok: true,
      reused: false,
      message: `Queued ${operation.id} for ${host}. The DataForSEO Collector sends it now.`,
    };
  },
});

/**
 * The numbers held for one host this company holds.
 *
 * Metrics and keyword positions only. No titles, no snippets, no raw payload
 * and nothing about who else watches the host — see the injection and tenancy
 * rules at the top of this file.
 */
export const readSeoMetrics = internalQuery({
  args: {
    companyId: v.id("companies"),
    host: v.string(),
    days: v.optional(v.number()),
  },
  returns: v.object({
    host: v.string(),
    metrics: v.array(v.object({
      day: v.string(),
      operationId: v.string(),
      metrics: v.any(),
    })),
    keywords: v.array(v.object({
      keyword: v.string(),
      day: v.string(),
      position: v.union(v.number(), v.null()),
      searchVolume: v.union(v.number(), v.null()),
    })),
  }),
  handler: async (ctx, args) => {
    const { websiteId, host, hold } = await requireCompanyWebsite(ctx, args.companyId, args.host);

    const since = new Date(Date.now() - (args.days ?? 30) * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    const metrics = await ctx.db
      .query("seoWebsiteMetrics")
      .withIndex("by_website_day", (q) => q.eq("websiteId", websiteId).gte("day", since))
      .order("desc")
      .take(MAX_METRIC_ROWS);

    // Its searches from where this company watches it — a paired
    // competitor's from its pair's place — newest first.
    const pair = isTrackedHold(hold) ? await pairedOwnedHold(ctx, hold) : null;
    const place = (pair ?? hold).locationCode ?? DEFAULT_LOCATION_CODE;
    const lines = await newestLinesOfWebsite(ctx, { websiteId, locationCode: place, fromMonth: since.slice(0, 7) }, MAX_KEYWORD_ROWS);
    const keywords = lines
      .flatMap((line) => line.points.filter((point) => point.day >= since).map((point) => ({ keyword: line.keyword, day: point.day, position: point.position })))
      .sort((left, right) => right.day.localeCompare(left.day))
      .slice(0, MAX_KEYWORD_ROWS);
    // Its searches a month, from the site's latest ranking of it: a point keeps no volume.
    const volumes = new Map<string, number | null>();
    for (const keyword of new Set(keywords.map((row) => row.keyword))) {
      const ranked = await ctx.db
        .query("siteKeywordRanks")
        .withIndex("by_site_keyword", (q) => q.eq("websiteId", websiteId).eq("locationCode", place).eq("keyword", keyword))
        .unique();
      volumes.set(keyword, ranked?.volumeKnown ? ranked.volume : null);
    }

    return {
      host,
      metrics: metrics.map((row) => ({
        day: row.day,
        operationId: row.operationId,
        metrics: JSON.parse(row.metricsJson) as unknown,
      })),
      keywords: keywords.map((row) => ({ ...row, searchVolume: volumes.get(row.keyword) ?? null })),
    };
  },
});

/** Enough for a model to reason over, and far short of a model's context. */
const MAX_METRIC_ROWS = 200;
const MAX_KEYWORD_ROWS = 500;
