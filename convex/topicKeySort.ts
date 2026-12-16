"use node";

import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalAction, type ActionCtx } from "./_generated/server";
import { prepareDecisions, runDecisions, type PreparedDecisions, type RunDecisionsDeps } from "./decisionActions";
import { failureSummary } from "./roleRuns";
import { keyFor, screenFigures, type RankRow } from "./utils/topicMap";
import { FITS_NONE, SORT_SEARCHES, sortOptions, sortState, topicByWords, type KeyTopic, type TopicToSort } from "./utils/keyTopics";
import { DECISION_JUDGE_NAME } from "./aiModelService";

/**
 * A website's keywords sorted into its key topics (Anthony, 10 December 2026, of groups made from shared words: "other is
 * not a topic … Shopify is not a topic, it's a sub topic of Ecommerce"). The keywords are in small topics already, by the
 * pages they rank on. Jev says which key topic each small one belongs in, by what the people searching want, or that it
 * fits none, and then it's left out. There's no Other.
 *
 * The monthly build asks it as its groups are made (`topicMapRun.finishStep`), and a change on Key topics asks it again of
 * the build already there (`sortAgain`), from that build's own saved figures, so nothing is bought and no figure moves.
 */

export const SORT_KEY = "insights.key-topic";
/** Asks at once: each its own request, as one request asking several gave every one the same answer (2026-10-09). */
const AT_ONCE = 8;
/** Times a small topic is asked again where Jev couldn't be reached. */
const TRIES = 3;

type Run = { companyId: Id<"companies">; runId: Id<"agentRuns"> };
/** A small topic to sort. `outside`: judged nothing to do with the business, so it comes back only where Jev is sure. */
export type Sortable = TopicToSort & { outside: boolean; volume: number };
export type KeyGroups = { groups: { key: string; name: string; topics: string[] }[]; none: string[]; byWords: number };

/** The question's mode and the model that answers it: the catalogue's enabled Jev where there is one. */
export async function prepareKeySort(ctx: ActionCtx, run: Run): Promise<PreparedDecisions | null> {
  const prepared = await prepareDecisions(ctx, { keys: [SORT_KEY], companyId: run.companyId });
  if (prepared.modes[SORT_KEY] !== "ACT" || !prepared.model) return null;
  const jev = await ctx.runQuery(internal.seesFindings.seesJudgeModelInternal, { companyId: run.companyId });
  const model = jev ?? prepared.model;
  return model.source === "failsafe" ? null : { ...prepared, model };
}

/** One small topic's key topic, null for none, or undefined where Jev couldn't be reached. */
async function askOne(ctx: ActionCtx, run: Run, prepared: PreparedDecisions, business: { address: string; does: string }, keyTopics: readonly KeyTopic[], options: Record<string, string>, topic: Sortable, deps: RunDecisionsDeps): Promise<string | null | undefined> {
  for (let tried = 0; tried < TRIES; tried += 1) {
    const result = (await runDecisions(ctx, {
      companyId: run.companyId,
      subject: { kind: "insightTopic", id: topic.key.slice(0, 200) },
      state: sortState(topic, business),
      requests: [{ key: SORT_KEY, options, fallback: () => ({ kind: "pick-one" as const, choice: FITS_NONE }) }],
      links: { agentRunId: run.runId },
      prepared,
    }, deps))[SORT_KEY];
    if (!result || result.source === "RULES" || result.answer.kind !== "pick-one") continue;
    const { choice } = result.answer;
    // Jev can't tell what they're about, so their own words decide, as where it can't be reached.
    if (choice === "other") return topic.outside ? null : topicByWords(topic.searches, keyTopics);
    if (!(choice in options) || (topic.outside && result.certainty !== "SURE")) return null;
    return choice;
  }
  return undefined;
}

