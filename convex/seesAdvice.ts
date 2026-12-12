import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { internalMutation, internalQuery, type QueryCtx } from "./_generated/server";
import { keyTopicsOf } from "./keyTopics";
import { readReviews } from "./localReviews";
import { standingOf } from "./topicAdvice";
import { lastBuild, TOPICS_ROLE } from "./topicMap";
import { lastMapBuild, mapPageOf } from "./topicalMaps";
import { seesAdviceValidator, type AdviceTarget, type SeesAdvice } from "./utils/sees/advice";
import { meaningWrittenFor, rolloutWords, type MeaningStory } from "./utils/sees/meaning";
import { INSIGHTS_LEAD_ROLE } from "./utils/agentRoles";
import { memberValidator, teamMember } from "./insightsTeam";
import { WHOLE_WEBSITE } from "./utils/topicCounts";
import { writtenFor } from "./utils/topicalMapsBrief";

/**
 * Where the eye's advice is kept, and what's kept there now (advice-in-ask-hakken-2026-12-12.md). What to do is kept on the
 * key topic's row of the month's topic build (`insightGroupAdvice`), until the key topics are sorted again or the next
 * month's build. What a page needs, or what to change on it, is kept on the page's row of the newest map
 * (`insightMapPages.brief`), until its searches or its page change. What a Reading room story means for the website is
 * kept beside the story (`readingMeanings`), until the story's words change. Each is the website's, so a second press, by
 * anyone, reads what's kept and costs nothing.
 */

type Reader = { db: QueryCtx["db"] };

export const adviceTargetValidator = v.union(
  v.object({ kind: v.literal("TOPIC"), groupKey: v.string() }),
  v.object({ kind: v.literal("WEBSITE") }),
  v.object({ kind: v.literal("MAP_PAGE"), groupKey: v.string(), pageKey: v.string() }),
  v.object({ kind: v.literal("REVIEW"), review: v.string() }),
  v.object({ kind: v.literal("STORY"), story: v.string() }),
  v.object({ kind: v.literal("ARTICLE"), article: v.string() }),
);

const meaningStoryValidator = v.object({
  kind: v.string(), title: v.string(), from: v.string(), published: v.string(), summary: v.string(), background: v.string(), rollout: v.string(),
});

export const adviceDueValidator = v.union(
  v.object({ kind: v.literal("TOPIC"), buildId: v.id("insightTopicBuilds"), groupKey: v.string(), standing: v.string(), advice: v.union(v.null(), seesAdviceValidator) }),
  v.object({ kind: v.literal("WEBSITE"), buildId: v.id("insightTopicBuilds"), advice: v.union(v.null(), seesAdviceValidator) }),
  v.object({ kind: v.literal("MAP_PAGE"), buildId: v.id("insightMapBuilds"), pageId: v.id("insightMapPages"), advice: v.union(v.null(), seesAdviceValidator) }),
  v.object({
    kind: v.literal("REVIEW"),
    listingId: v.id("listings"),
    business: v.string(),
    review: v.object({ id: v.string(), stars: v.number(), text: v.string(), name: v.union(v.string(), v.null()) }),
    advice: v.union(v.null(), seesAdviceValidator),
  }),
  v.object({
    kind: v.literal("MEANING"),
    storyId: v.union(v.id("newsItems"), v.id("libraryArticles")),
    story: meaningStoryValidator,
    host: v.string(),
    websiteId: v.id("websites"),
    /** The story's words as they are now: a meaning kept for other words is written again. */
    writtenFor: v.string(),
    advice: v.union(v.null(), seesAdviceValidator),
  }),
);

export type AdviceDue = typeof adviceDueValidator.type;

/**
 * Where a press's advice goes and what's kept there now, or null where the eye gives its usual answer on this page: a
 * website with no key topics, a group that isn't one, a page you have, or nothing made yet.
 */
