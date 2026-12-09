import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import { ask } from "./insightsAsk";
import { ADVICE_RULES } from "./utils/topicDepth";
import { checkMap, pageKeyOf, pageRows, type TopicFacts, type TopicKeyword, type TopicMap } from "./utils/topicalAuthority";

/**
 * The monthly build's What to do and page briefs, written the eye's way (topical-authority-cheap-plan-2026-12-08.md,
 * items 4 and 5, and "The writer reads the wiki's short pages"): the writer gets only the short list code found and the
 * global wiki's pages, never the Reading room's articles; a line at fault is asked for again on its own; and a topic
 * whose figures didn't move keeps last month's advice and briefs, asking nothing. The model's answers and the wiki's
 * reader are stubbed; every check they meet is the real one.
 */
const wiki = vi.hoisted(() => ({ calls: [] as Array<Record<string, unknown>>, context: "" }));
vi.mock("./insightsAsk", async (importOriginal) => ({ ...(await importOriginal<typeof import("./insightsAsk")>()), ask: vi.fn() }));
vi.mock("./wikiActions", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./wikiActions")>();
  const { internalAction } = await import("./_generated/server");
  const { v } = await import("convex/values");
  return {
    ...actual,
    selectWikiContextForQuery: internalAction({
      args: { companyId: v.optional(v.id("companies")), query: v.string(), includeCustomerPages: v.boolean(), maxChars: v.optional(v.number()), agentId: v.optional(v.id("agents")) },
      handler: async (_ctx, args) => {
        wiki.calls.push(args);
        return { context: wiki.context, pageKeys: wiki.context ? ["topical-authority"] : [] };
      },
    }),
  };
});

const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
const asked = vi.mocked(ask);

beforeEach(() => {
  asked.mockReset();
  wiki.calls = [];
  wiki.context = "WIKI PAGE: a topic is covered by one main page and a page for each subtopic, linked both ways.";
});
afterEach(() => {
  vi.useRealTimers();
});

const keyword = (search: string, volume: number, rest: Partial<TopicKeyword> = {}): TopicKeyword => ({ search, volume, intent: "BUYING", you: null, sites: [], sc: null, ...rest });

const FACTS: TopicFacts = {
  host: "ronins.co.uk",
  topic: "App development",
  tracked: ["lightflows.co.uk", "chilliapple.co.uk"],
  rankedOn: "2026-11-27",
  searchConsole: { from: "2026-09-05", to: "2026-12-04" },
  crawledOn: "2026-12-02",
  keywords: [
    keyword("app development", 2400, { you: { place: 8, page: "/app-development" }, sites: [{ host: "lightflows.co.uk", place: 2, page: "/apps/" }], sc: { shown: 900, position: 7.4, page: "/app-development/" } }),
    keyword("app developers london", 1000, { sites: [{ host: "lightflows.co.uk", place: 1, page: "/apps/" }, { host: "chilliapple.co.uk", place: 3, page: "/london/" }] }),
    keyword("how much does an app cost", 500, { intent: "RESEARCHING", sites: [{ host: "chilliapple.co.uk", place: 1, page: "/blog/app-cost/" }] }),
    keyword("flutter app development", 300, { you: { place: 12, page: "/flutter/" }, sc: { shown: 200, position: 11, page: "/flutter/" } }),
  ],
  pages: [{ page: "/app-development/", words: 1200, depth: 1, linksIn: 40 }, { page: "/flutter/", words: 600, depth: 2, linksIn: 5 }],
};

const MAP = checkMap({
  main: "/app-development/",
  subtopics: [
    { id: "s1", name: "App development", wants: "an app company", keywords: ["k1", "k2"], page: { kind: "MAIN", path: "/app-development/" }, why: "Set against lightflows.co.uk/apps/." },
    { id: "s2", name: "What an app costs", wants: "a price", keywords: ["k3"], page: { kind: "NEW", path: "/app-development/app-cost/" }, why: "chilliapple.co.uk answers it with a guide." },
    { id: "s3", name: "Flutter apps", wants: "a Flutter team", keywords: ["k4"], page: { kind: "OWN", path: "/flutter" }, why: "The website has the page." },
  ],
}, FACTS).map as TopicMap;
const ROWS = pageRows(MAP, FACTS);

