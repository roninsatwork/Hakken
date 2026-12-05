import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { moduleMutation, moduleQuery, requireTenant, type TenantIdentity } from "./tenantFunctions";
import { MENU_FEATURES } from "./utils/coreModules";
import { isOversightRole } from "./authz";
import { askedPlace, groupOwner, listHold, requireMySite, type SiteReader } from "./siteAccess";
import { holdQuestion, holdQuestions } from "./holdLists";
import { AI_ENGINES, aiEngineValidator, type AiEngine } from "./seoAiEngines";
import { aiAskFor } from "./dataForSeoRegistry";
import { partIsOn } from "./collectionParts";
import { buildSeoIdempotencyKey } from "./seoIdempotency";
import { reusableByKey } from "./seoCollection";
import { startCollector } from "./seoAgentRuns";
import { companyCollectionSchedule } from "./seoScheduleService";
import { readFanOutLimits } from "./fanOutLimits";
import { addWebsiteQuestionCore, editWebsiteQuestionCore, removeWebsiteQuestionCore, setWebsiteQuestionActiveCore } from "./websiteCanonical";
import { creditBalance, creditsLeftNow, ensurePlanBatch, readCreditPrice } from "./creditLedger";
import { creditsForUnits } from "./creditKinds";
import { creditAskStarted } from "./creditHooks";
import { generativeAskedPath } from "./utils/generativeSearchPaths";
import { answersSeenBy } from "./holdProfiles";
import { listGroupNames } from "./siteListAi";
import { MAX_LIST } from "./websiteSiteRows";
import { answerDetail, answerDetailValidator, questionRows, websiteValidator, websitesOf } from "./generativeSearch";
import { MAX_PROMPT_LENGTH, MIN_PROMPT_LENGTH } from "./utils/promptLimits";
import { appError } from "./utils/appError";
import type { BrandName } from "./utils/websiteBrands";

/**
 * Generative Search's own questions (docs/plans/active/generative-search-ask-plan-2026-11-25.md; Anthony,
 * 25 November 2026: "the ability for the user to enter their own query and get the ai results back on the fly", then
 * "the ability to track the queries" and "a tracked queries page"). Ask AI assistants buys each assistant's answer now,
 * exactly as a check would and keyed the same way, so an answer already bought today is reused and every answer is
 * filed in the shared store. The question is charged at once as one line, at its own price whatever number of
 * assistants are ticked, and given back if none of them answers (`creditHooks.creditAskStarted`, A6 and A7). Track this
 * question puts it on the website's list; Tracked questions lists that list, and Stop tracking takes one off.
 */

/** The newest questions asked for one website that Ask AI assistants lists. */
export const MOST_ASKS = 200;

type Reader = SiteReader;
type Site = Awaited<ReturnType<typeof requireMySite>>;

/**
 * Anyone in the company may ask and track, but a platform reader, who reads only. Shared by Fan-out queries' changes and
 * Track tick (`siteFanOutChanges.ts`, `siteFanOutTracking.ts`), which refuse the same people in their own words.
 */
export function requireAsker(ctx: TenantIdentity, refusal = "Your account can read Generative Search, not ask or track questions."): Id<"companies"> {
  if (isOversightRole(ctx.user.role)) throw appError("UNAUTHORIZED", refusal);
  return requireTenant(ctx);
}

/** The website's list: questions are asked and tracked for the company's own website, a rival's for the website it's watched against. */
function requireList(site: Site): Id<"companyWebsites"> {
  const holdId = listHold(site);
  if (!holdId) throw appError("NOT_FOUND", "This website has no questions of its own. Open one of your own websites.");
  return holdId;
}

/** The assistants this company can ask: Google AI Mode only while it reads the assistants' apps (`aiAskFor`). */
function askableEngines(appsOn: boolean, place: number | undefined): AiEngine[] {
  return AI_ENGINES.filter((engine) => aiAskFor(engine, "?", place, appsOn) !== null);
}

const answerStateValidator = v.union(v.literal("WAITING"), v.literal("ANSWERED"), v.literal("FAILED"));

