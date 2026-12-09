"use node";

import { v } from "convex/values";
import { appError } from "./utils/appError";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalAction, type ActionCtx } from "./_generated/server";
import type { AskRun } from "./insightsAsk";
import { failureSummary } from "./roleRuns";
import { systemFor, writeBriefs, writeGroupAdvice, writerOf, type Line, type Timing } from "./topicalAuthorityRun";
import { BUSY_WAIT_MS, BUSY_WAITS, firstPage, isBusy, pageRows, type Advice, type BriefExtras, type TopicFacts } from "./utils/topicalAuthority";
import { groupPicks, groupStanding, type GroupFacts } from "./utils/topicGroupAdvice";
import { TOPIC_BRIEF, onePageMap, topQuestions } from "./utils/topicOnePage";
import { buildMonth } from "./utils/topicPages";
import { inBatches } from "./utils/topicMapBatches";

/**
 * The end of the monthly build, after it has planned, read and measured its topics (`topicMapRun.ts`): What to do for
 * each group of topics, one group a step, each its own run of the Topical Authority specialist with its own spend limit
 * (Anthony, 9 December 2026: the groups are the main topics, and "only create what to do for the main topics"). It's
 * written again only when the group's standing moved since last month; otherwise last month's is carried on, saying from
 * which build. Each topic's brief is written when someone first opens it (`writeOpenedBrief`).
 */

/**
 * Each step's time: a Convex action stops at ten minutes, and the build's watch begins a step again after thirteen
 * (`topicMap.STEP_STALLED_MS`). The first answer, its answer again whole where a step was missing, and its lines at
 * fault asked again, all in one step.
 */
const STEP_MS = 9 * 60 * 1000;
const GROUP_TIMING = { firstMs: 3.5 * 60 * 1000, againMs: 2.5 * 60 * 1000, mendMs: 1.5 * 60 * 1000 };
const BRIEF_TIMING = { firstMs: 4.5 * 60 * 1000, againMs: 2 * 60 * 1000, mendMs: 1.25 * 60 * 1000 };
const timingFrom = (startedAt: number, times: Omit<Timing, "deadline">): Timing => ({ ...times, deadline: startedAt + STEP_MS });
/** Google's questions a brief's outline lists at most. */
const BRIEF_QUESTIONS = 8;

const resultValidator = v.object({ ok: v.boolean(), buildId: v.id("insightTopicBuilds"), why: v.optional(v.string()) });
type Result = { ok: boolean; buildId: Id<"insightTopicBuilds">; why?: string };

/** The build's own log, and its failure, as the topic steps have them. */
function buildTools(ctx: ActionCtx, buildId: Id<"insightTopicBuilds">, runId: Id<"agentRuns">, companyId: Id<"companies">) {
  const line: Line = async (heading, detail, failed = false) => {
    await ctx.runMutation(internal.roleRuns.logRunLine, { runId, companyId, heading, detail, failed });
  };
  const fail = async (why: string): Promise<Result> => {
    await line("Stopped", why, true);
    await ctx.runMutation(internal.topicMap.finishBuildInternal, { buildId, status: "FAILED", why });
    await ctx.runMutation(internal.roleRuns.finishRoleRun, { runId, status: "FAILED", summary: why });
    return { ok: false, buildId, why };
  };
  return { line, fail };
}

function runLine(ctx: ActionCtx, runId: Id<"agentRuns">, companyId: Id<"companies">): Line {
  return async (heading, detail, failed = false) => {
    await ctx.runMutation(internal.roleRuns.logRunLine, { runId, companyId, heading, detail, failed });
  };
}

type Member = NonNullable<Parameters<typeof writerOf>[1]>;
type BuildState = { companyId: Id<"companies">; month: string; locationCode: number; sites: readonly { websiteId: Id<"websites">; host: string }[] };
type GroupState = { groupKey: string; facts: GroupFacts; waits: number; runId?: Id<"agentRuns"> };

/**
 * One group a step: its What to do, carried on from last month when nothing moved and written by the specialist when
 * something did. The last ends the build. While the AI is too busy, the step waits and comes back to the same group.
 */
