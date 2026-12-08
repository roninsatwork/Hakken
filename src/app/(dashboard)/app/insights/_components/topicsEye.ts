import { coversBest, standOf, type Group, type Topic, type TopicsModel } from "./topicsModel";
import { PART_KEYS, partShare, type TopicDetail } from "./topic/topicPageData";

/**
 * The short figures a Topics page hands its eye (8 December 2026; findings in `convex/utils/sees/own/insightsTopics.ts`).
 * The eye cuts long lists and keys every number, so each page hands what it shows in a few short lists, worked out from
 * the same model it draws from: a figure the eye names is the figure on the screen.
 */

/** Groups and topics the eye is handed, the most searches missed first. */
const MOST_ROWS = 8;
const pct = (share: number | null | undefined) => (share === null || share === undefined ? null : Math.round(share * 100));

/**
 * A group's or topic's row: your share of its keywords beside the leading tracked website's, and what you miss. The shares
 * are whole percents named as such: the eye reads a field ending in "share" of 1 or less as a fraction, so a 1% share
 * would have read 100% (8 December 2026, Ecommerce web design on Ronins' first press).
 */
function rowOf(model: TopicsModel, topic: Topic, group?: string) {
  const leader = topic.leader;
  return {
    name: topic.name,
    ...(group ? { group } : {}),
    keywordSharePercent: pct(topic.sites[model.host]?.share),
    leader,
    leaderSharePercent: leader ? pct(topic.sites[leader]?.share) : null,
    missingKeywords: topic.missing,
    missingSearches: topic.missingVolume,
  };
}

/**
 * Topics, Every topic or a group's page: the topics it shows, `groups` beside them where the page lists groups. Pages
 * that rank are the whole website's, or the group's, as the page's own box counts them.
 */
export function topicsEyeData(model: TopicsModel, topics: readonly Topic[], groups: readonly Group[] | null, pages: Record<string, number>) {
  const rankedIn = (host: string) => topics.filter((topic) => (topic.sites[host]?.ranked ?? 0) > 0).length;
  const best = (host: string) => topics.filter((topic) => coversBest(model, topic, host)).length;
  const byMissed = <T extends Topic>(rows: readonly T[]) => [...rows].sort((a, b) => b.missingVolume - a.missingVolume).slice(0, MOST_ROWS);
  return {
    website: model.host,
    topics: topics.length,
    topicsRankedIn: rankedIn(model.host),
    topicsCoveredBest: best(model.host),
    topicsNotRankedIn: topics.filter((topic) => standOf(model, topic) === "NONE").length,
    missingKeywords: topics.reduce((sum, topic) => sum + topic.missing, 0),
    missingSearches: topics.reduce((sum, topic) => sum + topic.missingVolume, 0),
    rankingPages: pages[model.host] ?? 0,
    trackedWebsites: model.tracked.map((host) => ({ name: host, topicsRankedIn: rankedIn(host), topicsCoveredBest: best(host), rankingPages: pages[host] ?? 0 })),
    ...(groups ? { groups: byMissed(groups).map((group) => rowOf(model, group)) } : {}),
    topicsMissing: byMissed(topics).map((topic) => rowOf(model, topic, topic.subject)),
  };
}

/** A topic's own page: its keywords and the seven parts, you beside each tracked website. */
export function topicEyeData(detail: TopicDetail, model: TopicsModel, partName: (key: (typeof PART_KEYS)[number]) => string) {
  const host = model.host;
  const siteOf = (name: string) => detail.topic.sites.find((site) => site.host === name);
  const partOf = (name: string) => detail.parts.find((part) => part.host === name);
  const tracked = model.tracked.filter((name) => siteOf(name));
  return {
    website: host,
    topic: detail.topic.name,
    group: detail.group?.name ?? null,
    keywords: detail.topic.keywords,
    searches: detail.topic.volume,
    keywordsRanked: siteOf(host)?.ranked ?? 0,
    pageOneKeywords: siteOf(host)?.top10 ?? 0,
    missingKeywords: detail.topic.missing ?? 0,
    missingSearches: detail.topic.missingVolume ?? 0,
    trackedWebsites: tracked.map((name) => ({ name, keywordsRanked: siteOf(name)?.ranked ?? 0, pageOneKeywords: siteOf(name)?.top10 ?? 0 })),
    parts: PART_KEYS.map((key) => {
      const yours = partShare(partOf(host)?.[key] as readonly number[] | undefined);
      const theirs = tracked
        .map((name) => ({ name, share: partShare(partOf(name)?.[key] as readonly number[] | undefined) }))
        .filter((one): one is { name: string; share: number } => one.share !== null)
        .sort((a, b) => b.share - a.share)[0];
      return { name: partName(key), yours, best: theirs?.share ?? null, bestWebsite: theirs?.name ?? null };
    }),
  };
}
