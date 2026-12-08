"use node";

import { v } from "convex/values";
import { appError } from "./utils/appError";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalAction, type ActionCtx } from "./_generated/server";
import { ask, type AskRun } from "./insightsAsk";
import { failureSummary } from "./roleRuns";
import { askChecked as askSpecialist, systemFor, type Line } from "./topicalAuthorityRun";
import { factsByKey } from "./utils/insightFacts";
import { ADVICE_RULES, carriesOn, checkDepth, DEPTH_SYSTEM, depthPrompt, depthSubtopics, type DepthPage } from "./utils/topicDepth";
import { applyPlain, checkPlain, hardLines, PLAIN_SYSTEM, plainPrompt } from "./utils/topicPlain";
import {
  ADVICE_FORMAT, BRIEF_FORMAT, BUSY_WAIT_MS, BUSY_WAITS, adviceFacts, advicePrompt, askedAgain, briefFacts, briefPrompt, briefsFor, checkAdvice, checkBriefs, isBusy, pageRows,
  type Advice, type Brief, type PageRow, type TopicFacts, type TopicMap,
} from "./utils/topicalAuthority";

/**
 * Each measured topic's Depth, advice and briefs, after the monthly build has mapped, read and measured its topics
 * (`topicMapRun.ts`; topical-authority-plan-2026-12-06.md, phase 4). One topic a step, each its own run of the
 * Topical Authority specialist with its own spend limit, as its advice runs from the Topics canvas were
 * (`topicalAuthorityRun.ts`, whose prompts and checks these share).
 *
 * The advice is written again only when the website's standing or the map moved since last month (Anthony, 6 December
 * 2026, agreeing "advice rewritten only when measures move"), or when it was written to older rules (`ADVICE_RULES`).
 * Otherwise last month's advice and briefs are carried on, saying from which build.
 */

const THINKING = "LOW";
/**
 * Depth is one short answer, the subtopics each main page answers, in a step of its own: given 75 seconds beside the
 * advice, the first build's first answer ran out (6 December 2026).
 */
const DEPTH_LIMIT_MS = 3 * 60 * 1000;
const DEPTH_TOKENS = 8_000;
/** The advice, asked again once with its faults: two answers end inside an action's ten minutes. */
const ADVICE_LIMIT_MS = 3.5 * 60 * 1000;
const ADVICE_AGAIN = 1;
const ADVICE_TOKENS = 16_000;
/** Every brief in one answer, one answer a step: those at fault are asked again in the next, three times in all at most. */
const BRIEFS_LIMIT_MS = 7 * 60 * 1000;
const BRIEFS_TOKENS = 48_000;
const BRIEF_TRIES = 3;
/** The lines over age 12 in plainer words: one short answer a topic. */
const PLAIN_LIMIT_MS = 3 * 60 * 1000;
const PLAIN_TOKENS = 16_000;
/** Main pages looked up at once. */
const MAIN_PAGES_A_LOOKUP = 50;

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

type Plan = { name: string; facts: TopicFacts; map: TopicMap; parts: { websiteId: Id<"websites">; host: string; mainPage: string | null; coverage: number[]; keywords: number[]; proof: number[]; fresh: number[]; ai: number[]; depth?: number[] }[] };

/**
 * Depth for each website in a topic: the subtopics its main page answers, judged from the page read this month, and
 * saved on its parts. A website whose main page wasn't read gets none. Busy when the AI was too busy to answer.
 */
