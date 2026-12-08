import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { tenantQuery } from "./tenantFunctions";
import { readPageKinds } from "./pageKinds";
import type { SiteReader } from "./siteAccess";
import { MOST_SITES } from "./topicMap";
import { MOST_SUBTOPICS } from "./utils/topicalAuthority";
import { topicKeywords } from "./topicReads";
import { newestBuild } from "./topicScreens";
import { nextCollectionDay } from "./seoCollectionDue";

/**
 * What a measured topic's Questions, AI Overviews and Links screens read beyond `topicScreens.ts` (the Topics canvas,
 * `docs/plans/assets/insights-topics/main.tsx.txt`, boards "questions", "ai" and "links"): Google's page for each of
 * the topic's keywords, as the monthly collection filed it in the build's month, and the classification of each of
 * the website's own pages in the topic. Nothing here asks Google or the AI, and nothing is saved.
 *
 * Google's pages hold no AI Overview's quoted words, only the websites and pages it quotes, so neither does this.
 */

type Reader = SiteReader;

/** A topic's pages looked up for the day each was read: far more than any topic's pages that rank. */
const MOST_PAGES_READ = 500;

/** The websites the AI Overviews chart draws, the most quoted first: the screen says how many were quoted in all. */
export const MOST_QUOTED = 20;

const bare = (host: string) => host.replace(/^www\./, "").toLowerCase();
/** A question as Google's pages are tallied by it (`utils/topicParts.ts`, `questionsBySubtopic`). */
const asAsked = (question: string) => question.trim().toLowerCase();

/** The first day of a build's month, and of the month after: Google's pages read are the ones filed between. */
function monthOf(build: Doc<"insightTopicBuilds">): { from: string; to: string } {
  const [year, month] = build.month.split("-").map(Number);
  const next = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
  return { from: `${build.month}-01`, to: next };
}

/**
 * A measured topic's keywords, each with Google's newest page for it in the build's month, or null for a topic with
 * no map: only measured topics have Google's pages bought.
 */
async function topicSerps(ctx: Reader, build: Doc<"insightTopicBuilds">, topicKey: string) {
  const plan = await ctx.db.query("insightTopicPlans").withIndex("by_build_topic", (q) => q.eq("buildId", build._id).eq("topicKey", topicKey)).first();
  if (!plan?.map) return null;
  const keywords = await topicKeywords(ctx, build._id, topicKey);
  const { from, to } = monthOf(build);
  return await Promise.all(keywords.map(async (row) => ({
    row,
    page: await ctx.db
      .query("siteSerpPages")
      .withIndex("by_keyword_place_day", (q) => q.eq("keyword", row.keyword).eq("locationCode", build.locationCode).gte("day", from).lt("day", to))
      .order("desc")
      .first(),
  })));
}

/**
 * How many of a measured topic's keywords have Google's page this month, and the day of the website's next check when
 * some don't: they're bought in its monthly collection, the one after the topic map is first made (`topicResults.ts`).
 * The AI Overviews and Questions screens say so rather than show "0 of 0" (8 December 2026). Null while there's no
 * build, or the topic isn't measured.
 */
export const topicGoogleChecked = tenantQuery({
  args: { siteId: v.id("companyWebsites"), topicKey: v.string() },
  returns: v.union(v.null(), v.object({
    /** The topic's keywords with Google's page this month. */
    checked: v.number(),
    /** The topic's keywords. */
    keywords: v.number(),
    /** The day of the website's next check, while some keywords have no page; null when it isn't on a schedule. */
    nextCheck: v.union(v.string(), v.null()),
    /** The first and last day Google's pages were saved, said on the AI Overviews and Questions pages; null while none are. */
    days: v.union(v.null(), v.object({ from: v.string(), to: v.string() })),
  })),
  handler: async (ctx, args) => {
    const { site, build } = await newestBuild(ctx, args.siteId);
    if (!build) return null;
    const serps = await topicSerps(ctx, build, args.topicKey);
    if (!serps) return null;
    const days = serps.flatMap((serp) => (serp.page ? [serp.page.day] : [])).sort();
    const checked = days.length;
    return {
      checked,
      keywords: serps.length,
      nextCheck: checked < serps.length ? await nextCollectionDay(ctx, site.hold) : null,
      days: checked ? { from: days[0] as string, to: days.at(-1) as string } : null,
    };
  },
});

/**
 * Google's questions on a measured topic: each as the build filed it into a subtopic, and how many of the topic's
 * keywords Google showed it under. Null while there's no build, or the topic isn't measured.
 */
export const topicQuestions = tenantQuery({
  args: { siteId: v.id("companyWebsites"), topicKey: v.string() },
  returns: v.union(v.null(), v.array(v.object({
    question: v.string(),
    subtopicKey: v.string(),
    /** How many of the topic's keywords Google showed it under, and the most searched of them, null when none this month. */
    times: v.number(),
    shownFor: v.union(v.string(), v.null()),
  }))),
  handler: async (ctx, args) => {
    const { build } = await newestBuild(ctx, args.siteId);
    if (!build) return null;
    const serps = await topicSerps(ctx, build, args.topicKey);
    if (!serps) return null;
    const shown = new Map<string, { times: number; top: { keyword: string; volume: number } }>();
    for (const { row, page } of serps) {
      for (const question of new Set((page?.questions ?? []).map(asAsked))) {
        const held = shown.get(question);
        const top = !held || row.volume > held.top.volume ? { keyword: row.keyword, volume: row.volume } : held.top;
        shown.set(question, { times: (held?.times ?? 0) + 1, top });
      }
    }
    const subtopics = await ctx.db.query("insightSubtopics").withIndex("by_build_topic", (q) => q.eq("buildId", build._id).eq("topicKey", args.topicKey)).take(MOST_SUBTOPICS);
    return subtopics
      .flatMap((subtopic) => subtopic.questions.map((question) => {
        const held = shown.get(asAsked(question));
        return { question, subtopicKey: subtopic.key, times: held?.times ?? 0, shownFor: held?.top.keyword ?? null };
      }))
      .sort((a, b) => b.times - a.times || a.question.localeCompare(b.question));
  },
});

