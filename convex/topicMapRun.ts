"use node";

import { v } from "convex/values";
import { appError } from "./utils/appError";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalAction, type ActionCtx } from "./_generated/server";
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
import { brandWords, checkDaysOf, figuresFor, keyFor, onePage, oneTopicPerSearch, placesOf, screenFigures, shownPage, type PageOf, type RankRow } from "./utils/topicMap";
import { mainWords, placeWords } from "./utils/topicWords";
import { groupByRules, mainKeyword, MOST_CHECKS, MOST_DOUBTS, rankingPages, sortByRules, topicName, type Doubt, type RuleSort } from "./utils/topicRules";
import { ruleOutcome, type DoubtOutcome } from "./utils/topicDoubts";
import { mapByRules, mapFaults } from "./utils/topicSubtopics";
import { judgeDoubts, prepareTopicJudge } from "./topicJudge";
import { searchesOnce } from "./utils/searchFamilies";
import { samePage, type TopicFacts, type TopicMap } from "./utils/topicalAuthority";
import { carryMap, fittedFacts, topicKeywordFacts, topicPagePaths } from "./utils/topicFacts";
import { bareHost, byWebsiteInTurn, inBatches, inReadBatches } from "./utils/topicMapBatches";

/**
 * Sorts a website's keywords, and its tracked websites', into topics and groups, by rules
 * (topical-authority-cheap-plan-2026-12-08.md: "we need to make this in code with rules, we can use Jev if we need
 * decisions"). The rules are `utils/topicRules.ts`, the same figures giving the same map; Jev answers only the keywords
 * they can't place for sure (`topicJudge.ts`). It reads only what Visibility saved, so it buys nothing, and asks no AI
 * to write until the advice.
 *
 * Steps, each handing on to the next, because a Convex action stops at ten minutes: `buildTopicMap` reads, sorts by
 * the rules and saves; `placeStep` asks Jev about the doubtful keywords, a few minutes a step; `landStep` checks where
 * the tracked websites' pages land; `finishStep` puts the topics into groups and saves their figures; `mapStep` maps
 * each measured topic into subtopics and pages by rules; `readStep` reads their pages; `measureStep` counts the seven
 * parts and hands on to the advice (`topicAdviceRun.ts`). `topicMap.watchBuild` begins again a step that stops
 * without handing on.
 */

/** A placing step starts asking no more after this, well inside an action's ten minutes. */
const PLACE_STEP_MS = 4 * 60 * 1000;
/** Searches shown to Jev beside each topic's name. */
const CARD_SEARCHES = 5;

type Line = (heading: string, detail: string, failed?: boolean) => Promise<void>;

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

const resultValidator = v.object({ ok: v.boolean(), buildId: v.union(v.null(), v.id("insightTopicBuilds")), why: v.optional(v.string()) });
type Result = { ok: boolean; buildId: Id<"insightTopicBuilds"> | null; why?: string };

/**
 * The rules' sort of a build's keywords, from what Visibility saved: each website's latest check, each tracked
 * website's pages where they land, and last month's topics so a topic keeps its key. Worked out again by each step that
 * needs it, as the same figures give the same sort.
 */
async function sortedByRules(ctx: ActionCtx, build: { sites: readonly Site[]; locationCode: number; month: string }, brandNames: readonly string[], previousBuildId: Id<"insightTopicBuilds"> | null): Promise<{ rows: RankRow[]; rankedOn: string | null; sort: RuleSort }> {
  const { rows, rankedOn } = await readRanks(ctx, build.sites, build.locationCode);
  const previous = new Map<string, string>();
  for (let cursor: string | null = null, done = !previousBuildId; !done;) {
    const page: { places: { keyword: string; topicKey: string }[]; cursor: string; done: boolean } = await ctx.runQuery(internal.topicMap.previousPlacesInternal, { buildId: previousBuildId as Id<"insightTopicBuilds">, cursor });
    for (const place of page.places) previous.set(place.keyword, place.topicKey);
    cursor = page.cursor;
    done = page.done;
  }
  const pageOf = await landedPages(ctx, build.sites, rows, buildMonth(build.month).month);
  const sort = sortByRules({ rows, brandWords: brandWords(build.sites.map((site) => site.host), brandNames), pageOf, previous });
  return { rows, rankedOn, sort };
}