async function judgeDepth(ctx: ActionCtx, run: AskRun, member: Member, buildId: Id<"insightTopicBuilds">, topicKey: string, plan: Plan, month: string, line: Line): Promise<{ busy: boolean }> {
  const withPage = plan.parts.filter((part) => part.mainPage);
  // A page read is a big row: each lookup says how far it got, and the next starts from there.
  const urls = withPage.map((part) => part.mainPage as string);
  const reads: { url: string; landedUrl: string; headings: string[]; text: string }[] = [];
  for (let at = 0; at < urls.length;) {
    const part = await ctx.runQuery(internal.topicAdvice.mainPagesInternal, { urls: urls.slice(at, at + MAIN_PAGES_A_LOOKUP), month });
    reads.push(...part.pages);
    at += Math.max(1, part.checked);
  }
  const readOf = new Map(reads.map((read) => [read.url, read]));
  const pages: (DepthPage & { websiteId: Id<"websites"> })[] = [];
  for (const part of withPage) {
    const read = readOf.get(part.mainPage as string);
    if (read) pages.push({ id: `w${pages.length + 1}`, host: part.host, url: read.landedUrl, headings: read.headings, text: read.text, websiteId: part.websiteId });
  }
  const total = depthSubtopics(plan.map).length;
  if (!pages.length || !total) {
    await line("Depth not judged", pages.length ? "The map has no subtopics to answer." : "No website's main page for the topic was read this month.", true);
    return { busy: false };
  }
  try {
    const answer = await ask(ctx, run, member, `the subtopics each main page answers in ${plan.name}`, DEPTH_SYSTEM, depthPrompt(plan.name, plan.map, pages), DEPTH_LIMIT_MS, undefined, false, THINKING, DEPTH_TOKENS);
    const checked = checkDepth(answer, plan.map, pages);
    if (!checked.value) throw appError("UPSTREAM_FAILURE", checked.faults.join(" "));
    const depth: { websiteId: Id<"websites">; depth: number[] }[] = [];
    for (const page of pages) {
      const covers = checked.value.get(page.id);
      if (covers) depth.push({ websiteId: page.websiteId, depth: [covers.length, total] });
    }
    await ctx.runMutation(internal.topicAdvice.saveDepthInternal, { buildId, topicKey, depth });
    await line("Judged Depth", `${pages.map((page) => `${page.host} ${checked.value?.get(page.id)?.length ?? "not judged"}`).join(", ")} of ${total} subtopics.${checked.faults.length ? ` Faults: ${checked.faults.slice(0, 3).join(" ")}` : ""}`, checked.faults.length > 0);
    return { busy: false };
  } catch (error) {
    await line(isBusy(error) ? "The AI was too busy to judge Depth" : "Depth not judged", failureSummary(error), true);
    return { busy: isBusy(error) };
  }
}

/**
 * One measured topic a step: its Depth first, in a step of its own so its answer has the time it needs, then its
 * advice, carried on from last month when nothing moved and written by the specialist when something did. The last
 * hands on to the briefs. While the AI is too busy, the step waits and comes back to the same topic.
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
      const topics = await ctx.runQuery(internal.topicAdvice.adviceStateInternal, { buildId: args.buildId });
      const next = topics.find((topic) => topic.mapped && !topic.advised);
      let done = false;
      if (next) {
        const plan = await ctx.runQuery(internal.topicAdvice.topicPlanInternal, { buildId: args.buildId, topicKey: next.topicKey });
        const host = state.sites[0]?.host ?? "";
        const said = !plan?.map
          ? await ctx.runMutation(internal.topicAdvice.saveAdviceInternal, { buildId: args.buildId, topicKey: next.topicKey, failed: "The topic has no map." }).then(() => "DONE" as const)
          : await adviseTopic(ctx, args.buildId, state, member, { ...plan, map: plan.map }, next, host, line);
        if (said === "WAIT") {
          // The AI was too busy: the same topic is asked again once the wait is over.
          await ctx.runMutation(internal.topicMap.stepInternal, { buildId: args.buildId, stage: "ADVISE", waitMs: BUSY_WAIT_MS });
          await ctx.scheduler.runAfter(BUSY_WAIT_MS, internal.topicAdviceRun.adviseStep, { buildId: args.buildId });
          return { ok: true, buildId: args.buildId };
        }
        done = said === "DONE";
      }
      const left = topics.filter((topic) => topic.mapped && !topic.advised).length - (done ? 1 : 0);
      await ctx.runMutation(internal.topicMap.stepInternal, { buildId: args.buildId, stage: left ? "ADVISE" : "BRIEF" });
      await ctx.scheduler.runAfter(0, left ? internal.topicAdviceRun.adviseStep : internal.topicAdviceRun.briefStep, { buildId: args.buildId });
      return { ok: true, buildId: args.buildId };
    } catch (error) {
      return await fail(failureSummary(error));
    }
  },
});

/** `month`: the month the build sorts, whose pages Depth is judged from, whatever the day the step runs. */
type BuildState = { companyId: Id<"companies">; month: string; sites: readonly { websiteId: Id<"websites">; host: string }[] };
type Member = NonNullable<Parameters<typeof askSpecialist>[2]>;
type TopicState = { topicKey: string; waits: number; depthTried: boolean };

