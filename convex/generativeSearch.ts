import { v } from "convex/values";
import { moduleQuery } from "./tenantFunctions";
import { MENU_FEATURES } from "./utils/coreModules";
import type { Id } from "./_generated/dataModel";
import { companyHolds, groupOwner, listHold, myRivals, requireMySite, type SiteReader } from "./siteAccess";
import { holdQuestionAnswers, holdQuestions } from "./holdLists";
import { AI_ENGINES, aiEngineValidator, answerPlace, type AiEngine } from "./seoAiEngines";
import { bucketOf, stepValidator, type Step } from "./siteFigures";
import { MAX_LIST } from "./websiteSiteRows";
import { answersSeenBy } from "./holdProfiles";
import { listGroupNames } from "./siteListAi";
import { websiteIconUrl } from "./websiteIcons";
import { isTrackedHold } from "./utils/websitePairing";
import { appError } from "./utils/appError";
import { MOST_TICKED_QUESTIONS } from "./utils/generativeSearchLimits";

/**
 * Generative Search (docs/plans/active/generative-search-mentions-plan-2026-11-24.md; Anthony, 24 November 2026: "we
 * need to make a new main nav item Generative Search"): what AI assistants say about a company's own websites and the
 * rivals it watches. Mentions is its first page. Every figure is read from what Visibility's collection saved, through
 * the company's own list (`holdLists.ts`), and nothing here asks a supplier.
 */


/** The most saved answers read for one question and one assistant over the dates chosen: well past a year of checks. */
const ANSWERS_A_QUESTION = 400;

/** The most days of the list's day rows read for one website over the dates chosen. */
const DAY_ROWS_A_WEBSITE = 400;

/** An answer named a website when its newest answer did and didn't leave it out. */
const named = (newest: string | undefined) => newest !== undefined && newest !== "NOT_NAMED";

type Reader = SiteReader;

/** The table's rows: each question, how many assistants named you in their newest answer, and each rival they named. */
async function questionRows(ctx: Reader, site: Awaited<ReturnType<typeof requireMySite>>) {
  const holdId = listHold(site);
  const [questions, answered] = await Promise.all([
    holdQuestions(ctx, holdId, MAX_LIST),
    holdQuestionAnswers(ctx, holdId, site.place, MAX_LIST),
  ]);
  const byPrompt = new Map(answered.map((row) => [row.prompt, row]));
  return questions.map((question) => {
    const held = byPrompt.get(question.prompt);
    const answeredBy = question.engines.filter((engine) => held?.engines.some((entry) => entry.engine === engine && entry.asked > 0));
    const namedBy = new Map<Id<"websites">, AiEngine[]>();
    for (const entry of held?.engines ?? []) {
      if (!question.engines.includes(entry.engine)) continue;
      for (const seen of entry.sites) {
        if (!named(seen.newest)) continue;
        namedBy.set(seen.websiteId, [...(namedBy.get(seen.websiteId) ?? []), entry.engine]);
      }
    }
    return { prompt: question.prompt, engines: question.engines, answeredBy, namedBy };
  });
}

const websiteValidator = v.object({
  websiteId: v.id("websites"),
  siteId: v.id("companyWebsites"),
  host: v.string(),
  /** The business name the company knows it by, or null where it named none. */
  name: v.union(v.string(), v.null()),
  isYou: v.boolean(),
  iconUrl: v.union(v.string(), v.null()),
});

/**
 * You, then the rivals beside you, each with its icon and the business name the company knows it by, its main one
 * (Anthony, 24 November 2026, of a rival's hover: "the hover state needs to be a competitor name"). Null where the
 * company named none: the screen shows its address.
 */
async function websitesOf(ctx: Reader, site: Awaited<ReturnType<typeof requireMySite>>) {
  const owner = groupOwner(site);
  const [rivals, names] = await Promise.all([myRivals(ctx, site), owner ? listGroupNames(ctx, owner) : new Map()]);
  const everyone = [
    { websiteId: site.website._id, siteId: site.hold._id, host: site.website.displayHost, isYou: true },
    ...rivals.map((rival) => ({ websiteId: rival.website._id, siteId: rival.hold._id, host: rival.website.displayHost, isYou: false })),
  ];
  return await Promise.all(everyone.map(async (entry) => {
    const known: Array<{ name: string; isPrimary: boolean }> = names.get(entry.websiteId) ?? [];
    return { ...entry, name: (known.find((brand) => brand.isPrimary) ?? known[0])?.name ?? null, iconUrl: await websiteIconUrl(ctx, entry.websiteId) };
  }));
}

