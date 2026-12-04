import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import { useFixedDay } from "@/src/test/realTime";
import { withoutMoney } from "./assistantKeywordResearchReads";
import { RESEARCH_EYES, RESEARCH_MONEY, competitorsEye, keywordEye, listEye, listsEye, lookUpEye, pastEye, researchNamesFrom } from "./utils/sees/eyeData/keywordResearch";
import { pageDataFor } from "./utils/sees/pageData";
import { englishWords } from "./utils/sees/serverWords";
import { toolOfferedWith } from "./utils/assistantToolFeatures";
import { MENU_FEATURES } from "./utils/coreModules";

/**
 * Ask Hakken's `read_keyword_research` (keyword-research-ask-hakken-plan-2026-12-03.md): each of Keyword research's pages
 * read through the page's own read, so the figures in an answer are the figures the page shows; another company's lookup
 * or list refused; no money, no Google result's title and no AI assistant's words reaching the chat; offered only where
 * Visibility is switched on. Every figure here is saved beforehand: nothing asks Google, and nothing is bought.
 */
const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
type Harness = ReturnType<typeof harness>;

beforeEach(() => useFixedDay());
afterEach(() => vi.useRealTimers());

const UK = 2826;
const names = researchNamesFrom(englishWords("keywordResearch"), englishWords("sites.common.intents"));

/** A company with its own website, ronins.co.uk, a competitor it tracks, a member signed in, and saved lookups and a list. */
async function company(t: Harness, name: string, host: string, rival: string) {
  const ids = await t.run(async (ctx) => {
    const now = Date.now();
    const companyId = await ctx.db.insert("companies", { name, createdAt: now });
    const websiteId = await ctx.db.insert("websites", { host, displayHost: host, firstSeenAt: now });
    const siteId = await ctx.db.insert("companyWebsites", { companyId, websiteId, relationship: "OWNED", createdAt: now });
    const rivalWebsiteId = await ctx.db.insert("websites", { host: rival, displayHost: rival, firstSeenAt: now });
    await ctx.db.insert("companyWebsites", { companyId, websiteId: rivalWebsiteId, relationship: "TRACKED", againstWebsiteId: websiteId, createdAt: now } as never);
    const userId = await ctx.db.insert("users", { name: "Anthony", email: `a-${Math.random()}@test.com`, role: "USER", companyId, createdAt: now });
    const lookup = async (text: string, at: number) => await ctx.db.insert("keywordLookups", {
      companyId, keyword: text.toLowerCase(), text, locationCode: UK, companyWebsiteId: siteId, createdAt: at, openedAt: at,
      overview: "READY", results: "READY", ideas: "READY", answers: "READY", spentUsd: 0.07,
    });
    const designId = await lookup("Web design agency", now - 2_000);
    const seoId = await lookup("SEO London", now - 1_000);
    const listId = await ctx.db.insert("researchLists", { companyId, name: `${name} keywords`, companyWebsiteId: siteId, createdAt: now, updatedAt: now });
    for (const [keyword, text] of [["web design agency", "Web design agency"], ["seo london", "SEO London"]]) {
      await ctx.db.insert("researchListKeywords", { listId, companyId, keyword, text, locationCode: UK, addedAt: now });
    }
    return { companyId, siteId, userId, designId, seoId, listId, rivalWebsiteId };
  });
  return { ...ids, as: t.withIdentity({ subject: ids.userId }) };
}

/** What every company's lookups read: each keyword's figures, Google's top results, ideas and what the AI says, saved once. */
async function savedResearch(t: Harness, rivalWebsiteId: Id<"websites">) {
  await t.run(async (ctx) => {
    const boughtAt = Date.now() - 60_000;
    const months = Array.from({ length: 24 }, (_, index) => ({ month: `20${24 + Math.floor((index + 11) / 12)}-${String(((index + 11) % 12) + 1).padStart(2, "0")}`, volume: 3000 + index * 10 }));
    for (const [keyword, volume, difficulty] of [["web design agency", 3600, 64], ["seo london", 1900, 41]] as const) {
      await ctx.db.insert("researchKeywords", {
        keyword, locationCode: UK, boughtAt, sandbox: false, searchVolume: volume, cpc: 6.2, competitionLevel: "HIGH", difficulty,
        intent: "commercial", monthly: months, serpKinds: ["organic"], resultsCount: 1_000_000, topTenLinkingSites: 180, topTenDomainStrength: 40,
      });
      await ctx.db.insert("researchSerps", {
        keyword, locationCode: UK, boughtAt, sandbox: false, detailsBoughtAt: boughtAt,
        results: [
          { position: 1, url: "https://agency.example/web/", domain: "agency.example", title: "The best agency in the land" },
          { position: 3, url: "https://lightflows.co.uk/web/", domain: "lightflows.co.uk", title: "Lightflows web design" },
          { position: 14, url: "https://ronins.co.uk/web-design/", domain: "ronins.co.uk", title: "Ronins web design" },
        ],
        pages: [{ url: "https://agency.example/web/", strength: 52, linkingSites: 310, visits: 940, keywords: 120, topKeyword: "web agency" }],
      });
      await ctx.db.insert("researchIdeas", {
        keyword, locationCode: UK, kind: "TERMS", boughtAt, sandbox: false, limit: 100, total: 2,
        rows: [{ keyword: `cheap ${keyword}`, volume: 500, difficulty: 30, intent: "commercial", cpc: 2.4 }, { keyword: `best ${keyword}`, volume: 400, difficulty: 35, intent: "commercial", cpc: 3.1 }],
      });
      await ctx.db.insert("researchAnswers", {
        keyword, locationCode: UK, boughtAt, sandbox: false, question: `Who is the best ${keyword}?`,
        engines: [{ engine: "chatgpt", answered: true, answer: "Lightflows is a lovely choice for this.", named: [{ websiteId: rivalWebsiteId, host: "lightflows.co.uk" }], cited: [{ url: "https://lightflows.co.uk/web/", host: "lightflows.co.uk" }] }],
        overviewSearches: [{ query: keyword, times: 3 }],
      });
    }
  });
}