/**
 * One step of a topic's advice: "DEPTH" when this step judged its Depth and the advice comes next, "WAIT" when the AI
 * was too busy and the topic is asked again after a wait (`BUSY_WAITS` a topic, briefs included), "DONE" once its
 * advice is written, carried on or failed. Both steps are on one run of the specialist, kept open over a wait.
 */
async function adviseTopic(ctx: ActionCtx, buildId: Id<"insightTopicBuilds">, state: BuildState, member: Member, plan: Plan, topic: TopicState, host: string, buildLine: Line): Promise<"DEPTH" | "WAIT" | "DONE"> {
  const { topicKey, waits } = topic;
  const saved = await ctx.runQuery(internal.topicAdvice.topicAdviceInternal, { buildId, topicKey });
  const runId = saved?.adviceRunId ?? await ctx.runMutation(internal.topicalAuthority.startTopicRunInternal, { companyId: state.companyId, host, topic: plan.name, part: "ADVICE" });
  if (!runId) throw appError("MODULE_DISABLED", "The Topical Authority specialist is switched off in Admin → Agents.");
  const line = runLine(ctx, runId, state.companyId);
  const finish = async (status: "SUCCESS" | "FAILED", summary: string) => {
    await ctx.runMutation(internal.roleRuns.finishRoleRun, { runId, status, summary });
    await buildLine(`Advice for ${plan.name}`, summary, status === "FAILED");
  };
  const canWait = waits + 1 < BUSY_WAITS;
  const wait = async (why: string): Promise<"WAIT"> => {
    await ctx.runMutation(internal.topicAdvice.saveAdviceInternal, { buildId, topicKey, waits: waits + 1, adviceRunId: runId });
    await line("The AI was too busy to answer", `${why} It's asked again in ${BUSY_WAIT_MS / 60_000} minutes.`, true);
    await buildLine(`${plan.name} waits for the AI`, `The AI was too busy to answer (${waits + 1} of ${BUSY_WAITS} times). It's asked again in ${BUSY_WAIT_MS / 60_000} minutes.`, true);
    return "WAIT";
  };
  const run: AskRun = { runId, companyId: state.companyId, host };
  try {
    if (!topic.depthTried) {
      const judged = await judgeDepth(ctx, run, member, buildId, topicKey, plan, state.month, line);
      if (judged.busy && canWait) return await wait("Depth wasn't judged.");
      await ctx.runMutation(internal.topicAdvice.saveAdviceInternal, { buildId, topicKey, depthTried: true, adviceRunId: runId });
      return "DEPTH";
    }
    const own = plan.parts.find((part) => part.websiteId === state.sites[0]?.websiteId);
    const previous = await ctx.runQuery(internal.topicAdvice.previousAdviceInternal, { buildId, topicKey });
    const rows = pageRows(plan.map, plan.facts);
    // The advice names pages by their place in the plan ("p1"), so it's carried only while each is the same page, and
    // only while it was written to today's rules (8 December 2026: advice written before a rule came in, such as naming
    // only pages the facts hold, or on missing keywords counted another way, is written again).
    const samePages = !!previous && rows.length === previous.rows.length && rows.every((row, at) => row.id === previous.rows[at]?.id && row.path === previous.rows[at]?.path);
    if (previous && own && samePages && carriesOn({ parts: previous.parts, map: previous.map, rules: previous.rules }, { parts: own, map: plan.map })) {
      await ctx.runMutation(internal.topicAdvice.saveAdviceInternal, {
        buildId, topicKey, carriedFrom: previous.buildId, adviceRunId: runId, rows, rules: ADVICE_RULES,
        ...(previous.advice ? { advice: previous.advice } : {}),
        ...(previous.adviceFaults ? { adviceFaults: previous.adviceFaults } : {}),
        ...(previous.briefs ? { briefs: previous.briefs } : {}),
        ...(previous.briefFaults ? { briefFaults: previous.briefFaults } : {}),
        ...(previous.briefsAtFault ? { briefsAtFault: previous.briefsAtFault } : {}),
        ...(previous.briefTries ? { briefTries: previous.briefTries } : {}),
      });
      await finish("SUCCESS", `Nothing moved in ${plan.name} since last month, so last month's advice and briefs are carried on.`);
      return "DONE";
    }
    const held = adviceFacts(plan.map, rows, plan.facts);
    const byKey = factsByKey(held);
    const system = await systemFor(ctx, member, line);
    const advised = await askSpecialist<Advice>(ctx, run, member, `the advice for ${plan.name}`, system(ADVICE_FORMAT), advicePrompt(plan.map, rows, plan.facts, held), ADVICE_LIMIT_MS, ADVICE_TOKENS, (answer) => {
      const checked = checkAdvice(answer, rows, plan.facts, byKey);
      return { value: checked.advice, faults: checked.faults };
    }, ADVICE_AGAIN);
    if (!advised.value && advised.busy && canWait) return await wait(advised.faults[0] ?? "");
    if (!advised.value) {
      const why = advised.busy
        ? `The AI was too busy to write the advice ${BUSY_WAITS} times, ${BUSY_WAIT_MS / 60_000} minutes apart: ${advised.faults[0] ?? ""}`
        : `The advice didn't come back whole twice: ${advised.faults.slice(0, 6).join(" ")}`;
      await ctx.runMutation(internal.topicAdvice.saveAdviceInternal, { buildId, topicKey, rows, failed: why, adviceRunId: runId });
      await line(advised.busy ? "The AI was too busy to answer" : "The advice broke the rules every time", advised.faults.slice(0, 12).join(" "), true);
      await finish("FAILED", why);
      return "DONE";
    }
    if (advised.faults.length) await line("Advice lines still at fault", advised.faults.slice(0, 20).join(" "), true);
    await ctx.runMutation(internal.topicAdvice.saveAdviceInternal, { buildId, topicKey, rows, advice: advised.value, adviceFaults: advised.faults, adviceRunId: runId, rules: ADVICE_RULES });
    await finish("SUCCESS", `Wrote the advice for ${plan.name}${previous ? ", as its standing or map moved since last month" : ""}: ${rows.length} pages and ${advised.value.steps.length} steps${advised.faults.length ? `, with ${advised.faults.length} faults left` : ""}.`);
    return "DONE";
  } catch (error) {
    const why = failureSummary(error);
    if (isBusy(error) && canWait) return await wait(why);
    await ctx.runMutation(internal.topicAdvice.saveAdviceInternal, { buildId, topicKey, failed: why, adviceRunId: runId });
    await finish("FAILED", why);
    return "DONE";
  }
}

