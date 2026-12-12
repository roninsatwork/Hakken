"use node";

import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { ActionCtx } from "./_generated/server";
import { buildUntrustedKnowledgeContext } from "./aiPromptAssembly";
import { readPlatformWiki } from "./assistantKnowledge";
import { SEES_MODEL_USE_CASE } from "./aiModelService";
import type { TeamMember } from "./insightsTeam";
import { failureSummary } from "./roleRuns";
import { briefFor } from "./utils/insightBriefs";
import { GROUND_RULES } from "./utils/insightTeam";
import { WIKI_KNOWLEDGE_CHARS, WIKI_KNOWLEDGE_QUESTION } from "./utils/topicalAuthority";

/**
 * The Topical Authority specialist's system prompt and writer (topical-authority-agent-2026-12-06.md), for the advice the eye
 * writes when it's pressed (`seesAdviceActions.ts`, `topicTeamAdvice.ts`) and the topical map. From 10 to 12 December 2026 it
 * also wrote the yes or no checks the monthly build's What to do read pages with, until What to do stopped being written in
 * advance (advice-in-ask-hakken-2026-12-12.md). Before that it wrote each group's What to do itself.
 */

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
