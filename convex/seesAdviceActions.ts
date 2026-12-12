"use node";

import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalAction, type ActionCtx } from "./_generated/server";
import { SEES_MODEL_USE_CASE } from "./aiModelService";
import { ask, type AskRun } from "./insightsAsk";
import type { TeamMember } from "./insightsTeam";
import { monthFirstDay } from "./mapResults";
import { draftReply } from "./reviewReplyActions";
import { failureSummary } from "./roleRuns";
import { adviceTargetValidator, type AdviceDue } from "./seesAdvice";
import { TOPICS_ROLE } from "./topicMap";
import { TOPIC_MOST_USD, writeKeyTopic, writeWebsite } from "./topicTeamAdvice";
import { systemFor, type Line } from "./topicalAuthorityRun";
import type { SeesAdvice } from "./utils/sees/advice";
import { INSIGHTS_LEAD_ROLE } from "./utils/agentRoles";
import { checkMeaning, MEANING_ASK_MS, MEANING_TASK, MEANING_TOKENS, meaningPrompt, type CheckedMeaning } from "./utils/sees/meaning";
import { REPLIER } from "./utils/reviewReplier";
import { appError } from "./utils/appError";
import { WHOLE_WEBSITE } from "./utils/topicCounts";
import { BRIEF_FORMAT, briefPrompt, checkBriefs, type BriefPage } from "./utils/topicalMapsBrief";

/**
 * The eye's advice written when it's pressed (advice-in-ask-hakken-2026-12-12.md): What to do for a key topic or the whole
 * website by Ask Hakken with the Topical Authority specialist, as the monthly update wrote it until 12 December 2026, or
 * what one page to write needs, or what to change on one to improve, by the specialist, as the map wrote them, or the reply
 * to one of your reviews, by the review replier, or what a Reading room story means for the website, by the Head of
 * Strategy. Each is saved where it's kept for the website, then on the press's answer, which is charged once.
 */

/** A page's brief: how long its answer may be and take. */
const BRIEF_TOKENS = 12_000;
const BRIEF_ASK_MS = 3 * 60 * 1000;
/** What the specialist is shown for one page: its headings as read, and Google's questions and related searches. */
const HEADINGS_SHOWN = 30;
const GOOGLE_QUESTIONS_SHOWN = 8;
const RELATED_SHOWN = 10;

type Written = { advice: SeesAdvice; runId?: Id<"agentRuns"> } | { advice: null; why: string; runId?: Id<"agentRuns"> };

export const writeAdviceAnswer = internalAction({
  args: { answerId: v.id("seesAnswers"), holdId: v.id("companyWebsites"), companyId: v.id("companies"), target: adviceTargetValidator },
  returns: v.null(),
  handler: async (ctx, args): Promise<null> => {
    const failed = async (why: string, runId?: Id<"agentRuns">) => {
      await ctx.runMutation(internal.seesAsk.saveSeesAnswer, { answerId: args.answerId, status: "FAILED", says: [], steps: [], failedWhy: why, ...(runId ? { runId } : {}) });
      return null;
    };
    try {
      const due = await ctx.runQuery(internal.seesAdvice.adviceDueInternal, { holdId: args.holdId, target: args.target });
      if (!due) return await failed("There's nothing on this page to write advice for.");
      // Written by someone else's press since this one began: theirs is shown, and this press costs nothing.
      if (due.advice) {
        await ctx.runMutation(internal.seesAsk.saveSeesAnswer, { answerId: args.answerId, status: "WRITTEN", says: [], steps: [], advice: due.advice, role: roleOf(due), free: true });
        return null;
      }
      const written = await writeFor(ctx, args.companyId, args.holdId, due);
      if (!written.advice) return await failed(written.why, written.runId);
      await ctx.runMutation(internal.seesAsk.saveSeesAnswer, { answerId: args.answerId, status: "WRITTEN", says: [], steps: [], advice: written.advice, role: roleOf(due), ...(written.runId ? { runId: written.runId } : {}) });
    } catch (error) {
      return await failed(failureSummary(error));
    }
    return null;
  },
});

/** Who wrote a press's advice: the review replier for a reply, the Head of Strategy for a story, the Topical Authority specialist otherwise. */
const roleOf = (due: AdviceDue) => (due.kind === "REVIEW" ? REPLIER.systemKey : due.kind === "MEANING" ? INSIGHTS_LEAD_ROLE : TOPICS_ROLE);

