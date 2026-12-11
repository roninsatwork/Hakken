"use node";

import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { ActionCtx } from "./_generated/server";
import { ask } from "./insightsAsk";
import type { TeamMember } from "./insightsTeam";
import { monthFirstDay } from "./mapResults";
import { ideasForSeeds } from "./mapSearchIdeas";
import { failureSummary } from "./roleRuns";
import { readWebsitePages } from "./siteAuditPageReads";
import { readOwnPages } from "./topicBuildReads";
import { MAP_READS_AT_ONCE } from "./topicPages";
import { systemFor, type Line } from "./topicalAuthorityRun";
import { matchRows } from "./topicalMapsRun";
import { appError } from "./utils/appError";
import { BUSY_WAIT_MS, BUSY_WAITS } from "./utils/topicalAuthority";
import { kindOfPage } from "./utils/topicTeamAdvice";
import { BRIEF_FORMAT, BRIEFS_AT_ONCE, briefPrompt, checkBriefs, writtenFor, type Brief, type BriefPage } from "./utils/topicalMapsBrief";
import {
  GROUP_FORMAT, POOL_MOST, SEARCH_FLOOR, bareAddress, barePath, brandOf, checkGrouping, cleanIdeas, coverOf, groupPrompt, linksFor, mapLines, planOf, seedsFor, type SortedSearch,
  plannedPages, statusOf, unsharedFaults, unsharedSearches, type LinkPage, type PoolSearch,
} from "./utils/topicalMapsFull";

/**
 * A website's full topical map made, searches first, a step at a time (topical-maps-full-map-plan-2026-12-11.md, "How a map
 * is made"; Anthony, 11 December 2026: "Searches first"). Each step hands on to the next, as a Convex action stops at ten
 * minutes, and `topicalMaps.watchMap` begins again one that stops moving.
 *
 * IDEAS, a key topic a step: seeds picked by code, Visibility's ideas for them, cleaned. GROUP, a key topic a step: the Topical
 * Authority specialist groups its searches into pages, sent back once where it broke a rule. RESULTS: Visibility asked for
 * Google's first page for every search, and the figures it hasn't got, then waited for. CHECK, a key topic a step: a page whose
 * searches share none of Google's top 10 sent back once. MATCH: the website's pages set against the map, as the first map
 * does, then each page you have told from one to improve. READS: the website's pages on the map read for their headings and
 * links. BRIEF: a brief for each page to write or improve. FINISH: the links, the plan by month and how much it covers.
 */

type Stage = "IDEAS" | "GROUP" | "RESULTS" | "CHECK" | "MATCH" | "READS" | "BRIEF" | "FINISH";
type State = NonNullable<Awaited<ReturnType<typeof fullState>>>;
type Stop = (why: string) => Promise<null>;

/**
 * The most a full map may spend: its own run's cost, with what it asked Visibility to buy for it (`askedUsd`). Both are
 * Anthony's (11 December 2026): a first map "$50 for the fist one", and a month's after it "$15". Firecrawl's page reads are
 * counted by number, as their price is the plan's.
 */
export const FIRST_MAP_MOST_USD = 50;
export const MONTH_MAP_MOST_USD = 15;
const capOf = (state: State) => (state.firstMap ? FIRST_MAP_MOST_USD : MONTH_MAP_MOST_USD);

const GROUP_ASK_MS = 5 * 60 * 1000;
const GROUP_TOKENS = 24_000;
const BRIEF_ASK_MS = 3 * 60 * 1000;
const BRIEF_TOKENS = 12_000;
/** Brief asks sent at once in a step, of `BRIEFS_AT_ONCE` pages each. */
const BRIEF_ASKS_AT_ONCE = 3;
/** The website's pages that sell handed to the specialist, the most clicked first. */
const OWN_PAGES = 60;
/** What a brief's ask is given at most: the website's page's headings, and Google's questions and related searches. */
const HEADINGS_SHOWN = 30;
const GOOGLE_QUESTIONS_SHOWN = 8;
const RELATED_SHOWN = 10;
/** How long Visibility's answers are waited for, a look at a time, before the map goes on without the rest. */
const RESULTS_LOOK_MS = 5 * 60 * 1000;
const RESULTS_MOST_WAIT_MS = 60 * 60 * 1000;
/** How long a step reads the website's pages for before handing on. */
const READ_STEP_MS = 6 * 60 * 1000;
/** The website's pages on a map read at most. */
const READS_MOST = 400;
/** Searches looked up a query at a time: a results page is a few kilobytes. */
const RESULTS_AT_ONCE = 150;
/** Rows saved a mutation at a time. */
const SAVED_AT_ONCE = 200;

async function fullState(ctx: ActionCtx, buildId: Id<"insightMapBuilds">) {
  return await ctx.runQuery(internal.topicalMapsFull.fullStateInternal, { buildId });
}

