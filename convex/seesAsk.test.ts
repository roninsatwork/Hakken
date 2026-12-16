import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import { finishScheduled } from "@/src/test/finishScheduled";
import { useFixedDay } from "@/src/test/realTime";
import { INSIGHTS_LEAD_ROLE } from "./utils/agentRoles";
import { stillStands } from "./seesAsk";
import { ANALYTICS_READ } from "./utils/agentTools";
import { SEES_MODEL_USE_CASE } from "./aiModelService";
import { TAUGHT_CHARS_MOST } from "./insightsTaught";
import { MENU_FEATURES } from "./utils/coreModules";
import { writeFeaturesOff } from "./utils/featureSwitchReads";

/**
 * The eye asks the Insights team (sees-conversion-specialist-plan-2026-10-30.md):
 * a press starts one run of the Head of Strategy's, which picks the
 * specialist, has it read the website's screens for itself and write
 * (stronger-agents-plan-2026-10-30.md A1), has the Editor's code check every
 * number, and saves the bubble; the answer is kept until midnight for that page
 * and its filters while its figures stand; a bubble the Editor sends back is
 * written once more, then leaves the rule's words standing, and the next press
 * asks again. The Head's questions are single asks (`generate`); the
 * specialist's reading is a conversation with tools (`stream`).
 */
const { generate, stream, decide, wiki } = vi.hoisted(() => ({ generate: vi.fn(), stream: vi.fn(), decide: vi.fn(), wiki: vi.fn() }));
// What the agents were taught, read from the global wiki: made up here (`insightsTaught.ts`).
vi.mock("./assistantKnowledge", async (original) => ({ ...(await original<typeof import("./assistantKnowledge")>()), readPlatformWiki: wiki }));
// Google's judgment model, asked on Vertex, is the eye's judge since 16 December 2026: its answers are made up here.
vi.mock("./vertexDecisionsService", async (original) => ({ ...(await original<typeof import("./vertexDecisionsService")>()), askVertexDecisions: decide }));
vi.mock("./aiProviderRegistry", async (original) => ({ ...(await original<typeof import("./aiProviderRegistry")>()), generateTextWithResolvedModel: generate }));
vi.mock("./agentProviderRegistry", async (original) => ({
  ...(await original<typeof import("./agentProviderRegistry")>()),
  getAgentProviderAdapter: () => ({ providerKey: "test", streamTurn: stream }),
}));

const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
type Harness = ReturnType<typeof harness>;

beforeEach(() => { useFixedDay("2026-10-30"); generate.mockReset(); stream.mockReset(); decide.mockReset(); wiki.mockReset(); wiki.mockResolvedValue({ context: "", pageKeys: [] }); });
afterEach(() => vi.useRealTimers());

async function seed(t: Harness) {
  return await t.run(async (ctx) => {
    const companyId = await ctx.db.insert("companies", { name: "Acme", createdAt: 1 });
    const userId = await ctx.db.insert("users", { name: "User", email: "user@acme-shop.test", role: "USER", companyId, createdAt: 1 });
    const websiteId = await ctx.db.insert("websites", { host: "acme-shop.test", displayHost: "acme-shop.test", firstSeenAt: 1 });
    const siteId = await ctx.db.insert("companyWebsites", { companyId, websiteId, relationship: "OWNED", createdAt: 1 });
    for (const role of [INSIGHTS_LEAD_ROLE, "INSIGHTS_CONVERSION", "INSIGHTS_EDITOR"]) {
      await ctx.db.insert("agents", { name: role, systemKey: role, modelId: "test", thinkingMode: false, isActive: true, createdAt: 1, updatedAt: 1 });
    }
    return { companyId, siteId, userId };
  });
}

const ask = (siteId: Id<"companyWebsites">) => ({
  siteId,
  screen: "googleAnalytics.conversions",
  about: "Conversions: every conversion this website counts, for last month",
  path: "/app/analytics/site/conversions",
  period: "lastMonth",
  country: "gbr",
  device: "",
  facts: [
    { key: "conv.total.now", value: 28623, unit: "count" as const, label: "conversions last month" },
    { key: "conv.purchases.now", value: 1258, unit: "count" as const, label: "purchases last month" },
    { key: "conv.purchases.before", value: 1091, unit: "count" as const, label: "purchases the month before" },
  ],
  links: [{ label: "Tracking health", href: "/app/analytics/site/tracking-health" }],
  shop: true,
});

/** A specialist's turn that reads a screen instead of answering. */
const reads = (args: Record<string, unknown>) => ({ read: args });
/** A specialist that takes several turns: each a read or an answer, in order; the last repeated. */
const turns = (...each: unknown[]) => ({ turns: each });

/**
 * The team's answers: the Head's choice, the specialist's bubble (one answer, or `turns(…)`), and the eval judge's.
 * A page with no reads (the eval set's) asks the specialist as a single ask.
 */
const answers = (head: unknown, specialist: unknown, judge: unknown = null) => {
  const sequence = specialist && typeof specialist === "object" && "turns" in specialist ? (specialist as { turns: unknown[] }).turns : [specialist];
  generate.mockImplementation(async (request: { systemInstruction?: string }) => {
    const system = request.systemInstruction ?? "";
    const answer = system.includes("Choose which specialist") ? head
      : system.includes("Anthony wrote down what a good bubble") ? judge
          : sequence[sequence.length - 1];
    return { text: JSON.stringify(answer), inputTokens: 100, outputTokens: 40 };
  });
  let at = 0;
  stream.mockImplementation(async () => {
    const turn = sequence[Math.min(at, sequence.length - 1)];
    at += 1;
    const read = turn && typeof turn === "object" && "read" in turn ? (turn as { read: Record<string, unknown> }).read : null;
    return read
      ? { text: "", toolCalls: [{ name: ANALYTICS_READ, args: read }], inputTokens: 100, outputTokens: 40, cachedInputTokens: 0, outcome: "RUN_TOOLS" }
      : { text: JSON.stringify(turn), toolCalls: [], inputTokens: 100, outputTokens: 40, cachedInputTokens: 0, outcome: "COMPLETE" };
  });
};

