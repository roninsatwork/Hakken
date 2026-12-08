"use node";

import { v } from "convex/values";
import { appError } from "./utils/appError";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalAction, type ActionCtx } from "./_generated/server";
import { ask, type AskRun } from "./insightsAsk";
import type { TeamMember } from "./insightsTeam";
import { failureSummary } from "./roleRuns";
import { SAVE_CHUNK } from "./topicMap";
import { monthsBefore, TEXT_MOST } from "./topicPages";
import { notCheckedHosts } from "./utils/topicCounts";
import { fetchPage } from "./webScrapeActions";
import { whereItLands } from "./utils/pageLanding";
import { pageReadCostUsd } from "./utils/autoSetupAgent";
import { metadataText } from "./utils/pageMetadata";
import { buildMonth, pageFacts, pageKey, topicPagesToRead } from "./utils/topicPages";
import { questionsBySubtopic, topicLinks, topicParts } from "./utils/topicParts";
import {
  askedAgain, brandWords, carryOn, checkDaysOf, checkGrouping, checkNames, checkPlacement, figuresFor, groupPrompt, isBrandSearch, keyFor, namePrompt,
  onePage, oneTopicPerSearch, pageClusters, shownPage, placePrompt, placesOf, screenFigures, volumesOf, type Checked, type PageOf, type RankRow, type TopicCard,
} from "./utils/topicMap";
import { searchesOnce } from "./utils/searchFamilies";
import { askChecked as askSpecialist, MAP_TOKENS, systemFor } from "./topicalAuthorityRun";
import { BUSY_WAIT_MS, BUSY_WAITS, checkMap, MAP_FORMAT, mapPrompt, samePage, settleMap, type TopicFacts, type TopicMap } from "./utils/topicalAuthority";
import { carryMap, fittedFacts, topicKeywordFacts, topicPagePaths } from "./utils/topicFacts";
import { bareHost, byWebsiteInTurn, inBatches, inReadBatches } from "./utils/topicMapBatches";

/**
 * Sorts a website's keywords, and its tracked websites', into topics and groups (topical-authority-plan-2026-12-06.md,
 * phase 1). Pages first, then the AI for the rest, every answer checked in `utils/topicMap.ts` and asked again with its
 * faults. It reads only what Visibility saved, so it buys nothing.
 *
 * Steps, each handing on to the next, because a Convex action stops at ten minutes and placing 3,797 keywords takes
 * about nineteen (6 December 2026, when the first try was cut off): `buildTopicMap` reads, groups by shared pages and
 * names those groups; `placeStep` places what's left, a few batches a step; `finishStep` puts the topics into groups
 * and saves their figures; `mapStep` maps each measured topic into subtopics and pages with the specialist;
 * `readStep` reads their pages; `measureStep` counts the seven parts and hands on to the advice (`topicAdviceRun.ts`).
 * `topicMap.watchBuild` begins again a step that
 * stops without handing on.
 */

/** Times an answer is asked again with its faults. Placing asks once more at most, so a step stays inside its time. */
const AGAIN = 2;
const PLACE_AGAIN = 1;
const THINKING = "LOW";
/** Searches the AI places in one answer. */
const PLACE_BATCH = 200;
/** Page groups it names in one answer. */
const NAME_BATCH = 120;
/** The longest one answer may take: about a minute is usual for a batch of 200. */
const ASK_LIMIT_MS = 150 * 1000;
const ASK_TOKENS = 16_000;
/** A placing step starts no new batch after this, so its last, asked twice at the longest, ends inside ten minutes. */
const PLACE_STEP_MS = 3 * 60 * 1000;

type Line = (heading: string, detail: string, failed?: boolean) => Promise<void>;

async function askChecked<T>(ctx: ActionCtx, run: AskRun, member: TeamMember, what: string, prompt: string, check: (answer: unknown) => Checked<T>, again = AGAIN): Promise<Checked<T>> {
  const system = "You sort Google searches into topics for a business's website. You answer in JSON only.";
  let best: Checked<T> = { value: null, faults: ["No answer came back."] };
  for (let attempt = 0; attempt <= again && (attempt === 0 || best.faults.length > 0); attempt += 1) {
    let checked: Checked<T>;
    try {
      const answer = await ask(ctx, run, member, attempt === 0 ? what : `${what}, try ${attempt + 1}`, system, attempt === 0 ? prompt : askedAgain(prompt, best.faults), ASK_LIMIT_MS, undefined, false, THINKING, ASK_TOKENS);
      checked = check(answer);
    } catch (error) {
      checked = { value: null, faults: [failureSummary(error)] };
    }
    if (checked.value !== null && (best.value === null || checked.faults.length < best.faults.length)) best = checked;
    else if (best.value === null) best = checked;
  }
  return best;
}

const chunks = <T,>(list: readonly T[], size: number): T[][] => Array.from({ length: Math.ceil(list.length / size) }, (_, at) => list.slice(at * size, at * size + size));

type Site = { websiteId: Id<"websites">; host: string };

/**
 * Every website's ranked keywords, from Visibility, and the newest day it checked them: each website's places from its
 * latest keyword check only, as Visibility counts them (`topicMap.rankPageInternal`).
 */
async function readRanks(ctx: ActionCtx, sites: readonly Site[], locationCode: number): Promise<{ rows: RankRow[]; rankedOn: string | null }> {
  const rows: RankRow[] = [];
  let rankedOn: string | null = null;
  for (const [site, each] of sites.entries()) {
    const from: string | null = await ctx.runQuery(internal.siteSummaries.latestKeywordCheck, { websiteId: each.websiteId, locationCode });
    let cursor: string | null = null;
    for (;;) {
      const page: { rows: Omit<RankRow, "site">[]; day: string | null; cursor: string; done: boolean } = await ctx.runQuery(internal.topicMap.rankPageInternal, { websiteId: each.websiteId, host: each.host, locationCode, cursor, from });
      for (const row of page.rows) rows.push({ site, ...row });
      if (page.day && (!rankedOn || page.day > rankedOn)) rankedOn = page.day;
      if (page.done) break;
      cursor = page.cursor;
    }
  }
  return { rows, rankedOn };
}

/**
 * Where each website's ranking pages land, as the landing step found this month or last, or a topic's page read: a page
 * that sends people on to another page of the same website counts as that page (topical-authority-plan, "Old addresses
 * still rank"). A page that couldn't be checked counts as Google shows it.
 */
async function landedPages(ctx: ActionCtx, sites: readonly Site[], ranks: readonly RankRow[], month: string): Promise<PageOf> {
  const urls = [...new Set(ranks.filter((rank) => rank.url).map((rank) => rank.url as string))];
  const landed = await inReadBatches(urls, async (batch) => {
    const part = await ctx.runQuery(internal.topicMap.landedAddressesInternal, { urls: batch, months: [month, monthsBefore(month, 1)] });
    return { rows: part.landed, checked: part.checked };
  });
  const pathAt = new Map<string, string>();
  for (const { url, landedUrl } of landed) {
    try {
      const from = new URL(url);
      const to = new URL(landedUrl);
      if (bareHost(from.hostname) === bareHost(to.hostname)) pathAt.set(`${bareHost(from.hostname)}${onePage(from.pathname)}`, onePage(to.pathname));
    } catch {
      // An address that isn't one counts as Google shows it.
    }
  }
  return (site, page) => pathAt.get(`${bareHost(sites[site]?.host ?? "")}${onePage(page)}`) ?? onePage(page);
}

type KeywordRow = { keyword: string; topicKey?: string; leftOut?: "BRAND" | "UNRELATED"; volume: number; byAi?: boolean };

async function readKeywords(ctx: ActionCtx, buildId: Id<"insightTopicBuilds">): Promise<KeywordRow[]> {
  const rows: KeywordRow[] = [];
  let cursor: string | null = null;
  for (;;) {
    const page: { rows: KeywordRow[]; cursor: string; done: boolean } = await ctx.runQuery(internal.topicMap.keywordPageInternal, { buildId, cursor });
    rows.push(...page.rows);
    if (page.done) break;
    cursor = page.cursor;
  }
  return rows;
}

