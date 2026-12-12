"use node";

import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalAction, type ActionCtx } from "./_generated/server";
import { failureSummary } from "./roleRuns";
import type { Line } from "./topicalAuthorityRun";
import { metadataText } from "./utils/pageMetadata";
import { bareHost } from "./utils/topicMapBatches";
import { barePage } from "./utils/topicOwnPages";
import { fitPageRead, pageFacts } from "./utils/topicPages";
import { fetchPage } from "./webScrapeActions";

/**
 * The end of the monthly build, after it has sorted its topics (`topicMapRun.ts`). It writes no What to do: that's written only
 * when someone presses the eye on a page, and kept (Anthony, 12 December 2026: "what to do should never exist on the page, its
 * an ask hakken task only", advice-in-ask-hakken-2026-12-12.md). Until then this step read each group's pages, asked Jev about
 * them and worded each group's steps in advance.
 *
 * `adviseStep` keeps its name, as a build saved at that step is woken by it (`topicMap.watchBuild`), and so do the older
 * `briefStep` and `plainStep`. Each finishes the build, asking, reading and writing nothing. `readPage` is the page reader the
 * site audit reads pages with (`siteAuditPageReads.ts`), saving each read where Topics keeps them.
 */

/** A page with fewer words than this wasn't read as people see it: a cookie notice, or one that needs a browser to fill it. */
export const LEAST_WORDS = 100;

const resultValidator = v.object({ ok: v.boolean(), buildId: v.id("insightTopicBuilds"), why: v.optional(v.string()) });
type Result = { ok: boolean; buildId: Id<"insightTopicBuilds">; why?: string };

/** The build's own log, and its failure. */
export function buildTools(ctx: ActionCtx, buildId: Id<"insightTopicBuilds">, runId: Id<"agentRuns">, companyId: Id<"companies">) {
  const line: Line = async (heading, detail, failed = false) => {
    await ctx.runMutation(internal.roleRuns.logRunLine, { runId, companyId, heading, detail, failed });
  };
  const fail = async (why: string): Promise<Result> => {
    await line("Stopped", why, true);
    await ctx.runMutation(internal.topicMap.finishBuildInternal, { buildId, status: "FAILED", why });
    await ctx.runMutation(internal.roleRuns.finishRoleRun, { runId, status: "FAILED", summary: why });
    return { ok: false, buildId, why };
  };
  return { line, fail };
}

type BuildState = { companyId: Id<"companies">; companyWebsiteId: Id<"companyWebsites">; month: string; runId: Id<"agentRuns"> };

/** Why a page that was fetched isn't the page asked for, or null: an error page, or one sent on to another website or its home page. */
function notThePage(url: string, landedUrl: string, code: number | null): string | null {
  if (code !== null && code >= 400) return `The page answered ${code}.`;
  try {
    const [from, to] = [new URL(url), new URL(landedUrl)];
    if (bareHost(from.hostname) !== bareHost(to.hostname)) return "It sends people on to another website.";
    return barePage(to.pathname) === "/" && barePage(from.pathname) !== "/" ? "It sends people on to the home page." : null;
  } catch {
    return "It landed on an address that isn't one.";
  }
}

export const movedOn = (page: string, landedUrl: string): boolean => {
  try {
    return barePage(new URL(landedUrl).pathname) !== barePage(page);
  } catch {
    return true;
  }
};

/** The reader turning everything away: its key, its credit or too many at once. No other page would be read either. */
const READER_STOPPED = new Set([401, 402, 429]);

/**
 * One page read and saved. "NOT_YET" where the reader failed and not the page: a lost connection, its own error or no answer in
 * time. "STOPPED" where it's turning everything away. Neither is saved, as every company's builds share what is.
 */
