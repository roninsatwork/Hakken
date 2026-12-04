import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { moduleQuery } from "./tenantFunctions";
import { appError } from "./utils/appError";
import { MENU_FEATURES } from "./utils/coreModules";
import { askedPlace, groupOwner, listHold, requireMySite, type SiteReader } from "./siteAccess";
import { holdBuyerQuestions } from "./holdLists";
import { AI_ENGINES, aiEngineValidator, answerPlace, type AiEngine } from "./seoAiEngines";
import { aiAskFor } from "./dataForSeoRegistry";
import { partIsOn } from "./collectionParts";
import { readFanOutLimits } from "./fanOutLimits";
import { readCreditPrice } from "./creditLedger";
import { creditsForUnits } from "./creditKinds";
import { answersSeenBy } from "./holdProfiles";
import { answerDetail, answerDetailValidator, websiteValidator, websitesOf } from "./generativeSearch";
import { listGroupNames } from "./siteListAi";
import { addressOf } from "./utils/pageAddresses";
import { PANEL_SIZE } from "./utils/insightPanel";

/**
 * Generative Search's Buyer questions (docs/plans/active/generative-search-buyer-questions-plan-2026-12-04.md; Anthony,
 * 4 December 2026, of the buyer panel the old Insights run wrote: "this should be read in the generative search
 * section", then his picks on the canvas). The 40 questions a website's buyers would ask an AI assistant, asked at
 * every check as tracked questions are (`seoCollection.buyerQuestionSteps`), and each one's newest answer from each
 * assistant: who answered, and who named you. Read through the company's own hold, so an address can't open another
 * company's questions.
 */

type Reader = SiteReader;
type Site = Awaited<ReturnType<typeof requireMySite>>;
type PanelQuestion = Doc<"insightQuestionPanels">["questions"][number];

const kindValidator = v.union(v.literal("SEARCH"), v.literal("NAME"), v.literal("GUIDE"));

/** The assistants a check asks a question of: Google AI Mode only while the company reads the assistants' apps (`aiAskFor`). */
export function checkedEngines(appsOn: boolean, place: number | undefined): AiEngine[] {
  return AI_ENGINES.filter((engine) => aiAskFor(engine, "?", place, appsOn) !== null);
}

/** A question's newest answer from each assistant asked, and whether it named you. */
async function newestAnswers(ctx: Reader, site: Site, names: Awaited<ReturnType<typeof listGroupNames>>, prompt: string, engines: readonly AiEngine[]) {
  const you = site.website._id;
  const answers = await Promise.all(engines.map(async (engine) => {
    const newest = await ctx.db
      .query("aiAnswers")
      .withIndex("by_question", (q) => q.eq("prompt", prompt).eq("engine", engine).eq("locationCode", answerPlace(engine, site.place)))
      .order("desc")
      .first();
    if (!newest) return null;
    const [seen] = answersSeenBy([newest], names);
    const named = seen?.named ?? [];
    return { engine, day: newest.day, pullId: newest.pullId, namedYou: named.includes(you), rivals: named.filter((websiteId) => websiteId !== you) };
  }));
  const answered = answers.filter((answer): answer is NonNullable<typeof answer> => answer !== null);
  return {
    // Every assistant a check asks, in order: the day of its newest answer, whether it named you and who else it named
    // (Anthony, 4 December 2026: "how can we perform seo if we dont know who they are naming"), or null before one.
    byAssistant: engines.map((engine, at) => ({
      engine,
      day: answers[at]?.day ?? null,
      pullId: answers[at]?.pullId ?? null,
      namedYou: answers[at]?.namedYou ?? null,
      rivals: answers[at]?.rivals ?? [],
    })),
    answeredBy: answered.map((answer) => answer.engine),
    namedBy: answered.filter((answer) => answer.namedYou).map((answer) => answer.engine),
    askedDay: answered.reduce<string | null>((newest, answer) => (newest === null || answer.day > newest ? answer.day : newest), null),
  };
}

/** What every buyer question read needs: the website, its questions, the assistants a check asks and the names it goes by. */
async function readPanel(ctx: Reader, siteId: Id<"companyWebsites">) {
  const companyId = ctx.companyId;
  if (!companyId) throw appError("NO_ACTIVE_COMPANY", "No active company");
  const site = await requireMySite(ctx, siteId);
  const holdId = listHold(site);
  const owner = groupOwner(site);
  const [panel, appsOn, names] = await Promise.all([
    holdBuyerQuestions(ctx, holdId),
    partIsOn(ctx, companyId, "aiApps"),
    owner ? listGroupNames(ctx, owner) : Promise.resolve(new Map()),
  ]);
  const questions: PanelQuestion[] = (panel?.questions ?? []).slice(0, PANEL_SIZE);
  return { companyId, site, holdId, panel, questions, engines: checkedEngines(appsOn, askedPlace(site)), names };
}

/** The Buyer questions page's read, shared with Ask Hakken's (`assistantReads.buyerQuestionsInternal`). */
export async function readBuyerQuestions(ctx: Reader, siteId: Id<"companyWebsites">) {
  const { companyId, site, holdId, panel, questions, engines, names } = await readPanel(ctx, siteId);
  const [price, limits, rows] = await Promise.all([
    readCreditPrice(ctx, "questionChecks"),
    readFanOutLimits(ctx, companyId, holdId ?? undefined),
    Promise.all(questions.map(async (question) => {
      const { answeredBy, namedBy } = await newestAnswers(ctx, site, names, question.prompt, engines);
      return { prompt: question.prompt, kind: question.kind, from: question.builtFrom, volume: question.volume, answeredBy, namedBy };
    })),
  ]);
  return { writtenAt: panel?.builtAt ?? null, engines, perCheck: creditsForUnits(price, 1), trackLimit: limits.promptsPerSite, rows };
}