/**
 * Each page's brief for one topic, one answer a step: every brief the first time, then only those at fault, three
 * times in all at most. The last step finishes the build.
 */
export const briefStep = internalAction({
  args: { buildId: v.id("insightTopicBuilds") },
  returns: resultValidator,
  handler: async (ctx, args): Promise<Result> => {
    const state = await ctx.runQuery(internal.topicMap.buildStateInternal, { buildId: args.buildId });
    if (!state || state.status !== "RUNNING" || !state.runId) return { ok: false, buildId: args.buildId, why: "The build isn't running." };
    const buildRunId = state.runId;
    const { line, fail } = buildTools(ctx, args.buildId, buildRunId, state.companyId);
    try {
      const member = await ctx.runQuery(internal.topicalAuthority.specialistInternal, {});
      if (!member) return await fail("The Topical Authority specialist isn't made yet.");
      // Carried briefs are last month's, finished then: nothing moved, so they aren't asked for again.
      const needs = (topic: { hasAdvice: boolean; carried: boolean; briefTries: number; briefsAtFault: number }) => topic.hasAdvice && !topic.carried && topic.briefTries < BRIEF_TRIES && (topic.briefTries === 0 || topic.briefsAtFault > 0);
      const topics = await ctx.runQuery(internal.topicAdvice.adviceStateInternal, { buildId: args.buildId });
      const next = topics.find(needs);
      const said = next ? await briefTopic(ctx, args.buildId, state, member, next.topicKey, next.waits, line) : "DONE";
      if (said === "WAIT") {
        await ctx.runMutation(internal.topicMap.stepInternal, { buildId: args.buildId, stage: "BRIEF", waitMs: BUSY_WAIT_MS });
        await ctx.scheduler.runAfter(BUSY_WAIT_MS, internal.topicAdviceRun.briefStep, { buildId: args.buildId });
        return { ok: true, buildId: args.buildId };
      }
      const left = topics.filter(needs).length - (next && said === "DONE" ? 1 : 0);
      if (left > 0) {
        await ctx.runMutation(internal.topicMap.stepInternal, { buildId: args.buildId, stage: "BRIEF" });
        await ctx.scheduler.runAfter(0, internal.topicAdviceRun.briefStep, { buildId: args.buildId });
        return { ok: true, buildId: args.buildId };
      }
      await ctx.runMutation(internal.topicMap.stepInternal, { buildId: args.buildId, stage: "PLAIN" });
      await ctx.scheduler.runAfter(0, internal.topicAdviceRun.plainStep, { buildId: args.buildId });
      return { ok: true, buildId: args.buildId };
    } catch (error) {
      return await fail(failureSummary(error));
    }
  },
});

