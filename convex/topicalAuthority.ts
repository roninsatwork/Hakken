import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";
import { memberValidator, teamMember } from "./insightsTeam";
import { ARTICLE_CHARS, articleText, type TopicArticle } from "./utils/topicalAuthority";

/**
 * What the Topical Authority specialist reads and where its run is kept (topical-authority-agent-2026-12-06.md). The
 * run itself is `topicalAuthorityRun.ts`.
 */

const ROLE = "INSIGHTS_TOPICAL_AUTHORITY" as const;

/** The most articles of each kind it looks at, far past what fits in what it reads (`KNOWLEDGE_CHARS`). */
const MOST_ARTICLES = 60;

/**
 * Every article the Reading room lists under the topic, ours first and then the web's, newest first in each, each cut to
 * its own words (Anthony, 2026-12-06: "use the topical authority topic in the reading room for its knowledge so I can
 * keep adding to it"). Read through the Reading room's own indexes: ours once published (`listPublishedPage`), the
 * web's once shown to readers (`listForReaders`), so an article added there reaches the specialist's next run.
 */
export const topicKnowledgeInternal = internalQuery({
  args: { topic: v.string() },
  returns: v.array(v.object({ title: v.string(), from: v.string(), url: v.optional(v.string()), text: v.string(), chars: v.number() })),
  handler: async (ctx, args) => {
    const read: TopicArticle[] = [];
    const add = (article: Omit<TopicArticle, "text" | "chars">, words: string) => {
      if (words) read.push({ ...article, text: words.slice(0, ARTICLE_CHARS), chars: words.length });
    };
    const ours = await ctx.db.query("knowledgeArticles").withIndex("by_status_topic_published", (q) => q.eq("status", "PUBLISHED").eq("topic", args.topic)).order("desc").take(MOST_ARTICLES);
    for (const article of ours) add({ title: article.titleEn, from: "Our own article" }, articleText(article.titleEn, article.bodyEn));
    const web = await ctx.db.query("libraryArticles").withIndex("by_shown_topic_created", (q) => q.eq("shown", true).eq("topic", args.topic)).order("desc").take(MOST_ARTICLES);
    for (const article of web) {
      const body = await ctx.db.query("libraryArticleTexts").withIndex("by_article", (q) => q.eq("articleId", article._id)).first();
      add({ title: article.title, from: [...new Set([article.author, article.publication].filter(Boolean))].join(", "), url: article.url }, body ? articleText(article.title, body.body) : "");
    }
    return read;
  },
});

/** The specialist, as the run uses it; null while it isn't made. */
export const specialistInternal = internalQuery({
  args: {},
  returns: v.union(v.null(), memberValidator),
  handler: async (ctx) => await teamMember(ctx, ROLE),
});

/** A run of the specialist's own for one topic's advice; null while it isn't made or is switched off. */
export const startTopicRunInternal = internalMutation({
  /**
   * `briefs`: the run writes each page's brief from a finished advice run. `part`: one part of the monthly topic build
   * (`topicMapRun.mapStep`, `topicAdviceRun`), the map or the advice from it, each a run of its own with its own spend limit.
   */
  args: { companyId: v.id("companies"), host: v.string(), topic: v.string(), briefs: v.optional(v.boolean()), part: v.optional(v.union(v.literal("MAP"), v.literal("ADVICE"), v.literal("PLAIN"))) },
  returns: v.union(v.null(), v.id("agentRuns")),
  handler: async (ctx, args) => {
    const agent = await ctx.db.query("agents").withIndex("by_system_key", (q) => q.eq("systemKey", ROLE)).first();
    if (!agent || agent.isActive === false) return null;
    const now = Date.now();
    return await ctx.db.insert("agentRuns", {
      agentId: agent._id,
      triggerType: "EVENT",
      objective: args.briefs
        ? `Write the brief for each page of ${args.topic} on ${args.host}, step by step, from its advice.`
        : args.part === "MAP"
          ? `Map ${args.topic} for ${args.host} into subtopics and pages, for this month's Topics.`
          : args.part === "ADVICE"
            ? `Write what to do on ${args.topic} for ${args.host} against its tracked websites, from this month's map.`
            : args.part === "PLAIN"
              ? `Write the lines of ${args.topic}'s advice and briefs for ${args.host} that read above age 12 again, in plainer words.`
              : `Map ${args.topic} for ${args.host} into subtopics and pages, and write what to do against its tracked websites.`,
      title: `Topical Authority: ${args.briefs ? "page briefs" : args.part === "MAP" ? "map" : args.part === "ADVICE" ? "advice" : args.part === "PLAIN" ? "plainer words" : args.topic} for ${args.host}${args.briefs || args.part ? `, ${args.topic}` : ""}`,
      status: "RUNNING",
      companyId: args.companyId,
      startedAt: now,
      updatedAt: now,
    });
  },
});
