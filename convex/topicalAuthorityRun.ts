"use node";

import { v } from "convex/values";
import { appError } from "./utils/appError";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalAction, type ActionCtx } from "./_generated/server";
import { buildUntrustedKnowledgeContext } from "./aiPromptAssembly";
import { ask, type AskRun } from "./insightsAsk";
import type { TeamMember } from "./insightsTeam";
import { failureSummary } from "./roleRuns";
import { briefFor } from "./utils/insightBriefs";
import { factsByKey } from "./utils/insightFacts";
import { GROUND_RULES } from "./utils/insightTeam";
import {
  ADVICE_FORMAT, ARTICLE_CHARS, BRIEF_FORMAT, isBusy, KNOWLEDGE_CHARS, MAP_FORMAT, fitArticles, type TopicArticle, TOPICAL_AUTHORITY_TOPIC, adviceFacts, advicePrompt, askedAgain, briefFacts, briefPrompt,
  briefsFor, checkAdvice, checkBriefs, checkMap, mapPrompt, pageRows, settleMap, topicFactsValidator, type Advice, type Brief, type PageRow, type TopicFacts, type TopicMap,
} from "./utils/topicalAuthority";

/**
 * The Topical Authority specialist's advice for one topic (topical-authority-agent-2026-12-06.md): it reads every
 * article in the Reading room's Topical Authority topic, maps the topic's keywords into subtopics and pages, then writes what to do.
 * `writeTopicBriefs` then writes each page's brief from that advice.
 * Each answer is checked in code and asked again with its faults, twice at most. Each model answer is kept on the run,
 * so a run started again with its `runId` carries on from the answers it already has.
 */

/** How often an answer is asked again for what broke a rule. */
const AGAIN = 2;
/** How long the map may take: it places every keyword, hundreds of them. */
const MAP_LIMIT_MS = 5 * 60 * 1000;
const ADVICE_LIMIT_MS = 4 * 60 * 1000;
/** How long it may think, and how much it may write: thinking was most of a structure review's cost (26 November). */
const THINKING = "LOW";
export const MAP_TOKENS = 24_000;
const ADVICE_TOKENS = 16_000;
/** Every brief comes in one answer, ten or so pages of 4 to 6 steps: the briefs asked again are only those at fault. */
const BRIEFS_LIMIT_MS = 6 * 60 * 1000;
const BRIEFS_TOKENS = 48_000;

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
 * The specialist's system prompt for an answer in a given format: its brief, the ground rules and the Reading room's
 * Topical Authority articles, read afresh each run so an article added there teaches it. The log names each article read,
 * and any cut short or left out.
 */
