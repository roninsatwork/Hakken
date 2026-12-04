import { v } from "convex/values";
import { internalQuery, type QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { ownWebsites, readLookupOverview, readLookupResults, readPastLookups, readResearchList, readResearchLists } from "./keywordResearch";
import { readCompetitorGap, readCompetitorStarts } from "./keywordResearchCompetitors";
import { KINDS, readLookupIdeas } from "./keywordResearchIdeas";
import { readLookupAnswers } from "./keywordResearchAnswers";
import type { SiteReader } from "./siteAccess";
import { pageDataFor } from "./utils/sees/pageData";
import { englishWords } from "./utils/sees/serverWords";
import {
  RESEARCH_EYES,
  RESEARCH_MONEY,
  RESEARCH_SCREENS,
  competitorEye,
  competitorsEye,
  keywordEye,
  listEye,
  listsEye,
  lookUpEye,
  pastEye,
  researchNamesFrom,
  researchResultRow,
  type ResearchNames,
} from "./utils/sees/eyeData/keywordResearch";

/**
 * Keyword research's seven pages, as Ask Hakken reads them (keyword-research-ask-hakken-plan-2026-12-03.md; Anthony,
 * 3 December 2026: "lets do this"). Each screen is read through the very function its page reads through
 * (`readPastLookups`, `readLookupOverview`, `readCompetitorStarts`, …), for the conversation's company, and built into
 * figures by the same builders the pages hand their eye (`eyeData/keywordResearch.ts`), so a figure in an answer is the
 * figure on the screen, with the screen's address to check it.
 *
 * Only what is saved: nothing here asks Google or our data supplier, and nothing buys a lookup, an idea or an AI answer
 * (the pages that buy on opening, Google's results, Keyword ideas and What the AI says, are read from what they already
 * hold). Never money: what a click costs advertisers, what a lookup cost and what a keyword costs in credits stay behind,
 * and `withoutMoney` holds that at every depth. Nor words from the open web: a result's title and an AI assistant's
 * answer stay behind too, only who it names and how many pages it cites.
 */

type AskScreen = (typeof RESEARCH_SCREENS)[number];

const MONEY = new Set<string>(RESEARCH_MONEY);
/** At most this many businesses one AI answer names, beside the website's own place among them. */
const NAMED_SHOWN = 10;
/** The most lookups of one keyword read to find its newest: one a country, and Keyword research looks up in a few. */
const SAME_KEYWORD_READ = 50;
/** How many of the newest keywords a "not found" answer offers instead. */
const OFFERED = 10;

/** An answer without its money fields, at every depth. */
export function withoutMoney(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutMoney);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value as Record<string, unknown>).filter(([key]) => !MONEY.has(key)).map(([key, inner]) => [key, withoutMoney(inner)]));
}

/** Search intents and verdicts named as the English screens name them. */
const englishNames = (): ResearchNames => researchNamesFrom(englishWords("keywordResearch"), englishWords("sites.common.intents"));

/** A keyword as Keyword research keeps it: trimmed, one space, lower case. */
const keywordKey = (words: string) => words.trim().replace(/\s+/g, " ").toLowerCase();
/** A website's address without its scheme, "www." or path. */
const bareHost = (address: string) => address.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");

/** A tenant read's context for the conversation's company: the competitor reads check the website is the company's. */
const readerOf = (ctx: QueryCtx, companyId: Id<"companies">): SiteReader & QueryCtx => ({ ...ctx, companyId }) as SiteReader & QueryCtx;

type Found<T> = { ok: true; value: T } | { ok: false; problem: string };

/** The company's lookup by its id from a page's address, or by its keyword: the newest lookup of those words. */
async function lookupFor(ctx: QueryCtx, companyId: Id<"companies">, key: string | undefined): Promise<Found<Id<"keywordLookups">>> {
  if (!key) return { ok: false, problem: "Name the keyword to read: its words, or the lookup's id from the page's address." };
  const asId = ctx.db.normalizeId("keywordLookups", key.trim());
  if (asId) {
    const lookup = await ctx.db.get(asId);
    return lookup && lookup.companyId === companyId ? { ok: true, value: asId } : { ok: false, problem: "That lookup is not one of this company's." };
  }
  // One lookup a country at most: a handful of rows, bounded all the same.
  const matches = await ctx.db.query("keywordLookups").withIndex("by_company_keyword_place", (q) => q.eq("companyId", companyId).eq("keyword", keywordKey(key))).take(SAME_KEYWORD_READ);
  const newest = matches.sort((left, right) => right.openedAt - left.openedAt)[0];
  if (newest) return { ok: true, value: newest._id };
  const recent = await ctx.db.query("keywordLookups").withIndex("by_company_opened", (q) => q.eq("companyId", companyId)).order("desc").take(OFFERED);
  return {
    ok: false,
    problem: `"${key}" hasn't been looked up. Keyword research reads only keywords already looked up, and never looks one up itself. The newest: ${recent.map((row) => row.text).join(", ") || "none yet"}.`,
  };
}