/** Where one assistant's answer stands: filed, still to come, or never coming. */
function stateOf(pull: Doc<"seoDataPulls"> | null, answer: Doc<"aiAnswers"> | null): "WAITING" | "ANSWERED" | "FAILED" {
  if (answer) return "ANSWERED";
  if (!pull || pull.status === "FAILED") return "FAILED";
  // Bought and filed, but no answer came of it: the assistant gave nothing to read.
  if (pull.status === "READY" && pull.filedAt !== undefined) return "FAILED";
  return "WAITING";
}

/** An ask of this company's own website, or nothing: an address can't open another company's ask. */
async function readAsk(ctx: Reader, site: Site, askId: Id<"generativeAsks">): Promise<Doc<"generativeAsks"> | null> {
  const ask = await ctx.db.get(askId);
  return ask && ask.companyWebsiteId === listHold(site) ? ask : null;
}

/** Each assistant asked: its request, its answer when one is filed, and who the answer named, as the company names them. */
async function askAnswers(ctx: Reader, site: Site, ask: Doc<"generativeAsks">, names: Map<Id<"websites">, BrandName[]>) {
  return await Promise.all(ask.asked.map(async ({ engine, pullId }) => {
    const [pull, answer] = await Promise.all([
      ctx.db.get(pullId),
      ctx.db.query("aiAnswers").withIndex("by_pull", (q) => q.eq("pullId", pullId)).first(),
    ]);
    // Only an answer to these words: a request reused from a check is the same question asked from the same place.
    const own = answer && answer.prompt === ask.prompt ? answer : null;
    const seen = own ? answersSeenBy([own], names)[0] : null;
    return { engine, pullId, state: stateOf(pull, own), at: own?.createdAt ?? null, named: seen?.named ?? [] };
  }));
}

async function namesOf(ctx: Reader, site: Site): Promise<Map<Id<"websites">, BrandName[]>> {
  const owner = groupOwner(site);
  return owner ? await listGroupNames(ctx, owner) : new Map();
}

/**
 * What the Ask box needs: the assistants it can ask, the credits each answer costs and those left, whether asking is
 * switched on, and how many questions are tracked of the most the website can track.
 */
export const askSetup = moduleQuery({
  module: MENU_FEATURES.generativeSearch,
  args: { siteId: v.id("companyWebsites") },
  returns: v.object({
    engines: v.array(aiEngineValidator),
    /** What asking a question costs, whatever number of assistants are ticked (A7). */
    perQuestion: v.number(),
    /** What a tracked question costs at every check, whatever number of assistants it goes to. */
    perCheck: v.number(),
    left: v.number(),
    switchedOn: v.boolean(),
    tracked: v.number(),
    limit: v.number(),
  }),
  handler: async (ctx, args) => {
    const companyId = requireTenant(ctx);
    const site = await requireMySite(ctx, args.siteId);
    const holdId = listHold(site);
    const [appsOn, schedule, price, questionPrice, left, limits, tracked] = await Promise.all([
      partIsOn(ctx, companyId, "aiApps"),
      companyCollectionSchedule(ctx, companyId),
      readCreditPrice(ctx, "questionChecks"),
      readCreditPrice(ctx, "aiQuestions"),
      creditsLeftNow(ctx, companyId, Date.now()),
      readFanOutLimits(ctx, companyId, holdId ?? undefined),
      holdQuestions(ctx, holdId, MAX_LIST),
    ]);
    return {
      engines: askableEngines(appsOn, askedPlace(site)),
      perQuestion: creditsForUnits(questionPrice, 1),
      perCheck: creditsForUnits(price, 1),
      left,
      switchedOn: schedule?.isActive === true,
      tracked: tracked.length,
      limit: limits.promptsPerSite,
    };
  },
});

/**
 * Ask AI assistants: buy each ticked assistant's answer to the question now. Refused while the company's collection
 * is switched off, as Generate now is, and when the company has fewer credits than the ask costs, as the eye is.
 * Opens on the question you asked, whose answers fill in as each comes back.
 */
