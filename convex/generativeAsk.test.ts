import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";
import type { Id } from "./_generated/dataModel";
import { useFixedDay } from "@/src/test/realTime";
import { AI_ENGINES, answerPlace, engineForOperationId } from "./seoAiEngines";
import { creditPullSettled } from "./creditHooks";

// Generative Search's own questions (docs/plans/active/generative-search-ask-plan-2026-11-25.md, A1): Ask AI assistants
// buys each assistant's answer now, as a check would; Track this question puts it on the list; Stop tracking takes it
// off. Nothing here is bought: each request is left waiting, or filed by hand.

const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
type Harness = ReturnType<typeof harness>;
const UK = 2826;
const QUESTION = "Where can I buy solid brass door handles for a Victorian house?";
const TRACKED = "where can i buy door handles online";

beforeEach(() => useFixedDay("2026-11-25"));
afterEach(() => vi.useRealTimers());

async function setUp(options: { switchedOn?: boolean; planCredits?: number; limit?: number } = {}) {
  const t = harness();
  const ids = await t.run(async (ctx) => {
    const shop = await ctx.db.insert("companies", { name: "Period House Group", createdAt: Date.now() });
    const other = await ctx.db.insert("companies", { name: "Someone Else", createdAt: Date.now() });
    const website = async (host: string) => await ctx.db.insert("websites", { host, displayHost: host, firstSeenAt: Date.now() });
    const own = await website("morehandles.co.uk");
    const rival = await website("handles4u.co.uk");
    const theirs = await website("otherhandles.co.uk");
    const holdId = await ctx.db.insert("companyWebsites", { companyId: shop, websiteId: own, relationship: "OWNED", locationCode: UK, createdAt: Date.now() });
    await ctx.db.insert("companyWebsites", { companyId: shop, websiteId: rival, relationship: "TRACKED", againstWebsiteId: own, createdAt: Date.now() });
    const theirHold = await ctx.db.insert("companyWebsites", { companyId: other, websiteId: theirs, relationship: "OWNED", locationCode: UK, createdAt: Date.now() });
    // Listed with Google AI Mode, which a check asks while the assistants' apps are read (they follow Generative Search since 25 Nov 2026).
    await ctx.db.insert("websiteQuestions", { websiteId: own, companyWebsiteId: holdId, prompt: TRACKED, engines: ["chatgpt", "perplexity", "ai_mode"], isActive: true, createdAt: Date.now() } as never);
    const user = async (companyId: Id<"companies">, role: "ADMIN" | "READ_ONLY" = "ADMIN") =>
      await ctx.db.insert("users", { name: "Member", email: `m-${Math.random()}@test.com`, role, companyId, createdAt: Date.now() });
    const member = await user(shop);
    if (options.switchedOn !== false) {
      await ctx.db.insert("schedules", { name: "SEO data — Period House Group", companyId: shop, intervalStr: "monthly", isActive: true, createdAt: Date.now(), createdBy: member });
    }
    if (options.planCredits !== undefined) {
      await ctx.db.insert("creditSettings", { key: "platform", planCredits: options.planCredits, creditCoversUsd: 0.05, updatedAt: Date.now() } as never);
    }
    if (options.limit !== undefined) {
      await ctx.db.insert("fanOutLimits", { companyId: shop, promptsPerSite: options.limit, updatedAt: Date.now() } as never);
    }
    const collector = await ctx.db.insert("agents", {
      name: "Agent Collector", modelId: "model-test", thinkingMode: false, isActive: true, systemKey: "DATAFORSEO_COLLECTOR", createdAt: Date.now(), updatedAt: Date.now(),
    });
    return { own, rival, holdId, theirHold, member, collector, reader: await user(shop, "READ_ONLY"), outsider: await user(other) };
  });
  return {
    t,
    ...ids,
    as: t.withIdentity({ subject: ids.member }),
    reading: t.withIdentity({ subject: ids.reader }),
    outsider: t.withIdentity({ subject: ids.outsider }),
  };
}

