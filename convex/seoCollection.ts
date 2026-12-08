import { v } from "convex/values";

import { internalMutation } from "./_generated/server";
import { internal } from "./_generated/api";
import {
  SEO_KEYWORD_CHECK_OPERATION,
  TOPIC_RESULTS_OPERATION,
  topicResultsParams,
  findSeoOperation,
  aiAskFor,
  seoKeywordCheckParams,
  seoSiteOperationParams,
  seoSiteOperations,
  type SeoOperation,
} from "./dataForSeoRegistry";
import { AI_OVERVIEW_FAN_OUT_OPERATION, aiOverviewFanOutParams, aiOverviewPeriodStart, googleTopicOf } from "./dataForSeoAiOverviewOperations";
import { readFanOutLimits } from "./fanOutLimits";
import { partIsOn } from "./collectionParts";
import { menuFeaturesFor } from "./utils/featureSwitchReads";
import { MENU_FEATURES } from "./utils/coreModules";
import { DEFAULT_LOCATION_CODE } from "./utils/seoLocations";
import { MAX_PROMPTS_PER_WEBSITE } from "./utils/promptLimits";
import { AI_ENGINES } from "./seoAiEngines";
import { buildSeoIdempotencyKey } from "./seoIdempotency";
import { finishSeoCycle } from "./seoCollectionQueue";
import { everyDaysOf } from "./seoRunEstimate";
import { readSiteDataLimits } from "./companyDataLimits";
import { everyRunReach, LIST_COUNT_DAYS, listLimitOf, listPagesFor, pagedListOf, pagedListParams, readListShape } from "./sitePagedLists";
import { findFreshPull, heldByOwnCadence, wholeListDue } from "./seoHeldAnswers";
import { asBoughtFor, boughtForCompetitor, COMPETITOR_KEYWORD_ROWS, competitorFirstPageOnly } from "./seoBuyingRules";
import { collectedOnItsOwn, dueByCadence } from "./seoCollectionDue";
import { countingReads } from "./utils/countingReads";
import { isTrackedHold } from "./utils/websitePairing";
import { holdBuyerQuestions, holdQuestions, holdSearches } from "./holdLists";
import { insightsOn, monthStartOf, pageThisMonth, topicKeywordsToBuy } from "./topicResults";
import { listPlace } from "./siteListAi";
import { PANEL_SIZE } from "./utils/insightPanel";
import { counted, firstCheckSteps, withinFanOutLimit, type PlannedCheck } from "./fanOutFirstCheckSteps";
import { reusableByKey } from "./seoPullReuse";
import { SEARCH_VOLUME_OPERATION, volumeSteps } from "./searchVolumes";
import { localSteps } from "./localPlanning";
import { reviewSteps } from "./reviewPlanning";
import { chatGptRadarSteps, radarSteps } from "./brandRadar";
import { mentionSteps } from "./webMentions";
import { CHATGPT_RADAR_OPERATION, RADAR_OPERATION } from "./dataForSeoRadarOperations";
import { creditCycleLine, creditQuestionChecked } from "./creditHooks";
import {
  SEO_DUE_SPACING_MS,
  SEO_EXPANSION_PAGE,
  SEO_COMPETITORS_PER_WEBSITE,
  SEO_KEYWORD_CHECKS_PER_WEBSITE,
  SEO_MAX_SENDS_PER_CYCLE,
} from "./seoCollectionPolicy";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";

/**
 * Writing the work list.
 *
 * The Planner opens a cycle for a company that is due and stops, and this is
 * what happens next: the company's websites are walked a page at a time and
 * every question worth asking becomes a row in the queue. Nothing here sends
 * anything. Sending is the workers' job in `seoCollectionActions.ts`, and the
 * split is deliberate — an agent run that fanned out its own sends could post
 * thousands of *paid* tasks and then die holding the only record of them.
 *
 * Two rules do most of the work.
 *
 * **Chunk, because a mutation is a transaction.** A company with thousands of
 * websites cannot be expanded in one mutation, so each page writes what it can,
 * remembers where it stopped, and reschedules itself. This is not an
 * optimisation; the single-transaction version simply fails at scale. A page
 * counts its reads and stops well inside what one transaction may make
 * (`PAGE_READ_BUDGET`), between two steps of a website if need be: one website
 * with a hundred rivals is more than one transaction can plan.
 *
 * **Reuse before buying.** One host is stored once and fetched once, so before
 * planning a send we ask whether somebody already holds a fresh enough answer.
 * If Acme pulled `rival.com` on Monday and Acme's rival comes round on
 * Wednesday, Wednesday gets a line pointing at Monday's pull and pays nothing.
 * "Fresh enough" is younger than half the cadence the asker buys it at — a
 * Monthly website's run reuses anything under about 15 days old — or not yet
 * due by the asker's own schedule
 * (`heldForDays` in `seoBuyingRules.ts`, finish-off plan item 6a).
 */

/** What one page of expansion did, so the caller can decide what happens next. */
type ExpansionOutcome = {
  planned: number;
  reused: number;
  lastCursor: Id<"companyWebsites"> | null;
  /** The last website's creation time, which is where the next page starts. */
  lastCreatedAt: number | null;
  /** Steps of the website after the cursor already written: where the next page picks it up. */
  step: number;
  exhausted: boolean;
  cappedPlan: boolean;
};