export const askQuestion = moduleMutation({
  module: MENU_FEATURES.generativeSearch,
  args: { siteId: v.id("companyWebsites"), prompt: v.string(), engines: v.array(aiEngineValidator) },
  returns: v.id("generativeAsks"),
  handler: async (ctx, args) => {
    const companyId = requireAsker(ctx);
    const site = await requireMySite(ctx, args.siteId);
    const holdId = requireList(site);
    const prompt = args.prompt.trim().replace(/\s+/g, " ");
    if (prompt.length < MIN_PROMPT_LENGTH) throw appError("INVALID_INPUT", "Write the question the way a customer would ask it.");
    if (prompt.length > MAX_PROMPT_LENGTH) throw appError("INVALID_INPUT", `A question can be ${MAX_PROMPT_LENGTH} characters at most.`);

    const company = await ctx.db.get(companyId);
    if (!company) throw appError("NOT_FOUND", "Company not found.");
    if ((await companyCollectionSchedule(ctx, companyId))?.isActive !== true) {
      throw appError("CONFLICT", "Your company's regular checks are switched off, so you can't ask a question now. Ask us to switch them on.");
    }
    const place = askedPlace(site);
    const appsOn = await partIsOn(ctx, companyId, "aiApps");
    const askable = askableEngines(appsOn, place);
    const engines = AI_ENGINES.filter((engine) => args.engines.includes(engine) && askable.includes(engine));
    if (engines.length === 0) throw appError("INVALID_INPUT", "Tick an assistant to ask.");

    const now = Date.now();
    await ensurePlanBatch(ctx, companyId, now);
    const cost = creditsForUnits(await readCreditPrice(ctx, "aiQuestions"), 1);
    const left = await creditBalance(ctx, companyId);
    if (cost > 0 && left < cost) {
      throw appError("CONFLICT", `This question costs ${cost} credits and you have ${Math.max(0, left)}. Ask us for more credits.`);
    }

    // The question first, so each request it buys points back to it and is charged with it (`creditHooks.creditAskPull`).
    const askId = await ctx.db.insert("generativeAsks", { companyId, companyWebsiteId: holdId, prompt, asked: [], askedAt: now, askedBy: ctx.userId });
    const asked: Array<{ engine: AiEngine; pullId: Id<"seoDataPulls"> }> = [];
    let bought = 0;
    let reusedValueUsd = 0;
    for (const engine of engines) {
      const ask = aiAskFor(engine, prompt, place, appsOn);
      if (!ask) continue;
      const { operation, params } = ask;
      // A question has no website of its own: the same words from a check today, or from another company, are one purchase.
      const idempotencyKey = buildSeoIdempotencyKey({ operationId: operation.id, websiteId: "prompt", params, cycleStartedAt: now });
      const existing = await reusableByKey(ctx, idempotencyKey);
      if (existing) {
        asked.push({ engine, pullId: existing._id });
        if (existing.status === "READY") reusedValueUsd += existing.costUsd;
        continue;
      }
      bought += 1;
      asked.push({
        engine,
        pullId: await ctx.db.insert("seoDataPulls", {
          operationId: operation.id,
          family: operation.family,
          mode: operation.mode,
          companyId,
          websiteId: site.website._id,
          requestedBy: ctx.userId,
          askId,
          taskArgsJson: JSON.stringify(params),
          status: "PENDING",
          tag: idempotencyKey,
          idempotencyKey,
          dueAt: now,
          attempts: 0,
          costUsd: 0,
          sandbox: false,
          submittedAt: now,
        }),
      });
    }

    await ctx.db.patch(askId, { asked });
    // One line on the statement for the whole question, at the question's own price.
    await creditAskStarted(ctx, { companyId, userId: ctx.userId, askId, websiteId: site.website._id, prompt, page: generativeAskedPath(args.siteId, askId), reusedValueUsd });
    if (bought > 0) await startCollector(ctx, { companyId, companyName: company.name, userId: ctx.userId, purpose: "Ask AI assistants" });
    await ctx.db.insert("auditLogs", {
      actorId: ctx.userId,
      actionType: "ASK_AI_ASSISTANTS",
      entityId: askId,
      entityType: "generativeAsks",
      metadata: JSON.stringify({ prompt, engines, bought, companyId }),
      timestamp: now,
    });
    return askId;
  },
});

