import { pageKey } from "./topicPages";

/**
 * The seven parts of topical authority for one topic and one website, counted as the signed-off canvas counts them
 * (docs/plans/assets/insights-topics/main.tsx.txt, `PARTS`; topical-authority-plan-2026-12-06.md, "The measure").
 * Each is a count of a total, never one made-up score. Places come from Visibility; Google's pages, questions and AI
 * Overviews from the month's topic results; what a page says from the pages read.
 *
 * Depth, the parts a main page covers, is the Topical Authority specialist's judgement (phase 4), so it isn't here.
 */

export type Part = [number, number];

export type TopicParts = {
  /** Subtopics where it's on Google's page one for at least one keyword. */
  coverage: Part;
  /** The topic's keywords it's on page one for. */
  keywords: Part;
  /** Its pages in Google's top 20 with a case study or a named writer, of its pages in the top 20 that were read. */
  proof: Part;
  /** Its pages in Google's top 20 that say they were updated this year, of the same. */
  fresh: Part;
  /** Google's AI Overviews for the topic's keywords that quote it, of the keywords with one. */
  ai: Part;
  /** Its page ranking for most of the topic's keywords. */
  mainPage: string | null;
  /**
   * Every page of its that ranks for the topic's keywords, the most keywords first: the Links page counts the links
   * between all of them (8 December 2026: /wordpress-website-development-company/, 52nd, was left out at the top 20).
   */
  pages: string[];
  /** Its pages in Google's top 20 for the topic, best first: the pages proof and freshness judge. */
  top20: string[];
};

export type RankAt = { site: number; keyword: string; url: string | null; position: number | null };
export type ReadPage = { landedUrl: string; author: boolean; caseStudy: boolean; updated: string[]; links: { to: string; words: string }[] };
export type SerpAt = { keyword: string; aiOverview: boolean; aiOverviewDomains: string[] };

const bare = (host: string) => host.replace(/^www\./, "").toLowerCase();

/** Whether a page's words show a case study: in a heading or its text, as the canvas counted it. */
export function hasCaseStudy(headings: readonly string[], text: string): boolean {
  return /\bcase stud(?:y|ies)\b/i.test(headings.join(" ")) || /\bcase stud(?:y|ies)\b/i.test(text);
}

export function topicParts(args: {
  site: number;
  host: string;
  keywords: readonly string[];
  subtopics: readonly { keywords: readonly string[] }[];
  ranks: readonly RankAt[];
  serps: readonly SerpAt[];
  /** Pages read, by `pageKey` of the address asked for. */
  reads: ReadonlyMap<string, ReadPage>;
  year: string;
  /** Where an address lands as the build's landing check found it, for one not read this month. */
  landed?: (url: string) => string;
}): TopicParts {
  const inTopic = new Set(args.keywords);
  const own = args.ranks.filter((rank) => rank.site === args.site && inTopic.has(rank.keyword));
  const pageOne = new Set(own.filter((rank) => rank.position !== null && rank.position <= 10).map((rank) => rank.keyword));

  // Its pages in the top 20, the page with most keywords first. An address that sends people on to another page counts
  // as that page, where Hakken read it or checked where it lands: pixelfield.co.uk's five old city addresses are its one
  // London page.
  const landsOn = (url: string) => args.reads.get(pageKey(url))?.landedUrl ?? args.landed?.(url) ?? url;
  const top20 = new Map<string, number>();
  const byPage = new Map<string, number>();
  for (const rank of own) {
    if (!rank.url) continue;
    const url = landsOn(rank.url);
    byPage.set(url, (byPage.get(url) ?? 0) + 1);
    if (rank.position !== null && rank.position <= 20) top20.set(url, (top20.get(url) ?? 0) + 1);
  }
  const pages = [...top20].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([url]) => url);
  const ranking = [...byPage].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([url]) => url);
  const mainPage = ranking[0] ?? null;

  // A page counts once, by where its address lands.
  const landed = new Map<string, ReadPage>();
  for (const url of pages) {
    const read = args.reads.get(pageKey(url));
    if (read) landed.set(pageKey(read.landedUrl), read);
  }
  const read = [...landed.values()];

  const withOverview = args.serps.filter((serp) => inTopic.has(serp.keyword) && serp.aiOverview);
  const host = bare(args.host);
  return {
    coverage: [args.subtopics.filter((subtopic) => subtopic.keywords.some((keyword) => pageOne.has(keyword))).length, args.subtopics.length],
    keywords: [pageOne.size, args.keywords.length],
    proof: [read.filter((page) => page.caseStudy || page.author).length, read.length],
    fresh: [read.filter((page) => page.updated.includes(args.year)).length, read.length],
    ai: [withOverview.filter((serp) => serp.aiOverviewDomains.some((domain) => bare(domain) === host)).length, withOverview.length],
    mainPage,
    pages: ranking,
    top20: pages,
  };
}

/** Links in a topic's pages' own words between the website's own pages: who links to whom, and the pages none link to. */
export function topicLinks(pages: readonly string[], reads: ReadonlyMap<string, ReadPage>): { links: { from: string; to: string; words: string }[]; cutOff: string[] } {
  const keys = new Map(pages.map((url) => [pageKey(reads.get(pageKey(url))?.landedUrl ?? url), url]));
  const links: { from: string; to: string; words: string }[] = [];
  const linkedTo = new Set<string>();
  for (const [key, url] of keys) {
    const read = reads.get(pageKey(url));
    if (!read) continue;
    for (const link of read.links) {
      const to = keys.get(pageKey(link.to));
      if (!to || pageKey(link.to) === key) continue;
      links.push({ from: url, to, words: link.words });
      linkedTo.add(pageKey(link.to));
    }
  }
  return { links, cutOff: [...keys].filter(([key]) => !linkedTo.has(key)).map(([, url]) => url) };
}

/**
 * Google's questions filed into subtopics without the AI: a question belongs to the subtopic whose keywords' Google
 * pages showed it most often, the most searched first on a tie. Grounded in where Google showed it, and free.
 */
export function questionsBySubtopic(
  serps: readonly { keyword: string; questions: readonly string[] }[],
  subtopicOf: ReadonlyMap<string, string>,
  volumeOf: ReadonlyMap<string, number>,
): Map<string, string[]> {
  const tally = new Map<string, { text: string; by: Map<string, { times: number; volume: number }> }>();
  for (const serp of serps) {
    const subtopic = subtopicOf.get(serp.keyword);
    if (!subtopic) continue;
    for (const question of new Set(serp.questions)) {
      const key = question.trim().toLowerCase();
      if (!key) continue;
      const entry = tally.get(key) ?? { text: question.trim(), by: new Map() };
      const held = entry.by.get(subtopic) ?? { times: 0, volume: 0 };
      entry.by.set(subtopic, { times: held.times + 1, volume: Math.max(held.volume, volumeOf.get(serp.keyword) ?? 0) });
      tally.set(key, entry);
    }
  }
  const out = new Map<string, string[]>();
  for (const { text, by } of tally.values()) {
    const [winner] = [...by].sort((a, b) => b[1].times - a[1].times || b[1].volume - a[1].volume || a[0].localeCompare(b[0]))[0] ?? [];
    if (winner) out.set(winner, [...(out.get(winner) ?? []), text]);
  }
  return out;
}
