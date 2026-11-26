import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, internalQuery, type MutationCtx, type QueryCtx } from "./_generated/server";
import { moduleMutation, moduleQuery } from "./tenantFunctions";
import { MENU_FEATURES } from "./utils/coreModules";
import { requireMySite } from "./siteAccess";
import { appError } from "./utils/appError";
import { bookStep, closeStep, stepKey } from "./collectionSteps";
import { closeRoleRun, writeRunLine } from "./roleRuns";
import { ensureTeam } from "./insightsTeam";
import { structureFactsValidator, type StructureFacts } from "./utils/structureReview";
import {
  REVIEWER_ROLE, pageWordsValidator, planWordsValidator, sectionWordsValidator, type PageWords, type PlanWords, type SectionWords,
} from "./utils/structureReviewWords";

/**
 * The site structure review's records (site-structure-review-plan-2026-11-26.md): Hakken's team makes one, it's made in
 * steps (`structureReviewRun.ts`), and it waits for the team's approval. The client's users see only an approved one;
 * the team sees the newest, whatever it's doing. Read through the caller's own website (tenant isolation).
 */

type Reader = Pick<QueryCtx, "db">;

/** The step chain of one website's review: one at a time. */
export const reviewKey = (holdId: Id<"companyWebsites">) => stepKey("STRUCTURE", holdId);

/** The arguments every step of a review is started with; `place` is where it's got to. */
export const reviewStepArgs = {
  reviewId: v.id("structureReviews"),
  runId: v.id("agentRuns"),
  workflowExecutionId: v.id("workflowExecutions"),
  holdId: v.id("companyWebsites"),
  companyId: v.id("companies"),
  host: v.string(),
  place: v.string(),
};

const isTeam = (user: { role?: string }) => user.role === "SUPER_ADMIN";

// ---------------------------------------------------------------------------------------------------------------------
// Making and approving

/** Make a new review of a website: Hakken's team only. One at a time; pressing again while one is made returns it. */
export const makeStructureReview = moduleMutation({
  module: MENU_FEATURES.insights,
  args: { siteId: v.id("companyWebsites") },
  returns: v.id("structureReviews"),
  handler: async (ctx, args) => {
    if (!isTeam(ctx.user)) throw appError("UNAUTHORIZED", "Only a super admin makes a site structure review.");
    const { hold, website } = await requireMySite(ctx, args.siteId);
    return await startReview(ctx, hold, website, ctx.userId);
  },
});

/**
 * Make a review of one website from the command line, for an operator on the dev deployment
 * (`npx convex run structureReviews:makeStructureReviewInternal '{"holdId": …}'`): the same as Make a review, with no
 * page to press it on. Internal, so only the deployment's own tools reach it.
 */
export const makeStructureReviewInternal = internalMutation({
  args: { holdId: v.id("companyWebsites") },
  returns: v.id("structureReviews"),
  handler: async (ctx, args) => {
    const hold = await ctx.db.get(args.holdId);
    const website = hold ? await ctx.db.get(hold.websiteId) : null;
    if (!hold || !website) throw appError("NOT_FOUND", "That website isn't held.");
    return await startReview(ctx, hold, website, undefined);
  },
});

/**
 * Start a review that couldn't be made again from one of its steps (`FACTS`, `SECTIONS:n`, `PAGES:n`, `PLAN`), under a
 * new run of the reviewer's, keeping every word it saved before that step: for an operator on the dev deployment, so a
 * review that stopped at its plan doesn't pay again for its pages (the second More Handles review, 26 November 2026).
 */
export const resumeStructureReviewInternal = internalMutation({
  args: { reviewId: v.id("structureReviews"), place: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const review = await ctx.db.get(args.reviewId);
    if (!review) throw appError("NOT_FOUND", "That review isn't held.");
    if (review.status !== "FAILED") throw appError("CONFLICT", "Only a review that couldn't be made is started again.");
    if (!/^(FACTS|PLAN|SECTIONS:\d+|PAGES:\d+)$/.test(args.place)) throw appError("INVALID_INPUT", "Start it at FACTS, SECTIONS:n, PAGES:n or PLAN.");
    const making = await ctx.db.query("structureReviews").withIndex("by_hold_status", (q) => q.eq("companyWebsiteId", review.companyWebsiteId).eq("status", "MAKING")).first();
    if (making) throw appError("CONFLICT", "Another review of this website is being made.");
    const { runId, workflowExecutionId } = await newRun(ctx, review.companyId, review.host, undefined);
    await ctx.db.patch(review._id, { status: "MAKING", runId, place: args.place, failedWhy: undefined });
    const stepArgs = { reviewId: review._id, runId, workflowExecutionId, holdId: review.companyWebsiteId, companyId: review.companyId, host: review.host, place: args.place };
    await bookStep(ctx, { key: reviewKey(review.companyWebsiteId), chain: "STRUCTURE", runId, args: stepArgs, place: args.place });
    return null;
  },
});