/**
 * The section's first page: the company's own websites, each with how many questions it is measured on, how many of
 * the newest answers named it, and on how many questions only rivals were named.
 */
export const listGenerativeSites = moduleQuery({
  module: MENU_FEATURES.generativeSearch,
  args: {},
  returns: v.array(v.object({
    siteId: v.id("companyWebsites"),
    host: v.string(),
    iconUrl: v.union(v.string(), v.null()),
    questions: v.number(),
    namedYou: v.number(),
    onlyRivals: v.number(),
  })),
  handler: async (ctx) => {
    if (!ctx.companyId) return [];
    const holds = (await companyHolds(ctx, ctx.companyId)).filter((entry) => !isTrackedHold(entry.hold));
    return await Promise.all(holds.map(async (entry) => {
      const site = await requireMySite(ctx, entry.hold._id);
      const rows = await questionRows(ctx, site);
      const you = site.website._id;
      return {
        siteId: entry.hold._id,
        host: entry.website.displayHost,
        iconUrl: await websiteIconUrl(ctx, entry.website._id),
        questions: rows.length,
        namedYou: rows.reduce((sum, row) => sum + (row.namedBy.get(you)?.length ?? 0), 0),
        onlyRivals: rows.filter((row) => !row.namedBy.has(you) && [...row.namedBy.keys()].some((websiteId) => websiteId !== you)).length,
      };
    }));
  },
});

/**
 * Mentions' table: each question once, how many assistants named you in their newest answer, and the rivals they
 * named, the most first. The assistants not asked yet are said once, over the table.
 */
export const generativeMentions = moduleQuery({
  module: MENU_FEATURES.generativeSearch,
  args: { siteId: v.id("companyWebsites") },
  returns: v.object({
    websites: v.array(websiteValidator),
    /** The assistants the list asks, and those that haven't answered any of its questions yet. */
    engines: v.array(aiEngineValidator),
    waiting: v.array(aiEngineValidator),
    newestDay: v.union(v.string(), v.null()),
    rows: v.array(v.object({
      prompt: v.string(),
      you: v.number(),
      rivals: v.array(v.object({ websiteId: v.id("websites"), count: v.number() })),
    })),
  }),
  handler: async (ctx, args) => await readGenerativeMentions(ctx, args.siteId),
});

/** generativeMentions's answer for the company the reader carries: the screen's, and Ask Hakken's. */
export async function readGenerativeMentions(ctx: Reader, siteId: Id<"companyWebsites">) {
  const site = await requireMySite(ctx, siteId);
  const [rows, websites, answered] = await Promise.all([
    questionRows(ctx, site),
    websitesOf(ctx, site),
    holdQuestionAnswers(ctx, listHold(site), site.place, MAX_LIST),
  ]);
  const you = site.website._id;
  const engines = AI_ENGINES.filter((engine) => rows.some((row) => row.engines.includes(engine)));
  const waiting = engines.filter((engine) => !rows.some((row) => row.answeredBy.includes(engine)));
  const newestDay = answered.flatMap((row) => row.engines.map((entry) => entry.lastDay)).reduce<string | null>((most, day) => (day && (!most || day > most) ? day : most), null);
  return {
    websites,
    engines,
    waiting,
    newestDay,
    rows: rows.map((row) => ({
      prompt: row.prompt,
      you: row.namedBy.get(you)?.length ?? 0,
      rivals: websites
        .filter((entry) => !entry.isYou && row.namedBy.has(entry.websiteId))
        .map((entry) => ({ websiteId: entry.websiteId, count: row.namedBy.get(entry.websiteId)?.length ?? 0 }))
        .sort((left, right) => right.count - left.count),
    })),
  };
}

const lineValidator = v.object({
  websiteId: v.id("websites"),
  points: v.array(v.object({ day: v.string(), lastDay: v.string(), named: v.number() })),
});

