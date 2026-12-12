import { v } from "convex/values";
import { internal } from "./_generated/api";
import { appError } from "./utils/appError";
import type { Id } from "./_generated/dataModel";
import { internalAction, internalMutation, type ActionCtx } from "./_generated/server";
import { LIVE_REQUEST_TIMEOUT_MS, getDataForSeo, postDataForSeoTask, postDataForSeoTasks, readDataForSeoBatch, readDataForSeoCredentials, readDataForSeoOutcome } from "./dataForSeoRest";
import { parseSerpPage } from "./dataForSeoParsers";
import { SERP_DEPTH, SERP_REQUEST_TIMEOUT_MS } from "./keywordResearchCalls";
import { fetchPage } from "./webScrapeActions";
import { getErrorMessage } from "./utils/lang";

/**
 * Gathering what a topic needs beyond what Hakken already saves
 * (docs/plans/active/topical-authority-plan-2026-12-06.md, step 1; Anthony, 6 December 2026: "Draw first", then
 * "lets cgo with teh strongert version psossibel" and "dont holdback on features or cost at this stage").
 *
 * The first use is drawing the Topics canvas on real figures, so each part hands its findings back to the caller and
 * saves nothing of its own yet: saving them for every company comes with the build. Every DataForSEO purchase is
 * written down against a Topical Authority run (`recordResearchCall`), so its cost shows like any other. It's part of
 * the core software fee, as making a map is (Anthony, 12 December 2026: "Topics compared is the same"): no credits.
 */

const ROLE = "INSIGHTS_TOPICAL_AUTHORITY";
const LANGUAGE_CODE = "en";
/** Searches bought at once: the same live call, a few at a time. */
const AT_ONCE = 5;

/** A run to write this topic's purchases against. */
export const startGatherRun = internalMutation({
  args: { companyId: v.id("companies"), host: v.string(), topic: v.string() },
  returns: v.union(v.null(), v.id("agentRuns")),
  handler: async (ctx, args) => {
    const agent = await ctx.db.query("agents").withIndex("by_system_key", (q) => q.eq("systemKey", ROLE)).first();
    if (!agent || agent.isActive === false) return null;
    const now = Date.now();
    return await ctx.db.insert("agentRuns", {
      agentId: agent._id,
      triggerType: "EVENT",
      objective: `Gather Google's results, the pages and the links for ${args.topic} on ${args.host}.`,
      title: `Topical Authority: the data for ${args.host}, ${args.topic}`,
      status: "RUNNING",
      companyId: args.companyId,
      startedAt: now,
      updatedAt: now,
    });
  },
});

/** One live DataForSEO call, written down against the run whatever it answers. */
async function buyOne(
  ctx: ActionCtx,
  call: { runId: Id<"agentRuns">; companyId: Id<"companies">; operationId: string; family: string; path: string; tag: string; timeoutMs?: number },
  task: Record<string, unknown>,
): Promise<unknown> {
  const credentials = readDataForSeoCredentials();
  const sent = { ...task, tag: call.tag };
  let costUsd = 0;
  let result: unknown = null;
  let error: string | undefined;
  try {
    const outcome = readDataForSeoOutcome(await postDataForSeoTasks(call.path, [sent], credentials, { timeoutMs: call.timeoutMs ?? LIVE_REQUEST_TIMEOUT_MS }));
    costUsd = credentials.sandbox ? 0 : outcome.costUsd;
    result = outcome.result ?? null;
    error = outcome.error;
  } catch (caught) {
    error = getErrorMessage(caught);
  }
  await ctx.runMutation(internal.keywordResearchRun.recordResearchCall, {
    runId: call.runId,
    companyId: call.companyId,
    lookupIds: [],
    operationId: call.operationId,
    family: call.family,
    tag: call.tag,
    taskArgsJson: JSON.stringify(sent).slice(0, 20_000),
    costUsd,
    sandbox: credentials.sandbox,
    coreFee: true,
    ...(error ? { error } : {}),
  });
  if (error) throw appError("UPSTREAM_FAILURE", error);
  return result;
}

const record = (value: unknown): Record<string, unknown> | null => (value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null);
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const text = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value.trim() : null);
const number = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);

/** Every question a "People also ask" box holds, opened ones too. */
function questionsIn(value: unknown, found: Set<string>, depth = 0): void {
  if (depth > 6) return;
  for (const entry of list(value)) {
    const item = record(entry);
    if (!item) continue;
    const type = text(item.type) ?? "";
    const title = text(item.title);
    if (title && type.startsWith("people_also_ask")) found.add(title);
    questionsIn(item.items, found, depth + 1);
    questionsIn(item.expanded_element, found, depth + 1);
  }
}

