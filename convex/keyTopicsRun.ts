"use node";

import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalAction, type ActionCtx } from "./_generated/server";
import { generateTextWithResolvedModel } from "./aiProviderRegistry";
import { failureSummary } from "./roleRuns";
import { readOwnPages } from "./topicBuildReads";
import { appErrorMessage } from "./utils/appError";
import { pageReadCostUsd } from "./utils/autoSetupAgent";
import { mainPagesOf, readJson } from "./utils/autoSetupText";
import {
  FIND_INSTRUCTION, FIND_SCHEMA, MENU_LINKS, PAGES_LEAST, pagesForModel, readFound, readSuggested, sellingPages, SUGGEST_INSTRUCTION, SUGGEST_SCHEMA, withMenu,
  type KeyTopic, type SellingPage, type Sells,
} from "./utils/keyTopics";
import { fetchPage } from "./webScrapeActions";

/**
 * A website's key topics, read by Hakken from the website's own service and product pages (Anthony, 10 December 2026: "can
 * we add a button to auto fill out these from the website - be it services or products", then "hakken needs to do the same
 * for us"). The pages are the ones Hakken holds already, by address and title. A website added a minute ago has none, so
 * its home page is read for the pages its menu links to.
 *
 * One answer from the Auto Setup agent's model, checked by code: a topic that names no page it was shown is dropped.
 */

type HoldId = Id<"companyWebsites">;
type Site = NonNullable<Awaited<ReturnType<typeof siteOf>>>;

async function siteOf(ctx: ActionCtx, companyWebsiteId: HoldId) {
  return await ctx.runQuery(internal.keyTopics.siteForTopicsInternal, { companyWebsiteId });
}

/** The website's pages that sell something, with its menu's where few are held. `links`: the menu, where a run has read it. */
async function pagesOf(ctx: ActionCtx, companyWebsiteId: HoldId, site: Site, runId: Id<"agentRuns">, links?: readonly string[]): Promise<SellingPage[]> {
  const held = sellingPages(await readOwnPages(ctx, companyWebsiteId));
  if (held.length >= PAGES_LEAST) return held;
  if (links) return withMenu(held, mainPagesOf(site.host, links, MENU_LINKS));
  const home = await fetchPage({ url: `https://${site.host}/`, withLinks: true });
  await ctx.runMutation(internal.roleRuns.recordRunServiceCall, { runId, providerKey: "firecrawl", actionContext: `Read ${site.host}'s home page`, costUsd: pageReadCostUsd() });
  return home.status === "success" ? withMenu(held, mainPagesOf(site.host, home.links, MENU_LINKS)) : held;
}

/** One answer from the Auto Setup agent's model, priced on the run. Throws where the model can't be had. */
async function ask<T>(ctx: ActionCtx, site: Site, runId: Id<"agentRuns">, heading: string, instruction: string, schema: Record<string, unknown>, input: unknown): Promise<T | null> {
  const model = await ctx.runQuery(internal.aiModels.resolveModelConfigForExecution, { useCase: "agent", companyId: site.companyId, ...(site.model ? { requestedModelId: site.model } : {}) });
  const prompt = JSON.stringify(input, null, 1);
  const record = async (text: string, inputTokens: number, outputTokens: number, failed: boolean) => {
    await ctx.runMutation(internal.roleRuns.recordRunModelCall, {
      runId, companyId: site.companyId, actionContext: heading, modelId: model.modelId, providerKey: model.providerKey, providerModelId: model.providerModelId,
      inputTokens, outputTokens, promptContent: prompt, responseContent: text, ...(failed ? { failed: true } : {}),
    });
  };
  try {
    const response = await generateTextWithResolvedModel({ model, systemInstruction: instruction, contents: [{ type: "text", text: prompt }], jsonSchema: schema, temperature: 0.2 });
    await record(response.text ?? "", response.inputTokens ?? 0, response.outputTokens ?? 0, false);
    return readJson<T>(response.text ?? "");
  } catch (error) {
    await record(appErrorMessage(error, String(error)), 0, 0, true);
    throw error;
  }
}

export type FoundTopics = { topics: KeyTopic[]; sells: Sells; pages: number };

/**
 * The topics a website's own pages show it sells, less what its topics cover already. With `fromNothing` its saved topics
 * aren't shown to the model, which is how what Hakken finds by itself is checked. Null where its answer didn't read.
 */
