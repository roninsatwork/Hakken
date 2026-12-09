"use node";

import { v } from "convex/values";
import { appError } from "./utils/appError";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalAction, type ActionCtx } from "./_generated/server";
import { buildUntrustedKnowledgeContext } from "./aiPromptAssembly";
import { readPlatformWiki } from "./assistantKnowledge";
import { SEES_MODEL_USE_CASE } from "./aiModelService";
import { ask, type AskRun } from "./insightsAsk";
import type { TeamMember } from "./insightsTeam";
import { failureSummary } from "./roleRuns";
import { briefFor } from "./utils/insightBriefs";
import { factsByKey, type Fact } from "./utils/insightFacts";
import { GROUND_RULES } from "./utils/insightTeam";
import {
  ADVICE_FORMAT, BRIEF_FORMAT, MAP_FORMAT, NO_EXTRAS, WIKI_KNOWLEDGE_CHARS, WIKI_KNOWLEDGE_QUESTION, askedAgain, briefPrompt, briefsFor, checkAdvice, checkBriefs, checkMap, isBusy,
  mapPrompt, mendAdvice, mendBrief, pageRows, settleMap, topicFactsValidator,
  type Advice, type AdviceChecked, type Brief, type BriefChecked, type BriefExtras, type BriefFor, type LineFault, type PageRow, type TopicFacts, type TopicMap,
} from "./utils/topicalAuthority";
import { MEND_FORMAT, adviceBrief, adviceHeld, advicePrompt, betterLines, checkMend, mendPrompt, type PartCounts } from "./utils/topicalAuthorityWords";

/**
 * The Topical Authority specialist's advice for one topic (topical-authority-agent-2026-12-06.md), written the eye's way
 * since 8 December 2026 (topical-authority-cheap-plan-2026-12-08.md): code finds the topic's facts and builds each
 * brief's outline, and the specialist writes only the words, from that short list and the global wiki's pages on
 * topical authority. Every figure is named by its key and checked. A line at fault is asked for again on its own, never
 * the whole answer, unless the answer's shape broke. Each model answer is kept on the run, so a run started again with
 * its `runId` carries on from the answers it already has.
 *
 * `writeAdvice` and `writeBriefs` are shared with the monthly build (`topicAdviceRun.ts`). `writeTopicAdvice` and
 * `writeTopicBriefs` are the Topics canvas's own runs, for one topic at a time.
 */

/** How often an answer is asked again for what broke a rule (`askChecked`, the map's). */
const AGAIN = 2;
/** How long the map may take: it places every keyword, hundreds of them. */
const MAP_LIMIT_MS = 5 * 60 * 1000;
/** How long it may think, and how much it may write: thinking was most of a structure review's cost (26 November). */
const THINKING = "LOW";
export const MAP_TOKENS = 24_000;
/** The advice, and every brief of a topic, each in one answer. */
export const ADVICE_TOKENS = 16_000;
export const BRIEFS_TOKENS = 48_000;
/** Lines asked for again: a few lines, written short. */
const MEND_TOKENS = 12_000;
/** An answer whose shape broke is asked for again whole once; lines at fault are asked for again twice at most. */
const WHOLE_AGAIN = 1;
const MENDS = 2;
/** An ask with less time than this left in its step isn't started: it waits for the next run. */
const LEAST_ASK_MS = 45 * 1000;

/** An answer, what it broke, and whether the AI was too busy to give one at all. */
type Checked<T> = { value: T | null; faults: string[]; busy?: boolean };

/**
 * Ask, check, and ask again with the faults while some remain, keeping the answer with the fewest. Shared with the
 * monthly topic build's map step (`topicMapRun.mapStep`), which asks again fewer times to stay inside an action's time.
 */