/**
 * Mentions' chart: for you and each rival asked for, how many answers named it in each step of the dates chosen, from
 * the assistants asked for. With questions ticked, only their answers count: each ticked question's saved answers are
 * read, filtered as every other count is (`answersSeenBy`), up to `MOST_TICKED_QUESTIONS`. With none ticked, the
 * list's day rows (`siteListAiDays`), which already add up every question.
 */
export const generativeMentionsSeries = moduleQuery({
  module: MENU_FEATURES.generativeSearch,
  args: {
    siteId: v.id("companyWebsites"),
    from: v.string(),
    to: v.string(),
    step: stepValidator,
    websites: v.array(v.id("websites")),
    engines: v.array(aiEngineValidator),
    prompts: v.array(v.string()),
  },
  returns: v.array(lineValidator),
  handler: async (ctx, args) => await readGenerativeMentionsSeries(ctx, args),
});

export async function readGenerativeMentionsSeries(ctx: Reader, args: {
  siteId: Id<"companyWebsites">;
  from: string;
  to: string;
  step: Step;
  websites: Id<"websites">[];
  engines: AiEngine[];
  prompts: string[];
}) {
  const site = await requireMySite(ctx, args.siteId);
  const holdId = listHold(site);
  if (args.prompts.length > MOST_TICKED_QUESTIONS) {
    throw appError("INVALID_INPUT", `Up to ${MOST_TICKED_QUESTIONS} questions can be counted on the chart at once.`);
  }
  // Only websites in this site's group: an address can't add another company's website to the chart.
  const group = new Set((await websitesOf(ctx, site)).map((entry) => entry.websiteId));
  const wanted = [...new Set(args.websites)].filter((websiteId) => group.has(websiteId));
  const engines = new Set(args.engines);
  const counts = new Map<Id<"websites">, Map<string, { lastDay: string; named: number }>>(wanted.map((websiteId) => [websiteId, new Map()]));
  const add = (websiteId: Id<"websites">, day: string, by: number) => {
    const steps = counts.get(websiteId);
    if (!steps) return;
    const key = bucketOf(day, args.step);
    const held = steps.get(key) ?? { lastDay: day, named: 0 };
    steps.set(key, { lastDay: day > held.lastDay ? day : held.lastDay, named: held.named + by });
  };
  // Every step a check fell in, so a website named nowhere in a step draws nought there, not a gap.
  const checked = new Map<string, string>();
  const markChecked = (day: string) => {
    const key = bucketOf(day, args.step);
    if (!checked.has(key) || day > (checked.get(key) ?? "")) checked.set(key, day);
  };

  if (!holdId) return wanted.map((websiteId) => ({ websiteId, points: [] }));
  if (args.prompts.length === 0) {
    // Every question: the list's own day rows, per website, by assistant.
    // You first, once, even when not drawn: your rows say which days were checked.
    for (const websiteId of new Set([site.website._id, ...wanted])) {
      const rows = await ctx.db
        .query("siteListAiDays")
        .withIndex("by_hold_site_day", (q) => q.eq("companyWebsiteId", holdId).eq("locationCode", site.place).eq("websiteId", websiteId).gte("day", args.from).lte("day", args.to))
        .take(DAY_ROWS_A_WEBSITE);
      for (const row of rows) {
        if (websiteId === site.website._id && row.ai.some((entry) => entry.asked > 0)) markChecked(row.day);
        add(websiteId, row.day, row.ai.filter((entry) => engines.has(entry.engine)).reduce((sum, entry) => sum + entry.named, 0));
      }
    }
  } else {
    // Only the ticked questions, on this company's own list: their saved answers, read as every other count reads them.
    const questions = (await holdQuestions(ctx, holdId, MAX_LIST)).filter((question) => args.prompts.includes(question.prompt));
    const owner = groupOwner(site);
    const names = owner ? await listGroupNames(ctx, owner) : new Map();
    for (const question of questions) {
      for (const engine of question.engines.filter((entry) => engines.has(entry))) {
        const answers = await ctx.db
          .query("aiAnswers")
          .withIndex("by_question", (q) => q.eq("prompt", question.prompt).eq("engine", engine).eq("locationCode", answerPlace(engine, site.place)).gte("day", args.from).lte("day", args.to))
          .take(ANSWERS_A_QUESTION);
        for (const answer of answersSeenBy(answers, names)) {
          markChecked(answer.day);
          for (const websiteId of wanted) if (answer.named.includes(websiteId)) add(websiteId, answer.day, 1);
        }
      }
    }
  }

  const steps = [...checked.entries()].sort(([left], [right]) => left.localeCompare(right));
  return wanted.map((websiteId) => ({
    websiteId,
    points: steps.map(([day, lastDay]) => ({ day, lastDay, named: counts.get(websiteId)?.get(day)?.named ?? 0 })),
  }));
}