/** Ask AI assistants' table: every question asked for the website, newest first, with its answers so far. */
export const askedQuestions = moduleQuery({
  module: MENU_FEATURES.generativeSearch,
  args: { siteId: v.id("companyWebsites") },
  returns: v.array(v.object({
    askId: v.id("generativeAsks"),
    prompt: v.string(),
    askedAt: v.number(),
    asked: v.number(),
    answered: v.number(),
    namedYou: v.number(),
    tracked: v.boolean(),
  })),
  handler: async (ctx, args) => {
    const site = await requireMySite(ctx, args.siteId);
    const holdId = listHold(site);
    if (!holdId) return [];
    const [asks, list, names] = await Promise.all([
      ctx.db.query("generativeAsks").withIndex("by_hold_asked", (q) => q.eq("companyWebsiteId", holdId)).order("desc").take(MOST_ASKS),
      holdQuestions(ctx, holdId, MAX_LIST),
      namesOf(ctx, site),
    ]);
    const tracked = new Set(list.map((question) => question.prompt.toLowerCase()));
    return await Promise.all(asks.map(async (ask) => {
      const answers = await askAnswers(ctx, site, ask, names);
      return {
        askId: ask._id,
        prompt: ask.prompt,
        askedAt: ask.askedAt,
        asked: answers.filter((answer) => answer.state !== "FAILED").length,
        answered: answers.filter((answer) => answer.state === "ANSWERED").length,
        namedYou: answers.filter((answer) => answer.named.includes(site.website._id)).length,
        tracked: tracked.has(ask.prompt.toLowerCase()),
      };
    }));
  },
});

/** A question you asked: each assistant's answer as it stands, who it named, and whether the question is tracked. */
export const askedQuestion = moduleQuery({
  module: MENU_FEATURES.generativeSearch,
  args: { siteId: v.id("companyWebsites"), askId: v.id("generativeAsks") },
  returns: v.union(v.null(), v.object({
    prompt: v.string(),
    askedAt: v.number(),
    tracked: v.boolean(),
    websites: v.array(websiteValidator),
    answers: v.array(v.object({
      engine: aiEngineValidator,
      pullId: v.id("seoDataPulls"),
      state: answerStateValidator,
      at: v.union(v.number(), v.null()),
      you: v.boolean(),
      rivals: v.array(v.id("websites")),
    })),
  })),
  handler: async (ctx, args) => {
    const site = await requireMySite(ctx, args.siteId);
    const ask = await readAsk(ctx, site, args.askId);
    if (!ask) return null;
    const [websites, names, tracked] = await Promise.all([
      websitesOf(ctx, site),
      namesOf(ctx, site),
      holdQuestion(ctx, ask.companyWebsiteId, ask.prompt),
    ]);
    const rivals = new Set(websites.filter((entry) => !entry.isYou).map((entry) => entry.websiteId));
    const answers = await askAnswers(ctx, site, ask, names);
    return {
      prompt: ask.prompt,
      askedAt: ask.askedAt,
      tracked: tracked !== null,
      websites,
      answers: answers.map((answer) => ({
        engine: answer.engine,
        pullId: answer.pullId,
        state: answer.state,
        at: answer.at,
        you: answer.named.includes(site.website._id),
        rivals: answer.named.filter((websiteId) => rivals.has(websiteId)),
      })),
    };
  },
});