/** The company's research list by its id from a page's address, or by its name. */
async function listFor(ctx: QueryCtx, companyId: Id<"companies">, key: string | undefined): Promise<Found<Id<"researchLists">>> {
  const lists = await ctx.db.query("researchLists").withIndex("by_company_updated", (q) => q.eq("companyId", companyId)).order("desc").take(200);
  const names = lists.map((row) => row.name).join(", ") || "none yet";
  if (!key) return { ok: false, problem: `Name the research list to read. This company's lists: ${names}.` };
  const asId = ctx.db.normalizeId("researchLists", key.trim());
  if (asId) {
    const list = await ctx.db.get(asId);
    return list && list.companyId === companyId ? { ok: true, value: asId } : { ok: false, problem: "That research list is not one of this company's." };
  }
  const found = lists.find((row) => row.name.trim().toLowerCase() === key.trim().toLowerCase());
  return found ? { ok: true, value: found._id } : { ok: false, problem: `"${key}" is not one of this company's research lists. Its lists: ${names}.` };
}

/** One of the company's own websites, by its address; its first, as the Competitors page opens on, where none is named. */
async function websiteFor(ctx: QueryCtx, companyId: Id<"companies">, website: string | undefined): Promise<Found<{ siteId: Id<"companyWebsites">; host: string }>> {
  const own = await ownWebsites(ctx, companyId);
  if (own.length === 0) return { ok: false, problem: "This company has no website of its own yet, so it has no tracked websites to read." };
  if (!website) return { ok: true, value: own[0] };
  const found = own.find((row) => bareHost(row.host) === bareHost(website));
  return found ? { ok: true, value: found } : { ok: false, problem: `${website} is not one of this company's own websites. Its websites: ${own.map((row) => row.host).join(", ")}.` };
}

/**
 * Everything a keyword's pages hold beside its own page, read through their own reads at no cost: Google's results
 * (the top ten with what is held of each, and where the website and each tracked competitor sit in the top 100), the
 * three kinds of idea, and what the AI assistants say — who they name and cite, never their words.
 */
async function keywordExtras(ctx: QueryCtx, companyId: Id<"companies">, lookupId: Id<"keywordLookups">, names: ResearchNames) {
  const [results, ideas, answers] = await Promise.all([
    readLookupResults(ctx, companyId, lookupId),
    Promise.all(KINDS.map(async (kind) => [kind, await readLookupIdeas(ctx, companyId, lookupId, kind)] as const)),
    readLookupAnswers(ctx, companyId, lookupId),
  ]);
  const who = (code: "YOU" | "RIVAL" | null) => (code === "YOU" ? "you" : code === "RIVAL" ? "tracked website" : null);
  const ideaWords: Record<(typeof KINDS)[number], string> = { TERMS: "matchingTerms", QUESTIONS: "questions", ALSO_RANK: "alsoRankFor" };
  return {
    googleResults: results && results.rows.length > 0
      ? {
          ...(results.checkedAt ? { checkedOn: new Date(results.checkedAt).toISOString().slice(0, 10) } : {}),
          ...(results.from ? { askedFrom: results.from } : {}),
          rows: results.rows.map((row) => ({ ...researchResultRow(row), ...(who(row.who) ? { who: who(row.who) } : {}), ...(row.topKeyword ? { topKeyword: row.topKeyword } : {}) })),
        }
      : null,
    // Where the website and each tracked competitor sit in Google's top 100, held from the lookup's first purchase.
    whereYouAre: (results?.beyond ?? []).map((row) => ({
      name: row.domain,
      who: who(row.who),
      position: row.position,
      ...(row.position === null && results?.checkedAt ? { notInTop100: true } : {}),
      ...(row.url ? { page: row.url.replace(/^https?:\/\/(www\.)?/, "") } : {}),
    })),
    ideas: Object.fromEntries(ideas.map(([kind, read]) => [ideaWords[kind], read && read.rows.length > 0
      ? {
          held: read.counts[kind],
          rows: read.rows.map((row) => ({ name: row.keyword, volume: row.volume, difficulty: row.difficulty, intent: names.intent(row.intent), position: row.position, ...(row.page ? { page: row.page } : {}) })),
        }
      : null])),
    whatTheAiSays: answers && answers.figures
      ? {
          ...(answers.question ? { question: answers.question } : {}),
          ...answers.figures,
          assistants: answers.engines.map((engine) => ({
            assistant: engine.engine,
            answered: engine.answered,
            yourPlace: engine.yourPlace,
            competitorsNamed: engine.rivalsNamed,
            businessesNamed: engine.named.slice(0, NAMED_SHOWN).map((entry) => entry.host),
            pagesCited: engine.cited.length,
            yourPagesCited: engine.citedYours,
          })),
          mostNamed: answers.mostNamed.map((row) => ({ name: row.host, who: who(row.who), answers: row.count })),
          aiOverviewSearches: answers.searches.map((row) => ({ search: row.query, times: row.times, ...(row.page ? { yourPage: row.page } : {}) })),
        }
      : null,
  };
}