async function handOn(ctx: ActionCtx, buildId: Id<"insightMapBuilds">, stage: Stage, waitMs = 0): Promise<null> {
  await ctx.runMutation(internal.topicalMaps.stepInternal, { buildId, stage, ...(waitMs ? { waitMs } : {}) });
  await ctx.scheduler.runAfter(waitMs, internal.topicalMapsRun.mapStep, { buildId });
  return null;
}

async function specialistOf(ctx: ActionCtx): Promise<TeamMember> {
  const specialist: TeamMember | null = await ctx.runQuery(internal.topicalAuthority.specialistInternal, {});
  if (!specialist?.isActive) throw appError("CONFLICT", "The Topical Authority specialist is off.");
  return specialist;
}

const overCap = (state: State) => state.spentUsd >= capOf(state);
const capWords = (state: State) => `The map has spent $${state.spentUsd.toFixed(2)} of the $${capOf(state)} it may`;

/** Each search's newest first page held this month, by search. */
async function firstPagesOf(ctx: ActionCtx, state: State, searches: readonly string[]) {
  const firstDay = monthFirstDay(state.startedAt);
  const held = new Map<string, { results: { position: number; domain: string; url?: string }[]; questions: string[]; related: string[] }>();
  const unique = [...new Set(searches)];
  for (let at = 0; at < unique.length; at += RESULTS_AT_ONCE) {
    for (const page of await ctx.runQuery(internal.mapResults.mapResultsHeldInternal, { searches: unique.slice(at, at + RESULTS_AT_ONCE), locationCode: state.locationCode, firstDay })) held.set(page.search, page);
  }
  return held;
}

/** The website's own pages that sell, "path | title", for the specialist to know what it has. */
async function ownPagesOf(ctx: ActionCtx, state: State): Promise<string[]> {
  return (await readOwnPages(ctx, state.companyWebsiteId))
    .filter((page) => page.seen && page.page !== "/" && kindOfPage(page.page) === "SERVICE")
    .sort((a, b) => b.clicks - a.clicks)
    .slice(0, OWN_PAGES)
    .map((page) => (page.title ? `${page.page} | ${page.title}` : page.page));
}

/**
 * The searches Jev sorted into the key topic on Topics Compared that the website itself is found for, each with its small
 * topic (Anthony, 11 December 2026: "yes use jev on topical maps"). None where Topics Compared hasn't sorted it yet.
 */
async function sortedOf(ctx: ActionCtx, state: State, name: string): Promise<SortedSearch[]> {
  const sorted = await ctx.runQuery(internal.topicalMapsFull.sortedTopicsInternal, { companyWebsiteId: state.companyWebsiteId, name });
  if (!sorted) return [];
  const rows: SortedSearch[] = [];
  for (const small of sorted.keys) {
    let cursor: string | null = null;
    for (;;) {
      const part: { rows: { search: string; volume: number }[]; cursor: string; done: boolean } = await ctx.runQuery(internal.topicalMapsFull.ownSortedPartInternal, { buildId: sorted.buildId, topicKey: small, cursor });
      rows.push(...part.rows.map((row) => ({ ...row, small })));
      if (part.done) break;
      cursor = part.cursor;
    }
  }
  return rows;
}

/** The business's offices, from the Local section's own Google profiles (the pillar keeps them; the map only reads). */
async function officesOf(ctx: ActionCtx, state: State): Promise<string[]> {
  return await ctx.runQuery(internal.topicalMapsFull.officesInternal, { companyWebsiteId: state.companyWebsiteId });
}

/** A try counted for a key topic the specialist or Visibility couldn't answer for, with a wait; after the last, it's left off. */
async function tried(ctx: ActionCtx, buildId: Id<"insightMapBuilds">, topic: State["topics"][number], stage: Stage, error: unknown, line: Line): Promise<null> {
  const why = failureSummary(error);
  const tries = topic.tries + 1;
  const last = tries >= BUSY_WAITS;
  await ctx.runMutation(internal.topicalMapsFull.topicTriedInternal, { buildId, key: topic.key, tries, ...(last ? { failed: why } : {}) });
  await line(topic.name, `Try ${tries} of ${BUSY_WAITS} stopped. ${why}`, true);
  return await handOn(ctx, buildId, stage, last ? 0 : BUSY_WAIT_MS);
}