/** One assistant's answer filed by hand, as the collection files it once bought. */
async function answered(t: Harness, pullId: Id<"seoDataPulls">, named: Id<"websites">[]) {
  await t.run(async (ctx) => {
    const pull = await ctx.db.get(pullId);
    const params = JSON.parse(pull?.taskArgsJson ?? "{}") as { user_prompt?: string; keyword?: string };
    const engine = engineForOperationId(pull?.operationId ?? "")!;
    await ctx.db.patch(pullId, { status: "READY", filedAt: Date.now() } as never);
    await ctx.db.insert("aiAnswers", {
      prompt: params.user_prompt ?? params.keyword ?? "", engine, locationCode: answerPlace(engine, UK), day: "2026-11-25", pullId,
      named, recommended: [], warnedAgainst: [], createdAt: Date.now(),
    } as never);
  });
}

describe("Ask AI assistants (A1)", () => {
  test("buys each assistant ticked now, outside any collection, charged to the person who asked, and starts the Collector", async () => {
    const { t, as, holdId, own, member, collector } = await setUp();
    const setup = await as.query(api.generativeAsk.askSetup, { siteId: holdId });
    // The assistants' apps follow Generative Search since 25 Nov 2026, so Google AI Mode can be asked too; each answer is one credit.
    expect(setup).toEqual({ engines: [...AI_ENGINES], perQuestion: 10, perAnswer: 1, left: 10_000, switchedOn: true, tracked: 1, limit: 10 });

    const askId = await as.mutation(api.generativeAsk.askQuestion, { siteId: holdId, prompt: `  ${QUESTION}  `, engines: ["chatgpt", "claude", "ai_mode"] });
    const pulls = await t.run(async (ctx) => await ctx.db.query("seoDataPulls").collect());
    // ChatGPT is read through its app and Google AI Mode through its page, each given the question as `keyword`.
    const asked = (json: string | undefined) => {
      const params = JSON.parse(json ?? "{}") as { user_prompt?: string; keyword?: string };
      return params.user_prompt ?? params.keyword;
    };
    expect(pulls.map((pull) => [pull.operationId, pull.status, pull.cycleId ?? null, pull.requestedBy, pull.websiteId, asked(pull.taskArgsJson)])).toEqual([
      ["ai_app_chatgpt", "PENDING", null, member, own, QUESTION],
      ["ai_citation_claude", "PENDING", null, member, own, QUESTION],
      ["ai_citation_ai_mode", "PENDING", null, member, own, QUESTION],
    ]);
    const runs = await t.run(async (ctx) => (await ctx.db.query("agentRuns").collect()).filter((run) => run.agentId === collector));
    expect(runs.map((run) => run.title)).toEqual(["Ask AI assistants — Period House Group"]);

    const rows = await as.query(api.generativeAsk.askedQuestions, { siteId: holdId });
    expect(rows).toEqual([expect.objectContaining({ askId, prompt: QUESTION, asked: 3, answered: 0, namedYou: 0, tracked: false })]);
  });

  test("asking the same words again the same day reuses the answers already bought", async () => {
    const { t, as, holdId } = await setUp();
    await as.mutation(api.generativeAsk.askQuestion, { siteId: holdId, prompt: QUESTION, engines: ["chatgpt"] });
    await as.mutation(api.generativeAsk.askQuestion, { siteId: holdId, prompt: QUESTION, engines: ["chatgpt"] });
    expect(await t.run(async (ctx) => (await ctx.db.query("seoDataPulls").collect()).length)).toBe(1);
    expect(await as.query(api.generativeAsk.askedQuestions, { siteId: holdId })).toHaveLength(2);
  });

  test("is refused while collection is switched off, with too few credits, for a read-only account and with nothing ticked", async () => {
    const off = await setUp({ switchedOn: false });
    await expect(off.as.mutation(api.generativeAsk.askQuestion, { siteId: off.holdId, prompt: QUESTION, engines: ["chatgpt"] })).rejects.toThrow(/regular checks are switched off/);
    expect((await off.as.query(api.generativeAsk.askSetup, { siteId: off.holdId })).switchedOn).toBe(false);

    const broke = await setUp({ planCredits: 9 });
    await expect(broke.as.mutation(api.generativeAsk.askQuestion, { siteId: broke.holdId, prompt: QUESTION, engines: ["chatgpt"] })).rejects.toThrow(/costs 10 credits and you have 9/);

    const { as, reading, holdId, t } = await setUp();
    await expect(reading.mutation(api.generativeAsk.askQuestion, { siteId: holdId, prompt: QUESTION, engines: ["chatgpt"] })).rejects.toThrow(/not ask or track/);
    await expect(as.mutation(api.generativeAsk.askQuestion, { siteId: holdId, prompt: QUESTION, engines: [] })).rejects.toThrow(/Tick an assistant/);
    await expect(as.mutation(api.generativeAsk.askQuestion, { siteId: holdId, prompt: "hi", engines: ["chatgpt"] })).rejects.toThrow(/the way a customer/);
    expect(await t.run(async (ctx) => (await ctx.db.query("seoDataPulls").collect()).length)).toBe(0);
  });

  test("another company can't ask for, list or open this website's questions", async () => {
    const { as, outsider, holdId, theirHold } = await setUp();
    const askId = await as.mutation(api.generativeAsk.askQuestion, { siteId: holdId, prompt: QUESTION, engines: ["chatgpt"] });
    await expect(outsider.mutation(api.generativeAsk.askQuestion, { siteId: holdId, prompt: QUESTION, engines: ["chatgpt"] })).rejects.toThrow(/not one your company holds/);
    await expect(outsider.query(api.generativeAsk.askedQuestions, { siteId: holdId })).rejects.toThrow(/not one your company holds/);
    // Its own website can't open this company's ask by its address.
    expect(await outsider.query(api.generativeAsk.askedQuestion, { siteId: theirHold, askId })).toBeNull();
  });
});