export const adviseStep = internalAction({
  args: { buildId: v.id("insightTopicBuilds") },
  returns: resultValidator,
  handler: async (ctx, args): Promise<Result> => {
    const state = await ctx.runQuery(internal.topicMap.buildStateInternal, { buildId: args.buildId });
    if (!state || state.status !== "RUNNING" || !state.runId) return { ok: false, buildId: args.buildId, why: "The build isn't running." };
    const { line, fail } = buildTools(ctx, args.buildId, state.runId, state.companyId);
    try {
      const member = await ctx.runQuery(internal.topicalAuthority.specialistInternal, {});
      if (!member) return await fail("The Topical Authority specialist isn't made yet.");
      const groups = await ctx.runQuery(internal.topicAdvice.groupAdviceStateInternal, { buildId: args.buildId });
      const next = groups.find((group) => !group.done);
      if (next) {
        const said = await adviseGroup(ctx, args.buildId, state, member, next, line);
        if (said === "WAIT") {
          // The AI was too busy: the same group is asked again once the wait is over.
          await ctx.runMutation(internal.topicMap.stepInternal, { buildId: args.buildId, stage: "ADVISE", waitMs: BUSY_WAIT_MS });
          await ctx.scheduler.runAfter(BUSY_WAIT_MS, internal.topicAdviceRun.adviseStep, { buildId: args.buildId });
          return { ok: true, buildId: args.buildId };
        }
      }
      const left = groups.filter((group) => !group.done).length - (next ? 1 : 0);
      if (!left) return await finishBuild(ctx, args.buildId, state, await ctx.runQuery(internal.topicAdvice.groupAdviceStateInternal, { buildId: args.buildId }), line);
      await ctx.runMutation(internal.topicMap.stepInternal, { buildId: args.buildId, stage: "ADVISE" });
      await ctx.scheduler.runAfter(0, internal.topicAdviceRun.adviseStep, { buildId: args.buildId });
      return { ok: true, buildId: args.buildId };
    } catch (error) {
      return await fail(failureSummary(error));
    }
  },
});

/** One group's What to do: "WAIT" when the AI was too busy and the group is asked again after a wait, "DONE" otherwise. */
async function adviseGroup(ctx: ActionCtx, buildId: Id<"insightTopicBuilds">, state: BuildState, member: Member, group: GroupState, buildLine: Line): Promise<"WAIT" | "DONE"> {
  const startedAt = Date.now();
  const { groupKey, facts, waits } = group;
  const picks = groupPicks(facts);
  const standing = groupStanding(facts, picks);
  const host = state.sites[0]?.host ?? "";
  const previous = await ctx.runQuery(internal.topicAdvice.previousGroupAdviceInternal, { buildId, groupKey });
  if (previous && previous.standing === standing) {
    await ctx.runMutation(internal.topicAdvice.saveGroupAdviceInternal, { buildId, groupKey, advice: previous.advice, standing, carriedFrom: previous.buildId, ...(previous.faults ? { faults: previous.faults } : {}) });
    await buildLine(`What to do in ${facts.group}`, `Nothing moved in ${facts.group} since last month, so last month's What to do is carried on.`);
    return "DONE";
  }
  const runId = group.runId ?? await ctx.runMutation(internal.topicalAuthority.startTopicRunInternal, { companyId: state.companyId, host, topic: facts.group, part: "GROUP" });
  if (!runId) throw appError("MODULE_DISABLED", "The Topical Authority specialist is switched off in Admin → Agents.");
  const line = runLine(ctx, runId, state.companyId);
  const finish = async (status: "SUCCESS" | "FAILED", summary: string) => {
    await ctx.runMutation(internal.roleRuns.finishRoleRun, { runId, status, summary });
    await buildLine(`What to do in ${facts.group}`, summary, status === "FAILED");
  };
  const canWait = waits + 1 < BUSY_WAITS;
  const wait = async (why: string): Promise<"WAIT"> => {
    await ctx.runMutation(internal.topicAdvice.saveGroupAdviceInternal, { buildId, groupKey, waits: waits + 1, runId });
    await line("The AI was too busy to answer", `${why} It's asked again in ${BUSY_WAIT_MS / 60_000} minutes.`, true);
    await buildLine(`${facts.group} waits for the AI`, `The AI was too busy to answer (${waits + 1} of ${BUSY_WAITS} times). It's asked again in ${BUSY_WAIT_MS / 60_000} minutes.`, true);
    return "WAIT";
  };
  const run: AskRun = { runId, companyId: state.companyId, host };
  try {
    const system = await systemFor(ctx, member, line);
    const writer = await writerOf(ctx, member, state.companyId, line);
    const written = await writeGroupAdvice(ctx, run, writer, system, { facts, picks }, line, timingFrom(startedAt, GROUP_TIMING));
    if (!written.value && written.busy && canWait) return await wait(written.faults[0] ?? "");
    if (!written.value) {
      const why = written.busy
        ? `The AI was too busy to write it ${BUSY_WAITS} times, ${BUSY_WAIT_MS / 60_000} minutes apart: ${written.faults[0] ?? ""}`
        : `It didn't come back whole: ${written.faults.slice(0, 6).join(" ")}`;
      await ctx.runMutation(internal.topicAdvice.saveGroupAdviceInternal, { buildId, groupKey, failed: why, runId });
      await finish("FAILED", why);
      return "DONE";
    }
    if (written.faults.length) await line("Lines still at fault", written.faults.slice(0, 20).join(" "), true);
    await ctx.runMutation(internal.topicAdvice.saveGroupAdviceInternal, { buildId, groupKey, advice: written.value, faults: written.faults, standing, runId });
    await finish("SUCCESS", `Wrote What to do in ${facts.group}${previous ? ", as its figures moved since last month" : ""}: ${written.value.steps.length} topics${written.faults.length ? `, with ${written.faults.length} faults left` : ""}.`);
    return "DONE";
  } catch (error) {
    const why = failureSummary(error);
    if (isBusy(error) && canWait) return await wait(why);
    await ctx.runMutation(internal.topicAdvice.saveGroupAdviceInternal, { buildId, groupKey, failed: why, runId });
    await finish("FAILED", why);
    return "DONE";
  }
}