async function ideasStep(ctx: ActionCtx, buildId: Id<"insightMapBuilds">, state: State, line: Line, stop: Stop): Promise<null> {
  const next = state.topics.find((topic) => !topic.ideas && !topic.failed);
  if (!next) return await handOn(ctx, buildId, "GROUP");
  const held = await ctx.runQuery(internal.topicalMapsFull.carriedTopicInternal, { buildId, key: next.key });
  if (held.carried) {
    await ctx.runMutation(internal.topicalMapsFull.saveGroupingInternal, { buildId, key: next.key, pages: held.carried.pages, volumes: held.carried.volumes, leftOut: held.carried.leftOut, carried: true });
    await line(next.name, `Carried on from the last map, as the key topic hasn't changed: ${held.carried.pages.length} pages. Nothing was bought or asked.`);
    return await handOn(ctx, buildId, "IDEAS");
  }
  if (overCap(state)) return await stop(`${capWords(state)}, so ${next.name}'s searches weren't bought.`);
  try {
    const brand = brandOf(state.host);
    const consoleSearches = await ctx.runQuery(internal.topicalMapsFull.consoleSearchesInternal, { companyWebsiteId: state.companyWebsiteId });
    const sorted = await sortedOf(ctx, state, next.name);
    const seeds = seedsFor(next, consoleSearches, brand, sorted);
    const bought = await ideasForSeeds(ctx, { runId: state.runId, companyId: state.companyId, seeds, locationCode: state.locationCode, now: Date.now() });
    if (bought.failed.length === seeds.length) throw appError("UPSTREAM_FAILURE", `Visibility couldn't buy ideas for any of ${next.name}'s ${seeds.length} searches.`);
    const taken = new Map((await ctx.runQuery(internal.topicalMapsFull.buildSearchesInternal, { buildId })).filter((row) => row.topic !== next.name).map((row) => [row.search, row.topic]));
    const ideas = [
      ...sorted.map((row) => ({ search: row.search, volume: row.volume })),
      ...bought.ideas.flatMap((each) => each.rows.map((row) => ({ search: row.keyword, volume: row.volume, intent: row.intent, seed: each.seed }))),
    ];
    const { pool, leftOut } = cleanIdeas(ideas, { seeds, floor: SEARCH_FLOOR, brand, taken, most: POOL_MOST, first: sorted.map((row) => row.search) });
    await ctx.runMutation(internal.topicalMapsFull.saveIdeasInternal, { buildId, key: next.key, seeds, found: ideas.length, pool, leftOut });
    await line(`${next.name}: searches`, [
      sorted.length
        ? `${sorted.length} searches ${state.host} is found for, sorted into ${next.name} by Jev on Topics Compared, in ${new Set(sorted.map((row) => row.small)).size} small topics.`
        : `Topics Compared has no sort for ${next.name} yet, so it started from its own words.`,
      `Started from ${seeds.length}: ${seeds.join(", ")}.`,
      `${bought.bought} bought from Visibility, ${seeds.length - bought.bought} held from the last 90 days${bought.failed.length ? `, ${bought.failed.length} failed (${bought.failed.join(", ")})` : ""}.`,
      `${ideas.length} ideas: ${pool.length} kept for the specialist, ${leftOut.length} left out.`,
    ].join("\n"));
    return await handOn(ctx, buildId, "IDEAS");
  } catch (error) {
    return await tried(ctx, buildId, next, "IDEAS", error, line);
  }
}

