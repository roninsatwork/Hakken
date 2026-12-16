import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import schema from "./schema";
import type { Id } from "./_generated/dataModel";
import { useFixedDay } from "@/src/test/realTime";
import { answerPlace, type AiEngine } from "./seoAiEngines";

// Generative Search's Businesses, a business, Your pages and one of your pages
// (docs/plans/active/generative-search-four-pages-plan-2026-11-25.md, F1 to F5): every figure from what the collection
// saved for the company's own list, and nothing from another company's.

const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
type Harness = ReturnType<typeof harness>;
const UK = 2826;
const FIRST = "2026-09-10";
const SECOND = "2026-09-23";
const HANDLES = "where can i buy door handles online";
const KNOBS = "best brass door knobs uk";
const DOOR_PAGE = "https://www.morehandles.co.uk/door-handles.html";
const HOME = "https://morehandles.co.uk/";
const RIVAL_PAGE = "https://handles4u.co.uk/door-handles";
const ELSEWHERE = "https://www.screwfix.com/c/door-handles";

beforeEach(() => useFixedDay("2026-09-30"));
afterEach(() => vi.useRealTimers());

type Said = {
  prompt: string;
  engine: AiEngine;
  day: string;
  named?: Id<"websites">[];
  recommended?: Id<"websites">[];
  links?: string[];
  read?: string[];
  cards?: Array<{ name: string; host?: string; rating?: number; reviews?: number }>;
};

/** One saved answer, as the collection files it: its record, its words, its links and, from an app, what it showed. */
async function said(t: Harness, asker: Id<"websites">, answer: Said) {
  await t.run(async (ctx) => {
    const locationCode = answerPlace(answer.engine, UK);
    const pullId = await ctx.db.insert("seoDataPulls", {
      operationId: "ai_llm_responses", family: "AI Optimization", mode: "LIVE", websiteId: asker, taskArgsJson: "{}",
      status: "READY", tag: `t-${Math.random()}`, attempts: 0, costUsd: 0.01, sandbox: false, submittedAt: Date.now(),
    } as never);
    await ctx.db.insert("aiAnswers", {
      prompt: answer.prompt, engine: answer.engine, locationCode, day: answer.day, pullId,
      named: answer.named ?? [], recommended: answer.recommended ?? [], warnedAgainst: [], createdAt: Date.now(),
    } as never);
    const textId = await ctx.db.insert("aiAnswerTexts", { pullId, prompt: answer.prompt, engine: answer.engine, locationCode, day: answer.day, text: "An answer.", sources: answer.links ?? [], createdAt: Date.now() } as never);
    await ctx.db.insert("aiAnswerIndex", { textId, pullId, prompt: answer.prompt, engine: answer.engine, locationCode, day: answer.day } as never);
    for (const [at, url] of (answer.links ?? []).entries()) {
      await ctx.db.insert("aiCitations", { prompt: answer.prompt, engine: answer.engine, locationCode, day: answer.day, pullId, kind: "SOURCE", mentionedText: url, url, position: at + 1, createdAt: Date.now() } as never);
    }
    if (answer.read || answer.cards) {
      await ctx.db.insert("aiAnswerExtras", { pullId, prompt: answer.prompt, engine: answer.engine, locationCode, day: answer.day, businesses: answer.cards ?? [], read: answer.read ?? [], searches: [] } as never);
    }
  });
}

/** A page of the website cited for a question, as the collection keeps it (`siteCitedPages`). */
async function cited(t: Harness, websiteId: Id<"websites">, url: string, page: string, prompt: string, engine: AiEngine, days: string[]) {
  await t.run(async (ctx) => await ctx.db.insert("siteCitedPages", {
    websiteId, url, page, prompt, engine, locationCode: answerPlace(engine, UK), times: days.length, firstDay: days[0], lastDay: days.at(-1) ?? days[0], updatedAt: Date.now(),
  }));
}

