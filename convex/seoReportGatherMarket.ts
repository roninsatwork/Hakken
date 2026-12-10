import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalQuery, type ActionCtx, type QueryCtx } from "./_generated/server";
import { questionRows } from "./generativeSearch";
import { answersSeenBy } from "./holdProfiles";
import { AI_ENGINES, answerPlace, type AiEngine } from "./seoAiEngines";
import { findMySite, groupOwner, listHold } from "./siteAccess";
import { readSiteAndRivals } from "./siteCharts";
import { listGroupNames } from "./siteListAi";
import type { GatherInput, MarketSlice, NowBefore, ReportRow } from "./utils/seoReportShape";
import { appError } from "./utils/appError";

/**
 * The SEO Report's Leaderboards and AI answers (insights-seo-report-plan-2026-12-07.md, phase 5), read from what
 * Visibility's monthly collection saved, as the sections' own screens read it, so a figure here is the figure there:
 *
 * - **Leaderboards**: `readSiteAndRivals`, Visibility's own read of the website and every website it tracks at the newest
 *   check. Every tracked website, with no cap but the number tracked.
 * - **AI answers** (R16): counted as Generative Search counts them. The list's day rows (`siteListAiDays`) add up every
 *   question's answers that named the website on each check day, as Mentions' chart does with no question ticked. The
 *   questions are Tracked AI searches' own (`questionRows`), each with how many assistants named the website in their
 *   newest answer, out of those that answered it.
 */

/** Days of the list's rows read for the last 3 checks. */
const CHECK_DAYS_READ = 60;
/** Checks the AI answers part draws. */
const CHECKS = 3;
/** Questions whose answers before the newest check are read in one query. */
const QUESTIONS_A_READ = 10;
/** Saved answers read for one question and assistant before the newest check. */
const ANSWERS_BEFORE = 5;

type Reader = { db: QueryCtx["db"] };

async function siteFor(ctx: Reader, companyId: Id<"companies">, holdId: Id<"companyWebsites">) {
  return await findMySite({ db: ctx.db, companyId }, holdId);
}

const checkValidator = v.object({ day: v.string(), engines: v.array(v.object({ engine: v.string(), named: v.number(), asked: v.number() })) });

/**
 * The website's last checks of its tracked AI searches, newest first: each day the questions were asked, with how many
 * answers each assistant named it in. The newest check's total is Generative Search's own "Named you" count, as the
 * newest answers to each question make it (checked on Ronins' website, 7 December 2026: 8 both ways).
 */
async function checksOf(ctx: Reader, holdId: Id<"companyWebsites">, place: number, websiteId: Id<"websites">): Promise<Array<typeof checkValidator.type>> {
  const rows = await ctx.db
    .query("siteListAiDays")
    .withIndex("by_hold_site_day", (q) => q.eq("companyWebsiteId", holdId).eq("locationCode", place).eq("websiteId", websiteId))
    .order("desc")
    .take(CHECK_DAYS_READ);
  return rows
    .filter((row) => row.ai.some((entry) => entry.asked > 0))
    .slice(0, CHECKS)
    .map((row) => ({
      day: row.day,
      engines: AI_ENGINES.flatMap((engine) => row.ai.filter((entry) => entry.engine === engine).map((entry) => ({ engine, named: entry.named, asked: entry.asked }))),
    }));
}

const total = (check: { engines: Array<{ named: number }> } | undefined) => (check ? check.engines.reduce((sum, entry) => sum + entry.named, 0) : null);

/** The website's place on the four leaderboards' figures, and its tracked AI searches as Generative Search counts them. */
export const marketInternal = internalQuery({
  args: { companyId: v.id("companies"), holdId: v.id("companyWebsites") },
  returns: v.union(v.null(), v.object({
    leaderboards: v.array(v.object({ host: v.string(), isYou: v.boolean(), domainRank: v.union(v.number(), v.null()), traffic: v.union(v.number(), v.null()), top3: v.union(v.number(), v.null()), aiOverview: v.union(v.number(), v.null()) })),
    hasList: v.boolean(),
    checks: v.array(checkValidator),
    questions: v.array(v.object({ prompt: v.string(), engines: v.array(v.string()), named: v.number(), asked: v.number(), namedBy: v.array(v.string()) })),
  })),
  handler: async (ctx, args) => {
    const site = await siteFor(ctx, args.companyId, args.holdId);
    if (!site) return null;
    const figures = await readSiteAndRivals({ db: ctx.db, companyId: args.companyId }, { siteId: args.holdId });
    const leaderboards = figures.map((row) => ({ host: row.host, isYou: row.isYou, domainRank: row.domainRank, traffic: row.estimatedTraffic, top3: row.top3, aiOverview: row.aiOverview }));
    const holdId = listHold(site);
    if (!holdId) return { leaderboards, hasList: false, checks: [], questions: [] };
    const you = site.website._id;
    const rows = await questionRows({ db: ctx.db, companyId: args.companyId }, site);
    return {
      leaderboards,
      hasList: rows.length > 0,
      checks: await checksOf(ctx, holdId, site.place, you),
      questions: rows.map((row) => {
        const namedBy = row.namedBy.get(you) ?? [];
        return { prompt: row.prompt, engines: row.engines, named: namedBy.length, asked: row.answeredBy.length, namedBy };
      }),
    };
  },
});