async function groupStep(ctx: ActionCtx, buildId: Id<"insightMapBuilds">, state: State, line: Line, stop: Stop): Promise<null> {
  const next = state.topics.find((topic) => topic.ideas && !topic.grouped && !topic.failed);
  if (!next) {
    if (!state.topics.some((topic) => topic.grouped)) return await stop(`No key topic could be mapped. ${state.topics.find((topic) => topic.failed)?.failed ?? ""}`.trim());
    return await handOn(ctx, buildId, "RESULTS");
  }
  const pool: PoolSearch[] = next.pool ?? [];
  if (!pool.length) {
    await ctx.runMutation(internal.topicalMapsFull.topicTriedInternal, { buildId, key: next.key, tries: next.tries, failed: "Visibility found no searches for it." });
    await line(next.name, "Visibility found no searches for it, so it has no map.", true);
    return await handOn(ctx, buildId, "GROUP");
  }
  if (overCap(state)) return await stop(`${capWords(state)}, so ${next.name} wasn't grouped.`);
  try {
    const specialist = await specialistOf(ctx);
    const run = { runId: state.runId, companyId: state.companyId, host: state.host };
    const { business } = await ctx.runQuery(internal.topicalMapsFull.carriedTopicInternal, { buildId, key: next.key });
    const asked = { business: business ? `${state.host}. ${business}` : state.host, host: state.host, topic: next, ownPages: await ownPagesOf(ctx, state), pool, offices: await officesOf(ctx, state) };
    const system = await systemFor(ctx, specialist, line);
    const save = async (checked: ReturnType<typeof checkGrouping>, faults?: string[]) => {
      await ctx.runMutation(internal.topicalMapsFull.saveGroupingInternal, {
        buildId, key: next.key, pages: checked.pages, volumes: pool, leftOut: checked.leftOut.map((row) => ({ ...row, step: "GROUP" as const })), ...(faults?.length ? { faults } : {}),
      });
    };
    if (next.groupFaults?.length) {
      const now = await ctx.runQuery(internal.topicalMapsFull.topicPagesInternal, { buildId, key: next.key });
      const nameOf = new Map(now.pages.map((page) => [page.key, page.name]));
      const current = mapLines(now.pages.map((page) => ({ ...page, searches: page.searches.map((each) => each.search), feedsName: page.feeds ? (nameOf.get(page.feeds) ?? null) : null })));
      const again = checkGrouping(await ask(ctx, run, specialist, `the map for ${next.name}, mended`, system.bare(GROUP_FORMAT), groupPrompt({ ...asked, current }, next.groupFaults), GROUP_ASK_MS, undefined, false, "LOW", GROUP_TOKENS), pool, next.name);
      if (again.pages.length && again.faults.length <= next.groupFaults.length) await save(again);
      if (again.faults.length) await line(`${next.name}: still at fault`, `Left out or kept as it was: ${(again.pages.length && again.faults.length <= next.groupFaults.length ? again.faults : next.groupFaults).join(" ")}`, true);
    } else {
      const first = checkGrouping(await ask(ctx, run, specialist, `the map for ${next.name}`, system(GROUP_FORMAT), groupPrompt(asked), GROUP_ASK_MS, undefined, false, "LOW", GROUP_TOKENS), pool, next.name);
      if (!first.pages.length) throw appError("UPSTREAM_FAILURE", `The specialist's map for ${next.name} held no page that keeps to the rules. ${first.faults.join(" ")}`);
      await save(first, first.faults);
      if (first.faults.length) {
        await line(`${next.name}: sent back`, first.faults.join("\n"), true);
        return await handOn(ctx, buildId, "GROUP");
      }
    }
    const unplaced = await ctx.runMutation(internal.topicalMapsFull.finishGroupingInternal, { buildId, key: next.key });
    const saved = await ctx.runQuery(internal.topicalMapsFull.topicPagesInternal, { buildId, key: next.key });
    const kinds = (kind: string) => saved.pages.filter((page) => page.kind === kind).length;
    await line(next.name, [
      `${saved.pages.length} pages: ${kinds("SELLS")} that sell, ${kinds("GUIDE")} guides and ${kinds("CASE_STUDY")} case studies, in ${new Set(saved.pages.flatMap((page) => (page.group ? [page.group] : []))).size} groups.`,
      `${saved.pages.reduce((sum, page) => sum + page.searches.length, 0)} of ${pool.length} searches placed.${unplaced ? ` ${unplaced} the specialist didn't place were left out.` : ""}`,
      ...saved.pages.map((page) => `${page.group ?? "Main"} | ${page.name} (${page.kind}): ${page.searches.map((each) => each.search).join(", ") || "no search"}`),
    ].join("\n"));
    return await handOn(ctx, buildId, "GROUP");
  } catch (error) {
    return await tried(ctx, buildId, next, "GROUP", error, line);
  }
}

async function resultsStep(ctx: ActionCtx, buildId: Id<"insightMapBuilds">, state: State, line: Line): Promise<null> {
  if (state.resultsAskedAt === null) {
    const asked = await ctx.runMutation(internal.topicalMapsFull.askResultsInternal, { buildId });
    await line("Google's first page", [
      `${asked.searches} searches on the map.`,
      asked.results ? `Visibility was asked for Google's first page for ${asked.results}, at $0.0006 each.` : "Google's first page is held this month for every one, so nothing was bought.",
      asked.volumes ? `${asked.volumes} searches had no figure, so Visibility was asked for them too.` : "",
      asked.askedUsd ? `Visibility buys them on its own run for about $${asked.askedUsd.toFixed(2)}, counted against the map's cap.` : "",
    ].filter(Boolean).join("\n"));
    return await handOn(ctx, buildId, "RESULTS", asked.results || asked.volumes ? RESULTS_LOOK_MS : 0);
  }
  const searches = await ctx.runQuery(internal.topicalMapsFull.mapSearchesInternal, { buildId });
  const held = await firstPagesOf(ctx, state, searches);
  const waited = Date.now() - state.resultsAskedAt;
  if (held.size < searches.length && waited < RESULTS_MOST_WAIT_MS) return await handOn(ctx, buildId, "RESULTS", RESULTS_LOOK_MS);
  const missing = await ctx.runMutation(internal.topicalMapsFull.fillFullVolumesInternal, { buildId });
  await line("Google's first page held", `${held.size} of ${searches.length} searches have Google's first page this month.${missing ? ` ${missing} searches still have no figure, so their pages show "None yet".` : ""}`, held.size < searches.length);
  return await handOn(ctx, buildId, "CHECK");
}