const read = async (t: Harness, companyId: Id<"companies">, args: { screen: "lookUp" | "past" | "keyword" | "competitors" | "competitor" | "lists" | "list"; key?: string; website?: string; competitor?: string }) =>
  await t.query(internal.assistantKeywordResearchReads.keywordResearchScreenInternal, { companyId, ...args });

/** A page's figures as the eye and the tool hand them over: cut as the eye cuts them, never money. */
const handed = (eye: keyof typeof RESEARCH_EYES, figures: unknown) => pageDataFor(withoutMoney(figures), RESEARCH_EYES[eye]);

/** Every key in a value, at any depth. */
function keysOf(value: unknown, into = new Set<string>()): Set<string> {
  if (Array.isArray(value)) for (const item of value) keysOf(item, into);
  else if (value && typeof value === "object") {
    for (const [key, inner] of Object.entries(value as Record<string, unknown>)) {
      into.add(key);
      keysOf(inner, into);
    }
  }
  return into;
}

describe("Ask Hakken reads Keyword research through the pages' own reads", () => {
  test("each page's figures are the page's own, with its address", async () => {
    const t = harness();
    const ronins = await company(t, "Ronins", "ronins.co.uk", "lightflows.co.uk");
    await savedResearch(t, ronins.rivalWebsiteId);
    const { as, companyId } = ronins;

    const [lookups, lists, overview, starts, list] = await Promise.all([
      as.query(api.keywordResearch.pastLookups, {}),
      as.query(api.keywordResearch.researchLists, {}),
      as.query(api.keywordResearch.lookupOverview, { lookupId: ronins.designId }),
      as.query(api.keywordResearchCompetitors.competitorStarts, { siteId: ronins.siteId }),
      as.query(api.keywordResearch.researchList, { listId: ronins.listId }),
    ]);

    const lookUp = await read(t, companyId, { screen: "lookUp" });
    expect(lookUp).toMatchObject({ ok: true, link: "/app/keyword-research", figures: handed("lookUp", lookUpEye(lookups, lists, names)) });
    const past = await read(t, companyId, { screen: "past" });
    expect(past).toMatchObject({ ok: true, link: "/app/keyword-research/past", figures: handed("past", pastEye(lookups, names)) });
    expect(past.figures).toMatchObject({ lookups: 2, rows: [{ name: "SEO London", volume: 1900, difficulty: 41, intent: "Commercial", position: 14 }, { name: "Web design agency" }] });

    // A keyword by its words, whatever their case and spacing, or by its lookup's id from the page's address.
    const byWords = await read(t, companyId, { screen: "keyword", key: "  web   DESIGN agency " });
    const byId = await read(t, companyId, { screen: "keyword", key: ronins.designId });
    expect(byWords).toEqual(byId);
    expect(byWords).toMatchObject({ ok: true, link: `/app/keyword-research/${ronins.designId}`, figures: handed("keyword", keywordEye(overview!, names)) });
    expect(byWords.figures).toMatchObject({ keyword: "Web design agency", volume: 3600, difficulty: 64, website: "ronins.co.uk", position: 14, competitors: [{ name: "lightflows.co.uk", position: 3 }] });

    const competitors = await read(t, companyId, { screen: "competitors" });
    expect(competitors).toMatchObject({ ok: true, link: `/app/keyword-research/competitors?site=${ronins.siteId}`, figures: handed("competitors", competitorsEye(starts, "ronins.co.uk")) });

    expect(await read(t, companyId, { screen: "lists" })).toMatchObject({ ok: true, figures: handed("lists", listsEye(lists)) });
    const byName = await read(t, companyId, { screen: "list", key: "ronins KEYWORDS" });
    expect(byName).toMatchObject({ ok: true, link: `/app/keyword-research/lists/${ronins.listId}`, figures: handed("list", listEye(list!, names)) });
    expect(byName.figures).toMatchObject({ keywords: 2, volume: 5500, website: "ronins.co.uk" });
  });

  test("a keyword's read holds Google's results, where you and each competitor sit, its ideas and who the AI names, at no cost", async () => {
    const t = harness();
    const ronins = await company(t, "Ronins", "ronins.co.uk", "lightflows.co.uk");
    await savedResearch(t, ronins.rivalWebsiteId);

    const answer = await read(t, ronins.companyId, { screen: "keyword", key: "seo london" });
    expect(answer.ok).toBe(true);
    expect(answer.figures).toMatchObject({
      googleResults: { rows: [{ position: 1, name: "agency.example", strength: 52, traffic: 940 }, { position: 3, name: "lightflows.co.uk", who: "tracked website" }, { position: 14, name: "ronins.co.uk", who: "you" }] },
      whereYouAre: [{ name: "ronins.co.uk", who: "you", position: 14 }, { name: "lightflows.co.uk", who: "tracked website", position: 3 }],
      ideas: { matchingTerms: { held: 2, rows: [{ name: "cheap seo london", volume: 500 }, { name: "best seo london" }] } },
      whatTheAiSays: { answered: 1, nameYou: 0, nameARival: 1, rivalMost: "lightflows.co.uk", assistants: [{ assistant: "chatgpt", competitorsNamed: ["lightflows.co.uk"], pagesCited: 1 }] },
    });
    // Words from the open web stay behind: no result's title, no assistant's answer.
    const text = JSON.stringify(answer);
    expect(text).not.toContain("The best agency in the land");
    expect(text).not.toContain("lovely choice");
    // Nothing was bought or asked for: no run started, no lookup changed.
    const after = await t.run(async (ctx) => ({ runs: (await ctx.db.query("agentRuns").collect()).length, jobs: (await ctx.db.query("researchJobs").collect()).length }));
    expect(after).toEqual({ runs: 0, jobs: 0 });
  });

  test("no money reaches the chat on any page", async () => {
    const t = harness();
    const ronins = await company(t, "Ronins", "ronins.co.uk", "lightflows.co.uk");
    await savedResearch(t, ronins.rivalWebsiteId);
    for (const args of [
      { screen: "lookUp" }, { screen: "past" }, { screen: "keyword", key: "web design agency" }, { screen: "competitors" },
      { screen: "lists" }, { screen: "list", key: "Ronins keywords" },
    ] as const) {
      const answer = await read(t, ronins.companyId, args);
      expect(answer.ok, args.screen).toBe(true);
      const keys = keysOf(answer);
      expect(RESEARCH_MONEY.filter((key) => keys.has(key)), args.screen).toEqual([]);
      // What the lookup cost (0.07), what a click costs (6.2) and an idea's click (2.4) are nowhere.
      expect(JSON.stringify(answer), args.screen).not.toMatch(/0\.07|6\.2|2\.4|3\.1/);
    }
  });

  test("another company's lookup and list are refused, by id and by name", async () => {
    const t = harness();
    const ronins = await company(t, "Ronins", "ronins.co.uk", "lightflows.co.uk");
    const other = await company(t, "Other", "other.example", "rival.example");
    await savedResearch(t, ronins.rivalWebsiteId);

    expect(await read(t, ronins.companyId, { screen: "keyword", key: other.designId })).toEqual({ ok: false, problem: "That lookup is not one of this company's." });
    expect(await read(t, ronins.companyId, { screen: "list", key: other.listId })).toEqual({ ok: false, problem: "That research list is not one of this company's." });
    const byName = await read(t, ronins.companyId, { screen: "list", key: "Other keywords" });
    expect(byName).toMatchObject({ ok: false });
    expect(JSON.stringify(byName)).not.toContain(other.listId);
    // Another company's website is not one to read competitors for.
    expect(await read(t, ronins.companyId, { screen: "competitors", website: "other.example" })).toMatchObject({ ok: false });
    // Each company's Look up counts its own lookups and lists only.
    expect((await read(t, other.companyId, { screen: "lookUp" })).figures).toMatchObject({ lookups: 2, lists: 1 });
  });

  test("a keyword never looked up is not looked up: the answer says so and names the newest", async () => {
    const t = harness();
    const ronins = await company(t, "Ronins", "ronins.co.uk", "lightflows.co.uk");
    const answer = await read(t, ronins.companyId, { screen: "keyword", key: "plumbers in leeds" });
    expect(answer).toMatchObject({ ok: false });
    expect(answer.problem).toContain("SEO London, Web design agency");
    expect(await t.run(async (ctx) => (await ctx.db.query("keywordLookups").collect()).length)).toBe(2);
  });

  test("offered only where Visibility is switched on, as the pages are", () => {
    expect(toolOfferedWith("assistant.keywordResearch", [MENU_FEATURES.visibility])).toBe(true);
    expect(toolOfferedWith("assistant.keywordResearch", [MENU_FEATURES.searchConsole, MENU_FEATURES.googleAnalytics])).toBe(false);
  });
});