describe("A question you asked (A1)", () => {
  test("each answer fills its row as it's filed, who it named counted as on a question's page", async () => {
    const { t, as, holdId, own, rival } = await setUp();
    const askId = await as.mutation(api.generativeAsk.askQuestion, { siteId: holdId, prompt: QUESTION, engines: ["chatgpt", "claude", "perplexity"] });
    const pulls = await t.run(async (ctx) => await ctx.db.query("seoDataPulls").collect());
    const pullOf = (engine: string) => pulls.find((pull) => engineForOperationId(pull.operationId) === engine)!._id;

    await answered(t, pullOf("chatgpt"), [own, rival]);
    await answered(t, pullOf("claude"), [rival]);
    await t.run(async (ctx) => await ctx.db.patch(pullOf("perplexity"), { status: "FAILED" }));

    const asked = await as.query(api.generativeAsk.askedQuestion, { siteId: holdId, askId });
    expect(asked?.answers.map((answer) => [answer.engine, answer.state, answer.you, answer.rivals])).toEqual([
      ["chatgpt", "ANSWERED", true, [rival]],
      ["perplexity", "FAILED", false, []],
      ["claude", "ANSWERED", false, [rival]],
    ]);
    expect(asked).toMatchObject({ prompt: QUESTION, tracked: false });

    // A row opens as on a question's page; another ask's request can't be opened through this one.
    expect(await as.query(api.generativeAsk.askedAnswer, { siteId: holdId, askId, pullId: pullOf("chatgpt") })).toMatchObject({ stance: "NAMED", linked: [], app: null });
    const other = await as.mutation(api.generativeAsk.askQuestion, { siteId: holdId, prompt: "Who sells cheap brass door knobs in the UK?", engines: ["chatgpt"] });
    expect(await as.query(api.generativeAsk.askedAnswer, { siteId: holdId, askId: other, pullId: pullOf("chatgpt") })).toBeNull();

    expect((await as.query(api.generativeAsk.askedQuestions, { siteId: holdId })).find((row) => row.askId === askId)).toMatchObject({ asked: 2, answered: 2, namedYou: 1 });
  });
});