async function writeFor(ctx: ActionCtx, companyId: Id<"companies">, holdId: Id<"companyWebsites">, due: AdviceDue): Promise<Written> {
  if (due.kind === "TOPIC") {
    const done = await writeKeyTopic(ctx, { buildId: due.buildId, groupKey: due.groupKey, mostUsd: TOPIC_MOST_USD, last: true });
    if (!done.ok) return { advice: null, why: done.why ?? "It wasn't written.", ...(done.runId ? { runId: done.runId } : {}) };
    await ctx.runMutation(internal.topicAdvice.saveGroupAdviceInternal, { buildId: due.buildId, groupKey: due.groupKey, steps: done.steps, stand: done.stand, standing: due.standing });
    return { advice: { kind: "STEPS", stand: done.stand, steps: done.steps }, ...(done.runId ? { runId: done.runId } : {}) };
  }
  if (due.kind === "WEBSITE") {
    const runId = await ctx.runMutation(internal.seesAdvice.beginAdviceRunInternal, { companyId, title: "What to do for the whole website, asked for on the eye" });
    if (!runId) return { advice: null, why: "The Topical Authority specialist is off." };
    const line = lineFor(ctx, runId, companyId);
    try {
      const state = await ctx.runQuery(internal.topicMap.buildStateInternal, { buildId: due.buildId });
      const firsts = state ? await ctx.runQuery(internal.seesAdvice.firstStepsInternal, { holdId: state.companyWebsiteId, buildId: due.buildId }) : [];
      const steps = await writeWebsite(ctx, due.buildId, runId, companyId, new Map(firsts.map((each) => [each.groupKey, each.title])), line);
      await ctx.runMutation(internal.topicAdvice.saveGroupAdviceInternal, { buildId: due.buildId, groupKey: WHOLE_WEBSITE, steps });
      await ctx.runMutation(internal.roleRuns.finishRoleRun, { runId, status: "SUCCESS", summary: `${steps.length} steps written for the whole website.` });
      return { advice: { kind: "STEPS", stand: [], steps }, runId };
    } catch (error) {
      const why = failureSummary(error);
      await ctx.runMutation(internal.roleRuns.finishRoleRun, { runId, status: "FAILED", summary: why });
      return { advice: null, why, runId };
    }
  }
  if (due.kind === "REVIEW") {
    const text = await draftReply(ctx, { companyId, companyWebsiteId: holdId, listingId: due.listingId, business: due.business, review: due.review });
    return text ? { advice: { kind: "REPLY", text } } : { advice: null, why: "The reply writer is off, or wrote nothing." };
  }
  if (due.kind === "MEANING") return await writeMeaning(ctx, companyId, holdId, due);
  return await writeBrief(ctx, companyId, due);
}

const lineFor = (ctx: ActionCtx, runId: Id<"agentRuns">, companyId: Id<"companies">): Line => async (heading, detail, failed = false) => {
  await ctx.runMutation(internal.roleRuns.logRunLine, { runId, companyId, heading, detail, failed });
};

/** What one page to write needs, or what to change on one to improve, by the specialist, held to the map's checks and sent back once. */
async function writeBrief(ctx: ActionCtx, companyId: Id<"companies">, due: Extract<AdviceDue, { kind: "MAP_PAGE" }>): Promise<Written> {
  const info = await ctx.runQuery(internal.seesAdvice.mapPageForBriefInternal, { pageId: due.pageId });
  if (!info) return { advice: null, why: "The page isn't one to write or improve on the newest map." };
  const specialist: TeamMember | null = await ctx.runQuery(internal.topicalAuthority.specialistInternal, {});
  if (!specialist?.isActive) return { advice: null, why: "The Topical Authority specialist is off." };
  const runId = await ctx.runMutation(internal.seesAdvice.beginAdviceRunInternal, { companyId, title: `What ${info.name} needs, asked for on the eye: ${info.host}` });
  if (!runId) return { advice: null, why: "The Topical Authority specialist is off." };
  const line = lineFor(ctx, runId, companyId);
  try {
    const held = await ctx.runQuery(internal.mapResults.mapResultsHeldInternal, { searches: info.searches.map((each) => each.search), locationCode: info.locationCode, firstDay: monthFirstDay(info.startedAt) });
    const address = info.page ? `https://${info.host}${info.page.startsWith("/") ? info.page : `/${info.page}`}` : null;
    const reads = info.status === "IMPROVE" && address ? await ctx.runQuery(internal.topicPages.headingsAndLinksInternal, { urls: [address], month: info.month }) : [];
    const asked: BriefPage = {
      key: info.key, name: info.name, kind: info.kind as BriefPage["kind"], status: info.status, group: info.group, feedsName: info.feedsName, searches: info.searches,
      questions: [...new Set(held.flatMap((each) => each.questions))].slice(0, GOOGLE_QUESTIONS_SHOWN),
      related: [...new Set(held.flatMap((each) => each.related))].slice(0, RELATED_SHOWN),
      page: info.page, headings: (reads[0]?.headings ?? []).slice(0, HEADINGS_SHOWN).map((heading) => `H${heading.level} ${heading.text}`),
    };
    const { business } = await ctx.runQuery(internal.topicalMapsFull.carriedTopicInternal, { buildId: info.buildId, key: info.groupKey });
    const who = business ? `${info.host}. ${business}` : info.host;
    const system = await systemFor(ctx, specialist, line);
    const run = { runId, companyId, host: info.host };
    const first = checkBriefs(await ask(ctx, run, specialist, `what ${info.name} needs`, system(BRIEF_FORMAT), briefPrompt(who, info.topicName, [asked]), BRIEF_ASK_MS, undefined, false, "LOW", BRIEF_TOKENS), [asked]);
    let brief = first.briefs.get(asked.key);
    if (first.faults.length) {
      await line("Sent back", first.faults.join("\n"), true);
      const again = checkBriefs(await ask(ctx, run, specialist, `what ${info.name} needs, mended`, system.bare(BRIEF_FORMAT), briefPrompt(who, info.topicName, [asked], first.faults), BRIEF_ASK_MS, undefined, false, "LOW", BRIEF_TOKENS), [asked]);
      brief = again.briefs.get(asked.key) ?? brief;
    }
    if (!brief) throw appError("UPSTREAM_FAILURE", "The specialist gave no brief for the page.");
    await ctx.runMutation(internal.topicalMapsFull.saveBriefsInternal, { buildId: info.buildId, briefs: [{ id: due.pageId, brief }] });
    await ctx.runMutation(internal.roleRuns.finishRoleRun, { runId, status: "SUCCESS", summary: `What ${info.name} needs, written.` });
    return { advice: { kind: "BRIEF", status: info.status, pageKind: info.kind, who: brief.who, headings: brief.headings, questions: brief.questions, words: brief.words, proof: brief.proof, change: brief.change }, runId };
  } catch (error) {
    const why = failureSummary(error);
    await ctx.runMutation(internal.roleRuns.finishRoleRun, { runId, status: "FAILED", summary: why });
    return { advice: null, why, runId };
  }
}