/** A build saved at the brief step before 9 December 2026, woken by its watch: it finishes, with nothing asked. */
export const briefStep = internalAction({
  args: { buildId: v.id("insightTopicBuilds") },
  returns: resultValidator,
  handler: async (ctx, args): Promise<Result> => await finishOld(ctx, args.buildId),
});

/** A build saved at the plainer-words step before it went, and woken by its watch: it finishes, with nothing asked. */
export const plainStep = internalAction({
  args: { buildId: v.id("insightTopicBuilds") },
  returns: resultValidator,
  handler: async (ctx, args): Promise<Result> => await finishOld(ctx, args.buildId),
});

async function finishOld(ctx: ActionCtx, buildId: Id<"insightTopicBuilds">): Promise<Result> {
  const state = await ctx.runQuery(internal.topicMap.buildStateInternal, { buildId });
  if (!state || state.status !== "RUNNING" || !state.runId) return { ok: false, buildId, why: "The build isn't running." };
  const { line, fail } = buildTools(ctx, buildId, state.runId, state.companyId);
  try {
    return await finishBuild(ctx, buildId, state, await ctx.runQuery(internal.topicAdvice.groupAdviceStateInternal, { buildId }), line);
  } catch (error) {
    return await fail(failureSummary(error));
  }
}

/** The build's end, once every group's What to do is written, carried on or given up on. */
async function finishBuild(ctx: ActionCtx, buildId: Id<"insightTopicBuilds">, state: BuildState & { companyWebsiteId: Id<"companyWebsites">; runId: Id<"agentRuns"> | null }, groups: ReadonlyArray<{ written: boolean }>, line: Line): Promise<Result> {
  const summary = `Topics sorted and measured, with What to do for ${groups.filter((group) => group.written).length} of ${groups.length} groups.`;
  await line("Saved", summary);
  await ctx.runMutation(internal.topicMap.finishBuildInternal, { buildId, status: "DONE" });
  if (state.runId) await ctx.runMutation(internal.roleRuns.finishRoleRun, { runId: state.runId, status: "SUCCESS", summary });
  await ctx.runMutation(internal.topicMap.clearOldBuilds, { companyWebsiteId: state.companyWebsiteId });
  return { ok: true, buildId };
}

/**
 * A topic's brief, written the first time someone opens its page (Anthony, 9 December 2026: "Yes i want this"). A topic
 * outside the ten measured is planned first, from what the sections saved. While the AI is too busy it waits and tries
 * again, three times at most; however it ends, the brief leaves the list of those being written, so opening the page
 * again asks again.
 */