/** The reviewer's run for one review, with its workflow record, so its calls and their cost are kept on it. */
async function newRun(ctx: MutationCtx, companyId: Id<"companies">, host: string, userId: Id<"users"> | undefined) {
  await ensureTeam(ctx);
  const agent = await ctx.db.query("agents").withIndex("by_system_key", (q) => q.eq("systemKey", REVIEWER_ROLE)).first();
  if (!agent) throw appError("NOT_CONFIGURED", "The Site structure reviewer isn't set up.");
  if (agent.isActive === false) throw appError("CONFLICT", "The Site structure reviewer is switched off in Admin, Agents.");
  const now = Date.now();
  const runId = await ctx.db.insert("agentRuns", {
    agentId: agent._id, triggerType: "MANUAL", objective: `Write the site structure review of ${host}.`, title: `Site structure review: ${host}`,
    status: "RUNNING", companyId, startedAt: now, updatedAt: now,
  });
  const workflowExecutionId = await ctx.db.insert("workflowExecutions", {
    companyId, agentId: agent._id, agentRunId: runId, status: "RUNNING", triggerType: "MANUAL", startedAt: now, ...(userId ? { startedBy: userId } : {}),
  });
  return { runId, workflowExecutionId };
}

/** A new review of a website, started: one at a time, so a review already being made is returned instead. */
async function startReview(ctx: MutationCtx, hold: Doc<"companyWebsites">, website: Doc<"websites">, userId: Id<"users"> | undefined): Promise<Id<"structureReviews">> {
  const making = await ctx.db.query("structureReviews").withIndex("by_hold_status", (q) => q.eq("companyWebsiteId", hold._id).eq("status", "MAKING")).first();
  if (making) return making._id;
  const host = website.displayHost ?? website.host;
  const now = Date.now();
  const { runId, workflowExecutionId } = await newRun(ctx, hold.companyId, host, userId);
  const reviewId = await ctx.db.insert("structureReviews", {
    companyId: hold.companyId, companyWebsiteId: hold._id, status: "MAKING", runId, host, startedAt: now, ...(userId ? { startedBy: userId } : {}), place: "FACTS",
  });
  const stepArgs = { reviewId, runId, workflowExecutionId, holdId: hold._id, companyId: hold.companyId, host, place: "FACTS" };
  await bookStep(ctx, { key: reviewKey(hold._id), chain: "STRUCTURE", runId, args: stepArgs, place: "FACTS" });
  return reviewId;
}

/** Approve a review and send it to the client: their users then see it in Insights. Hakken's team only. */
export const approveStructureReview = moduleMutation({
  module: MENU_FEATURES.insights,
  args: { siteId: v.id("companyWebsites"), reviewId: v.id("structureReviews") },
  returns: v.null(),
  handler: async (ctx, args) => {
    if (!isTeam(ctx.user)) throw appError("UNAUTHORIZED", "Only a super admin approves a site structure review.");
    const { hold } = await requireMySite(ctx, args.siteId);
    const review = await ctx.db.get(args.reviewId);
    if (!review || review.companyWebsiteId !== hold._id) throw appError("NOT_FOUND", "That review isn't one of this website's.");
    if (review.status === "APPROVED") return null;
    if (review.status !== "WAITING") throw appError("CONFLICT", "Only a finished review can be approved.");
    await ctx.db.patch(review._id, { status: "APPROVED", approvedAt: Date.now(), approvedBy: ctx.userId });
    return null;
  },
});

// ---------------------------------------------------------------------------------------------------------------------
// Reading

const reviewMetaValidator = v.object({
  _id: v.id("structureReviews"),
  status: v.union(v.literal("MAKING"), v.literal("WAITING"), v.literal("APPROVED"), v.literal("FAILED")),
  host: v.string(),
  startedAt: v.number(),
  place: v.union(v.string(), v.null()),
  madeAt: v.union(v.number(), v.null()),
  approvedAt: v.union(v.number(), v.null()),
  failedWhy: v.union(v.string(), v.null()),
});
const metaOf = (review: Doc<"structureReviews">) => ({
  _id: review._id, status: review.status, host: review.host, startedAt: review.startedAt, place: review.place ?? null,
  madeAt: review.madeAt ?? null, approvedAt: review.approvedAt ?? null, failedWhy: review.failedWhy ?? null,
});

export type ReviewWords = { facts: StructureFacts | null; sections: SectionWords[]; pages: PageWords[]; plan: PlanWords | null };