describe("Track this question, Tracked questions and Stop tracking (A1)", () => {
  test("tracks a question asked, with its assistants, within the website's limit, and stops tracking it", async () => {
    const { t, as, reading, holdId } = await setUp({ limit: 2 });
    const askId = await as.mutation(api.generativeAsk.askQuestion, { siteId: holdId, prompt: QUESTION, engines: ["chatgpt", "claude"] });
    await expect(reading.mutation(api.generativeAsk.trackAsked, { siteId: holdId, askId })).rejects.toThrow(/not ask or track/);

    await as.mutation(api.generativeAsk.trackAsked, { siteId: holdId, askId });
    // Twice is still once.
    await as.mutation(api.generativeAsk.trackAsked, { siteId: holdId, askId });
    const tracked = await as.query(api.generativeAsk.trackedQuestions, { siteId: holdId });
    // Google AI Mode counts on the list while the assistants' apps are read, as they are while Generative Search is on.
    expect(tracked.rows.map((row) => [row.prompt, row.engines])).toEqual([[TRACKED, ["chatgpt", "perplexity", "ai_mode"]], [QUESTION, ["chatgpt", "claude"]]]);
    expect(tracked).toMatchObject({ perAnswer: 1, limit: 2 });
    expect(await as.query(api.generativeAsk.askedQuestion, { siteId: holdId, askId })).toMatchObject({ tracked: true });

    // At the limit, another is refused in plain words.
    const more = await as.mutation(api.generativeAsk.askQuestion, { siteId: holdId, prompt: "Who sells cheap brass door knobs in the UK?", engines: ["chatgpt"] });
    await expect(as.mutation(api.generativeAsk.trackAsked, { siteId: holdId, askId: more })).rejects.toThrow(/You track 2 questions, the most you can/);

    await expect(reading.mutation(api.generativeAsk.stopTracking, { siteId: holdId, prompt: QUESTION })).rejects.toThrow(/not ask or track/);
    await as.mutation(api.generativeAsk.stopTracking, { siteId: holdId, prompt: QUESTION });
    expect((await as.query(api.generativeAsk.trackedQuestions, { siteId: holdId })).rows.map((row) => row.prompt)).toEqual([TRACKED]);
    const audit = await t.run(async (ctx) => (await ctx.db.query("auditLogs").collect()).map((row) => row.actionType));
    expect(audit).toEqual(expect.arrayContaining(["ASK_AI_ASSISTANTS", "ADD_WEBSITE_QUESTION", "REMOVE_WEBSITE_QUESTION"]));
  });

  test("another company can't track, list or stop this website's questions", async () => {
    const { as, outsider, holdId, theirHold } = await setUp();
    const askId = await as.mutation(api.generativeAsk.askQuestion, { siteId: holdId, prompt: QUESTION, engines: ["chatgpt"] });
    await expect(outsider.mutation(api.generativeAsk.trackAsked, { siteId: theirHold, askId })).rejects.toThrow(/isn't one asked for this website/);
    await expect(outsider.query(api.generativeAsk.trackedQuestions, { siteId: holdId })).rejects.toThrow(/not one your company holds/);
    await expect(outsider.mutation(api.generativeAsk.stopTracking, { siteId: holdId, prompt: TRACKED })).rejects.toThrow(/not one your company holds/);
    // Stopping a question on their own list that this company tracks touches nothing of this company's.
    await outsider.mutation(api.generativeAsk.stopTracking, { siteId: theirHold, prompt: TRACKED });
    expect((await as.query(api.generativeAsk.trackedQuestions, { siteId: holdId })).rows).toHaveLength(1);
  });
});

describe("What an ask costs (A6)", () => {
  /** Every line on the company's statement, as Usage reads it. */
  const lines = async (t: Harness) => await t.run(async (ctx) => (await ctx.db.query("creditCharges").collect())
    .filter((line) => line.kind === "aiQuestions")
    .map((line) => ({ entry: line.entry, units: line.units, out: line.creditsOut, in: line.creditsIn, detail: line.detail, section: line.section, how: line.how, runKey: line.runKey ?? null })));

  test("is one line on the statement for the whole question, at the question's own price, in Generative Search", async () => {
    const { t, as, holdId, own, member } = await setUp();
    const askId = await as.mutation(api.generativeAsk.askQuestion, { siteId: holdId, prompt: QUESTION, engines: ["chatgpt", "claude"] });
    const charges = await t.run(async (ctx) => (await ctx.db.query("creditCharges").collect()).filter((line) => line.kind === "aiQuestions"));
    expect(charges).toEqual([expect.objectContaining({
      entry: "charge", state: "charged", units: 1, creditsOut: 10, how: "byHand", userId: member, websiteId: own,
      detail: `“${QUESTION}”`, section: "generativeSearch", screen: "generativeSearch.ask", runKey: `ask:${askId}`,
      page: `/app/generative-search/${holdId}/ask/question?ask=${askId}`,
    })]);
    expect((await as.query(api.generativeAsk.askSetup, { siteId: holdId })).left).toBe(10_000 - 10);
    // Nothing else is charged for the answers: no AI answers line.
    expect(await t.run(async (ctx) => (await ctx.db.query("creditCharges").collect()).filter((line) => line.kind === "aiAnswers"))).toEqual([]);

    // Its requests only add what they cost: nothing is charged a second time when they're sent and answered.
    const pulls = await t.run(async (ctx) => await ctx.db.query("seoDataPulls").collect());
    expect(pulls.map((pull) => pull.askId)).toEqual([askId, askId]);
    await t.run(async (ctx) => {
      await creditPullSettled(ctx, pulls[0], "SUBMITTED", 0.0156);
      await creditPullSettled(ctx, pulls[0], "READY", 0);
    });
    expect(await lines(t)).toHaveLength(1);
    expect(await t.run(async (ctx) => (await ctx.db.query("creditCharges").collect()).find((line) => line.runKey === `ask:${askId}`)?.realCostUsd)).toBeCloseTo(0.0156);
  });

  test("one answer failing changes nothing, and a question none of whose answers came is given back whole", async () => {
    const { t, as, holdId } = await setUp();
    await as.mutation(api.generativeAsk.askQuestion, { siteId: holdId, prompt: QUESTION, engines: ["chatgpt", "claude"] });
    const pulls = await t.run(async (ctx) => await ctx.db.query("seoDataPulls").collect());
    const fail = async (at: number) => await t.run(async (ctx) => {
      const pull = (await ctx.db.get(pulls[at]._id))!;
      await ctx.db.patch(pull._id, { status: "FAILED" });
      await creditPullSettled(ctx, pull, "FAILED", 0);
    });

    await fail(0);
    expect(await lines(t)).toEqual([expect.objectContaining({ entry: "charge", units: 1, out: 10 })]);
    await fail(1);
    expect((await lines(t)).at(-1)).toMatchObject({ entry: "recount", units: 0, in: 10, detail: `“${QUESTION}”` });
    expect((await as.query(api.generativeAsk.askSetup, { siteId: holdId })).left).toBe(10_000);
  });

  test("asking the same words again the same day is charged again: it's the asking that's charged", async () => {
    const { t, as, holdId } = await setUp();
    await as.mutation(api.generativeAsk.askQuestion, { siteId: holdId, prompt: QUESTION, engines: ["chatgpt"] });
    await as.mutation(api.generativeAsk.askQuestion, { siteId: holdId, prompt: QUESTION, engines: ["chatgpt"] });
    expect((await lines(t)).map((line) => [line.entry, line.units])).toEqual([["charge", 1], ["charge", 1]]);
  });
});