async function setUp() {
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
    for (const prompt of [HANDLES, KNOBS]) {
      await ctx.db.insert("websiteQuestions", { websiteId: own, companyWebsiteId: holdId, prompt, engines: ["chatgpt", "perplexity", "ai_mode"], isActive: true, createdAt: Date.now() } as never);
    }
    const user = async (companyId: Id<"companies">) => await ctx.db.insert("users", { name: "Member", email: `m-${Math.random()}@test.com`, role: "ADMIN" as const, companyId, createdAt: Date.now() });
    return { own, rival, holdId, theirHold, member: await user(shop), outsider: await user(other) };
  });

  // The first check: Perplexity links to the door handles page and a rival's; ChatGPT reads the home page and links elsewhere.
  await said(t, ids.own, { prompt: HANDLES, engine: "perplexity", day: FIRST, named: [ids.own, ids.rival], links: [DOOR_PAGE, RIVAL_PAGE, ELSEWHERE] });
  await said(t, ids.own, { prompt: HANDLES, engine: "chatgpt", day: FIRST, named: [ids.rival], links: [RIVAL_PAGE, ELSEWHERE], read: [HOME, RIVAL_PAGE], cards: [{ name: "Handles4U", host: "handles4u.co.uk", rating: 4.8, reviews: 312 }] });
  // The second: Perplexity links to the door handles page again; ChatGPT reads it and links to it; Google AI Mode shows cards.
  await said(t, ids.own, { prompt: HANDLES, engine: "perplexity", day: SECOND, named: [ids.own], recommended: [ids.own], links: [DOOR_PAGE, ELSEWHERE] });
  await said(t, ids.own, { prompt: HANDLES, engine: "chatgpt", day: SECOND, named: [ids.own, ids.rival], links: [DOOR_PAGE], read: [DOOR_PAGE, HOME], cards: [{ name: "More Handles", host: "morehandles.co.uk" }, { name: "Handles4U", host: "handles4u.co.uk", rating: 4.8, reviews: 312 }] });
  await said(t, ids.own, { prompt: KNOBS, engine: "ai_mode", day: SECOND, named: [ids.rival], links: [ELSEWHERE], cards: [{ name: "Screwfix", host: "screwfix.com", rating: 4.3 }] });
  await cited(t, ids.own, DOOR_PAGE, "/door-handles.html", HANDLES, "perplexity", [FIRST, SECOND]);
  await cited(t, ids.own, DOOR_PAGE, "/door-handles.html", HANDLES, "chatgpt", [SECOND]);

  await t.action(internal.siteListAiDays.syncWindow, { websiteId: ids.own, locationCode: UK, fromDay: "2026-09-01", toDay: "2026-09-30" });
  await t.action(internal.siteListAi.recountList, { holdId: ids.holdId });
  return { t, ...ids, as: t.withIdentity({ subject: ids.member }), outsider: t.withIdentity({ subject: ids.outsider }) };
}