type MeasuredTopic = { key: string; name: string; keywords: { keyword: string; volume: number; subtopicKey?: string }[] };

/** The topics a build measures, with their keywords, each topic read a part at a time. */
async function readMeasured(ctx: ActionCtx, buildId: Id<"insightTopicBuilds">): Promise<MeasuredTopic[]> {
  const out: MeasuredTopic[] = [];
  for (const topic of await ctx.runQuery(internal.topicMap.measuredInternal, { buildId })) {
    const keywords: MeasuredTopic["keywords"] = [];
    for (let cursor: string | null = null, done = false; !done;) {
      const page: { rows: MeasuredTopic["keywords"]; cursor: string; done: boolean } = await ctx.runQuery(internal.topicMap.topicKeywordPageInternal, { buildId, topicKey: topic.key, cursor });
      keywords.push(...page.rows);
      cursor = page.cursor;
      done = page.done;
    }
    out.push({ ...topic, keywords });
  }
  return out;
}

/** The run's log line and its failure, shared by every step. */
function runTools(ctx: ActionCtx, buildId: Id<"insightTopicBuilds">, runId: Id<"agentRuns">, companyId: Id<"companies">) {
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

/** A topic's card for the AI: its key, name and its most searched keywords so far. */
function cardsOf(topics: readonly { key: string; name: string }[], rows: readonly KeywordRow[]): TopicCard[] {
  const samples = new Map<string, KeywordRow[]>();
  for (const row of rows) if (row.topicKey) samples.set(row.topicKey, [...(samples.get(row.topicKey) ?? []), row]);
  return topics.filter((topic) => samples.has(topic.key)).map((topic) => ({
    key: topic.key, name: topic.name, sample: (samples.get(topic.key) as KeywordRow[]).sort((a, b) => b.volume - a.volume).slice(0, 4).map((row) => row.keyword),
  }));
}

const resultValidator = v.object({ ok: v.boolean(), buildId: v.union(v.null(), v.id("insightTopicBuilds")), why: v.optional(v.string()) });
type Result = { ok: boolean; buildId: Id<"insightTopicBuilds"> | null; why?: string };

/**
 * The first step: read every website's keywords, leave out brand searches, carry last month's on and name the page
 * groups. Watched from the start (`topicMap.startBuildInternal`): given `buildId`, it's that build's first step begun
 * again by its watch, which clears what the try before saved and starts over.
 */
export const buildTopicMap = internalAction({
  args: { companyWebsiteId: v.id("companyWebsites"), month: v.optional(v.string()), buildId: v.optional(v.id("insightTopicBuilds")) },
  returns: resultValidator,
  handler: async (ctx, args): Promise<Result> => {
    const inputs = await ctx.runQuery(internal.topicMap.buildInputsInternal, { companyWebsiteId: args.companyWebsiteId });
    if (!inputs) return { ok: false, buildId: args.buildId ?? null, why: "It isn't one of the company's own websites." };
    const member = await ctx.runQuery(internal.topicalAuthority.specialistInternal, {});
    if (!member) return { ok: false, buildId: args.buildId ?? null, why: "The Topical Authority specialist isn't made yet." };
    let buildId: Id<"insightTopicBuilds">;
    let runId: Id<"agentRuns">;
    let sites: readonly Site[] = inputs.sites;
    let locationCode = inputs.locationCode;
    let again = false;
    if (args.buildId) {
      // Begun again: the build keeps its websites, place and month.
      const state = await ctx.runQuery(internal.topicMap.buildStateInternal, { buildId: args.buildId });
      if (!state || state.status !== "RUNNING" || !state.runId) return { ok: false, buildId: args.buildId, why: "The build isn't running." };
      buildId = args.buildId;
      runId = state.runId;
      sites = state.sites;
      locationCode = state.locationCode;
      again = true;
    } else {
      const month = args.month ?? new Date().toISOString().slice(0, 7);
      const started = await ctx.runMutation(internal.topicMap.startBuildInternal, {
        companyWebsiteId: args.companyWebsiteId, companyId: inputs.companyId, websiteId: inputs.websiteId, locationCode: inputs.locationCode, sites: inputs.sites, month,
      });
      if (!started) return { ok: false, buildId: null, why: "The Topical Authority specialist is switched off." };
      if ("running" in started) return { ok: false, buildId: started.running ?? null, why: `A build of ${month}'s topics for this website is running already.` };
      ({ buildId, runId } = started);
    }
    const run: AskRun = { runId, companyId: inputs.companyId, host: sites[0]?.host ?? "" };
    const { line, fail } = runTools(ctx, buildId, runId, inputs.companyId);
    try {
      if (again) {
        for (let more = true; more;) more = await ctx.runMutation(internal.topicMap.clearFirstStepInternal, { buildId });
        await line("Begun again", "The first step stopped without handing on, so it starts again from the keywords.", true);
      }
      const { rows, rankedOn } = await readRanks(ctx, sites, locationCode);
      const volumes = volumesOf(rows);
      const keywords = [...volumes.keys()];
      await line("Read the keywords", `${keywords.length} different keywords across ${sites.length} websites (${sites.map((site) => site.host).join(", ")}), as Visibility last checked them${rankedOn ? ` on ${rankedOn}` : ""}.`);
      if (keywords.length === 0) return await fail("Visibility holds no ranked keywords for these websites yet.");

      // A website's own name is left out.
      const words = brandWords(sites.map((site) => site.host), inputs.brandNames);
      const brand = new Set(keywords.filter((keyword) => isBrandSearch(keyword, words)));
      const toSort = keywords.filter((keyword) => !brand.has(keyword));

      // Last month's places, carried on.
      const previous = new Map<string, string>();
      const previousNames = new Map<string, string>();
      if (inputs.previousBuildId) {
        let cursor: string | null = null;
        for (;;) {
          const page: { places: { keyword: string; topicKey: string; topicName: string }[]; cursor: string; done: boolean } = await ctx.runQuery(internal.topicMap.previousPlacesInternal, { buildId: inputs.previousBuildId, cursor });
          for (const place of page.places) { previous.set(place.keyword, place.topicKey); previousNames.set(place.topicKey, place.topicName); }
          if (page.done) break;
          cursor = page.cursor;
        }
      }

      // Pages first.
      const clusters = pageClusters(rows, brand);
      const carried = carryOn(toSort, clusters, previous);
      await line("Grouped by shared pages", `${clusters.length} groups of keywords that two websites rank for with the same pages. ${carried.placed.size} keywords keep or join last month's topics; ${carried.newClusters.length} groups are new; ${carried.rest.length} keywords are left for the AI.`);

      // The new page groups, named. Two given one name are one topic.
      const taken = new Set<string>(previousNames.keys());
      const names = new Map<string, string>(previousNames);
      const keyByName = new Map<string, string>([...previousNames].map(([key, name]) => [name.toLowerCase(), key]));
      const topicForName = (name: string): string => {
        const known = keyByName.get(name.toLowerCase());
        if (known) return known;
        const key = keyFor(name, taken);
        names.set(key, name);
        keyByName.set(name.toLowerCase(), key);
        return key;
      };
      const place = new Map<string, string>(carried.placed);
      for (const batch of chunks(carried.newClusters, NAME_BATCH)) {
        const named = await askChecked(ctx, run, member, "Name the new page groups", namePrompt(batch, [...names.values()]), (answer) => checkNames(answer, batch.length));
        if (!named.value) return await fail(`The page groups couldn't be named: ${named.faults.join(" ")}`);
        if (named.faults.length) await line("Named, with faults left", named.faults.slice(0, 5).join(" "), true);
        batch.forEach((cluster, at) => {
          const key = topicForName((named.value as string[])[at] as string);
          for (const keyword of cluster) place.set(keyword, key);
        });
      }

      // Saved: the topics so far, and every keyword, placed, left out or still to place.
      const used = new Set(place.values());
      for (const batch of chunks([...names].filter(([key]) => used.has(key)).map(([key, name]) => ({ key, name })), 100)) {
        await ctx.runMutation(internal.topicMap.addTopicsInternal, { buildId, topics: batch });
      }
      const keywordRows = keywords.map((keyword) => {
        const volume = volumes.get(keyword) ?? 0;
        if (brand.has(keyword)) return { keyword, leftOut: "BRAND" as const, volume };
        const topicKey = place.get(keyword);
        return topicKey ? { keyword, topicKey, volume } : { keyword, volume };
      });
      for (const batch of chunks(keywordRows, SAVE_CHUNK)) await ctx.runMutation(internal.topicMap.saveKeywordsInternal, { buildId, keywords: batch });
      // A tracked website with no rankings saved yet is in no figure: the screens say so rather than show it ranking for none.
      const notChecked = notCheckedHosts(sites, rows);
      await ctx.runMutation(internal.topicMap.finishBuildInternal, { buildId, ...(rankedOn ? { rankedOn } : {}), notChecked });

      await ctx.runMutation(internal.topicMap.stepInternal, { buildId, stage: "PLACE" });
      await ctx.scheduler.runAfter(0, internal.topicMapRun.placeStep, { buildId });
      return { ok: true, buildId };
    } catch (error) {
      return await fail(failureSummary(error));
    }
  },
});

/** Place what's still to place, a few batches, then hand on: to itself while any are left, then to finishing. */
export const placeStep = internalAction({
  args: { buildId: v.id("insightTopicBuilds") },
  returns: resultValidator,
  handler: async (ctx, args): Promise<Result> => {
    const begun = Date.now();
    const state = await ctx.runQuery(internal.topicMap.buildStateInternal, { buildId: args.buildId });
    if (!state || state.status !== "RUNNING" || !state.runId) return { ok: false, buildId: args.buildId, why: "The build isn't running." };
    const runId = state.runId;
    const { line, fail } = runTools(ctx, args.buildId, runId, state.companyId);
    try {
      const member = await ctx.runQuery(internal.topicalAuthority.specialistInternal, {});
      if (!member) return await fail("The Topical Authority specialist isn't made yet.");
      const inputs = await ctx.runQuery(internal.topicMap.buildInputsInternal, { companyWebsiteId: state.companyWebsiteId });
      const run: AskRun = { runId, companyId: state.companyId, host: state.sites[0]?.host ?? "" };
      const rows = await readKeywords(ctx, args.buildId);
      const topics = [...state.topics];
      const taken = new Set(topics.map((topic) => topic.key));
      const keyByName = new Map(topics.map((topic) => [topic.name.toLowerCase(), topic.key]));
      const byKeyword = new Map(rows.map((row) => [row.keyword, row]));
      const waiting = rows.filter((row) => !row.topicKey && !row.leftOut).sort((a, b) => b.volume - a.volume).map((row) => row.keyword);
      let placedHere = 0;

      for (const batch of chunks(waiting, PLACE_BATCH)) {
        if (Date.now() - begun > PLACE_STEP_MS) break;
        const cards = cardsOf(topics, rows);
        const placed = await askChecked(ctx, run, member, "Place the other keywords", placePrompt(cards, batch, inputs?.business ?? ""), (answer) => checkPlacement(answer, batch, new Set(cards.map((card) => card.key))), PLACE_AGAIN);
        if (!placed.value) return await fail(`The keywords couldn't be placed: ${placed.faults.join(" ")}`);
        const newTopics: { key: string; name: string }[] = [];
        const topicForName = (name: string): string => {
          const known = keyByName.get(name.toLowerCase());
          if (known) return known;
          const key = keyFor(name, taken);
          keyByName.set(name.toLowerCase(), key);
          topics.push({ key, name, groupKey: "", inBusiness: true });
          newTopics.push({ key, name });
          return key;
        };
        const saves: { keyword: string; topicKey?: string; leftOut?: "UNRELATED"; byAi: boolean }[] = [];
        for (const [keyword, key] of placed.value.placed) saves.push({ keyword, topicKey: key, byAi: true });
        for (const made of placed.value.created) {
          const key = topicForName(made.name);
          for (const keyword of made.searches) saves.push({ keyword, topicKey: key, byAi: true });
        }
        // A keyword the AI called unrelated, or missed after asking again, is left out rather than guessed.
        const answered = new Set(saves.map((save) => save.keyword));
        for (const keyword of batch) if (!answered.has(keyword)) saves.push({ keyword, leftOut: "UNRELATED", byAi: true });
        if (newTopics.length) await ctx.runMutation(internal.topicMap.addTopicsInternal, { buildId: args.buildId, topics: newTopics });
        await ctx.runMutation(internal.topicMap.placeInternal, { buildId: args.buildId, rows: saves });
        // What this batch placed is a sample for the next.
        for (const save of saves) {
          const row = byKeyword.get(save.keyword);
          if (row) Object.assign(row, { topicKey: save.topicKey, leftOut: save.leftOut, byAi: true });
        }
        placedHere += batch.length;
        if (placed.faults.length) await line("Placed, with faults left", placed.faults.slice(0, 5).join(" "), true);
      }

      const left = waiting.length - placedHere;
      await line(left ? "Placed some" : "Placed every keyword", left ? `${placedHere} placed in this step and ${left} still to place.` : `${placedHere} placed in this step, so every keyword now sits in a topic or is left out.`);
      await ctx.runMutation(internal.topicMap.stepInternal, { buildId: args.buildId, stage: left ? "PLACE" : "LAND" });
      await ctx.scheduler.runAfter(0, left ? internal.topicMapRun.placeStep : internal.topicMapRun.landStep, { buildId: args.buildId });
      return { ok: true, buildId: args.buildId };
    } catch (error) {
      return await fail(failureSummary(error));
    }
  },
});

/** How long one landing step checks addresses before it hands on to itself, well inside an action's ten minutes. */
const LAND_STEP_MS = 4 * 60 * 1000;
/** Addresses checked at once, taken a website at a time in turn so no one website gets them all. */
const LANDINGS_AT_ONCE = 12;

/**
 * Where every tracked website's ranking address lands, checked once a month without reading the page
 * (`utils/pageLanding.ts`, no cost but the time): an old address Google still shows that sends people on counts as the
 * page it lands on in every figure (Anthony, 8 December 2026: "fix everything"). Hands on to itself while any are
 * left, then to grouping.
 */
export const landStep = internalAction({
  args: { buildId: v.id("insightTopicBuilds") },
  returns: resultValidator,
  handler: async (ctx, args): Promise<Result> => {
    const state = await ctx.runQuery(internal.topicMap.buildStateInternal, { buildId: args.buildId });
    if (!state || state.status !== "RUNNING" || !state.runId) return { ok: false, buildId: args.buildId, why: "The build isn't running." };
    const { line, fail } = runTools(ctx, args.buildId, state.runId, state.companyId);
    try {
      const started = Date.now();
      const { month } = buildMonth(state.month);
      const { rows: ranks } = await readRanks(ctx, state.sites, state.locationCode);
      const urls = [...new Set(ranks.flatMap((rank) => (rank.url ? [rank.url] : [])))];
      const queue = byWebsiteInTurn(await inReadBatches(urls, async (batch) => {
        const part = await ctx.runQuery(internal.topicPages.unlandedInternal, { urls: batch, month });
        return { rows: part.left, checked: part.checked };
      }));
      const saves: { url: string; month: string; landedUrl?: string; code?: number; problem?: string }[] = [];
      await Promise.all(Array.from({ length: LANDINGS_AT_ONCE }, async () => {
        while (queue.length && Date.now() - started < LAND_STEP_MS) {
          const url = queue.shift() as string;
          const landing = await whereItLands(url);
          saves.push({ url, month, ...landing });
        }
      }));
      for (const batch of chunks(saves, SAVE_CHUNK)) await ctx.runMutation(internal.topicPages.saveLandingsInternal, { landings: batch });
      const moved = saves.filter((save) => save.landedUrl && save.landedUrl !== save.url).length;
      const failed = saves.filter((save) => save.problem).length;
      const left = queue.length;
      const said = `${saves.length} of the tracked websites' ${urls.length} ranking addresses checked in this step. ${moved} send people on to another address, and ${failed} couldn't be checked so they count as Google shows them.`;
      await line(left ? "Checked where some pages land" : "Checked where every page lands", left ? `${said} ${left} still to check.` : said);
      if (!left) await ctx.runMutation(internal.topicPages.clearOldLandings, { month });
      await ctx.runMutation(internal.topicMap.stepInternal, { buildId: args.buildId, stage: left ? "LAND" : "FINISH" });
      await ctx.scheduler.runAfter(0, left ? internal.topicMapRun.landStep : internal.topicMapRun.finishStep, { buildId: args.buildId });
      return { ok: true, buildId: args.buildId };
    } catch (error) {
      return await fail(failureSummary(error));
    }
  },
});

/** Put the topics into groups, mark those outside the business and save each website's figures in each topic. */
export const finishStep = internalAction({
  args: { buildId: v.id("insightTopicBuilds") },
  returns: resultValidator,
  handler: async (ctx, args): Promise<Result> => {
    const state = await ctx.runQuery(internal.topicMap.buildStateInternal, { buildId: args.buildId });
    if (!state || state.status !== "RUNNING" || !state.runId) return { ok: false, buildId: args.buildId, why: "The build isn't running." };
    const runId = state.runId;
    const { line, fail } = runTools(ctx, args.buildId, runId, state.companyId);
    try {
      const member = await ctx.runQuery(internal.topicalAuthority.specialistInternal, {});
      if (!member) return await fail("The Topical Authority specialist isn't made yet.");
      const inputs = await ctx.runQuery(internal.topicMap.buildInputsInternal, { companyWebsiteId: state.companyWebsiteId });
      const run: AskRun = { runId, companyId: state.companyId, host: state.sites[0]?.host ?? "" };
      const rows = await readKeywords(ctx, args.buildId);
      const { rows: ranks } = await readRanks(ctx, state.sites, state.locationCode);

      // Every spelling of one search in one topic, so a total of topics counts its searches once.
      const moves = oneTopicPerSearch(rows);
      if (moves.size) {
        const moved = rows.filter((row) => moves.has(row.keyword));
        for (const row of moved) row.topicKey = moves.get(row.keyword);
        for (const batch of chunks(moved, SAVE_CHUNK)) {
          await ctx.runMutation(internal.topicMap.placeInternal, { buildId: args.buildId, rows: batch.map((row) => ({ keyword: row.keyword, topicKey: row.topicKey, byAi: row.byAi ?? false })) });
        }
        await line("Spellings of one search kept together", `${moves.size} keywords moved to the topic holding the other spellings of their search, so its searches count once.`);
      }

      const members = new Map<string, KeywordRow[]>();
      for (const row of rows) if (row.topicKey) members.set(row.topicKey, [...(members.get(row.topicKey) ?? []), row]);
      const topicKeys = [...members.keys()];
      const empty = state.topics.filter((topic) => !members.has(topic.key)).map((topic) => topic.key);
      if (empty.length) await ctx.runMutation(internal.topicMap.dropEmptyTopicsInternal, { buildId: args.buildId, keys: empty });
      const volumeOf = (key: string) => searchesOnce(members.get(key) ?? []);
      const pageOf = await landedPages(ctx, state.sites, ranks, state.month);

      // Groups, and which topics are outside the business.
      const groupCards = cardsOf(state.topics, rows).map((card) => ({ ...card, volume: volumeOf(card.key) }));
      const grouped = await askChecked(ctx, run, member, "Put the topics into groups", groupPrompt(groupCards, inputs?.business ?? "", inputs?.previousGroups ?? []), (answer) => checkGrouping(answer, topicKeys));
      if (!grouped.value) return await fail(`The topics couldn't be put into groups: ${grouped.faults.join(" ")}`);
      if (grouped.faults.length) await line("Grouped, with faults left", grouped.faults.slice(0, 5).join(" "), true);
      const groupTaken = new Set<string>();
      const groupOfTopic = new Map<string, string>();
      const groups = grouped.value.groups.map((group) => {
        const key = keyFor(group.name, groupTaken);
        for (const topic of group.topics) groupOfTopic.set(topic, key);
        return { key, name: group.name, topics: group.topics.length };
      });
      const loose = topicKeys.filter((key) => !groupOfTopic.has(key));
      if (loose.length) {
        const key = keyFor("Other", groupTaken);
        groups.push({ key, name: "Other", topics: loose.length });
        for (const topic of loose) groupOfTopic.set(topic, key);
      }
      await ctx.runMutation(internal.topicMap.saveGroupsInternal, { buildId: args.buildId, groups });

      // Each topic's figures, for every website compared.
      const byKeyword = new Map<string, RankRow[]>();
      for (const rank of ranks) byKeyword.set(rank.keyword, [...(byKeyword.get(rank.keyword) ?? []), rank]);
      const outside = grouped.value.outside;
      const extras = await saveScreenFigures(ctx, args.buildId, rows, byKeyword, state.sites.length, groupOfTopic, outside, pageOf);
      const topicRows = topicKeys.map((key) => {
        const list = members.get(key) as KeywordRow[];
        const figures = figuresFor(list.map((row) => row.keyword), byKeyword, state.sites.length, pageOf);
        return {
          ...extras.get(key),
          key,
          groupKey: groupOfTopic.get(key) as string,
          inBusiness: !outside.has(key),
          from: list.filter((row) => row.byAi).length < list.length / 2 ? "PAGES" as const : "AI" as const,
          keywords: list.length,
          volume: volumeOf(key),
          sites: figures.map((figure, site) => ({ websiteId: state.sites[site]?.websiteId as Id<"websites">, host: state.sites[site]?.host as string, ...figure })),
        };
      });
      for (const batch of chunks(topicRows, 50)) await ctx.runMutation(internal.topicMap.finishTopicsInternal, { buildId: args.buildId, topics: batch });

      const counts = {
        keywords: rows.length, topics: topicRows.length, groups: groups.length,
        brand: rows.filter((row) => row.leftOut === "BRAND").length,
        unrelated: rows.filter((row) => row.leftOut === "UNRELATED").length,
        byPages: rows.filter((row) => row.topicKey && !row.byAi).length,
        byAi: rows.filter((row) => row.topicKey && row.byAi).length,
      };
      const summary = `${counts.topics} topics in ${counts.groups} groups from ${counts.keywords} keywords: ${counts.byPages} placed by shared pages or last month, ${counts.byAi} by the AI, ${counts.brand} brand searches and ${counts.unrelated} unrelated left out. ${outside.size} topics are outside the business.`;
      await line("Topics saved", summary);
      await ctx.runMutation(internal.topicMap.finishBuildInternal, { buildId: args.buildId, counts });
      await ctx.runMutation(internal.topicMap.stepInternal, { buildId: args.buildId, stage: "MAP" });
      await ctx.scheduler.runAfter(0, internal.topicMapRun.mapStep, { buildId: args.buildId });
      return { ok: true, buildId: args.buildId };
    } catch (error) {
      return await fail(failureSummary(error));
    }
  },
});

/**
 * What the Topics screens read beside each topic's figures (`utils/topicMap.screenFigures`): each keyword's places on
 * its row, and each website's pages in each group and in all. Returns each topic's missing keywords and links, saved
 * with its figures.
 */
/** The screens' figures: pages are counted only in topics about the business, as every figure leaves the rest out. */
async function saveScreenFigures(ctx: ActionCtx, buildId: Id<"insightTopicBuilds">, rows: readonly KeywordRow[], byKeyword: ReadonlyMap<string, RankRow[]>, siteCount: number, groupOfTopic: ReadonlyMap<string, string>, outside: ReadonlySet<string>, pageOf?: PageOf) {
  const inTopic = rows.filter((row) => row.topicKey && groupOfTopic.has(row.topicKey));
  const volume = new Map(rows.map((row) => [row.keyword, row.volume]));
  const keywordsOf = new Map<string, string[]>();
  for (const row of inTopic) keywordsOf.set(row.topicKey as string, [...(keywordsOf.get(row.topicKey as string) ?? []), row.keyword]);
  const figures = screenFigures({
    topics: [...keywordsOf].map(([key, keywords]) => ({ key, groupKey: groupOfTopic.get(key) as string, keywords, inBusiness: !outside.has(key) })),
    rowsByKeyword: byKeyword,
    volumeOf: (keyword) => volume.get(keyword) ?? 0,
    siteCount,
    ...(pageOf ? { pageOf } : {}),
  });
  await ctx.runMutation(internal.topicMap.savePageCountsInternal, { buildId, groups: [...figures.groups].map(([key, pages]) => ({ key, pages })), all: figures.all });
  const shown = inTopic.filter((row) => !outside.has(row.topicKey as string)).map((row) => row.keyword);
  await ctx.runMutation(internal.topicMap.finishBuildInternal, { buildId, checkDays: checkDaysOf(shown, byKeyword, siteCount) });
  for (const batch of chunks(inTopic, PLACES_A_SAVE)) {
    // A place is saved with the page its address lands on, so every screen counts and opens one page (`landedPages`).
    await ctx.runMutation(internal.topicMap.saveKeywordPlacesInternal, {
      buildId,
      keywords: batch.map((row) => ({
        keyword: row.keyword,
        places: placesOf(row.keyword, byKeyword).filter((place) => place.site < siteCount).map((place) => (pageOf ? { ...place, page: shownPage(pageOf, place.site, place.page) } : place)),
      })),
    });
  }
  // Every keyword in a topic has its own page saved now: one of your pages reads only its own keywords.
  await ctx.runMutation(internal.topicMap.finishBuildInternal, { buildId, ownPagesSaved: true });
  return figures.topics;
}

/** Keywords' places saved at once: each a lookup and a write. */
const PLACES_A_SAVE = 200;

/**
 * The screens' figures for a build made before they were saved (6 December 2026, the first two builds), from the
 * same Visibility check its topics were measured from.
 */
export const fillScreenFigures = internalAction({
  args: { buildId: v.id("insightTopicBuilds") },
  returns: v.object({ topics: v.number(), keywords: v.number() }),
  handler: async (ctx, args) => {
    const state = await ctx.runQuery(internal.topicMap.buildStateInternal, { buildId: args.buildId });
    if (!state) throw appError("NOT_FOUND", "No such build.");
    const rows = await readKeywords(ctx, args.buildId);
    const { rows: ranks } = await readRanks(ctx, state.sites, state.locationCode);
    const byKeyword = new Map<string, RankRow[]>();
    for (const rank of ranks) byKeyword.set(rank.keyword, [...(byKeyword.get(rank.keyword) ?? []), rank]);
    const groupOfTopic = new Map(state.topics.filter((topic) => topic.groupKey).map((topic) => [topic.key, topic.groupKey]));
    const outside = new Set(state.topics.filter((topic) => !topic.inBusiness).map((topic) => topic.key));
    const extras = await saveScreenFigures(ctx, args.buildId, rows, byKeyword, state.sites.length, groupOfTopic, outside);
    await ctx.runMutation(internal.topicMap.patchTopicExtrasInternal, { buildId: args.buildId, topics: [...extras].map(([key, extra]) => ({ key, ...extra })) });
    return { topics: extras.size, keywords: rows.filter((row) => row.topicKey).length };
  },
});

/** The map may take a few minutes for a topic of hundreds of keywords; asked again once, it ends inside an action's ten. */
const MAP_LIMIT_MS = 3.5 * 60 * 1000;
const MAP_AGAIN = 1;

/**
 * Map one measured topic a step with the Topical Authority specialist, as its own advice run does
 * (`topicalAuthorityRun.writeTopicAdvice`), so the subtopics and the advice come from one map: the topic's keywords
 * into subtopics, each with the page that should answer it. It reads the facts the sections saved (Visibility,
 * Search Console's last three months, the site audit and each keyword's intent) and the Reading room's Topical
 * Authority articles. Google's questions are filed into the subtopics by code, by where Google showed them.
 */
export const mapStep = internalAction({
  args: { buildId: v.id("insightTopicBuilds") },
  returns: resultValidator,
  handler: async (ctx, args): Promise<Result> => {
    const state = await ctx.runQuery(internal.topicMap.buildStateInternal, { buildId: args.buildId });
    if (!state || state.status !== "RUNNING" || !state.runId) return { ok: false, buildId: args.buildId, why: "The build isn't running." };
    const runId = state.runId;
    const { line, fail } = runTools(ctx, args.buildId, runId, state.companyId);
    try {
      const member = await ctx.runQuery(internal.topicalAuthority.specialistInternal, {});
      if (!member) return await fail("The Topical Authority specialist isn't made yet.");
      const measured = await readMeasured(ctx, args.buildId);
      const planned = new Set(await ctx.runQuery(internal.topicMap.plannedTopicsInternal, { buildId: args.buildId }));
      const waiting = measured.filter((topic) => !planned.has(topic.key));
      const topic = waiting[0];
      const host = state.sites[0]?.host ?? "";
      // Last month's map carried on while little changed: nothing is asked, so the advice can be carried on too.
      const facts = topic ? await topicFactsFor(ctx, state, topic) : null;
      const carried = topic && facts ? await carriedMap(ctx, args.buildId, topic.key, facts.facts) : null;
      if (topic && facts && carried) {
        const subtopics = subtopicsOf(carried.map, facts.facts, facts.questions);
        await ctx.runMutation(internal.topicMap.savePlanInternal, { buildId: args.buildId, topicKey: topic.key, facts: facts.facts, map: carried.map, subtopics });
        await line(`Carried on ${topic.name}'s map`, `Last month's ${subtopics.length} subtopics, as few of its ${facts.facts.keywords.length} keywords came or went. ${carried.added} new ones joined the subtopic sharing most of their words.`);
      } else if (topic && facts) {
        // Each topic's map is a run of the specialist's own, with its own log and spend limit, as its advice runs are. A
        // step begun again goes on with the run it was asking on, whose answers so far are read back, not asked again.
        const openRunId = await ctx.runQuery(internal.topicMap.openMapRunInternal, { buildId: args.buildId, topicKey: topic.key });
        const mapRunId = openRunId ?? await ctx.runMutation(internal.topicalAuthority.startTopicRunInternal, { companyId: state.companyId, host, topic: topic.name, part: "MAP" });
        if (!mapRunId) return await fail("The Topical Authority specialist is switched off in Admin → Agents.");
        if (!openRunId) {
          // Saved waiting, with its run, before it's asked: a plan with neither a map nor a failure is still to map.
          const waitsSoFar = await ctx.runQuery(internal.topicMap.planWaitsInternal, { buildId: args.buildId, topicKey: topic.key });
          await ctx.runMutation(internal.topicMap.savePlanInternal, { buildId: args.buildId, topicKey: topic.key, facts: facts.facts, ...(waitsSoFar ? { waits: waitsSoFar } : {}), runId: mapRunId, subtopics: [] });
        }
        const mapLine: Line = async (heading, detail, failed = false) => { await ctx.runMutation(internal.roleRuns.logRunLine, { runId: mapRunId, companyId: state.companyId, heading, detail, failed }); };
        try {
          const system = await systemFor(ctx, member, mapLine);
          const run: AskRun = { runId: mapRunId, companyId: state.companyId, host };
          const mapped = await askSpecialist<TopicMap>(ctx, run, member, `the map of ${topic.name}`, system(MAP_FORMAT), mapPrompt(facts.facts), MAP_LIMIT_MS, MAP_TOKENS, (answer) => {
            const checked = checkMap(answer, facts.facts);
            return { value: checked.map, faults: checked.faults };
          }, MAP_AGAIN);
          const settled = settleMap(mapped.value, mapped.faults, facts.facts);
          const waits = settled || !mapped.busy ? 0 : (await ctx.runQuery(internal.topicMap.planWaitsInternal, { buildId: args.buildId, topicKey: topic.key })) + 1;
          if (!settled && mapped.busy && waits < BUSY_WAITS) {
            // Not an answer that broke the rules: the AI was too busy. The topic waits, and the step comes back to it.
            await ctx.runMutation(internal.topicMap.savePlanInternal, { buildId: args.buildId, topicKey: topic.key, facts: facts.facts, waits, runId: mapRunId, subtopics: [] });
            await mapLine("The AI was too busy to answer", `${mapped.faults[0] ?? ""} It's asked again in ${BUSY_WAIT_MS / 60_000} minutes.`, true);
            await ctx.runMutation(internal.roleRuns.finishRoleRun, { runId: mapRunId, status: "FAILED", summary: `The AI was too busy to map ${topic.name}, so it's asked again in ${BUSY_WAIT_MS / 60_000} minutes.` });
            await line(`${topic.name} waits for the AI`, `The AI was too busy to map it (${waits} of ${BUSY_WAITS} times). It's asked again in ${BUSY_WAIT_MS / 60_000} minutes.`, true);
            await ctx.runMutation(internal.topicMap.stepInternal, { buildId: args.buildId, stage: "MAP", waitMs: BUSY_WAIT_MS });
            await ctx.scheduler.runAfter(BUSY_WAIT_MS, internal.topicMapRun.mapStep, { buildId: args.buildId });
            return { ok: true, buildId: args.buildId };
          }
          if (!settled) {
            const why = mapped.busy
              ? `The AI was too busy to map it ${BUSY_WAITS} times, ${BUSY_WAIT_MS / 60_000} minutes apart: ${mapped.faults[0] ?? ""}`
              : `The map broke the rules twice: ${mapped.faults.slice(0, 6).join(" ")}`;
            await ctx.runMutation(internal.topicMap.savePlanInternal, { buildId: args.buildId, topicKey: topic.key, facts: facts.facts, failed: why, runId: mapRunId, subtopics: [] });
            await mapLine(mapped.busy ? "The AI was too busy to answer" : "The map broke the rules twice", mapped.faults.slice(0, 12).join(" "), true);
            await ctx.runMutation(internal.roleRuns.finishRoleRun, { runId: mapRunId, status: "FAILED", summary: `${mapped.busy ? `The AI was too busy to map ${topic.name}` : `The map of ${topic.name} broke the rules twice`}, so it has no subtopics this month.` });
            await line(`${topic.name} couldn't be mapped`, why, true);
          } else {
            const subtopics = subtopicsOf(settled.map, facts.facts, facts.questions);
            await ctx.runMutation(internal.topicMap.savePlanInternal, {
              buildId: args.buildId, topicKey: topic.key, facts: facts.facts, map: settled.map, ...(settled.mended ? { mended: settled.mended } : {}), runId: mapRunId, subtopics,
            });
            const pages = subtopics.filter((subtopic) => ["MAIN", "OWN", "NEW"].includes(subtopic.page.kind)).length;
            const said = `${subtopics.length} subtopics on ${pages} pages from ${facts.facts.keywords.length} keywords, the main page ${settled.map.main}.${settled.mended ? ` ${settled.mended} keywords it didn't place are counted as left out.` : ""}${facts.cut ? " The topic was too big to keep every tracked website's place, so each keyword kept its best 3." : ""}${mapped.faults.length && !settled.mended ? ` Faults left: ${mapped.faults.slice(0, 3).join(" ")}` : ""}`;
            await mapLine("Mapped the topic", said, mapped.faults.length > 0 && !settled.mended);
            await ctx.runMutation(internal.roleRuns.finishRoleRun, { runId: mapRunId, status: "SUCCESS", summary: `Mapped ${topic.name} on ${host}: ${said}` });
            await line(`Mapped ${topic.name}`, said, mapped.faults.length > 0 && !settled.mended);
          }
        } catch (error) {
          await ctx.runMutation(internal.roleRuns.finishRoleRun, { runId: mapRunId, status: "FAILED", summary: failureSummary(error) });
          throw error;
        }
      }
      const left = waiting.length - (topic ? 1 : 0);
      await ctx.runMutation(internal.topicMap.stepInternal, { buildId: args.buildId, stage: left ? "MAP" : "READ" });
      await ctx.scheduler.runAfter(0, left ? internal.topicMapRun.mapStep : internal.topicMapRun.readStep, { buildId: args.buildId });
      return { ok: true, buildId: args.buildId };
    } catch (error) {
      return await fail(failureSummary(error));
    }
  },
});

type BuildState = { companyWebsiteId: Id<"companyWebsites">; month: string; locationCode: number; sites: readonly Site[] };

/** Last month's map of the topic carried on to this month's facts, when little changed and it still keeps every rule. */
async function carriedMap(ctx: ActionCtx, buildId: Id<"insightTopicBuilds">, topicKey: string, facts: TopicFacts) {
  const previous = await ctx.runQuery(internal.topicMap.previousPlanInternal, { buildId, topicKey });
  const carried = previous ? carryMap(previous, facts) : null;
  return carried && checkMap(carried.map, facts).faults.length === 0 ? carried : null;
}

/** One topic's facts, from what the sections saved, and the questions Google showed for each of its keywords this month. */
async function topicFactsFor(ctx: ActionCtx, state: BuildState, topic: { name: string; keywords: readonly { keyword: string; volume: number }[] }) {
  const words = topic.keywords.map((row) => row.keyword);
  const inTopic = new Set(words);
  const { rows, rankedOn } = await readRanks(ctx, state.sites, state.locationCode);
  const ranks = rows.filter((rank) => inTopic.has(rank.keyword)).map((rank) => ({ site: rank.site, keyword: rank.keyword, page: rank.page, position: rank.position }));
  const own = state.sites[0] as Site;
  const sc = await ctx.runQuery(internal.topicFacts.searchConsoleFactsInternal, { companyWebsiteId: state.companyWebsiteId, keywords: words });
  const intents = await inBatches(words, async (batch) => await ctx.runQuery(internal.topicFacts.intentsInternal, { websiteId: own.websiteId, locationCode: state.locationCode, keywords: batch }));
  const keywords = topicKeywordFacts({
    keywords: topic.keywords,
    hosts: state.sites.map((site) => site.host),
    ranks,
    searchConsole: new Map(sc.rows.map((row) => [row.keyword, row])),
    intents: new Map(intents.map((row) => [row.keyword, row.intent])),
  });
  const paths = topicPagePaths(keywords);
  // The audit's day is said even when the website has no page in the topic.
  let crawledOn: string | null = paths.length ? null : (await ctx.runQuery(internal.topicFacts.auditPagesInternal, { websiteId: own.websiteId, paths: [] })).day;
  const pages = await inBatches(paths, async (batch) => {
    const audit = await ctx.runQuery(internal.topicFacts.auditPagesInternal, { websiteId: own.websiteId, paths: batch });
    crawledOn = audit.day;
    return audit.pages;
  });
  const { from } = buildMonth(state.month);
  const questions = await inBatches(words, async (batch) => await ctx.runQuery(internal.topicFacts.serpQuestionsByKeywordInternal, { keywords: batch, locationCode: state.locationCode, from }));
  const named = new Set([...paths, ...pages.map((page) => samePage(page.page))]);
  const otherPages = [...new Set((await ctx.runQuery(internal.topicFacts.sitePathsInternal, { websiteId: own.websiteId })).map(samePage))].filter((path) => !named.has(path)).sort();
  const fitted = fittedFacts({
    host: own.host, topic: topic.name, tracked: state.sites.slice(1).map((site) => site.host),
    rankedOn: rankedOn ?? "not known", searchConsole: { from: sc.from ?? "not connected", to: sc.to ?? "not connected" }, crawledOn: crawledOn ?? "no site audit yet",
    keywords, pages, ...(otherPages.length ? { otherPages } : {}),
  });
  return { ...fitted, questions };
}

/** The map's subtopics as the screens read them: keywords by name, the most searched as the target, Google's questions filed. */
function subtopicsOf(map: TopicMap, facts: TopicFacts, questions: readonly { keyword: string; questions: string[] }[]) {
  const taken = new Set<string>();
  const keys = new Map(map.subtopics.map((subtopic) => [subtopic.id, keyFor(subtopic.name, taken)]));
  const subtopicOf = new Map<string, string>();
  for (const subtopic of map.subtopics) for (const at of subtopic.keywords) subtopicOf.set(facts.keywords[at]?.search as string, keys.get(subtopic.id) as string);
  const volumeOf = new Map(facts.keywords.map((row) => [row.search, row.volume ?? 0]));
  const filed = questionsBySubtopic(questions, subtopicOf, volumeOf);
  return map.subtopics.map((subtopic) => {
    const keywords = subtopic.keywords.map((at) => facts.keywords[at]).filter((row): row is TopicFacts["keywords"][number] => !!row).sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0));
    const key = keys.get(subtopic.id) as string;
    return {
      key, mapId: subtopic.id, name: subtopic.name, target: keywords[0]?.search ?? subtopic.name,
      keywords: keywords.map((row) => row.search), volume: searchesOnce(keywords.map((row) => ({ keyword: row.search, volume: row.volume }))),
      questions: filed.get(key) ?? [], wants: subtopic.wants, page: subtopic.page, why: subtopic.why,
    };
  });
}