/**
 * The first step: read every website's keywords, sort them by the rules and save what they place for sure. Watched
 * from the start (`topicMap.startBuildInternal`): given `buildId`, it's that build's first step begun again by its
 * watch, which clears what the try before saved and starts over.
 */
export const buildTopicMap = internalAction({
  args: { companyWebsiteId: v.id("companyWebsites"), month: v.optional(v.string()), buildId: v.optional(v.id("insightTopicBuilds")) },
  returns: resultValidator,
  handler: async (ctx, args): Promise<Result> => {
    const inputs = await ctx.runQuery(internal.topicMap.buildInputsInternal, { companyWebsiteId: args.companyWebsiteId });
    if (!inputs) return { ok: false, buildId: args.buildId ?? null, why: "It isn't one of the company's own websites." };
    let buildId: Id<"insightTopicBuilds">;
    let runId: Id<"agentRuns">;
    let sites: readonly Site[] = inputs.sites;
    let locationCode = inputs.locationCode;
    let month = args.month ?? new Date().toISOString().slice(0, 7);
    let again = false;
    if (args.buildId) {
      // Begun again: the build keeps its websites, place and month.
      const state = await ctx.runQuery(internal.topicMap.buildStateInternal, { buildId: args.buildId });
      if (!state || state.status !== "RUNNING" || !state.runId) return { ok: false, buildId: args.buildId, why: "The build isn't running." };
      buildId = args.buildId;
      runId = state.runId;
      sites = state.sites;
      locationCode = state.locationCode;
      month = state.month;
      again = true;
    } else {
      const started = await ctx.runMutation(internal.topicMap.startBuildInternal, {
        companyWebsiteId: args.companyWebsiteId, companyId: inputs.companyId, websiteId: inputs.websiteId, locationCode: inputs.locationCode, sites: inputs.sites, month,
      });
      if (!started) return { ok: false, buildId: null, why: "The Topical Authority specialist is switched off." };
      if ("running" in started) return { ok: false, buildId: started.running ?? null, why: `A build of ${month}'s topics for this website is running already.` };
      ({ buildId, runId } = started);
    }
    const { line, fail } = runTools(ctx, buildId, runId, inputs.companyId);
    try {
      if (again) {
        for (let more = true; more;) more = await ctx.runMutation(internal.topicMap.clearFirstStepInternal, { buildId });
        await line("Begun again", "The first step stopped without handing on, so it starts again from the keywords.", true);
      }
      const { rows, rankedOn, sort } = await sortedByRules(ctx, { sites, locationCode, month }, inputs.brandNames, inputs.previousBuildId);
      const volumes = new Map<string, number>();
      for (const row of rows) volumes.set(row.keyword, Math.max(volumes.get(row.keyword) ?? 0, row.volume));
      await line("Read the keywords", `${volumes.size} different keywords across ${sites.length} websites (${sites.map((site) => site.host).join(", ")}), as Visibility last checked them${rankedOn ? ` on ${rankedOn}` : ""}.`);
      if (volumes.size === 0) return await fail("Visibility holds no ranked keywords for these websites yet.");

      const { doubts, checks } = splitDoubts(sort.doubts);
      const doubtful = new Set(doubts.flatMap((doubt) => doubt.keywords));
      const filled = new Set(sort.place.values());
      await line("Sorted by rules", `${sort.place.size} keywords placed in ${filled.size} topics: ${sort.byPages} by the pages they rank on, ${sort.byWords} by their words. ${sort.brand.size} brand searches left out. ${doubtful.size} keywords in ${doubts.length} doubts go to Jev, the ${Math.min(MOST_DOUBTS, doubts.length)} most searched asked. Jev then checks the ${Math.min(MOST_CHECKS, checks.length)} most searched keywords placed are about the business.`);

      // Saved: every topic, those only Jev may fill too, and every keyword, placed, left out or still to place. A keyword
      // Jev checks waits unplaced until it's checked, so a step begun again knows where it got to.
      const checked = new Set(checks.flatMap((doubt) => doubt.keywords));
      for (const batch of chunks(sort.topics.map((topic) => ({ key: topic.key, name: topic.name })), 100)) await ctx.runMutation(internal.topicMap.addTopicsInternal, { buildId, topics: batch });
      const keywordRows = [...volumes].map(([keyword, volume]) => {
        if (sort.brand.has(keyword)) return { keyword, leftOut: "BRAND" as const, volume };
        const topicKey = checked.has(keyword) ? undefined : sort.place.get(keyword);
        return topicKey ? { keyword, topicKey, volume } : { keyword, volume };
      });
      for (const batch of chunks(keywordRows, SAVE_CHUNK)) await ctx.runMutation(internal.topicMap.saveKeywordsInternal, { buildId, keywords: batch });
      // A tracked website with no rankings saved yet is in no figure: the screens say so rather than show it ranking for none.
      const notChecked = notCheckedHosts(sites, rows);
      await ctx.runMutation(internal.topicMap.finishBuildInternal, { buildId, ...(rankedOn ? { rankedOn } : {}), notChecked });

      const next = sort.doubts.length ? "PLACE" : "LAND";
      await ctx.runMutation(internal.topicMap.stepInternal, { buildId, stage: next });
      await ctx.scheduler.runAfter(0, next === "PLACE" ? internal.topicMapRun.placeStep : internal.topicMapRun.landStep, { buildId });
      return { ok: true, buildId };
    } catch (error) {
      return await fail(failureSummary(error));
    }
  },
});