/** A buyer question's page's read, shared with Ask Hakken's; null for words that aren't one of the website's buyer questions. */
export async function readBuyerQuestion(ctx: Reader, siteId: Id<"companyWebsites">, prompt: string) {
  const { site, panel, questions, engines, names } = await readPanel(ctx, siteId);
  const question = questions.find((entry) => entry.prompt === prompt);
  if (!panel || !question) return null;
  const [answers, websites, price, rank] = await Promise.all([
    newestAnswers(ctx, site, names, question.prompt, engines),
    websitesOf(ctx, site),
    readCreditPrice(ctx, "aiQuestions"),
    question.kind === "SEARCH"
      ? ctx.db.query("siteKeywordRanks").withIndex("by_site_keyword", (q) => q.eq("websiteId", site.website._id).eq("locationCode", site.place).eq("keyword", question.builtFrom)).first()
      : Promise.resolve(null),
  ]);
  const address = rank ? addressOf(rank, site.website.host) : undefined;
  return {
    prompt: question.prompt,
    kind: question.kind,
    from: question.builtFrom,
    volume: question.volume,
    writtenAt: panel.builtAt,
    engines,
    websites,
    ...answers,
    position: rank?.position ?? null,
    page: rank && rank.page && address ? { path: rank.page, address } : null,
    perQuestion: creditsForUnits(price, 1),
  };
}

const rowValidator = v.object({
  prompt: v.string(),
  kind: kindValidator,
  /** What it was written from: a search, "your name" or a guide's subject. */
  from: v.string(),
  /** The search volume of the keyword it was written from; null for one written from your name or an article. */
  volume: v.union(v.number(), v.null()),
  /** The assistants whose newest answer is saved, and those whose newest answer named you. */
  answeredBy: v.array(aiEngineValidator),
  namedBy: v.array(aiEngineValidator),
});

/**
 * Buyer questions: each question, what it was written from, its searches a month, and the assistants that named you in
 * their newest answers; when they were written, the assistants a check asks, what a check costs a question, and how
 * many questions the website can track (buyer questions aren't counted in it).
 */
export const buyerQuestions = moduleQuery({
  module: MENU_FEATURES.generativeSearch,
  args: { siteId: v.id("companyWebsites") },
  returns: v.object({
    writtenAt: v.union(v.number(), v.null()),
    engines: v.array(aiEngineValidator),
    perCheck: v.number(),
    trackLimit: v.number(),
    rows: v.array(rowValidator),
  }),
  handler: async (ctx, args) => await readBuyerQuestions(ctx, args.siteId),
});

/**
 * One buyer question's own page: what it was written from, that search's searches a month, your position in Google and
 * your page for it (Visibility's, `siteKeywordRanks`), the day its newest answers came, the assistants that answered
 * and named you, and what asking it now costs. Null for words that aren't one of the website's buyer questions.
 */
export const buyerQuestion = moduleQuery({
  module: MENU_FEATURES.generativeSearch,
  args: { siteId: v.id("companyWebsites"), prompt: v.string() },
  returns: v.union(v.null(), v.object({
    prompt: v.string(),
    kind: kindValidator,
    from: v.string(),
    volume: v.union(v.number(), v.null()),
    writtenAt: v.number(),
    engines: v.array(aiEngineValidator),
    /** You, then your competitors, each with its name and icon: who an answer named, as the page draws them. */
    websites: v.array(websiteValidator),
    answeredBy: v.array(aiEngineValidator),
    namedBy: v.array(aiEngineValidator),
    /**
     * Each assistant a check asks: the day of its newest answer, the answer itself (`pullId`, opened by `buyerAnswer`),
     * whether it named you and the competitors it named; null and none before one.
     */
    byAssistant: v.array(v.object({
      engine: aiEngineValidator,
      day: v.union(v.string(), v.null()),
      pullId: v.union(v.id("seoDataPulls"), v.null()),
      namedYou: v.union(v.boolean(), v.null()),
      rivals: v.array(v.id("websites")),
    })),
    /** The newest answer's day, "2026-12-02", or null before any answer. */
    askedDay: v.union(v.string(), v.null()),
    /** Your position in Google for the search it was written from, and the page that ranks; null where none is held. */
    position: v.union(v.number(), v.null()),
    page: v.union(v.object({ path: v.string(), address: v.string() }), v.null()),
    /** What asking it now costs on Ask AI assistants, whatever number of assistants are ticked. */
    perQuestion: v.number(),
  })),
  handler: async (ctx, args) => await readBuyerQuestion(ctx, args.siteId, args.prompt),
});

/**
 * One assistant's newest answer to a buyer question, opened in its row: its words, the businesses it named, how it
 * treated you and your pages it linked to (`answerDetail`, as a tracked question's answer and a question you asked
 * open). Only an answer to one of the website's own buyer questions, from an assistant a check asks, asked from the
 * website's own place; null for anything else.
 */
export const buyerAnswer = moduleQuery({
  module: MENU_FEATURES.generativeSearch,
  args: { siteId: v.id("companyWebsites"), prompt: v.string(), pullId: v.id("seoDataPulls") },
  returns: v.union(v.null(), answerDetailValidator),
  handler: async (ctx, args) => {
    const { site, questions, engines } = await readPanel(ctx, args.siteId);
    const question = questions.find((entry) => entry.prompt === args.prompt);
    if (!question) return null;
    const answer = await ctx.db.query("aiAnswers").withIndex("by_pull", (q) => q.eq("pullId", args.pullId)).first();
    if (!answer || answer.prompt !== question.prompt || !engines.includes(answer.engine) || answer.locationCode !== answerPlace(answer.engine, site.place)) return null;
    return await answerDetail(ctx, site, answer);
  },
});
