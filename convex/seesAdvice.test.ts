import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import { ask } from "./insightsAsk";
import { askTexts, prepareStepJudge } from "./topicStepJudge";
import { systemFor } from "./topicalAuthorityRun";
import { fetchPage } from "./webScrapeActions";
import { finishScheduled } from "@/src/test/finishScheduled";
import { useFixedDay } from "@/src/test/realTime";
import { adviceTargetOf, pathRecord } from "./utils/sees/advice";
import { seesRecord } from "./utils/seesAsk";

/**
 * Advice written by the eye when it's pressed, never before (advice-in-ask-hakken-2026-12-12.md; Anthony, 12 December 2026:
 * "Just remove them from the all the pages and wire into the eye"). A press on a key topic writes its What to do with the
 * Topical Authority specialist and Ask Hakken, saves it for the website and charges once; the next press, by anyone, shows it
 * free. A press on a Reading room story writes what it means for the company's own website, the same way ("News in the
 * eye"). The AI, Jev and the page reader are stubbed: nothing here is paid for.
 */
vi.mock("./insightsAsk", async (importOriginal) => ({ ...(await importOriginal<typeof import("./insightsAsk")>()), ask: vi.fn() }));
vi.mock("./webScrapeActions", async (importOriginal) => ({ ...(await importOriginal<typeof import("./webScrapeActions")>()), fetchPage: vi.fn() }));
vi.mock("./topicStepJudge", async (importOriginal) => ({ ...(await importOriginal<typeof import("./topicStepJudge")>()), prepareStepJudge: vi.fn(), askTexts: vi.fn() }));
vi.mock("./topicalAuthorityRun", async (importOriginal) => ({ ...(await importOriginal<typeof import("./topicalAuthorityRun")>()), systemFor: vi.fn() }));

const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
type Harness = ReturnType<typeof harness>;
const [asked, fetched, texts, prepared, system] = [vi.mocked(ask), vi.mocked(fetchPage), vi.mocked(askTexts), vi.mocked(prepareStepJudge), vi.mocked(systemFor)];
const OURS = "/shopify/";
const CHOSEN = { steps: [{ id: "missing-1", do: "Write a guide to how Shopify works.", link: OURS }], none: null };
const WORDS = { stand: ["You're behind on Shopify, and we don't know why yet."], steps: [{ id: "missing-1", title: "Write a guide to how Shopify works", paragraphs: ["Say what it does and who it suits. Link it with /shopify/."] }] };

beforeEach(() => {
  useFixedDay("2026-12-12");
  for (const mock of [asked, fetched, texts, prepared, system]) mock.mockReset();
  system.mockResolvedValue(Object.assign((format: string) => `WIKI ${format}`, { bare: (format: string) => format, chars: 4 }));
  prepared.mockResolvedValue({ modes: { "insights.page-check": "ACT" }, model: { modelId: "m1", providerKey: "google-decisions", providerModelId: "judge-model", source: "default" } as never } as never);
  asked.mockImplementation(async (_ctx, _run, _member, what) => (what.startsWith("the steps") ? CHOSEN : WORDS));
  texts.mockImplementation(async (_ctx, _run, _prepared, checks, asks) => asks.map(({ key }) => ({ key, yes: Object.fromEntries(checks.map((check) => [check.key, 0.9])) })));
});
afterEach(() => vi.useRealTimers());