export async function readPage(ctx: ActionCtx, url: string, month: string): Promise<"READ" | "FAILED" | "NOT_YET" | "STOPPED"> {
  const page = await fetchPage({ url, mainContentOnly: true, withStructuredData: true });
  const host = bareHost(new URL(url).hostname);
  const failed = async (why: string) => {
    await ctx.runMutation(internal.topicPages.savePageReadInternal, { read: { url, landedUrl: url, host, month, status: "FAILED", why, words: 0, headings: [], links: [], figures: 0, author: false, dates: [], updated: [], faq: false, text: "" } });
    return "FAILED" as const;
  };
  if (page.status === "error") {
    if (page.reason === "refused" && READER_STOPPED.has(page.httpStatus ?? 0)) return "STOPPED";
    if (page.reason === "failed" || page.reason === "timeout" || (page.reason === "refused" && (page.httpStatus === 408 || (page.httpStatus ?? 0) >= 500))) return "NOT_YET";
    return await failed(page.reason === "refused" && page.httpStatus ? `The reader answered ${page.httpStatus}.` : `It couldn't be read (${page.reason}).`);
  }
  const landedUrl = metadataText(page.metadata, "url", "sourceURL") ?? url;
  const code = Number(page.metadata.statusCode);
  const wrong = notThePage(url, landedUrl, Number.isFinite(code) && code > 0 ? code : null);
  if (wrong) return await failed(wrong);
  const facts = pageFacts(page.markdown, landedUrl, metadataText(page.metadata, "title", "ogTitle") ?? null, page.structuredData ?? []);
  const { title, ...rest } = facts;
  await ctx.runMutation(internal.topicPages.savePageReadInternal, { read: fitPageRead({ url, landedUrl, host, month, status: "READ" as const, ...(title ? { title } : {}), ...rest, text: page.markdown }) });
  return "READ";
}

/**
 * A running build at its last step finishes, with nothing asked, read or written. One that isn't running has nothing to do: a
 * finished build woken here, as one having What to do written again before 12 December 2026 was, is left as it is.
 */
export async function finishRunning(ctx: ActionCtx, buildId: Id<"insightTopicBuilds">): Promise<Result> {
  const state = await ctx.runQuery(internal.topicMap.buildStateInternal, { buildId });
  if (!state || state.status !== "RUNNING" || !state.runId) return { ok: false, buildId, why: "The build isn't running." };
  const { line, fail } = buildTools(ctx, buildId, state.runId, state.companyId);
  try {
    return await finishBuild(ctx, buildId, { companyId: state.companyId, companyWebsiteId: state.companyWebsiteId, month: state.month, runId: state.runId }, line);
  } catch (error) {
    return await fail(failureSummary(error));
  }
}

export const adviseStep = internalAction({ args: { buildId: v.id("insightTopicBuilds") }, returns: resultValidator, handler: async (ctx, args): Promise<Result> => await finishRunning(ctx, args.buildId) });
/** Builds saved at the brief step before 9 December 2026, or at the plainer-words step before that. */
export const briefStep = internalAction({ args: { buildId: v.id("insightTopicBuilds") }, returns: resultValidator, handler: async (ctx, args): Promise<Result> => await finishRunning(ctx, args.buildId) });
export const plainStep = internalAction({ args: { buildId: v.id("insightTopicBuilds") }, returns: resultValidator, handler: async (ctx, args): Promise<Result> => await finishRunning(ctx, args.buildId) });

/** The build's end: done, its old page reads and builds cleared, and its topical map made again. */
export async function finishBuild(ctx: ActionCtx, buildId: Id<"insightTopicBuilds">, state: BuildState, line: Line): Promise<Result> {
  const summary = "Topics sorted and measured. What to do is written when the eye is pressed.";
  await line("Saved", summary);
  await ctx.runMutation(internal.topicMap.finishBuildInternal, { buildId, status: "DONE" });
  await ctx.runMutation(internal.roleRuns.finishRoleRun, { runId: state.runId, status: "SUCCESS", summary });
  // On their own, so a fault in clearing up never fails a build that's done.
  await ctx.scheduler.runAfter(0, internal.topicPages.clearOldReads, { month: state.month });
  await ctx.scheduler.runAfter(0, internal.topicMap.clearOldBuilds, { companyWebsiteId: state.companyWebsiteId });
  // The website's topical map is made again beside it, from this month's searches (topical-maps-build-plan-2026-12-10.md).
  await ctx.scheduler.runAfter(0, internal.topicalMaps.startMapInternal, { companyWebsiteId: state.companyWebsiteId });
  return { ok: true, buildId };
}