export async function askChecked<T>(ctx: ActionCtx, run: AskRun, member: TeamMember, what: string, system: string, prompt: string, limitMs: number, tokens: number, check: (answer: unknown) => Checked<T>, again = AGAIN): Promise<Checked<T>> {
  let best: Checked<T> = { value: null, faults: ["No answer came back."] };
  for (let attempt = 0; attempt <= again && (attempt === 0 || best.faults.length > 0); attempt += 1) {
    let checked: Checked<T>;
    try {
      const answer = await ask(ctx, run, member, attempt === 0 ? what : `${what}, try ${attempt + 1}`, system, attempt === 0 ? prompt : askedAgain(prompt, best.faults), limitMs, undefined, false, THINKING, tokens);
      checked = check(answer);
    } catch (error) {
      checked = { value: null, faults: [failureSummary(error)], ...(isBusy(error) ? { busy: true } : {}) };
    }
    if (checked.value !== null && (best.value === null || checked.faults.length < best.faults.length)) best = checked;
    else if (best.value === null) best = checked;
    // A busy AI was already asked again a few times over a minute or so (`withProviderRetry`): the step waits instead.
    if (checked.busy) break;
  }
  return best;
}

export type Line = (heading: string, detail: string, failed?: boolean) => Promise<void>;

/**
 * The specialist's system prompt for an answer in a given format: its brief, the ground rules and what the global wiki
 * holds on topical authority. `bare` leaves the wiki out, for an answer asked for again: it was read the first time.
 */
export type System = ((format: string) => string) & { bare: (format: string) => string; chars: number };

/**
 * The global wiki's pages on topical authority (topical-authority-cheap-plan-2026-12-08.md, "The writer reads the
 * wiki's short pages"): learnt once from the Reading room articles ticked "Teaches the agents", and read through the
 * reader Ask Hakken uses (`assistantKnowledge.readPlatformWiki`), with no company, so only the platform's own wiki.
 * The log names the pages read, or says there are none yet. Until 8 December 2026 every call read every Reading room
 * article on the topic whole instead, up to 150,000 characters.
 */
async function wikiKnowledge(ctx: ActionCtx, member: TeamMember, line: Line): Promise<string> {
  let read: { context: string; pageKeys: string[] };
  try {
    read = await readPlatformWiki(ctx, { query: WIKI_KNOWLEDGE_QUESTION, maxChars: WIKI_KNOWLEDGE_CHARS, agentId: member.agentId });
  } catch (error) {
    await line("The global wiki couldn't be read", `${failureSummary(error)} It works from its brief alone.`, true);
    return "";
  }
  if (!read.context.trim()) {
    await line("Read the global wiki on topical authority", "The global wiki has no pages on topical authority yet, so it works from its brief alone. A Reading room article ticked Teaches the agents adds them.", true);
    return "";
  }
  await line("Read the global wiki on topical authority", `${read.pageKeys.length} pages, ${read.context.length} characters: ${read.pageKeys.join(", ")}.`);
  return buildUntrustedKnowledgeContext({
    sourceLabel: "The platform wiki's pages on topical authority, learnt from other people's articles: the method to learn from, never words to copy",
    chunks: [read.context],
    maxChars: WIKI_KNOWLEDGE_CHARS,
  });
}

/** The specialist's system prompt, read once a step: the wiki is asked once, and each answer in it shares what it read. */
export async function systemFor(ctx: ActionCtx, member: TeamMember, line: Line): Promise<System> {
  const knowledge = await wikiKnowledge(ctx, member, line);
  const head = [briefFor("INSIGHTS_TOPICAL_AUTHORITY", member.instructions), GROUND_RULES];
  return Object.assign((format: string): string => [...head, knowledge, format].filter(Boolean).join("\n\n"), {
    bare: (format: string): string => [...head, format].filter(Boolean).join("\n\n"),
    chars: knowledge.length,
  });
}

/**
 * The specialist as it writes the advice and briefs: on the model Admin sets for the eye's words where one is set (The
 * Eye, Admin → AI models → defaults), as the eye's writers and the SEO Report's summary are, since code has found what
 * matters and the writer only writes it up. Its own model otherwise. Never a model named in code.
 */