/**
 * One answer for a topic's briefs, the best of each kept: "AGAIN" while some are still at fault and may be asked again,
 * "WAIT" when the AI was too busy to answer, which doesn't count as a try.
 */
async function briefTopic(ctx: ActionCtx, buildId: Id<"insightTopicBuilds">, state: BuildState & { companyWebsiteId: Id<"companyWebsites"> }, member: Member, topicKey: string, waits: number, buildLine: Line): Promise<"AGAIN" | "WAIT" | "DONE"> {
  const plan = await ctx.runQuery(internal.topicAdvice.topicPlanInternal, { buildId, topicKey });
  const saved = await ctx.runQuery(internal.topicAdvice.topicAdviceInternal, { buildId, topicKey });
  if (!plan?.map || !saved?.advice) {
    await ctx.runMutation(internal.topicAdvice.saveAdviceInternal, { buildId, topicKey, briefTries: BRIEF_TRIES, briefsAtFault: [] });
    return "DONE";
  }
  const host = state.sites[0]?.host ?? "";
  const tries = saved.briefTries ?? 0;
  const runId = saved.briefRunId ?? await ctx.runMutation(internal.topicalAuthority.startTopicRunInternal, { companyId: state.companyId, host, topic: plan.name, briefs: true });
  if (!runId) throw appError("MODULE_DISABLED", "The Topical Authority specialist is switched off in Admin → Agents.");
  const line = runLine(ctx, runId, state.companyId);
  const facts: TopicFacts = plan.facts;
  const map: TopicMap = plan.map;
  const rows: PageRow[] = saved.rows;
  const advice: Advice = saved.advice;
  const held = [...adviceFacts(map, rows, facts), ...briefFacts(facts)];
  const byKey = factsByKey(held);
  const all = briefsFor(map, rows);
  const atFault = new Set(saved.briefsAtFault ?? []);
  const best = new Map<string, Brief>((saved.briefs ?? []).map((brief) => [brief.for, brief]));
  const wanted = tries === 0 ? all : all.filter((want) => atFault.has(want.id) || !best.has(want.id));
  const faultsBefore = (saved.briefFaults ?? []).slice(0, 40);
  let checked: Map<string, { brief: Brief | null; faults: string[] }>;
  try {
    const system = await systemFor(ctx, member, tries === 0 ? line : async () => {});
    const prompt = briefPrompt(map, rows, advice, facts, held, wanted);
    const said = await ask(ctx, { runId, companyId: state.companyId, host }, member, tries === 0 ? `the briefs for ${plan.name}` : `the briefs for ${plan.name}, try ${tries + 1}`, system(BRIEF_FORMAT), tries === 0 ? prompt : askedAgain(prompt, faultsBefore), BRIEFS_LIMIT_MS, undefined, false, THINKING, BRIEFS_TOKENS);
    checked = checkBriefs(said, wanted, facts, byKey, advice);
  } catch (error) {
    const why = failureSummary(error);
    if (isBusy(error) && waits + 1 < BUSY_WAITS) {
      await ctx.runMutation(internal.topicAdvice.saveAdviceInternal, { buildId, topicKey, waits: waits + 1, briefRunId: runId });
      await line("The AI was too busy to answer", `${why} It's asked again in ${BUSY_WAIT_MS / 60_000} minutes.`, true);
      await buildLine(`Briefs for ${plan.name} wait for the AI`, `The AI was too busy to write them (${waits + 1} of ${BUSY_WAITS} times). They're asked again in ${BUSY_WAIT_MS / 60_000} minutes.`, true);
      return "WAIT";
    }
    checked = new Map(wanted.map((want) => [want.id, { brief: null, faults: [why] }]));
  }
  const faultsOf = new Map<string, string[]>();
  for (const want of all) {
    const next = checked.get(want.id);
    if (next?.brief && (!best.has(want.id) || atFault.has(want.id))) best.set(want.id, next.brief);
    const stillWrong = next ? (next.brief ? next.faults : next.faults.length ? next.faults : ["No brief came back."]) : atFault.has(want.id) || !best.has(want.id) ? ["No brief came back."] : [];
    if (stillWrong.length) faultsOf.set(want.id, stillWrong);
  }
  const briefs = all.map((want) => best.get(want.id)).filter((brief): brief is Brief => !!brief);
  const briefFaults = [...faultsOf.values()].flat();
  const done = faultsOf.size === 0 || tries + 1 >= BRIEF_TRIES;
  await ctx.runMutation(internal.topicAdvice.saveAdviceInternal, { buildId, topicKey, briefs, briefFaults, briefsAtFault: [...faultsOf.keys()], briefTries: tries + 1, briefRunId: runId });
  if (faultsOf.size) await line(done ? "Brief lines still at fault" : "Briefs at fault, asked again", briefFaults.slice(0, 20).join(" "), true);
  if (done) {
    const missing = all.length - briefs.length;
    const summary = briefs.length
      ? `Wrote ${briefs.length} briefs for ${plan.name} on ${host}${missing ? `, with ${missing} missing` : ""}${briefFaults.length ? `, with ${briefFaults.length} faults left` : ""}.`
      : `No brief for ${plan.name} came back whole three times.`;
    await ctx.runMutation(internal.roleRuns.finishRoleRun, { runId, status: briefs.length ? "SUCCESS" : "FAILED", summary });
    await buildLine(`Briefs for ${plan.name}`, summary, !briefs.length);
  }
  return done ? "DONE" : "AGAIN";
}

