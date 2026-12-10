"use node";

import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { ActionCtx } from "./_generated/server";
import { buildUntrustedKnowledgeContext } from "./aiPromptAssembly";
import { readPlatformWiki } from "./assistantKnowledge";
import { SEES_MODEL_USE_CASE } from "./aiModelService";
import { ask, type AskRun } from "./insightsAsk";
import type { TeamMember } from "./insightsTeam";
import { failureSummary } from "./roleRuns";
import { briefFor } from "./utils/insightBriefs";
import { GROUND_RULES } from "./utils/insightTeam";
import { WIKI_KNOWLEDGE_CHARS, WIKI_KNOWLEDGE_QUESTION, isBusy } from "./utils/topicalAuthority";
import { SAY_AGAIN_FORMAT, pageChecksFormat, readPageChecks, sayAgainPrompt, withSaid, type CheckedKind, type PageCheck } from "./utils/topicPageChecks";

/**
 * What the Topical Authority specialist writes (topical-authority-agent-2026-12-06.md): since 10 December 2026, only the yes or
 * no checks made on a page, from the global wiki's pages on topical authority. Jev answers them on the pages themselves, and code
 * words each What to do from the answers (`topicAdviceRun.ts`). Until then it wrote each group's What to do itself, and asked a
 * shop for pages it had.
 */

/** How long it may think, and how much it may write: thinking was most of a structure review's cost (26 November). */
const THINKING = "LOW";
const CHECKS_TOKENS = 16_000;
/** The longest the checks may take, and their lines at fault asked for again. */
const CHECKS_MS = 3.5 * 60 * 1000;
const AGAIN_MS = 1.5 * 60 * 1000;
/** An ask with less time than this left in its step isn't started: it waits for the next. */
const LEAST_ASK_MS = 45 * 1000;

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
 * The specialist as it writes the advice: on the model Admin sets for the eye's words where one is set (The
 * Eye, Admin → AI models → defaults), as the eye's writers and the SEO Report's summary are, since code has found what
 * matters and the writer only writes it up. Its own model otherwise. Never a model named in code.
 */
export async function writerOf(ctx: ActionCtx, member: TeamMember, companyId: Id<"companies">, line: Line): Promise<TeamMember> {
  const modelId: string | null = await ctx.runQuery(internal.aiModels.jobModelIdInternal, { useCase: SEES_MODEL_USE_CASE, companyId });
  if (!modelId) return member;
  await line("The writer's model", `Written with ${modelId}, the model set for the eye's words.`);
  return { ...member, requestedModelId: modelId };
}

/**
 * The yes or no checks made on a page (`utils/topicPageChecks.ts`), written once from the wiki for shops or for businesses that
 * sell their work. Advice that breaks a rule is asked for again on its own, once, and a check still at fault is left out. Null
 * where too few hold; `busy` when the AI was too busy to answer, and `late` when the step hasn't the time left to ask.
 */
export async function writePageChecks(ctx: ActionCtx, run: AskRun, member: TeamMember, kind: CheckedKind, line: Line, deadline: number): Promise<{ checks: PageCheck[] | null; busy?: boolean; late?: boolean }> {
  const left = (most: number) => { const ms = Math.min(most, deadline - Date.now()); return ms >= LEAST_ASK_MS ? ms : null; };
  if (left(CHECKS_MS) === null) return { checks: null, late: true };
  const what = `What to check on a page of ${kind === "SHOP" ? "a shop" : "a business that sells its work"}`;
  try {
    const system = await systemFor(ctx, member, line);
    const writer = await writerOf(ctx, member, run.companyId, line);
    const limitMs = left(CHECKS_MS);
    if (limitMs === null) return { checks: null, late: true };
    let answer = await ask(ctx, run, writer, what, system(pageChecksFormat(kind)), "Write the checks.", limitMs, undefined, false, THINKING, CHECKS_TOKENS);
    let read = readPageChecks(answer, kind);
    const againMs = left(AGAIN_MS);
    if (read.lines.length && againMs !== null) {
      try {
        answer = withSaid(answer, await ask(ctx, run, writer, `${what}, lines at fault`, system.bare(SAY_AGAIN_FORMAT), sayAgainPrompt(read.lines), againMs, undefined, false, THINKING, CHECKS_TOKENS));
        read = readPageChecks(answer, kind);
      } catch (error) {
        await line("Lines at fault not written again", failureSummary(error), true);
      }
    }
    await line(what, `${read.checks?.length ?? 0} checks: ${(read.checks ?? []).map((check) => check.key).join(", ") || "too few held to use"}.${read.faults.length ? ` Left out: ${read.faults.slice(0, 10).join(" ")}` : ""}`, !read.checks);
    return { checks: read.checks };
  } catch (error) {
    await line("The checks couldn't be written", failureSummary(error), true);
    return { checks: null, ...(isBusy(error) ? { busy: true } : {}) };
  }
}