async function checkStep(ctx: ActionCtx, buildId: Id<"insightMapBuilds">, state: State, line: Line): Promise<null> {
  const next = state.topics.find((topic) => topic.grouped && !topic.checked && !topic.failed);
  if (!next) return await handOn(ctx, buildId, "MATCH");
  const now = await ctx.runQuery(internal.topicalMapsFull.topicPagesInternal, { buildId, key: next.key });
  const firstPages = await firstPagesOf(ctx, state, now.pages.flatMap((page) => page.searches.map((each) => each.search)));
  const resultsOf = new Map([...firstPages].map(([search, page]) => [search, new Set(page.results.flatMap((result) => (result.url ? [bareAddress(result.url)] : [])))]));
  const asPages = (pages: ReadonlyArray<{ name: string; searches: ReadonlyArray<{ search: string } | string> }>) => pages.map((page) => ({ name: page.name, searches: page.searches.map((each) => (typeof each === "string" ? each : each.search)) }));
  const unshared = unsharedSearches(asPages(now.pages), resultsOf);
  const count = (found: ReadonlyArray<{ searches: string[] }>) => found.reduce((sum, page) => sum + page.searches.length, 0);
  if (!unshared.length || overCap(state)) {
    await ctx.runMutation(internal.topicalMapsFull.topicCheckedInternal, { buildId, key: next.key });
    await line(`${next.name}: checked against Google`, unshared.length ? `${capWords(state)}, so ${unshared.length} pages whose searches share none of Google's top 10 weren't sent back.` : "Every page's searches share some of Google's top 10.");
    return await handOn(ctx, buildId, "CHECK");
  }
  const pool: PoolSearch[] = [
    ...now.pages.flatMap((page) => page.searches.map((each) => ({ search: each.search, volume: each.volume ?? null }))),
    ...now.leftOut.filter((row) => row.step === "GROUP").map((row) => ({ search: row.search, volume: row.volume ?? null })),
  ];
  try {
    const specialist = await specialistOf(ctx);
    const run = { runId: state.runId, companyId: state.companyId, host: state.host };
    const { business } = await ctx.runQuery(internal.topicalMapsFull.carriedTopicInternal, { buildId, key: next.key });
    const nameOf = new Map(now.pages.map((page) => [page.key, page.name]));
    const current = mapLines(now.pages.map((page) => ({ ...page, searches: page.searches.map((each) => each.search), feedsName: page.feeds ? (nameOf.get(page.feeds) ?? null) : null })));
    const system = await systemFor(ctx, specialist, line);
    const asked = { business: business ? `${state.host}. ${business}` : state.host, host: state.host, topic: next, ownPages: await ownPagesOf(ctx, state), pool, current, offices: await officesOf(ctx, state) };
    const again = checkGrouping(await ask(ctx, run, specialist, `the map for ${next.name}, held to Google`, system.bare(GROUP_FORMAT), groupPrompt(asked, unsharedFaults(unshared)), GROUP_ASK_MS, undefined, false, "LOW", GROUP_TOKENS), pool, next.name);
    const after = unsharedSearches(asPages(again.pages), resultsOf);
    const better = again.pages.length > 0 && count(after) < count(unshared);
    if (better) {
      const leftOut = [...again.leftOut, ...again.unplaced.map((search) => ({ search, why: "It fits no page of this key topic." }))].map((row) => ({ ...row, step: "GROUP" as const }));
      await ctx.runMutation(internal.topicalMapsFull.saveGroupingInternal, { buildId, key: next.key, pages: again.pages, volumes: pool, leftOut });
    }
    await ctx.runMutation(internal.topicalMapsFull.topicCheckedInternal, { buildId, key: next.key });
    await line(`${next.name}: checked against Google`, better
      ? `${count(unshared)} searches on ${unshared.length} pages shared none of Google's top 10 with their page. Sent back, and now ${count(after)} do.`
      : `${count(unshared)} searches on ${unshared.length} pages share none of Google's top 10 with their page. Sent back, and the answer was no better, so the map stays as it was.\n${unshared.map((page) => `${page.name}: ${page.searches.join(", ")}`).join("\n")}`, !better);
    return await handOn(ctx, buildId, "CHECK");
  } catch (error) {
    // A check that can't be asked leaves the map as the specialist grouped it.
    await ctx.runMutation(internal.topicalMapsFull.topicCheckedInternal, { buildId, key: next.key });
    await line(`${next.name}: checked against Google`, `It couldn't be sent back, so the map stays as it was. ${failureSummary(error)}`, true);
    return await handOn(ctx, buildId, "CHECK");
  }
}