export const writeOpenedBrief = internalAction({
  args: { buildId: v.id("insightTopicBuilds"), topicKey: v.string(), briefId: v.optional(v.string()), waits: v.optional(v.number()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const waits = args.waits ?? 0;
    const state = await ctx.runQuery(internal.topicMap.buildStateInternal, { buildId: args.buildId });
    const member = await ctx.runQuery(internal.topicalAuthority.specialistInternal, {});
    let said: "WAIT" | "DONE" = "DONE";
    try {
      if (state && member) said = await briefTopic(ctx, args.buildId, state, member, args.topicKey, waits);
    } catch (error) {
      console.error("A brief someone opened couldn't be written", failureSummary(error));
    }
    if (said === "WAIT" && waits + 1 < BUSY_WAITS) {
      await ctx.runMutation(internal.topicBriefAsk.briefStillAskedInternal, { buildId: args.buildId, topicKey: args.topicKey, briefId: TOPIC_BRIEF });
      await ctx.scheduler.runAfter(BUSY_WAIT_MS, internal.topicAdviceRun.writeOpenedBrief, { buildId: args.buildId, topicKey: args.topicKey, waits: waits + 1 });
      return null;
    }
    await ctx.runMutation(internal.topicBriefAsk.briefAnsweredInternal, { buildId: args.buildId, topicKey: args.topicKey, briefId: TOPIC_BRIEF });
    return null;
  },
});

/**
 * The brief for a topic's one page: "WAIT" when the AI was too busy to give a first answer. The page comes from the
 * topic's facts (`onePageMap`), the same for a build made before 9 December 2026, whose saved map split it into
 * subtopics. Its outline reads Google's questions on its keywords and the tracked pages' headings read this month.
 */
async function briefTopic(ctx: ActionCtx, buildId: Id<"insightTopicBuilds">, state: BuildState, member: Member, topicKey: string, waits: number): Promise<"WAIT" | "DONE"> {
  const startedAt = Date.now();
  let plan = await ctx.runQuery(internal.topicAdvice.topicPlanInternal, { buildId, topicKey });
  if (!plan && await ctx.runAction(internal.topicMapRun.planOpenedTopicInternal, { buildId, topicKey })) plan = await ctx.runQuery(internal.topicAdvice.topicPlanInternal, { buildId, topicKey });
  if (!plan) return "DONE";
  const facts: TopicFacts = plan.facts;
  const map = onePageMap(facts);
  const rows = pageRows(map, facts);
  const row = rows[0];
  if (!row) return "DONE";
  const host = state.sites[0]?.host ?? "";
  const runId = await ctx.runMutation(internal.topicalAuthority.startTopicRunInternal, { companyId: state.companyId, host, topic: plan.name, briefs: true });
  if (!runId) throw appError("MODULE_DISABLED", "The Topical Authority specialist is switched off in Admin → Agents.");
  const line = runLine(ctx, runId, state.companyId);
  // The keyword the page is built round: the topic's most searched, the first of its one page's keywords.
  const target = facts.keywords[row.keywords[0] as number]?.search ?? "";
  const advice: Advice = { stand: [], steps: [], pages: [{ page: row.id, path: row.path, target, why: "" }] };
  const leader = firstPage(row.keywords, facts);
  const against = [row.theirs, leader].flatMap((each) => (each ? [{ host: each.host, page: each.page }] : []));
  const read = await ctx.runQuery(internal.topicAdvice.briefExtrasInternal, { buildId, topicKey, month: state.month, pages: against });
  const { from } = buildMonth(state.month);
  const serps = await inBatches(facts.keywords.map((keyword) => keyword.search), async (batch) => await ctx.runQuery(internal.topicFacts.serpQuestionsByKeywordInternal, { keywords: batch, locationCode: state.locationCode, from }));
  const questions = topQuestions(serps, new Map(facts.keywords.map((keyword) => [keyword.search, keyword.volume ?? 0])), BRIEF_QUESTIONS);
  const extras: BriefExtras = { questions: new Map(row.subtopics.map((id) => [id, questions])), headings: new Map(read.headings.map((entry) => [entry.key, entry.headings])) };
  await line("What the outline reads", `${questions.length} of Google's questions on its keywords, and the headings of ${read.headings.length} of the ${new Set(against.map((page) => `${page.host}${page.page}`)).size} tracked pages set against it.`);
  const system = await systemFor(ctx, member, line);
  const writer = await writerOf(ctx, member, state.companyId, line);
  const written = await writeBriefs(ctx, { runId, companyId: state.companyId, host }, writer, system, { map, rows, advice, facts, extras, only: [TOPIC_BRIEF] }, line, timingFrom(startedAt, BRIEF_TIMING));
  if (written.busy && waits + 1 < BUSY_WAITS) {
    await line("The AI was too busy to answer", `${written.faults[0] ?? ""} It's asked again in ${BUSY_WAIT_MS / 60_000} minutes.`, true);
    await ctx.runMutation(internal.roleRuns.finishRoleRun, { runId, status: "FAILED", summary: "The AI was too busy, so it's asked again in a while." });
    return "WAIT";
  }
  const saved = await ctx.runQuery(internal.topicAdvice.topicAdviceInternal, { buildId, topicKey });
  const briefs = [...(saved?.briefs ?? []).filter((brief) => brief.for !== TOPIC_BRIEF), ...written.briefs];
  await ctx.runMutation(internal.topicAdvice.saveAdviceInternal, { buildId, topicKey, rows, briefs, briefFaults: written.faults, briefRunId: runId });
  if (written.faults.length) await line("Brief lines still at fault", written.faults.slice(0, 20).join(" "), true);
  const summary = written.briefs.length
    ? `Wrote the brief for ${plan.name}'s page ${row.path} on ${host}${written.faults.length ? `, with ${written.faults.length} faults left` : ""}.`
    : `The brief for ${plan.name} didn't come back whole.`;
  await ctx.runMutation(internal.roleRuns.finishRoleRun, { runId, status: written.briefs.length ? "SUCCESS" : "FAILED", summary });
  return "DONE";
}
