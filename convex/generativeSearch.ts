import { v } from "convex/values";
import { moduleQuery } from "./tenantFunctions";
import { MENU_FEATURES } from "./utils/coreModules";
import type { Doc, Id } from "./_generated/dataModel";
import { companyHolds, groupOwner, listHold, myRivals, requireMySite, type SiteReader } from "./siteAccess";
import { holdQuestion, holdQuestionAnswers, holdQuestions } from "./holdLists";
import { AI_ENGINES, aiEngineValidator, answerPlace, type AiEngine } from "./seoAiEngines";
import { bucketOf, stepValidator, type Step } from "./siteFigures";
import { MAX_LIST } from "./websiteSiteRows";
import { answersSeenBy } from "./holdProfiles";
import { listGroupNames } from "./siteListAi";
import { websiteIconUrl } from "./websiteIcons";
import { isTrackedHold } from "./utils/websitePairing";
import { appError } from "./utils/appError";
import { MOST_QUESTION_ANSWERS, MOST_TICKED_QUESTIONS } from "./utils/generativeSearchLimits";
import { otherBusinesses } from "./utils/answerBusinesses";
import { CARD_ENGINES, appAnswers, normalName, readBusinessesRecommended, sameHost } from "./siteAiApps";
import { citedSourcesOf } from "./siteAnswers";
import { answerStance } from "./utils/siteShapes";
import type { BrandName } from "./utils/websiteBrands";

/**
 * Generative Search (docs/plans/active/generative-search-mentions-plan-2026-11-24.md; Anthony, 24 November 2026: "we
 * need to make a new main nav item Generative Search"): what AI assistants say about a company's own websites and the
 * rivals it watches. Mentions is its first page. Every figure is read from what Visibility's collection saved, through
 * the company's own list (`holdLists.ts`), and nothing here asks a supplier.
 */


/** The most saved answers read for one question and one assistant: well past a year of checks. */
const ANSWERS_A_QUESTION = MOST_QUESTION_ANSWERS;

/** The most days of the list's day rows read for one website over the dates chosen. */
const DAY_ROWS_A_WEBSITE = 400;

/** An answer named a website when its newest answer did and didn't leave it out. */
const named = (newest: string | undefined) => newest !== undefined && newest !== "NOT_NAMED";

/** The most answers one assistant gave a question on one day: more than any collection asks. */
const WORDINGS_A_DAY = 20;

type Reader = SiteReader;

/** The table's rows: each question, how many assistants named you in their newest answer, and each rival they named. */
export async function questionRows(ctx: Reader, site: Awaited<ReturnType<typeof requireMySite>>) {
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
    return { prompt: question.prompt, engines: question.engines, answeredBy, namedBy, addedAt: question.createdAt, isActive: question.isActive };
  });
}

