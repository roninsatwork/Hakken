import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, internalQuery, type MutationCtx, type QueryCtx } from "./_generated/server";
import { calculateModelCostUsd } from "./aiCostService";
import { holdProfileOf } from "./holdProfiles";
import { TOPICS_ROLE } from "./topicMap";
import { topicFitValidator, topicOwnValidator, writtenStepValidator } from "./topicMapSchema";
import { buildTopics } from "./topicReads";
import { insightsOn } from "./topicResults";
import { appError } from "./utils/appError";
import { addressOf } from "./utils/pageAddresses";
import type { GroupFacts } from "./utils/topicGroupAdvice";
import { keyTopicsOf } from "./keyTopics";
import { GROUPS_ADVISED, OTHER_GROUP, WHOLE_WEBSITE } from "./utils/topicCounts";
import { bareHost } from "./utils/topicMapBatches";
import { stepTopics } from "./utils/topicSteps";

/**
 * Reads and saves for a key topic's What to do, written by Ask Hakken only when someone presses the eye (`topicTeamAdvice.ts`,
 * `seesAdviceActions.ts`; advice-in-ask-hakken-2026-12-12.md), and the groups the monthly build saves a part of a shop's website
 * for (`topicMapRun.ts`). A topic's brief went with its page on 9 December 2026.
 */

/** A group's topics in the business, as its What to do reads them: your website's figures first. */
export function groupFactsOf(build: Doc<"insightTopicBuilds">, group: Pick<Doc<"insightTopicGroups">, "key" | "name">, topics: readonly Doc<"insightTopics">[]): GroupFacts {
  return {
    host: build.sites[0]?.host ?? "",
    group: group.name,
    tracked: build.sites.slice(1).map((site) => site.host),
    topics: topics.filter((topic) => topic.groupKey === group.key && topic.inBusiness).map((topic) => ({
      key: topic.key,
      name: topic.name,
      keywords: topic.keywords,
      searches: topic.volume,
      missing: topic.missing ?? 0,
      missed: topic.missingVolume ?? 0,
      ...(topic.fit ? { fit: topic.fit } : {}),
      ...(topic.own ? { own: topic.own } : {}),
      sites: build.sites.map((site, at) => {
        const figures = topic.sites[at];
        return { host: site.host, ranked: figures?.ranked ?? 0, top3: figures?.top3 ?? 0, page: figures?.page ?? null };
      }),
    })),
  };
}

const groupFactsValidator = v.object({
  host: v.string(),
  group: v.string(),
  tracked: v.array(v.string()),
  topics: v.array(v.object({
    key: v.string(), name: v.string(), keywords: v.number(), searches: v.number(), missing: v.number(), missed: v.number(), fit: v.optional(topicFitValidator), own: v.optional(topicOwnValidator),
    sites: v.array(v.object({ host: v.string(), ranked: v.number(), top3: v.number(), page: v.union(v.string(), v.null()) })),
  })),
});

/** The website's own row among its groups' What to do: the whole website's steps, and the pages found gone. */
const wholeRow = async (ctx: Pick<QueryCtx, "db">, buildId: Id<"insightTopicBuilds">) =>
  await ctx.db.query("insightGroupAdvice").withIndex("by_build_group", (q) => q.eq("buildId", buildId).eq("groupKey", WHOLE_WEBSITE)).first();

/**
 * The groups given What to do, the most missed searches first, each with its facts and the part of a shop's website it is. A
 * group with no topic to work on gets none, and nor does Other, whose topics have no subject in common.
 */