describe("Businesses (F1, F2)", () => {
  test("reads the cards ChatGPT and Google AI Mode showed, with each one's rating, from each question's newest answer", async () => {
    const { as, holdId } = await setUp();
    const cards = await as.query(api.generativeSearch.generativeBusinesses, { siteId: holdId });
    // Newest answers: ChatGPT's on the first question, Google AI Mode's on the second; both showed cards.
    expect(cards).toMatchObject({ answers: 2, showingBusinesses: 2, showingYou: 1 });
    const byName = new Map(cards.rows.map((row) => [row.name, row]));
    expect(byName.get("Handles4U")).toMatchObject({ shownIn: 1, rating: 4.8, you: false });
    expect(byName.get("More Handles")).toMatchObject({ shownIn: 1, you: true });
    expect(byName.get("Screwfix")).toMatchObject({ shownIn: 1, rating: 4.3 });
  });

  test("a rival's page: each newest answer that named it or showed its card, and whether it named you too", async () => {
    const { as, holdId, rival } = await setUp();
    const business = await as.query(api.generativeSearch.generativeBusiness, { siteId: holdId, business: "handles4u.co.uk" });
    expect(business).toMatchObject({ name: "handles4u.co.uk", websiteId: rival, isYou: false, rating: 4.8, reviews: 312, cards: 1, cardAnswers: 2 });
    const rows = new Map(business?.answers.map((row) => [`${row.engine} ${row.prompt}`, row]));
    expect(rows.get(`chatgpt ${HANDLES}`)).toMatchObject({ named: true, card: true, you: true, day: SECOND });
    expect(rows.get(`ai_mode ${KNOBS}`)).toMatchObject({ named: true, card: false, you: false });
    expect(rows.has(`perplexity ${HANDLES}`)).toBe(false);
  });

  test("a business nobody watches opens from its card alone, and one no answer shows says so", async () => {
    const { as, holdId } = await setUp();
    const screwfix = await as.query(api.generativeSearch.generativeBusiness, { siteId: holdId, business: "screwfix.com" });
    expect(screwfix).toMatchObject({ name: "Screwfix", websiteId: null, cards: 1, rating: 4.3 });
    expect(screwfix?.answers).toEqual([expect.objectContaining({ prompt: KNOBS, engine: "ai_mode", named: false, card: true })]);
    expect(await as.query(api.generativeSearch.generativeBusiness, { siteId: holdId, business: "nobody.example" })).toBeNull();
  });
});

describe("Your pages (F3, F4)", () => {
  test("lists each page linked to, from every assistant, beside ChatGPT's reads of it", async () => {
    const { as, holdId } = await setUp();
    const pages = await as.query(api.generativePages.generativePages, { siteId: holdId });
    const byPage = new Map(pages.rows.map((row) => [row.page, row]));
    expect(byPage.get("/door-handles.html")).toMatchObject({ linked: 3, engines: ["chatgpt", "perplexity"], read: 1, readLinked: 1 });
    // The home page was read twice and never linked.
    expect(byPage.get("/")).toMatchObject({ linked: 0, read: 2, readLinked: 0 });
  });

  test("counts who got the links at each check: your pages, your rivals' and every link", async () => {
    const { as, holdId } = await setUp();
    const links = await as.query(api.generativePages.generativeLinks, { siteId: holdId, from: "2026-09-01", to: "2026-09-30", step: "day" });
    expect(links.engines).toEqual(["chatgpt", "perplexity", "ai_mode"]);
    expect(links.steps.map((step) => step.day)).toEqual([FIRST, SECOND]);
    // [check][assistant]: ChatGPT, Perplexity, Google AI Mode.
    expect(links.you).toEqual([[0, 1, 0], [1, 1, 0]]);
    expect(links.rivals).toEqual([[1, 1, 0], [0, 0, 0]]);
    expect(links.links).toEqual([[2, 3, 0], [1, 2, 1]]);
  });

  test("draws a ticked page's links at each check, and refuses more than ten pages", async () => {
    const { as, holdId } = await setUp();
    const drawn = await as.query(api.generativePages.generativePageLinks, { siteId: holdId, from: "2026-09-01", to: "2026-09-30", step: "day", pages: ["/door-handles.html"] });
    expect(drawn.pages).toEqual([{ page: "/door-handles.html", links: [[0, 1, 0], [1, 1, 0]] }]);
    await expect(as.query(api.generativePages.generativePageLinks, { siteId: holdId, from: "2026-09-01", to: "2026-09-30", step: "day", pages: Array.from({ length: 11 }, (_, at) => `/page-${at}`) })).rejects.toThrow(/Up to 10 pages/);
  });

  test("one page: every answer that linked to it or read it, and what ChatGPT linked to in its place", async () => {
    const { as, holdId } = await setUp();
    const home = await as.query(api.generativePages.generativePage, { siteId: holdId, page: "/" });
    expect(home?.answers.map((row) => [row.engine, row.day, row.linked])).toEqual([["chatgpt", SECOND, false], ["chatgpt", FIRST, false]]);
    // In its place: the rival's page and another website's on the first check, your door handles page on the second.
    expect(home?.instead.map((row) => `${row.host} ${row.whose} ${row.times}`).sort()).toEqual(["handles4u.co.uk RIVAL 1", "morehandles.co.uk YOURS 1", "screwfix.com OTHER 1"]);
    const door = await as.query(api.generativePages.generativePage, { siteId: holdId, page: "/door-handles.html" });
    expect(door?.answers.filter((row) => row.linked).map((row) => [row.engine, row.day])).toEqual([["chatgpt", SECOND], ["perplexity", SECOND], ["perplexity", FIRST]]);
    expect(await as.query(api.generativePages.generativePage, { siteId: holdId, page: "/never.html" })).toBeNull();
  });
});