/**
 * Each question's newest answers before the newest check began: how many assistants named the website then, out of
 * those that answered. Null for a question no assistant had answered before.
 */
export const questionsBeforeInternal = internalQuery({
  args: { companyId: v.id("companies"), holdId: v.id("companyWebsites"), prompts: v.array(v.object({ prompt: v.string(), engines: v.array(v.string()) })), before: v.string() },
  returns: v.array(v.object({ prompt: v.string(), named: v.union(v.number(), v.null()), asked: v.union(v.number(), v.null()) })),
  handler: async (ctx, args) => {
    const site = await siteFor(ctx, args.companyId, args.holdId);
    if (!site) return [];
    const owner = groupOwner(site);
    const names = owner ? await listGroupNames(ctx, owner) : new Map();
    const you = site.website._id;
    const known = new Set<string>(AI_ENGINES);
    const out: Array<{ prompt: string; named: number | null; asked: number | null }> = [];
    for (const question of args.prompts) {
      let named = 0;
      let asked = 0;
      for (const engine of question.engines.filter((entry): entry is AiEngine => known.has(entry))) {
        const answers = await ctx.db
          .query("aiAnswers")
          .withIndex("by_question", (q) => q.eq("prompt", question.prompt).eq("engine", engine).eq("locationCode", answerPlace(engine, site.place)).lt("day", args.before))
          .order("desc")
          .take(ANSWERS_BEFORE);
        const newest = answersSeenBy(answers, names)[0];
        if (!newest) continue;
        asked += 1;
        if (newest.named.includes(you)) named += 1;
      }
      out.push({ prompt: question.prompt, named: asked > 0 ? named : null, asked: asked > 0 ? asked : null });
    }
    return out;
  },
});

/** The Leaderboards and AI answers parts, and the summary's "Named in AI answers" box. */
export async function gatherMarket(ctx: ActionCtx, input: GatherInput): Promise<MarketSlice> {
  const read = await ctx.runQuery(internal.seoReportGatherMarket.marketInternal, { companyId: input.companyId, holdId: input.companyWebsiteId });
  if (!read) throw appError("NOT_FOUND", "The website isn't the company's any more.");
  const [latest, previous] = read.checks;
  const nowTotal = total(latest);
  const namedInAi: NowBefore | null = nowTotal === null ? null : { now: nowTotal, before: total(previous) };
  const top = latest ? [...latest.engines].sort((left, right) => right.named - left.named)[0] : undefined;

  const before = new Map<string, { named: number | null; asked: number | null }>();
  if (latest) {
    for (let first = 0; first < read.questions.length; first += QUESTIONS_A_READ) {
      const part = read.questions.slice(first, first + QUESTIONS_A_READ).map((question) => ({ prompt: question.prompt, engines: question.engines }));
      const answered = await ctx.runQuery(internal.seoReportGatherMarket.questionsBeforeInternal, { companyId: input.companyId, holdId: input.companyWebsiteId, prompts: part, before: latest.day });
      for (const row of answered) before.set(row.prompt, { named: row.named, asked: row.asked });
    }
  }
  const rows: ReportRow[] = [...read.questions]
    .sort((left, right) => right.named - left.named || left.prompt.localeCompare(right.prompt))
    .map((question) => ({
      part: "questions" as const,
      question: question.prompt,
      named: question.named,
      asked: question.asked,
      namedBefore: before.get(question.prompt)?.named ?? null,
      askedBefore: before.get(question.prompt)?.asked ?? null,
    }));

  // The part's box counts questions, not answers: a question three assistants named counts once, so it reads "6 of 10"
  // and never past the questions tracked (fresh read, 7 December 2026). The summary's box counts answers, as Generative
  // Search's "Named you" does (R16).
  const knownBefore = read.questions.filter((question) => before.get(question.prompt)?.named !== null && before.get(question.prompt)?.named !== undefined);
  const questionsNamed: NowBefore = {
    now: read.questions.filter((question) => question.named > 0).length,
    before: knownBefore.length ? knownBefore.filter((question) => (before.get(question.prompt)?.named ?? 0) > 0).length : null,
  };
  return {
    aiSearches: read.hasList,
    namedInAi,
    leaderboards: read.leaderboards,
    aiAnswers: {
      questions: read.questions.length,
      named: questionsNamed,
      answers: {
        now: read.questions.reduce((sum, question) => sum + question.asked, 0),
        before: knownBefore.length ? knownBefore.reduce((sum, question) => sum + (before.get(question.prompt)?.asked ?? 0), 0) : null,
      },
      mostNamed: top && top.named > 0 ? { engine: top.engine, questions: top.named } : null,
      checks: [...read.checks].reverse().map((check) => ({ day: check.day, engines: check.engines.map((entry) => ({ engine: entry.engine, named: entry.named, asked: entry.asked })) })),
    },
    rows,
  };
}