/**
 * The most parts a review saves: its facts, a few steps of parts' words, one batch of pages for each of at most 13
 * sections (`MOST_SECTIONS` and the smaller ones) and its plan. Read bounded, well past that.
 */
const MOST_PARTS = 40;

/** A review's facts and every word saved for it so far. */
export async function readReview(ctx: Reader, reviewId: Id<"structureReviews">): Promise<ReviewWords> {
  const parts = await ctx.db.query("structureReviewParts").withIndex("by_review_kind_part", (q) => q.eq("reviewId", reviewId)).take(MOST_PARTS);
  const order = (left: Doc<"structureReviewParts">, right: Doc<"structureReviewParts">) => left.part - right.part;
  return {
    facts: parts.find((part) => part.kind === "FACTS")?.facts ?? null,
    sections: parts.filter((part) => part.kind === "SECTIONS").sort(order).flatMap((part) => part.sections ?? []),
    pages: parts.filter((part) => part.kind === "PAGES").sort(order).flatMap((part) => part.pages ?? []),
    plan: parts.find((part) => part.kind === "PLAN")?.plan ?? null,
  };
}

/** The newest of a website's reviews in one of the given states. */
async function newest(ctx: Reader, holdId: Id<"companyWebsites">, statuses: ReadonlyArray<Doc<"structureReviews">["status"]>) {
  let found: Doc<"structureReviews"> | null = null;
  for (const status of statuses) {
    const one = await ctx.db.query("structureReviews").withIndex("by_hold_status", (q) => q.eq("companyWebsiteId", holdId).eq("status", status)).order("desc").first();
    if (one && (!found || one.startedAt > found.startedAt)) found = one;
  }
  return found;
}

/**
 * A website's review for its page: for the client's users, the newest approved; for Hakken's team, the newest made
 * (waiting or approved), with the one being made and the newest that failed beside it.
 */
export const structureReview = moduleQuery({
  module: MENU_FEATURES.insights,
  args: { siteId: v.id("companyWebsites") },
  returns: v.object({
    team: v.boolean(),
    /** The client's name, for Approve and send. */
    client: v.string(),
    shown: v.union(v.null(), v.object({
      review: reviewMetaValidator,
      facts: structureFactsValidator,
      sections: v.array(sectionWordsValidator),
      pages: v.array(pageWordsValidator),
      plan: v.union(planWordsValidator, v.null()),
    })),
    making: v.union(v.null(), reviewMetaValidator),
    failed: v.union(v.null(), reviewMetaValidator),
  }),
  handler: async (ctx, args) => {
    const { hold, company, website } = await requireMySite(ctx, args.siteId);
    const team = isTeam(ctx.user);
    const shownReview = await newest(ctx, hold._id, team ? ["WAITING", "APPROVED"] : ["APPROVED"]);
    const words = shownReview ? await readReview(ctx, shownReview._id) : null;
    const making = team ? await newest(ctx, hold._id, ["MAKING"]) : null;
    const failed = team ? await newest(ctx, hold._id, ["FAILED"]) : null;
    return {
      team,
      client: company?.name ?? website.displayHost ?? website.host,
      shown: shownReview && words?.facts
        ? { review: metaOf(shownReview), facts: words.facts, sections: words.sections, pages: words.pages, plan: words.plan }
        : null,
      making: making ? metaOf(making) : null,
      failed: failed && (!shownReview || failed.startedAt > shownReview.startedAt) ? metaOf(failed) : null,
    };
  },
});

// ---------------------------------------------------------------------------------------------------------------------
// The run's saves

export const reviewForRun = internalQuery({
  args: { reviewId: v.id("structureReviews") },
  returns: v.object({
    status: v.union(v.literal("MAKING"), v.literal("WAITING"), v.literal("APPROVED"), v.literal("FAILED"), v.literal("GONE")),
    facts: v.union(structureFactsValidator, v.null()),
    sections: v.array(sectionWordsValidator),
    pages: v.array(pageWordsValidator),
    plan: v.union(planWordsValidator, v.null()),
  }),
  handler: async (ctx, args) => {
    const review = await ctx.db.get(args.reviewId);
    if (!review) return { status: "GONE" as const, facts: null, sections: [], pages: [], plan: null };
    return { status: review.status, ...(await readReview(ctx, args.reviewId)) };
  },
});

async function savePart(ctx: MutationCtx, reviewId: Id<"structureReviews">, kind: Doc<"structureReviewParts">["kind"], part: number, fields: Partial<Doc<"structureReviewParts">>) {
  const review = await ctx.db.get(reviewId);
  if (!review || review.status !== "MAKING") return;
  const held = await ctx.db.query("structureReviewParts").withIndex("by_review_kind_part", (q) => q.eq("reviewId", reviewId).eq("kind", kind).eq("part", part)).first();
  if (held) await ctx.db.replace(held._id, { reviewId, companyWebsiteId: review.companyWebsiteId, kind, part, ...fields });
  else await ctx.db.insert("structureReviewParts", { reviewId, companyWebsiteId: review.companyWebsiteId, kind, part, ...fields });
}