async function matchFullStep(ctx: ActionCtx, buildId: Id<"insightMapBuilds">, state: State, line: Line): Promise<null> {
  const { rows, connected, shown, placeOf } = await matchRows(ctx, buildId, state, line);
  const firstPages = await firstPagesOf(ctx, state, rows.flatMap((row) => (row.mainSearch ? [row.mainSearch] : [])));
  const saved = rows.map((row) => {
    const status = statusOf({ mainSearch: row.mainSearch }, { page: row.page, have: row.status === "HAVE" }, state.host, row.mainSearch ? firstPages.get(row.mainSearch)?.results : undefined, row.mainSearch ? placeOf.get(row.mainSearch) : undefined);
    return { id: row.id, status, page: row.page, candidates: row.candidates, sure: row.sure, from: row.from, searches: row.searches };
  });
  for (let at = 0; at < saved.length; at += SAVED_AT_ONCE) await ctx.runMutation(internal.topicalMaps.saveMatchesInternal, { buildId, searchConsole: connected, rows: saved.slice(at, at + SAVED_AT_ONCE) });
  const counted = (status: string) => saved.filter((row) => row.status === status).length;
  await line("Your pages set against the map", `${counted("HAVE")} you have, ${counted("IMPROVE")} to improve and ${counted("WRITE")} to write, of ${saved.length}. ${rows.filter((row) => row.from === "PERSON").length} kept as a person set them. Search Console showed ${shown} of the website's pages in the last 3 months.`);
  return await handOn(ctx, buildId, "READS");
}

const addressOf = (state: State, path: string) => `https://${state.host}${path.startsWith("/") ? path : `/${path}`}`;

async function readsStep(ctx: ActionCtx, buildId: Id<"insightMapBuilds">, state: State, line: Line): Promise<null> {
  const paths = (await ctx.runQuery(internal.topicalMapsFull.pagesToReadInternal, { buildId })).slice(0, READS_MOST);
  const urls = paths.map((path) => addressOf(state, path));
  const outcome = await readWebsitePages(ctx, urls, state.month, Date.now() + READ_STEP_MS);
  if (outcome.left > 0 && !outcome.stopped) return await handOn(ctx, buildId, "READS");
  let read = 0;
  for (let at = 0; at < urls.length; at += MAP_READS_AT_ONCE) read += (await ctx.runQuery(internal.topicPages.headingsAndLinksInternal, { urls: urls.slice(at, at + MAP_READS_AT_ONCE), month: state.month })).length;
  await ctx.runMutation(internal.topicalMapsFull.savePagesReadInternal, { buildId, read, unread: urls.length - read });
  const stopped = outcome.stopped === "NO_KEY" ? " The page reader has no key, so the rest weren't read." : outcome.stopped === "BUSY" ? " The page reader turned the rest away." : "";
  await line("Your pages read", `${read} of your ${urls.length} pages on the map read for their headings and links.${stopped}`, read < urls.length);
  return await handOn(ctx, buildId, "BRIEF");
}

