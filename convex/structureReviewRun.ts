"use node";

import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction, type ActionCtx } from "./_generated/server";
import { ASK_LIMIT_MS, ask, type AskRun } from "./insightsAsk";
import type { TeamMember } from "./insightsTeam";
import { readFacts } from "./structureReviewFacts";
import { reviewKey, reviewStepArgs, type FailedWhy } from "./structureReviews";
import { factsByKey } from "./utils/insightFacts";
import { appError } from "./utils/appError";
import { OTHER_SECTION, type StructureFacts } from "./utils/structureReview";
import {
  OWN_PARTS, PAGES_FORMAT, PLAN_FORMAT, SECTIONS_FORMAT, checkPages, checkPlan, checkSections, pagesPrompt, planPrompt, reviewFacts,
  sectionsPrompt, systemFor, type PageWords, type SectionWords,
} from "./utils/structureReviewWords";

/**
 * The site structure review, made in steps (site-structure-review-plan-2026-11-26.md phases 2 and 3), each booked and
 * watched by the collection steps (`collectionSteps.ts`, chain STRUCTURE) so a step the platform stops is carried on
 * from its place and nobody has to press anything again (AGENTS.md: "No queue waits on a person to press a button").
 * The places, in order: FACTS, then SECTIONS:n for each six parts' words, PAGES:n for each section's pages, PLAN, DONE.
 * Each writing step asks the Site structure reviewer once, and once more with its faults when an answer breaks a rule.
 */

/** The parts one SECTIONS step writes. */
const PARTS_A_STEP = 6;
/** The most an answer may run to: a section's 15 pages, or six parts, comfortably. */
const MOST_ANSWER_TOKENS = 12_000;

/** The parts the review writes about: the website's own (where it has them), then each Classification's section. */
export function partIds(facts: StructureFacts): string[] {
  const own = OWN_PARTS.filter((id) => {
    if (id === "gaps") return facts.gaps.length > 0;
    if (id === "blog") return facts.blog !== null;
    if (id === "filters") return facts.filters.pages > 0;
    if (id === "sells") return facts.analytics !== null && facts.sells.pages.length > 0;
    return true;
  });
  return [...own, ...facts.sections.map((section) => section.id)];
}

/** The sections with pages to review, by their place in the facts. */
const pageBatches = (facts: StructureFacts) => facts.sections.map((section, at) => ({ at, section })).filter(({ section }) => section.reviewed.length > 0);

/** The place after this one. */
export function nextPlace(place: string, facts: StructureFacts): string {
  const sectionSteps = Math.ceil(partIds(facts).length / PARTS_A_STEP);
  const batches = pageBatches(facts).map(({ at }) => at);
  const [kind, raw] = place.split(":");
  const at = Number(raw ?? 0);
  if (kind === "FACTS") return sectionSteps > 0 ? "SECTIONS:0" : batches.length > 0 ? `PAGES:${batches[0]}` : "PLAN";
  if (kind === "SECTIONS") return at + 1 < sectionSteps ? `SECTIONS:${at + 1}` : batches.length > 0 ? `PAGES:${batches[0]}` : "PLAN";
  if (kind === "PAGES") {
    const later = batches.find((batch) => batch > at);
    return later !== undefined ? `PAGES:${later}` : "PLAN";
  }
  return "DONE";
}