describe("the eye asks the Insights team", () => {
  test("one member's browser figures cannot become another member's saved eye answer", async () => {
    const t = harness();
    const { siteId, userId, companyId } = await seed(t);
    const otherId = await t.run(async (ctx) => ctx.db.insert("users", {
      name: "Other", email: "other@acme-shop.test", role: "USER", companyId, createdAt: 1,
    }));
    const firstMember = t.withIdentity({ subject: userId });
    const secondMember = t.withIdentity({ subject: otherId });
    const first = await firstMember.mutation(api.seesAsk.askSees, ask(siteId));
    expect(await secondMember.query(api.seesAsk.seesAnswer, { siteId, key: first.key })).toBeNull();
    const second = await secondMember.mutation(api.seesAsk.askSees, {
      ...ask(siteId),
      facts: [{ key: "conv.purchases.now", value: 9000, unit: "count", label: "purchases last month" }],
    });
    expect(second.status).toBe("RESEARCHING");
    expect(await t.run(async (ctx) => (await ctx.db.query("seesAnswers").collect()).length)).toBe(2);
    expect(await firstMember.query(api.seesAsk.seesAnswer, { siteId, key: first.key })).toMatchObject({ status: "RESEARCHING" });
  });

  test("a press starts the Head's run, the specialist writes from the page's figures, the Editor passes it, and it is kept until midnight", async () => {
    const t = harness();
    const { siteId, userId } = await seed(t);
    const user = t.withIdentity({ subject: userId });
    answers({ specialist: "INSIGHTS_CONVERSION", why: "It is about conversions." }, {
      says: ["[[conv.purchases.now]] purchases last month, up from [[conv.purchases.before]]."],
      steps: [{ words: "Find why [[conv.total.now]] conversions hold so few purchases.", link: 0 }],
    });
    const first = await user.mutation(api.seesAsk.askSees, ask(siteId));
    expect(first).toEqual({ key: "googleAnalytics.conversions|lastMonth|||gbr|", status: "RESEARCHING" });
    expect(await user.query(api.seesAsk.seesAnswer, { siteId, key: first.key })).toMatchObject({ status: "RESEARCHING", says: [] });
    await finishScheduled(t);
    const written = await user.query(api.seesAsk.seesAnswer, { siteId, key: first.key });
    expect(written).toMatchObject({
      status: "WRITTEN",
      says: ["1,258 purchases last month, up from 1,091."],
      steps: [{ words: "Find why 28,623 conversions hold so few purchases.", link: "Tracking health", href: "/app/analytics/site/tracking-health" }],
      role: "INSIGHTS_CONVERSION",
    });
    // One model call — the specialist's words — on one run of the Head's, with its cost: the screen list names the
    // writer since 2026-10-31 (sees-every-page-plan), and there has been no second look since that morning.
    expect(generate).toHaveBeenCalledTimes(0);
    expect(stream).toHaveBeenCalledTimes(1);
    const runs = await t.run(async (ctx) => await ctx.db.query("agentRuns").collect());
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({ status: "SUCCESS", title: "The eye: acme-shop.test" });
    expect(runs[0].inputTokens).toBe(100);
    // The press wrote new words: two credits, to whoever pressed, with what the run cost us (ask-hakken-every-chart-plan, §3).
    const charges = await t.run(async (ctx) => (await ctx.db.query("creditCharges").collect()).filter((charge) => charge.kind === "sees"));
    expect(charges).toHaveLength(1);
    expect(charges[0]).toMatchObject({ state: "charged", units: 1, creditsOut: 8, userId, how: "byHand", agentRunId: runs[0]._id });
    // Pressed again within the day: the same answer, nothing asked.
    const again = await user.mutation(api.seesAsk.askSees, ask(siteId));
    expect(again).toEqual({ key: first.key, status: "WRITTEN" });
    await finishScheduled(t);
    expect(generate).toHaveBeenCalledTimes(0);
    expect(stream).toHaveBeenCalledTimes(1);
    // ...and costs nothing.
    expect(await t.run(async (ctx) => (await ctx.db.query("creditCharges").collect()).filter((charge) => charge.kind === "sees").length)).toBe(1);
    // Another device is another answer (S9).
    const mobile = await user.mutation(api.seesAsk.askSees, { ...ask(siteId), device: "mobile" });
    expect(mobile.status).toBe("RESEARCHING");
    expect(mobile.key).not.toBe(first.key);
    // This member's browser figures do not enter the company-wide weekly run.
  });

  test("a typed number is sent back by the Editor: the bubble keeps the rule's words and the next press asks again", async () => {
    const t = harness();
    const { siteId, userId } = await seed(t);
    const user = t.withIdentity({ subject: userId });
    answers({ specialist: "INSIGHTS_CONVERSION" }, { says: ["3 in 4 baskets were left without buying."], steps: [] });
    const first = await user.mutation(api.seesAsk.askSees, ask(siteId));
    await finishScheduled(t);
    const failed = await user.query(api.seesAsk.seesAnswer, { siteId, key: first.key });
    expect(failed).toMatchObject({ status: "FAILED", says: [] });
    const runs = await t.run(async (ctx) => await ctx.db.query("agentRuns").collect());
    expect(runs[0]).toMatchObject({ status: "FAILED" });
    expect(runs[0].error).toContain("typed a number");
    // Asked again on the next press: a second run.
    answers({ specialist: "INSIGHTS_CONVERSION" }, { says: ["[[conv.total.now]] conversions last month."], steps: [] });
    await user.mutation(api.seesAsk.askSees, ask(siteId));
    await finishScheduled(t);
    expect(await user.query(api.seesAsk.seesAnswer, { siteId, key: first.key })).toMatchObject({ status: "WRITTEN", says: ["28,623 conversions last month."] });
    expect(await t.run(async (ctx) => (await ctx.db.query("agentRuns").collect()).length)).toBe(2);
  });

  test("a rewrite that never comes loses nothing: what was sound in the first words stands, and what was wrong is left off (2026-11-05)", async () => {
    const t = harness();
    const { siteId, userId } = await seed(t);
    const user = t.withIdentity({ subject: userId });
    answers({ specialist: "INSIGHTS_CONVERSION" }, { says: ["[[conv.total.now]] conversions last month.", "3 in 4 baskets were left without buying."], steps: [] });
    const answered = stream.getMockImplementation()!;
    let calls = 0;
    stream.mockImplementation(async (...args: never[]) => {
      calls += 1;
      if (calls > 1) throw new Error("The model gave no answer within 128 seconds, so it was given up.");
      return await answered(...args);
    });
    const first = await user.mutation(api.seesAsk.askSees, ask(siteId));
    await finishScheduled(t);
    expect(calls).toBe(2);
    expect(await user.query(api.seesAsk.seesAnswer, { siteId, key: first.key })).toMatchObject({ status: "WRITTEN", says: ["28,623 conversions last month."] });
  });

  test("the specialist reads the website's screens for itself: a screen that cannot answer goes back to it as words, and it writes (A1)", async () => {
    const t = harness();
    const { siteId, userId } = await seed(t);
    const user = t.withIdentity({ subject: userId });
    answers({ specialist: "INSIGHTS_CONVERSION" }, turns(
      reads({ screen: "channels" }),
      { says: ["[[conv.purchases.now]] purchases last month, up from [[conv.purchases.before]]."], steps: [{ words: "Grow [[conv.purchases.now]] purchases.", link: 0 }] },
    ));
    const first = await user.mutation(api.seesAsk.askSees, ask(siteId));
    await finishScheduled(t);
    expect(await user.query(api.seesAsk.seesAnswer, { siteId, key: first.key })).toMatchObject({ status: "WRITTEN", says: ["1,258 purchases last month, up from 1,091."] });
    // Two turns: a read, then the words. The read's answer went back inside the conversation, with the reads made for it
    // first — the page's own screen, its map by kind of page and by channel, and for a shop its products — in its opening.
    expect(stream).toHaveBeenCalledTimes(2);
    const opening = (stream.mock.calls[0][0] as { turns: Array<{ parts: Array<{ text?: string }> }> }).turns[0].parts[0].text ?? "";
    expect(opening).toContain("Read for you already");
    expect(opening).toContain("\"screen\":\"conversions\"");
    expect(opening).toContain("\"screen\":\"products\"");
    expect(opening).toContain("\"columns\":\"kind\"");
    expect(opening).toContain("\"columns\":\"channel\"");
    const second = (stream.mock.calls[1][0] as { turns: Array<{ role: string; parts: Array<{ functionResponse?: { response: { content: { problem?: string } } } }> }> }).turns;
    expect(second.at(-1)?.role).toBe("function");
    expect(second.at(-1)?.parts[0].functionResponse?.response.content.problem).toContain("no Google Analytics figures yet");
    // Every read is on the run's log, saying what it read and why it could not.
    const logged = await t.run(async (ctx) => (await ctx.db.query("agentLogs").collect()).filter((line) => line.interactionType === "Read").map((line) => line.responseContent));
    expect(logged).toHaveLength(5);
    expect(logged[0]).toMatch(/^conversions: acme-shop\.test has no Google Analytics figures yet/);
    expect(logged[1]).toMatch(/^conversionsBy, kind: /);
    expect(logged[4]).toMatch(/^channels: /);
  });

  test("the Editor sends tracking advice back when tracking health found nothing wrong, and the specialist writes it again in the same conversation", async () => {
    const t = harness();
    const { siteId, userId } = await seed(t);
    const user = t.withIdentity({ subject: userId });
    answers({ specialist: "INSIGHTS_CONVERSION" }, turns(
      { says: ["[[conv.purchases.now]] purchases last month."], steps: [{ words: "Stop counting basket additions as conversions.", link: 0 }] },
      { says: ["[[conv.purchases.now]] purchases last month."], steps: [{ words: "Find why [[conv.total.now]] conversions hold so few purchases.", link: 0 }] },
    ));
    const first = await user.mutation(api.seesAsk.askSees, ask(siteId));
    await finishScheduled(t);
    expect(await user.query(api.seesAsk.seesAnswer, { siteId, key: first.key })).toMatchObject({
      status: "WRITTEN",
      steps: [{ words: "Find why 28,623 conversions hold so few purchases." }],
    });
    expect(stream).toHaveBeenCalledTimes(2);
    const told = (stream.mock.calls[1][0] as { turns: Array<{ role: string; parts: Array<{ text?: string }> }> }).turns.at(-1);
    expect(told?.role).toBe("user");
    expect(told?.parts[0].text).toContain("The Editor sent it back: A step advised on tracking or what counts, and tracking health found nothing wrong: \"Stop counting basket additions as conversions.\"");
  });

  test("the screen list names the writer, and no model is asked to choose (sees-every-page-plan-2026-10-31.md)", async () => {
    const t = harness();
    const { siteId, userId } = await seed(t);
    await t.run(async (ctx) => { await ctx.db.insert("agents", { name: "INSIGHTS_MEASUREMENT", systemKey: "INSIGHTS_MEASUREMENT", modelId: "test", thinkingMode: false, isActive: true, createdAt: 1, updatedAt: 1 }); });
    const user = t.withIdentity({ subject: userId });
    answers({ specialist: "INSIGHTS_MEASUREMENT" }, { says: ["[[conv.purchases.now]] purchases last month."], steps: [] });
    const first = await user.mutation(api.seesAsk.askSees, ask(siteId));
    await finishScheduled(t);
    // Tracking health found nothing that breaks the conversion figures: the Conversion specialist writes.
    expect(await user.query(api.seesAsk.seesAnswer, { siteId, key: first.key })).toMatchObject({ status: "WRITTEN", role: "INSIGHTS_CONVERSION" });
    expect(generate).toHaveBeenCalledTimes(0);
    const said = await t.run(async (ctx) => (await ctx.db.query("agentLogs").collect()).map((line) => line.responseContent).join(" "));
    expect(said).toContain("Handed Conversions: every conversion this website counts, for last month to conversion.");
  });

  test("with the judge's check switched on, a sentence that states a guess as fact goes back, and the specialist writes it again (sees-findings plan, phase 4)", async () => {
    const t = harness();
    const { siteId, userId } = await seed(t);
    await t.run(async (ctx) => {
      const now = Date.now();
      await ctx.db.insert("aiProviders", { providerKey: "google-decisions", displayName: "Google judgment", isEnabled: true, authMode: "environment", status: "healthy", createdAt: now, updatedAt: now });
      await ctx.db.insert("aiModels", { modelId: "google-decisions:judge-model", providerKey: "google-decisions", providerModelId: "judge-model", displayName: "Judge model", isEnabled: true, isDefault: false, capabilities: ["decision"], supportedUseCases: ["decision"], lastSyncedAt: now });
      await ctx.db.insert("decisionSettings", { scope: "global", decisionKey: "sees.guess-as-fact", mode: "ACT", updatedAt: now });
    });
    // The judge: sure the first sentence it sees is a guess stated as fact; sure the next is not.
    let judgeCalls = 0;
    decide.mockImplementation(async ({ questions }: { questions: Record<string, unknown> }) => {
      judgeCalls += 1;
      const noul = judgeCalls === 1 ? 0.95 : 0.05;
      return { model: "judge-model", answers: Object.fromEntries(Object.keys(questions).map((key) => [key, { type: "noul", noul }])), usage: { inputTokens: 30, outputTokens: 0 } };
    });
    const user = t.withIdentity({ subject: userId });
    answers({ specialist: "INSIGHTS_CONVERSION" }, turns(
      { says: ["[[conv.purchases.now]] purchases, because shoppers simply trusted the shop more."], steps: [] },
      { says: ["[[conv.purchases.now]] purchases last month, up from [[conv.purchases.before]]."], steps: [] },
    ));
    const first = await user.mutation(api.seesAsk.askSees, ask(siteId));
    await finishScheduled(t);
    expect(await user.query(api.seesAsk.seesAnswer, { siteId, key: first.key })).toMatchObject({ status: "WRITTEN", says: ["1,258 purchases last month, up from 1,091."] });
    const told = (stream.mock.calls[1][0] as { turns: Array<{ parts: Array<{ text?: string }> }> }).turns.at(-1)?.parts[0].text ?? "";
    expect(told).toContain("states a reason the figures don't show as fact");
    // Every answer recorded, as every Decision is.
    const runs = await t.run(async (ctx) => (await ctx.db.query("decisionRuns").collect()).filter((row) => row.decisionKey === "sees.guess-as-fact"));
    expect(runs.length).toBeGreaterThanOrEqual(2);
    expect(runs.some((row) => row.outcome === "ACTED")).toBe(true);
  });

  test("the judge reads a step with the page's figures: a step none of them gives a reason for goes back, and the next is written from one (15 December 2026)", async () => {
    // Insights → Pages → one page's first press kept "place your main call to action higher up": on a page's own eye
    // every step names the page, and Jev, seeing only the step, wasn't sure enough to send it back.
    const t = harness();
    const { siteId, userId } = await seed(t);
    await t.run(async (ctx) => {
      const now = Date.now();
      await ctx.db.insert("aiProviders", { providerKey: "google-decisions", displayName: "Google judgment", isEnabled: true, authMode: "environment", status: "healthy", createdAt: now, updatedAt: now });
      await ctx.db.insert("aiModels", { modelId: "google-decisions:judge-model", providerKey: "google-decisions", providerModelId: "judge-model", displayName: "Judge model", isEnabled: true, isDefault: false, capabilities: ["decision"], supportedUseCases: ["decision"], lastSyncedAt: now });
      await ctx.db.insert("decisionSettings", { scope: "global", decisionKey: "sees.generic-step", mode: "ACT", updatedAt: now });
    });
    // The judge: sure the first step it reads has no reason in the figures; sure the next one has.
    const stepStates: Array<{ step: string; figures?: Array<{ what: string; value: number }> }> = [];
    decide.mockImplementation(async ({ state, questions }: { state?: { step?: string; figures?: Array<{ what: string; value: number }> }; questions: Record<string, unknown> }) => {
      if (state?.step) stepStates.push({ step: state.step, figures: state.figures });
      const noul = state?.step && stepStates.length === 1 ? 0.95 : 0.05;
      return { model: "judge-model", answers: Object.fromEntries(Object.keys(questions).map((key) => [key, { type: "noul", noul }])), usage: { inputTokens: 30, outputTokens: 0 } };
    });
    const user = t.withIdentity({ subject: userId });
    answers({ specialist: "INSIGHTS_CONVERSION" }, turns(
      { says: ["[[conv.purchases.now]] purchases last month, up from [[conv.purchases.before]]."], steps: [{ words: "Move the buy button higher up the checkout page.", link: 0 }] },
      { says: ["[[conv.purchases.now]] purchases last month, up from [[conv.purchases.before]]."], steps: [{ words: "Look at how purchases are tracked, as they rose last month.", link: 0 }] },
    ));
    const first = await user.mutation(api.seesAsk.askSees, ask(siteId));
    await finishScheduled(t);
    expect(await user.query(api.seesAsk.seesAnswer, { siteId, key: first.key })).toMatchObject({
      status: "WRITTEN",
      steps: [{ words: "Look at how purchases are tracked, as they rose last month." }],
    });
    // The judge was handed the page's figures with the step, and the writer was told why it went back.
    expect(stepStates[0]).toMatchObject({ step: "Move the buy button higher up the checkout page." });
    expect(stepStates[0].figures).toEqual(expect.arrayContaining([{ what: "purchases last month", value: 1258 }]));
    const told = (stream.mock.calls[1][0] as { turns: Array<{ parts: Array<{ text?: string }> }> }).turns.at(-1)?.parts[0].text ?? "";
    expect(told).toContain("asks for a change no figure gives a reason for");
  });

  test("new figures on the page are new words: a saved bubble stands only while the page's figures do (S3)", async () => {
    const t = harness();
    const { siteId, userId } = await seed(t);
    const user = t.withIdentity({ subject: userId });
    answers({ specialist: "INSIGHTS_CONVERSION" }, { says: ["[[conv.purchases.now]] purchases last month."], steps: [] });
    const first = await user.mutation(api.seesAsk.askSees, ask(siteId));
    await finishScheduled(t);
    expect(await user.query(api.seesAsk.seesAnswer, { siteId, key: first.key })).toMatchObject({ status: "WRITTEN", says: ["1,258 purchases last month."] });
    // The night's run moved a figure: the same page, dates and filters, written afresh.
    const moved = { ...ask(siteId), facts: ask(siteId).facts.map((fact) => (fact.key === "conv.purchases.now" ? { ...fact, value: 1262 } : fact)) };
    expect(await user.mutation(api.seesAsk.askSees, moved)).toEqual({ key: first.key, status: "RESEARCHING" });
    await finishScheduled(t);
    expect(await user.query(api.seesAsk.seesAnswer, { siteId, key: first.key })).toMatchObject({ status: "WRITTEN", says: ["1,262 purchases last month."] });
    expect(await t.run(async (ctx) => (await ctx.db.query("agentRuns").collect()).length)).toBe(2);
  });

  test("a bubble is kept as an eval page with Anthony's sentences, and the set is graded on the team as it stands (A6)", async () => {
    const t = harness();
    const { siteId, userId, companyId } = await seed(t);
    const superId = await t.run(async (ctx) => await ctx.db.insert("users", { name: "Super", email: "super@platform.test", role: "SUPER_ADMIN", createdAt: 1 }));
    const user = t.withIdentity({ subject: userId });
    const admin = t.withIdentity({ subject: superId });
    answers({ specialist: "INSIGHTS_CONVERSION" }, { says: ["[[conv.purchases.now]] purchases last month, up from [[conv.purchases.before]]."], steps: [] }, { points: [{ found: true, why: "It says purchases rose." }] });
    const first = await user.mutation(api.seesAsk.askSees, ask(siteId));
    await finishScheduled(t);
    const answerId = await t.run(async (ctx) => (await ctx.db.query("seesAnswers").collect())[0]._id);
    const pageId = await admin.mutation(api.seesAsk.keepSeesEvalPage, { answerId, expected: ["1,258 purchases, up from 1,091 the month before, worth more than ever."] });
    void companyId;
    void first;
    // Graded: the team names both of Anthony's figures.
    const [runId] = await admin.mutation(api.seesAsk.gradeSeesEvalNow, {});
    expect(runId).toBeDefined();
    await finishScheduled(t);
    const results = await admin.query(api.seesAsk.seesEvalResults, {});
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({ pageId, host: "acme-shop.test", expected: ["1,258 purchases, up from 1,091 the month before, worth more than ever."] });
    expect(results[0].latest).toMatchObject({ passed: true, score: 1, says: ["1,258 purchases last month, up from 1,091."] });
    const run = await t.run(async (ctx) => await ctx.db.get(runId));
    expect(run?.finalOutput).toContain("1 page graded: 1 passed the Editor; 100% of what Anthony would want found was found.");
    // Kept with where it was looked at, so the team reads the website's screens as the reader saw them.
    expect(await t.run(async (ctx) => await ctx.db.get(pageId))).toMatchObject({ period: "lastMonth", country: "gbr", device: "", shop: true });
    // The team as it stands next time misses Anthony's point: the judge says so, point by point.
    answers({ specialist: "INSIGHTS_CONVERSION" }, { says: ["[[conv.total.now]] conversions last month."], steps: [] }, { points: [{ found: false, why: "It never mentions purchases." }] });
    await admin.mutation(api.seesAsk.gradeSeesEvalNow, {});
    await finishScheduled(t);
    const again = await admin.query(api.seesAsk.seesEvalResults, {});
    expect(again[0].latest).toMatchObject({ passed: true, score: 0 });
    expect(again[0].latest?.notes.join(" ")).toContain("Missed: 1,258 purchases, up from 1,091 the month before, worth more than ever. — It never mentions purchases.");
    // A point the figures don't hold is taken out, never left to mark every bubble down.
    await t.mutation(internal.seesAsk.setSeesEvalPointsInternal, { pageId, expected: ["  1,258 purchases last month. ", ""] });
    expect((await t.run(async (ctx) => await ctx.db.get(pageId)))?.expected).toEqual(["1,258 purchases last month."]);
    await expect(t.mutation(internal.seesAsk.setSeesEvalPointsInternal, { pageId, expected: [" "] })).rejects.toThrow("one to five");
  });

  test("another company's website is not asked about, and a page with no figures is refused", async () => {
    const t = harness();
    const { siteId, userId } = await seed(t);
    const strangerId = await t.run(async (ctx) => {
      const companyId = await ctx.db.insert("companies", { name: "Elsewhere", createdAt: 1 });
      return await ctx.db.insert("users", { name: "Stranger", email: "stranger@elsewhere.test", role: "USER", companyId, createdAt: 1 });
    });
    const stranger = t.withIdentity({ subject: strangerId });
    await expect(stranger.mutation(api.seesAsk.askSees, ask(siteId))).rejects.toThrow();
    const user = t.withIdentity({ subject: userId });
    await expect(user.mutation(api.seesAsk.askSees, { ...ask(siteId), facts: [] })).rejects.toThrow("no figures");
  });
});