async function seeded(t: Harness) {
  return await t.run(async (ctx) => {
    const now = Date.now();
    const companyId = await ctx.db.insert("companies", { name: "Ours", createdAt: now });
    const userId = await ctx.db.insert("users", { name: "User", email: "user@ours.test", role: "USER", companyId, createdAt: now });
    const otherId = await ctx.db.insert("users", { name: "Other", email: "other@ours.test", role: "USER", companyId, createdAt: now });
    const sites: Array<{ websiteId: Id<"websites">; host: string }> = [];
    for (const host of ["ours.example", "theirs.example"]) sites.push({ websiteId: await ctx.db.insert("websites", { host, displayHost: host, firstSeenAt: now }), host });
    const siteId = await ctx.db.insert("companyWebsites", { companyId, websiteId: sites[0].websiteId, relationship: "OWNED", locationCode: 2826, createdAt: now });
    for (const systemKey of ["INSIGHTS_TOPICAL_AUTHORITY", "INSIGHTS_HEAD_OF_STRATEGY"] as const) await ctx.db.insert("agents", { name: systemKey, systemKey, modelId: "model-test", thinkingMode: false, isActive: true, createdAt: now, updatedAt: now });
    await ctx.db.insert("aiModels", { modelId: "model-test", providerKey: "google", providerModelId: "model-test", displayName: "Test", isEnabled: true, isDefault: true, status: "ACTIVE", supportedUseCases: ["agent"], lastSyncedAt: now, standardInputCostBelow200k: 4, outputResponseCost: 15 });
    const buildId = await ctx.db.insert("insightTopicBuilds", {
      companyId, companyWebsiteId: siteId, websiteId: sites[0].websiteId, locationCode: 2826, month: "2026-12", status: "DONE",
      sites, keywords: 3, topics: 1, groups: 1, brand: 0, unrelated: 0, byPages: 1, byAi: 0, startedAt: now,
    });
    await ctx.db.insert("insightTopicGroups", { buildId, key: "ecommerce", name: "Ecommerce", topics: 1 });
    await ctx.db.insert("keyTopics", { companyId, companyWebsiteId: siteId, name: "Ecommerce", covers: "Shopify and WooCommerce", from: "PERSON", updatedAt: now });
    const figures = (at: number, page: string) => ({ websiteId: sites[at].websiteId, host: sites[at].host, ranked: at, top10: at, top3: at, best: 2, page, pages: 1, traffic: 0 });
    await ctx.db.insert("insightTopics", { buildId, key: "shopify", name: "Shopify", groupKey: "ecommerce", inBusiness: true, from: "PAGES", keywords: 3, volume: 2240, missing: 3, missingVolume: 2240, sites: [figures(0, OURS), figures(1, "/shopify-agency")] });
    for (const [keyword, volume, position, page] of [["shopify developers", 880, 2, "/shopify-agency"], ["shopify agency", 480, 3, "/shopify-agency"], ["how does shopify work", 880, 9, "/blog/how-does-shopify-work"]] as const) {
      await ctx.db.insert("insightTopicKeywords", { buildId, keyword, topicKey: "shopify", volume, places: [{ site: 1, position, page }] });
    }
    await ctx.db.insert("holdPages", { companyWebsiteId: siteId, page: OURS, title: "Shopify Agency", crawled: true, shown: true, clicks: 4, ranks: true, pageType: "SERVICE" });
    return { companyId, userId, otherId, siteId, buildId };
  });
}

const press = (siteId: Id<"companyWebsites">, groupKey = "ecommerce") => ({
  siteId, screen: "insights.topicGroup", about: "", path: `/app/insights/${siteId}/topics/group/${groupKey}`, period: "last3Months", country: "", device: "",
  facts: [], links: [], data: { group: "Ecommerce" },
});
const charges = (t: Harness) => t.run(async (ctx) => (await ctx.db.query("creditCharges").collect()).filter((charge) => charge.kind === "sees").length);

describe("which pages the eye writes advice on", () => {
  test("a key topic, the whole website and a page on a map, by their address", () => {
    expect(adviceTargetOf("insights.topicGroup", "/app/insights/s1/topics/group/ecommerce")).toEqual({ kind: "TOPIC", groupKey: "ecommerce" });
    expect(adviceTargetOf("insights.topics", "/app/insights/s1/topics")).toEqual({ kind: "WEBSITE" });
    expect(adviceTargetOf("insights.mapPage", "/app/insights/s1/topical-maps/topic/mobile-apps/page/app-cost")).toEqual({ kind: "MAP_PAGE", groupKey: "mobile-apps", pageKey: "app-cost" });
    // Every other page gives the eye's usual answer.
    expect(adviceTargetOf("insights.everyTopic", "/app/insights/s1/topics/every")).toBeNull();
    expect(adviceTargetOf("insights.topicalMap", "/app/insights/s1/topical-maps/topic/mobile-apps")).toBeNull();
  });

  test("each key topic and each page on a map keeps an answer of its own", () => {
    expect(pathRecord("/app/insights/s1/topics/group/ecommerce")).toBe("group=ecommerce");
    expect(seesRecord("/app/insights/s1/topical-maps/topic/apps/page/cost?key=x")).toBe("map=apps/cost&key=x");
    expect(seesRecord("/app/insights/s1/topics/group/branding")).not.toBe(seesRecord("/app/insights/s1/topics/group/ecommerce"));
  });
});