/** One screen's figures, through its page's own reads, and the screen's address. */
async function screenFigures(ctx: QueryCtx, companyId: Id<"companies">, screen: AskScreen, args: { key?: string; website?: string; competitor?: string }): Promise<Found<{ figures: unknown; link: string }>> {
  const names = englishNames();
  switch (screen) {
    case "lookUp": {
      const [lookups, lists] = await Promise.all([readPastLookups(ctx, companyId), readResearchLists(ctx, companyId)]);
      return { ok: true, value: { figures: lookUpEye(lookups, lists, names), link: "/app/keyword-research" } };
    }
    case "past":
      return { ok: true, value: { figures: pastEye(await readPastLookups(ctx, companyId), names), link: "/app/keyword-research/past" } };
    case "keyword": {
      const found = await lookupFor(ctx, companyId, args.key);
      if (!found.ok) return found;
      const lookup = await readLookupOverview(ctx, companyId, found.value);
      if (!lookup) return { ok: false, problem: "That lookup is not one of this company's." };
      return { ok: true, value: { figures: { ...keywordEye(lookup, names), ...(await keywordExtras(ctx, companyId, found.value, names)) }, link: `/app/keyword-research/${found.value}` } };
    }
    case "competitors": {
      const site = await websiteFor(ctx, companyId, args.website);
      if (!site.ok) return site;
      const starts = await readCompetitorStarts(readerOf(ctx, companyId), site.value.siteId);
      return { ok: true, value: { figures: competitorsEye(starts, site.value.host), link: `/app/keyword-research/competitors?site=${site.value.siteId}` } };
    }
    case "competitor": {
      const site = await websiteFor(ctx, companyId, args.website);
      if (!site.ok) return site;
      const starts = await readCompetitorStarts(readerOf(ctx, companyId), site.value.siteId);
      const rivals = starts.rivals.map((rival) => rival.host).join(", ") || "none yet";
      // The competitor named, else the one with the biggest content gap, as the Competitors page's eye opens on.
      const rival = args.competitor
        ? starts.rivals.find((row) => bareHost(row.host) === bareHost(args.competitor!))
        : [...starts.rivals].sort((left, right) => (right.gap ?? -1) - (left.gap ?? -1))[0];
      if (!rival) return { ok: false, problem: `${args.competitor ?? "That website"} is not one of ${site.value.host}'s tracked websites. Its tracked websites: ${rivals}.` };
      const gap = await readCompetitorGap(readerOf(ctx, companyId), site.value.siteId, rival.rivalSiteId);
      if (!gap) return { ok: false, problem: `${rival.host} is not one of ${site.value.host}'s tracked websites. Its tracked websites: ${rivals}.` };
      return { ok: true, value: { figures: competitorEye(gap, names), link: `/app/keyword-research/competitor/${rival.rivalSiteId}?site=${site.value.siteId}` } };
    }
    case "lists":
      return { ok: true, value: { figures: listsEye(await readResearchLists(ctx, companyId)), link: "/app/keyword-research/lists" } };
    case "list": {
      const found = await listFor(ctx, companyId, args.key);
      if (!found.ok) return found;
      const list = await readResearchList(ctx, companyId, found.value);
      if (!list) return { ok: false, problem: "That research list is not one of this company's." };
      return { ok: true, value: { figures: listEye(list, names), link: `/app/keyword-research/lists/${found.value}` } };
    }
  }
}

export const keywordResearchScreenInternal = internalQuery({
  args: {
    companyId: v.id("companies"),
    screen: v.union(...RESEARCH_SCREENS.map((screen) => v.literal(screen))),
    /** A keyword's words or its lookup's id (`keyword`); a list's name or id (`list`). */
    key: v.optional(v.string()),
    /** One of the company's own websites, for its competitors; its first where none is named. */
    website: v.optional(v.string()),
    /** A competitor's address, for its own page; the one with the biggest content gap where none is named. */
    competitor: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const read = await screenFigures(ctx, args.companyId, args.screen, args);
    if (!read.ok) return { ok: false, problem: read.problem };
    return {
      ok: true,
      screen: args.screen,
      // Cut as the eye cuts a page's figures: each list to its first rows, a long page to fit.
      figures: pageDataFor(withoutMoney(read.value.figures), RESEARCH_EYES[args.screen]),
      link: read.value.link,
    };
  },
});