/** One answer to a question you asked, opened in its row: as an answer opens on a question's page. */
export const askedAnswer = moduleQuery({
  module: MENU_FEATURES.generativeSearch,
  args: { siteId: v.id("companyWebsites"), askId: v.id("generativeAsks"), pullId: v.id("seoDataPulls") },
  returns: v.union(v.null(), answerDetailValidator),
  handler: async (ctx, args) => {
    const site = await requireMySite(ctx, args.siteId);
    const ask = await readAsk(ctx, site, args.askId);
    if (!ask || !ask.asked.some((entry) => entry.pullId === args.pullId)) return null;
    const answer = await ctx.db.query("aiAnswers").withIndex("by_pull", (q) => q.eq("pullId", args.pullId)).first();
    if (!answer || answer.prompt !== ask.prompt) return null;
    return await answerDetail(ctx, site, answer);
  },
});

/**
 * Track this question: put a question you asked on the website's list, asked of the same assistants at every check,
 * through the same door every other way in uses (`addWebsiteQuestionCore`): its length rules, its limit and its audit
 * entry. Its answers so far count from the start.
 */
export const trackAsked = moduleMutation({
  module: MENU_FEATURES.generativeSearch,
  args: { siteId: v.id("companyWebsites"), askId: v.id("generativeAsks") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const companyId = requireAsker(ctx);
    const site = await requireMySite(ctx, args.siteId);
    const holdId = requireList(site);
    const ask = await readAsk(ctx, site, args.askId);
    if (!ask) throw appError("NOT_FOUND", "That question isn't one asked for this website.");
    if (await holdQuestion(ctx, holdId, ask.prompt)) return null;
    const [list, limits] = await Promise.all([holdQuestions(ctx, holdId, MAX_LIST), readFanOutLimits(ctx, companyId, holdId)]);
    if (list.some((question) => question.prompt.toLowerCase() === ask.prompt.toLowerCase())) return null;
    if (list.length >= limits.promptsPerSite) {
      throw appError("CONFLICT", `You track ${list.length} questions, the most you can. Stop tracking one to track this.`);
    }
    await addWebsiteQuestionCore(ctx, { companyWebsiteId: holdId, prompt: ask.prompt, engines: ask.asked.map((entry) => entry.engine), userId: ctx.userId });
    return null;
  },
});

/**
 * Track a question Brand radar found: a real one people search on Google, asked of every assistant the company can ask
 * at each check from then on (brand-radar-generative-search-plan-2026-11-26.md). The same limit and price as a question
 * tracked from Ask AI assistants.
 */
export const trackQuestion = moduleMutation({
  module: MENU_FEATURES.generativeSearch,
  args: { siteId: v.id("companyWebsites"), question: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const companyId = requireAsker(ctx);
    const site = await requireMySite(ctx, args.siteId);
    const holdId = requireList(site);
    const prompt = args.question.trim().replace(/\s+/g, " ");
    if (prompt.length < MIN_PROMPT_LENGTH) throw appError("INVALID_INPUT", "Write the question the way a customer would ask it.");
    if (prompt.length > MAX_PROMPT_LENGTH) throw appError("INVALID_INPUT", `A question can be ${MAX_PROMPT_LENGTH} characters at most.`);
    if (await holdQuestion(ctx, holdId, prompt)) return null;
    const [list, limits, appsOn] = await Promise.all([holdQuestions(ctx, holdId, MAX_LIST), readFanOutLimits(ctx, companyId, holdId), partIsOn(ctx, companyId, "aiApps")]);
    if (list.some((question) => question.prompt.toLowerCase() === prompt.toLowerCase())) return null;
    if (list.length >= limits.promptsPerSite) {
      throw appError("CONFLICT", `You track ${list.length} questions, the most you can. Stop tracking one to track this.`);
    }
    await addWebsiteQuestionCore(ctx, { companyWebsiteId: holdId, prompt, engines: askableEngines(appsOn, askedPlace(site)), userId: ctx.userId });
    return null;
  },
});

/**
 * Tracked questions: every question asked at each check, the assistants a check asks it of, how many named you, and when
 * it was added.
 */