describe("What to do for a key topic, written when the eye is pressed", () => {
  test("the first press writes and saves it and charges once; the next press, by anyone, shows it free", async () => {
    const t = harness();
    const { userId, otherId, siteId, buildId } = await seeded(t);
    const user = t.withIdentity({ subject: userId });
    const pressed = await user.mutation(api.seesAsk.askSees, press(siteId));
    expect(pressed.status).toBe("RESEARCHING");
    await finishScheduled(t);
    const answer = await user.query(api.seesAsk.seesAnswer, { siteId, key: pressed.key });
    expect(answer).toMatchObject({ status: "WRITTEN", advice: { kind: "STEPS", stand: WORDS.stand, steps: [{ title: "Write a guide to how Shopify works" }] } });
    // Saved for the website, where the next press reads it.
    const saved = await t.run(async (ctx) => await ctx.db.query("insightGroupAdvice").withIndex("by_build_group", (q) => q.eq("buildId", buildId).eq("groupKey", "ecommerce")).first());
    expect(saved?.steps?.map((step) => step.title)).toEqual(["Write a guide to how Shopify works"]);
    expect(await charges(t)).toBe(1);
    const asks = asked.mock.calls.length;

    // Someone else presses: shown at once, nothing asked and nothing charged.
    const other = t.withIdentity({ subject: otherId });
    const again = await other.mutation(api.seesAsk.askSees, press(siteId));
    expect(again.status).toBe("WRITTEN");
    await finishScheduled(t);
    expect(await other.query(api.seesAsk.seesAnswer, { siteId, key: again.key })).toMatchObject({ status: "WRITTEN", advice: { kind: "STEPS" } });
    expect(asked.mock.calls.length).toBe(asks);
    expect(await charges(t)).toBe(1);
  });

  test("a key topic sorted again since is written afresh, never shown from before", async () => {
    const t = harness();
    const { userId, siteId, buildId } = await seeded(t);
    await t.run(async (ctx) => {
      await ctx.db.insert("insightGroupAdvice", { buildId, groupKey: "ecommerce", at: Date.now() - 60_000, steps: [{ title: "An old step", paragraphs: ["Old."] }], stand: [] });
      await ctx.db.patch(buildId, { sortedAt: Date.now() });
    });
    const user = t.withIdentity({ subject: userId });
    const pressed = await user.mutation(api.seesAsk.askSees, press(siteId));
    expect(pressed.status).toBe("RESEARCHING");
    await finishScheduled(t);
    expect(await user.query(api.seesAsk.seesAnswer, { siteId, key: pressed.key })).toMatchObject({ advice: { steps: [{ title: "Write a guide to how Shopify works" }] } });
  });

  test("a group that isn't a key topic gets the eye's usual answer, and no advice is written", async () => {
    const t = harness();
    const { userId, siteId } = await seeded(t);
    const user = t.withIdentity({ subject: userId });
    // The usual answer needs the page's figures and the Head of Strategy; with neither, nothing is written at all.
    await expect(user.mutation(api.seesAsk.askSees, press(siteId, "other"))).rejects.toThrow();
    expect(asked).not.toHaveBeenCalled();
  });
});