/** Each tracked website's pages read for a topic: the ones ranking for most of its keywords. */
const TRACKED_PAGES_EACH = 3;
/** Google's top 10 for each subtopic's target keyword are read too. */
const SERP_PAGES_EACH = 10;
/** Pages read at once, and how long a reading step starts new ones for. */
const READ_AT_ONCE = 5;
const READ_STEP_MS = 4 * 60 * 1000;

/**
 * Read the measured topics' pages, once a month each: the website's own that rank for a topic, each tracked website's
 * best few and Google's top 10 for each subtopic's target keyword. A page read this month for anyone isn't read
 * again. Each step reads for a few minutes and hands on; the last finishes the build.
 */
export const readStep = internalAction({
  args: { buildId: v.id("insightTopicBuilds") },
  returns: resultValidator,
  handler: async (ctx, args): Promise<Result> => {
    const begun = Date.now();
    const state = await ctx.runQuery(internal.topicMap.buildStateInternal, { buildId: args.buildId });
    if (!state || state.status !== "RUNNING" || !state.runId) return { ok: false, buildId: args.buildId, why: "The build isn't running." };
    const runId = state.runId;
    const { line, fail } = runTools(ctx, args.buildId, runId, state.companyId);
    try {
      const { month, from } = buildMonth(state.month);
      const measured = await readMeasured(ctx, args.buildId);
      const subtopics = await ctx.runQuery(internal.topicMap.subtopicsInternal, { buildId: args.buildId });
      const { rows: ranks } = await readRanks(ctx, state.sites, state.locationCode);
      const wanted = new Map<string, string>();
      const add = (url: string) => { const key = pageKey(url); if (!wanted.has(key)) wanted.set(key, url); };
      for (const topic of measured) {
        for (const url of topicPagesToRead(ranks.map((rank) => ({ site: rank.site, keyword: rank.keyword, url: rank.url ?? null })), new Set(topic.keywords.map((row) => row.keyword)), TRACKED_PAGES_EACH)) add(url);
        // Google's top 10 for each subtopic with a page of its own: one that joins another's page, or is left out, isn't read for.
        const targets = subtopics.filter((subtopic) => subtopic.topicKey === topic.key && (!subtopic.page || ["MAIN", "OWN", "NEW"].includes(subtopic.page.kind))).map((subtopic) => subtopic.target);
        for (const serp of await ctx.runQuery(internal.topicMap.serpTopsInternal, { keywords: targets, locationCode: state.locationCode, from, most: SERP_PAGES_EACH })) for (const url of serp.urls) add(url);
      }
      const urls = [...wanted.values()];
      const done = new Set(await inReadBatches(urls, async (batch) => {
        const part = await ctx.runQuery(internal.topicPages.readThisMonthInternal, { urls: batch, month });
        return { rows: part.done, checked: part.checked };
      }));
      const toRead = urls.filter((url) => !done.has(url));

      let read = 0;
      let failed = 0;
      for (let at = 0; at < toRead.length && Date.now() - begun < READ_STEP_MS; at += READ_AT_ONCE) {
        const batch = toRead.slice(at, at + READ_AT_ONCE);
        const pages = await Promise.all(batch.map(async (url) => ({ url, page: await fetchPage({ url, mainContentOnly: true, withStructuredData: true }) })));
        for (const { url, page } of pages) {
          // A page that couldn't be saved is passed over, saved as failed where it can be: one page never stops the build.
          const failedRead = (why: string) => ({
            url, landedUrl: url, host: hostOf(url), month, status: "FAILED" as const, why,
            words: 0, headings: [], links: [], figures: 0, author: false, dates: [], updated: [], faq: false, text: "",
          });
          if (page.status === "error") {
            failed += 1;
            const why = page.reason === "refused" && page.httpStatus ? `The page answered ${page.httpStatus}.` : `It couldn't be read (${page.reason}).`;
            await savePageRead(ctx, failedRead(why));
            continue;
          }
          try {
            const landedUrl = metadataText(page.metadata, "url", "sourceURL") ?? url;
            const facts = pageFacts(page.markdown, landedUrl, metadataText(page.metadata, "title", "ogTitle") ?? null, page.structuredData ?? []);
            await ctx.runMutation(internal.topicPages.savePageReadInternal, { read: {
              url, landedUrl, host: hostOf(landedUrl), month, status: "READ",
              ...(facts.title ? { title: facts.title } : {}),
              words: facts.words, headings: facts.headings, links: facts.links, figures: facts.figures, author: facts.author,
              dates: facts.dates, updated: facts.updated, faq: facts.faq,
              text: page.markdown.slice(0, TEXT_MOST), ...(page.markdown.length > TEXT_MOST ? { cut: true } : {}),
            } });
            read += 1;
          } catch (error) {
            failed += 1;
            await savePageRead(ctx, failedRead(`It was read but couldn't be saved (${failureSummary(error)}).`));
          }
        }
      }
      // Every page asked for is paid for, read or not.
      const asked = read + failed;
      if (asked > 0) await ctx.runMutation(internal.roleRuns.recordRunServiceCall, { runId, providerKey: "firecrawl", actionContext: `Read ${asked} pages for ${state.sites[0]?.host ?? "a website"}'s topics`, costUsd: asked * pageReadCostUsd() });

      const left = toRead.length - asked;
      await line(left ? "Read some pages" : "Read the pages", `${read} pages read and ${failed} that couldn't be, for ${measured.length} topics. ${done.size} were read this month already.${left ? ` ${left} still to read.` : ""}`);
      if (left) {
        await ctx.runMutation(internal.topicMap.stepInternal, { buildId: args.buildId, stage: "READ" });
        await ctx.scheduler.runAfter(0, internal.topicMapRun.readStep, { buildId: args.buildId });
        return { ok: true, buildId: args.buildId };
      }
      await ctx.runMutation(internal.topicPages.clearOldReads, { month });
      await ctx.runMutation(internal.topicMap.stepInternal, { buildId: args.buildId, stage: "MEASURE" });
      await ctx.scheduler.runAfter(0, internal.topicMapRun.measureStep, { buildId: args.buildId });
      return { ok: true, buildId: args.buildId };
    } catch (error) {
      return await fail(failureSummary(error));
    }
  },
});