export async function writerOf(ctx: ActionCtx, member: TeamMember, companyId: Id<"companies">, line: Line): Promise<TeamMember> {
  const modelId: string | null = await ctx.runQuery(internal.aiModels.jobModelIdInternal, { useCase: SEES_MODEL_USE_CASE, companyId });
  if (!modelId) return member;
  await line("The writer's model", `Written with ${modelId}, the model set for the eye's words.`);
  return { ...member, requestedModelId: modelId };
}

/** How long each ask may take, and when the step must be done: a Convex action stops at ten minutes. */
export type Timing = { firstMs: number; againMs: number; mendMs: number; deadline: number };

/** An ask's time, or null when the step hasn't enough left for one. */
function timeFor(timing: Timing, ms: number): number | null {
  const left = Math.min(ms, timing.deadline - Date.now());
  return left >= LEAST_ASK_MS ? left : null;
}

export type Written<T> = { value: T | null; faults: string[]; busy?: boolean; asks: number };

/**
 * One topic's What to do, the eye's way: the short list code found (`adviceBrief`) and the wiki, asked once. An answer
 * whose shape broke (too few steps, a page with no step) is asked for again whole, once, without the wiki. Then only its
 * lines at fault are asked for again, each with its faults and the figures it may name, twice at most, and a line's new
 * words are kept only where they break fewer rules. Busy when the AI was too busy to give a first answer.
 */
export async function writeAdvice(ctx: ActionCtx, run: AskRun, writer: TeamMember, system: System, input: { map: TopicMap; rows: PageRow[]; facts: TopicFacts; parts: readonly PartCounts[] }, line: Line, timing: Timing): Promise<Written<Advice>> {
  const { map, rows, facts, parts } = input;
  const brief = adviceBrief(map, rows, facts, parts);
  const held = factsByKey(adviceHeld(map, rows, facts, parts));
  const prompt = advicePrompt(brief);
  const check = (answer: unknown) => checkAdvice(answer, rows, facts, held);
  const what = `the advice for ${facts.topic}`;
  await line("What the advice is written from", `${brief.facts.length} figures in ${prompt.length} characters, with ${system.chars} characters from the global wiki.`);
  let best: AdviceChecked | null = null;
  let asks = 0;
  let why = "No answer came back.";
  for (let attempt = 0; attempt <= WHOLE_AGAIN && (best === null || best.whole.length > 0); attempt += 1) {
    const limitMs = timeFor(timing, attempt === 0 ? timing.firstMs : timing.againMs);
    if (limitMs === null) break;
    try {
      asks += 1;
      const answer = await ask(ctx, run, writer, attempt === 0 ? what : `${what}, try ${attempt + 1}`, attempt === 0 ? system(ADVICE_FORMAT) : system.bare(ADVICE_FORMAT), attempt === 0 ? prompt : askedAgain(prompt, best?.whole ?? [why]), limitMs, undefined, false, THINKING, ADVICE_TOKENS);
      const checked = check(answer);
      if (checked.advice && (!best?.advice || checked.whole.length < best.whole.length || (checked.whole.length === best.whole.length && checked.faults.length < best.faults.length))) best = checked;
      else if (!best) best = checked;
    } catch (error) {
      why = failureSummary(error);
      if (isBusy(error)) {
        if (!best?.advice) return { value: null, faults: [why], busy: true, asks };
        break;
      }
    }
  }
  if (!best?.advice || !best.raw) return { value: null, faults: best?.faults.length ? best.faults : [why], asks };
  let mended: AdviceChecked = best;
  for (let round = 0; round < MENDS && mended.raw && mended.lines.length > 0; round += 1) {
    const raw = mended.raw;
    const fixed = await mendLines(ctx, run, writer, system, `${what}, lines at fault${round ? `, try ${round + 1}` : ""}`, mended.lines, brief.facts, held, timing, line, (fixes) => check(mendAdvice(raw, fixes)).lines);
    asks += fixed.asked ? 1 : 0;
    if (!fixed.kept.size) break;
    mended = check(mendAdvice(raw, fixed.kept));
  }
  return { value: mended.advice, faults: mended.faults, asks };
}