/**
 * The small topics in the website's key topics, the most searched key topic first. Jev's likeliest answer is taken even
 * where it isn't sure, as two key topics alike are both better than none. Where it can't be reached, the key topic whose
 * words the searches share. Null where Jev answered nothing at all, so the caller keeps what it has.
 */
export async function sortIntoKeyTopics(
  ctx: ActionCtx, run: Run, prepared: PreparedDecisions, business: { address: string; does: string }, keyTopics: readonly KeyTopic[], topics: readonly Sortable[], deps: RunDecisionsDeps = {},
): Promise<KeyGroups | null> {
  const options = sortOptions(keyTopics);
  const placed = new Map<string, { topics: string[]; volume: number }>();
  const none: string[] = [];
  let [byWords, answered] = [0, 0];
  for (let at = 0; at < topics.length; at += AT_ONCE) {
    const batch = topics.slice(at, at + AT_ONCE);
    const said = await Promise.all(batch.map((topic) => askOne(ctx, run, prepared, business, keyTopics, options, topic, deps)));
    // The first round got no answer at all: Jev is down, and asking hundreds more would only wait on it.
    if (at === 0 && said.every((answer) => answer === undefined)) return null;
    batch.forEach((topic, index) => {
      const answer = said[index];
      if (answer === undefined) byWords += 1;
      else answered += 1;
      const name = answer === undefined ? (topic.outside ? null : topicByWords(topic.searches, keyTopics)) : answer;
      if (!name) return void none.push(topic.key);
      const held = placed.get(name) ?? { topics: [], volume: 0 };
      placed.set(name, { topics: [...held.topics, topic.key], volume: held.volume + topic.volume });
    });
  }
  if (topics.length && !answered) return null;
  const taken = new Set<string>();
  const groups = [...placed]
    .sort((a, b) => b[1].volume - a[1].volume || a[0].localeCompare(b[0]))
    .map(([name, held]) => ({ key: keyFor(name, taken), name, topics: held.topics }));
  return { groups, none, byWords };
}

/** What the sort did, for the run's log. */
export const sortLine = (sorted: KeyGroups, names: ReadonlyMap<string, string>) =>
  `${sorted.groups.map((group) => `${group.name} ${group.topics.length}`).join(", ")}. ${sorted.none.length} fit none and are left out${sorted.none.length ? `: ${sorted.none.slice(0, 30).map((key) => names.get(key) ?? key).join(", ")}${sorted.none.length > 30 ? " and more" : ""}` : ""}.${sorted.byWords ? ` ${DECISION_JUDGE_NAME} couldn't be reached for ${sorted.byWords}, which went by their words.` : ""}`;

/** How long a change waits for a monthly build that's still running, before looking again. */
const BUILD_WAIT_MS = 10 * 60 * 1000;

type Started = { buildId: Id<"insightTopicBuilds">; runId: Id<"agentRuns">; companyId: Id<"companies">; host: string; siteCount: number; does: string; keyTopics: KeyTopic[]; keyTopicsChangedAt: number | null };
type SavedTopic = { key: string; name: string; page: string | null; outside: boolean; volume: number };
type SortedBuild = { buildId: Id<"insightTopicBuilds">; groups: { name: string; topics: number }[]; leftOut: number };

/**
 * A website's newest topics sorted again into its key topics as they are now, after a change in Settings. What to do stays for
 * those that didn't change, and is written for the rest at the next monthly check (`topicAdvice.keepAdvice`).
 */
