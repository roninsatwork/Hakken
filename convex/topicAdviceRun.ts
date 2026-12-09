"use node";

import { v } from "convex/values";
import { appError } from "./utils/appError";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalAction, type ActionCtx } from "./_generated/server";
import type { AskRun } from "./insightsAsk";
import { failureSummary } from "./roleRuns";
import { askChecked as askSpecialist, systemFor, writeAdvice, writeBriefs, writerOf, type Line, type Timing } from "./topicalAuthorityRun";
import { ADVICE_RULES, carriesOn, depthByWords, depthSubtopics, type DepthPage } from "./utils/topicDepth";
import { BUSY_WAIT_MS, BUSY_WAITS, briefsFor, firstPage, isBusy, pageRows, type BriefExtras, type TopicFacts, type TopicMap } from "./utils/topicalAuthority";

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

/**
 * Each step's time: a Convex action stops at ten minutes, and the build's watch begins a step again after thirteen
 * (`topicMap.STEP_STALLED_MS`). The advice's first answer, its answer again whole where its shape broke, and its lines at
 * fault asked again, all in one step; the briefs' the same, in a step of their own.
 */
const STEP_MS = 9 * 60 * 1000;
const ADVICE_TIMING = { firstMs: 3.5 * 60 * 1000, againMs: 2.5 * 60 * 1000, mendMs: 1.5 * 60 * 1000 };
const BRIEF_TIMING = { firstMs: 4.5 * 60 * 1000, againMs: 2 * 60 * 1000, mendMs: 1.25 * 60 * 1000 };
const timingFrom = (startedAt: number, times: Omit<Timing, "deadline">): Timing => ({ ...times, deadline: startedAt + STEP_MS });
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
 * Depth for each website in a topic: the subtopics its main page answers, worked out in code from the page read this
 * month (`depthByWords`), and saved on its parts. A website whose main page wasn't read gets none. Nothing is asked.
 */
