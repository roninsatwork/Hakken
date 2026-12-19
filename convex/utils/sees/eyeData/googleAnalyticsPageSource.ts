import type { PageStory } from "../../../googleAnalyticsPageStory";

/**
 * One source of a page's visits, on a page of its own (`all-pages/page/source/page.tsx`, 18 December 2026): what the page works out
 * from the page's story, and what it hands its eye. One place for the screen and for a chat app's question, so the two can't disagree.
 */
export type PageSource = PageStory["sources"][number];

/** What the bars can show of each source. */
export const SOURCE_SHOWS = ["visits", "pages", "time", "read", "back", "conversions"] as const;
export type SourceShow = (typeof SOURCE_SHOWS)[number];

/** The page's busiest sources drawn as bars. The one this page is about is always among them, and every other is in the page's own table. */
export const SOURCES_DRAWN = 10;

/** The sources drawn, the busiest first, and the one this page is about last where it isn't among them. */
export function sourcesDrawn(sources: readonly PageSource[], key: string): PageSource[] {
  const ranked = [...sources].sort((left, right) => right.visits - left.visits || left.key.localeCompare(right.key));
  const top = ranked.slice(0, SOURCES_DRAWN);
  const own = ranked.find((one) => one.key === key);
  return !own || top.includes(own) ? top : [...top.slice(0, SOURCES_DRAWN - 1), own];
}

/** A figure across the page's other sources, each by its visits; null where none of them has it. */
export function othersAverage(sources: readonly PageSource[], key: string, of: (one: PageSource) => number | null): number | null {
  let sum = 0;
  let visits = 0;
  for (const one of sources) {
    const value = one.key === key ? null : of(one);
    if (value === null) continue;
    sum += value * one.visits;
    visits += one.visits;
  }
  return visits > 0 ? sum / visits : null;
}

export type PageSourceWords = {
  name: string;
  names: { others: string; allVisits: string; allConversions: string; pages: string; read: string; back: string };
};

/** Undefined while the story is read; null where the source sent nobody in these dates. */
export function pageSourceEyeData(sources: readonly PageSource[] | undefined, key: string, words: PageSourceWords) {
  if (!sources) return undefined;
  const own = sources.find((one) => one.key === key);
  if (!own) return null;
  const all = sources.reduce((total, one) => ({ visits: total.visits + one.visits, conversions: total.conversions + one.conversions }), { visits: 0, conversions: 0 });
  const percent = (rate: number | null) => (rate === null ? null : Math.round(rate * 1000) / 10);
  const figures = (of: (pick: (one: PageSource) => number | null) => number | null) => ({
    pagesAVisit: of((one) => one.pages),
    secondsAVisit: of((one) => one.time),
    scrolledToBottomRatePercent: percent(of((one) => one.read)),
    cameBackRatePercent: percent(of((one) => one.back)),
  });
  return {
    names: { source: words.name, ...words.names },
    source: { name: words.name, channel: own.channel, visits: own.visits, conversions: own.conversions, ...figures((pick) => pick(own)) },
    everySource: { visits: all.visits, conversions: all.conversions },
    ...(sources.length > 1 ? { otherSources: { name: words.names.others, visits: all.visits - own.visits, conversions: all.conversions - own.conversions, ...figures((pick) => othersAverage(sources, key, pick)) } } : {}),
  };
}
