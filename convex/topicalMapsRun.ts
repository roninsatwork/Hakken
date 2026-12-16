"use node";

import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalAction, type ActionCtx } from "./_generated/server";
import { ask } from "./insightsAsk";
import type { TeamMember } from "./insightsTeam";
import { failureSummary } from "./roleRuns";
import { readOwnPages } from "./topicBuildReads";
import { MAP_MOST_USD } from "./topicalMaps";
import { fullStep } from "./topicalMapsFullRun";
import { askTexts, prepareStepJudge, stepJudgeOn } from "./topicStepJudge";
import { systemFor, type Line } from "./topicalAuthorityRun";
import { appError } from "./utils/appError";
import { BUSY_WAIT_MS, BUSY_WAITS } from "./utils/topicalAuthority";
import { LIKELY_YES } from "./utils/topicBrief";
import { kindOfPage } from "./utils/topicTeamAdvice";
import { candidatesFor, checkMap, isHad, MAP_FORMAT, mapPrompt, MATCH_CHECK, matchText, oneClaimEach, type MapKind, type OwnPageFacts, type ProposedPage } from "./utils/topicalMaps";
import { DECISION_JUDGE_NAME } from "./aiModelService";

/**
 * A website's topical map made, a step at a time (topical-maps-build-plan-2026-12-10.md, "How a map is made"). Each step hands
 * on to the next, as a Convex action stops at ten minutes, and `topicalMaps.watchMap` begins again one that stops moving.
 *
 * 1. PROPOSE, a key topic a step: the Topical Authority specialist proposes the pages it needs, from the wiki and what it
 *    covers, checked in code and sent back once where it breaks a rule. A key topic unchanged since the last map is carried on.
 * 2. MATCH: code finds each page's closest page on the website, by Search Console's searches and the words of its address
 *    and title, and Jev decides whether it's the page. A person's word on "Is this right?" wins. Searches with no figure are
 *    bought by Visibility.
 * 3. VOLUMES: the searches given their figures once Visibility has them, and the map saved.
 */

const ASK_MS = 2 * 60 * 1000;
const MAP_TOKENS = 6_000;
/** The website's own pages that sell handed to the specialist, the most clicked first. */
const OWN_PAGES = 60;
/** How long the figures Visibility was asked for are waited for, a look at a time, before the map is saved without them. */
const VOLUMES_LOOK_MS = 10 * 60 * 1000;
const VOLUMES_MOST_WAIT_MS = 60 * 60 * 1000;
/** Pages saved a write at a time. */
const SAVED_AT_ONCE = 100;

type State = NonNullable<Awaited<ReturnType<typeof readState>>>;
type Stop = (why: string) => Promise<null>;

async function readState(ctx: ActionCtx, buildId: Id<"insightMapBuilds">) {
  return await ctx.runQuery(internal.topicalMaps.mapStateInternal, { buildId });
}

async function handOn(ctx: ActionCtx, buildId: Id<"insightMapBuilds">, stage: "PROPOSE" | "MATCH" | "VOLUMES", waitMs = 0): Promise<null> {
  // The first map's steps, kept so a build begun before the full map finishes as it began.
  await ctx.runMutation(internal.topicalMaps.stepInternal, { buildId, stage, ...(waitMs ? { waitMs } : {}) });
  await ctx.scheduler.runAfter(waitMs, internal.topicalMapsRun.mapStep, { buildId });
  return null;
}