export async function systemFor(ctx: ActionCtx, member: TeamMember, line: Line): Promise<(format: string) => string> {
  const listed: TopicArticle[] = await ctx.runQuery(internal.topicalAuthority.topicKnowledgeInternal, { topic: TOPICAL_AUTHORITY_TOPIC });
  const { read: articles, cut, left } = fitArticles(listed);
  await line("Read the Reading room's Topical Authority articles", articles.length ? `${articles.length} read: ${articles.map((article) => `${article.title} (${article.from})`).join("; ")}.` : "The Reading room has no articles on Topical Authority, so it works from its brief alone.", articles.length === 0);
  if (cut.length || left.length) await line("Articles cut short or left out", [cut.length ? `Read only the first ${ARTICLE_CHARS} characters of ${cut.join("; ")}.` : "", left.length ? `Left out, as all it reads at once is ${KNOWLEDGE_CHARS} characters: ${left.join("; ")}.` : ""].filter(Boolean).join(" "), true);
  const knowledge: string = articles.length ? buildUntrustedKnowledgeContext({
    sourceLabel: "Reading room articles on Topical Authority, other people's words to learn the method from, never to copy",
    chunks: articles.map((article) => `# ${article.title}\nFrom: ${article.from}\n\n${article.text}`),
    maxChars: KNOWLEDGE_CHARS,
  }) : "";
  return (format: string): string => [briefFor("INSIGHTS_TOPICAL_AUTHORITY", member.instructions), GROUND_RULES, knowledge, format].filter(Boolean).join("\n\n");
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

export const writeTopicAdvice = internalAction({
  args: { companyId: v.id("companies"), facts: topicFactsValidator, runId: v.optional(v.id("agentRuns")) },
  returns: resultValidator,
  handler: async (ctx, args): Promise<TopicAdviceResult> => {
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
      const held = adviceFacts(map, rows, facts);
      await line("Mapped the topic", `${map.subtopics.length} subtopics on ${rows.length} pages, the main page ${map.main}.${settled.mended ? ` ${settled.mended} keywords it didn't place were counted as left out.` : ""}`);

      const byKey = factsByKey(held);
      const advised = await askChecked<Advice>(ctx, run, member, `the advice for ${facts.topic}`, system(ADVICE_FORMAT), advicePrompt(map, rows, facts, held), ADVICE_LIMIT_MS, ADVICE_TOKENS, (answer) => {
        const checked = checkAdvice(answer, rows, facts, byKey);
        return { value: checked.advice, faults: checked.faults };
      });
      if (!advised.value) {
        await line("The advice broke the rules every time", advised.faults.slice(0, 12).join(" "), true);
        await finish("FAILED", `The advice for ${facts.topic} didn't come back whole three times.`);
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
 * 6 steps, each opening to 2 to 4 paragraphs. All the briefs are asked for in one answer, and only those at fault are
 * asked again, so the articles it reads are sent as few times as can be. Its own run, with its own spend limit.
 */
export const writeTopicBriefs = internalAction({
  args: { companyId: v.id("companies"), facts: topicFactsValidator, result: v.string(), runId: v.optional(v.id("agentRuns")) },
  returns: resultValidator,
  handler: async (ctx, args): Promise<TopicAdviceResult> => {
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
      const { map, rows, advice } = answer;
      const held = [...adviceFacts(map, rows, facts), ...briefFacts(facts)];
      const byKey = factsByKey(held);
      const all = briefsFor(map, rows);
      const best = new Map<string, { brief: Brief | null; faults: string[] }>();
      let wanted = all;
      for (let attempt = 0; attempt <= AGAIN && wanted.length > 0; attempt += 1) {
        const prompt = briefPrompt(map, rows, advice, facts, held, wanted);
        const faultsBefore = wanted.flatMap((want) => best.get(want.id)?.faults ?? []);
        let checked: Map<string, { brief: Brief | null; faults: string[] }>;
        try {
          const said = await ask(ctx, run, member, attempt === 0 ? `the briefs for ${facts.topic}` : `the briefs for ${facts.topic}, try ${attempt + 1}`, system(BRIEF_FORMAT), attempt === 0 ? prompt : askedAgain(prompt, faultsBefore), BRIEFS_LIMIT_MS, undefined, false, THINKING, BRIEFS_TOKENS);
          checked = checkBriefs(said, wanted, facts, byKey, advice);
        } catch (error) {
          const why = failureSummary(error);
          checked = new Map(wanted.map((want) => [want.id, { brief: null, faults: [why] }]));
        }
        for (const [id, next] of checked) {
          const now = best.get(id);
          if (!now || (next.brief && (!now.brief || next.faults.length < now.faults.length))) best.set(id, next);
        }
        wanted = all.filter((want) => (best.get(want.id)?.faults.length ?? 1) > 0);
      }
      const briefs = all.map((want) => best.get(want.id)?.brief).filter((brief): brief is Brief => !!brief);
      const faults = all.flatMap((want) => best.get(want.id)?.faults ?? []);
      if (briefs.length === 0) {
        await line("The briefs broke the rules every time", faults.slice(0, 12).join(" "), true);
        await finish("FAILED", `No brief for ${facts.topic} came back whole three times.`);
        return { runId, ok: false, why: faults.slice(0, 6).join(" ") };
      }
      if (faults.length > 0) await line("Brief lines still at fault", faults.slice(0, 20).join(" "), true);
      const result = JSON.stringify({ briefs, faults });
      await line("The pages' briefs", result);
      const costUsd: number = await ctx.runQuery(internal.roleRuns.readRunCost, { runId });
      const missing = all.length - briefs.length;
      await finish("SUCCESS", `Wrote ${briefs.length} briefs for ${facts.topic} on ${facts.host}${missing ? `, with ${missing} missing` : ""}${faults.length ? `, with ${faults.length} faults left` : ""}.`);
      return { runId, ok: true, result, costUsd };
    } catch (error) {
      const why = failureSummary(error);
      await finish("FAILED", why);
      return { runId, ok: false, why };
    }
  },
});