/** Doubts asked a round, saved as each round is answered, so a step begun again asks none twice. */
const DOUBTS_A_ROUND = 25;

/** The doubts in the order they're asked, the keywords the rules placed (`CHECK`) apart, each list most searched first. */
function splitDoubts(all: readonly Doubt[]): { doubts: Doubt[]; checks: Doubt[] } {
  return { doubts: all.filter((doubt) => doubt.kind !== "CHECK"), checks: all.filter((doubt) => doubt.kind === "CHECK") };
}

/**
 * Jev asked about the keywords the rules can't place for sure, a few minutes a step, then hand on: to itself while
 * any are left, then to the landing check. Past the most searched `MOST_DOUBTS`, and wherever Jev isn't switched on,
 * fails or isn't sure, the rules decide (`utils/topicDoubts.ruleOutcome`), and the log says so.
 */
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
      const inputs = await ctx.runQuery(internal.topicMap.buildInputsInternal, { companyWebsiteId: state.companyWebsiteId });
      const { sort } = await sortedByRules(ctx, state, inputs?.brandNames ?? [], inputs?.previousBuildId ?? null);
      const waiting = new Set((await readKeywords(ctx, args.buildId)).filter((row) => !row.topicKey && !row.leftOut).map((row) => row.keyword));
      const open = (list: readonly Doubt[]) => list.filter((doubt) => doubt.keywords.some((keyword) => waiting.has(keyword)));
      const { doubts, checks } = splitDoubts(sort.doubts);
      const toAsk = open([...doubts.slice(0, MOST_DOUBTS), ...checks.slice(0, MOST_CHECKS)]);
      const past = open([...doubts.slice(MOST_DOUBTS), ...checks.slice(MOST_CHECKS)]);
      const save = async (judged: readonly { doubt: Doubt; outcome: DoubtOutcome }[]) => {
        const rows = judged.flatMap(({ doubt, outcome }) => doubt.keywords.filter((keyword) => waiting.has(keyword)).map((keyword) => ({ keyword, ...(outcome.topicKey ? { topicKey: outcome.topicKey } : {}), ...(outcome.leftOut ? { leftOut: outcome.leftOut } : {}), byAi: outcome.byJev })));
        for (const batch of chunks(rows, SAVE_CHUNK)) await ctx.runMutation(internal.topicMap.placeInternal, { buildId: args.buildId, rows: batch });
      };

      const reasons = new Map<string, number>();
      const answers = { topic: 0, brand: 0, unrelated: 0 };
      let asked = 0;
      if (toAsk.length) {
        const prepared = await prepareTopicJudge(ctx, { companyId: state.companyId, runId });
        const names = new Map(sort.topics.map((topic) => [topic.key, { name: topic.name, searches: topic.keywords.slice(0, CARD_SEARCHES) }]));
        const business = { address: state.sites[0]?.host ?? "", does: inputs?.business ?? "" };
        for (const round of chunks(toAsk, DOUBTS_A_ROUND)) {
          if (Date.now() - begun > PLACE_STEP_MS) break;
          const judged = await judgeDoubts(ctx, { companyId: state.companyId, runId }, prepared, { business, topics: names }, round);
          await save(judged);
          asked += round.length;
          for (const { outcome, reason } of judged) {
            reasons.set(reason, (reasons.get(reason) ?? 0) + 1);
            if (!outcome.byJev) continue;
            if (outcome.leftOut === "BRAND") answers.brand += 1;
            else if (outcome.leftOut === "UNRELATED") answers.unrelated += 1;
            else answers.topic += 1;
          }
        }
      }
      const left = toAsk.length - asked;
      if (!left && past.length) await save(past.map((doubt) => ({ doubt, outcome: ruleOutcome(doubt) })));

      const byRules = asked - answers.topic - answers.brand - answers.unrelated;
      const why = [["MODE_OFF", "it's switched off in Admin → Decisions"], ["NO_MODEL", "no model answers Decisions"], ["PROVIDER_FAILED", "Jev couldn't be reached"], ["NOT_SURE", "Jev wasn't sure"]]
        .filter(([reason]) => reasons.get(reason as string)).map(([reason, said]) => `${reasons.get(reason as string)} as ${said}`).join(", ");
      const byJev = asked - byRules;
      const said = [
        `${asked} ${asked === 1 ? "doubt" : "doubts"} to decide.`,
        byJev ? `Jev decided ${byJev}: ${answers.topic} put in a topic, ${answers.brand} brand searches and ${answers.unrelated} nothing to do with the business.` : "",
        byRules ? `The rules decided ${byRules}${why ? ` (${why})` : ""}. A keyword between two topics goes where its pages pull most, a keyword the rules placed stays there, and the rest are left out.` : "",
        past.length && !left ? `${past.length} less searched doubts weren't asked, and the rules decided them.` : "",
      ].filter(Boolean).join(" ");
      await line(left ? "Asked Jev about some keywords" : "Asked Jev about the doubtful keywords", left ? `${said} ${left} still to ask.` : said, byRules > 0 && reasons.has("PROVIDER_FAILED"));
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