/** One key topic's pages from the specialist, checked, and asked again once where a rule was broken. */
async function proposeTopic(ctx: ActionCtx, state: State, topic: { name: string; covers: string }, inputs: { business: string; searches: { search: string; volume: number }[] }, line: Line): Promise<ProposedPage[]> {
  const specialist: TeamMember | null = await ctx.runQuery(internal.topicalAuthority.specialistInternal, {});
  if (!specialist?.isActive) throw appError("CONFLICT", "The Topical Authority specialist is off.");
  if (state.spentUsd > MAP_MOST_USD) throw appError("CONFLICT", `The map has spent $${state.spentUsd.toFixed(2)} of the $${MAP_MOST_USD} it may, so ${topic.name} wasn't asked about.`);
  const run = { runId: state.runId, companyId: state.companyId, host: state.host };
  const own = (await readOwnPages(ctx, state.companyWebsiteId))
    .filter((page) => page.seen && page.page !== "/" && kindOfPage(page.page) === "SERVICE")
    .sort((a, b) => b.clicks - a.clicks)
    .slice(0, OWN_PAGES)
    .map((page) => (page.title ? `${page.page} | ${page.title}` : page.page));
  const asked = { business: inputs.business ? `${state.host}. ${inputs.business}` : state.host, host: state.host, topic, ownPages: own, searches: inputs.searches };
  const system = await systemFor(ctx, specialist, line);
  const first = checkMap(await ask(ctx, run, specialist, `the map for ${topic.name}`, system(MAP_FORMAT), mapPrompt(asked), ASK_MS, undefined, false, "LOW", MAP_TOKENS), topic.name);
  let checked = first;
  if (first.faults.length) {
    await line(`${topic.name}: sent back`, first.faults.join("\n"), true);
    const again = checkMap(await ask(ctx, run, specialist, `the map for ${topic.name}, mended`, system.bare(MAP_FORMAT), mapPrompt(asked, first.faults), ASK_MS, undefined, false, "LOW", MAP_TOKENS), topic.name);
    if (again.faults.length <= first.faults.length && again.pages.length) checked = again;
  }
  if (!checked.pages.length) throw appError("UPSTREAM_FAILURE", `The specialist's map for ${topic.name} held no page that keeps to the rules. ${checked.faults.join(" ")}`);
  if (checked.faults.length) await line(`${topic.name}: still at fault`, `Left out or kept as it was: ${checked.faults.join(" ")}`, true);
  return checked.pages;
}

async function proposeStep(ctx: ActionCtx, buildId: Id<"insightMapBuilds">, state: State, line: Line, stop: Stop): Promise<null> {
  const next = state.topics.find((topic) => !topic.done && !topic.failed);
  if (!next) {
    if (!state.topics.some((topic) => topic.done)) return await stop(`No key topic could be mapped. ${state.topics[0]?.failed ?? ""}`.trim());
    return await handOn(ctx, buildId, "MATCH");
  }
  const inputs = await ctx.runQuery(internal.topicalMaps.proposeInputsInternal, { buildId, key: next.key });
  if (!inputs) return await stop(`${next.name} isn't one of the build's key topics.`);
  if (inputs.carried) {
    await ctx.runMutation(internal.topicalMaps.saveProposalInternal, { buildId, key: next.key, pages: inputs.carried, carried: true, tries: next.tries });
    await line(next.name, `Carried on from the last map, as the key topic hasn't changed: ${inputs.carried.length} pages. Nothing was asked.`);
    return await handOn(ctx, buildId, "PROPOSE");
  }
  const tries = next.tries + 1;
  try {
    const pages = await proposeTopic(ctx, state, next, inputs, line);
    await ctx.runMutation(internal.topicalMaps.saveProposalInternal, { buildId, key: next.key, pages: pages.map(({ key, name, kind, parentKey, depth, searches, why, order }) => ({ key, name, kind, parentKey, depth, searches, why, order })), tries });
    await line(next.name, pages.map((page) => `${"  ".repeat(page.depth - 1)}${page.name} (${page.kind}): ${page.searches.join(", ") || "no search"}`).join("\n"));
    return await handOn(ctx, buildId, "PROPOSE");
  } catch (error) {
    const why = failureSummary(error);
    const last = tries >= BUSY_WAITS;
    await ctx.runMutation(internal.topicalMaps.saveProposalInternal, { buildId, key: next.key, tries, ...(last ? { failed: why } : {}) });
    await line(next.name, `Try ${tries} of ${BUSY_WAITS} stopped. ${why}`, true);
    return await handOn(ctx, buildId, "PROPOSE", last ? 0 : BUSY_WAIT_MS);
  }
}

export type MatchState = { runId: Id<"agentRuns">; companyId: Id<"companies">; companyWebsiteId: Id<"companyWebsites">; host: string; topics: ReadonlyArray<{ key: string; name: string }> };
export type MatchRow = {
  id: Id<"insightMapPages">; groupKey: string; name: string; kind: MapKind; depth: number; mainSearch: string | null;
  status: "HAVE" | "WRITE"; page: string | null; candidates: string[]; sure: number | null; from: "HAKKEN" | "PERSON"; searches: { search: string; place?: number; page?: string }[];
};

/**
 * Each page on the map set against the website's own (plan step 3, and the full map's step 7): code ranks the website's
 * pages, Jev decides, a person's word wins, and one page of the website is had by one page of a key topic's map. Shared by
 * the first map and the full one, which goes on to tell a page you have from a page to improve.
 */