/**
 * Share of voice (docs/plans/active/generative-search-share-of-voice-plan-2026-11-24.md, S3): for you and every rival,
 * how many times each assistant named it in each step of the dates chosen, from the list's day rows
 * (`siteListAiDays`), as Mentions' chart reads them. The page works every share out of these counts: a business's
 * share is the times it was named, out of the times any business watched was named. `asked` is how many answers each
 * assistant gave in the dates, for the eye.
 */
export const generativeShare = moduleQuery({
  module: MENU_FEATURES.generativeSearch,
  args: { siteId: v.id("companyWebsites"), from: v.string(), to: v.string(), step: stepValidator },
  returns: v.object({
    websites: v.array(websiteValidator),
    /** The assistants that answered in the dates, in the app's order. Each line's counts follow this order. */
    engines: v.array(aiEngineValidator),
    asked: v.array(v.number()),
    steps: v.array(v.object({ day: v.string(), lastDay: v.string() })),
    /** Each website's counts: one list a step, one count an assistant. */
    lines: v.array(v.object({ websiteId: v.id("websites"), named: v.array(v.array(v.number())) })),
  }),
  handler: async (ctx, args) => await readGenerativeShare(ctx, args),
});

export async function readGenerativeShare(ctx: Reader, args: { siteId: Id<"companyWebsites">; from: string; to: string; step: Step }) {
  const site = await requireMySite(ctx, args.siteId);
  const holdId = listHold(site);
  const websites = await websitesOf(ctx, site);
  if (!holdId) return { websites, engines: [], asked: [], steps: [], lines: websites.map((entry) => ({ websiteId: entry.websiteId, named: [] })) };
  const dayRows = await Promise.all(websites.map(async (entry) => ({
    websiteId: entry.websiteId,
    isYou: entry.isYou,
    rows: await ctx.db
      .query("siteListAiDays")
      .withIndex("by_hold_site_day", (q) => q.eq("companyWebsiteId", holdId).eq("locationCode", site.place).eq("websiteId", entry.websiteId).gte("day", args.from).lte("day", args.to))
      .take(DAY_ROWS_A_WEBSITE),
  })));
  // Your own rows say which days were checked, and by which assistants, and how many answers each gave.
  const checked = new Map<string, string>();
  const askedBy = new Map<AiEngine, number>();
  for (const row of dayRows.find((entry) => entry.isYou)?.rows ?? []) {
    const answered = row.ai.filter((entry) => entry.asked > 0);
    if (answered.length === 0) continue;
    const key = bucketOf(row.day, args.step);
    if (!checked.has(key) || row.day > (checked.get(key) ?? "")) checked.set(key, row.day);
    for (const entry of answered) askedBy.set(entry.engine, (askedBy.get(entry.engine) ?? 0) + entry.asked);
  }
  const engines = AI_ENGINES.filter((engine) => askedBy.has(engine));
  const steps = [...checked.entries()].sort(([left], [right]) => left.localeCompare(right)).map(([day, lastDay]) => ({ day, lastDay }));
  const stepAt = new Map(steps.map((step, at) => [step.day, at]));
  return {
    websites,
    engines,
    asked: engines.map((engine) => askedBy.get(engine) ?? 0),
    steps,
    lines: dayRows.map(({ websiteId, rows }) => {
      const named = steps.map(() => engines.map(() => 0));
      for (const row of rows) {
        const at = stepAt.get(bucketOf(row.day, args.step));
        if (at === undefined) continue;
        for (const entry of row.ai) {
          const which = engines.indexOf(entry.engine);
          if (which >= 0) named[at][which] += entry.named;
        }
      }
      return { websiteId, named };
    }),
  };
}