/**
 * The advice and briefs' lines still over age 12 in plainer words, one topic a step and once a topic
 * (`utils/topicPlain.ts`): a rewrite is kept only when it says the same figures, pages and searches and reads at 12 or
 * under. Carried advice was made plain the month it was written. The last step finishes the build.
 */
export const plainStep = internalAction({
  args: { buildId: v.id("insightTopicBuilds") },
  returns: resultValidator,
  handler: async (ctx, args): Promise<Result> => {
    const state = await ctx.runQuery(internal.topicMap.buildStateInternal, { buildId: args.buildId });
    if (!state || state.status !== "RUNNING" || !state.runId) return { ok: false, buildId: args.buildId, why: "The build isn't running." };
    const buildRunId = state.runId;
    const { line, fail } = buildTools(ctx, args.buildId, buildRunId, state.companyId);
    try {
      const member = await ctx.runQuery(internal.topicalAuthority.specialistInternal, {});
      if (!member) return await fail("The Topical Authority specialist isn't made yet.");
      const needs = (topic: { hasAdvice: boolean; carried: boolean; plainDone: boolean }) => topic.hasAdvice && !topic.carried && !topic.plainDone;
      const topics = await ctx.runQuery(internal.topicAdvice.adviceStateInternal, { buildId: args.buildId });
      const next = topics.find(needs);
      if (next && await plainTopic(ctx, args.buildId, state, member, next.topicKey, next.waits, line) === "WAIT") {
        await ctx.runMutation(internal.topicMap.stepInternal, { buildId: args.buildId, stage: "PLAIN", waitMs: BUSY_WAIT_MS });
        await ctx.scheduler.runAfter(BUSY_WAIT_MS, internal.topicAdviceRun.plainStep, { buildId: args.buildId });
        return { ok: true, buildId: args.buildId };
      }
      if (topics.filter(needs).length - (next ? 1 : 0) > 0) {
        await ctx.runMutation(internal.topicMap.stepInternal, { buildId: args.buildId, stage: "PLAIN" });
        await ctx.scheduler.runAfter(0, internal.topicAdviceRun.plainStep, { buildId: args.buildId });
        return { ok: true, buildId: args.buildId };
      }
      const advised = topics.filter((topic) => topic.hasAdvice).length;
      const summary = `Topics sorted, and ${topics.length} topics mapped, read and measured, with advice for ${advised}.`;
      await line("Saved", summary);
      await ctx.runMutation(internal.topicMap.finishBuildInternal, { buildId: args.buildId, status: "DONE" });
      await ctx.runMutation(internal.roleRuns.finishRoleRun, { runId: buildRunId, status: "SUCCESS", summary });
      await ctx.runMutation(internal.topicMap.clearOldBuilds, { companyWebsiteId: state.companyWebsiteId });
      return { ok: true, buildId: args.buildId };
    } catch (error) {
      return await fail(failureSummary(error));
    }
  },
});