export async function matchRows(ctx: ActionCtx, buildId: Id<"insightMapBuilds">, state: MatchState, line: Line): Promise<{ rows: MatchRow[]; connected: boolean; shown: number; placeOf: Map<string, { search: string; page: string; position: number }> }> {
  const inputs = await ctx.runQuery(internal.topicalMaps.matchInputsInternal, { buildId });
  const wanted = [...new Set(inputs.pages.flatMap((page) => page.searches))];
  const fromConsole = await ctx.runQuery(internal.topicalMaps.searchConsolePagesInternal, { companyWebsiteId: state.companyWebsiteId, wanted });
  const shown = fromConsole.pages;
  const owned = await readOwnPages(ctx, state.companyWebsiteId);
  const searchesOf = new Map(shown.map((page) => [page.page, new Map(page.searches.map((each) => [each.search, { impressions: each.impressions, position: each.position }]))]));
  const own: OwnPageFacts[] = owned.filter((page) => page.seen || searchesOf.has(page.page)).map((page) => ({
    page: page.page, ...(page.title ? { title: page.title } : {}), ...(page.kind ? { classed: page.kind } : {}), searches: searchesOf.get(page.page) ?? new Map(),
  }));
  const ownOf = new Map(own.map((page) => [page.page, page]));
  // Where Google showed the website for each search: the page it showed most for it, and its average place there.
  const placeOf = new Map(fromConsole.places.map((each) => [each.search, each]));
  const choices = new Map(inputs.choices.map((choice) => [choice.pageKey, choice.page]));
  const answered = new Map(inputs.answered.map((each) => [`${each.key}|${each.page}`, each.sure]));
  const topicName = new Map(state.topics.map((topic) => [topic.key, topic.name]));
  type Row = MatchRow;
  // Jev's yes counts only for a page that may be the map's page: a page that sells is never had by an article. A case study
  // is had at its client's own page.
  const had = (page: { name: string; kind: MapKind }, at: string, sure: number | null) => isHad(page, ownOf.get(at) ?? { page: at }, sure, LIKELY_YES);
  const rows: Row[] = [];
  const toAsk: { key: string; row: Omit<Row, "status" | "sure">; text: string }[] = [];
  for (const page of inputs.pages) {
    const pageKey = `${page.groupKey}/${page.key}`;
    const searches = page.searches.map((search) => {
      const at = placeOf.get(search);
      return { search, ...(at ? { place: Math.round(at.position * 10) / 10, page: at.page } : {}) };
    });
    const candidates = candidatesFor(page, own);
    const about = { id: page.id, groupKey: page.groupKey, name: page.name, kind: page.kind, depth: page.depth, mainSearch: page.mainSearch ?? null };
    if (choices.has(pageKey)) {
      const chosen = choices.get(pageKey) ?? null;
      rows.push({ ...about, status: chosen ? "HAVE" : "WRITE", page: chosen ?? candidates[0] ?? null, candidates: chosen && !candidates.includes(chosen) ? [chosen, ...candidates] : candidates, sure: null, from: "PERSON", searches });
      continue;
    }
    const top = candidates[0];
    if (!top) {
      rows.push({ ...about, status: "WRITE", page: null, candidates, sure: null, from: "HAKKEN", searches });
      continue;
    }
    const kept = answered.get(`${pageKey}|${top}`);
    if (kept !== undefined) {
      rows.push({ ...about, status: had(page, top, kept) ? "HAVE" : "WRITE", page: top, candidates, sure: kept, from: "HAKKEN", searches });
      continue;
    }
    toAsk.push({ key: pageKey, row: { ...about, page: top, candidates, from: "HAKKEN", searches }, text: matchText(page, topicName.get(page.groupKey) ?? page.groupKey, ownOf.get(top), top) });
  }
  if (toAsk.length) {
    const run = { runId: state.runId, companyId: state.companyId };
    const prepared = await prepareStepJudge(ctx, run);
    if (!stepJudgeOn(prepared).checks) throw appError("CONFLICT", `${DECISION_JUDGE_NAME}'s page check is off, so whether the website has each page can't be decided.`);
    const said = await askTexts(ctx, run, prepared, [MATCH_CHECK], toAsk.map((each) => ({ key: each.key, business: state.host, text: each.text })));
    const value = new Map(said.map((each) => [each.key, each.yes?.[MATCH_CHECK.key]]));
    let unanswered = 0;
    for (const each of toAsk) {
      const yes = value.get(each.key);
      if (typeof yes !== "number") unanswered += 1;
      const sure = typeof yes === "number" ? yes : null;
      rows.push({ ...each.row, status: each.row.page && had(each.row, each.row.page, sure) ? "HAVE" : "WRITE", sure });
    }
    await line(`${DECISION_JUDGE_NAME}'s answers`, `${toAsk.length - unanswered} of ${toAsk.length} answered.\n${toAsk.map((each) => `${(value.get(each.key) ?? -1).toFixed(2)} ${each.key} at ${each.row.page}`).join("\n")}`, unanswered > 0);
  }
  const moved = oneClaimEach(rows);
  if (moved) await line("One page of yours for each page of the map", `${moved} pages ${DECISION_JUDGE_NAME} matched to a page already had by another page on the same key topic's map are to write.`);
  return { rows, connected: fromConsole.connected, shown: shown.length, placeOf };
}