describe("A question's page (F5)", () => {
  test("each answer says how it treated you, your pages it linked to, your pages it read and the cards it showed", async () => {
    const { as, holdId, t } = await setUp();
    const pullId = await t.run(async (ctx) => (await ctx.db.query("aiAnswers").withIndex("by_question", (q) => q.eq("prompt", HANDLES).eq("engine", "chatgpt").eq("locationCode", answerPlace("chatgpt", UK)).eq("day", SECOND)).first())!.pullId);
    const answer = await as.query(api.generativeSearch.generativeAnswer, { siteId: holdId, prompt: HANDLES, pullId });
    expect(answer).toMatchObject({ stance: "NAMED", linked: ["/door-handles.html"], app: { read: ["/"], cards: ["More Handles", "Handles4U"] } });
  });
});

describe("Another company", () => {
  test("tracking the same website, its questions never show or count on your page's screen", async () => {
    // Found on 16 December 2026: a page's screen listed every question that ever linked to the page, whoever tracked it.
    const { t, as, own, holdId, theirHold } = await setUp();
    const SECRET = "who makes the best handles for a listed building";
    await t.run(async (ctx) => {
      const { companyId } = (await ctx.db.get(theirHold))!;
      const alsoOurs = await ctx.db.insert("companyWebsites", { companyId, websiteId: own, relationship: "TRACKED", locationCode: UK, createdAt: Date.now() });
      await ctx.db.insert("websiteQuestions", { websiteId: own, companyWebsiteId: alsoOurs, prompt: SECRET, engines: ["perplexity"], isActive: true, createdAt: Date.now() } as never);
    });
    await said(t, own, { prompt: SECRET, engine: "perplexity", day: SECOND, links: [DOOR_PAGE] });
    await cited(t, own, DOOR_PAGE, "/door-handles.html", SECRET, "perplexity", [SECOND]);

    const door = await as.query(api.generativePages.generativePage, { siteId: holdId, page: "/door-handles.html" });
    expect(door?.answers.map((row) => row.prompt)).not.toContain(SECRET);
    expect(door?.answers.filter((row) => row.linked).map((row) => [row.engine, row.day])).toEqual([["chatgpt", SECOND], ["perplexity", SECOND], ["perplexity", FIRST]]);
    const drawn = await as.query(api.generativePages.generativePageLinks, { siteId: holdId, from: "2026-09-01", to: "2026-09-30", step: "day", pages: ["/door-handles.html"] });
    expect(drawn.pages).toEqual([{ page: "/door-handles.html", links: [[0, 1, 0], [1, 1, 0]] }]);
  });

  test("can't open any of these pages for a website it doesn't hold", async () => {
    const { outsider, holdId } = await setUp();
    await expect(outsider.query(api.generativeSearch.generativeBusinesses, { siteId: holdId })).rejects.toThrow();
    await expect(outsider.query(api.generativeSearch.generativeBusiness, { siteId: holdId, business: "handles4u.co.uk" })).rejects.toThrow();
    await expect(outsider.query(api.generativePages.generativePages, { siteId: holdId })).rejects.toThrow();
    await expect(outsider.query(api.generativePages.generativeLinks, { siteId: holdId, from: "2026-09-01", to: "2026-09-30", step: "day" })).rejects.toThrow();
    await expect(outsider.query(api.generativePages.generativePage, { siteId: holdId, page: "/" })).rejects.toThrow();
  });
});