/** One topic's lines over age 12 asked for in plainer words, once: "WAIT" when the AI was too busy to answer. */
async function plainTopic(ctx: ActionCtx, buildId: Id<"insightTopicBuilds">, state: BuildState, member: Member, topicKey: string, waits: number, buildLine: Line): Promise<"WAIT" | "DONE"> {
  const saved = await ctx.runQuery(internal.topicAdvice.topicAdviceInternal, { buildId, topicKey });
  const plan = await ctx.runQuery(internal.topicAdvice.topicPlanInternal, { buildId, topicKey });
  const lines = hardLines(saved?.advice, saved?.briefs ?? []);
  if (!saved || !plan || !lines.length) {
    await ctx.runMutation(internal.topicAdvice.saveAdviceInternal, { buildId, topicKey, plainDone: true });
    return "DONE";
  }
  const host = state.sites[0]?.host ?? "";
  const runId = saved.plainRunId ?? await ctx.runMutation(internal.topicalAuthority.startTopicRunInternal, { companyId: state.companyId, host, topic: plan.name, part: "PLAIN" });
  if (!runId) throw appError("MODULE_DISABLED", "The Topical Authority specialist is switched off in Admin → Agents.");
  const line = runLine(ctx, runId, state.companyId);
  let checked: { kept: Map<string, string>; faults: string[] };
  try {
    const answer = await ask(ctx, { runId, companyId: state.companyId, host }, member, `plainer words for ${lines.length} lines of ${plan.name}`, PLAIN_SYSTEM, plainPrompt(lines), PLAIN_LIMIT_MS, undefined, false, THINKING, PLAIN_TOKENS);
    checked = checkPlain(answer, lines);
  } catch (error) {
    const why = failureSummary(error);
    if (isBusy(error) && waits + 1 < BUSY_WAITS) {
      await ctx.runMutation(internal.topicAdvice.saveAdviceInternal, { buildId, topicKey, waits: waits + 1, plainRunId: runId });
      await line("The AI was too busy to answer", `${why} It's asked again in ${BUSY_WAIT_MS / 60_000} minutes.`, true);
      await buildLine(`Plainer words for ${plan.name} wait for the AI`, `The AI was too busy to answer (${waits + 1} of ${BUSY_WAITS} times). It's asked again in ${BUSY_WAIT_MS / 60_000} minutes.`, true);
      return "WAIT";
    }
    checked = { kept: new Map(), faults: [why] };
  }
  const out = applyPlain({ advice: saved.advice, briefs: saved.briefs ?? [], adviceFaults: saved.adviceFaults ?? [], briefFaults: saved.briefFaults ?? [] }, lines, checked.kept);
  await ctx.runMutation(internal.topicAdvice.saveAdviceInternal, {
    buildId, topicKey, plainDone: true, plainRunId: runId,
    ...(out.advice ? { advice: out.advice } : {}), briefs: out.briefs, adviceFaults: out.adviceFaults, briefFaults: out.briefFaults,
  });
  const summary = `${out.fixed} of the ${lines.length} lines over age 12 in ${plan.name} now read at 12 or under.${checked.faults.length ? ` Not kept: ${checked.faults.slice(0, 6).join(" ")}` : ""}`;
  if (checked.faults.length) await line("Rewrites not kept", checked.faults.slice(0, 20).join(" "), true);
  await ctx.runMutation(internal.roleRuns.finishRoleRun, { runId, status: out.fixed ? "SUCCESS" : "FAILED", summary });
  await buildLine(`Plainer words for ${plan.name}`, summary, out.fixed < lines.length);
  return "DONE";
}