export async function adviceDueOf(ctx: Reader, holdId: Id<"companyWebsites">, target: AdviceTarget): Promise<AdviceDue | null> {
  if (target.kind === "REVIEW") return await reviewDueOf(ctx, holdId, target.review);
  if (target.kind === "STORY" || target.kind === "ARTICLE") return await meaningDueOf(ctx, holdId, target);
  if (target.kind === "MAP_PAGE") {
    const build = await lastMapBuild(ctx, holdId);
    if (!build) return null;
    const row = await mapPageOf(ctx, build._id, target.groupKey, target.pageKey);
    if (!row || (row.status !== "WRITE" && row.status !== "IMPROVE")) return null;
    const brief = row.brief && row.brief.writtenFor === writtenFor({ status: row.status, page: row.page ?? null, searches: row.searches }) ? row.brief : null;
    const advice: SeesAdvice | null = brief
      ? { kind: "BRIEF", status: row.status, pageKind: row.kind, who: brief.who, headings: brief.headings, questions: brief.questions, words: brief.words, proof: brief.proof, change: brief.change }
      : null;
    return { kind: "MAP_PAGE", buildId: build._id, pageId: row._id, advice };
  }
  const build = await lastBuild(ctx, holdId);
  // A website with no key topics has no one to write What to do: the eye gives its usual answer.
  const keyTopics = build ? await keyTopicsOf(ctx, holdId) : [];
  if (!build || !keyTopics.length) return null;
  const groupKey = target.kind === "TOPIC" ? target.groupKey : WHOLE_WEBSITE;
  const held = await ctx.db.query("insightGroupAdvice").withIndex("by_build_group", (q) => q.eq("buildId", build._id).eq("groupKey", groupKey)).first();
  if (target.kind === "WEBSITE") return { kind: "WEBSITE", buildId: build._id, advice: held?.steps ? { kind: "STEPS", stand: [], steps: held.steps } : null };
  let name: string | null = null;
  for await (const group of ctx.db.query("insightTopicGroups").withIndex("by_build", (q) => q.eq("buildId", build._id))) {
    if (group.key === groupKey) {
      name = group.name;
      break;
    }
  }
  const keyTopic = name ? keyTopics.find((each) => each.name.toLowerCase() === name.toLowerCase()) : undefined;
  if (!keyTopic) return null;
  const standing = standingOf(keyTopic);
  // Written for the key topic as it is now: sorted again since, or its words changed, it's written afresh.
  const current = held?.steps && held.at >= (build.sortedAt ?? 0) && (!held.standing || held.standing === standing);
  return { kind: "TOPIC", buildId: build._id, groupKey, standing, advice: current && held.steps ? { kind: "STEPS", stand: held.stand ?? [], steps: held.steps } : null };
}

/** A website's listings read at once to find a review's: as Reviews reads them (`siteReviews.ownListings`). */
const MOST_LISTINGS_READ = 200;

/**
 * One of your reviews still waiting for a reply, with words to reply to: on a listing the website calls its own, read
 * through its hold, never by the review's id alone. Its reply is kept in `reviewReplyDrafts` until the review is answered.
 * Null for a review answered already, one with stars only, or one that isn't yours: the eye gives its usual answer.
 */
async function reviewDueOf(ctx: Reader, holdId: Id<"companyWebsites">, key: string): Promise<AdviceDue | null> {
  const [listingKey, ...rest] = key.split(":");
  const reviewId = rest.join(":");
  const listingId = ctx.db.normalizeId("listings", listingKey ?? "");
  if (!listingId || !reviewId) return null;
  const own = await ctx.db.query("holdListings").withIndex("by_hold", (q) => q.eq("companyWebsiteId", holdId)).take(MOST_LISTINGS_READ);
  if (!own.some((link) => link.listingId === listingId && link.role === "OWN")) return null;
  const listing = await ctx.db.get(listingId);
  const review = listing ? (await readReviews(ctx, listingId)).find((entry) => entry.id === reviewId) : undefined;
  if (!listing || !review?.text || review.replyDay) return null;
  const held = await ctx.db.query("reviewReplyDrafts").withIndex("by_hold_review", (q) => q.eq("companyWebsiteId", holdId).eq("reviewId", reviewId)).first();
  return {
    kind: "REVIEW",
    listingId,
    business: listing.name,
    review: { id: review.id, stars: review.stars, text: review.text, name: review.name ?? null },
    advice: held && held.listingId === listingId ? { kind: "REPLY", text: held.text } : null,
  };
}