/**
 * What a Reading room story means for the website, by the Head of Strategy on the model Admin sets for the eye's words, as
 * the SEO Report's summary is written (advice-in-ask-hakken-2026-12-12.md, question 5). Held to the writing rules and sent
 * back once; what still breaks them is left out, and with nothing left the press fails and costs nothing.
 */
async function writeMeaning(ctx: ActionCtx, companyId: Id<"companies">, holdId: Id<"companyWebsites">, due: Extract<AdviceDue, { kind: "MEANING" }>): Promise<Written> {
  const lead: TeamMember | null = await ctx.runQuery(internal.seesAdvice.meaningWriterInternal, {});
  if (!lead?.isActive) return { advice: null, why: "The Head of Strategy is off." };
  const runId = await ctx.runMutation(internal.seesAdvice.beginAdviceRunInternal, { companyId, title: `What "${due.story.title}" means for ${due.host}, asked for on the eye`, role: INSIGHTS_LEAD_ROLE });
  if (!runId) return { advice: null, why: "The Head of Strategy is off." };
  const line = lineFor(ctx, runId, companyId);
  try {
    const wordsModelId: string | null = await ctx.runQuery(internal.aiModels.jobModelIdInternal, { useCase: SEES_MODEL_USE_CASE, companyId });
    const member: TeamMember = wordsModelId ? { ...lead, requestedModelId: wordsModelId } : lead;
    const business = await ctx.runQuery(internal.holdProfiles.businessOfInternal, { companyId, websiteId: due.websiteId });
    const website = { host: due.host, sector: business?.sector ?? null, description: business?.description ?? null };
    const run: AskRun = { runId, companyId, host: due.host };
    const what = `what "${due.story.title.slice(0, 80)}" means`;
    let best: CheckedMeaning = checkMeaning(await ask(ctx, run, member, what, MEANING_TASK, meaningPrompt(due.story, website), MEANING_ASK_MS, undefined, false, "LOW", MEANING_TOKENS));
    if (best.faults.length) {
      await line("Sent back", best.faults.join("\n"), true);
      try {
        const again = checkMeaning(await ask(ctx, run, member, `${what}, mended`, MEANING_TASK, meaningPrompt(due.story, website, best), MEANING_ASK_MS, undefined, false, "LOW", MEANING_TOKENS));
        if (again.kept.length && (again.faults.length <= best.faults.length || !best.kept.length)) best = again;
        if (again.faults.length) await line("Still broke a rule", again.faults.join("\n"), true);
      } catch (error) {
        await line("Not mended", failureSummary(error), true);
      }
    }
    if (!best.kept.length) throw appError("UPSTREAM_FAILURE", "The writer gave no paragraph that kept to the writing rules.");
    await ctx.runMutation(internal.seesAdvice.saveMeaningInternal, { holdId, storyId: due.storyId, paragraphs: best.kept, writtenFor: due.writtenFor });
    await line("What it means", best.kept.join("\n\n"));
    await ctx.runMutation(internal.roleRuns.finishRoleRun, { runId, status: "SUCCESS", summary: `What "${due.story.title.slice(0, 80)}" means for ${due.host}, written.` });
    return { advice: { kind: "MEANING", paragraphs: best.kept }, runId };
  } catch (error) {
    const why = failureSummary(error);
    await ctx.runMutation(internal.roleRuns.finishRoleRun, { runId, status: "FAILED", summary: why });
    return { advice: null, why, runId };
  }
}
