import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalQuery, type ActionCtx } from "./_generated/server";
import { LIVE_REQUEST_TIMEOUT_MS, postDataForSeoTasks, readDataForSeoCredentials, readDataForSeoOutcome } from "./dataForSeoRest";
import { RESEARCH_CALLS, ideasTask, readIdeas, type ResearchCall } from "./keywordResearchCalls";
import { getErrorMessage } from "./utils/lang";

/**
 * Visibility's keyword ideas bought with nobody there, for a topical map (topical-maps-full-map-plan-2026-12-11.md, step 1;
 * Anthony, 11 December 2026: "Searches first"). Keyword research buys the same two calls when a person asks on its screen
 * (`keywordResearchRun.ts`, "ideas, terms match" and "ideas, questions"), and files them in `researchIdeas`, shared by every
 * company. A map asks for a key topic's seeds here: a seed whose ideas anyone bought in the last 90 days isn't bought again.
 * The ideas come from Google's own figures, never from tracked websites ("lets not use the competitors", 10 December 2026).
 */

/** A seed's ideas bought in this long are used again, for any company. */
export const IDEAS_FRESH_DAYS = 90;
/** Ideas of each kind bought for a seed: the most searched first. */
export const IDEAS_A_SEED = 100;
const DAY_MS = 24 * 60 * 60 * 1000;
/** Characters of what was sent to DataForSEO kept in the run's log. */
const SENT_KEPT_CHARS = 20_000;

export type SeedIdeas = { seed: string; rows: { keyword: string; volume: number | null; intent: string | null }[] };

const ideaRow = v.object({ keyword: v.string(), volume: v.union(v.number(), v.null()), intent: v.union(v.string(), v.null()) });

/** The seeds' newest ideas of both kinds bought since `since`, and the seeds still to buy. */
export const heldIdeasInternal = internalQuery({
  args: { seeds: v.array(v.string()), locationCode: v.number(), since: v.number(), sandbox: v.boolean() },
  returns: v.object({ held: v.array(v.object({ seed: v.string(), rows: v.array(ideaRow) })), due: v.array(v.string()) }),
  handler: async (ctx, args) => {
    const held: SeedIdeas[] = [];
    const due: string[] = [];
    for (const seed of args.seeds) {
      const kinds = [];
      for (const kind of ["TERMS", "QUESTIONS"] as const) {
        const newest = await ctx.db
          .query("researchIdeas")
          .withIndex("by_keyword_place_kind", (q) => q.eq("keyword", seed).eq("locationCode", args.locationCode).eq("kind", kind))
          .order("desc")
          .first();
        if (newest && newest.boughtAt >= args.since && (args.sandbox || !newest.sandbox)) kinds.push(newest);
      }
      if (kinds.length === 2) held.push({ seed, rows: kinds.flatMap((row) => row.rows.map((idea) => ({ keyword: idea.keyword, volume: idea.volume, intent: idea.intent }))) });
      else due.push(seed);
    }
    return { held, due };
  },
});

type Buyer = { ctx: ActionCtx; runId: Id<"agentRuns">; companyId: Id<"companies">; calls: number };

/** One live call, written down against the map's run whatever DataForSEO says, as Keyword research writes its own. */
async function buy(buyer: Buyer, call: ResearchCall, task: Record<string, unknown>): Promise<unknown> {
  const credentials = readDataForSeoCredentials();
  buyer.calls += 1;
  const tag = `map-ideas:${buyer.runId}:${buyer.calls}`;
  const sent = { ...task, tag };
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
  await buyer.ctx.runMutation(internal.keywordResearchRun.recordResearchCall, {
    runId: buyer.runId, companyId: buyer.companyId, lookupIds: [], operationId: call.id, family: call.family, tag,
    taskArgsJson: JSON.stringify(sent).slice(0, SENT_KEPT_CHARS), costUsd, sandbox: credentials.sandbox, ...(error ? { error } : {}),
    // Making a map is part of the core software fee (12 December 2026): charged to no one's credits.
    coreFee: true,
  });
  return error ? null : result;
}

/**
 * Each seed's ideas: held where anyone bought them in the last 90 days, bought now where not. A seed whose purchase failed
 * comes back with no rows and is named in `failed`, so the map says which seeds gave nothing.
 */
export async function ideasForSeeds(
  ctx: ActionCtx,
  args: { runId: Id<"agentRuns">; companyId: Id<"companies">; seeds: readonly string[]; locationCode: number; now: number; heldOnly?: boolean },
): Promise<{ ideas: SeedIdeas[]; bought: number; failed: string[] }> {
  // DataForSEO's sign-in is read only where something is to buy: ideas held from the last 90 days need none.
  let sandbox = false;
  try {
    sandbox = readDataForSeoCredentials().sandbox;
  } catch {
    // Not connected: a seed whose ideas are held still has them, and buying one that isn't says so below.
  }
  const seeds = [...new Set(args.seeds.map((seed) => seed.toLowerCase().trim()).filter(Boolean))];
  const { held, due } = await ctx.runQuery(internal.mapSearchIdeas.heldIdeasInternal, {
    seeds, locationCode: args.locationCode, since: args.now - IDEAS_FRESH_DAYS * DAY_MS, sandbox,
  });
  if (!due.length) return { ideas: held, bought: 0, failed: [] };
  // Only what's held: a map that's asking Jev about what it bought, or its searches cleaned again, never buys.
  if (args.heldOnly) return { ideas: held, bought: 0, failed: due };
  const credentials = readDataForSeoCredentials();
  const buyer: Buyer = { ctx, runId: args.runId, companyId: args.companyId, calls: 0 };
  const ideas: SeedIdeas[] = [...held];
  const failed: string[] = [];
  for (const seed of due) {
    const [termsResult, questionsResult] = await Promise.all([
      buy(buyer, RESEARCH_CALLS.terms, ideasTask(seed, args.locationCode, IDEAS_A_SEED, false)),
      buy(buyer, RESEARCH_CALLS.questions, ideasTask(seed, args.locationCode, IDEAS_A_SEED, true)),
    ]);
    if (termsResult === null && questionsResult === null) {
      failed.push(seed);
      ideas.push({ seed, rows: [] });
      continue;
    }
    const terms = readIdeas(termsResult);
    const questions = readIdeas(questionsResult);
    const kinds = [
      ...(termsResult !== null ? [{ kind: "TERMS" as const, ...terms }] : []),
      ...(questionsResult !== null ? [{ kind: "QUESTIONS" as const, ...questions }] : []),
    ];
    await ctx.runMutation(internal.keywordResearchRun.fileIdeas, { keyword: seed, locationCode: args.locationCode, sandbox: credentials.sandbox, limit: IDEAS_A_SEED, kinds });
    ideas.push({ seed, rows: [...terms.rows, ...questions.rows].map((row) => ({ keyword: row.keyword, volume: row.volume, intent: row.intent })) });
  }
  return { ideas, bought: due.length, failed };
}