describe("What a Reading room story means for your website, written when the eye is pressed (\"News in the eye\")", () => {
  const MEANING = { paragraphs: ["Google is checking for spam again. Your pages are your own work, so there's nothing to change.", "Look at your visits once it ends."] };

  async function stories(t: Harness, siteId: Id<"companyWebsites">) {
    return await t.run(async (ctx) => {
      const now = Date.now();
      const hold = (await ctx.db.get(siteId))!;
      await ctx.db.insert("holdProfiles", { companyWebsiteId: siteId, companyId: hold.companyId, websiteId: hold.websiteId, brandNames: [], hasBrandNames: false, sector: "Shopify agency", businessDescription: "Builds online shops for small brands.", updatedAt: now });
      const updateId = await ctx.db.insert("googleUpdates", { titleEn: "December 2026 spam update", descriptionEn: "Google is rolling out a spam update.", startedOn: "2026-12-10", expectedDays: 14, meaningEn: "Check for thin pages.", url: "https://status.search.google.com/1", createdAt: now, updatedAt: now });
      const storyId = await ctx.db.insert("newsItems", { kind: "GOOGLE_UPDATE", googleUpdateId: updateId, sourceName: "Google", titleEn: "December 2026 spam update", summaryEn: "Google is rolling out a spam update.", meaningEn: "Check for thin pages.", url: "https://status.search.google.com/1", publishedAt: now, externalKey: `google-update:${updateId}`, createdAt: now });
      const article = { url: "https://blog.test/links", title: "Link building for SEO", publication: "The Blog", status: "IN_KNOWLEDGE" as const, words: 900, summaryEn: "How sites earn links.", createdAt: now, updatedAt: now };
      const articleId = await ctx.db.insert("libraryArticles", { ...article, shown: true });
      const hiddenId = await ctx.db.insert("libraryArticles", { ...article, url: "https://blog.test/draft", status: "DRAFT", shown: false });
      return { updateId, storyId, articleId, hiddenId };
    });
  }

  const pressOn = (siteId: Id<"companyWebsites">, screen: "readingRoom.story" | "readingRoom.article", path: string) => ({
    siteId, screen, about: "", path, period: "", country: "", device: "", facts: [], links: [], data: { story: { name: "A story" } },
  });
  const meanings = (t: Harness) => t.run(async (ctx) => await ctx.db.query("readingMeanings").collect());

  test("a press on a story writes it for the company's own website, saves it and charges once; the next press, by anyone, is free", async () => {
    const t = harness();
    const { userId, otherId, siteId } = await seeded(t);
    const { storyId } = await stories(t, siteId);
    asked.mockResolvedValue(MEANING);
    const user = t.withIdentity({ subject: userId });
    const pressed = await user.mutation(api.seesAsk.askSees, pressOn(siteId, "readingRoom.story", `/app/news/${storyId}`));
    expect(pressed).toMatchObject({ status: "RESEARCHING", key: `readingRoom.story?story=${storyId}|||||` });
    await finishScheduled(t);
    expect(await user.query(api.seesAsk.seesAnswer, { siteId, key: pressed.key })).toMatchObject({ status: "WRITTEN", role: "INSIGHTS_HEAD_OF_STRATEGY", advice: { kind: "MEANING", paragraphs: MEANING.paragraphs } });
    // Asked once, of the Head of Strategy, about this website and this story: the admin's words only as background.
    expect(asked).toHaveBeenCalledTimes(1);
    const [, run, member, , system, prompt] = asked.mock.calls[0];
    expect(run.host).toBe("ours.example");
    expect(member?.role).toBe("INSIGHTS_HEAD_OF_STRATEGY");
    expect(system).toMatch(/reading age of 12/);
    expect(JSON.parse(prompt)).toMatchObject({
      website: "ours.example", business: "Shopify agency. Builds online shops for small brands.",
      story: { what: "a Google update", title: "December 2026 spam update", says: "Google is rolling out a spam update.", background: "Check for thin pages.", rollout: expect.stringMatching(/started on 2026-12-10 and is still rolling out/) },
    });
    // Kept for the website, beside the story, and charged once.
    expect(await meanings(t)).toEqual([expect.objectContaining({ companyWebsiteId: siteId, storyId, paragraphs: MEANING.paragraphs })]);
    expect(await charges(t)).toBe(1);

    const other = t.withIdentity({ subject: otherId });
    const again = await other.mutation(api.seesAsk.askSees, pressOn(siteId, "readingRoom.story", `/app/news/${storyId}`));
    expect(again.status).toBe("WRITTEN");
    await finishScheduled(t);
    expect(await other.query(api.seesAsk.seesAnswer, { siteId, key: again.key })).toMatchObject({ advice: { kind: "MEANING", paragraphs: MEANING.paragraphs } });
    expect(asked).toHaveBeenCalledTimes(1);
    expect(await charges(t)).toBe(1);
  });

  test("an article's page too, and a story whose words changed since is written again", async () => {
    const t = harness();
    const { userId, siteId } = await seeded(t);
    const { updateId, storyId, articleId } = await stories(t, siteId);
    asked.mockResolvedValue(MEANING);
    const user = t.withIdentity({ subject: userId });
    const onArticle = await user.mutation(api.seesAsk.askSees, pressOn(siteId, "readingRoom.article", `/app/helpful-content/${articleId}`));
    expect(onArticle.key).toBe(`readingRoom.article?article=${articleId}|||||`);
    await finishScheduled(t);
    expect(JSON.parse(asked.mock.calls[0][5])).toMatchObject({ story: { what: "an article", title: "Link building for SEO", from: "The Blog", says: "How sites earn links." } });
    expect(await user.query(api.seesAsk.seesAnswer, { siteId, key: onArticle.key })).toMatchObject({ advice: { kind: "MEANING" } });

    const onStory = pressOn(siteId, "readingRoom.story", `/app/news/${storyId}`);
    await user.mutation(api.seesAsk.askSees, onStory);
    await finishScheduled(t);
    expect(asked).toHaveBeenCalledTimes(2);
    // The update finished: its words changed, so the next press writes it afresh, never from before.
    await t.run(async (ctx) => await ctx.db.patch(updateId, { finishedOn: "2026-12-12" }));
    expect((await user.mutation(api.seesAsk.askSees, onStory)).status).toBe("RESEARCHING");
    await finishScheduled(t);
    expect(asked).toHaveBeenCalledTimes(3);
    expect(JSON.parse(asked.mock.calls[2][5]).story.rollout).toMatch(/finished on 2026-12-12/);
    expect(await meanings(t)).toHaveLength(2);
    expect(await charges(t)).toBe(3);
  });

  test("words that break the writing rules are sent back once, and what still breaks them is left out", async () => {
    const t = harness();
    const { userId, siteId } = await seeded(t);
    const { storyId } = await stories(t, siteId);
    asked.mockImplementation(async (_ctx, _run, _member, what) => (what.endsWith("mended")
      ? { paragraphs: ["Your pages are your own work, so there's nothing to change.", "Hakken will watch it for you."] }
      : { paragraphs: ["Google is checking for spam — so watch your pages.", "Hakken will watch it for you."] }));
    const user = t.withIdentity({ subject: userId });
    const pressed = await user.mutation(api.seesAsk.askSees, pressOn(siteId, "readingRoom.story", `/app/news/${storyId}`));
    await finishScheduled(t);
    expect(asked).toHaveBeenCalledTimes(2);
    // The mended answer's own faults are said: the paragraph naming the software never reaches the client.
    expect(asked.mock.calls[1][5]).toMatch(/No em dashes/);
    expect(await user.query(api.seesAsk.seesAnswer, { siteId, key: pressed.key })).toMatchObject({ advice: { kind: "MEANING", paragraphs: ["Your pages are your own work, so there's nothing to change."] } });
  });

  test("a story taken down, or an article not shown to readers, writes nothing", async () => {
    const t = harness();
    const { userId, siteId } = await seeded(t);
    const { hiddenId } = await stories(t, siteId);
    const user = t.withIdentity({ subject: userId });
    // With no story to write about, the eye's usual answer needs the page's figures, which a story has none of.
    await expect(user.mutation(api.seesAsk.askSees, pressOn(siteId, "readingRoom.article", `/app/helpful-content/${hiddenId}`))).rejects.toThrow();
    await expect(user.mutation(api.seesAsk.askSees, pressOn(siteId, "readingRoom.story", "/app/news/gone"))).rejects.toThrow();
    expect(asked).not.toHaveBeenCalled();
    expect(await meanings(t)).toEqual([]);
  });
});