export async function findTopics(ctx: ActionCtx, companyWebsiteId: HoldId, runId: Id<"agentRuns">, options: { links?: readonly string[]; fromNothing?: boolean } = {}): Promise<FoundTopics | null> {
  const site = await siteOf(ctx, companyWebsiteId);
  if (!site) return null;
  const pages = await pagesOf(ctx, companyWebsiteId, site, runId, options.links);
  if (!pages.length) return { topics: [], sells: "SERVICE", pages: 0 };
  const held = options.fromNothing ? [] : site.topics;
  const answer = await ask<{ sells?: unknown; topics?: unknown }>(ctx, site, runId, `Reading ${site.host}'s pages for its key topics`, FIND_INSTRUCTION, FIND_SCHEMA, {
    website: site.host, does: site.does, already: held.map(({ name, covers }) => ({ name, covers })), pages: pagesForModel(pages),
  });
  const topics = readFound(answer, pages.length, held);
  return topics && { topics, sells: answer?.sells === "products" ? "PRODUCT" : "SERVICE", pages: pages.length };
}

/** A press of one of the two buttons on Key topics: read, then saved for the page that's waiting. */
export const readWebsite = internalAction({
  args: { companyWebsiteId: v.id("companyWebsites"), kind: v.union(v.literal("FIND"), v.literal("SUGGEST")), press: v.number() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const job = await ctx.runQuery(internal.keyTopics.readJobInternal, args);
    if (!job) return null;
    const end = async (answer: { failed: string } | { topics: KeyTopic[]; sells: Sells } | { covers: string }) => {
      await ctx.runMutation(internal.keyTopics.endRead, { ...args, ...answer });
      return null;
    };
    try {
      await ctx.runMutation(internal.roleRuns.markRunStarted, { runId: job.runId });
      if (args.kind === "FIND") {
        const found = await findTopics(ctx, args.companyWebsiteId, job.runId);
        if (!found) return await end({ failed: "The model's answer couldn't be read." });
        return await end(found.pages ? { topics: found.topics, sells: found.sells } : { failed: "None of the website's pages could be read." });
      }
      const site = await siteOf(ctx, args.companyWebsiteId);
      if (!site) return await end({ failed: "The website isn't the company's any more." });
      const pages = await pagesOf(ctx, args.companyWebsiteId, site, job.runId);
      if (!pages.length) return await end({ failed: "None of the website's pages could be read." });
      const answer = await ask<{ covers?: unknown; pages?: unknown }>(ctx, site, job.runId, `Reading ${site.host}'s pages for ${job.name}`, SUGGEST_INSTRUCTION, SUGGEST_SCHEMA, {
        website: site.host, does: site.does, topic: job.name,
        others: site.topics.filter((topic) => topic.name.toLowerCase() !== job.name.toLowerCase()).map(({ name, covers }) => ({ name, covers })), pages: pagesForModel(pages),
      });
      const covers = readSuggested(answer, pages.length);
      return await end(covers === null ? { failed: "The model's answer couldn't be read." } : { covers });
    } catch (error) {
      return await end({ failed: failureSummary(error) });
    }
  },
});

/**
 * What Hakken finds on a website by itself, for a super admin to hold beside its saved topics: the saved ones aren't shown
 * to the model, nothing is saved and the company isn't charged. Run by hand: `npx convex run keyTopicsRun:checkFinding`.
 */
export const checkFinding = internalAction({
  args: { companyWebsiteId: v.id("companyWebsites") },
  returns: v.union(v.null(), v.object({ topics: v.array(v.object({ name: v.string(), covers: v.string() })), pages: v.number() })),
  handler: async (ctx, args): Promise<{ topics: KeyTopic[]; pages: number } | null> => {
    const runId: Id<"agentRuns"> | null = await ctx.runMutation(internal.keyTopics.startCheckInternal, args);
    if (!runId) return null;
    try {
      const found = await findTopics(ctx, args.companyWebsiteId, runId, { fromNothing: true });
      await ctx.runMutation(internal.roleRuns.finishRoleRun, { runId, status: found ? "SUCCESS" : "FAILED", summary: found ? `Found ${found.topics.map((topic) => topic.name).join(", ") || "nothing"}. Nothing was saved.` : "The model's answer couldn't be read." });
      return found && { topics: found.topics, pages: found.pages };
    } catch (error) {
      await ctx.runMutation(internal.roleRuns.finishRoleRun, { runId, status: "FAILED", summary: failureSummary(error) });
      return null;
    }
  },
});