/** One Google results page as the canvas reads it: every organic result, and what else the page shows. */
function readResults(keyword: string, result: unknown) {
  const page = parseSerpPage(result);
  const item = record(list(result)[0]) ?? record(result);
  const items = list(item?.items).map(record).filter((entry): entry is Record<string, unknown> => entry !== null);
  const organic = items.filter((entry) => entry.type === "organic").map((entry) => ({
    position: number(entry.rank_group), url: text(entry.url), domain: text(entry.domain)?.replace(/^www\./, "") ?? null, title: text(entry.title),
  }));
  const questions = new Set<string>(page.page.questions);
  questionsIn(items.filter((entry) => entry.type === "people_also_ask"), questions);
  return {
    keyword,
    resultCount: page.resultCount,
    organic,
    features: page.page.features,
    questions: [...questions],
    related: page.page.related,
    aiOverviewPages: page.page.aiOverviewPages,
    aiOverviewDomains: page.page.aiOverviewDomains,
    featuredSnippetDomain: page.page.featuredSnippetDomain,
    localPackDomains: page.page.localPackDomains,
  };
}

/** Google's results for many searches, sent to DataForSEO's queue at once: each written down with its cost. */
export const postResults = internalAction({
  args: { runId: v.id("agentRuns"), companyId: v.id("companies"), keywords: v.array(v.string()), locationCode: v.number(), priority: v.number() },
  returns: v.array(v.object({ keyword: v.string(), taskId: v.union(v.string(), v.null()), error: v.optional(v.string()) })),
  handler: async (ctx, args) => {
    const credentials = readDataForSeoCredentials();
    const out: Array<{ keyword: string; taskId: string | null; error?: string }> = [];
    for (let start = 0; start < args.keywords.length; start += 100) {
      const batch = args.keywords.slice(start, start + 100);
      const tasks = batch.map((keyword, at) => ({
        keyword, location_code: args.locationCode, language_code: LANGUAGE_CODE, depth: SERP_DEPTH, priority: args.priority,
        load_async_ai_overview: true, people_also_ask_click_depth: 1, resolve_goto_urls: true, tag: `topic:${args.runId}:q2:${start + at}`,
      }));
      const outcomes = readDataForSeoBatch(await postDataForSeoTasks("/v3/serp/google/organic/task_post", tasks, credentials));
      for (const task of tasks) {
        const outcome = outcomes.get(task.tag);
        await ctx.runMutation(internal.keywordResearchRun.recordResearchCall, {
          runId: args.runId, companyId: args.companyId, lookupIds: [], operationId: "topic_google_results", family: "SERP", tag: task.tag,
          taskArgsJson: JSON.stringify(task), costUsd: credentials.sandbox ? 0 : (outcome?.costUsd ?? 0), sandbox: credentials.sandbox, coreFee: true,
          ...(outcome?.error ? { error: outcome.error } : outcome ? {} : { error: "DataForSEO's reply didn't mention this task." }),
        });
        out.push({ keyword: task.keyword, taskId: outcome?.taskId ?? null, ...(outcome?.error ? { error: outcome.error } : {}) });
      }
    }
    return out;
  },
});

/** The queued searches that are ready, read; the rest said to be waiting. Collecting is free. */
export const collectResults = internalAction({
  args: { tasks: v.array(v.object({ keyword: v.string(), taskId: v.string() })) },
  returns: v.array(v.any()),
  handler: async (_ctx, args) => {
    const credentials = readDataForSeoCredentials();
    const out: unknown[] = [];
    for (let start = 0; start < args.tasks.length; start += 10) {
      const batch = args.tasks.slice(start, start + 10);
      const read = await Promise.allSettled(batch.map(async (task) => {
        const envelope = await getDataForSeo(`/v3/serp/google/organic/task_get/advanced/${task.taskId}`, credentials);
        const got = envelope.tasks?.[0];
        if (!got || got.status_code !== 20000 || !got.result) return { keyword: task.keyword, taskId: task.taskId, waiting: true, status: got?.status_message ?? null };
        return readResults(task.keyword, got.result);
      }));
      read.forEach((answer, at) => out.push(answer.status === "fulfilled" ? answer.value : { keyword: batch[at].keyword, taskId: batch[at].taskId, failed: getErrorMessage(answer.reason) }));
    }
    return out;
  },
});

/** Google's top 100 for each search, with its questions, related searches and AI Overview. */
export const buyResults = internalAction({
  args: { runId: v.id("agentRuns"), companyId: v.id("companies"), keywords: v.array(v.string()), locationCode: v.number() },
  returns: v.array(v.any()),
  handler: async (ctx, args) => {
    const out: unknown[] = [];
    for (let start = 0; start < args.keywords.length; start += AT_ONCE) {
      const batch = args.keywords.slice(start, start + AT_ONCE);
      const answers = await Promise.allSettled(batch.map(async (keyword, at) => {
        const result = await buyOne(ctx, {
          runId: args.runId, companyId: args.companyId, operationId: "topic_google_results", family: "SERP",
          path: "/v3/serp/google/organic/live/advanced", tag: `topic:${args.runId}:serp:${start + at}`, timeoutMs: SERP_REQUEST_TIMEOUT_MS,
        }, {
          keyword, location_code: args.locationCode, language_code: LANGUAGE_CODE, depth: SERP_DEPTH,
          resolve_goto_urls: true, load_async_ai_overview: true, people_also_ask_click_depth: 1,
        });
        return readResults(keyword, result);
      }));
      answers.forEach((answer, at) => out.push(answer.status === "fulfilled" ? answer.value : { keyword: batch[at], failed: getErrorMessage(answer.reason) }));
    }
    return out;
  },
});