export const saveFacts = internalMutation({
  args: { reviewId: v.id("structureReviews"), facts: structureFactsValidator, next: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    await savePart(ctx, args.reviewId, "FACTS", 0, { facts: args.facts });
    await ctx.db.patch(args.reviewId, { place: args.next });
    return null;
  },
});

export const saveWords = internalMutation({
  args: {
    reviewId: v.id("structureReviews"),
    part: v.number(),
    sections: v.optional(v.array(sectionWordsValidator)),
    pages: v.optional(v.array(pageWordsValidator)),
    plan: v.optional(planWordsValidator),
    next: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    if (args.sections) await savePart(ctx, args.reviewId, "SECTIONS", args.part, { sections: args.sections });
    if (args.pages) await savePart(ctx, args.reviewId, "PAGES", args.part, { pages: args.pages });
    if (args.plan) await savePart(ctx, args.reviewId, "PLAN", 0, { plan: args.plan });
    const review = await ctx.db.get(args.reviewId);
    if (review?.status === "MAKING") await ctx.db.patch(args.reviewId, { place: args.next });
    return null;
  },
});

/** A line in the run's log, for what a step did or left out. */
export const reviewLine = internalMutation({
  args: { runId: v.id("agentRuns"), companyId: v.id("companies"), heading: v.string(), detail: v.string(), failed: v.boolean() },
  returns: v.null(),
  handler: async (ctx, args) => {
    await writeRunLine(ctx, args);
    return null;
  },
});

/** The review made: it waits for the team's approval, its run closes, and its chain ends. */
export const finishReview = internalMutation({
  args: { ...reviewStepArgs, booking: v.optional(v.number()), summary: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const review = await ctx.db.get(args.reviewId);
    if (review?.status === "MAKING") await ctx.db.patch(args.reviewId, { status: "WAITING", madeAt: Date.now(), place: "DONE" });
    await closeRoleRun(ctx, { runId: args.runId, workflowExecutionId: args.workflowExecutionId, status: "SUCCESS", summary: args.summary });
    await closeStep(ctx, reviewKey(args.holdId), args.booking);
    return null;
  },
});

/** Why a review couldn't be made, as the screen words it in the reader's language (insights.structure.failedWhy). */
export const FAILED_WHYS = ["NO_WEBSITE", "NO_SEARCH_CONSOLE", "NOT_BUILT", "STOPPED", "PLAN", "ERROR"] as const;
export type FailedWhy = (typeof FAILED_WHYS)[number];

/** The review couldn't be made: it keeps why, its run closes as failed with the detail, and its chain ends. */
export const failReview = internalMutation({
  args: { ...reviewStepArgs, booking: v.optional(v.number()), why: v.union(...FAILED_WHYS.map((why) => v.literal(why))), detail: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const review = await ctx.db.get(args.reviewId);
    if (review?.status === "MAKING") await ctx.db.patch(args.reviewId, { status: "FAILED", failedWhy: args.why });
    await closeRoleRun(ctx, { runId: args.runId, workflowExecutionId: args.workflowExecutionId, status: "FAILED", summary: args.detail });
    await closeStep(ctx, reviewKey(args.holdId), args.booking);
    return null;
  },
});

/** The reviewer as a team member: its model, its brief and its limit, from its agent. */
export const reviewerMember = internalQuery({
  args: {},
  returns: v.union(v.null(), v.object({
    role: v.string(), agentId: v.id("agents"), name: v.string(), isActive: v.boolean(), requestedModelId: v.optional(v.string()),
    instructions: v.string(), maxCostUsd: v.optional(v.number()), mode: v.union(v.literal("TEST"), v.literal("LIVE")),
  })),
  handler: async (ctx) => {
    const agent = await ctx.db.query("agents").withIndex("by_system_key", (q) => q.eq("systemKey", REVIEWER_ROLE)).first();
    if (!agent) return null;
    return {
      role: REVIEWER_ROLE, agentId: agent._id, name: agent.name, isActive: agent.isActive,
      ...(agent.modelSelectionMode === "inherit" ? {} : { requestedModelId: agent.modelId }),
      instructions: agent.systemPrompt ?? "",
      ...(agent.maxCostUsd !== undefined ? { maxCostUsd: agent.maxCostUsd } : {}),
      mode: agent.plannerMode ?? "TEST",
    };
  },
});