/** News's kinds as the writer reads them. */
const STORY_KINDS: Readonly<Record<string, string>> = { GOOGLE_UPDATE: "a Google update", WEBSITE: "an article from a website", YOUTUBE: "a YouTube video", X: "a post on X" };
const dayOf = (at: number) => new Date(at).toISOString().slice(0, 10);

/**
 * A News story or a Helpful content article, for what it means for the website: in English, as the writer reads it, with
 * what's kept for this website (`readingMeanings`) while the story's words are the same. Null for a story taken down, or an
 * article not shown to readers: the eye gives its usual answer.
 */
async function meaningDueOf(ctx: Reader, holdId: Id<"companyWebsites">, target: Extract<AdviceTarget, { kind: "STORY" | "ARTICLE" }>): Promise<AdviceDue | null> {
  const hold = await ctx.db.get(holdId);
  const website = hold ? await ctx.db.get(hold.websiteId) : null;
  if (!hold || !website) return null;
  let storyId: Id<"newsItems"> | Id<"libraryArticles">;
  let story: MeaningStory;
  if (target.kind === "STORY") {
    const id = ctx.db.normalizeId("newsItems", target.story);
    const row = id ? await ctx.db.get(id) : null;
    if (!row) return null;
    const update = row.googleUpdateId ? await ctx.db.get(row.googleUpdateId) : null;
    storyId = row._id;
    story = update
      ? { kind: STORY_KINDS.GOOGLE_UPDATE, title: update.titleEn, from: "Google", published: update.startedOn, summary: update.descriptionEn, background: update.meaningEn?.trim() ?? "", rollout: rolloutWords(update) }
      : { kind: STORY_KINDS[row.kind] ?? "a story", title: row.titleEn, from: row.sourceName, published: dayOf(row.publishedAt), summary: row.summaryEn, background: row.meaningEn.trim(), rollout: "" };
  } else {
    const id = ctx.db.normalizeId("libraryArticles", target.article);
    const row = id ? await ctx.db.get(id) : null;
    // Shown to readers only once it's published with a summary (`libraryArticles.forReaders`).
    if (!row || row.shown !== true) return null;
    storyId = row._id;
    story = { kind: "an article", title: row.title, from: row.publication, published: row.publishedOn ?? dayOf(row.createdAt), summary: row.summaryEn ?? "", background: row.meaningEn?.trim() ?? "", rollout: "" };
  }
  const writtenFor = meaningWrittenFor(story);
  const held = await ctx.db.query("readingMeanings").withIndex("by_story_hold", (q) => q.eq("storyId", storyId).eq("companyWebsiteId", holdId)).first();
  const advice: SeesAdvice | null = held && held.writtenFor === writtenFor && held.paragraphs.length ? { kind: "MEANING", paragraphs: held.paragraphs } : null;
  return { kind: "MEANING", storyId, story, host: website.host, websiteId: hold.websiteId, writtenFor, advice };
}

/** Who writes what a story means for a website: the Head of Strategy, as the SEO Report's summary is written. */
export const meaningWriterInternal = internalQuery({
  args: {},
  returns: v.union(v.null(), memberValidator),
  handler: async (ctx) => await teamMember(ctx, INSIGHTS_LEAD_ROLE),
});

/** What a story means for a website, kept for the next press: written over when the story's words have changed. */
export const saveMeaningInternal = internalMutation({
  args: { holdId: v.id("companyWebsites"), storyId: v.union(v.id("newsItems"), v.id("libraryArticles")), paragraphs: v.array(v.string()), writtenFor: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const held = await ctx.db.query("readingMeanings").withIndex("by_story_hold", (q) => q.eq("storyId", args.storyId).eq("companyWebsiteId", args.holdId)).first();
    const fields = { paragraphs: args.paragraphs, writtenFor: args.writtenFor, at: Date.now() };
    if (held) await ctx.db.patch(held._id, fields);
    else await ctx.db.insert("readingMeanings", { companyWebsiteId: args.holdId, storyId: args.storyId, ...fields });
    return null;
  },
});