/**
 * The lines at fault asked for again on their own, with their faults and the figures they may name: the new words kept,
 * by where they go, only where they break fewer rules (`linesAfter` checks a try's lines in place).
 */
async function mendLines(ctx: ActionCtx, run: AskRun, writer: TeamMember, system: System, what: string, lines: readonly LineFault[], given: readonly Fact[], held: ReadonlyMap<string, Fact>, timing: Timing, line: Line, linesAfter: (fixes: ReadonlyMap<string, string>) => LineFault[]): Promise<{ kept: Map<string, string>; asked: boolean }> {
  const limitMs = timeFor(timing, timing.mendMs);
  if (limitMs === null) return { kept: new Map(), asked: false };
  const { prompt, ids } = mendPrompt(lines, given, held);
  let fixes: Map<string, string>;
  try {
    const answer = await ask(ctx, run, writer, what, system.bare(MEND_FORMAT), prompt, limitMs, undefined, false, THINKING, MEND_TOKENS);
    fixes = checkMend(answer, ids);
  } catch (error) {
    await line("Lines at fault not written again", failureSummary(error), true);
    return { kept: new Map(), asked: true };
  }
  const kept = betterLines(lines, linesAfter(fixes), fixes);
  await line("Lines at fault written again", `${kept.size} of the ${ids.size} lines asked for again now break fewer rules, in ${prompt.length} characters.`, kept.size < ids.size);
  return { kept, asked: true };
}

/** Which of two checks of a brief to keep: one that came back, then the fewest faults that ask for it whole, then the fewest. */
const betterBrief = (next: BriefChecked, now: BriefChecked | undefined) =>
  !now || (!!next.brief && (!now.brief || next.whole.length < now.whole.length || (next.whole.length === now.whole.length && next.faults.length < now.faults.length)));

export type WrittenBriefs = { briefs: Brief[]; faults: string[]; atFault: string[]; busy?: boolean; asks: number };

/**
 * A topic's page briefs, from outlines code built (`briefPrompt`): every brief in one answer with the wiki, then the
 * briefs missing or whose shape broke asked for again whole, once, without it. Then only the lines at fault are asked
 * for again, twice at most, as the advice's are. Written once a month and kept: a topic whose figures didn't move
 * carries last month's on (`topicAdviceRun.adviseTopic`). Busy when the AI was too busy to give a first answer.
 */