/** Each page read once: its words as Markdown, its links and its structured data. */
export const readPages = internalAction({
  args: { urls: v.array(v.string()) },
  returns: v.array(v.any()),
  handler: async (_ctx, args) => {
    const out: unknown[] = [];
    for (let start = 0; start < args.urls.length; start += AT_ONCE) {
      const batch = args.urls.slice(start, start + AT_ONCE);
      const read = await Promise.allSettled(batch.map(async (url) => await fetchPage({ url, mainContentOnly: true, withLinks: true, withStructuredData: true })));
      read.forEach((page, at) => out.push(page.status === "fulfilled" ? { url: batch[at], ...page.value } : { url: batch[at], status: "error", detail: getErrorMessage(page.reason) }));
    }
    return out;
  },
});

/** Every link a finished site audit found from one page of the site to another, with its words: free for 30 days. */
export const crawlLinks = internalAction({
  args: { pullId: v.id("seoDataPulls"), offset: v.number(), requests: v.number() },
  returns: v.object({ rows: v.array(v.any()), more: v.boolean(), failure: v.optional(v.string()) }),
  handler: async (ctx, args) => {
    const crawl = await ctx.runQuery(internal.siteCrawlDetail.crawlOf, { pullId: args.pullId });
    if (!crawl) return { rows: [], more: false, failure: "No crawl for that pull." };
    const credentials = readDataForSeoCredentials();
    const rows: unknown[] = [];
    const PAGE = 1000;
    for (let request = 0; request < args.requests; request += 1) {
      const envelope = await postDataForSeoTask("/v3/on_page/links", { id: crawl.taskId, limit: PAGE, offset: args.offset + request * PAGE, filters: [["direction", "=", "internal"]] }, credentials);
      const task = envelope.tasks?.[0];
      if (!task) return { rows, more: false, failure: "DataForSEO's reply had no task in it." };
      if (task.status_code !== undefined && task.status_code >= 40000) return { rows, more: false, failure: task.status_message ?? `DataForSEO answered ${task.status_code}.` };
      const items = list(record(list(task.result)[0])?.items).map(record).filter((entry): entry is Record<string, unknown> => entry !== null);
      for (const item of items) {
        rows.push({
          from: text(item.link_from), to: text(item.link_to), words: text(item.text), type: text(item.type),
          dofollow: typeof item.dofollow === "boolean" ? item.dofollow : null, broken: item.is_broken === true,
          imageAlt: text(item.image_alt),
        });
      }
      if (items.length < PAGE) return { rows, more: false };
    }
    return { rows, more: true };
  },
});

/** The websites linking to each page, one link a website, with the linking page's title. */
export const buyBacklinks = internalAction({
  args: { runId: v.id("agentRuns"), companyId: v.id("companies"), targets: v.array(v.string()) },
  returns: v.array(v.any()),
  handler: async (ctx, args) => {
    const out: unknown[] = [];
    for (let start = 0; start < args.targets.length; start += AT_ONCE) {
      const batch = args.targets.slice(start, start + AT_ONCE);
      const answers = await Promise.allSettled(batch.map(async (target, at) => {
        const result = await buyOne(ctx, {
          runId: args.runId, companyId: args.companyId, operationId: "topic_page_backlinks", family: "Backlinks",
          path: "/v3/backlinks/backlinks/live", tag: `topic:${args.runId}:links:${start + at}`,
        }, { target, mode: "one_per_domain", limit: 200, include_subdomains: false, backlinks_status_type: "live" });
        const item = record(list(result)[0]) ?? record(result);
        const links = list(item?.items).map(record).filter((entry): entry is Record<string, unknown> => entry !== null).map((entry) => ({
          domainFrom: text(entry.domain_from), urlFrom: text(entry.url_from), titleFrom: text(entry.page_from_title),
          anchor: text(entry.anchor), dofollow: entry.dofollow === true, domainRank: number(entry.domain_from_rank), firstSeen: text(entry.first_seen),
        }));
        return { target, total: number(item?.total_count), links };
      }));
      answers.forEach((answer, at) => out.push(answer.status === "fulfilled" ? answer.value : { target: batch[at], failed: getErrorMessage(answer.reason) }));
    }
    return out;
  },
});
