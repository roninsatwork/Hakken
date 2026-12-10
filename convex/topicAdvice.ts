import { v, type Infer } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { internalMutation, internalQuery, type MutationCtx, type QueryCtx } from "./_generated/server";
import { calculateModelCostUsd } from "./aiCostService";
import { holdProfileOf } from "./holdProfiles";
import { KNOWLEDGE_LIST_MAX } from "./knowledgeList";
import { beginStep, TOPICS_ROLE } from "./topicMap";
import { pageCheckValidator, pageSaidValidator, stepAnswerKindValidator, topicFitValidator, topicOwnValidator, writtenStepValidator } from "./topicMapSchema";
import { closeRoleRun } from "./roleRuns";
import { buildTopics } from "./topicReads";
import { insightsOn } from "./topicResults";
import { appError } from "./utils/appError";
import { addressOf } from "./utils/pageAddresses";
import { missedSearches, type GroupFacts } from "./utils/topicGroupAdvice";
import { keyTopicsOf } from "./keyTopics";
import { GROUPS_ADVISED, OTHER_GROUP, WHOLE_WEBSITE } from "./utils/topicCounts";
import { bareHost } from "./utils/topicMapBatches";
import { readBudget } from "./utils/topicPages";
import { stepTopics } from "./utils/topicSteps";

/**
 * Reads and saves for each group's What to do (`topicAdviceRun.ts`), after the build has sorted its topics
 * (`topicMapRun.ts`). A topic's brief went with its page on 9 December 2026.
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

/** The website's own row among its groups' What to do: what most pages lack, the pages gone and the waits so far. */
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
 * What the steps need beside the topics: what the business does, the pages found gone and the waits so far, with each website's
 * name as its page is judged ("Ronins, digital growth agency") and how its addresses start, as Google last showed one.
 */