/** A website's address without "www.", or the address itself where it isn't one. */
const hostOf = (url: string): string => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

type PageRead = {
  url: string; landedUrl: string; host: string; month: string; status: "READ" | "FAILED"; why?: string; words: number;
  headings: { level: number; text: string }[]; links: { to: string; words: string }[]; figures: number; author: boolean;
  dates: string[]; updated: string[]; faq: boolean; text: string;
};

/** A page's read saved where it can be: a save that fails is left out, so the page is read again next month. */
async function savePageRead(ctx: ActionCtx, read: PageRead): Promise<void> {
  try {
    await ctx.runMutation(internal.topicPages.savePageReadInternal, { read });
  } catch {
    // Left out: nothing else stops for one page.
  }
}

const pathOf = (url: string): string => {
  try {
    return new URL(url).pathname;
  } catch {
    return url;
  }
};

/** How many websites link to some of a website's own pages: every link to each page, read a part at a time. */
async function linkingWebsitesTo(ctx: ActionCtx, websiteId: Id<"websites">, paths: readonly string[]): Promise<number> {
  const domains = new Set<string>();
  for (const path of new Set(paths)) {
    for (let cursor: string | null = null, done = false; !done;) {
      const part: { domains: string[]; cursor: string; done: boolean } = await ctx.runQuery(internal.topicMeasures.linkingWebsitesInternal, { websiteId, path, cursor });
      for (const domain of part.domains) domains.add(domain);
      cursor = part.cursor;
      done = part.done;
    }
  }
  return domains.size;
}