export const groupAdviceStateInternal = internalQuery({
  args: { buildId: v.id("insightTopicBuilds") },
  returns: v.array(v.object({ groupKey: v.string(), facts: groupFactsValidator, section: v.union(v.string(), v.null()) })),
  handler: async (ctx, args) => {
    const build = await ctx.db.get(args.buildId);
    if (!build) return [];
    const topics = await buildTopics(ctx, args.buildId);
    const groups = await ctx.db.query("insightTopicGroups").withIndex("by_build", (q) => q.eq("buildId", args.buildId)).take(GROUPS_ADVISED * 10);
    const ranked = groups
      .map((group) => ({ group, facts: groupFactsOf(build, group, topics) }))
      .filter((entry) => entry.group.name !== OTHER_GROUP && stepTopics(entry.facts).length > 0)
      .sort((a, b) => b.facts.topics.reduce((sum, topic) => sum + topic.missed, 0) - a.facts.topics.reduce((sum, topic) => sum + topic.missed, 0) || a.group.key.localeCompare(b.group.key))
      .slice(0, GROUPS_ADVISED);
    const out = [];
    for (const { group, facts } of ranked) {
      const held = await ctx.db.query("insightGroupAdvice").withIndex("by_build_group", (q) => q.eq("buildId", args.buildId).eq("groupKey", group.key)).first();
      out.push({ groupKey: group.key, facts, section: held?.section ?? null });
    }
    return out;
  },
});

/**
 * What the steps need beside the topics: what the business does and the pages found gone, with each website's
 * name as its page is judged ("Ronins, digital growth agency") and how its addresses start, as Google last showed one.
 */
export const stepInputsInternal = internalQuery({
  args: { buildId: v.id("insightTopicBuilds") },
  returns: v.union(v.null(), v.object({
    does: v.string(), gone: v.array(v.string()),
    sites: v.array(v.object({ websiteId: v.id("websites"), host: v.string(), name: v.string(), origin: v.string() })),
  })),
  handler: async (ctx, args) => {
    const build = await ctx.db.get(args.buildId);
    if (!build) return null;
    const profile = await holdProfileOf(ctx, build.companyWebsiteId);
    const sector = profile?.sector?.trim().toLowerCase();
    const sites = [];
    for (const site of build.sites) {
      const hold = await ctx.db.query("companyWebsites").withIndex("by_company_website", (q) => q.eq("companyId", build.companyId).eq("websiteId", site.websiteId)).first();
      const names = hold ? (await holdProfileOf(ctx, hold._id))?.brandNames ?? [] : [];
      const name = (names.find((each) => each.isPrimary) ?? names[0])?.name ?? site.host;
      const row = await ctx.db.query("siteKeywordRanks").withIndex("by_site_keyword", (q) => q.eq("websiteId", site.websiteId).eq("locationCode", build.locationCode)).first();
      let origin = `https://${site.host}`;
      try {
        const shown = new URL((row && addressOf(row, site.host)) ?? origin);
        if (bareHost(shown.hostname) === bareHost(site.host)) origin = `https://${shown.hostname}`;
      } catch {
        // An address that isn't one: the website's own name is used.
      }
      sites.push({ ...site, name: sector ? `${name}, ${sector}` : name, origin });
    }
    const whole = await wholeRow(ctx, args.buildId);
    const does = [profile?.businessDescription, profile?.sector ? `Sector: ${profile.sector}.` : "", profile?.marketLabel ? `Sells to: ${profile.marketLabel}.` : ""].filter(Boolean).join(" ");
    return { does, gone: whole?.gone ?? [], sites };
  },
});