async function briefStep(ctx: ActionCtx, buildId: Id<"insightMapBuilds">, state: State, line: Line): Promise<null> {
  const next = state.topics.find((topic) => topic.done && !topic.briefed && !topic.failed);
  if (!next) return await handOn(ctx, buildId, "FINISH");
  const now = await ctx.runQuery(internal.topicalMapsFull.topicPagesInternal, { buildId, key: next.key });
  const due = now.pages.filter((page) => page.status !== "HAVE" && !(page.brief && page.brief.writtenFor === writtenFor(page)));
  // A brief from the last map is kept where its searches and its page haven't changed.
  const last = new Map((await ctx.runQuery(internal.topicalMapsFull.lastBriefsInternal, { buildId, key: next.key })).map((row) => [row.key, row.brief]));
  const kept = due.flatMap((page) => {
    const brief = last.get(page.key);
    return brief && brief.writtenFor === writtenFor(page) ? [{ id: page.id, brief }] : [];
  });
  if (kept.length) await ctx.runMutation(internal.topicalMapsFull.saveBriefsInternal, { buildId, briefs: kept });
  const keptIds = new Set(kept.map((each) => each.id));
  const open = due.filter((page) => !keptIds.has(page.id));
  if (!open.length || overCap(state)) {
    await ctx.runMutation(internal.topicalMapsFull.topicCheckedInternal, { buildId, key: next.key, briefed: true });
    await line(`${next.name}: briefs`, open.length ? `${capWords(state)}, so ${open.length} pages have no brief.` : `Every page to write or improve has its brief.${kept.length ? ` ${kept.length} kept from the last map.` : ""}`, open.length > 0);
    return await handOn(ctx, buildId, "BRIEF");
  }
  const batch = open.slice(0, BRIEFS_AT_ONCE * BRIEF_ASKS_AT_ONCE);
  const firstPages = await firstPagesOf(ctx, state, batch.flatMap((page) => page.searches.map((each) => each.search)));
  const improving = batch.filter((page) => page.status === "IMPROVE" && page.page);
  const headingsOf = new Map<string, string[]>();
  for (let at = 0; at < improving.length; at += MAP_READS_AT_ONCE) {
    for (const read of await ctx.runQuery(internal.topicPages.headingsAndLinksInternal, { urls: improving.slice(at, at + MAP_READS_AT_ONCE).map((page) => addressOf(state, page.page!)), month: state.month })) {
      headingsOf.set(read.url, read.headings.slice(0, HEADINGS_SHOWN).map((heading) => `H${heading.level} ${heading.text}`));
    }
  }
  const nameOf = new Map(now.pages.map((page) => [page.key, page.name]));
  const asked: BriefPage[] = batch.map((page) => {
    const pagesOf = page.searches.flatMap((each) => firstPages.get(each.search) ?? []);
    return {
      key: page.key, name: page.name, kind: page.kind, status: page.status === "IMPROVE" ? "IMPROVE" : "WRITE", group: page.group, feedsName: page.feeds ? (nameOf.get(page.feeds) ?? null) : null,
      searches: page.searches, questions: [...new Set(pagesOf.flatMap((each) => each.questions))].slice(0, GOOGLE_QUESTIONS_SHOWN), related: [...new Set(pagesOf.flatMap((each) => each.related))].slice(0, RELATED_SHOWN),
      page: page.page, headings: page.page ? (headingsOf.get(addressOf(state, page.page)) ?? []) : [],
    };
  });
  const specialist = await specialistOf(ctx);
  const run = { runId: state.runId, companyId: state.companyId, host: state.host };
  const { business } = await ctx.runQuery(internal.topicalMapsFull.carriedTopicInternal, { buildId, key: next.key });
  const who = business ? `${state.host}. ${business}` : state.host;
  const system = await systemFor(ctx, specialist, line);
  const parts: BriefPage[][] = [];
  for (let at = 0; at < asked.length; at += BRIEFS_AT_ONCE) parts.push(asked.slice(at, at + BRIEFS_AT_ONCE));
  const written = new Map<string, Brief>();
  const faulted: string[] = [];
  await Promise.all(parts.map(async (part, at) => {
    try {
      const first = checkBriefs(await ask(ctx, run, specialist, `briefs for ${next.name}, part ${at + 1}`, system(BRIEF_FORMAT), briefPrompt(who, next.name, part), BRIEF_ASK_MS, undefined, false, "LOW", BRIEF_TOKENS), part);
      let best = first;
      if (first.faults.length) {
        const again = checkBriefs(await ask(ctx, run, specialist, `briefs for ${next.name}, part ${at + 1}, mended`, system.bare(BRIEF_FORMAT), briefPrompt(who, next.name, part, first.faults), BRIEF_ASK_MS, undefined, false, "LOW", BRIEF_TOKENS), part);
        if (again.faults.length <= first.faults.length) best = { briefs: new Map([...first.briefs, ...again.briefs]), faults: again.faults };
      }
      for (const [key, brief] of best.briefs) written.set(key, brief);
      faulted.push(...best.faults);
    } catch (error) {
      faulted.push(`Part ${at + 1} couldn't be written. ${failureSummary(error)}`);
    }
  }));
  const idOf = new Map(batch.map((page) => [page.key, page.id]));
  const briefs = [...written].flatMap(([key, brief]) => (idOf.has(key) ? [{ id: idOf.get(key)!, brief }] : []));
  if (briefs.length) await ctx.runMutation(internal.topicalMapsFull.saveBriefsInternal, { buildId, briefs });
  await line(`${next.name}: briefs`, `${briefs.length} of ${batch.length} written. ${open.length - batch.length} still to write.${faulted.length ? `\nStill at fault: ${faulted.join(" ")}` : ""}`, faulted.length > 0);
  // A batch that wrote nothing counts as a try, so a specialist that never answers can't hold the map up for ever.
  if (!briefs.length) {
    const tries = next.tries + 1;
    if (tries >= BUSY_WAITS) {
      await ctx.runMutation(internal.topicalMapsFull.topicCheckedInternal, { buildId, key: next.key, briefed: true });
      return await handOn(ctx, buildId, "BRIEF");
    }
    await ctx.runMutation(internal.topicalMapsFull.topicTriedInternal, { buildId, key: next.key, tries });
    return await handOn(ctx, buildId, "BRIEF", BUSY_WAIT_MS);
  }
  return await handOn(ctx, buildId, "BRIEF");
}