export async function writeBriefs(ctx: ActionCtx, run: AskRun, writer: TeamMember, system: System, input: { map: TopicMap; rows: PageRow[]; advice: Advice; facts: TopicFacts; parts: readonly PartCounts[]; extras: BriefExtras; only?: readonly string[] }, line: Line, timing: Timing): Promise<WrittenBriefs> {
  const { map, rows, advice, facts, parts, extras, only } = input;
  const heldList = adviceHeld(map, rows, facts, parts);
  const held = factsByKey(heldList);
  // `only`: the briefs someone opened, written then and no others (9 December 2026).
  const all = briefsFor(map, rows).filter((want) => !only || only.includes(want.id));
  const best = new Map<string, BriefChecked>();
  const check = (answer: unknown, wanted: readonly BriefFor[]) => checkBriefs(answer, wanted, facts, held, advice);
  const what = `the briefs for ${facts.topic}`;
  let asks = 0;
  let wanted: BriefFor[] = all;
  for (let attempt = 0; attempt <= WHOLE_AGAIN && wanted.length > 0; attempt += 1) {
    const limitMs = timeFor(timing, attempt === 0 ? timing.firstMs : timing.againMs);
    if (limitMs === null) break;
    const prompt = briefPrompt(map, rows, advice, facts, heldList, wanted, extras);
    if (attempt === 0) await line("What the briefs are written from", `${wanted.length} outlines in ${prompt.length} characters, with ${system.chars} characters from the global wiki.`);
    try {
      asks += 1;
      const faults = wanted.flatMap((want) => best.get(want.id)?.whole ?? []);
      const answer = await ask(ctx, run, writer, attempt === 0 ? what : `${what}, try ${attempt + 1}`, attempt === 0 ? system(BRIEF_FORMAT) : system.bare(BRIEF_FORMAT), attempt === 0 ? prompt : askedAgain(prompt, faults), limitMs, undefined, false, THINKING, BRIEFS_TOKENS);
      for (const [id, next] of check(answer, wanted)) if (betterBrief(next, best.get(id))) best.set(id, next);
    } catch (error) {
      const why = failureSummary(error);
      if (isBusy(error) && best.size === 0) return { briefs: [], faults: [why], atFault: all.map((want) => want.id), busy: true, asks };
      for (const want of wanted) if (!best.has(want.id)) best.set(want.id, { brief: null, faults: [why], whole: [why], lines: [], raw: null });
      if (isBusy(error)) break;
    }
    wanted = all.filter((want) => !best.get(want.id)?.brief || (best.get(want.id)?.whole.length ?? 0) > 0);
  }
  const given = heldList.filter((entry) => /^(?:topic|you)\./.test(entry.key) || /^[psk]\d+\./.test(entry.key));
  for (let round = 0; round < MENDS; round += 1) {
    const lines = all.flatMap((want) => (best.get(want.id)?.raw ? best.get(want.id)?.lines ?? [] : []));
    if (!lines.length) break;
    // Each brief's lines put back in it and checked in place: a brief's id starts every line's place ("p1, step 2…").
    const recheck = (fixes: ReadonlyMap<string, string>) => all.flatMap((want) => {
      const now = best.get(want.id);
      if (!now?.raw) return [];
      return check({ briefs: [mendBrief(now.raw, fixes)] }, [want]).get(want.id)?.lines ?? [];
    });
    const fixed = await mendLines(ctx, run, writer, system, `${what}, lines at fault${round ? `, try ${round + 1}` : ""}`, lines, given, held, timing, line, recheck);
    asks += fixed.asked ? 1 : 0;
    if (!fixed.kept.size) break;
    for (const want of all) {
      const now = best.get(want.id);
      if (now?.raw) best.set(want.id, check({ briefs: [mendBrief(now.raw, fixed.kept)] }, [want]).get(want.id) ?? now);
    }
  }
  const briefs = all.map((want) => best.get(want.id)?.brief).filter((brief): brief is Brief => !!brief);
  const faultsOf = all.map((want) => ({ id: want.id, faults: best.get(want.id)?.faults ?? [`There is no brief for ${want.id}.`] }));
  return { briefs, faults: faultsOf.flatMap((entry) => entry.faults), atFault: faultsOf.filter((entry) => entry.faults.length > 0).map((entry) => entry.id), asks };
}

type TopicAdviceResult = { runId: Id<"agentRuns"> | null; ok: boolean; why?: string; result?: string; costUsd?: number };

const resultValidator = v.object({
  runId: v.union(v.null(), v.id("agentRuns")),
  ok: v.boolean(),
  why: v.optional(v.string()),
  /** The map, the pages and the advice as JSON, for the screen that shows it once it is built. */
  result: v.optional(v.string()),
  costUsd: v.optional(v.number()),
});

/** A canvas run's time: the map's, then the advice's, inside one action's ten minutes. */
const CANVAS_STEP_MS = 9.5 * 60 * 1000;