/** The Reading room article that taught the specialist until 8 December 2026: never sent again. */
const ARTICLE = "READING ROOM ARTICLE: the whole of a long article on topical authority.";

/** A paragraph of five short sentences that passes every check. */
const good = (words: string) => `${words} It helps people find you. Make it short and clear. Then check it each month. Keep it up to date.`;
/** One paragraph that types a figure: the line a mend asks for again. */
const TYPED = "It ranks for 12 keywords today. It helps people find you. Make it short and clear. Then check it each month.";

const ADVICE = {
  stand: [good("Your website ranks for [[you.ranked]] of the topic's keywords.")],
  steps: [
    { title: "Build the cost page", page: "p2", paragraphs: [good("Build /app-development/app-cost/ for [[p2.keywords]] keywords."), good("Set it against chilliapple.co.uk/blog/app-cost/.")] },
    { title: "Grow the Flutter page", page: "p3", paragraphs: [good("Your page /flutter/ has [[p3.words]] words."), TYPED] },
    { title: "Link the pages", page: null, paragraphs: [good("Link each page to the main page."), good("Link the main page to each one.")] },
    { title: "Leave nothing out", page: null, paragraphs: [good("Every keyword has a page."), good("Keep them all.")] },
    { title: "See it working", page: null, paragraphs: [good("Look at Visibility each month."), good("Look at Search Console too.")] },
  ],
  pages: [{ page: "p1", target: "k1", why: "The main page." }, { page: "p2", target: "k3", why: "The cost page." }, { page: "p3", target: "k4", why: "The Flutter page." }],
};

const TARGETS: Record<string, string> = { p1: "app development", p2: "how much does an app cost", p3: "flutter app development" };
const brief = (id: string, faulted = false) => ({
  for: id,
  steps: ["Open with the answer", "Say what it costs", "Show the work", "End with a call"].map((title, at) => ({ title, paragraphs: [good(`Build the page round "${TARGETS[id]}".`), faulted && at === 1 ? TYPED : good("Check it each month.")] })),
});

/** A company, its website and two tracked websites, the specialist, and a build of December with one measured topic. */
async function seeded(t: ReturnType<typeof harness>, build: { status: "RUNNING" | "DONE"; startedAt: number; owner?: { companyId: Id<"companies">; companyWebsiteId: Id<"companyWebsites">; sites: Array<{ websiteId: Id<"websites">; host: string }> } }) {
  return await t.run(async (ctx) => {
    const now = Date.now();
    let owner = build.owner;
    if (!owner) {
      const companyId = await ctx.db.insert("companies", { name: "Ronins", createdAt: now });
      const sites = [];
      for (const host of [FACTS.host, ...FACTS.tracked]) sites.push({ websiteId: await ctx.db.insert("websites", { host, displayHost: host, firstSeenAt: now }), host });
      const companyWebsiteId = await ctx.db.insert("companyWebsites", { companyId, websiteId: sites[0].websiteId, relationship: "OWNED", locationCode: 2826, createdAt: now });
      await ctx.db.insert("agents", { name: "Insights: Topical Authority specialist", systemKey: "INSIGHTS_TOPICAL_AUTHORITY", modelId: "model-test", thinkingMode: false, isActive: true, createdAt: now, updatedAt: now });
      await ctx.db.insert("knowledgeArticles", { titleEn: "Topical authority", bodyEn: ARTICLE, status: "PUBLISHED", topic: "TOPICAL_AUTHORITY", publishedAt: now, updatedAt: now });
      owner = { companyId, companyWebsiteId, sites };
    }
    const agent = await ctx.db.query("agents").withIndex("by_system_key", (q) => q.eq("systemKey", "INSIGHTS_TOPICAL_AUTHORITY")).first();
    const runId = await ctx.db.insert("agentRuns", { agentId: agent!._id, triggerType: "EVENT", objective: "Build the topics", title: "Topics", status: build.status === "RUNNING" ? "RUNNING" : "SUCCESS", companyId: owner.companyId, startedAt: build.startedAt, updatedAt: build.startedAt });
    const buildId = await ctx.db.insert("insightTopicBuilds", {
      companyId: owner.companyId, companyWebsiteId: owner.companyWebsiteId, websiteId: owner.sites[0].websiteId, locationCode: 2826, month: "2026-12", status: build.status, runId,
      sites: owner.sites, keywords: 4, topics: 1, groups: 1, brand: 0, unrelated: 0, byPages: 4, byAi: 0, startedAt: build.startedAt, stage: "ADVISE",
    });
    await ctx.db.insert("insightTopics", { buildId, key: "app-development", name: FACTS.topic, groupKey: "apps", inBusiness: true, from: "PAGES", keywords: 4, volume: 4200, sites: [] });
    await ctx.db.insert("insightTopicPlans", { buildId, topicKey: "app-development", facts: FACTS, map: MAP, at: now });
    const counts: Record<string, Record<"coverage" | "keywords" | "proof" | "fresh" | "ai", number[]>> = {
      "ronins.co.uk": { coverage: [1, 3], keywords: [1, 4], proof: [0, 2], fresh: [2, 2], ai: [0, 1] },
      "lightflows.co.uk": { coverage: [2, 3], keywords: [2, 4], proof: [2, 2], fresh: [0, 1], ai: [1, 1] },
      "chilliapple.co.uk": { coverage: [3, 3], keywords: [2, 4], proof: [1, 2], fresh: [1, 1], ai: [0, 1] },
    };
    for (const site of owner.sites) {
      await ctx.db.insert("insightTopicParts", {
        buildId, topicKey: "app-development", websiteId: site.websiteId, host: site.host, ...counts[site.host], mainPage: null,
        pages: site.host === "chilliapple.co.uk" ? ["https://www.chilliapple.co.uk/blog/app-cost/"] : [],
      });
    }
    await ctx.db.insert("insightSubtopics", { buildId, topicKey: "app-development", key: "what-an-app-costs", name: "What an app costs", target: "how much does an app cost", keywords: 1, volume: 500, questions: ["How much does an app cost in the UK?"], mapId: "s2" });
    // Depth was judged in a step of its own: the next step writes the advice.
    await ctx.db.insert("insightTopicAdvice", { buildId, topicKey: "app-development", rows: [], depthTried: true, at: now });
    return { buildId, owner };
  });
}