export const adviceDueInternal = internalQuery({
  args: { holdId: v.id("companyWebsites"), target: adviceTargetValidator },
  returns: v.union(v.null(), adviceDueValidator),
  handler: async (ctx, args) => await adviceDueOf(ctx, args.holdId, args.target),
});

/**
 * A run for one press's advice, by the Topical Authority specialist's agent, or the agent `role` names (the Head of Strategy
 * for what a story means), for its cost and log. Null where it's off.
 */
export const beginAdviceRunInternal = internalMutation({
  args: { companyId: v.id("companies"), title: v.string(), role: v.optional(v.string()) },
  returns: v.union(v.null(), v.id("agentRuns")),
  handler: async (ctx, args) => {
    const agent = await ctx.db.query("agents").withIndex("by_system_key", (q) => q.eq("systemKey", args.role ?? TOPICS_ROLE)).first();
    if (!agent || agent.isActive === false) return null;
    const now = Date.now();
    return await ctx.db.insert("agentRuns", { agentId: agent._id, triggerType: "EVENT", objective: args.title, title: args.title, status: "RUNNING", companyId: args.companyId, startedAt: now, updatedAt: now });
  },
});

/** Each key topic's first step as it's kept, for the whole website's What to do to name. */
export const firstStepsInternal = internalQuery({
  args: { holdId: v.id("companyWebsites"), buildId: v.id("insightTopicBuilds") },
  returns: v.array(v.object({ groupKey: v.string(), title: v.string() })),
  handler: async (ctx, args) => {
    const out: { groupKey: string; title: string }[] = [];
    for await (const row of ctx.db.query("insightGroupAdvice").withIndex("by_build_group", (q) => q.eq("buildId", args.buildId))) {
      const first = row.groupKey !== WHOLE_WEBSITE ? row.steps?.[0] : undefined;
      if (first) out.push({ groupKey: row.groupKey, title: first.title });
    }
    return out;
  },
});

/** One page of a map, with what its brief is written from. */
export const mapPageForBriefInternal = internalQuery({
  args: { pageId: v.id("insightMapPages") },
  returns: v.union(v.null(), v.object({
    buildId: v.id("insightMapBuilds"), host: v.string(), month: v.string(), locationCode: v.number(), startedAt: v.number(), groupKey: v.string(), topicName: v.string(),
    key: v.string(), name: v.string(), kind: v.string(), status: v.union(v.literal("WRITE"), v.literal("IMPROVE")), group: v.union(v.null(), v.string()), feedsName: v.union(v.null(), v.string()),
    page: v.union(v.null(), v.string()), searches: v.array(v.object({ search: v.string(), volume: v.optional(v.number()) })),
  })),
  handler: async (ctx, args) => {
    const row = await ctx.db.get(args.pageId);
    const build = row ? await ctx.db.get(row.buildId) : null;
    if (!row || !build || (row.status !== "WRITE" && row.status !== "IMPROVE")) return null;
    const feeds = row.feeds ? await mapPageOf(ctx, build._id, row.groupKey, row.feeds) : null;
    return {
      buildId: build._id, host: build.host, month: build.month, locationCode: build.locationCode, startedAt: build.startedAt, groupKey: row.groupKey, topicName: build.topics.find((topic) => topic.key === row.groupKey)?.name ?? row.groupKey,
      key: row.key, name: row.name, kind: row.kind, status: row.status, group: row.group ?? null, feedsName: feeds?.name ?? null,
      page: row.page ?? null, searches: row.searches.map((each) => ({ search: each.search, ...(each.volume === undefined ? {} : { volume: each.volume }) })),
    };
  },
});