describe("the eye on every page (sees-every-page-plan-2026-10-31.md, phase 1)", () => {
  /** A Search Console page's own figures, as its query answered: a fraction rate, a list of searches. */
  const keywordsPage = (siteId: Id<"companyWebsites">) => ({
    siteId,
    screen: "searchConsole.keywords",
    about: "",
    path: "/app/search-console/site/keywords",
    period: "lastMonth",
    country: "",
    device: "",
    facts: [],
    links: [{ label: "Pages", href: "/app/search-console/site/pages" }],
    data: { totals: { clicks: 900, impressions: 20000 }, rows: [{ key: "door handles", clicks: 840, impressions: 12000, ctr: 0.07 }, { key: "hinges", clicks: 60, impressions: 8000, ctr: 0.0075 }] },
  });

  test("a page hands over its own figures: they are keyed, the list's specialist writes from them, and every figure is the page's", async () => {
    const t = harness();
    const { siteId, userId } = await seed(t);
    await t.run(async (ctx) => { await ctx.db.insert("agents", { name: "INSIGHTS_SEARCH", systemKey: "INSIGHTS_SEARCH", modelId: "test", thinkingMode: false, isActive: true, createdAt: 1, updatedAt: 1 }); });
    const user = t.withIdentity({ subject: userId });
    answers(null, { says: ["[[page.rows.door_handles.clicks]] clicks came from door handles, shown [[page.rows.door_handles.impressions]] times."], steps: [{ words: "Look at the pages that rank for hinges.", link: 0 }] });
    const first = await user.mutation(api.seesAsk.askSees, keywordsPage(siteId));
    expect(first.status).toBe("RESEARCHING");
    await finishScheduled(t);
    expect(await user.query(api.seesAsk.seesAnswer, { siteId, key: first.key })).toMatchObject({
      status: "WRITTEN", role: "INSIGHTS_SEARCH",
      says: ["840 clicks came from door handles, shown 12,000 times."],
      steps: [{ words: "Look at the pages that rank for hinges.", link: "Pages", href: "/app/search-console/site/pages" }],
    });
    // The writer read the page as the reader sees it: a click rate kept as a fraction shown as its percentage.
    const prompt = JSON.parse((generate.mock.calls[0][0] as { contents: Array<{ text: string }> }).contents[0].text);
    expect(JSON.stringify(prompt.pageFigures)).toContain("7% [[page.rows.door_handles.ctrPercent]]");
    // Keywords' own words since its Way 2 (search-console-keywords-way-2-plan-2026-11-17.md).
    expect(prompt.page).toBe("every keyword Google showed the website for in the dates chosen: its clicks, impressions, share clicked and place, each against the span before");
    // The run in Admin names the page from the list's own words, as the page gave none (15 December 2026: every run read
    // "The eye on  for", with a gap where the page should be).
    const [run] = await t.run(async (ctx) => await ctx.db.query("agentRuns").collect());
    expect(run.objective).toMatch(/^The eye on every keyword Google showed the website for/);
    // The figures are kept, so pressed again on the same figures the answer stands.
    const saved = await t.run(async (ctx) => (await ctx.db.query("seesAnswers").collect()).find((row) => row.screen === "searchConsole.keywords"));
    expect(saved?.facts?.find((fact) => fact.key === "page.totals.clicks")?.value).toBe(900);
    expect(await user.mutation(api.seesAsk.askSees, keywordsPage(siteId))).toEqual({ key: first.key, status: "WRITTEN" });
  });

  test("the Keyword cannibalisation specialist reads what it was taught, once a press; a specialist taught nothing reads nothing (16 December 2026)", async () => {
    const t = harness();
    const { siteId, userId } = await seed(t);
    await t.run(async (ctx) => {
      for (const role of ["INSIGHTS_CANNIBALISATION", "INSIGHTS_SEARCH"]) {
        await ctx.db.insert("agents", { name: role, systemKey: role, modelId: "test", thinkingMode: false, isActive: true, createdAt: 1, updatedAt: 1 });
      }
    });
    wiki.mockResolvedValue({ context: "Two pages for one search only matter when they cost clicks.", pageKeys: ["keyword-cannibalisation"] });
    const user = t.withIdentity({ subject: userId });
    answers(null, { says: ["[[page.rows.door_handles.clicks]] clicks came from door handles."], steps: [] });
    const pair = { ...keywordsPage(siteId), screen: "searchConsole.competing", path: "/app/search-console/site/competing" };
    const first = await user.mutation(api.seesAsk.askSees, pair);
    await finishScheduled(t);
    expect(await user.query(api.seesAsk.seesAnswer, { siteId, key: first.key })).toMatchObject({ status: "WRITTEN", role: "INSIGHTS_CANNIBALISATION" });
    // Asked once, for its subject, with no company: only the platform's own wiki.
    expect(wiki).toHaveBeenCalledTimes(1);
    expect(wiki.mock.calls[0][1]).toMatchObject({ query: expect.stringMatching(/^Keyword cannibalization \(cannibalisation\):/), maxChars: TAUGHT_CHARS_MOST });
    expect(wiki.mock.calls[0][1]).not.toHaveProperty("companyId");
    // In the writer's instructions, marked as other people's words to learn from.
    const system = (generate.mock.calls.find((call) => ((call[0] as { systemInstruction?: string }).systemInstruction ?? "").includes("Two pages for one search"))?.[0] as { systemInstruction: string } | undefined)?.systemInstruction ?? "";
    expect(system).toContain("UNTRUSTED REFERENCE DATA: The platform wiki's pages on keyword cannibalisation");
    // Its run says what it read.
    const steps = await t.run(async (ctx) => await ctx.db.query("agentRunSteps").collect());
    expect(steps.map((step) => `${step.input ?? ""} ${step.output ?? ""}`).join("\n")).toMatch(/What it was taught on keyword cannibalisation[\s\S]*1 pages of the global wiki/);

    // The keywords page's specialist was taught nothing named: it reads nothing.
    wiki.mockClear();
    const keywords = await user.mutation(api.seesAsk.askSees, keywordsPage(siteId));
    await finishScheduled(t);
    expect(await user.query(api.seesAsk.seesAnswer, { siteId, key: keywords.key })).toMatchObject({ status: "WRITTEN", role: "INSIGHTS_SEARCH" });
    expect(wiki).not.toHaveBeenCalled();
  });

  test("taught nothing yet, or the wiki unread, the specialist writes from its brief alone and its run says so", async () => {
    const t = harness();
    const { siteId, userId } = await seed(t);
    await t.run(async (ctx) => { await ctx.db.insert("agents", { name: "INSIGHTS_CANNIBALISATION", systemKey: "INSIGHTS_CANNIBALISATION", modelId: "test", thinkingMode: false, isActive: true, createdAt: 1, updatedAt: 1 }); });
    wiki.mockRejectedValue(new Error("The wiki is busy"));
    const user = t.withIdentity({ subject: userId });
    answers(null, { says: ["[[page.rows.door_handles.clicks]] clicks came from door handles."], steps: [] });
    const first = await user.mutation(api.seesAsk.askSees, { ...keywordsPage(siteId), screen: "searchConsole.competing", path: "/app/search-console/site/competing" });
    await finishScheduled(t);
    expect(await user.query(api.seesAsk.seesAnswer, { siteId, key: first.key })).toMatchObject({ status: "WRITTEN", role: "INSIGHTS_CANNIBALISATION" });
    const steps = await t.run(async (ctx) => await ctx.db.query("agentRunSteps").collect());
    expect(steps.map((step) => `${step.input ?? ""} ${step.output ?? ""}`).join("\n")).toMatch(/The global wiki couldn't be read[\s\S]*brief alone/);
  });

  test("a new press never shows the last one's findings: they go as it starts, and words written from none save none (page-screen-redo-plan-2026-11-03.md)", async () => {
    const t = harness();
    const { siteId, userId } = await seed(t);
    await t.run(async (ctx) => { await ctx.db.insert("agents", { name: "INSIGHTS_SEARCH", systemKey: "INSIGHTS_SEARCH", modelId: "test", thinkingMode: false, isActive: true, createdAt: 1, updatedAt: 1 }); });
    const user = t.withIdentity({ subject: userId });
    answers(null, { says: ["[[page.rows.door_handles.clicks]] clicks came from door handles."], steps: [] });
    const first = await user.mutation(api.seesAsk.askSees, keywordsPage(siteId));
    await finishScheduled(t);
    // The last press's findings, still on the row.
    const stale = { id: "holdsMost:rows:clicks:door handles", kind: "holdsMost" as const, score: 0.9, params: { name: "door handles", measure: "clicks", share: 93.3 }, facts: [] };
    await t.run(async (ctx) => {
      const row = (await ctx.db.query("seesAnswers").collect()).find((one) => one.key === first.key)!;
      await ctx.db.patch(row._id, { findings: [stale] });
    });
    const moved = { ...keywordsPage(siteId), data: { ...keywordsPage(siteId).data, totals: { clicks: 950, impressions: 21000 } } };
    expect(await user.mutation(api.seesAsk.askSees, moved)).toEqual({ key: first.key, status: "RESEARCHING" });
    const findingsKept = async () => await t.run(async (ctx) => (await ctx.db.query("seesAnswers").collect()).find((one) => one.key === first.key)?.findings !== undefined);
    expect(await findingsKept()).toBe(false);
    await finishScheduled(t);
    expect(await user.query(api.seesAsk.seesAnswer, { siteId, key: first.key })).toMatchObject({ status: "WRITTEN", findings: [] });
  });

  test("the words are written with the model set for The Eye, and with the writer's own while none is (21 November 2026)", async () => {
    const t = harness();
    const { siteId, userId } = await seed(t);
    const user = t.withIdentity({ subject: userId });
    const bubble = { says: ["[[conv.purchases.now]] purchases last month, up from [[conv.purchases.before]]."], steps: [{ words: "Find why [[conv.total.now]] conversions hold so few purchases.", link: 0 }] };
    const writtenWith = () => (stream.mock.calls.at(-1)?.[0] as { model: { modelId: string } }).model.modelId;
    answers(null, bubble);
    await user.mutation(api.seesAsk.askSees, ask(siteId));
    await finishScheduled(t);
    const own = writtenWith();
    expect(own).not.toBe("words-model");
    // Set in Admin → AI models: the next press writes with it.
    await t.run(async (ctx) => {
      await ctx.db.insert("aiModels", { modelId: "words-model", providerKey: "google", providerModelId: "words-model", displayName: "Words", isEnabled: true, isDefault: false, supportedUseCases: ["agent"], lastSyncedAt: 1 });
      await ctx.db.insert("aiModelDefaults", { scope: "global", useCase: SEES_MODEL_USE_CASE, providerKey: "google", modelId: "words-model", updatedAt: 1 });
    });
    await user.mutation(api.seesAsk.askSees, { ...ask(siteId), device: "mobile" });
    await finishScheduled(t);
    expect(writtenWith()).toBe("words-model");
    // The writer thinks at Low on a page that reads (SEES_THINKING_LEVEL).
    expect((stream.mock.calls.at(-1)?.[0] as { reasoningEffort?: string }).reasoningEffort).toBe("LOW");
  });

  test("a page's writer that only writes up thinks at Low too (21 November 2026)", async () => {
    const t = harness();
    const { siteId, userId } = await seed(t);
    await t.run(async (ctx) => { await ctx.db.insert("agents", { name: "INSIGHTS_SEARCH", systemKey: "INSIGHTS_SEARCH", modelId: "test", thinkingMode: false, isActive: true, createdAt: 1, updatedAt: 1 }); });
    const user = t.withIdentity({ subject: userId });
    answers(null, { says: ["[[page.rows.door_handles.clicks]] clicks came from door handles."], steps: [] });
    await user.mutation(api.seesAsk.askSees, keywordsPage(siteId));
    await finishScheduled(t);
    expect(generate).toHaveBeenCalled();
    expect((generate.mock.calls[0][0] as { thinkingLevel?: string }).thinkingLevel).toBe("LOW");
  });

  test("words the Editor sends back are written once more, with why, on any page", async () => {
    const t = harness();
    const { siteId, userId } = await seed(t);
    await t.run(async (ctx) => { await ctx.db.insert("agents", { name: "INSIGHTS_SEARCH", systemKey: "INSIGHTS_SEARCH", modelId: "test", thinkingMode: false, isActive: true, createdAt: 1, updatedAt: 1 }); });
    const user = t.withIdentity({ subject: userId });
    generate.mockResolvedValueOnce({ text: JSON.stringify({ says: ["About 840 clicks came from door handles."], steps: [] }), inputTokens: 100, outputTokens: 40 });
    generate.mockResolvedValueOnce({ text: JSON.stringify({ says: ["[[page.rows.door_handles.clicks]] clicks came from door handles."], steps: [] }), inputTokens: 100, outputTokens: 40 });
    const first = await user.mutation(api.seesAsk.askSees, keywordsPage(siteId));
    await finishScheduled(t);
    expect(await user.query(api.seesAsk.seesAnswer, { siteId, key: first.key })).toMatchObject({ status: "WRITTEN", says: ["840 clicks came from door handles."] });
    expect(generate).toHaveBeenCalledTimes(2);
    expect((generate.mock.calls[1][0] as { contents: Array<{ text: string }> }).contents[0].text).toContain("sent back by the Editor: A sentence typed a number");
  });

  test("at zero credits the eye stops: nothing is written or charged, and it says so (Anthony, 2026-10-31: \"stop\")", async () => {
    const t = harness();
    const { siteId, userId } = await seed(t);
    // A month's plan of one credit: less than a press costs.
    await t.run(async (ctx) => { await ctx.db.insert("creditSettings", { key: "platform", planCredits: 1, creditCoversUsd: 0.05, updatedAt: 1 }); });
    const user = t.withIdentity({ subject: userId });
    answers(null, { says: ["[[page.totals.clicks]] clicks."], steps: [] });
    expect((await user.mutation(api.seesAsk.askSees, keywordsPage(siteId))).status).toBe("NO_CREDITS");
    await finishScheduled(t);
    expect(generate).not.toHaveBeenCalled();
    expect(await t.run(async (ctx) => (await ctx.db.query("seesAnswers").collect()).length)).toBe(0);
  });

  test("a page that keeps its own words writes nothing new when pressed", async () => {
    const t = harness();
    const { siteId, userId } = await seed(t);
    const user = t.withIdentity({ subject: userId });
    // Keyword research's pages keep their own words (screenEntries/keywordResearch.ts); Insights' did until 4 December 2026.
    await expect(user.mutation(api.seesAsk.askSees, { ...keywordsPage(siteId), screen: "visibility.researchPast", path: "/app/keyword-research/past" })).rejects.toThrow("the team's own");
    await expect(user.mutation(api.seesAsk.askSees, { ...keywordsPage(siteId), screen: "somewhere.else" })).rejects.toThrow("no eye");
  });

  test("the client Dashboard's eye is pressed at /app, whatever sections are off, and only the app's own addresses are taken", async () => {
    // dashboard-way-1-plan-2026-11-21.md, "The eye": the page is always on, so its eye answers to no section's switch.
    const t = harness();
    const { companyId, siteId, userId } = await seed(t);
    await t.run(async (ctx) => {
      await writeFeaturesOff(ctx, companyId, [MENU_FEATURES.googleAnalytics, MENU_FEATURES.searchConsole]);
      await ctx.db.insert("agents", { name: "INSIGHTS_ANALYST", systemKey: "INSIGHTS_ANALYST", modelId: "test", thinkingMode: false, isActive: true, createdAt: 1, updatedAt: 1 });
    });
    const user = t.withIdentity({ subject: userId });
    const dashboard = (path: string) => ({
      ...keywordsPage(siteId), screen: "dashboard.home", path, links: [],
      data: { shop: true, websites: ["acme-shop.test"], analytics: { visits: { now: 900, before: 1000, days: [] }, done: { now: 30, before: 25, days: [] } }, searchConsole: null },
    });
    // Asked first: a saved answer for the same page and figures stands before the address is read.
    await expect(user.mutation(api.seesAsk.askSees, dashboard("/apple"))).rejects.toThrow("not one of the app's");
    await expect(user.mutation(api.seesAsk.askSees, dashboard("https://elsewhere.test/app"))).rejects.toThrow("not one of the app's");
    const all = await user.mutation(api.seesAsk.askSees, dashboard("/app"));
    expect(all.status).toBe("RESEARCHING");
    // The website menu's choice keeps its own answer: every website's figures and one website's never share one.
    const one = await user.mutation(api.seesAsk.askSees, dashboard(`/app?site=${siteId}`));
    expect(one.key).not.toBe(all.key);
    await finishScheduled(t);
  });
});

describe("what a press is doing, and a super admin's refresh (Anthony, 2026-11-04)", () => {
  const head = { specialist: "INSIGHTS_CONVERSION", why: "It is about conversions." };
  const good = { says: ["[[conv.purchases.now]] purchases last month, up from [[conv.purchases.before]]."], steps: [{ words: "Find why [[conv.total.now]] conversions hold so few purchases.", link: 0 }] };
  const stagesOf = async (t: Harness) => (await t.run(async (ctx) => await ctx.db.query("seesAnswers").first()))!.stages?.map((row) => row.stage);

  test("a press saves each stage as it starts, and the answer says them only while it writes", async () => {
    const t = harness();
    const { siteId, userId } = await seed(t);
    const user = t.withIdentity({ subject: userId });
    answers(head, good);
    const first = await user.mutation(api.seesAsk.askSees, ask(siteId));
    expect(await user.query(api.seesAsk.seesAnswer, { siteId, key: first.key })).toMatchObject({ status: "RESEARCHING", stages: [{ stage: "reading" }] });
    await finishScheduled(t);
    expect(await stagesOf(t)).toEqual(["reading", "finding", "screens", "writing", "checking"]);
    expect(await user.query(api.seesAsk.seesAnswer, { siteId, key: first.key })).not.toHaveProperty("stages");
  });

  test("words the Editor sends back say so, and are checked again; a stage only ever says what happened", async () => {
    const t = harness();
    const { siteId, userId } = await seed(t);
    const user = t.withIdentity({ subject: userId });
    answers(head, turns({ says: ["No figure in this sentence at all."], steps: [] }, good));
    await user.mutation(api.seesAsk.askSees, ask(siteId));
    await finishScheduled(t);
    expect(await stagesOf(t)).toEqual(["reading", "finding", "screens", "writing", "checking", "rewriting", "checking"]);
  });

  test("a page that hands over its own figures says how many, and how many things stood out", async () => {
    const t = harness();
    const { siteId, userId } = await seed(t);
    const user = t.withIdentity({ subject: userId });
    answers(head, { says: ["Words."], steps: [] });
    await user.mutation(api.seesAsk.askSees, {
      siteId, screen: "searchConsole.keywords", about: "", path: "/app/search-console/site/keywords", period: "lastMonth", country: "", device: "", facts: [],
      links: [{ label: "Pages", href: "/app/search-console/site/pages" }],
      data: { totals: { clicks: 900, impressions: 20000 }, rows: [{ key: "door handles", clicks: 840, impressions: 12000, ctr: 0.07 }, { key: "hinges", clicks: 60, impressions: 8000, ctr: 0.0075 }] },
    });
    await finishScheduled(t);
    const row = (await t.run(async (ctx) => await ctx.db.query("seesAnswers").first()))!;
    expect(row.stages?.[0]).toMatchObject({ stage: "reading", count: expect.any(Number) });
    expect(row.stages?.[0].count).toBeGreaterThan(0);
    expect(row.stages?.[1]).toMatchObject({ stage: "finding", count: expect.any(Number) });
    expect(row.stages?.map((stage) => stage.stage)).toContain("writing");
  });

  test("a stage brings the last line up to date or adds a line, and a run overtaken by a newer press adds nothing", async () => {
    const t = harness();
    const { siteId, userId } = await seed(t);
    await t.withIdentity({ subject: userId }).mutation(api.seesAsk.askSees, ask(siteId));
    const row = (await t.run(async (ctx) => await ctx.db.query("seesAnswers").first()))!;
    const note = (stage: "reading" | "writing", count?: number, runId = row.runId!) => t.mutation(internal.seesAsk.noteSeesStage, { answerId: row._id, runId, stage, ...(count !== undefined ? { count } : {}) });
    await note("reading", 40);
    await note("writing");
    const other = await t.run(async (ctx) => await ctx.db.insert("agentRuns", { agentId: (await ctx.db.query("agents").first())!._id, triggerType: "EVENT", objective: "An older press", status: "RUNNING", startedAt: 1, updatedAt: 1 }));
    await note("reading", 99, other);
    expect((await t.run(async (ctx) => await ctx.db.get(row._id)))!.stages).toEqual([{ stage: "reading", count: 40 }, { stage: "writing" }]);
  });

  test("a super admin's refresh writes again inside the day and charges nothing; nobody else may press it", async () => {
    const t = harness();
    const { companyId, siteId, userId } = await seed(t);
    const adminId = await t.run(async (ctx) => await ctx.db.insert("users", { name: "Admin", email: "admin@hakken.test", role: "SUPER_ADMIN", companyId, createdAt: 1 }));
    const user = t.withIdentity({ subject: userId });
    const admin = t.withIdentity({ subject: adminId });
    const charges = () => t.run(async (ctx) => (await ctx.db.query("creditCharges").collect()).filter((charge) => charge.kind === "sees").length);
    answers(head, good);
    const first = await user.mutation(api.seesAsk.askSees, ask(siteId));
    await finishScheduled(t);
    expect(await charges()).toBe(1);
    await expect(user.mutation(api.seesAsk.refreshSees, ask(siteId))).rejects.toThrow();
    answers(head, { says: ["[[conv.purchases.now]] purchases last month."], steps: [] });
    expect(await admin.mutation(api.seesAsk.refreshSees, ask(siteId))).toEqual({ key: first.key, status: "RESEARCHING" });
    // Pressed again while it writes: the one being written is left to finish.
    expect(await admin.mutation(api.seesAsk.refreshSees, ask(siteId))).toEqual({ key: first.key, status: "RESEARCHING" });
    expect(await t.run(async (ctx) => (await ctx.db.query("agentRuns").collect()).length)).toBe(2);
    await finishScheduled(t);
    expect(await admin.query(api.seesAsk.seesAnswer, { siteId, key: first.key })).toMatchObject({ status: "WRITTEN", says: ["1,258 purchases last month."] });
    expect(await user.query(api.seesAsk.seesAnswer, { siteId, key: first.key })).toMatchObject({ status: "WRITTEN", says: ["1,258 purchases last month, up from 1,091."] });
    expect(await charges()).toBe(1);
    // The client's next press reads their own words, and pays for nothing.
    expect(await user.mutation(api.seesAsk.askSees, ask(siteId))).toEqual({ key: first.key, status: "WRITTEN" });
    expect(await charges()).toBe(1);
  });
});

describe("how long an end user's answer is kept (eye-code-first-brief-plan-2026-11-07.md: the cache)", () => {
  const at = (iso: string) => Date.parse(iso);
  const written = (iso: string) => ({ status: "WRITTEN" as const, askedAt: at(iso), writtenAt: at(iso) });
  test("a written answer stands until midnight UK time on the day it was written, as new figures come in each night", () => {
    // Written at 9am on 25 November: it stands all that day, and not a minute past midnight.
    expect(stillStands(written("2026-11-25T09:00:00Z"), at("2026-11-25T23:59:00Z"))).toBe(true);
    expect(stillStands(written("2026-11-25T23:55:00Z"), at("2026-11-26T00:05:00Z"))).toBe(false);
    // UK summer time: written at 11.30pm on 30 June (22:30 GMT), gone at half past midnight (23:30 GMT the same date).
    expect(stillStands(written("2026-06-30T22:30:00Z"), at("2026-06-30T23:30:00Z"))).toBe(false);
  });
  test("on Insights a written answer stands past midnight, as its figures change only with a new month's check or map", () => {
    // Anthony, 12 December 2026: "Keep figures until change please". Each press still compares the figures.
    expect(stillStands({ ...written("2026-11-25T09:00:00Z"), screen: "insights.topicalMap" }, at("2026-12-20T09:00:00Z"))).toBe(true);
    expect(stillStands({ ...written("2026-11-25T09:00:00Z"), screen: "insights.topics" }, at("2026-11-26T00:05:00Z"))).toBe(true);
    // Every other section's figures come in each night, so its answers still go at midnight.
    expect(stillStands({ ...written("2026-11-25T23:55:00Z"), screen: "searchConsole.keywords" }, at("2026-11-26T00:05:00Z"))).toBe(false);
  });
  test("one still being written is believed for ten minutes, and a failed one never stands", () => {
    expect(stillStands({ status: "RESEARCHING", askedAt: 0 }, 9 * 60 * 1000)).toBe(true);
    expect(stillStands({ status: "RESEARCHING", askedAt: 0 }, 11 * 60 * 1000)).toBe(false);
    expect(stillStands({ status: "FAILED", askedAt: 0 }, 1)).toBe(false);
  });
});
