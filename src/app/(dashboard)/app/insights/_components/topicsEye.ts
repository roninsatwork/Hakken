import { coversBest, keyTopicsOf, standOf, type Group, type Topic, type TopicsModel } from "./topicsModel";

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
  // Topics' boxes count its key topics, the other two pages' their own topics: the eye counts what the page does.
  const counted: readonly Topic[] = groups ? keyTopicsOf(groups) : topics;
  const rankedIn = (host: string) => counted.filter((topic) => (topic.sites[host]?.ranked ?? 0) > 0).length;
  const best = (host: string) => counted.filter((topic) => coversBest(model, topic, host)).length;
  const byMissed = <T extends Topic>(rows: readonly T[]) => [...rows].sort((a, b) => b.missingVolume - a.missingVolume).slice(0, MOST_ROWS);
  return {
    website: model.host,
    topics: counted.length,
    topicsRankedIn: rankedIn(model.host),
    topicsCoveredBest: best(model.host),
    topicsNotRankedIn: counted.filter((topic) => standOf(model, topic) === "NONE").length,
    missingKeywords: topics.reduce((sum, topic) => sum + topic.missing, 0),
    missingSearches: topics.reduce((sum, topic) => sum + topic.missingVolume, 0),
    rankingPages: pages[model.host] ?? 0,
    trackedWebsites: model.tracked.map((host) => ({ name: host, topicsRankedIn: rankedIn(host), topicsCoveredBest: best(host), rankingPages: pages[host] ?? 0 })),
    ...(groups ? { groups: byMissed(groups).map((group) => rowOf(model, group)) } : {}),
    topicsMissing: byMissed(topics).map((topic) => rowOf(model, topic, topic.subject)),
  };
}