/**
 * Google's AI Overviews on a measured topic's keywords: how many keywords have Google's page this month, each keyword
 * with an AI Overview and the compared websites and your pages it quotes, and the websites quoted most. Null while
 * there's no build, or the topic isn't measured.
 */
export const topicAiOverviews = tenantQuery({
  args: { siteId: v.id("companyWebsites"), topicKey: v.string() },
  returns: v.union(v.null(), v.object({
    /** The topic's keywords with Google's page this month. */
    checked: v.number(),
    /** The keywords with an AI Overview, most searched first. */
    rows: v.array(v.object({
      keyword: v.string(),
      volume: v.number(),
      subtopicKey: v.union(v.string(), v.null()),
      /** The compared websites it quotes, by their hosts in the build. */
      quotes: v.array(v.string()),
      /** Your pages it quotes, by their paths. */
      yourPages: v.array(v.string()),
    })),
    /** The websites quoted most, any website at all, and how many AI Overviews quote each; ties A to Z. */
    quoted: v.array(v.object({ host: v.string(), count: v.number() })),
    /** How many websites the AI Overviews quote in all, so the screen says when the chart draws only the most quoted. */
    quotedTotal: v.number(),
  })),
  handler: async (ctx, args) => {
    const { build } = await newestBuild(ctx, args.siteId);
    if (!build) return null;
    const serps = await topicSerps(ctx, build, args.topicKey);
    if (!serps) return null;
    const own = bare(build.sites[0]?.host ?? "");
    const counts = new Map<string, number>();
    const rows = [];
    for (const { row, page } of serps) {
      if (!page?.features.includes("ai_overview")) continue;
      const domains = new Set(page.aiOverviewDomains.map(bare));
      for (const domain of domains) counts.set(domain, (counts.get(domain) ?? 0) + 1);
      const yourPages = new Set<string>();
      for (const quoted of page.aiOverviewPages ?? []) {
        const at = quoted.indexOf("/");
        const host = at < 0 ? quoted : quoted.slice(0, at);
        if (own && bare(host) === own) yourPages.add(at < 0 ? "/" : quoted.slice(at));
      }
      rows.push({
        keyword: row.keyword,
        volume: row.volume,
        subtopicKey: row.subtopicKey ?? null,
        quotes: build.sites.filter((site) => domains.has(bare(site.host))).map((site) => site.host),
        yourPages: [...yourPages],
      });
    }
    rows.sort((a, b) => b.volume - a.volume || a.keyword.localeCompare(b.keyword));
    const quoted = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, MOST_QUOTED).map(([host, count]) => ({ host, count }));
    return { checked: serps.filter((serp) => serp.page !== null).length, rows, quoted, quotedTotal: counts.size };
  },
});

/**
 * Your pages in a measured topic, each with its classification from the website's own settings (null for one none
 * catches), and the website's classifications. Null while there's no build or the topic has no measures.
 */
export const topicPageKinds = tenantQuery({
  args: { siteId: v.id("companyWebsites"), topicKey: v.string() },
  returns: v.union(v.null(), v.object({
    classifications: v.array(v.string()),
    pages: v.array(v.object({ page: v.string(), classification: v.union(v.string(), v.null()) })),
    /** The first and last day the pages were read for the topic in the build's month, said on the Links page; null when none were. */
    readDays: v.union(v.null(), v.object({ from: v.string(), to: v.string() })),
  })),
  handler: async (ctx, args) => {
    const { site, build } = await newestBuild(ctx, args.siteId);
    if (!build) return null;
    const ownId: Id<"websites"> | undefined = build.sites[0]?.websiteId;
    const parts = await ctx.db.query("insightTopicParts").withIndex("by_build_topic", (q) => q.eq("buildId", build._id).eq("topicKey", args.topicKey)).take(MOST_SITES);
    const mine = parts.find((part) => part.websiteId === ownId);
    if (!mine) return null;
    const kinds = await readPageKinds(ctx, site.hold._id, { pages: mine.pages });
    const read: string[] = [];
    for (const page of mine.pages.slice(0, MOST_PAGES_READ)) {
      const row = await ctx.db.query("topicPageReads").withIndex("by_url_month", (q) => q.eq("url", page).eq("month", build.month)).first();
      if (row?.status === "READ") read.push(new Date(row.readAt).toISOString().slice(0, 10));
    }
    read.sort();
    return {
      classifications: kinds?.choices.map((choice) => choice.name) ?? [],
      pages: mine.pages.map((page) => ({ page, classification: kinds ? kinds.nameOf(kinds.kindOf(page)) : null })),
      readDays: read.length ? { from: read[0] as string, to: read.at(-1) as string } : null,
    };
  },
});