async function judgeDepth(ctx: ActionCtx, buildId: Id<"insightTopicBuilds">, topicKey: string, plan: Plan, month: string, line: Line): Promise<void> {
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
    return;
  }
  const covered = depthByWords(plan.map, plan.facts.keywords.map((keyword) => keyword.search), pages);
  const depth: { websiteId: Id<"websites">; depth: number[] }[] = pages.map((page) => ({ websiteId: page.websiteId, depth: [covered.get(page.id)?.length ?? 0, total] }));
  await ctx.runMutation(internal.topicAdvice.saveDepthInternal, { buildId, topicKey, depth });
  await line("Worked out Depth", `${pages.map((page) => `${page.host} ${covered.get(page.id)?.length ?? 0}`).join(", ")} of ${total} subtopics, from each main page's headings and words.`);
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
      // The last topic's advice ends the build: each brief is written when someone first opens it (`writeOpenedBrief`).
      if (!left) return await finishBuild(ctx, args.buildId, state, await ctx.runQuery(internal.topicAdvice.adviceStateInternal, { buildId: args.buildId }), line);
      await ctx.runMutation(internal.topicMap.stepInternal, { buildId: args.buildId, stage: "ADVISE" });
      await ctx.scheduler.runAfter(0, internal.topicAdviceRun.adviseStep, { buildId: args.buildId });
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
  const startedAt = Date.now();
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
      await judgeDepth(ctx, buildId, topicKey, plan, state.month, line);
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
    // The eye's way (topical-authority-cheap-plan-2026-12-08.md, item 4): the short list code found, and the wiki.
    const system = await systemFor(ctx, member, line);
    const writer = await writerOf(ctx, member, state.companyId, line);
    const advised = await writeAdvice(ctx, run, writer, system, { map: plan.map, rows, facts: plan.facts, parts: plan.parts }, line, timingFrom(startedAt, ADVICE_TIMING));
    if (!advised.value && advised.busy && canWait) return await wait(advised.faults[0] ?? "");
    if (!advised.value) {
      const why = advised.busy
        ? `The AI was too busy to write the advice ${BUSY_WAITS} times, ${BUSY_WAIT_MS / 60_000} minutes apart: ${advised.faults[0] ?? ""}`
        : `The advice didn't come back whole: ${advised.faults.slice(0, 6).join(" ")}`;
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
 * A build saved at the brief step before 9 December 2026, woken by its watch: it finishes, with nothing asked. Since
 * then the advice ends the build, and each brief is written the first time someone opens it (`writeOpenedBrief`):
 * writing every page's brief each month cost most of a rebuild, and most were never read.
 */
export const briefStep = internalAction({
  args: { buildId: v.id("insightTopicBuilds") },
  returns: resultValidator,
  handler: async (ctx, args): Promise<Result> => {
    const state = await ctx.runQuery(internal.topicMap.buildStateInternal, { buildId: args.buildId });
    if (!state || state.status !== "RUNNING" || !state.runId) return { ok: false, buildId: args.buildId, why: "The build isn't running." };
    const { line, fail } = buildTools(ctx, args.buildId, state.runId, state.companyId);
    try {
      const topics = await ctx.runQuery(internal.topicAdvice.adviceStateInternal, { buildId: args.buildId });
      return await finishBuild(ctx, args.buildId, state, topics, line);
    } catch (error) {
      return await fail(failureSummary(error));
    }
  },
});

/**
 * A brief someone opened, written then (Anthony, 9 December 2026, agreeing briefs are written only when opened). Its
 * topic's advice must be written. While the AI is too busy it waits and tries again, three times at most; however it
 * ends, the brief leaves the list of those being written, so opening it again asks again.
 */
export const writeOpenedBrief = internalAction({
  args: { buildId: v.id("insightTopicBuilds"), topicKey: v.string(), briefId: v.string(), waits: v.optional(v.number()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const waits = args.waits ?? 0;
    const state = await ctx.runQuery(internal.topicMap.buildStateInternal, { buildId: args.buildId });
    const member = await ctx.runQuery(internal.topicalAuthority.specialistInternal, {});
    let said: "WAIT" | "DONE" = "DONE";
    try {
      if (state && member) {
        const line: Line = async () => {};
        said = await briefTopic(ctx, args.buildId, state, member, args.topicKey, waits, line, [args.briefId]);
      }
    } catch (error) {
      console.error("A brief someone opened couldn't be written", failureSummary(error));
    }
    if (said === "WAIT" && waits + 1 < BUSY_WAITS) {
      await ctx.scheduler.runAfter(BUSY_WAIT_MS, internal.topicAdviceRun.writeOpenedBrief, { ...args, waits: waits + 1 });
      return null;
    }
    await ctx.runMutation(internal.topicBriefAsk.briefAnsweredInternal, { buildId: args.buildId, topicKey: args.topicKey, briefId: args.briefId });
    return null;
  },
});

/**
 * A topic's briefs, in one step: "WAIT" when the AI was too busy to give a first answer, which doesn't count as a try.
 * Each brief's outline reads the month's saved Google questions and the tracked pages' headings (`briefExtrasInternal`).
 */
async function briefTopic(ctx: ActionCtx, buildId: Id<"insightTopicBuilds">, state: BuildState, member: Member, topicKey: string, waits: number, buildLine: Line, only?: readonly string[]): Promise<"WAIT" | "DONE"> {
  const startedAt = Date.now();
  const plan = await ctx.runQuery(internal.topicAdvice.topicPlanInternal, { buildId, topicKey });
  const saved = await ctx.runQuery(internal.topicAdvice.topicAdviceInternal, { buildId, topicKey });
  if (!plan?.map || !saved?.advice) {
    if (!only) await ctx.runMutation(internal.topicAdvice.saveAdviceInternal, { buildId, topicKey, briefTries: 1, briefsAtFault: [] });
    return "DONE";
  }
  const host = state.sites[0]?.host ?? "";
  // A brief opened gets a run of its own, as each costs its own spend; a month's briefs shared one.
  const runId = (only ? null : saved.briefRunId) ?? await ctx.runMutation(internal.topicalAuthority.startTopicRunInternal, { companyId: state.companyId, host, topic: plan.name, briefs: true });
  if (!runId) throw appError("MODULE_DISABLED", "The Topical Authority specialist is switched off in Admin → Agents.");
  const line = runLine(ctx, runId, state.companyId);
  const map: TopicMap = plan.map;
  const rows = saved.rows;
  // The tracked pages each brief is set against, and the page first for the most of its keywords: their headings.
  const wanted = briefsFor(map, rows).filter((want) => !only || only.includes(want.id));
  const against = wanted.flatMap((want) => {
    const row = rows.find((entry) => entry.id === want.id);
    const leader = firstPage(want.keywords, plan.facts);
    return [row?.theirs, leader].filter((page): page is { host: string; page: string } => !!page).map((page) => ({ host: page.host, page: page.page }));
  });
  const read = await ctx.runQuery(internal.topicAdvice.briefExtrasInternal, { buildId, topicKey, month: state.month, pages: against });
  const extras: BriefExtras = { questions: new Map(read.questions.map((entry) => [entry.id, entry.questions])), headings: new Map(read.headings.map((entry) => [entry.key, entry.headings])) };
  await line("What the outlines read", `Google's questions for ${read.questions.length} subtopics, and the headings of ${read.headings.length} of the ${new Set(against.map((page) => `${page.host}${page.page}`)).size} tracked pages set against them.`);
  const system = await systemFor(ctx, member, line);
  const writer = await writerOf(ctx, member, state.companyId, line);
  const written = await writeBriefs(ctx, { runId, companyId: state.companyId, host }, writer, system, { map, rows, advice: saved.advice, facts: plan.facts, parts: plan.parts, extras, ...(only ? { only } : {}) }, line, timingFrom(startedAt, BRIEF_TIMING));
  if (written.busy && waits + 1 < BUSY_WAITS) {
    await ctx.runMutation(internal.topicAdvice.saveAdviceInternal, { buildId, topicKey, waits: waits + 1, briefRunId: runId });
    await line("The AI was too busy to answer", `${written.faults[0] ?? ""} It's asked again in ${BUSY_WAIT_MS / 60_000} minutes.`, true);
    await buildLine(`Briefs for ${plan.name} wait for the AI`, `The AI was too busy to write them (${waits + 1} of ${BUSY_WAITS} times). They're asked again in ${BUSY_WAIT_MS / 60_000} minutes.`, true);
    return "WAIT";
  }
  // A brief opened joins those already written; a month's briefs replace them.
  const briefs = only ? [...(saved.briefs ?? []).filter((brief) => !only.includes(brief.for)), ...written.briefs] : written.briefs;
  await ctx.runMutation(internal.topicAdvice.saveAdviceInternal, only
    ? { buildId, topicKey, briefs, briefRunId: runId }
    : { buildId, topicKey, briefs, briefFaults: written.faults, briefsAtFault: written.atFault, briefTries: Math.max(1, written.asks), briefRunId: runId });
  if (written.faults.length) await line("Brief lines still at fault", written.faults.slice(0, 20).join(" "), true);
  const missing = wanted.length - written.briefs.length;
  const summary = written.briefs.length
    ? `Wrote ${written.briefs.length} briefs for ${plan.name} on ${host}${missing ? `, with ${missing} missing` : ""}${written.faults.length ? `, with ${written.faults.length} faults left` : ""}.`
    : `No brief for ${plan.name} came back whole.`;
  await ctx.runMutation(internal.roleRuns.finishRoleRun, { runId, status: written.briefs.length ? "SUCCESS" : "FAILED", summary });
  await buildLine(`Briefs for ${plan.name}`, summary, !written.briefs.length);
  return "DONE";
}

/**
 * The build's end, once every topic's briefs are written. The plainer-words step that came after them went on 8
 * December 2026 (topical-authority-cheap-plan-2026-12-08.md): each line is now checked as it's written and only the
 * lines at fault are asked for again (`writeAdvice`, `writeBriefs`).
 */
async function finishBuild(ctx: ActionCtx, buildId: Id<"insightTopicBuilds">, state: BuildState & { companyWebsiteId: Id<"companyWebsites">; runId: Id<"agentRuns"> | null }, topics: ReadonlyArray<{ hasAdvice: boolean }>, line: Line): Promise<Result> {
  const advised = topics.filter((topic) => topic.hasAdvice).length;
  const summary = `Topics sorted, and ${topics.length} topics mapped, read and measured, with advice for ${advised}.`;
  await line("Saved", summary);
  await ctx.runMutation(internal.topicMap.finishBuildInternal, { buildId, status: "DONE" });
  if (state.runId) await ctx.runMutation(internal.roleRuns.finishRoleRun, { runId: state.runId, status: "SUCCESS", summary });
  await ctx.runMutation(internal.topicMap.clearOldBuilds, { companyWebsiteId: state.companyWebsiteId });
  return { ok: true, buildId };
}

/** A build saved at the plainer-words step before it went, and woken by its watch: it finishes, with nothing asked. */
export const plainStep = internalAction({
  args: { buildId: v.id("insightTopicBuilds") },
  returns: resultValidator,
  handler: async (ctx, args): Promise<Result> => {
    const state = await ctx.runQuery(internal.topicMap.buildStateInternal, { buildId: args.buildId });
    if (!state || state.status !== "RUNNING" || !state.runId) return { ok: false, buildId: args.buildId, why: "The build isn't running." };
    const { line, fail } = buildTools(ctx, args.buildId, state.runId, state.companyId);
    try {
      const topics = await ctx.runQuery(internal.topicAdvice.adviceStateInternal, { buildId: args.buildId });
      return await finishBuild(ctx, args.buildId, state, topics, line);
    } catch (error) {
      return await fail(failureSummary(error));
    }
  },
});