/**
 * Count the seven parts for each measured topic and each website, and each subtopic's figures, then hand on to the
 * advice. Depth is judged with the advice (`topicAdviceRun.adviseStep`); Links in is counted for the company's own website from
 * Visibility's list of every link to it, which tracked websites don't have.
 */
export const measureStep = internalAction({
  args: { buildId: v.id("insightTopicBuilds") },
  returns: resultValidator,
  handler: async (ctx, args): Promise<Result> => {
    const state = await ctx.runQuery(internal.topicMap.buildStateInternal, { buildId: args.buildId });
    if (!state || state.status !== "RUNNING" || !state.runId) return { ok: false, buildId: args.buildId, why: "The build isn't running." };
    const runId = state.runId;
    const { line, fail } = runTools(ctx, args.buildId, runId, state.companyId);
    try {
      const { month, year, from } = buildMonth(state.month);
      const measured = await readMeasured(ctx, args.buildId);
      const subtopics = await ctx.runQuery(internal.topicMap.subtopicsInternal, { buildId: args.buildId });
      const { rows: ranks } = await readRanks(ctx, state.sites, state.locationCode);
      const ownId = state.sites[0]?.websiteId;
      const holdsLinks = ownId ? await ctx.runQuery(internal.topicMeasures.holdsLinksInternal, { websiteId: ownId }) : false;
      const byKeyword = new Map<string, RankRow[]>();
      for (const rank of ranks) byKeyword.set(rank.keyword, [...(byKeyword.get(rank.keyword) ?? []), rank]);
      const rankAt = ranks.map((rank) => ({ site: rank.site, keyword: rank.keyword, url: rank.url ?? null, position: rank.position }));
      const pageOf = await landedPages(ctx, state.sites, ranks, month);

      for (const topic of measured) {
        const words = topic.keywords.map((row) => row.keyword);
        const serps = await inBatches(words, async (batch) => await ctx.runQuery(internal.topicMeasures.serpFactsInternal, { keywords: batch, locationCode: state.locationCode, from }));
        const own = subtopics.filter((subtopic) => subtopic.topicKey === topic.key);
        const subtopicWords = own.map((subtopic) => ({ key: subtopic.key, leave: subtopic.page?.kind === "LEAVE", keywords: topic.keywords.filter((row) => row.subtopicKey === subtopic.key).map((row) => row.keyword) }));
        // Every page any website ranks with for the topic, read this month.
        const urls = [...new Set(rankAt.filter((rank) => rank.url && words.includes(rank.keyword)).map((rank) => rank.url as string))];
        const facts = await inReadBatches(urls, async (batch) => {
          const part = await ctx.runQuery(internal.topicMeasures.pageFactsInternal, { urls: batch, month });
          return { rows: part.facts, checked: part.checked };
        });
        const reads = new Map(facts.map((fact) => [pageKey(fact.url), fact]));

        const parts = [];
        for (const [site, each] of state.sites.entries()) {
          // Coverage counts the subtopics the business should answer: the specialist leaves out what's off the subject.
          const landed = (url: string) => {
            try {
              const address = new URL(url);
              const path = pageOf(site, address.pathname);
              return path === onePage(address.pathname) ? url : `${address.origin}${path}`;
            } catch {
              return url;
            }
          };
          const counted = topicParts({ site, host: each.host, keywords: words, subtopics: subtopicWords.filter((subtopic) => !subtopic.leave), ranks: rankAt, serps, reads, year, landed });
          let linkingWebsites: number | undefined;
          let links: { from: string; to: string; words: string }[] | undefined;
          let cutOff: string[] | undefined;
          if (site === 0) {
            // Links in is a share of the websites linking to every compared website's topic pages, and only the
            // company's own are held: its count is kept, and the part waits for the tracked websites' links.
            if (holdsLinks) linkingWebsites = await linkingWebsitesTo(ctx, each.websiteId, counted.top20.map(pathOf));
            const linked = topicLinks(counted.pages, reads);
            links = linked.links;
            cutOff = linked.cutOff;
          }
          parts.push({
            topicKey: topic.key, websiteId: each.websiteId, host: each.host,
            coverage: counted.coverage, keywords: counted.keywords, proof: counted.proof, fresh: counted.fresh, ai: counted.ai,
            ...(linkingWebsites !== undefined ? { linkingWebsites } : {}), mainPage: counted.mainPage, pages: counted.pages,
            ...(links ? { links } : {}), ...(cutOff ? { cutOff } : {}),
          });
        }
        const subtopicFigures = subtopicWords.map((subtopic) => ({
          key: subtopic.key,
          sites: figuresFor(subtopic.keywords, byKeyword, state.sites.length, pageOf).map((figure, site) => ({ websiteId: state.sites[site]?.websiteId as Id<"websites">, host: state.sites[site]?.host as string, ...figure })),
        }));
        await ctx.runMutation(internal.topicMeasures.saveTopicMeasuresInternal, { buildId: args.buildId, topicKey: topic.key, parts, subtopics: subtopicFigures });
        const mine = parts[0];
        if (mine) await line(`Measured ${topic.name}`, `${state.sites[0]?.host}: page one in ${mine.coverage[0]} of ${mine.coverage[1]} subtopics and for ${mine.keywords[0]} of ${mine.keywords[1]} keywords. ${serps.length} of the ${words.length} keywords have Google's page this month.`);
      }

      await line("Measured", `${measured.length} topics measured. Their advice comes next, a topic at a time.`);
      await ctx.runMutation(internal.topicMap.stepInternal, { buildId: args.buildId, stage: "ADVISE" });
      await ctx.scheduler.runAfter(0, internal.topicAdviceRun.adviseStep, { buildId: args.buildId });
      return { ok: true, buildId: args.buildId };
    } catch (error) {
      return await fail(failureSummary(error));
    }
  },
});
