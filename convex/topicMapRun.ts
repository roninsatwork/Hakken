"use node";

import { v } from "convex/values";
import { appError } from "./utils/appError";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalAction, type ActionCtx } from "./_generated/server";
import { failureSummary } from "./roleRuns";
import { SAVE_CHUNK } from "./topicMap";
import { monthsBefore } from "./topicPages";
import { notCheckedHosts } from "./utils/topicCounts";
import { whereItLands } from "./utils/pageLanding";
import { buildMonth } from "./utils/topicPages";
import { brandWords, checkDaysOf, figuresFor, onePage, oneTopicPerSearch, placesOf, screenFigures, shownPage, type PageOf, type RankRow } from "./utils/topicMap";
import { mainWords, placeWords } from "./utils/topicWords";
import { groupByRules, MOST_CHECKS, MOST_DOUBTS, namingKeyword, rankingPages, sortByRules, topicName, type Doubt, type RuleSort } from "./utils/topicRules";
import { ruleOutcome, type DoubtOutcome } from "./utils/topicDoubts";
import { judgeDoubts, judgeFits, prepareTopicJudge } from "./topicJudge";
import { FIT_PAGES, FIT_SEARCHES } from "./utils/topicFit";
import { searchesOnce } from "./utils/searchFamilies";
import { bareHost, byWebsiteInTurn, inReadBatches } from "./utils/topicMapBatches";

