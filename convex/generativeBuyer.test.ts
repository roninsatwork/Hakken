import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import schema from "./schema";
import type { Id } from "./_generated/dataModel";
import { useFixedDay } from "@/src/test/realTime";
import { answerPlace, engineForOperationId, type AiEngine } from "./seoAiEngines";

// Generative Search's Buyer questions (docs/plans/active/generative-search-buyer-questions-plan-2026-12-04.md): the
// website's buyer questions and who named you in each one's newest answers (B1), and every check asking them as it asks
// tracked questions, charged at a tracked question's price (B2). Nothing here is bought: each request is left waiting.

const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
type Harness = ReturnType<typeof harness>;
const UK = 2826;
const DAY = "2026-12-02";
const DAILY = JSON.stringify({ version: 2, kind: "recurring", cadence: "daily", timeLocal: "09:00", timezone: "UTC" });

const VENTURES = "Which venture studio in London helps new founders build a product?";
const NAME = "Is Ronins good to work with for AI and apps in London?";
const GUIDE = "How do I write a brief for a new app?";
const TRACKED = "Who builds apps for start-ups in London?";

beforeEach(() => useFixedDay("2026-12-04"));
afterEach(() => vi.useRealTimers());

async function setUp() {
  const t = harness();
  const ids = await t.run(async (ctx) => {
    const ronins = await ctx.db.insert("companies", { name: "Ronins Agency", createdAt: Date.now() });
    const other = await ctx.db.insert("companies", { name: "Someone Else", createdAt: Date.now() });
    const website = async (host: string) => await ctx.db.insert("websites", { host, displayHost: host, firstSeenAt: Date.now() });
    const own = await website("ronins.co.uk");
    const rival = await website("rivalstudio.co.uk");
    const theirs = await website("someoneelse.co.uk");
    const holdId = await ctx.db.insert("companyWebsites", { companyId: ronins, websiteId: own, relationship: "OWNED", locationCode: UK, createdAt: Date.now() });
    await ctx.db.insert("companyWebsites", { companyId: ronins, websiteId: rival, relationship: "TRACKED", againstWebsiteId: own, createdAt: Date.now() });
    const theirHold = await ctx.db.insert("companyWebsites", { companyId: other, websiteId: theirs, relationship: "OWNED", locationCode: UK, createdAt: Date.now() });
    // The website's buyer questions, as the old Insights run wrote them, one of them also tracked.
    await ctx.db.insert("insightQuestionPanels", {
      companyId: ronins, companyWebsiteId: holdId, builtAt: Date.UTC(2026, 9, 11, 6), questions: [
        { prompt: VENTURES, builtFrom: "ventures studio", kind: "SEARCH", volume: 9_900, withName: false },
        { prompt: NAME, builtFrom: "your name", kind: "NAME", volume: null, withName: true },
        { prompt: GUIDE, builtFrom: "writing an app brief", kind: "GUIDE", volume: null, withName: false },
        { prompt: TRACKED, builtFrom: "app developers london", kind: "SEARCH", volume: 1_300, withName: false },
      ],
    });
    await ctx.db.insert("insightQuestionPanels", {
      companyId: other, companyWebsiteId: theirHold, builtAt: Date.now(), questions: [
        { prompt: "Who are the best furniture makers in Kent?", builtFrom: "furniture makers kent", kind: "SEARCH", volume: 500, withName: false },
      ],
    });
    await ctx.db.insert("websiteQuestions", { websiteId: own, companyWebsiteId: holdId, prompt: TRACKED, engines: ["chatgpt", "claude"], isActive: true, createdAt: Date.now() });
    await ctx.db.insert("siteKeywordRanks", {
      websiteId: own, locationCode: UK, keyword: "ventures studio", position: 15, band: "p11_20", page: "/venture-studio/",
      volume: 9_900, volumeKnown: true, intent: "UNJUDGED", status: "SAME", change: 0, day: DAY, firstSeenDay: DAY,
    });
    const user = async (companyId: Id<"companies">) =>
      await ctx.db.insert("users", { name: "Member", email: `m-${Math.random()}@test.com`, role: "ADMIN", companyId, createdAt: Date.now() });
    return { ronins, own, rival, holdId, theirHold, member: await user(ronins), outsider: await user(other) };
  });
  return { t, ...ids, as: t.withIdentity({ subject: ids.member }), outsider: t.withIdentity({ subject: ids.outsider }) };
}