const adviceRow = async (t: ReturnType<typeof harness>, buildId: Id<"insightTopicBuilds">) =>
  await t.run(async (ctx) => await ctx.db.query("insightTopicAdvice").withIndex("by_build_topic", (q) => q.eq("buildId", buildId).eq("topicKey", "app-development")).first());

const every = (at: number) => asked.mock.calls[at] as unknown as [unknown, unknown, unknown, string, string, string];

describe("What to do and the page briefs, the eye's way", () => {
  test("What to do is written from the short list and the wiki, and only its line at fault is asked for again", async () => {
    const t = harness();
    const { buildId } = await seeded(t, { status: "RUNNING", startedAt: Date.now() });
    const mended = good("It ranks for [[p3.page]] keywords.");
    asked.mockResolvedValueOnce(ADVICE).mockImplementationOnce(async (_ctx, _run, _member, _what, _system, prompt) => {
      const id = /^(L\d+) \(a paragraph, Step 2, paragraph 2\)/m.exec(prompt)?.[1];
      return { lines: [{ id, text: mended }] };
    });
    await t.action(internal.topicAdviceRun.adviseStep, { buildId });

    expect(asked).toHaveBeenCalledTimes(2);
    const [, , , what, system, prompt] = every(0);
    expect(what).toBe("the advice for App development");
    // The wiki, read with no company, so only the platform's own; never the Reading room's articles.
    expect(wiki.calls).toEqual([expect.objectContaining({ includeCustomerPages: false })]);
    expect(wiki.calls[0]).not.toHaveProperty("companyId");
    expect(system).toContain("WIKI PAGE: a topic is covered");
    expect(system).not.toContain(ARTICLE);
    expect(prompt).not.toContain(ARTICLE);
    // The short list: where it stands, the parts it's furthest behind on and each page, far under the 49,000 tokens (about
    // 196,000 characters) a What to do call sent until 8 December 2026.
    expect(prompt).toContain("Where it stands, each figure by its key:");
    expect(prompt).toContain("Proof, lightflows.co.uk best:");
    expect(prompt).toContain("p3 /flutter/ | a page the website has");
    expect(prompt.length + system.length).toBeLessThan(20_000);

    // The mend: the one line at fault with its faults, never the knowledge or the short list again.
    const [, , , mendWhat, mendSystem, mendPrompt] = every(1);
    expect(mendWhat).toBe("the advice for App development, lines at fault");
    expect(mendPrompt).toContain("Step 2, paragraph 2): It ranks for 12 keywords today.");
    expect(mendPrompt).toContain("types 12: name each figure by its key.");
    expect(mendPrompt).not.toContain("Where it stands");
    expect(mendPrompt).not.toContain("Build /app-development/app-cost/");
    expect(mendSystem).not.toContain("WIKI PAGE");
    expect(mendPrompt.length).toBeLessThan(3_000);

    const saved = await adviceRow(t, buildId);
    expect(saved?.adviceFaults).toEqual([]);
    expect(saved?.rules).toBe(ADVICE_RULES);
    expect(saved?.advice?.steps[1].paragraphs[1]).toMatch(/^It ranks for 1 keywords\./);
    expect(saved?.advice?.stand[0]).toMatch(/^Your website ranks for 2 of the topic's keywords\./);
    // The last topic's advice ends the build: no brief is written until someone opens it (9 December 2026).
    expect((await t.run(async (ctx) => await ctx.db.get(buildId)))?.status).toBe("DONE");
    expect(saved?.briefs ?? []).toEqual([]);
    expect(asked).toHaveBeenCalledTimes(2);
  });

  test("the run log says so when the global wiki has nothing on topical authority yet", async () => {
    const t = harness();
    wiki.context = "";
    const { buildId } = await seeded(t, { status: "RUNNING", startedAt: Date.now() });
    asked.mockResolvedValueOnce({ ...ADVICE, steps: ADVICE.steps.map((step, at) => (at === 1 ? { ...step, paragraphs: [step.paragraphs[0], good("It is a page to grow.")] } : step)) });
    await t.action(internal.topicAdviceRun.adviseStep, { buildId });
    expect(asked).toHaveBeenCalledTimes(1);
    expect(every(0)[4]).not.toContain("platform wiki");
    const lines = await t.run(async (ctx) => (await ctx.db.query("agentRunSteps").collect()).map((step) => `${step.input ?? ""} ${step.output ?? ""}`).join("\n"));
    expect(lines).toContain("The global wiki has no pages on topical authority yet, so it works from its brief alone.");
  });

  test("a brief is written when it's first opened, from an outline in one step, and only its lines at fault are asked for again", async () => {
    const t = harness();
    // The build is done: since 9 December 2026 it ends with the advice, and a brief is written when it's opened.
    const { buildId, owner: held } = await seeded(t, { status: "DONE", startedAt: Date.now() });
    const siteId = held.companyWebsiteId;
    const KEY = "app-development";
    const owner = { subject: await t.run(async (ctx) => ctx.db.insert("users", { name: "Member", email: "member@test.com", role: "ADMIN" as const, companyId: held.companyId, createdAt: Date.now() })) };
    await t.run(async (ctx) => {
      const row = await ctx.db.query("insightTopicAdvice").withIndex("by_build_topic", (q) => q.eq("buildId", buildId)).first();
      await ctx.db.patch(row!._id, {
        rows: ROWS,
        advice: { stand: ["Where it stands."], steps: [{ title: "Build the cost page", page: "p2", paragraphs: ["Build it."] }], pages: ROWS.map((entry) => ({ page: entry.id, path: entry.path, target: TARGETS[entry.id], why: "Its job." })) },
        adviceFaults: [], rules: ADVICE_RULES,
      });
      await ctx.db.insert("topicPageReads", {
        url: "https://www.chilliapple.co.uk/blog/app-cost/", landedUrl: "https://www.chilliapple.co.uk/blog/app-cost/", host: "chilliapple.co.uk", month: "2026-12", status: "READ",
        words: 900, headings: [{ level: 1, text: "App cost in 2026" }, { level: 2, text: "What drives the price" }, { level: 4, text: "Too deep to list" }], links: [], figures: 0, author: false, dates: [], updated: [], faq: false, text: "", readAt: Date.now(),
      });
    });
    // Opened, p2's brief is asked for; asked again while it's written, nothing more is booked.
    expect(await t.withIdentity(owner).mutation(api.topicBriefAsk.askBrief, { siteId, topicKey: KEY, briefId: "p2" })).toBe("ASKED");
    expect(await t.withIdentity(owner).mutation(api.topicBriefAsk.askBrief, { siteId, topicKey: KEY, briefId: "p2" })).toBe("WRITING");
    expect(await t.withIdentity(owner).mutation(api.topicBriefAsk.askBrief, { siteId, topicKey: KEY, briefId: "nope" })).toBe("NONE");
    asked.mockResolvedValueOnce({ briefs: [brief("p2", true)] }).mockImplementationOnce(async (_ctx, _run, _member, _what, _system, prompt) => {
      const id = /^(L\d+) \(a paragraph, p2, step 2, paragraph 2\)/m.exec(prompt)?.[1];
      return { lines: [{ id, text: good("It ranks for [[p2.page]] keywords.") }] };
    });
    await t.action(internal.topicAdviceRun.writeOpenedBrief, { buildId, topicKey: KEY, briefId: "p2" });

    expect(asked).toHaveBeenCalledTimes(2);
    const [, , , what, system, prompt] = every(0);
    expect(what).toBe("the briefs for App development");
    expect(system).toContain("WIKI PAGE");
    expect(system).not.toContain(ARTICLE);
    // The outline: Google's questions saved for the subtopic, the tracked page's headings from the month's page read.
    expect(prompt).toContain("Brief p2: /app-development/app-cost/ | a new page");
    expect(prompt).toContain("  Google's questions on them:\n    How much does an app cost in the UK?");
    expect(prompt).toContain(`  the headings on chilliapple.co.uk/blog/app-cost/, to learn from and never copy:\n    App cost in 2026\n    What drives the price`);
    expect(prompt).not.toContain("Too deep to list");
    expect(pageKeyOf("www.chilliapple.co.uk", "/blog/app-cost")).toBe("chilliapple.co.uk/blog/app-cost/");
    // Far under the 110,000 to 118,000 tokens a briefs call sent each try until 8 December 2026.
    expect(prompt.length + system.length).toBeLessThan(20_000);
    const mendPrompt = every(1)[5];
    expect(mendPrompt).toContain("p2, step 2, paragraph 2): It ranks for 12 keywords today.");
    expect(mendPrompt).not.toContain("Brief p1");
    // Only the brief opened is outlined.
    expect(prompt).not.toContain("Brief p1:");
    expect(prompt).not.toContain("Brief p3:");
    expect(every(1)[4]).not.toContain("WIKI PAGE");

    const saved = await adviceRow(t, buildId);
    expect(saved?.briefs?.map((entry) => entry.for)).toEqual(["p2"]);
    expect(saved?.briefsAsked).toEqual([]);
    expect(saved?.briefs?.[0].steps[1].paragraphs[1]).toMatch(/^It ranks for 0 keywords\./);
    expect(await t.withIdentity(owner).mutation(api.topicBriefAsk.askBrief, { siteId, topicKey: KEY, briefId: "p2" })).toBe("WRITTEN");
  });

  test("a topic whose figures didn't move keeps last month's advice and briefs, and asks nothing", async () => {
    const t = harness();
    const last = await seeded(t, { status: "DONE", startedAt: Date.now() - 30 * 24 * 60 * 60 * 1000 });
    const briefs = [{ for: "p1", path: "/app-development/", steps: [{ title: "Last month's step", paragraphs: ["Last month's words."] }] }];
    await t.run(async (ctx) => {
      const row = await ctx.db.query("insightTopicAdvice").withIndex("by_build_topic", (q) => q.eq("buildId", last.buildId)).first();
      await ctx.db.patch(row!._id, { rows: ROWS, advice: { stand: ["Last month's stand."], steps: [], pages: [] }, adviceFaults: [], briefs, briefFaults: [], briefTries: 1, rules: ADVICE_RULES });
    });
    const { buildId } = await seeded(t, { status: "RUNNING", startedAt: Date.now(), owner: last.owner });
    await t.action(internal.topicAdviceRun.adviseStep, { buildId });
    await t.action(internal.topicAdviceRun.briefStep, { buildId });
    expect(asked).not.toHaveBeenCalled();
    const saved = await adviceRow(t, buildId);
    expect(saved?.carriedFrom).toBe(last.buildId);
    expect(saved?.advice?.stand).toEqual(["Last month's stand."]);
    expect(saved?.briefs).toEqual(briefs);
  });
});
