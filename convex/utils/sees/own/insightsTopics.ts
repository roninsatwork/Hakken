import { firstOfEachList, isNumber, partWithFacts, rowsOf, type OwnFound, type Row } from "./shared";
import { vsBeside } from "./visibilityMarket";

/**
 * Topical Authority's own findings (8 December 2026; insights-vision-2026-12-06.md, rule 5: the eye on every Insights
 * page). A topic build is monthly and its screens have no date menu, so nothing here is set against a span before:
 * every finding sets your website beside the tracked website doing best, the way the screens compare them. Each reads
 * the short figures its page hands the eye (`topicsEyeData` and `topicEyeData` in the Topics screens), never the build.
 *
 * Topics, Every topic and a group's page read the same shape, for all the topics or a group's: how many topics you
 * cover best and rank in, beside the best tracked website; the group or topic where a tracked website covers most more
 * of the keywords than you; where the searches you miss are; and your pages that rank. A topic's page reads the topic:
 * the seven parts of topical authority, you beside the best tracked website on each, and its keywords.
 */

/** A part, group or topic is behind only by this much of its keywords or more: a point or two apart is a tie. */
const GAP_LEAST = 5;
/** Searches a month a group or topic must miss before where they are is worth saying. */
const MISSED_LEAST = 100;
/** The most findings a Topics page gives: one from each list, the biggest first. */
const MOST = 8;

const num = (value: unknown): number | null => (isNumber(value) ? value : null);
const text = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value.trim() : null);

/** The tracked website with the most of a count, and its count, or null with none above nothing. */
function bestOf(rows: readonly Row[], field: string): { name: string; value: number } | null {
  let best: { name: string; value: number } | null = null;
  for (const row of rows) {
    const name = text(row.name);
    const value = num(row[field]);
    if (name && value !== null && value > 0 && (!best || value > best.value)) best = { name, value };
  }
  return best;
}

/** Your count beside the best tracked website's, said when they differ. */
function youBeside(list: string, website: string, field: string, you: number | null, rivals: readonly Row[], weight: number): OwnFound | null {
  const best = bestOf(rivals, field);
  if (you === null || !best || best.value === you) return null;
  const gap = Math.abs(best.value - you) / Math.max(best.value, you);
  return vsBeside(list, website, field, you, best.value, best.name, weight + gap);
}

/**
 * Where a tracked website ranks for most more of a list's keywords than you (`behind`), or you most more than the best
 * of them (`ahead`): each row's share of its keywords you rank for, beside the leading tracked website's.
 */
function shareGap(list: string, rows: readonly Row[], way: "behind" | "ahead", weight: number, measure = "keywordShare"): OwnFound | null {
  let best: { row: Row; gap: number } | null = null;
  for (const row of rows) {
    const you = num(row.keywordSharePercent);
    const leader = num(row.leaderSharePercent);
    if (you === null || leader === null || !text(row.leader)) continue;
    const gap = way === "behind" ? leader - you : you - leader;
    if (gap >= GAP_LEAST && (!best || gap > best.gap)) best = { row, gap };
  }
  if (!best) return null;
  const { row, gap } = best;
  return vsBeside(list, text(row.name) ?? "", measure, num(row.keywordSharePercent) ?? 0, num(row.leaderSharePercent) ?? 0, text(row.leader) ?? "", weight + gap / 100);
}

/** The row missing the most searches a month, as its share of all the searches missed. */
function mostMissed(list: string, rows: readonly Row[], whole: number | null, weight: number): OwnFound | null {
  if (whole === null || whole <= 0) return null;
  const top = [...rows].filter((row) => (num(row.missingSearches) ?? 0) >= MISSED_LEAST && text(row.name)).sort((a, b) => (num(b.missingSearches) ?? 0) - (num(a.missingSearches) ?? 0))[0];
  if (!top) return null;
  const value = num(top.missingSearches) ?? 0;
  return partWithFacts(list, text(top.name) ?? "", "missingSearches", value, whole, weight + value / whole);
}

/** Topics, Every topic and a group's page: the topics they show, you beside your tracked websites. */
export function topicsFindings(data: Row): OwnFound[] {
  const website = text(data.website);
  if (!website) return [];
  const rivals = rowsOf(data.trackedWebsites);
  const groups = rowsOf(data.groups);
  const topics = rowsOf(data.topicsMissing);
  const found: Array<OwnFound | null> = [
    // The headline: the topics you cover best, beside the tracked website covering most best.
    youBeside("coveredBest", website, "topicsCoveredBest", num(data.topicsCoveredBest), rivals, 3),
    youBeside("rankedIn", website, "topicsRankedIn", num(data.topicsRankedIn), rivals, 1.5),
    shareGap("groupsBehind", groups, "behind", 2),
    shareGap("topicsBehind", topics, "behind", 1.8),
    mostMissed("groupsMissed", groups, num(data.missingSearches), 1.6),
    mostMissed("topicsMissed", topics, num(data.missingSearches), 1.4),
    youBeside("rankingPages", website, "rankingPages", num(data.rankingPages), rivals, 1.2),
    shareGap("groupsAhead", groups, "ahead", 1),
  ];
  const total = num(data.topics);
  const none = num(data.topicsNotRankedIn);
  if (total && none && none > 0) found.push(partWithFacts("notRankedIn", "Topics you don't rank in", "topicCount", none, total, 0.8 + none / total));
  return firstOfEachList(found.filter((one): one is OwnFound => one !== null).sort((a, b) => b.score - a.score), MOST);
}

/** A topic's own page: the seven parts and its keywords, you beside the best tracked website. */
export function topicFindings(data: Row): OwnFound[] {
  const website = text(data.website);
  if (!website) return [];
  const rivals = rowsOf(data.trackedWebsites);
  // The parts in the shape shareGap reads: each part's name, your share and the leading tracked website's.
  const parts = rowsOf(data.parts).map((part) => ({ name: part.name, keywordSharePercent: part.yours, leaderSharePercent: part.best, leader: part.bestWebsite }));
  const found: Array<OwnFound | null> = [
    // The page's headline, its first box, leads: a part's gap can be wider, but it's said after.
    youBeside("keywordsRanked", website, "keywordsRanked", num(data.keywordsRanked), rivals, 4),
    youBeside("pageOne", website, "pageOneKeywords", num(data.pageOneKeywords), rivals, 2.2),
    shareGap("partsBehind", parts, "behind", 2, "partShare"),
    shareGap("partsAhead", parts, "ahead", 1, "partShare"),
  ];
  const missing = num(data.missingSearches);
  const searches = num(data.searches);
  if (missing && searches && missing >= MISSED_LEAST) {
    found.push(partWithFacts("missed", "Keywords you miss", "missingSearches", missing, searches, 1.5 + missing / searches, { of: "the topic's searches a month" }));
  }
  return firstOfEachList(found.filter((one): one is OwnFound => one !== null).sort((a, b) => b.score - a.score), MOST);
}