/**
 * Put the topics into groups by the rules (`utils/topicRules.groupByRules`) and save each website's figures in each
 * topic. A keyword nothing to do with the business was left out by the sort, so every topic is about the business.
 */
export const finishStep = internalAction({
  args: { buildId: v.id("insightTopicBuilds") },
  returns: resultValidator,
  handler: async (ctx, args): Promise<Result> => {
    const state = await ctx.runQuery(internal.topicMap.buildStateInternal, { buildId: args.buildId });
    if (!state || state.status !== "RUNNING" || !state.runId) return { ok: false, buildId: args.buildId, why: "The build isn't running." };
    const runId = state.runId;
    const { line, fail } = runTools(ctx, args.buildId, runId, state.companyId);
    try {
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

      // Each topic named again from the keywords it holds now, as Jev may have taken out the one it was named by.
      const named = new Map(state.topics.map((topic) => [topic.key, topic.name]));
      const places = placeWords(rows.map((row) => row.keyword));
      const volumeByKeyword = new Map(rows.map((row) => [row.keyword, row.volume]));
      const wordsByKeyword = new Map(rows.map((row) => [row.keyword, mainWords(row.keyword, places)]));
      for (const key of topicKeys) {
        const head = mainKeyword((members.get(key) as KeywordRow[]).map((row) => row.keyword), volumeByKeyword, wordsByKeyword);
        if (head) named.set(key, topicName(head));
      }

      // Groups, by the main word their topics share and the pages they rank on.
      const pages = new Map([...rankingPages(ranks, new Set(), pageOf)].map(([keyword, held]) => [keyword, [...held.keys()]]));
      const grouped = groupByRules(topicKeys.map((key) => ({ key, name: named.get(key) ?? key, keywords: (members.get(key) as KeywordRow[]).map((row) => ({ keyword: row.keyword, volume: row.volume })) })), pages);
      const groupOfTopic = new Map<string, string>();
      for (const group of grouped) for (const topic of group.topics) groupOfTopic.set(topic, group.key);
      const groups = grouped.map((group) => ({ key: group.key, name: group.name, topics: group.topics.length }));
      await ctx.runMutation(internal.topicMap.saveGroupsInternal, { buildId: args.buildId, groups });

      // Each topic's figures, for every website compared.
      const byKeyword = new Map<string, RankRow[]>();
      for (const rank of ranks) byKeyword.set(rank.keyword, [...(byKeyword.get(rank.keyword) ?? []), rank]);
      const outside = new Set<string>();
      const extras = await saveScreenFigures(ctx, args.buildId, rows, byKeyword, state.sites.length, groupOfTopic, outside, pageOf);
      const topicRows = topicKeys.map((key) => {
        const list = members.get(key) as KeywordRow[];
        const figures = figuresFor(list.map((row) => row.keyword), byKeyword, state.sites.length, pageOf);
        return {
          ...extras.get(key),
          key,
          name: named.get(key) ?? key,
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
      const summary = `${counts.topics} topics in ${counts.groups} groups from ${counts.keywords} keywords: ${counts.byPages} placed by the rules, ${counts.byAi} by Jev, ${counts.brand} brand searches and ${counts.unrelated} unrelated left out.`;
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

/** A mapping step starts no new topic after this, well inside an action's ten minutes. */
const MAP_STEP_MS = 4 * 60 * 1000;

/**
 * Map the measured topics by rules (`utils/topicSubtopics.mapByRules`), as many as a step's minutes allow: each
 * topic's keywords into subtopics, each with the page that should answer it, from the facts the sections saved
 * (Visibility, Search Console's last three months, the site audit and each keyword's intent). Google's questions are
 * filed into the subtopics by where Google showed them. No model is asked. Last month's map is carried on while few
 * keywords came or went, so the advice can be carried on too.
 */
export const mapStep = internalAction({
  args: { buildId: v.id("insightTopicBuilds") },
  returns: resultValidator,
  handler: async (ctx, args): Promise<Result> => {
    const begun = Date.now();
    const state = await ctx.runQuery(internal.topicMap.buildStateInternal, { buildId: args.buildId });
    if (!state || state.status !== "RUNNING" || !state.runId) return { ok: false, buildId: args.buildId, why: "The build isn't running." };
    const { line, fail } = runTools(ctx, args.buildId, state.runId, state.companyId);
    try {
      const measured = await readMeasured(ctx, args.buildId);
      const planned = new Set(await ctx.runQuery(internal.topicMap.plannedTopicsInternal, { buildId: args.buildId }));
      const waiting = measured.filter((topic) => !planned.has(topic.key));
      const ranks = waiting.length ? await readRanks(ctx, state.sites, state.locationCode) : { rows: [], rankedOn: null };
      let mapped = 0;
      for (const topic of waiting) {
        if (Date.now() - begun > MAP_STEP_MS) break;
        const facts = await topicFactsFor(ctx, state, topic, ranks);
        const carried = await carriedMap(ctx, args.buildId, topic.key, facts.facts);
        const map = carried?.map ?? mapByRules(facts.facts);
        const faults = mapFaults(map, facts.facts);
        mapped += 1;
        if (faults.length) {
          // Never expected of the rules: said, and the topic has no subtopics this month rather than a broken map.
          const why = `Its map broke the rules: ${faults.slice(0, 6).join(" ")}`;
          await ctx.runMutation(internal.topicMap.savePlanInternal, { buildId: args.buildId, topicKey: topic.key, facts: facts.facts, failed: why, subtopics: [] });
          await line(`${topic.name} couldn't be mapped`, why, true);
          continue;
        }
        const subtopics = subtopicsOf(map, facts.facts, facts.questions);
        await ctx.runMutation(internal.topicMap.savePlanInternal, { buildId: args.buildId, topicKey: topic.key, facts: facts.facts, map, subtopics });
        const pages = subtopics.filter((subtopic) => ["MAIN", "OWN", "NEW"].includes(subtopic.page.kind)).length;
        await line(carried ? `Carried on ${topic.name}'s map` : `Mapped ${topic.name}`, carried
          ? `Last month's ${subtopics.length} subtopics, as few of its ${facts.facts.keywords.length} keywords came or went. ${carried.added} new ones joined the subtopic sharing most of their words.`
          : `${subtopics.length} subtopics on ${pages} pages from ${facts.facts.keywords.length} keywords, the main page ${map.main}.${facts.cut ? " The topic was too big to keep every tracked website's place, so each keyword kept its best 3." : ""}`);
      }
      const left = waiting.length - mapped;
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
  return carried && mapFaults(carried.map, facts).length === 0 ? carried : null;
}

/** One topic's facts, from what the sections saved, and the questions Google showed for each of its keywords this month. */
async function topicFactsFor(ctx: ActionCtx, state: BuildState, topic: { name: string; keywords: readonly { keyword: string; volume: number }[] }, read: { rows: readonly RankRow[]; rankedOn: string | null }) {
  const words = topic.keywords.map((row) => row.keyword);
  const inTopic = new Set(words);
  const { rows, rankedOn } = read;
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