export const expandSeoCycle = internalMutation({
  args: {
    cycleId: v.id("seoCollectionCycles"),
    cursor: v.optional(v.id("companyWebsites")),
    /**
     * When the cursor's row was created, so the next page starts after it in
     * the index even if that hold was removed in between. Absent, the cursor's
     * own row is read for it.
     */
    cursorCreatedAt: v.optional(v.number()),
    /** Steps of the website after the cursor that an earlier page already wrote. */
    step: v.optional(v.number()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const cycle = await ctx.db.get(args.cycleId);
    if (!cycle || cycle.status !== "EXPANDING") return null;

    const schedule = await ctx.db
      .query("schedules")
      .withIndex("by_company_agent", (q) => q.eq("companyId", cycle.companyId))
      .first();

    const after = args.cursorCreatedAt
      ?? (args.cursor ? (await ctx.db.get(args.cursor))?._creationTime : undefined);
    // A run begun where the last stopped (B6) goes from there to the last
    // website, then round from the first to there: its second lap.
    const secondLap = cycle.startedAfter !== undefined && (after === undefined || after < cycle.startedAfter);
    const outcome = await expandPage(ctx, cycle, schedule, args.cursor, after, args.step ?? 0, secondLap ? cycle.startedAfter : undefined);

    const plannedCount = cycle.plannedCount + outcome.planned;
    const reusedCount = cycle.reusedCount + outcome.reused;

    if (outcome.cappedPlan) {
      // Stop where we are and keep every row already written. A capped cycle
      // that threw away its own work would collect nothing at all, which is a
      // worse answer to "you asked for more than your plan allows".
      await ctx.db.patch(args.cycleId, {
        status: "CAPPED_PLAN",
        plannedCount,
        reusedCount,
        cursor: outcome.lastCursor ?? cycle.cursor,
        // Where it stopped, for the next run to start from (B6).
        ...(outcome.lastCreatedAt !== null ? { cursorCreatedAt: outcome.lastCreatedAt } : {}),
        cappedReason: `Planned ${plannedCount} pulls, which is this cycle's ceiling of ${await cycleCeiling(ctx, cycle.companyId)}.`,
      });
      return null;
    }

    if (outcome.exhausted && cycle.startedAfter !== undefined && !secondLap) {
      // The first lap reached the last website: round to the first.
      await ctx.db.patch(args.cycleId, {
        plannedCount, reusedCount, cursor: undefined, cursorCreatedAt: undefined, cursorStep: 0, expandedAt: Date.now(),
      });
      await ctx.scheduler.runAfter(0, internal.seoCollection.expandSeoCycle, { cycleId: args.cycleId });
      return null;
    }

    if (!outcome.exhausted) {
      await ctx.db.patch(args.cycleId, {
        plannedCount,
        reusedCount,
        ...(outcome.lastCursor ? { cursor: outcome.lastCursor } : {}),
        // Where to pick up, and when it last moved: an expansion whose next
        // page never runs is restarted from here by the hourly check.
        ...(outcome.lastCreatedAt !== null ? { cursorCreatedAt: outcome.lastCreatedAt } : {}),
        cursorStep: outcome.step,
        expandedAt: Date.now(),
      });
      await ctx.scheduler.runAfter(0, internal.seoCollection.expandSeoCycle, {
        cycleId: args.cycleId,
        ...(outcome.lastCursor ? { cursor: outcome.lastCursor } : {}),
        ...(outcome.lastCreatedAt !== null ? { cursorCreatedAt: outcome.lastCreatedAt } : {}),
        ...(outcome.step > 0 ? { step: outcome.step } : {}),
      });
      return null;
    }

    await ctx.db.patch(args.cycleId, {
      ...(plannedCount > 0 ? { status: "SENDING" as const } : {}),
      plannedCount,
      reusedCount,
      cursor: outcome.lastCursor ?? cycle.cursor,
    });
    // A tracked site's first collection goes now, not when the hourly check next finds it waiting (`seoFirstCollection.ts`).
    if (cycle.firstFor && plannedCount > 0) await ctx.scheduler.runAfter(0, internal.seoAgentRuns.sendIfWaiting, {});
    // A cycle served entirely by reuse closes here, finished the one way a
    // collection is: its report built — it had none, sending nothing
    // (reliability plan 2.5) — and its moves drawn from what it was served.
    if (plannedCount === 0) await finishSeoCycle(ctx, args.cycleId);
    return null;
  },
});


/** What one collection may buy for a company: its own limit, never past the platform's ceiling. */
export async function cycleCeiling(ctx: Parameters<typeof readFanOutLimits>[0], companyId: Id<"companies">): Promise<number> {
  return Math.min(SEO_MAX_SENDS_PER_CYCLE, (await readFanOutLimits(ctx, companyId)).purchasesPerCollection);
}

async function expandPage(
  txn: MutationCtx,
  cycle: Doc<"seoCollectionCycles">,
  schedule: Doc<"schedules"> | null,
  cursor: Id<"companyWebsites"> | undefined,
  cursorCreatedAt: number | undefined,
  startStep: number,
  /** On a second lap, the last website it goes round to. */
  until?: number,
): Promise<ExpansionOutcome> {
  const { ctx, reads } = countingReads(txn);
  const now = new Date(cycle.startedAt);
  // What one collection may buy for the whole company: its own limit (`fanOutLimits.ts`).
  const ceiling = await cycleCeiling(ctx, cycle.companyId);

  /*
    Read from where the last page stopped, in the index itself.

    Every index ends in `_creationTime`, so "after the cursor" is a range, not
    a filter. It read the company's first rows every time and sliced after the
    cursor in memory, which only worked while the cursor was among them: past
    the first page of a large company the cursor fell outside what was read,
    the slice came back short, and every website after roughly the hundred and
    second was never collected at all.
  */
  const page = await ctx.db
    .query("companyWebsites")
    .withIndex("by_company", (q) => {
      const company = q.eq("companyId", cycle.companyId);
      if (cursorCreatedAt === undefined) return until !== undefined ? company.lte("_creationTime", until) : company;
      const from = company.gt("_creationTime", cursorCreatedAt);
      return until !== undefined ? from.lte("_creationTime", until) : from;
    })
    .take(SEO_EXPANSION_PAGE + PAGE_SLACK);
  const websites = page.slice(0, SEO_EXPANSION_PAGE);

  let planned = 0;
  let reused = 0;
  // The last website finished: the next page starts after it.
  let lastCursor: Id<"companyWebsites"> | null = cursor ?? null;
  let lastCreatedAt: number | null = cursorCreatedAt ?? null;
  let sendIndex = cycle.plannedCount;
  const stopped = (step: number, cappedPlan = false): ExpansionOutcome =>
    ({ planned, reused, lastCursor, lastCreatedAt, step, exhausted: false, cappedPlan });

  for (const [index, companyWebsite] of websites.entries()) {
    // An earlier page stopped inside this website: carry on from the step it reached.
    const resumeAt = index === 0 ? startStep : 0;
    if (resumeAt === 0 && reads() >= PAGE_READ_BUDGET) return stopped(0);

    const steps = await websiteSteps(ctx, cycle, schedule, companyWebsite, now, resumeAt > 0);
    for (let at = resumeAt; at < steps.length; at += 1) {
      // Stop between two steps rather than past what a transaction may read;
      // the next page begins this website again at this step.
      if (reads() >= PAGE_READ_BUDGET) return stopped(at);
      const room = ceiling - cycle.plannedCount - planned;
      if (room <= 0) return stopped(at, true);
      const done = await steps[at](sendIndex, room);
      planned += done.planned;
      reused += done.reused;
      sendIndex += done.planned;
      if (done.capped) return stopped(at, true);
    }
    lastCursor = companyWebsite._id;
    lastCreatedAt = companyWebsite._creationTime;
  }

  // The bulk calls (`bulk_ranks`, `bulk_backlinks`, `bulk_referring_domains`)
  // are no longer bought: nothing had filed them since 2026-09-22, and the
  // screens take the same figures from `backlinks_summary`. Stopped at
  // Anthony's word, 2026-09-25 (collection reliability plan, 1.10).
  return {
    planned,
    reused,
    lastCursor,
    lastCreatedAt,
    step: 0,
    exhausted: page.length <= SEO_EXPANSION_PAGE,
    cappedPlan: false,
  };
}

/**
 * Reads one page of expansion makes at most, counted as they happen — each
 * get and each query run. Convex allows 4,096 a transaction; a page budgeted
 * on lines written instead made one read or four for each, and a company with
 * a few large websites passed the limit, failed every page and never finished
 * its work list (reliability plan 3.2). A step is checked for before it runs,
 * so the page ends a step past this at most — a paged list of a hundred pages
 * is the largest, well inside the room left.
 */
const PAGE_READ_BUDGET = 2_500;

/** One step of planning a website: what it planned and reused, and whether the cycle's ceiling stopped it. */
type PlanStep = (sendIndex: number, room: number) => Promise<{ planned: number; reused: number; capped?: boolean }>;

/**
 * A website's planning as steps, in the order they are always taken — its
 * questions, one step a question; its searches, one a search; then each of
 * its targets' calls, one a call — so a page can stop between any two and the
 * next pick up where it stopped. None when the website is not collected today.
 * `resuming` is a website an earlier page began: it was due then, and its own
 * lines from that page must not now make it look collected.
 */
async function websiteSteps(
  ctx: MutationCtx,
  cycle: Doc<"seoCollectionCycles">,
  schedule: Doc<"schedules"> | null,
  companyWebsite: Doc<"companyWebsites">,
  now: Date,
  resuming: boolean,
): Promise<PlanStep[]> {
  // A tracked site's first collection (`seoFirstCollection.ts`): the sites it's for, as targets of the website they're
  // compared with, and nothing of that website's own.
  const first = cycle.firstFor ? new Set<Id<"websites">>(cycle.firstFor) : null;
  if (first && isTrackedHold(companyWebsite)) return [];
  const resolved = await collectedOnItsOwn(ctx, schedule, companyWebsite, now);
  if (!resolved) return [];
  // How far apart this website's runs come: a call with its own cadence is
  // bought on the run nearest it (`heldByOwnCadence`).
  const runDays = everyDaysOf(resolved.intervalStr ?? undefined);

  // A website is collected on its own day of the month, not because another
  // website's day came round: a website with no day of its own follows its
  // company's. Nothing collects a website off its day any more (Collect now
  // and the Planner's Test mode went on 2026-11-30), but a tracked site's
  // first collection, which buys none of the website's own figures.
  if (!first && !resuming && !await dueByCadence(ctx, cycle.companyId, schedule, companyWebsite, now)) return [];

  /*
    What this company has chosen to watch against this site, and nothing else.

    It read the host's competition graph for one commit on 2026-09-22, which
    meant a rivalry another company asserted decided what this one bought.
    That was wrong: who competes with whom is a fact about a market, and it is
    on the host for everyone to read; *what I watch* is my own list and it is
    the only thing that may spend my money. Anthony: *"If someone else adds
    ronins as competitor I don't care about that, that's up to them in their
    own company."*

    Bounded rather than collected: a website with more rivals than this is a
    plan question, not something one transaction should discover the hard way
    at the moment it runs out of room. How many is the website's setting, else
    its company's, else the platform's ("Competitors collected per website",
    2026-09-28), never past `SEO_COMPETITORS_PER_WEBSITE`.
  */
  const rivalsKept = isTrackedHold(companyWebsite)
    ? 0
    : Math.min(SEO_COMPETITORS_PER_WEBSITE, (await readFanOutLimits(ctx, cycle.companyId, companyWebsite._id)).competitorsPerSite);
  const against = isTrackedHold(companyWebsite)
    ? []
    : await ctx.db
      .query("companyWebsites")
      .withIndex("by_company_against", (q) =>
        q.eq("companyId", cycle.companyId).eq("againstWebsiteId", companyWebsite.websiteId))
      .take(rivalsKept + 1);
  // More than a run collects: the first added are, and the run report says so (B6).
  if (against.length > rivalsKept) {
    const cut = (await ctx.db.get(cycle._id))?.competitorsCut ?? [];
    if (!cut.includes(companyWebsite.websiteId)) await ctx.db.patch(cycle._id, { competitorsCut: [...cut, companyWebsite.websiteId] });
  }
  const tracked = against.slice(0, rivalsKept).filter((row) => isTrackedHold(row) && (!first || first.has(row.websiteId)));
  if (first && tracked.length === 0) return [];

  // What the company's sections ask for (data-follows-features-2026-11-25.md; Anthony, 25 November 2026: "it's just the
  // generative search section as we have divorced that from the visibility section"). Generative Search buys the answers
  // to its questions and the Google checks of the searches the assistants ran; Visibility buys the rest. A company with
  // only one of them on is still collected for that one.
  const sections = new Set(await menuFeaturesFor(ctx, cycle.companyId));
  const visibilityOn = sections.has(MENU_FEATURES.visibility);
  const generativeOn = sections.has(MENU_FEATURES.generativeSearch);

  // A tracked site is collected at the rate of the one it is measured
  // against. Numbers from different weeks are not a comparison.
  const targets = [...(first ? [] : [companyWebsite.websiteId]), ...tracked.map((row) => row.websiteId)];
  // Each target's own hold, for the limits it may set for itself.
  const holdOf = new Map<Id<"websites">, Doc<"companyWebsites">>([
    [companyWebsite.websiteId, companyWebsite],
    ...tracked.map((row) => [row.websiteId, row] as [Id<"websites">, Doc<"companyWebsites">]),
  ]);

  // A company's own lists, for its own website only: a competitor has none
  // of its own (docs/plans/active/private-tracking-lists-plan.md, V8) — it is
  // named in the answers to the owned site's questions and found on the pages
  // of its searches.
  const steps: PlanStep[] = isTrackedHold(companyWebsite) || first ? [] : [
    // The questions this company asks the AI engines about its website, while Generative Search is on.
    // Planned once per website, not per target: a competitor is named *in*
    // the answer, it is not asked its own question.
    ...(generativeOn ? await questionSteps(ctx, cycle, companyWebsite) : []),
    // Its buyer questions, asked as its tracked questions are, while Generative Search is on
    // (generative-search-buyer-questions-plan-2026-12-04.md, B2).
    ...(generativeOn ? await buyerQuestionSteps(ctx, cycle, companyWebsite) : []),
    // The searches on this company's list, checked from this watcher's place, while Visibility is on; and each fan-out
    // query's first check, while Generative Search is on.
    // One page per search per place, shared by everyone who tracks it, and it
    // files a position for every known site on it — which is how a rival's
    // position for the same search arrives without a pull of its own.
    ...await searchSteps(ctx, cycle, companyWebsite, { tracked: visibilityOn, firstChecks: generativeOn }),
    // How many search for its fan-out queries, where no keyword list says (`searchVolumes.ts`).
    ...(visibilityOn ? await volumeSteps(ctx, cycle, companyWebsite, (params, sendIndex) => planSharedPull(ctx, cycle, {
      operation: findSeoOperation(SEARCH_VOLUME_OPERATION)!, params, sentinel: "keyword", websiteId: companyWebsite.websiteId, sendIndex,
    })) : []),
    // Visibility's Local pages, when the company has them switched on (`localPlanning.ts`).
    ...await localSteps(ctx, cycle, companyWebsite, (operation, params, keyStartedAt, sendIndex) => planSharedPull(ctx, cycle, {
      operation, params, sentinel: "listing", websiteId: companyWebsite.websiteId, sendIndex, keyStartedAt,
    })),
    // AI demand is no longer bought (Anthony, 24 November 2026: "dont buy the stuff we retire"): its page was taken out
    // as its figure, a supplier's estimate, read as real counts from ChatGPT.
    // What Google's AI answers say of it and its rivals, monthly, when it has Brand radar on (`brandRadar.ts`).
    // Charged as a Brand radar reading, at its own price, not as one AI answer (26 November 2026).
    ...await radarSteps(ctx, cycle, companyWebsite, (params, keyStartedAt, sendIndex) => planSharedPull(ctx, cycle, {
      operation: findSeoOperation(RADAR_OPERATION)!, params, sentinel: "keyword", websiteId: companyWebsite.websiteId, sendIndex, keyStartedAt, charged: { kind: "brandRadar" },
    })),
    ...await chatGptRadarSteps(ctx, cycle, companyWebsite, (params, keyStartedAt, sendIndex) => planSharedPull(ctx, cycle, {
      operation: findSeoOperation(CHATGPT_RADAR_OPERATION)!, params, sentinel: "keyword", websiteId: companyWebsite.websiteId, sendIndex, keyStartedAt,
    })),
    // Pages across the web naming it and its rivals, weekly, when it has Web mentions on (`webMentions.ts`).
    ...await mentionSteps(ctx, cycle, companyWebsite, (operationId, params, keyStartedAt, sendIndex) => planSharedPull(ctx, cycle, {
      operation: findSeoOperation(operationId)!, params, sentinel: "keyword", websiteId: companyWebsite.websiteId, sendIndex, keyStartedAt,
    })),
    // And their reviews, when it has Reviews switched on (`reviewPlanning.ts`).
    ...await reviewSteps(ctx, cycle, companyWebsite, (operation, params, keyStartedAt, sendIndex) => planSharedPull(ctx, cycle, {
      operation, params, sentinel: "listing", websiteId: companyWebsite.websiteId, sendIndex, keyStartedAt,
    })),
  ];
  // The website's own figures, its keywords, links and the rest, are Visibility's.
  for (const websiteId of visibilityOn ? targets : []) {
    // A competitor gets only what benchmarking needs (`seoBuyingRules.ts`).
    const competitor = isTrackedHold(holdOf.get(websiteId) ?? companyWebsite);
    for (const operation of seoSiteOperations()) {
      if (competitor && !boughtForCompetitor(operation.id)) continue;
      // Every keyword and every link are as many requests as the
      // website's limit allows, not one (`sitePagedLists.ts`).
      if (pagedListOf(operation.id)) {
        steps.push(async (sendIndex) => await planPagedList(ctx, {
          cycle, schedule, companyWebsite, hold: holdOf.get(websiteId) ?? companyWebsite, websiteId, operation, sendIndex, now, runDays, competitor,
        }));
        continue;
      }
      steps.push(async (sendIndex) => {
        const result = await planPull(ctx, { cycle, schedule, companyWebsite, websiteId, operationId: operation.id, sendIndex, now, runDays });
        return { planned: result === "PLANNED" ? 1 : 0, reused: result === "REUSED" ? 1 : 0 };
      });
    }
  }
  // Last, Google's top 20 for its topics' keywords, while Insights is on (`topicResults.ts`): after everything
  // Visibility buys, so a run that reaches its ceiling stops short of these and never of a website's own figures.
  if (!first && !isTrackedHold(companyWebsite) && await insightsOn(ctx, cycle.companyId)) steps.push(...await topicSteps(ctx, cycle, companyWebsite, visibilityOn));
  return steps;
}

/**
 * Google's top 20 for each keyword of the topics a website's newest topic map measures, one step a keyword. A keyword
 * on its Tracked keywords list is checked a hundred deep in this run already, and one whose page anyone bought this
 * month is used again: each step looks for it before it buys. Keyed by the month and shared, like a tracked search.
 */
async function topicSteps(
  ctx: MutationCtx,
  cycle: Doc<"seoCollectionCycles">,
  companyWebsite: Doc<"companyWebsites">,
  trackedChecked: boolean,
): Promise<PlanStep[]> {
  const operation = findSeoOperation(TOPIC_RESULTS_OPERATION);
  if (!operation) return [];
  const keywords = await topicKeywordsToBuy(ctx, companyWebsite);
  if (keywords.length === 0) return [];
  const tracked = new Set(trackedChecked
    ? (await holdSearches(ctx, companyWebsite._id, SEO_KEYWORD_CHECKS_PER_WEBSITE, { activeOnly: true })).map((search) => search.keyword)
    : []);
  const locationCode = listPlace(companyWebsite);
  const monthStart = monthStartOf(cycle.startedAt);
  return keywords.filter((keyword) => !tracked.has(keyword)).map((keyword) => async (sendIndex: number) => {
    if (await pageThisMonth(ctx, keyword, locationCode, monthStart)) return { planned: 0, reused: 0 };
    return counted(await planSharedPull(ctx, cycle, {
      operation, params: topicResultsParams(keyword, { locationCode }), sentinel: "keyword", websiteId: companyWebsite.websiteId, sendIndex, keyStartedAt: monthStart,
    }));
  });
}

// Where a failed request may be asked again the same day: `seoPullReuse.ts`.
export { reusableByKey };

/**
 * One paid call per question per engine, for one website — one step a question.
 *
 * The fourth cost shape, and the one the plan allowance meters. What makes it
 * affordable is the same trick as one row per host: the key is the question,
 * the engine and the place, so two companies asking the same thing in the same
 * place today buy one answer between them, and each reads its own citations
 * out of it through its own cycle line.
 *
 * Reuse here is by exact key only, never by freshness. A ranking is a fact
 * about a site that changes slowly; an AI answer is a fact about a day, and
 * yesterday's answer to "who is the best plumber" is not today's.
 *
 * Held to the cycle's ceiling like every other call: questions were the one
 * kind planned past it (reliability plan 3.2).
 */
async function questionSteps(
  ctx: MutationCtx,
  cycle: Doc<"seoCollectionCycles">,
  companyWebsite: Doc<"companyWebsites">,
): Promise<PlanStep[]> {
  /*
    This company's own questions (docs/plans/active/private-tracking-lists-plan.md):
    the list is the company's, and only its own list may spend its money. Two
    companies asking the same question still buy one answer — the key below
    carries the question and the place, never the list.

    It plans per company website rather than per host, because the *place* is
    the watcher's: the same question asked for Leeds and for London is two
    different purchases, and that is what the key carries.
  */
  // As many as the website's limit asks for (`fanOutLimits.ts`), never more than a page can plan.
  const limits = await readFanOutLimits(ctx, companyWebsite.companyId, companyWebsite._id);
  const prompts = await holdQuestions(ctx, companyWebsite._id, Math.min(MAX_PROMPTS_PER_WEBSITE, limits.promptsPerSite), { activeOnly: true });

  // The two apps read as shown, and Google AI Mode asked, only while the company has "AI apps" on (D5, D16).
  const appsOn = await partIsOn(ctx, companyWebsite.companyId, "aiApps");
  // Google's own fan-outs for each question's topic (FA8): off unless the
  // company or the website chose how many of Google's AI Overviews to buy.
  const googleRows = limits.googleSearchesRead;
  const google = googleRows > 0 ? findSeoOperation(AI_OVERVIEW_FAN_OUT_OPERATION) : null;

  return prompts.map((prompt) => async (startIndex: number, room: number) => {
    let planned = 0;
    let reused = 0;
    // Charged by the question checked, whatever number of assistants it goes to (`creditQuestionChecked`).
    const charged = { kind: "questionChecks", question: prompt._id } as const;
    const done = async (capped: boolean) => {
      if (planned + reused > 0) await creditQuestionChecked(ctx, cycle, companyWebsite.websiteId);
      return { planned, reused, ...(capped ? { capped } : {}) };
    };
    for (const engine of prompt.engines) {
      const ask = aiAskFor(engine, prompt.prompt, companyWebsite.locationCode, appsOn);
      if (!ask) continue;
      if (planned >= room) return await done(true);

      const outcome = await planSharedPull(ctx, cycle, {
        operation: ask.operation,
        params: ask.params,
        // A question has no website of its own — the same question from two
        // companies is one purchase. The params carry the text and the place.
        sentinel: "prompt",
        websiteId: companyWebsite.websiteId,
        sendIndex: startIndex + planned,
        charged,
      });
      if (outcome.reused) reused += 1;
      else planned += 1;
    }
    const topic = google ? googleTopicOf(prompt.prompt) : "";
    if (google && topic) {
      if (planned >= room) return await done(true);
      const outcome = await planSharedPull(ctx, cycle, {
        operation: google,
        params: aiOverviewFanOutParams(topic, companyWebsite.locationCode, googleRows),
        sentinel: "prompt",
        websiteId: companyWebsite.websiteId,
        sendIndex: startIndex + planned,
        // Held for its 30 days, not a day: one purchase a period, shared.
        keyStartedAt: aiOverviewPeriodStart(cycle.startedAt),
        charged,
      });
      if (outcome.reused) reused += 1;
      else planned += 1;
    }
    return await done(false);
  });
}

/**
 * A website's buyer questions (`insightQuestionPanels`, 40 a website), asked at every check as its tracked questions are
 * (generative-search-buyer-questions-plan-2026-12-04.md, B2; Anthony picked "Asked at every check" on 4 December 2026).
 * One step a question: one answer an assistant, keyed as a tracked question's is, so the same words asked from the same
 * place on the same day are bought once for everyone. Charged at a tracked question's price, one unit a question whatever
 * number of assistants it goes to, and given back if every answer fails (the line's `buyerQuestion`). They don't count
 * towards the questions the website can track. A buyer question that's also tracked is asked once, as tracked. They buy
 * no Google fan-outs.
 */
async function buyerQuestionSteps(
  ctx: MutationCtx,
  cycle: Doc<"seoCollectionCycles">,
  companyWebsite: Doc<"companyWebsites">,
): Promise<PlanStep[]> {
  const panel = await holdBuyerQuestions(ctx, companyWebsite._id);
  if (!panel) return [];
  const tracked = new Set((await holdQuestions(ctx, companyWebsite._id, MAX_PROMPTS_PER_WEBSITE, { activeOnly: true })).map((row) => row.prompt));
  const appsOn = await partIsOn(ctx, companyWebsite.companyId, "aiApps");
  const questions = panel.questions.slice(0, PANEL_SIZE).filter((question) => !tracked.has(question.prompt));

  return questions.map((question) => async (startIndex: number, room: number) => {
    let planned = 0;
    let reused = 0;
    const charged = { kind: "questionChecks", buyerQuestion: question.prompt } as const;
    const done = async (capped: boolean) => {
      if (planned + reused > 0) await creditQuestionChecked(ctx, cycle, companyWebsite.websiteId);
      return { planned, reused, ...(capped ? { capped } : {}) };
    };
    for (const engine of AI_ENGINES) {
      const ask = aiAskFor(engine, question.prompt, companyWebsite.locationCode, appsOn);
      if (!ask) continue;
      if (planned >= room) return await done(true);
      const outcome = await planSharedPull(ctx, cycle, {
        operation: ask.operation,
        params: ask.params,
        sentinel: "prompt",
        websiteId: companyWebsite.websiteId,
        sendIndex: startIndex + planned,
        charged,
      });
      if (outcome.reused) reused += 1;
      else planned += 1;
    }
    return await done(false);
  });
}

/**
 * Check where every site ranks for the searches on this company's list for
 * the website — one step a search.
 *
 * The company's own list (docs/plans/active/private-tracking-lists-plan.md),
 * asked once between everyone tracking the same phrase from the same place:
 * the key carries the search and the place and no website or list, so two
 * companies — or two hosts — tracking one phrase in one town share the page,
 * and the parse files a position for every known site on it.
 *
 * Paused searches are not asked, nor fan-out queries ticked past their limit;
 * each fan-out query's first check follows (`fanOutFirstCheckSteps.ts`).
 * Running out of the cycle's ceiling stops here and says so, like every other
 * planner.
 */
async function searchSteps(
  ctx: MutationCtx,
  cycle: Doc<"seoCollectionCycles">,
  companyWebsite: Doc<"companyWebsites">,
  wanted: { tracked: boolean; firstChecks: boolean },
): Promise<PlanStep[]> {
  const operation = findSeoOperation(SEO_KEYWORD_CHECK_OPERATION);
  if (!operation) return [];

  // The website's tracked keywords limit (`fanOutLimits.ts`): lowered below the list, its oldest that many.
  const { trackedPerSite, fanOutTrackedPerSite } = await readFanOutLimits(ctx, companyWebsite.companyId, companyWebsite._id);
  const searches = await holdSearches(ctx, companyWebsite._id, Math.min(SEO_KEYWORD_CHECKS_PER_WEBSITE, trackedPerSite), { activeOnly: true });
  const checked = withinFanOutLimit(searches, fanOutTrackedPerSite);
  const check = (charged?: PlanCharge) => async (keyword: string, sendIndex: number) => await planSharedPull(ctx, cycle, {
    operation, params: seoKeywordCheckParams(keyword, { locationCode: companyWebsite.locationCode }), sentinel: "keyword", websiteId: companyWebsite.websiteId, sendIndex, charged,
  });
  const listed = wanted.tracked ? checked : [];
  return [
    ...listed.map((search) => async (sendIndex: number) => counted(await check()(search.keyword, sendIndex))),
    // A fan-out query's first check is part of checking the questions: charged with them (`creditKindOfLine`).
    ...(wanted.firstChecks ? await firstCheckSteps(ctx, companyWebsite, SEO_KEYWORD_CHECKS_PER_WEBSITE - listed.length, check({ kind: "questionChecks" })) : []),
  ];
}

/**
 * One pull that belongs to no single website, and the line that files it.
 *
 * A question and a search are both asked once for everyone: the key carries
 * the text and the place and a sentinel instead of a website, so the same one
 * from two companies — or two hosts — is one purchase. The line records it
 * against the website whose cycle asked, so that site's history is complete.
 */
/** A line charged by the tracked question checked, not as its request's kind: a question's answers and first checks. */
type PlanCharge =
  | { kind: "questionChecks"; question?: Id<"websiteQuestions">; buyerQuestion?: undefined }
  // A buyer question, by its words: charged as a tracked question is (generative-search-buyer-questions-plan-2026-12-04.md, B2).
  | { kind: "questionChecks"; question?: undefined; buyerQuestion: string }
  | { kind: "brandRadar"; question?: undefined; buyerQuestion?: undefined };

async function planSharedPull(
  ctx: MutationCtx,
  cycle: Doc<"seoCollectionCycles">,
  args: {
    operation: SeoOperation;
    params: Record<string, unknown>;
    sentinel: "prompt" | "keyword" | "listing";
    websiteId: Id<"websites">;
    sendIndex: number;
    /** What the key is dated by, when a purchase holds longer than a day; the run's start otherwise. */
    keyStartedAt?: number;
    charged?: PlanCharge;
  },
): Promise<PlannedCheck> {
  const idempotencyKey = buildSeoIdempotencyKey({
    operationId: args.operation.id,
    websiteId: args.sentinel,
    params: args.params,
    cycleStartedAt: args.keyStartedAt ?? cycle.startedAt,
  });

  const existing = await reusableByKey(ctx, idempotencyKey);

  const pullId = existing?._id ?? await ctx.db.insert("seoDataPulls", {
    operationId: args.operation.id,
    family: args.operation.family,
    mode: args.operation.mode,
    companyId: cycle.companyId,
    taskArgsJson: JSON.stringify(args.params),
    status: "PENDING",
    tag: idempotencyKey,
    idempotencyKey,
    cycleId: cycle._id,
    dueAt: cycle.startedAt + args.sendIndex * SEO_DUE_SPACING_MS,
    attempts: 0,
    costUsd: 0,
    sandbox: false,
    ...(cycle.agentRunId ? { agentRunId: cycle.agentRunId } : {}),
    submittedAt: Date.now(),
  });

  const lineId = await ctx.db.insert("seoCycleLines", {
    cycleId: cycle._id,
    companyId: cycle.companyId,
    websiteId: args.websiteId,
    operationId: args.operation.id,
    pullId,
    reused: Boolean(existing),
    ...(args.charged ? { creditKind: args.charged.kind } : {}),
    ...(args.charged?.question ? { question: args.charged.question } : {}),
    ...(args.charged?.buyerQuestion ? { buyerQuestion: args.charged.buyerQuestion } : {}),
    createdAt: Date.now(),
  });
  // Charged at the full price, bought or reused (usage-credits-plan.md).
  await creditCycleLine(ctx, cycle, args.websiteId, existing ?? { family: args.operation.family, taskArgsJson: JSON.stringify(args.params), costUsd: 0, status: "PENDING" }, Boolean(existing), lineId, args.charged?.kind);

  return { reused: Boolean(existing), pullId, pull: existing };
}

/**
 * Read one more row than the page needs, so "is there another page" is known
 * without a second query.
 */
const PAGE_SLACK = 1;


/**
 * The reuse ladder, in the order money is saved.
 *
 * 1. A finished pull this asker would still call fresh. Costs nothing.
 * 2. A pull already on its way for the same question today. Costs nothing, and
 *    catches two companies whose cycles land in the same hour.
 * 3. Otherwise, plan one.
 *
 * Rungs one and two are matched differently on purpose. Freshness has to look
 * across days — Monday's answer serves Wednesday's asker — so it is found by
 * website and operation and then judged by the asker's own schedule. An
 * in-flight duplicate is only ever *today's*, so it is found by the exact
 * idempotency key, which carries the date.
 */
async function planPull(
  ctx: MutationCtx,
  args: {
    cycle: Doc<"seoCollectionCycles">;
    schedule: Doc<"schedules"> | null;
    companyWebsite: Doc<"companyWebsites">;
    websiteId: Id<"websites">;
    operationId: string;
    sendIndex: number;
    now: Date;
    /** How far apart this website's runs come, in days. */
    runDays: number;
  },
): Promise<"REUSED" | "PLANNED" | "SKIPPED"> {
  const operation = findSeoOperation(args.operationId);
  if (!operation) return "SKIPPED";

  const website = await ctx.db.get(args.websiteId);
  if (!website) return "SKIPPED";

  // Asked from the watcher's place. For a rival that is the place of the site
  // it is compared with, which is the hold being walked — the same place on
  // the same day, or the two are not a comparison.
  const params = seoSiteOperationParams(operation, website.host, {
    locationCode: args.companyWebsite.locationCode,
  });
  // A call with its own cadence — a weekly or monthly link list — is held for
  // that long whatever this cycle's own cadence: a week-old list is this
  // week's list. The same call, asked the same way.
  const held = await heldByOwnCadence(ctx, operation, args.websiteId, args.now, JSON.stringify(params), { runDays: args.runDays });
  if (held) {
    await writeLine(ctx, args, held, true);
    return "REUSED";
  }

  const idempotencyKey = buildSeoIdempotencyKey({
    operationId: operation.id,
    websiteId: args.websiteId,
    params,
    cycleStartedAt: args.cycle.startedAt,
  });

  const fresh = await findFreshPull(ctx, { ...args, taskArgsJson: JSON.stringify(params) });
  if (fresh) {
    await writeLine(ctx, args, fresh._id, true);
    return "REUSED";
  }

  const inFlight = await ctx.db
    .query("seoDataPulls")
    .withIndex("by_idempotency", (q) => q.eq("idempotencyKey", idempotencyKey))
    .filter((q) =>
      q.or(
        q.eq(q.field("status"), "PENDING"),
        q.eq(q.field("status"), "CLAIMED"),
        q.eq(q.field("status"), "SUBMITTED"),
      ))
    .first();
  if (inFlight) {
    await writeLine(ctx, args, inFlight._id, true);
    return "REUSED";
  }

  const pullId = await ctx.db.insert("seoDataPulls", {
    operationId: operation.id,
    family: operation.family,
    mode: operation.mode,
    target: website.host,
    websiteId: args.websiteId,
    companyId: args.cycle.companyId,
    taskArgsJson: JSON.stringify(params),
    status: "PENDING",
    tag: idempotencyKey,
    idempotencyKey,
    cycleId: args.cycle._id,
    // Spread across the cycle rather than fired together. One line, and it is
    // the whole of this pipeline's rate limiting and tenant fairness.
    dueAt: args.cycle.startedAt + args.sendIndex * SEO_DUE_SPACING_MS,
    attempts: 0,
    costUsd: 0,
    sandbox: false,
    agentRunId: args.cycle.agentRunId,
    submittedAt: Date.now(),
  });

  await writeLine(ctx, args, pullId, false);
  return "PLANNED";
}

/**
 * A website's long list for this cycle — every keyword, or every link: nothing
 * when its limit (its own, else its company's) is no more than an everyday
 * call already brings; else the site's whole list when it is due, or only
 * the everyday check's first pages when it is not. A list is sized in its own
 * unit — the keyword list's limits count searches, however many rows they
 * take (`listPagesFor` in `sitePagedLists.ts`) — and whatever the estimate,
 * the pages still short are asked for as each answer lands
 * (`queueListPages`).
 */
async function planPagedList(
  ctx: MutationCtx,
  args: {
    cycle: Doc<"seoCollectionCycles">;
    schedule: Doc<"schedules"> | null;
    /** The hold being walked, whose place a rival is asked from. */
    companyWebsite: Doc<"companyWebsites">;
    /** The target's own hold, whose limit it keeps — the walked hold, or a rival's. */
    hold: Doc<"companyWebsites">;
    websiteId: Id<"websites">;
    operation: SeoOperation;
    sendIndex: number;
    now: Date;
    /** How far apart this website's runs come, in days. */
    runDays: number;
    /** The target is a competitor: its own cadence, and only its keyword list's top 1,000. */
    competitor: boolean;
  },
): Promise<{ planned: number; reused: number }> {
  const operation = asBoughtFor(args.operation, args.competitor);
  const list = pagedListOf(operation.id);
  const website = await ctx.db.get(args.websiteId);
  if (!list || !website) return { planned: 0, reused: 0 };
  const limits = await readSiteDataLimits(ctx, args.cycle.companyId, args.hold._id);
  const limit = listLimitOf(list, limits);
  if (limit <= list.coveredUpTo) return { planned: 0, reused: 0 };

  const lineArgs = { cycle: args.cycle, websiteId: args.websiteId, operationId: operation.id };
  const place = args.companyWebsite.locationCode ?? DEFAULT_LOCATION_CODE;
  const countField = list.count;
  const counted = countField === null ? null : (await ctx.db
    .query("siteDaySummaries")
    .withIndex("by_site_day", (q) => q.eq("websiteId", args.websiteId).eq("locationCode", place))
    .order("desc")
    .take(LIST_COUNT_DAYS))
    .map((row) => row[countField])
    .find((count): count is number => typeof count === "number") ?? null;
  // The site's last list says how many rows its searches take; its latest
  // count says, at least, how many there are.
  const shape = list.unit === "searches"
    ? await readListShape(ctx, args.websiteId, place)
    : { segments: [], totalRows: counted, totalSearches: null };
  if (list.unit === "searches" && shape.totalSearches === null) shape.totalSearches = counted;

  // The whole list when it is due — a site never counted, or no whole list
  // at this company's limit inside the list's cadence — else the everyday
  // check's first pages alone.
  // A competitor's keyword list is its top 1,000 — one page, once a month, no
  // everyday pages (finish-off plan, items 6b and 6c). Its reach is none, so
  // it never queues a second page (`queueListPages`) and never stands for an
  // own website's whole list (`wholeListDue`).
  const firstPageOnly = args.competitor && competitorFirstPageOnly(operation.id);
  const everyday = firstPageOnly ? 0 : everyRunReach(list, limits);
  const due = firstPageOnly || !list.everyRun || counted === null || await wholeListDue(ctx, operation, args.websiteId, place, limit, args.now, args.runDays);
  const reach = firstPageOnly ? 0 : due ? limit : everyday;
  const everydayEnds = listPagesFor(list, everyday, shape).reduce((end, page) => Math.max(end, page.offset + page.limit), 0);
  const pages = firstPageOnly
    ? [{ page: { offset: 0, limit: COMPETITOR_KEYWORD_ROWS }, eachRun: false }]
    : listPagesFor(list, reach, shape).map((page) => ({ page, eachRun: everyday > 0 && page.offset < everydayEnds }));

  let planned = 0;
  let reused = 0;
  for (const { page, eachRun } of pages) {
    const params = pagedListParams(operation.id, website.host, args.companyWebsite.locationCode, page);
    if (!params) break;
    // Each page is held on its own: this page, from this place, answered or on
    // its way inside the list's cadence. A sandbox answer or a failure is
    // never served. A page bought every run holds an answer only while it is
    // fresh (`heldForDays`), as a call bought every run does, and one still on
    // its way is shared rather than bought twice.
    const held = await heldByOwnCadence(ctx, operation, args.websiteId, args.now, JSON.stringify(params), { runDays: args.runDays, everyRunPage: eachRun && !due })
      // Or a page not yet due by this company's schedule, as a single call's
      // answer is served (`findFreshPull`).
      ?? (await findFreshPull(ctx, { ...args, operationId: operation.id, taskArgsJson: JSON.stringify(params) }))?._id;
    if (held) {
      await writeLine(ctx, lineArgs, held, true);
      reused += 1;
      continue;
    }
    const idempotencyKey = buildSeoIdempotencyKey({
      operationId: operation.id,
      websiteId: args.websiteId,
      params,
      cycleStartedAt: args.cycle.startedAt,
    });
    const pullId = await ctx.db.insert("seoDataPulls", {
      operationId: operation.id,
      family: operation.family,
      mode: operation.mode,
      target: website.host,
      websiteId: args.websiteId,
      companyId: args.cycle.companyId,
      taskArgsJson: JSON.stringify(params),
      status: "PENDING",
      tag: idempotencyKey,
      idempotencyKey,
      cycleId: args.cycle._id,
      dueAt: args.cycle.startedAt + (args.sendIndex + planned) * SEO_DUE_SPACING_MS,
      attempts: 0,
      costUsd: 0,
      sandbox: false,
      agentRunId: args.cycle.agentRunId,
      // How far this run means to buy the list, in its own unit: the pages
      // each answer queues stop there.
      listReach: reach,
      ...(eachRun ? { eachRun: true } : {}),
      submittedAt: Date.now(),
    });
    await writeLine(ctx, lineArgs, pullId, false);
    planned += 1;
  }
  return { planned, reused };
}

async function writeLine(
  ctx: MutationCtx,
  args: {
    cycle: Doc<"seoCollectionCycles">;
    websiteId: Id<"websites">;
    operationId: string;
  },
  pullId: Id<"seoDataPulls">,
  reused: boolean,
) {
  const lineId = await ctx.db.insert("seoCycleLines", {
    cycleId: args.cycle._id,
    companyId: args.cycle.companyId,
    websiteId: args.websiteId,
    operationId: args.operationId,
    pullId,
    reused,
    createdAt: Date.now(),
  });
  await creditCycleLine(ctx, args.cycle, args.websiteId, pullId, reused, lineId);
}