export const stepInputsInternal = internalQuery({
  args: { buildId: v.id("insightTopicBuilds") },
  returns: v.union(v.null(), v.object({
    does: v.string(), gone: v.array(v.string()), waits: v.number(),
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
    return { does, gone: whole?.gone ?? [], waits: whole?.waits ?? 0, sites };
  },
});

/** Keywords one query reads before the topics left wait for the next. A topic holds hundreds, and only one past this is read in part. */
const MISSED_A_QUERY = 12_000;

/** For each topic, the most searched keywords a tracked website ranks for and the company's own doesn't: as many as one query may read. */
export const missedSearchesInternal = internalQuery({
  args: { buildId: v.id("insightTopicBuilds"), topicKeys: v.array(v.string()) },
  returns: v.object({ rows: v.array(v.object({ topicKey: v.string(), searches: v.array(v.string()) })), checked: v.number() }),
  handler: async (ctx, args) => {
    const rows: { topicKey: string; searches: string[] }[] = [];
    const budget = readBudget();
    let read = 0;
    for (const topicKey of args.topicKeys) {
      const held: Doc<"insightTopicKeywords">[] = [];
      let whole = true;
      for await (const row of ctx.db.query("insightTopicKeywords").withIndex("by_build_topic", (q) => q.eq("buildId", args.buildId).eq("topicKey", topicKey))) {
        if (budget.spent() || read >= MISSED_A_QUERY) { whole = false; break; }
        held.push(row);
        budget.add(row);
        read += 1;
      }
      // Cut short, it's read again from its start by the next query, unless it was the only one here.
      if (!whole && rows.length) break;
      rows.push({ topicKey, searches: missedSearches(held) });
    }
    return { rows, checked: rows.length };
  },
});

const answerValidator = v.object({ kind: stepAnswerKindValidator, key: v.string(), said: v.optional(pageSaidValidator), yes: v.optional(v.array(v.object({ key: v.string(), value: v.number() }))) });
export type StepAnswer = Infer<typeof answerValidator>;
const ANSWERS_A_PAGE = 1_000;

/** Jev's answers so far for a build's What to do, a page at a time. */
export const stepAnswersInternal = internalQuery({
  args: { buildId: v.id("insightTopicBuilds"), cursor: v.union(v.null(), v.string()) },
  returns: v.object({ rows: v.array(answerValidator), cursor: v.string(), done: v.boolean() }),
  handler: async (ctx, args) => {
    const page = await ctx.db.query("insightStepAnswers").withIndex("by_build", (q) => q.eq("buildId", args.buildId)).paginate({ cursor: args.cursor, numItems: ANSWERS_A_PAGE });
    return { rows: page.page.map(({ kind, key, said, yes }) => ({ kind, key, ...(said ? { said } : {}), ...(yes ? { yes } : {}) })), cursor: page.continueCursor, done: page.isDone };
  },
});

export const saveStepAnswersInternal = internalMutation({
  args: { buildId: v.id("insightTopicBuilds"), answers: v.array(answerValidator) },
  returns: v.null(),
  handler: async (ctx, args) => {
    for (const answer of args.answers) {
      const held = await ctx.db.query("insightStepAnswers").withIndex("by_build", (q) => q.eq("buildId", args.buildId).eq("kind", answer.kind).eq("key", answer.key)).first();
      if (!held) await ctx.db.insert("insightStepAnswers", { buildId: args.buildId, ...answer });
    }
    return null;
  },
});

/** Links to one page read, at most: past it the websites counted are those among the strongest. */
const PAGE_LINKS_READ = 500;
/** Links one query reads before the pages left wait for the next. */
const LINKS_A_QUERY = 10_000;

/**
 * How many other websites link to each page now, from Visibility's links: one lost or broken isn't counted. Null for every page
 * where no links have been collected for the website, as that isn't the same as none. As many pages as one query may read.
 */
export const linksToPagesInternal = internalQuery({
  args: { websiteId: v.id("websites"), pages: v.array(v.string()) },
  returns: v.object({ rows: v.array(v.object({ page: v.string(), links: v.union(v.number(), v.null()) })), checked: v.number() }),
  handler: async (ctx, args) => {
    const budget = readBudget();
    let read = 0;
    const any = await ctx.db.query("siteBacklinks").withIndex("by_site_pass_rank", (q) => q.eq("websiteId", args.websiteId)).first();
    const rows = [];
    for (const page of args.pages) {
      if (budget.spent() || read > LINKS_A_QUERY) break;
      const from = new Set<string>();
      const bare = page.replace(/\/+$/, "");
      if (any) for (const pageTo of new Set([bare || "/", `${bare}/`])) for (const pass of ["ALL", "ONE_PER_DOMAIN"] as const) {
        const links = await ctx.db.query("siteBacklinks").withIndex("by_site_pass_page_rank", (q) => q.eq("websiteId", args.websiteId).eq("pass", pass).eq("pageTo", pageTo)).order("desc").take(PAGE_LINKS_READ);
        budget.add(links);
        read += links.length;
        for (const row of links) if (row.status !== "LOST" && !row.isBroken) from.add(row.domainFrom);
      }
      rows.push({ page, links: any ? from.size : null });
    }
    return { rows, checked: rows.length };
  },
});

const checkedKindValidator = v.union(v.literal("SHOP"), v.literal("SERVICE"));

/**
 * The checks made on a page, as last written, and whether the articles that teach the agents have changed since: `taught` names
 * the ones published now, with how long each is.
 */
export const pageChecksInternal = internalQuery({
  args: { kind: checkedKindValidator },
  returns: v.object({ checks: v.union(v.null(), v.array(pageCheckValidator)), taught: v.string(), changed: v.boolean() }),
  handler: async (ctx, args) => {
    const articles = await ctx.db.query("knowledgeList").withIndex("by_teaches_agents", (q) => q.eq("teachesAgents", true)).take(KNOWLEDGE_LIST_MAX);
    const taught = articles.filter((row) => row.status === "PUBLISHED").map((row) => `${row.knowledgeArticleId ?? row.libraryArticleId}:${row.words}`).sort().join(" ");
    const held = await ctx.db.query("topicPageChecks").withIndex("by_kind", (q) => q.eq("kind", args.kind)).first();
    return { checks: held?.checks ?? null, taught, changed: held?.taught !== taught };
  },
});

export const savePageChecksInternal = internalMutation({
  args: { kind: checkedKindValidator, checks: v.array(pageCheckValidator), taught: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const held = await ctx.db.query("topicPageChecks").withIndex("by_kind", (q) => q.eq("kind", args.kind)).first();
    if (held) await ctx.db.patch(held._id, { checks: args.checks, taught: args.taught, at: Date.now() });
    else await ctx.db.insert("topicPageChecks", { ...args, at: Date.now() });
    return null;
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
const standingOf = (topic: { name: string; covers: string }) => `team:${topic.name.trim()}|${topic.covers.trim()}`;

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

/** Answers one website's What to do holds at most: 600 topics, their searches and every page read (`TOPICS_ASKED`). */
const ANSWERS_CLEARED = 8_000;

/**
 * What to do written again for a finished build whose groups have changed, in a run of its own: the same steps as the monthly
 * build's (`topicAdviceRun.adviseStep`), from the same saved figures. Which page each topic is for, and which searches belong on
 * it, don't turn on the group, so those answers are kept. What a page has is asked again, as the page or the checks may have
 * changed, and so is anything given up on. `fromSaved` keeps those too, to word the steps again after a change to the rules here
 * without paying for an answer twice. Null where Insights is off for the company or the specialist is.
 */
export async function adviseAgain(ctx: MutationCtx, buildId: Id<"insightTopicBuilds">, fromSaved = false): Promise<Id<"agentRuns"> | null> {
  const build = await ctx.db.get(buildId);
  if (!build || build.status !== "DONE" || !(await insightsOn(ctx, build.companyId))) return null;
  const agent = await ctx.db.query("agents").withIndex("by_system_key", (q) => q.eq("systemKey", TOPICS_ROLE)).first();
  if (!agent || agent.isActive === false) return null;
  if (build.advising) await closeRoleRun(ctx, { runId: build.advising, status: "SUCCESS", summary: "The topics were sorted again before this was done, so it's written for the new ones instead." });
  if (!fromSaved) for (const answer of await ctx.db.query("insightStepAnswers").withIndex("by_build", (q) => q.eq("buildId", buildId)).take(ANSWERS_CLEARED)) {
    if (answer.kind === "TEXT" || (!answer.said && !answer.yes)) await ctx.db.delete(answer._id);
  }
  // A part of a shop's website was the old group's, and the waits were the last writing's.
  for (const row of await ctx.db.query("insightGroupAdvice").withIndex("by_build_group", (q) => q.eq("buildId", buildId)).take(GROUPS_ADVISED * 10)) {
    if (row.section !== undefined || row.waits !== undefined) await ctx.db.patch(row._id, { section: undefined, waits: undefined });
  }
  const host = build.sites[0]?.host ?? "the website";
  const now = Date.now();
  const runId = await ctx.db.insert("agentRuns", {
    agentId: agent._id, triggerType: "EVENT", objective: `Write What to do for ${host}'s topics as they're sorted now.`, title: `What to do again: ${host}`,
    status: "RUNNING", companyId: build.companyId, startedAt: now, updatedAt: now,
  });
  await ctx.db.patch(buildId, { advising: runId });
  await beginStep(ctx, buildId, "ADVISE");
  await ctx.scheduler.runAfter(0, internal.topicAdviceRun.adviseStep, { buildId });
  return runId;
}

/**
 * After a change to the key topics, the What to do of those that didn't change stays on its page. The rest wait for the next
 * monthly check: writing them again by itself is paid for, and it's paused until it follows the agreed brief (Anthony, 10 December
 * 2026; what-to-do-plan-2026-12-10.md, stage 2). `adviseAgain` is what it called.
 */
export async function keepAdvice(ctx: MutationCtx, build: Doc<"insightTopicBuilds">): Promise<void> {
  const keyTopics = new Map((await keyTopicsOf(ctx, build.companyWebsiteId)).map((each) => [each.name.toLowerCase(), each]));
  for (const group of await ctx.db.query("insightTopicGroups").withIndex("by_build", (q) => q.eq("buildId", build._id)).take(GROUPS_ADVISED * 10)) {
    const topic = keyTopics.get(group.name.toLowerCase());
    const held = await ctx.db.query("insightGroupAdvice").withIndex("by_build_group", (q) => q.eq("buildId", build._id).eq("groupKey", group.key)).first();
    if (topic && held?.steps && held.standing === standingOf(topic)) await ctx.db.patch(held._id, { at: Date.now() });
  }
}

/** The same by hand: for a build sorted before What to do was written with each sort, or to word its steps again. */
export const adviseAgainInternal = internalMutation({
  args: { buildId: v.id("insightTopicBuilds"), fromSaved: v.optional(v.boolean()) },
  returns: v.union(v.null(), v.id("agentRuns")),
  handler: async (ctx, args) => await adviseAgain(ctx, args.buildId, args.fromSaved),
});

/**
 * The end of What to do written again: every group's saved at once, in place of what its row held for the groups before. False,
 * and nothing saved, where another sort has begun its own since.
 */
export const finishAdviceInternal = internalMutation({
  args: {
    buildId: v.id("insightTopicBuilds"), runId: v.id("agentRuns"), status: v.union(v.literal("SUCCESS"), v.literal("FAILED")), summary: v.string(),
    saves: v.array(v.object({ groupKey: v.string(), steps: v.optional(v.array(writtenStepValidator)), stand: v.optional(v.array(v.string())), stepsIn: v.optional(v.string()), standing: v.optional(v.string()), failed: v.optional(v.string()) })),
  },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const build = await ctx.db.get(args.buildId);
    if (build?.advising !== args.runId) return false;
    const at = Date.now();
    for (const { groupKey, steps, stand, stepsIn, standing, failed } of args.saves) {
      const held = await ctx.db.query("insightGroupAdvice").withIndex("by_build_group", (q) => q.eq("buildId", args.buildId).eq("groupKey", groupKey)).first();
      const row = { steps, stand, stepsIn, standing, failed, draft: undefined, advice: undefined, faults: undefined, carriedFrom: undefined, at };
      if (held) await ctx.db.patch(held._id, row);
      else await ctx.db.insert("insightGroupAdvice", { buildId: args.buildId, groupKey, ...row });
    }
    await ctx.db.patch(args.buildId, { advising: undefined });
    await closeRoleRun(ctx, { runId: args.runId, status: args.status, summary: args.summary });
    return true;
  },
});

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