export const sortAgain = internalAction({
  args: { companyWebsiteId: v.id("companyWebsites") },
  returns: v.union(v.null(), v.object({ buildId: v.id("insightTopicBuilds"), groups: v.array(v.object({ name: v.string(), topics: v.number() })), leftOut: v.number() })),
  handler: async (ctx, args): Promise<SortedBuild | null> => {
    const started: Started | "BUILDING" | null = await ctx.runMutation(internal.topicKeyStore.startSort, args);
    if (started === "BUILDING") {
      await ctx.scheduler.runAfter(BUILD_WAIT_MS, internal.topicKeySort.sortAgain, args);
      return null;
    }
    if (!started) return null;
    const { buildId, runId, companyId, host, siteCount, does, keyTopics } = started;
    const run = { companyId, runId };
    const finish = async (status: "SUCCESS" | "FAILED", summary: string) => {
      await ctx.runMutation(internal.roleRuns.finishRoleRun, { runId, status, summary });
      return null;
    };
    try {
      const prepared = await prepareKeySort(ctx, run);
      if (!prepared) return await finish("FAILED", "Nothing was sorted: \"Which key topic is this?\" is switched off in Admin → Decisions, or no model answers it.");
      const topics: SavedTopic[] = await ctx.runQuery(internal.topicKeyStore.topicsToSort, { buildId });
      const rows: { keyword: string; topicKey: string; volume: number; places: { site: number; position: number; page: string }[] }[] = [];
      for (let cursor: string | null = null, done = false; !done;) {
        const part: { rows: typeof rows; cursor: string; done: boolean } = await ctx.runQuery(internal.topicKeyStore.placedKeywords, { buildId, cursor });
        rows.push(...part.rows);
        cursor = part.cursor;
        done = part.done;
      }
      const members = new Map<string, typeof rows>();
      for (const row of rows) {
        const list = members.get(row.topicKey);
        if (list) list.push(row);
        else members.set(row.topicKey, [row]);
      }
      const sorted = await sortIntoKeyTopics(ctx, run, prepared, { address: host, does }, keyTopics, topics.filter((topic) => members.has(topic.key)).map((topic) => ({
        key: topic.key, name: topic.name, page: topic.page, outside: topic.outside, volume: topic.volume,
        searches: [...members.get(topic.key) ?? []].sort((a, b) => b.volume - a.volume || a.keyword.localeCompare(b.keyword)).slice(0, SORT_SEARCHES).map((row) => row.keyword),
      })));
      if (!sorted) return await finish("FAILED", `${DECISION_JUDGE_NAME} couldn't be reached, so the topics stay as they were.`);

      // The same places the build saved, so only which group a page counts in changes.
      const byKeyword = new Map<string, RankRow[]>(rows.map((row) => [row.keyword, row.places.map((place) => ({ ...place, keyword: row.keyword, volume: row.volume, traffic: 0 }))]));
      const volumeOf = new Map(rows.map((row) => [row.keyword, row.volume]));
      const groupOf = new Map(sorted.groups.flatMap((group) => group.topics.map((key) => [key, group.key] as const)));
      const figures = screenFigures({
        topics: [...members].map(([key, list]) => ({ key, groupKey: groupOf.get(key) ?? "", keywords: list.map((row) => row.keyword), inBusiness: groupOf.has(key) })),
        rowsByKeyword: byKeyword, volumeOf: (keyword) => volumeOf.get(keyword) ?? 0, siteCount,
      });
      const saved = await ctx.runMutation(internal.topicKeyStore.saveSort, {
        buildId,
        keyTopicsChangedAt: started.keyTopicsChangedAt,
        groups: sorted.groups.map((group) => ({ key: group.key, name: group.name, topics: group.topics.length, pages: figures.groups.get(group.key) ?? [] })),
        topics: topics.map(({ key }) => ({ key, groupKey: groupOf.get(key) ?? "", links: figures.topics.get(key)?.links ?? [] })),
        pages: figures.all,
      });
      if (!saved) return await finish("SUCCESS", "The key topics changed again while they were being sorted, so the next sort saves them.");
      await finish("SUCCESS", `Sorted ${host}'s topics into its key topics. ${sortLine(sorted, new Map(topics.map((topic) => [topic.key, topic.name])))}`);
      return { buildId, groups: sorted.groups.map((group) => ({ name: group.name, topics: group.topics.length })), leftOut: sorted.none.length };
    } catch (error) {
      return await finish("FAILED", failureSummary(error));
    }
  },
});