export const continueReview = internalAction({
  args: { ...reviewStepArgs, booking: v.optional(v.number()), closeOnly: v.optional(v.boolean()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const key = reviewKey(args.holdId);
    const start = await ctx.runMutation(internal.collectionSteps.stepStarted, { key, booking: args.booking });
    if (!start.go) return null;
    const base = { reviewId: args.reviewId, runId: args.runId, workflowExecutionId: args.workflowExecutionId, holdId: args.holdId, companyId: args.companyId, host: args.host };
    const fail = async (why: FailedWhy, detail: string) => { await ctx.runMutation(internal.structureReviews.failReview, { ...base, place: args.place, booking: args.booking, why, detail }); };
    const line = async (heading: string, detail: string, failed = false) => { await ctx.runMutation(internal.structureReviews.reviewLine, { runId: args.runId, companyId: args.companyId, heading, detail, failed }); };
    const handOn = async (place: string) => {
      await ctx.runMutation(internal.collectionSteps.handOn, { key, chain: "STRUCTURE", runId: args.runId, args: { ...base, place }, place, from: args.booking });
    };
    try {
      if (args.closeOnly) {
        await fail("STOPPED", "The platform stopped the review's steps too often, so it couldn't be finished.");
        return null;
      }
      const held = await ctx.runQuery(internal.structureReviews.reviewForRun, { reviewId: args.reviewId });
      if (held.status !== "MAKING") {
        await ctx.runMutation(internal.collectionSteps.closeChain, { key, booking: args.booking });
        return null;
      }

      if (args.place === "FACTS") {
        const result = await readFacts(ctx, args.holdId);
        if ("missing" in result) {
          await fail(result.missing, {
            NO_WEBSITE: "The website isn't held any more.",
            NO_SEARCH_CONSOLE: "Search Console isn't connected for this website.",
            NOT_BUILT: "Search Console hasn't saved this website's last 12 months yet.",
          }[result.missing]);
          return null;
        }
        const next = nextPlace("FACTS", result.facts);
        await ctx.runMutation(internal.structureReviews.saveFacts, { reviewId: args.reviewId, facts: result.facts, next });
        await line("Facts worked out", `${result.facts.sections.length} sections and ${result.facts.sections.reduce((sum, section) => sum + section.reviewed.length, 0)} pages to review, from ${result.facts.span.from} to ${result.facts.span.to}.`);
        await handOn(next);
        return null;
      }

      const facts = held.facts;
      if (!facts) throw appError("CONFLICT", "The review's facts aren't saved.");
      const member: TeamMember | null = await ctx.runQuery(internal.structureReviews.reviewerMember, {});
      if (!member) throw appError("NOT_CONFIGURED", "The Site structure reviewer isn't set up.");
      const run: AskRun = { runId: args.runId, companyId: args.companyId, host: args.host };
      const next = nextPlace(args.place, facts);
      const [kind, raw] = args.place.split(":");
      const at = Number(raw ?? 0);

      if (kind === "SECTIONS") {
        const ids = partIds(facts).slice(at * PARTS_A_STEP, (at + 1) * PARTS_A_STEP);
        const keyed = reviewFacts(facts, new Set());
        const byKey = factsByKey(keyed);
        const words = await writeChecked(ctx, run, member, `the review's words, part ${at + 1}`, systemFor(SECTIONS_FORMAT, member.instructions),
          sectionsPrompt(args.host, facts, keyed, ids), (answer) => checkSections(answer, ids, byKey), (word: SectionWords) => word.id, start.skip);
        if (words.left.length > 0) await line("Parts left out", `Their words broke the rules twice: ${words.left.join(" ")}`, true);
        await ctx.runMutation(internal.structureReviews.saveWords, { reviewId: args.reviewId, part: at, sections: words.kept, next });
      } else if (kind === "PAGES") {
        const section = facts.sections[at];
        const paths = new Set(section?.reviewed ?? []);
        const pages = facts.pages.filter((page) => paths.has(page.path));
        const ordered = (section?.reviewed ?? []).map((path) => pages.find((page) => page.path === path)).filter((page) => page !== undefined);
        const keyed = reviewFacts(facts, paths);
        const name = !section || section.id === OTHER_SECTION ? "the website's other pages" : `the “${section.name}” Classification`;
        const words = await writeChecked(ctx, run, member, `pages of ${name}`, systemFor(PAGES_FORMAT, member.instructions),
          pagesPrompt(args.host, ordered, keyed, name), (answer) => checkPages(answer, ordered.map((page) => page.path), factsByKey(keyed)), (word: PageWords) => word.path, start.skip);
        if (words.left.length > 0) await line("Pages left without words", `Their words broke the rules twice: ${words.left.join(" ")}`, true);
        await ctx.runMutation(internal.structureReviews.saveWords, { reviewId: args.reviewId, part: at, pages: words.kept, next });
      } else if (kind === "PLAN") {
        // The website's and the sections' figures only: each page comes with its label and first step, and a step's
        // searches are worked out by code. Every reviewed page's figures would be thousands of lines (More Handles: 2,000).
        const keyed = reviewFacts(facts, new Set());
        const byKey = factsByKey(keyed);
        const system = systemFor(PLAN_FORMAT, member.instructions);
        const prompt = planPrompt(args.host, facts, keyed, held.sections, held.pages);
        let checked = checkPlan(await ask(ctx, run, member, "the review's plan", system, prompt, ASK_LIMIT_MS, undefined, false, undefined, MOST_ANSWER_TOKENS), facts, byKey);
        if (!checked.words) {
          checked = checkPlan(await ask(ctx, run, member, "the review's plan, again", system, again(prompt, checked.faults), ASK_LIMIT_MS, undefined, false, undefined, MOST_ANSWER_TOKENS), facts, byKey);
        }
        if (!checked.words) {
          await fail("PLAN", `The plan's words broke the rules twice, so the review wasn't finished. ${checked.faults.slice(0, 6).join(" ")}`);
          return null;
        }
        await ctx.runMutation(internal.structureReviews.saveWords, { reviewId: args.reviewId, part: 0, plan: checked.words, next });
      } else if (kind === "DONE") {
        const pagesWritten = held.pages.length;
        await ctx.runMutation(internal.structureReviews.finishReview, {
          ...base, place: "DONE", booking: args.booking,
          summary: `Made the review of ${args.host}: ${held.sections.length} parts, ${pagesWritten} pages and a plan of ${held.plan?.steps.length ?? 0} steps. It waits for approval.`,
        });
        return null;
      } else {
        throw appError("INVALID_INPUT", `The review doesn't know the place ${args.place}.`);
      }
      await handOn(next);
      return null;
    } catch (error) {
      await fail("ERROR", error instanceof Error ? error.message : "The review stopped on an error.");
      return null;
    }
  },
});

/** A prompt asked again, with what broke the rules. */
function again(prompt: string, faults: readonly string[]): string {
  return `${prompt}\n\nYour last answer broke these rules. Write it again, fixing each:\n${faults.slice(0, 40).join("\n")}`;
}

/**
 * Ask, check, and ask once more with the faults when some of the answer breaks a rule: what passes either time is kept.
 * A step started a third time at the same place (`skip`) keeps what it can from one ask.
 */
async function writeChecked<Word>(
  ctx: ActionCtx,
  run: AskRun,
  member: TeamMember,
  what: string,
  system: string,
  prompt: string,
  check: (answer: unknown) => { words: Word[]; faults: string[] },
  idOf: (word: Word) => string,
  skip: boolean,
): Promise<{ kept: Word[]; left: string[] }> {
  const first = check(await ask(ctx, run, member, what, system, prompt, ASK_LIMIT_MS, undefined, false, undefined, MOST_ANSWER_TOKENS));
  if (first.faults.length === 0 || skip) return { kept: first.words, left: first.faults };
  const second = check(await ask(ctx, run, member, `${what}, again`, system, again(prompt, first.faults), ASK_LIMIT_MS, undefined, false, undefined, MOST_ANSWER_TOKENS));
  const kept = new Map<string, Word>();
  for (const word of [...first.words, ...second.words]) kept.set(idOf(word), word);
  const left = second.faults.filter((fault) => ![...kept.keys()].some((id) => fault.includes(id)));
  return { kept: [...kept.values()], left };
}
