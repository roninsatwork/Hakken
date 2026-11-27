"use node";

import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction, type ActionCtx } from "./_generated/server";
import { ask, type AskRun } from "./insightsAsk";
import type { TeamMember } from "./insightsTeam";
import { readFacts } from "./structureReviewFacts";
import { reviewKey, reviewStepArgs, type FailedWhy } from "./structureReviews";
import { factsByKey } from "./utils/insightFacts";
import { appError } from "./utils/appError";
import { OTHER_SECTION, type StructureFacts } from "./utils/structureReview";
import {
  OWN_PARTS, PAGES_FORMAT, PLAN_FORMAT, SECTIONS_FORMAT, checkPages, checkPlan, checkSections, pagesPrompt, planPrompt, reviewFacts,
  sectionsPrompt, systemFor, type PageWords, type PlanWords, type SectionWords,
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
/**
 * How often a step asks again for what broke a rule, or for an answer that wasn't whole: twice, each time only for what
 * is still missing. The first More Handles review (26 November 2026) stopped on one answer cut off after 66 letters.
 */
const AGAIN = 2;
/**
 * How long the reviewer may think before it writes: Low. Left unsaid, every call went at Medium
 * (`withVertexThinkingDefault`), and on the first More Handles review (26 November 2026, $5.11) thinking was most of
 * the tokens. Anthony, the same day: "the thinking level is causing the costs, put it on low".
 */
export const STRUCTURE_THINKING_LEVEL = "LOW";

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
        const words = await writeChecked(ctx, run, member, `the review's words, part ${at + 1}`, systemFor(SECTIONS_FORMAT, member.instructions), ids,
          (some) => sectionsPrompt(args.host, facts, keyed, some), (answer, some) => checkSections(answer, some, byKey), (word: SectionWords) => word.id, start.skip);
        if (words.left.length > 0) await line("Parts left out", `Their words broke the rules twice: ${words.left.join(" ")}`, true);
        await ctx.runMutation(internal.structureReviews.saveWords, { reviewId: args.reviewId, part: at, sections: words.kept, next });
      } else if (kind === "PAGES") {
        const section = facts.sections[at];
        const paths = new Set(section?.reviewed ?? []);
        const pages = facts.pages.filter((page) => paths.has(page.path));
        const ordered = (section?.reviewed ?? []).map((path) => pages.find((page) => page.path === path)).filter((page) => page !== undefined);
        const keyed = reviewFacts(facts, paths);
        const name = !section || section.id === OTHER_SECTION ? "the website's other pages" : `the “${section.name}” Classification`;
        const byKey = factsByKey(keyed);
        const words = await writeChecked(ctx, run, member, `pages of ${name}`, systemFor(PAGES_FORMAT, member.instructions), ordered.map((page) => page.path),
          (some) => pagesPrompt(args.host, ordered.filter((page) => some.includes(page.path)), keyed, name), (answer, some) => checkPages(answer, some, byKey), (word: PageWords) => word.path, start.skip);
        if (words.left.length > 0) await line("Pages left without words", `Their words broke the rules twice: ${words.left.join(" ")}`, true);
        await ctx.runMutation(internal.structureReviews.saveWords, { reviewId: args.reviewId, part: at, pages: words.kept, next });
      } else if (kind === "PLAN") {
        // The website's and the sections' figures only: each page comes with its label and first step, and a step's
        // searches are worked out by code. Every reviewed page's figures would be thousands of lines (More Handles: 2,000).
        const keyed = reviewFacts(facts, new Set());
        const byKey = factsByKey(keyed);
        const system = systemFor(PLAN_FORMAT, member.instructions);
        const prompt = planPrompt(args.host, facts, keyed, held.sections, held.pages);
        // Asked again while some of it broke a rule, keeping the fullest plan any ask gave (most steps, then most rules).
        let checked: ReturnType<typeof checkPlan> = { words: null, faults: [] };
        let faults: string[] = [];
        const size = (words: PlanWords | null) => (words ? words.steps.length * 100 + words.tidy.length + words.first.steps.length : -1);
        for (let attempt = 0; attempt <= AGAIN && (attempt === 0 || faults.length > 0); attempt += 1) {
          let answer: ReturnType<typeof checkPlan>;
          try {
            answer = checkPlan(await ask(ctx, run, member, attempt === 0 ? "the review's plan" : `the review's plan, try ${attempt + 1}`, system, attempt === 0 ? prompt : again(prompt, faults), undefined, undefined, false, STRUCTURE_THINKING_LEVEL), facts, byKey);
          } catch (error) {
            answer = { words: null, faults: [error instanceof Error ? error.message : "The answer wasn't whole."] };
          }
          faults = answer.faults;
          if (size(answer.words) > size(checked.words)) checked = answer;
        }
        if (checked.words && checked.faults.length > 0) await line("Plan lines left out", `They broke the rules every time: ${checked.faults.slice(0, 8).join(" ")}`, true);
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
 * Ask for every item, check each, then ask again only for the items that broke a rule or didn't come back, with their
 * faults, up to `AGAIN` more times: what passes any time is kept, in the items' own order. An answer that isn't whole
 * counts as every item it was asked for still missing. A step started a third time at the same place (`skip`) asks once.
 */
async function writeChecked<Word>(
  ctx: ActionCtx,
  run: AskRun,
  member: TeamMember,
  what: string,
  system: string,
  ids: readonly string[],
  promptFor: (ids: string[]) => string,
  check: (answer: unknown, ids: string[]) => { words: Word[]; faults: string[] },
  idOf: (word: Word) => string,
  skip: boolean,
): Promise<{ kept: Word[]; left: string[] }> {
  const kept = new Map<string, Word>();
  let pending = [...ids];
  let faults: string[] = [];
  for (let attempt = 0; attempt <= (skip ? 0 : AGAIN) && pending.length > 0; attempt += 1) {
    const prompt = attempt === 0 ? promptFor(pending) : again(promptFor(pending), faults);
    try {
      const checked = check(await ask(ctx, run, member, attempt === 0 ? what : `${what}, try ${attempt + 1}`, system, prompt, undefined, undefined, false, STRUCTURE_THINKING_LEVEL), pending);
      for (const word of checked.words) kept.set(idOf(word), word);
      faults = checked.faults;
    } catch (error) {
      faults = [error instanceof Error ? error.message : "The answer wasn't whole."];
    }
    pending = pending.filter((id) => !kept.has(id));
  }
  return { kept: ids.flatMap((id) => kept.get(id) ?? []), left: pending.length > 0 ? faults : [] };
}