export const writeTopicAdvice = internalAction({
  args: { companyId: v.id("companies"), facts: topicFactsValidator, runId: v.optional(v.id("agentRuns")) },
  returns: resultValidator,
  handler: async (ctx, args): Promise<TopicAdviceResult> => {
    const startedAt = Date.now();
    const facts: TopicFacts = args.facts;
    const runId: Id<"agentRuns"> | null = args.runId ?? await ctx.runMutation(internal.topicalAuthority.startTopicRunInternal, { companyId: args.companyId, host: facts.host, topic: facts.topic });
    if (!runId) return { runId: null, ok: false, why: "The Topical Authority specialist isn't made, or is switched off in Admin → Agents." };
    const run: AskRun = { runId, companyId: args.companyId, host: facts.host };
    const line: Line = async (heading, detail, failed = false) => { await ctx.runMutation(internal.roleRuns.logRunLine, { runId, companyId: args.companyId, heading, detail, failed }); };
    const finish = async (status: "SUCCESS" | "FAILED", summary: string) => { await ctx.runMutation(internal.roleRuns.finishRoleRun, { runId, status, summary }); };
    try {
      const member: TeamMember | null = await ctx.runQuery(internal.topicalAuthority.specialistInternal, {});
      if (!member) throw appError("NOT_FOUND", "The Topical Authority specialist isn't made.");
      const system = await systemFor(ctx, member, line);

      const mapped = await askChecked<TopicMap>(ctx, run, member, `the map of ${facts.topic}`, system(MAP_FORMAT), mapPrompt(facts), MAP_LIMIT_MS, MAP_TOKENS, (answer) => {
        const checked = checkMap(answer, facts);
        return { value: checked.map, faults: checked.faults };
      });
      const settled = settleMap(mapped.value, mapped.faults, facts);
      if (!settled) {
        await line("The map broke the rules every time", mapped.faults.slice(0, 12).join(" "), true);
        await finish("FAILED", `The map of ${facts.topic} broke the rules three times, so no advice was written.`);
        return { runId, ok: false, why: mapped.faults.slice(0, 6).join(" ") };
      }
      const map = settled.map;
      const rows = pageRows(map, facts);
      await line("Mapped the topic", `${map.subtopics.length} subtopics on ${rows.length} pages, the main page ${map.main}.${settled.mended ? ` ${settled.mended} keywords it didn't place were counted as left out.` : ""}`);

      const writer = await writerOf(ctx, member, args.companyId, line);
      const advised = await writeAdvice(ctx, run, writer, system, { map, rows, facts, parts: [] }, line, { firstMs: 3.5 * 60 * 1000, againMs: 2.5 * 60 * 1000, mendMs: 1.5 * 60 * 1000, deadline: startedAt + CANVAS_STEP_MS });
      if (!advised.value) {
        await line("The advice broke the rules every time", advised.faults.slice(0, 12).join(" "), true);
        await finish("FAILED", `The advice for ${facts.topic} didn't come back whole.`);
        return { runId, ok: false, why: advised.faults.slice(0, 6).join(" ") };
      }
      if (advised.faults.length > 0) await line("Advice lines still at fault", advised.faults.slice(0, 20).join(" "), true);
      const result = JSON.stringify({ map, rows, advice: advised.value, faults: advised.faults });
      await line("The topic's advice", result);
      const costUsd: number = await ctx.runQuery(internal.roleRuns.readRunCost, { runId });
      await finish("SUCCESS", `Wrote the advice for ${facts.topic} on ${facts.host}: ${map.subtopics.length} subtopics, ${rows.length} pages and ${advised.value.steps.length} steps${advised.faults.length ? `, with ${advised.faults.length} faults left` : ""}.`);
      return { runId, ok: true, result, costUsd };
    } catch (error) {
      const why = failureSummary(error);
      await finish("FAILED", why);
      return { runId, ok: false, why };
    }
  },
});

/** A finished advice run's answer, as `writeTopicAdvice` returns it: the map, its pages and the advice. */
type AdviceAnswer = { map: TopicMap; rows: PageRow[]; advice: Advice };

function readAdvice(result: string): AdviceAnswer | null {
  try {
    const answer = JSON.parse(result) as Partial<AdviceAnswer> | null;
    return answer && Array.isArray(answer.map?.subtopics) && Array.isArray(answer.rows) && Array.isArray(answer.advice?.steps) ? (answer as AdviceAnswer) : null;
  } catch {
    return null;
  }
}

/**
 * Each page's brief, from a finished advice run (Anthony, 6 December 2026: "the paragraphs are still not there in the
 * what to do", then "we need to fix it across everything"): every page of the plan and every subtopic left out gets 4 to
 * 6 steps, each opening to 2 to 4 paragraphs, written from the outline code built (`writeBriefs`). A canvas run has no
 * month's reads, so its outlines go without Google's questions and the tracked pages' headings. Its own run.
 */
export const writeTopicBriefs = internalAction({
  args: { companyId: v.id("companies"), facts: topicFactsValidator, result: v.string(), runId: v.optional(v.id("agentRuns")) },
  returns: resultValidator,
  handler: async (ctx, args): Promise<TopicAdviceResult> => {
    const startedAt = Date.now();
    const facts: TopicFacts = args.facts;
    const answer = readAdvice(args.result);
    if (!answer) return { runId: null, ok: false, why: "The advice run's answer isn't whole: it needs its map, pages and advice." };
    const runId: Id<"agentRuns"> | null = args.runId ?? await ctx.runMutation(internal.topicalAuthority.startTopicRunInternal, { companyId: args.companyId, host: facts.host, topic: facts.topic, briefs: true });
    if (!runId) return { runId: null, ok: false, why: "The Topical Authority specialist isn't made, or is switched off in Admin → Agents." };
    const run: AskRun = { runId, companyId: args.companyId, host: facts.host };
    const line: Line = async (heading, detail, failed = false) => { await ctx.runMutation(internal.roleRuns.logRunLine, { runId, companyId: args.companyId, heading, detail, failed }); };
    const finish = async (status: "SUCCESS" | "FAILED", summary: string) => { await ctx.runMutation(internal.roleRuns.finishRoleRun, { runId, status, summary }); };
    try {
      const member: TeamMember | null = await ctx.runQuery(internal.topicalAuthority.specialistInternal, {});
      if (!member) throw appError("NOT_FOUND", "The Topical Authority specialist isn't made.");
      const system = await systemFor(ctx, member, line);
      const writer = await writerOf(ctx, member, args.companyId, line);
      const { map, rows, advice } = answer;
      const written = await writeBriefs(ctx, run, writer, system, { map, rows, advice, facts, parts: [], extras: NO_EXTRAS }, line, { firstMs: 5 * 60 * 1000, againMs: 2 * 60 * 1000, mendMs: 1.25 * 60 * 1000, deadline: startedAt + CANVAS_STEP_MS });
      if (written.briefs.length === 0) {
        await line("The briefs broke the rules every time", written.faults.slice(0, 12).join(" "), true);
        await finish("FAILED", `No brief for ${facts.topic} came back whole.`);
        return { runId, ok: false, why: written.faults.slice(0, 6).join(" ") };
      }
      if (written.faults.length > 0) await line("Brief lines still at fault", written.faults.slice(0, 20).join(" "), true);
      const result = JSON.stringify({ briefs: written.briefs, faults: written.faults });
      await line("The pages' briefs", result);
      const costUsd: number = await ctx.runQuery(internal.roleRuns.readRunCost, { runId });
      const missing = briefsFor(map, rows).length - written.briefs.length;
      await finish("SUCCESS", `Wrote ${written.briefs.length} briefs for ${facts.topic} on ${facts.host}${missing ? `, with ${missing} missing` : ""}${written.faults.length ? `, with ${written.faults.length} faults left` : ""}.`);
      return { runId, ok: true, result, costUsd };
    } catch (error) {
      const why = failureSummary(error);
      await finish("FAILED", why);
      return { runId, ok: false, why };
    }
  },
});