/** One assistant's answer to a question, as a check files it: the request it came back on. */
async function answer(t: Harness, prompt: string, engine: AiEngine, day: string, named: Id<"websites">[]) {
  return await t.run(async (ctx) => {
    const pullId = await ctx.db.insert("seoDataPulls", {
      operationId: "ai_citation_claude", family: "AI Optimization", mode: "LIVE", taskArgsJson: "{}", status: "READY", tag: `tag-${Math.random()}`,
      attempts: 0, costUsd: 0, sandbox: false, submittedAt: Date.now(),
    });
    await ctx.db.insert("aiAnswers", { prompt, engine, locationCode: answerPlace(engine, UK), day, pullId, named, recommended: [], warnedAgainst: [], createdAt: Date.now() });
    return pullId;
  });
}

describe("Buyer questions (B1)", () => {
  test("lists the website's buyer questions, and the assistants that named you in their newest answers", async () => {
    const { t, as, holdId, own, rival } = await setUp();
    await answer(t, VENTURES, "chatgpt", DAY, [own]);
    // Gemini named you once, but its newest answer didn't.
    await answer(t, VENTURES, "gemini", "2026-11-02", [own]);
    await answer(t, VENTURES, "gemini", DAY, [rival]);
    await answer(t, VENTURES, "claude", DAY, []);

    const read = await as.query(api.generativeBuyer.buyerQuestions, { siteId: holdId });
    expect(read).toMatchObject({ writtenAt: Date.UTC(2026, 9, 11, 6), perCheck: 6, trackLimit: 10, engines: ["chatgpt", "perplexity", "gemini", "claude", "ai_mode"] });
    expect(read.rows).toEqual([
      { prompt: VENTURES, kind: "SEARCH", from: "ventures studio", volume: 9_900, answeredBy: ["chatgpt", "gemini", "claude"], namedBy: ["chatgpt"] },
      { prompt: NAME, kind: "NAME", from: "your name", volume: null, answeredBy: [], namedBy: [] },
      { prompt: GUIDE, kind: "GUIDE", from: "writing an app brief", volume: null, answeredBy: [], namedBy: [] },
      { prompt: TRACKED, kind: "SEARCH", from: "app developers london", volume: 1_300, answeredBy: [], namedBy: [] },
    ]);
  });

  test("a question's page: what it was written from, your position and page in Google, the newest day, what asking costs, and each assistant's answer", async () => {
    const { t, as, holdId, own, rival } = await setUp();
    const chatgpt = await answer(t, VENTURES, "chatgpt", "2026-11-30", [own]);
    const gemini = await answer(t, VENTURES, "gemini", DAY, [own, rival]);
    const perplexity = await answer(t, VENTURES, "perplexity", DAY, [rival]);

    const read = await as.query(api.generativeBuyer.buyerQuestion, { siteId: holdId, prompt: VENTURES });
    const { websites, ...rest } = read!;
    expect(rest).toEqual({
      prompt: VENTURES, kind: "SEARCH", from: "ventures studio", volume: 9_900, writtenAt: Date.UTC(2026, 9, 11, 6),
      engines: ["chatgpt", "perplexity", "gemini", "claude", "ai_mode"],
      answeredBy: ["chatgpt", "perplexity", "gemini"], namedBy: ["chatgpt", "gemini"], askedDay: DAY,
      position: 15, page: { path: "/venture-studio/", address: "https://ronins.co.uk/venture-studio/" }, perQuestion: 10,
      // Every assistant a check asks, named you or not, with its newest answer, its day and the competitors it named;
      // not asked yet where none.
      byAssistant: [
        { engine: "chatgpt", day: "2026-11-30", pullId: chatgpt, namedYou: true, rivals: [] },
        { engine: "perplexity", day: DAY, pullId: perplexity, namedYou: false, rivals: [rival] },
        { engine: "gemini", day: DAY, pullId: gemini, namedYou: true, rivals: [rival] },
        { engine: "claude", day: null, pullId: null, namedYou: null, rivals: [] },
        { engine: "ai_mode", day: null, pullId: null, namedYou: null, rivals: [] },
      ],
    });
    // You, then the competitor beside you: who an answer named, as the page draws them.
    expect(websites.map((entry) => [entry.host, entry.isYou])).toEqual([["ronins.co.uk", true], ["rivalstudio.co.uk", false]]);
    // Written from your name: no search, so no position or page, and not asked yet.
    expect(await as.query(api.generativeBuyer.buyerQuestion, { siteId: holdId, prompt: NAME })).toMatchObject({ askedDay: null, position: null, page: null, answeredBy: [] });
    expect(await as.query(api.generativeBuyer.buyerQuestion, { siteId: holdId, prompt: "Not one of its buyer questions" })).toBeNull();
  });

  test("opens an assistant's answer to a buyer question, and nothing that isn't one", async () => {
    const { t, as, outsider, holdId, theirHold, own } = await setUp();
    const gemini = await answer(t, VENTURES, "gemini", DAY, [own]);
    const tracked = await answer(t, TRACKED, "claude", DAY, []);

    expect(await as.query(api.generativeBuyer.buyerAnswer, { siteId: holdId, prompt: VENTURES, pullId: gemini })).not.toBeNull();
    // An answer to other words, though it is one of the website's buyer questions too.
    expect(await as.query(api.generativeBuyer.buyerAnswer, { siteId: holdId, prompt: VENTURES, pullId: tracked })).toBeNull();
    // Words that aren't one of the website's buyer questions.
    expect(await as.query(api.generativeBuyer.buyerAnswer, { siteId: holdId, prompt: "Not one of its buyer questions", pullId: gemini })).toBeNull();
    // Another company's website is refused, and this one is not theirs to open.
    await expect(outsider.query(api.generativeBuyer.buyerAnswer, { siteId: holdId, prompt: VENTURES, pullId: gemini })).rejects.toThrow();
    expect(await outsider.query(api.generativeBuyer.buyerAnswer, { siteId: theirHold, prompt: VENTURES, pullId: gemini })).toBeNull();
  });

  test("reads only the company's own: another company's website is refused, and its questions are never listed", async () => {
    const { as, outsider, holdId, theirHold } = await setUp();
    await expect(outsider.query(api.generativeBuyer.buyerQuestions, { siteId: holdId })).rejects.toThrow();
    await expect(outsider.query(api.generativeBuyer.buyerQuestion, { siteId: holdId, prompt: VENTURES })).rejects.toThrow();
    await expect(as.query(api.generativeBuyer.buyerQuestions, { siteId: theirHold })).rejects.toThrow();
    expect((await outsider.query(api.generativeBuyer.buyerQuestions, { siteId: theirHold })).rows.map((row) => row.prompt)).toEqual(["Who are the best furniture makers in Kent?"]);
  });

  test("a website with no buyer questions lists none", async () => {
    const { t, as, holdId } = await setUp();
    await t.run(async (ctx) => {
      for (const panel of await ctx.db.query("insightQuestionPanels").collect()) await ctx.db.delete(panel._id);
    });
    expect(await as.query(api.generativeBuyer.buyerQuestions, { siteId: holdId })).toMatchObject({ writtenAt: null, rows: [] });
  });
});