async function finishStep(ctx: ActionCtx, buildId: Id<"insightMapBuilds">, state: State, line: Line): Promise<null> {
  const pages = await ctx.runQuery(internal.topicalMapsFull.finishPagesInternal, { buildId });
  const pace = await ctx.runQuery(internal.topicalMapsFull.paceInternal, { companyWebsiteId: state.companyWebsiteId });
  // Each of the website's pages on the map, and the pages of the website it links to in its words.
  const paths = [...new Set(pages.flatMap((page) => (page.status !== "WRITE" && page.page ? [page.page] : [])))];
  const linksOnPage = new Map<string, Set<string>>();
  const host = state.host.replace(/^www\./, "").toLowerCase();
  for (let at = 0; at < paths.length; at += MAP_READS_AT_ONCE) {
    const part = paths.slice(at, at + MAP_READS_AT_ONCE);
    const reads = await ctx.runQuery(internal.topicPages.headingsAndLinksInternal, { urls: part.map((path) => addressOf(state, path)), month: state.month });
    for (const read of reads) {
      const to = new Set<string>();
      for (const link of read.links) {
        try {
          const address = new URL(link.to);
          if (address.hostname.replace(/^www\./, "").toLowerCase() === host) to.add(barePath(address.pathname));
        } catch {
          // A link that isn't an address links to no page.
        }
      }
      linksOnPage.set(barePath(new URL(read.url).pathname), to);
    }
  }
  let linkCount = 0;
  let linksHad = 0;
  for (const groupKey of new Set(pages.map((page) => page.groupKey))) {
    const mine: LinkPage[] = pages.filter((page) => page.groupKey === groupKey).map((page) => ({ ...page, searches: [...page.searches].sort((a, b) => (b.volume ?? -1) - (a.volume ?? -1)).map((each) => each.search) }));
    const links = linksFor(mine, linksOnPage);
    linkCount += links.length;
    linksHad += links.filter((link) => link.have).length;
    await ctx.runMutation(internal.topicalMapsFull.saveLinksInternal, { buildId, groupKey, links });
  }
  const months = planOf(plannedPages(pages), pace, state.month);
  const monthRows = pages.map((page) => ({ id: page.id, month: months.get(page.id) ?? null }));
  for (let at = 0; at < monthRows.length; at += SAVED_AT_ONCE) await ctx.runMutation(internal.topicalMapsFull.saveMonthsInternal, { buildId, months: monthRows.slice(at, at + SAVED_AT_ONCE) });
  // How much of the map's searches the website covers: Google shows any page of it on its first page.
  const firstPages = await firstPagesOf(ctx, state, pages.flatMap((page) => page.searches.map((each) => each.search)));
  const shown = (search: string) => {
    const page = firstPages.get(search);
    return page ? page.results.some((result) => result.domain.replace(/^www\./, "").toLowerCase() === host) : undefined;
  };
  const covers: { groupKey: string; share: number; searches: number; volume: number }[] = [];
  for (const groupKey of ["", ...new Set(pages.map((page) => page.groupKey))]) {
    const cover = coverOf(pages.filter((page) => !groupKey || page.groupKey === groupKey).flatMap((page) => page.searches), shown);
    if (cover) covers.push({ groupKey, ...cover });
  }
  const places = pages.flatMap((page) => (page.place === null ? [] : [{ pageKey: `${page.groupKey}/${page.key}`, place: page.place }]));
  await ctx.runMutation(internal.topicalMapsFull.saveCoverInternal, { buildId, pace, covers, places });
  const whole = covers.find((cover) => cover.groupKey === "");
  const counted = (status: string) => pages.filter((page) => page.status === status).length;
  const mapped = state.topics.filter((topic) => topic.done).length;
  const summary = [
    `Map made for ${mapped} of ${state.topics.length} key topics: ${pages.length} pages, ${counted("HAVE")} you have, ${counted("IMPROVE")} to improve and ${counted("WRITE")} to write.`,
    `${linkCount} links, ${linksHad} of them on the website. The plan is ${pace} pages a month.`,
    whole ? `Google shows the website on its first page for ${Math.round(whole.share * 100)}% of the map's searches a month.` : "",
    `It spent $${state.spentUsd.toFixed(2)}.`,
  ].filter(Boolean).join(" ");
  await line("Saved", summary);
  await ctx.runMutation(internal.topicalMaps.finishMapInternal, { buildId, status: "DONE" });
  await ctx.runMutation(internal.roleRuns.finishRoleRun, { runId: state.runId, status: "SUCCESS", summary });
  return null;
}

/** The full map's next step, whichever it's on. */
export async function fullStep(ctx: ActionCtx, buildId: Id<"insightMapBuilds">, line: Line, stop: Stop): Promise<null> {
  const state = await fullState(ctx, buildId);
  if (!state || state.status !== "RUNNING") return null;
  switch (state.stage) {
    case "IDEAS": return await ideasStep(ctx, buildId, state, line, stop);
    case "GROUP": return await groupStep(ctx, buildId, state, line, stop);
    case "RESULTS": return await resultsStep(ctx, buildId, state, line);
    case "CHECK": return await checkStep(ctx, buildId, state, line);
    case "MATCH": return await matchFullStep(ctx, buildId, state, line);
    case "READS": return await readsStep(ctx, buildId, state, line);
    case "BRIEF": return await briefStep(ctx, buildId, state, line);
    case "FINISH": return await finishStep(ctx, buildId, state, line);
    default: return await stop(`The step ${state.stage} isn't one of the full map's.`);
  }
}