export const websiteValidator = v.object({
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
export async function websitesOf(ctx: Reader, site: Awaited<ReturnType<typeof requireMySite>>) {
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

/**
 * A question's own page (docs/plans/active/generative-search-question-plan-2026-11-25.md, Q2): every saved answer to one
 * question on this company's list, from each assistant it is asked of, newest first, with whether it named you and
 * which of your rivals it named. Null for a question not on the list: an address can't open another company's question.
 * The words of each answer are read one answer at a time (`generativeAnswer`), as a row opens.
 */
export const generativeQuestion = moduleQuery({
  module: MENU_FEATURES.generativeSearch,
  args: { siteId: v.id("companyWebsites"), prompt: v.string() },
  returns: v.union(v.null(), v.object({
    prompt: v.string(),
    websites: v.array(websiteValidator),
    /** The assistants the question is asked of, and those that haven't answered it yet. */
    engines: v.array(aiEngineValidator),
    waiting: v.array(aiEngineValidator),
    answers: v.array(v.object({
      pullId: v.id("seoDataPulls"),
      engine: aiEngineValidator,
      day: v.string(),
      you: v.boolean(),
      rivals: v.array(v.id("websites")),
    })),
    /** True when an assistant has more answers than `ANSWERS_A_QUESTION`: the oldest are left off. */
    cut: v.boolean(),
  })),
  handler: async (ctx, args) => await readGenerativeQuestion(ctx, args.siteId, args.prompt),
});

export async function readGenerativeQuestion(ctx: Reader, siteId: Id<"companyWebsites">, prompt: string) {
  const site = await requireMySite(ctx, siteId);
  const question = await holdQuestion(ctx, listHold(site), prompt);
  if (!question) return null;
  const owner = groupOwner(site);
  const [websites, names] = await Promise.all([websitesOf(ctx, site), owner ? listGroupNames(ctx, owner) : new Map()]);
  const you = site.website._id;
  const rivals = new Set(websites.filter((entry) => !entry.isYou).map((entry) => entry.websiteId));
  const engines = AI_ENGINES.filter((engine) => question.engines.includes(engine));
  let cut = false;
  const answers = (await Promise.all(engines.map(async (engine) => {
    const read = await ctx.db
      .query("aiAnswers")
      .withIndex("by_question", (q) => q.eq("prompt", prompt).eq("engine", engine).eq("locationCode", answerPlace(engine, site.place)))
      .order("desc")
      .take(ANSWERS_A_QUESTION + 1);
    if (read.length > ANSWERS_A_QUESTION) cut = true;
    return answersSeenBy(read.slice(0, ANSWERS_A_QUESTION), names).map((answer) => ({
      pullId: answer.pullId,
      engine,
      day: answer.day,
      you: answer.named.includes(you),
      rivals: answer.named.filter((websiteId) => rivals.has(websiteId)),
    }));
  }))).flat().sort((left, right) => right.day.localeCompare(left.day) || AI_ENGINES.indexOf(left.engine) - AI_ENGINES.indexOf(right.engine));
  const waiting = engines.filter((engine) => !answers.some((answer) => answer.engine === engine));
  return { prompt: question.prompt, websites, engines, waiting, answers, cut };
}

/**
 * One answer on a question's page, opened in its row (Q3): its words, or null once they're no longer kept (90 days),
 * and the other businesses it named, beside you and your rivals. Read only through a question on this company's list,
 * answered from this website's place: an answer in an address can't open another company's question.
 */
/** One answer as it opens in its row, on a question's page and on a question you asked. */
export const answerDetailValidator = v.object({
  text: v.union(v.string(), v.null()),
  others: v.array(v.string()),
  /**
   * How it treated you, your pages it linked to, and, where the assistant's app was read, your pages it read without
   * linking to them and the business cards it showed (generative-search-four-pages-plan-2026-11-25.md, F5).
   */
  stance: v.union(v.literal("RECOMMENDED"), v.literal("NAMED"), v.literal("WARNED_AGAINST"), v.literal("NOT_NAMED")),
  linked: v.array(v.string()),
  app: v.union(v.null(), v.object({ read: v.array(v.string()), cards: v.array(v.string()) })),
});

export const generativeAnswer = moduleQuery({
  module: MENU_FEATURES.generativeSearch,
  args: { siteId: v.id("companyWebsites"), prompt: v.string(), pullId: v.id("seoDataPulls") },
  returns: v.union(v.null(), answerDetailValidator),
  handler: async (ctx, args) => await readGenerativeAnswer(ctx, args),
});

/** A link's path on the website, "/door-handles.html", or null when it points somewhere else. */
function pathOnHost(url: string, host: string): string | null {
  try {
    const parsed = new URL(url);
    const bare = parsed.hostname.toLowerCase().replace(/^www\./, "");
    const own = host.toLowerCase().replace(/^www\./, "");
    return bare === own || bare.endsWith(`.${own}`) ? parsed.pathname || "/" : null;
  } catch {
    return null;
  }
}

export async function readGenerativeAnswer(ctx: Reader, args: { siteId: Id<"companyWebsites">; prompt: string; pullId: Id<"seoDataPulls"> }) {
  const site = await requireMySite(ctx, args.siteId);
  const question = await holdQuestion(ctx, listHold(site), args.prompt);
  if (!question) return null;
  const answer = await ctx.db.query("aiAnswers").withIndex("by_pull", (q) => q.eq("pullId", args.pullId)).first();
  if (!answer || answer.prompt !== question.prompt || !question.engines.includes(answer.engine) || answer.locationCode !== answerPlace(answer.engine, site.place)) return null;
  return await answerDetail(ctx, site, answer);
}

/**
 * One saved answer, opened: its words, the other businesses it named, how it treated you, your pages it linked to and,
 * where the app was read, the pages it read and the cards it showed. The caller has checked the answer is one this
 * company may read: a question on its list (`readGenerativeAnswer`), or a question it asked (`generativeAsk.ts`).
 */
export async function answerDetail(ctx: Reader, site: Awaited<ReturnType<typeof requireMySite>>, answer: Doc<"aiAnswers">) {
  const args = { pullId: answer.pullId };
  const indexed = await ctx.db
    .query("aiAnswerIndex")
    .withIndex("by_question", (q) => q.eq("prompt", answer.prompt).eq("engine", answer.engine).eq("locationCode", answer.locationCode).eq("day", answer.day))
    .take(WORDINGS_A_DAY);
  const textId = indexed.find((row) => row.pullId === args.pullId)?.textId;
  const owner = groupOwner(site);
  const [text, extras, websites, names] = await Promise.all([
    textId ? ctx.db.get(textId) : null,
    ctx.db.query("aiAnswerExtras").withIndex("by_pull", (q) => q.eq("pullId", args.pullId)).first(),
    websitesOf(ctx, site),
    owner ? listGroupNames(ctx, owner) : new Map<Id<"websites">, BrandName[]>(),
  ]);
  // Yours and your rivals' names and addresses, so the list holds only the others.
  const ours = websites.flatMap((entry) => [entry.host, ...(names.get(entry.websiteId) ?? []).map((brand) => brand.name)]);
  const words = text?.text ?? null;
  const host = site.website.host;
  const linked = [...new Set((await citedSourcesOf(ctx, args.pullId)).map((url) => pathOnHost(url, host)).filter((path): path is string => path !== null))];
  const seen = answersSeenBy([answer], names)[0];
  return {
    text: words,
    others: otherBusinesses(words, (extras?.businesses ?? []).map((business) => business.name), ours),
    stance: answerStance(seen, site.website._id),
    linked,
    app: extras ? {
      read: [...new Set(extras.read.map((url) => pathOnHost(url, host)).filter((path): path is string => path !== null && !linked.includes(path)))],
      cards: extras.businesses.map((business) => business.name),
    } : null,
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
 * Businesses' cards, rating and map (generative-search-four-pages-plan-2026-11-25.md, F1): the businesses ChatGPT's app
 * and Google AI Mode showed as cards beside each question's newest answer, with each one's Google rating and where it
 * sits on Google's map for the website's tracked searches. Read as Visibility's Businesses recommended reads them
 * (`readBusinessesRecommended`), from both assistants. The shares come from `generativeShare`.
 */
export const generativeBusinesses = moduleQuery({
  module: MENU_FEATURES.generativeSearch,
  args: { siteId: v.id("companyWebsites") },
  returns: v.object({
    /** Each question's newest answer from each assistant that shows cards. */
    answers: v.number(),
    showingBusinesses: v.number(),
    showingYou: v.number(),
    inBoxSkipped: v.number(),
    inBoxYou: v.number(),
    rows: v.array(v.object({
      name: v.string(),
      host: v.union(v.string(), v.null()),
      you: v.boolean(),
      shownIn: v.number(),
      rating: v.union(v.number(), v.null()),
      reviews: v.union(v.number(), v.null()),
      map: v.union(v.literal("BOX"), v.literal("BELOW"), v.literal("OFF"), v.literal("UNKNOWN")),
      boxSearches: v.number(),
    })),
  }),
  handler: async (ctx, args) => {
    const read = await readBusinessesRecommended(ctx, args, CARD_ENGINES);
    return {
      answers: read.answers,
      showingBusinesses: read.showingBusinesses,
      showingYou: read.showingYou,
      inBoxSkipped: read.inBoxSkipped,
      inBoxYou: read.inBoxYou,
      rows: read.rows.map((row) => ({ name: row.name, host: row.host, you: row.you, shownIn: row.shownIn, rating: row.rating, reviews: row.reviews, map: row.map, boxSearches: row.boxSearches })),
    };
  },
});

/**
 * One business's own page (generative-search-four-pages-plan-2026-11-25.md, F2), opened from a row on Businesses by its
 * website or, with none, its name: who it is, its card's rating, and each question's newest answer from each assistant
 * that named it or showed its card, with whether that answer named you too. Named is known for you and the rivals you
 * watch (the list's saved rows, `siteListQuestions`); cards for any business ChatGPT's app or Google AI Mode showed.
 * Its share over the dates comes from `generativeShare`. Null when nothing on this website's list names or shows it.
 */
export const generativeBusiness = moduleQuery({
  module: MENU_FEATURES.generativeSearch,
  args: { siteId: v.id("companyWebsites"), business: v.string() },
  returns: v.union(v.null(), v.object({
    name: v.string(),
    host: v.union(v.string(), v.null()),
    /** The website you watch it as, you or a rival; null for a business you don't watch. */
    websiteId: v.union(v.id("websites"), v.null()),
    isYou: v.boolean(),
    iconUrl: v.union(v.string(), v.null()),
    rating: v.union(v.number(), v.null()),
    reviews: v.union(v.number(), v.null()),
    /** The newest answers that showed it as a card, and those that showed any card. */
    cards: v.number(),
    cardAnswers: v.number(),
    answers: v.array(v.object({ prompt: v.string(), engine: aiEngineValidator, day: v.string(), named: v.boolean(), card: v.boolean(), you: v.boolean() })),
  })),
  handler: async (ctx, args) => await readGenerativeBusiness(ctx, args),
});

/** A website's address as compared: lower case, without "www.". */
const bareHost = (host: string) => host.toLowerCase().replace(/^www\./, "");

export async function readGenerativeBusiness(ctx: Reader, args: { siteId: Id<"companyWebsites">; business: string }) {
  const site = await requireMySite(ctx, args.siteId);
  const websites = await websitesOf(ctx, site);
  const asked = args.business.trim();
  const watched = websites.find((entry) => bareHost(entry.host) === bareHost(asked) || (entry.name !== null && normalName(entry.name) === normalName(asked))) ?? null;
  const you = site.website._id;
  const matches = (card: { name: string; host?: string }) => (watched
    ? sameHost(card.host, bareHost(watched.host)) || (watched.isYou ? false : watched.name !== null && normalName(card.name) === normalName(watched.name))
    : sameHost(card.host, bareHost(asked)) || normalName(card.name) === normalName(asked));

  // Each question's newest answer from each assistant: named, from the list's saved rows.
  const rows = new Map<string, { prompt: string; engine: AiEngine; day: string; named: boolean; card: boolean; you: boolean }>();
  for (const question of await holdQuestionAnswers(ctx, listHold(site), site.place, MAX_LIST)) {
    for (const entry of question.engines) {
      const newest = (websiteId: Id<"websites">) => named(entry.sites.find((seen) => seen.websiteId === websiteId)?.newest);
      rows.set(`${entry.engine} ${question.prompt}`, { prompt: question.prompt, engine: entry.engine, day: entry.lastDay, named: watched ? newest(watched.websiteId) : false, card: false, you: newest(you) });
    }
  }
  // And its cards, from the newest answer of each assistant that shows them.
  let cards = 0;
  let cardAnswers = 0;
  let card: { name: string; host?: string; rating?: number; reviews?: number } | null = null;
  for (const engine of CARD_ENGINES) {
    for (const answers of (await appAnswers(ctx, site, 1, engine)).values()) {
      const answer = answers[0];
      if (!answer) continue;
      if (answer.extras.businesses.length > 0) cardAnswers += 1;
      const shown = answer.extras.businesses.find(matches);
      if (!shown) continue;
      cards += 1;
      card ??= shown;
      const key = `${engine} ${answer.prompt}`;
      const row = rows.get(key) ?? { prompt: answer.prompt, engine, day: answer.day, named: false, card: false, you: false };
      rows.set(key, { ...row, card: true });
    }
  }
  const answers = [...rows.values()].filter((row) => row.named || row.card)
    .sort((left, right) => right.day.localeCompare(left.day) || AI_ENGINES.indexOf(left.engine) - AI_ENGINES.indexOf(right.engine) || left.prompt.localeCompare(right.prompt));
  if (!watched && !card) return null;
  return {
    name: watched ? watched.name ?? watched.host : card?.name ?? asked,
    host: watched ? watched.host : card?.host ?? null,
    websiteId: watched?.websiteId ?? null,
    isYou: watched?.isYou ?? false,
    iconUrl: watched?.iconUrl ?? null,
    rating: card?.rating ?? null,
    reviews: card?.reviews ?? null,
    cards,
    cardAnswers,
    answers,
  };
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