describe("Ask Hakken reads Buyer questions (B6)", () => {
  test("reads what the page reads, a question's page by its words, and never another company's website or what anything costs", async () => {
    const { t, ronins, own, rival } = await setUp();
    await answer(t, VENTURES, "chatgpt", DAY, [own]);
    await answer(t, VENTURES, "claude", DAY, [rival]);
    const read = (args: { website: string; question?: string }) => t.query(internal.assistantReads.buyerQuestionsInternal, { companyId: ronins, ...args });

    const list = await read({ website: "https://www.ronins.co.uk/" });
    expect(list).toMatchObject({ ok: true, website: "ronins.co.uk", written: "2026-10-11", questions: 4, withAnswers: 1, namedYou: 1 });
    expect((list as { buyerQuestions: unknown[] }).buyerQuestions[0]).toEqual({
      question: VENTURES, writtenFrom: "the keyword ventures studio", searchesAMonth: 9_900, answeredBy: ["ChatGPT", "Claude"], namedYouBy: ["ChatGPT"],
    });
    expect((list as { link: string }).link).toMatch(/\/app\/generative-search\/.+\/buyer-questions$/);

    const one = await read({ website: "ronins.co.uk", question: "venture studio in london" });
    expect(one).toMatchObject({ ok: true, question: VENTURES, newestAnswers: DAY, positionInGoogle: 15, pageInGoogle: "https://ronins.co.uk/venture-studio/", namedYouBy: ["ChatGPT"] });
    // Each assistant's newest answer, and the competitors it named: the reasons to look for.
    expect(one).toMatchObject({ byAssistant: [
      { assistant: "ChatGPT", day: DAY, namedYou: true, competitorsNamed: [] },
      { assistant: "Claude", day: DAY, namedYou: false, competitorsNamed: ["rivalstudio.co.uk"] },
    ] });
    expect((one as { link: string }).link).toContain("/buyer-questions/question?question=");
    expect(await read({ website: "ronins.co.uk", question: "furniture makers" })).toMatchObject({ ok: false });

    // Another company's website is refused, and no answer says what anything costs.
    expect(await read({ website: "someoneelse.co.uk" })).toMatchObject({ ok: false });
    expect(JSON.stringify([list, one])).not.toMatch(/credit|£|\$|cost|price/i);
  });
});