async function matchStep(ctx: ActionCtx, buildId: Id<"insightMapBuilds">, state: State, line: Line): Promise<null> {
  const { rows, connected, shown } = await matchRows(ctx, buildId, state, line);
  const fromConsole = { connected };
  const saved = rows.map(({ id, status, page, candidates, sure, from, searches }) => ({ id, status, page, candidates, sure, from, searches }));
  for (let at = 0; at < saved.length; at += SAVED_AT_ONCE) await ctx.runMutation(internal.topicalMaps.saveMatchesInternal, { buildId, searchConsole: fromConsole.connected, rows: saved.slice(at, at + SAVED_AT_ONCE) });
  const have = rows.filter((row) => row.status === "HAVE").length;
  await line("Your pages set against the map", `${have} you have and ${rows.length - have} to write, of ${rows.length}. ${rows.filter((row) => row.from === "PERSON").length} kept as a person set them. Search Console showed ${shown} of the website's pages in the last 3 months.`);
  const asked = await ctx.runMutation(internal.topicalMaps.askVolumesInternal, { buildId });
  await line("Searches a month", asked ? `${asked} searches had no figure, so Visibility was asked for them, at $0.06 a request of up to 1,000.` : "Every search on the map has a figure already, so nothing was bought.");
  return await handOn(ctx, buildId, "VOLUMES", asked ? VOLUMES_LOOK_MS : 0);
}

async function volumesStep(ctx: ActionCtx, buildId: Id<"insightMapBuilds">, state: State, line: Line): Promise<null> {
  const missing = await ctx.runMutation(internal.topicalMaps.fillVolumesInternal, { buildId });
  const waited = state.volumesAskedAt === null ? 0 : Date.now() - state.volumesAskedAt;
  if (missing > 0 && (state.volumesAsked ?? 0) > 0 && waited < VOLUMES_MOST_WAIT_MS) return await handOn(ctx, buildId, "VOLUMES", VOLUMES_LOOK_MS);
  const proposed = state.topics.filter((topic) => topic.done).length;
  const summary = `Map made for ${proposed} of ${state.topics.length} key topics.${missing ? ` ${missing} searches still have no figure, so their pages show "None yet".` : ""}`;
  await line("Saved", summary);
  await ctx.runMutation(internal.topicalMaps.finishMapInternal, { buildId, status: "DONE" });
  await ctx.runMutation(internal.roleRuns.finishRoleRun, { runId: state.runId, status: "SUCCESS", summary });
  return null;
}

/** The build's next step, whichever it's on. A fault stops the build, saying why, and the last map stays up. */
export const mapStep = internalAction({
  args: { buildId: v.id("insightMapBuilds") },
  returns: v.null(),
  handler: async (ctx, { buildId }): Promise<null> => {
    const state = await readState(ctx, buildId);
    if (!state || state.status !== "RUNNING") return null;
    const line: Line = async (heading, detail, failed = false) => { await ctx.runMutation(internal.roleRuns.logRunLine, { runId: state.runId, companyId: state.companyId, heading, detail, failed }); };
    const stop: Stop = async (why) => {
      await line("Stopped", why, true);
      await ctx.runMutation(internal.topicalMaps.finishMapInternal, { buildId, status: "FAILED", why });
      await ctx.runMutation(internal.roleRuns.finishRoleRun, { runId: state.runId, status: "FAILED", summary: why });
      return null;
    };
    try {
      // A full map, searches first (topical-maps-full-map-plan-2026-12-11.md), has steps of its own.
      if (state.full) return await fullStep(ctx, buildId, line, stop);
      if (state.stage === "PROPOSE") return await proposeStep(ctx, buildId, state, line, stop);
      if (state.stage === "MATCH") return await matchStep(ctx, buildId, state, line);
      return await volumesStep(ctx, buildId, state, line);
    } catch (error) {
      return await stop(failureSummary(error));
    }
  },
});