/** A group's What to do, made or added to: only the fields given change. */
export const saveGroupAdviceInternal = internalMutation({
  args: {
    buildId: v.id("insightTopicBuilds"),
    groupKey: v.string(),
    steps: v.optional(v.array(writtenStepValidator)),
    stand: v.optional(v.array(v.string())),
    stepsIn: v.optional(v.string()),
    standing: v.optional(v.string()),
    failed: v.optional(v.string()),
    section: v.optional(v.string()),
    gone: v.optional(v.array(v.string())),
    waits: v.optional(v.number()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { buildId, groupKey, ...given } = args;
    // A key topic's draft is done with once its steps, or why it has none, are shown.
    const fields = given.steps || given.failed ? { ...given, draft: undefined } : given;
    const held = await ctx.db.query("insightGroupAdvice").withIndex("by_build_group", (q) => q.eq("buildId", buildId).eq("groupKey", groupKey)).first();
    if (held) await ctx.db.patch(held._id, { ...fields, at: Date.now() });
    else await ctx.db.insert("insightGroupAdvice", { buildId, groupKey, ...fields, at: Date.now() });
    return null;
  },
});

/** What a key topic's What to do was written from. While it's the same, a change to another topic never has it written, or paid for, again. */
export const standingOf = (topic: { name: string; covers: string }) => `team:${topic.name.trim()}|${topic.covers.trim()}`;

/**
 * The build's groups that are the website's key topics, which Ask Hakken writes What to do for, each with its steps where they're
 * written: by this run, or before it for the same topic. None where the website has no key topics, so its groups are made from
 * shared words.
 */
export const teamTopicsInternal = internalQuery({
  args: { buildId: v.id("insightTopicBuilds"), runId: v.id("agentRuns") },
  returns: v.array(v.object({ groupKey: v.string(), name: v.string(), standing: v.string(), tries: v.number(), topicRunId: v.union(v.null(), v.id("agentRuns")), steps: v.union(v.null(), v.array(writtenStepValidator)), stand: v.array(v.string()), failed: v.union(v.null(), v.string()) })),
  handler: async (ctx, args) => {
    const build = await ctx.db.get(args.buildId);
    if (!build) return [];
    const keyTopics = new Map((await keyTopicsOf(ctx, build.companyWebsiteId)).map((each) => [each.name.toLowerCase(), each]));
    const out = [];
    for (const group of await ctx.db.query("insightTopicGroups").withIndex("by_build", (q) => q.eq("buildId", build._id)).take(GROUPS_ADVISED * 10)) {
      const topic = keyTopics.get(group.name.toLowerCase());
      if (!topic || !group.topics) continue;
      const held = await ctx.db.query("insightGroupAdvice").withIndex("by_build_group", (q) => q.eq("buildId", build._id).eq("groupKey", group.key)).first();
      const standing = standingOf(topic);
      const draft = held?.draft?.forRun === args.runId ? held.draft : undefined;
      const kept = held?.standing === standing;
      out.push({ groupKey: group.key, name: topic.name, standing, tries: draft?.tries ?? 0, topicRunId: draft?.runId ?? null, steps: draft?.steps ?? (kept ? held.steps ?? null : null), stand: (draft?.steps ? draft.stand : kept ? held.stand : undefined) ?? [], failed: draft?.failed ?? null });
    }
    return out;
  },
});

/** A key topic's steps, or one more try at them, kept off the screen until the rest are done. */
export const saveDraftInternal = internalMutation({
  args: { buildId: v.id("insightTopicBuilds"), groupKey: v.string(), forRun: v.id("agentRuns"), runId: v.id("agentRuns"), tries: v.number(), steps: v.optional(v.array(writtenStepValidator)), stand: v.optional(v.array(v.string())), failed: v.optional(v.string()) },
  returns: v.null(),
  handler: async (ctx, { buildId, groupKey, ...draft }) => {
    const held = await ctx.db.query("insightGroupAdvice").withIndex("by_build_group", (q) => q.eq("buildId", buildId).eq("groupKey", groupKey)).first();
    if (held) await ctx.db.patch(held._id, { draft });
    else await ctx.db.insert("insightGroupAdvice", { buildId, groupKey, draft, at: 0 });
    return null;
  },
});

/**
 * One key topic of a build, for Ask Hakken to write its What to do (`topicTeamAdvice.ts`): what its owner says it covers and its
 * topics, with a run begun for it, or the one given carried on. Null where the group isn't one of the website's key topics, or an
 * agent is off.
 */
export const beginTeamInternal = internalMutation({
  args: { buildId: v.id("insightTopicBuilds"), groupKey: v.string(), runId: v.optional(v.id("agentRuns")) },
  returns: v.union(v.null(), v.object({ runId: v.id("agentRuns"), companyId: v.id("companies"), companyWebsiteId: v.id("companyWebsites"), month: v.string(), name: v.string(), covers: v.string(), topicKeys: v.array(v.string()) })),
  handler: async (ctx, args) => {
    const build = await ctx.db.get(args.buildId);
    if (!build || build.status === "FAILED" || !(await insightsOn(ctx, build.companyId))) return null;
    const group = (await ctx.db.query("insightTopicGroups").withIndex("by_build", (q) => q.eq("buildId", build._id)).take(GROUPS_ADVISED * 10)).find((each) => each.key === args.groupKey);
    const keyTopic = (await keyTopicsOf(ctx, build.companyWebsiteId)).find((each) => each.name.toLowerCase() === group?.name.toLowerCase());
    const agent = await ctx.db.query("agents").withIndex("by_system_key", (q) => q.eq("systemKey", TOPICS_ROLE)).first();
    if (!group || !keyTopic || !agent || agent.isActive === false) return null;
    const now = Date.now();
    const host = build.sites[0]?.host ?? "the website";
    const runId = args.runId ?? await ctx.db.insert("agentRuns", {
      agentId: agent._id, triggerType: "EVENT", objective: `Compare ${host}'s ${keyTopic.name} pages with its tracked websites' and write What to do.`, title: `What to do for ${keyTopic.name}: ${host}`,
      status: "RUNNING", companyId: build.companyId, startedAt: now, updatedAt: now,
    });
    const topicKeys = (await buildTopics(ctx, build._id)).filter((topic) => topic.groupKey === group.key).map((topic) => topic.key);
    return { runId, companyId: build.companyId, companyWebsiteId: build.companyWebsiteId, month: build.month, name: keyTopic.name, covers: keyTopic.covers, topicKeys };
  },
});

/** Characters to a token, counted low so the cost is never guessed under. */
const CHARS_A_TOKEN = 3.5;

/** The most one ask of a model can cost: its whole length in, and as many words out as it may write. Refused where no price is saved. */
export const mostAskUsdInternal = internalQuery({
  args: { modelId: v.string(), chars: v.number(), outputTokens: v.number() },
  returns: v.number(),
  handler: async (ctx, args) => {
    const rates = await ctx.db.query("aiModels").withIndex("by_model_id", (q) => q.eq("modelId", args.modelId)).first();
    const most = calculateModelCostUsd({ inputTokens: Math.ceil(args.chars / CHARS_A_TOKEN), outputTokens: args.outputTokens, rates });
    if (!(most > 0)) throw appError("CONFLICT", `No price is saved for ${args.modelId}, so what it would cost isn't known.`);
    return most;
  },
});

/** Steps one key topic's run holds at most: a few asks and Jev's checks, three times over. */
const RUN_STEPS = 500;

/**
 * What a key topic's run had spent when it first asked `what`, and in all. A run carried on after a stop weighs each ask as the first
 * try did, so it asks the same thing and its saved answer is used rather than paid for again.
 */
export const spentBeforeInternal = internalQuery({
  args: { runId: v.id("agentRuns"), what: v.string() },
  returns: v.object({ beforeUsd: v.number(), spentUsd: v.number() }),
  handler: async (ctx, args) => {
    const spentUsd = (await ctx.db.get(args.runId))?.costUsd ?? 0;
    const steps = await ctx.db.query("agentRunSteps").withIndex("by_run_step", (q) => q.eq("runId", args.runId)).take(RUN_STEPS);
    const first = steps.findIndex((step) => step.kind === "MODEL" && step.input?.startsWith(`Insights: ${args.what} for `));
    return { beforeUsd: first < 0 ? spentUsd : steps.slice(0, first).reduce((sum, step) => sum + (step.costUsd ?? 0), 0), spentUsd };
  },
});

/**
 * After a change to the key topics, the What to do of those that didn't change stays on its page. The rest are written when
 * someone next presses the eye (advice-in-ask-hakken-2026-12-12.md): nothing writes them by itself.
 */
export async function keepAdvice(ctx: MutationCtx, build: Doc<"insightTopicBuilds">): Promise<void> {
  const keyTopics = new Map((await keyTopicsOf(ctx, build.companyWebsiteId)).map((each) => [each.name.toLowerCase(), each]));
  for (const group of await ctx.db.query("insightTopicGroups").withIndex("by_build", (q) => q.eq("buildId", build._id)).take(GROUPS_ADVISED * 10)) {
    const topic = keyTopics.get(group.name.toLowerCase());
    const held = await ctx.db.query("insightGroupAdvice").withIndex("by_build_group", (q) => q.eq("buildId", build._id).eq("groupKey", group.key)).first();
    if (topic && held?.steps && held.standing === standingOf(topic)) await ctx.db.patch(held._id, { at: Date.now() });
  }
}

/** Crawled pages read for their forwards at a time. */
const CRAWL_PAGE = 500;

/**
 * What What to do's short list is found from, beside the keywords (`utils/topicFindings.ts`): each key topic with its topics, and
 * the host old addresses are read against. The addresses come a page at a time from `forwardsPageInternal`.
 */
export const findingInputsInternal = internalQuery({
  args: { buildId: v.id("insightTopicBuilds") },
  returns: v.union(v.null(), v.object({
    websiteId: v.id("websites"), host: v.string(),
    keyTopics: v.array(v.object({ groupKey: v.string(), name: v.string(), covers: v.string(), topicKeys: v.array(v.string()) })),
  })),
  handler: async (ctx, args) => {
    const build = await ctx.db.get(args.buildId);
    if (!build) return null;
    const named = new Map((await keyTopicsOf(ctx, build.companyWebsiteId)).map((each) => [each.name.toLowerCase(), each]));
    const topics = await buildTopics(ctx, build._id);
    const keyTopics = (await ctx.db.query("insightTopicGroups").withIndex("by_build", (q) => q.eq("buildId", build._id)).take(GROUPS_ADVISED * 10)).flatMap((group) => {
      const topic = named.get(group.name.toLowerCase());
      return topic ? [{ groupKey: group.key, name: topic.name, covers: topic.covers, topicKeys: topics.filter((each) => each.groupKey === group.key).map((each) => each.key) }] : [];
    });
    return { websiteId: build.websiteId, host: bareHost(build.sites[0]?.host ?? ""), keyTopics };
  },
});

/** One page of a website's crawled addresses that forward, newest crawl first. The caller keeps the first it sees for each. */
export const forwardsPageInternal = internalQuery({
  args: { websiteId: v.id("websites"), cursor: v.union(v.string(), v.null()) },
  returns: v.object({ rows: v.array(v.object({ page: v.string(), to: v.union(v.string(), v.null()) })), cursor: v.string(), done: v.boolean() }),
  handler: async (ctx, args) => {
    const part = await ctx.db.query("siteCrawlPages").withIndex("by_site", (q) => q.eq("websiteId", args.websiteId)).order("desc").paginate({ cursor: args.cursor, numItems: CRAWL_PAGE });
    return { rows: part.page.map((row) => ({ page: row.page, to: row.redirectTo ?? null })), cursor: part.continueCursor, done: part.isDone };
  },
});

/** The most of Jev's answers kept for a build's short list: Ronins' nine key topics ask 135. */
const FINDINGS_HELD = 900;

/** Jev's answers kept for a build's short list, by question. */
export const findingAnswersInternal = internalQuery({
  args: { buildId: v.id("insightTopicBuilds") },
  returns: v.array(v.object({ key: v.string(), value: v.number() })),
  handler: async (ctx, args) => (await ctx.db.query("insightStepAnswers").withIndex("by_build", (q) => q.eq("buildId", args.buildId).eq("kind", "FINDING")).take(FINDINGS_HELD))
    .flatMap((row) => (row.yes?.[0] ? [{ key: row.key, value: row.yes[0].value }] : [])),
});

export const saveFindingAnswersInternal = internalMutation({
  args: { buildId: v.id("insightTopicBuilds"), answers: v.array(v.object({ key: v.string(), value: v.number() })) },
  returns: v.null(),
  handler: async (ctx, args) => {
    for (const { key, value } of args.answers) {
      const held = await ctx.db.query("insightStepAnswers").withIndex("by_build", (q) => q.eq("buildId", args.buildId).eq("kind", "FINDING").eq("key", key)).first();
      if (held) await ctx.db.patch(held._id, { yes: [{ key: "yes", value }] });
      else await ctx.db.insert("insightStepAnswers", { buildId: args.buildId, kind: "FINDING", key, yes: [{ key: "yes", value }] });
    }
    return null;
  },
});