/**
 * Sorts a website's keywords, and its tracked websites', into topics and groups, by rules
 * (topical-authority-cheap-plan-2026-12-08.md: "we need to make this in code with rules, we can use Jev if we need
 * decisions"). The rules are `utils/topicRules.ts`, the same figures giving the same map; Jev answers only the keywords
 * they can't place for sure (`topicJudge.ts`). It reads only what Visibility saved, so it buys nothing, and asks no AI
 * to write until the advice.
 *
 * Steps, each handing on to the next, because a Convex action stops at ten minutes: `buildTopicMap` reads, sorts by
 * the rules and saves; `placeStep` asks Jev about the doubtful keywords, a few minutes a step; `landStep` checks where
 * the tracked websites' pages land; `finishStep` puts the topics into groups, saves their figures and hands on to each
 * group's What to do (`topicAdviceRun.ts`). `topicMap.watchBuild` begins again a step that stops without handing on.
 * The steps that planned, read and measured each topic for its own page went with the topic pages on 9 December 2026.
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
 * Ask Jev whether the business sells each topic (`utils/topicFit.ts`), put the topics into groups by the rules
 * (`utils/topicRules.groupByRules`) and save each website's figures in each topic. A topic nothing to do with the business
 * is in no group and no figure: it's saved only to be counted as left out.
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
        const head = namingKeyword((members.get(key) as KeywordRow[]).map((row) => row.keyword), volumeByKeyword, wordsByKeyword);
        if (head) named.set(key, topicName(head));
      }

      // Whether the business sells each topic, judged whole: its most searched keywords and the pages ranking for it.
      const byKeyword = new Map<string, RankRow[]>();
      for (const rank of ranks) byKeyword.set(rank.keyword, [...(byKeyword.get(rank.keyword) ?? []), rank]);
      const figuresOf = new Map(topicKeys.map((key) => [key, figuresFor((members.get(key) as KeywordRow[]).map((row) => row.keyword), byKeyword, state.sites.length, pageOf)]));
      const inputs = await ctx.runQuery(internal.topicMap.buildInputsInternal, { companyWebsiteId: state.companyWebsiteId });
      const judged = await judgeFits(ctx, { companyId: state.companyId, runId }, await prepareTopicJudge(ctx, { companyId: state.companyId, runId }), { address: state.sites[0]?.host ?? "", does: inputs?.business ?? "" }, topicKeys.map((key) => ({
        key,
        name: named.get(key) ?? key,
        searches: [...(members.get(key) as KeywordRow[])].sort((a, b) => b.volume - a.volume || a.keyword.localeCompare(b.keyword)).slice(0, FIT_SEARCHES).map((row) => row.keyword),
        pages: (figuresOf.get(key) ?? []).map((figure, site) => ({ website: state.sites[site]?.host ?? "", page: figure.page, ranked: figure.ranked }))
          .filter((each): each is { website: string; page: string; ranked: number } => !!each.page && each.ranked > 0)
          .sort((a, b) => b.ranked - a.ranked).slice(0, FIT_PAGES).map(({ website, page }) => ({ website, page })),
      })));
      const outside = new Set(topicKeys.filter((key) => judged.fits.get(key) === "OUTSIDE"));
      const fitCount = (fit: string) => [...judged.fits.values()].filter((each) => each === fit).length;
      const notAsked = { NO_DESCRIPTION: "the website's profile doesn't say what the business does", MODE_OFF: "it's switched off in Admin → Decisions", NO_MODEL: "no model answers Decisions", PROVIDER_FAILED: "Jev couldn't be reached" };
      await line("Asked Jev which topics the business sells", judged.notAsked
        ? `Nothing was judged, as ${notAsked[judged.notAsked]}. Every topic counts, and What to do may name any of them.`
        : `${fitCount("SELLS")} topics are things the business sells, and only they get a step in What to do. ${fitCount("READS")} are things people read about and Jev wasn't sure of ${fitCount("UNSURE")}: they stay on the pages. ${outside.size} are nothing to do with the business and are left out${outside.size ? `: ${[...outside].slice(0, 20).map((key) => named.get(key) ?? key).join(", ")}${outside.size > 20 ? " and more" : ""}` : ""}.`, !!judged.notAsked);

      // Groups, by the main word their topics share and the pages they rank on.
      const pages = new Map([...rankingPages(ranks, new Set(), pageOf)].map(([keyword, held]) => [keyword, [...held.keys()]]));
      const grouped = groupByRules(topicKeys.filter((key) => !outside.has(key)).map((key) => ({ key, name: named.get(key) ?? key, keywords: (members.get(key) as KeywordRow[]).map((row) => ({ keyword: row.keyword, volume: row.volume })) })), pages);
      const groupOfTopic = new Map<string, string>();
      for (const group of grouped) for (const topic of group.topics) groupOfTopic.set(topic, group.key);
      const groups = grouped.map((group) => ({ key: group.key, name: group.name, topics: group.topics.length }));
      await ctx.runMutation(internal.topicMap.saveGroupsInternal, { buildId: args.buildId, groups });

      // Each topic's figures, for every website compared.
      const extras = await saveScreenFigures(ctx, args.buildId, rows, byKeyword, state.sites.length, groupOfTopic, outside, pageOf);
      const topicRows = topicKeys.map((key) => {
        const list = members.get(key) as KeywordRow[];
        const figures = figuresOf.get(key) ?? [];
        const fit = judged.fits.get(key);
        return {
          ...extras.get(key),
          key,
          name: named.get(key) ?? key,
          groupKey: groupOfTopic.get(key) ?? "",
          inBusiness: !outside.has(key),
          ...(fit ? { fit } : {}),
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
      // Each group's What to do comes next. A topic has no page of its own since 9 December 2026, so nothing is
      // planned, read or measured for one.
      await ctx.runMutation(internal.topicMap.stepInternal, { buildId: args.buildId, stage: "ADVISE" });
      await ctx.scheduler.runAfter(0, internal.topicAdviceRun.adviseStep, { buildId: args.buildId });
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

/**
 * A build woken at a step taken out on 9 December 2026 (Anthony: "remove the detail pages for the sub topics down"):
 * each measured topic's plan, page reads and five parts fed only a topic's own page, which went that day. It hands on
 * to each group's What to do, as `finishStep` now does, and buys nothing.
 */
async function toAdvice(ctx: ActionCtx, buildId: Id<"insightTopicBuilds">): Promise<Result> {
  const state = await ctx.runQuery(internal.topicMap.buildStateInternal, { buildId });
  if (!state || state.status !== "RUNNING" || !state.runId) return { ok: false, buildId, why: "The build isn't running." };
  await ctx.runMutation(internal.topicMap.stepInternal, { buildId, stage: "ADVISE" });
  await ctx.scheduler.runAfter(0, internal.topicAdviceRun.adviseStep, { buildId });
  return { ok: true, buildId };
}

export const mapStep = internalAction({ args: { buildId: v.id("insightTopicBuilds") }, returns: resultValidator, handler: async (ctx, args): Promise<Result> => await toAdvice(ctx, args.buildId) });
export const readStep = internalAction({ args: { buildId: v.id("insightTopicBuilds") }, returns: resultValidator, handler: async (ctx, args): Promise<Result> => await toAdvice(ctx, args.buildId) });
export const measureStep = internalAction({ args: { buildId: v.id("insightTopicBuilds") }, returns: resultValidator, handler: async (ctx, args): Promise<Result> => await toAdvice(ctx, args.buildId) });