describe("asking buyer questions at every check (B2)", () => {
  async function expand(t: Harness, companyId: Id<"companies">) {
    await t.run(async (ctx) => await ctx.db.insert("schedules", { name: "Collection", companyId, intervalStr: DAILY, isActive: true, createdAt: Date.now() } as never));
    const cycleId = await t.run(async (ctx) => await ctx.db.insert("seoCollectionCycles", {
      companyId, trigger: "SCHEDULE", status: "EXPANDING", plannedCount: 0, reusedCount: 0, sentCount: 0, readyCount: 0, failedCount: 0, totalCostUsd: 0, startedAt: Date.now(),
    }));
    await t.mutation(internal.seoCollection.expandSeoCycle, { cycleId });
    return await t.run(async (ctx) => ({
      pulls: (await ctx.db.query("seoDataPulls").collect()).filter((pull) => engineForOperationId(pull.operationId) !== null),
      lines: await ctx.db.query("seoCycleLines").collect(),
      charges: (await ctx.db.query("creditCharges").collect()).map(({ kind, units, section }) => ({ kind, units, section })),
    }));
  }
  const asked = (taskArgsJson: string) => {
    const params = JSON.parse(taskArgsJson) as { user_prompt?: string; keyword?: string };
    return params.user_prompt ?? params.keyword;
  };

  test("asks each buyer question of every assistant a check can ask, charged a tracked question's price, and a tracked one once", async () => {
    const { t, ronins } = await setUp();
    const { pulls, lines, charges } = await expand(t, ronins);

    const byQuestion = new Map<string, string[]>();
    for (const pull of pulls) byQuestion.set(asked(pull.taskArgsJson)!, [...(byQuestion.get(asked(pull.taskArgsJson)!) ?? []), engineForOperationId(pull.operationId)!]);
    // Each buyer question to all five, Google AI Mode too while the assistants' apps are read; the tracked one to its two.
    expect(byQuestion.get(VENTURES)?.sort()).toEqual(["ai_mode", "chatgpt", "claude", "gemini", "perplexity"]);
    expect(byQuestion.get(NAME)).toHaveLength(5);
    expect(byQuestion.get(GUIDE)).toHaveLength(5);
    expect(byQuestion.get(TRACKED)?.sort()).toEqual(["chatgpt", "claude"]);

    // Each buyer question's lines say which question they're for, so one whose every answer fails is given back.
    expect(lines.filter((line) => line.buyerQuestion === VENTURES).map((line) => line.creditKind)).toEqual(Array(5).fill("questionChecks"));
    expect(lines.some((line) => line.buyerQuestion === TRACKED)).toBe(false);
    // One unit a question checked, whatever number of assistants: the tracked question and three buyer questions.
    expect(charges).toEqual(expect.arrayContaining([{ kind: "questionChecks", units: 4, section: "generativeSearch" }]));
  });

  test("asks none while Generative Search is switched off", async () => {
    const { t, ronins } = await setUp();
    await t.run(async (ctx) => await ctx.db.insert("featureSwitches", { companyId: ronins, featuresOff: ["generativeSearch"], updatedAt: Date.now() }));
    const { pulls } = await expand(t, ronins);
    expect(pulls).toEqual([]);
  });
});