export const trackedQuestions = moduleQuery({
  module: MENU_FEATURES.generativeSearch,
  args: { siteId: v.id("companyWebsites") },
  returns: v.object({
    rows: v.array(v.object({
      prompt: v.string(),
      engines: v.array(aiEngineValidator),
      answeredBy: v.number(),
      namedYou: v.number(),
      addedAt: v.number(),
      /** Asked at every check; a paused one isn't asked or charged, but still counts towards the limit. */
      isActive: v.boolean(),
    })),
    /** What each tracked question costs at every check. */
    perCheck: v.number(),
    limit: v.number(),
  }),
  handler: async (ctx, args) => {
    const companyId = requireTenant(ctx);
    const site = await requireMySite(ctx, args.siteId);
    const [rows, price, limits, appsOn] = await Promise.all([
      questionRows(ctx, site),
      readCreditPrice(ctx, "questionChecks"),
      readFanOutLimits(ctx, companyId, listHold(site) ?? undefined),
      partIsOn(ctx, companyId, "aiApps"),
    ]);
    // Only the assistants a check can ask: Google AI Mode is listed on a question but not bought without the apps, so it
    // costs nothing and isn't counted.
    const askable = askableEngines(appsOn, askedPlace(site));
    return {
      rows: rows.map((row) => ({
        prompt: row.prompt,
        engines: askable.filter((engine) => row.engines.includes(engine)),
        answeredBy: row.answeredBy.length,
        namedYou: row.namedBy.get(site.website._id)?.length ?? 0,
        addedAt: row.addedAt,
        isActive: row.isActive,
      })),
      perCheck: creditsForUnits(price, 1),
      limit: limits.promptsPerSite,
    };
  },
});

/** Stop tracking: take a question off the website's list. Its answers so far stay, and it can be tracked again. */
export const stopTracking = moduleMutation({
  module: MENU_FEATURES.generativeSearch,
  args: { siteId: v.id("companyWebsites"), prompt: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    requireAsker(ctx);
    const site = await requireMySite(ctx, args.siteId);
    const question = await holdQuestion(ctx, requireList(site), args.prompt);
    if (question) await removeWebsiteQuestionCore(ctx, question, ctx.userId);
    return null;
  },
});

/** One question the website tracks, for a client's change to it, or refused. */
async function requireTracked(ctx: TenantIdentity & Reader, siteId: Id<"companyWebsites">, prompt: string): Promise<Doc<"websiteQuestions">> {
  requireAsker(ctx);
  const site = await requireMySite(ctx, siteId);
  const question = await holdQuestion(ctx, requireList(site), prompt);
  if (!question) throw appError("NOT_FOUND", "That question isn't tracked for this website.");
  return question;
}

/**
 * Change the question's words, on its own page from Tracked questions (clients-make-their-own-changes-plan-2026-12-05.md),
 * through what admin's Edit runs (`editWebsiteQuestionCore`): the new words are asked of the same assistants from the next
 * monthly check, answers already saved for them count at once, and the old words' answers and searches come off it. Their
 * searches stop being checked on Google, unless another question the website tracks has them (`forgetQuestion`).
 */
export const changeTrackedQuestion = moduleMutation({
  module: MENU_FEATURES.generativeSearch,
  args: { siteId: v.id("companyWebsites"), prompt: v.string(), to: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const question = await requireTracked(ctx, args.siteId, args.prompt);
    await editWebsiteQuestionCore(ctx, question, { prompt: args.to.trim().replace(/\s+/g, " ") }, ctx.userId);
    return null;
  },
});

/**
 * Pause a question, or ask it again, from Tracked questions' pause and play (clients-make-their-own-changes-plan-2026-12-05.md),
 * as admin's switch does (`setWebsiteQuestionActiveCore`): paused, it isn't asked or charged, still counts towards the
 * website's limit and keeps its searches.
 */
export const pauseTrackedQuestion = moduleMutation({
  module: MENU_FEATURES.generativeSearch,
  args: { siteId: v.id("companyWebsites"), prompt: v.string(), paused: v.boolean() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const question = await requireTracked(ctx, args.siteId, args.prompt);
    await setWebsiteQuestionActiveCore(ctx, question, !args.paused, ctx.userId);
    return null;
  },
});
