/**
 * Sorting a website's keywords, and its tracked websites', into topics and the topics into groups, by rules
 * (topical-authority-cheap-plan-2026-12-08.md, "Sort by rules and Jev", agreed 8 December 2026 with his "both"). It
 * replaces the AI's placing, naming and grouping, which cost about 26 cents a build and shifted a little each month.
 * Pure: the same figures give the same map.
 *
 * How SEO tools group keywords, in this order:
 *
 * 1. **Brand searches go**: a website's own name (`isBrandSearch`).
 * 2. **Keywords that rank on the same pages go together.** Each ranking page, the home page left out, starts as a
 *    group of the keywords it ranks for. Two groups join when most of the smaller one's keywords rank on the bigger
 *    one's pages too, strongest first, so a page about app developers on one website and another's join, and a wide
 *    page doesn't pull everything in.
 * 3. **Keywords that share their main words go together** (`topicWords.ts`): a keyword with no ranking page of its own
 *    joins the topic whose main keyword shares most of its words, and two topics whose main keywords have the same
 *    main words are one.
 * 4. **What's left in doubt goes to Jev** (`Doubt`), a few hundred at most: a keyword whose pages sit in two topics
 *    alike, a keyword no page or word places, and a topic only one tracked website ranks for, named mostly in words
 *    the website never ranks with. The rules' own answer stands where Jev isn't asked or isn't sure.
 * 5. **Named from its most searched keyword**, a group from the main word its topics share.
 */

import { familyOf, KIND_WORDS, mainWords, placeWords, sentenceCase, tokensOf, wordOf, wordShare } from "./topicWords";
import { isBrandSearch, keyFor, onePage, type PageOf } from "./topicMap";
import { OTHER_GROUP } from "./topicCounts";

/** One website's ranking for one keyword, as the sorting reads it: the company's own website is site 0. */
export type RuleRow = { site: number; keyword: string; page: string; position: number | null; volume: number };

/** Two page groups join when at least this share of the smaller one's keywords rank on the other's pages too. */
export const PAGE_JOIN = 0.5;
/** A keyword joins a topic by its words alone when at least this share of their main words is the same. */
export const WORD_JOIN = 0.5;
/** Below this, a keyword's words are too far from every topic to place it: Jev is asked. */
export const WORD_DOUBT = 0.34;
/** Two topics a keyword's pages sit in are alike when the second has at least this share of the first's pull. */
export const CLOSE = 0.8;
/** Doubts Jev is asked about in one build at most, the most searched first (the plan: "a few hundred at most"). */
export const MOST_DOUBTS = 300;
/**
 * Placed keywords Jev checks are about the business in one build at most, the most searched first: about 5 cents for
 * 3,000 at Jev's price. The first rules-only build on Ronins kept "app land" and "architecture building" (8 December
 * 2026), as the pages they rank on are an agency's.
 */
export const MOST_CHECKS = 3_000;
/** Groups made at most, as the AI was asked for 5 to 12, each of at least this many topics. */
export const MOST_GROUPS = 12;
export const GROUP_LEAST = 3;

/**
 * A keyword, or a topic of them, the rules can't place for sure. `ask` is the search Jev is asked about; its answer
 * decides every one of `keywords`. `topics` are where they may go, the rules' choice first.
 *
 * - `TOPIC`: its pages, or its words, sit in two topics alike. Which one?
 * - `ORPHAN`: no page and no topic's words place it. A brand search, nothing to do with the business, or a topic of
 *   its own?
 * - `BUSINESS`: a topic only one tracked website ranks for, in words the website never ranks with. About what the
 *   business sells, or not?
 * - `CHECK`: a keyword the rules placed, checked: a brand search, or nothing to do with the business? Where Jev isn't
 *   asked or isn't sure, it stays in its topic. Asked after every other doubt.
 */
export type Doubt = { kind: "TOPIC" | "ORPHAN" | "BUSINESS" | "CHECK"; ask: string; volume: number; keywords: string[]; topics: string[] };

export type RuleTopic = { key: string; name: string; keywords: string[]; volume: number };

export type RuleSort = {
  /** Every topic, those only a doubt may fill included: a topic left empty is dropped when the topics are finished. */
  topics: RuleTopic[];
  /** The keywords placed by the rules, by their topic's key. Each is checked by Jev too, in a `CHECK` doubt. */
  place: Map<string, string>;
  brand: Set<string>;
  /** In the order Jev is asked, the most searched first. Each keyword is in one doubt at most. */
  doubts: Doubt[];
  /** Placed by a ranking page they share, and by their words alone. */
  byPages: number;
  byWords: number;
};

type Cluster = { id: number; pages: Set<string>; keywords: Set<string> };

const byVolume = (volume: ReadonlyMap<string, number>) => (a: string, b: string) => (volume.get(b) ?? 0) - (volume.get(a) ?? 0) || a.localeCompare(b);

/**
 * The page groups: each ranking page, the home page left out, with the keywords it ranks for, joined strongest first
 * while one shares at least `PAGE_JOIN` of the smaller one's keywords (and two, unless the smaller has one).
 */
export function pageGroups(pagesOf: ReadonlyMap<string, ReadonlyMap<string, number>>): Cluster[] {
  const byPage = new Map<string, Set<string>>();
  for (const [keyword, pages] of pagesOf) for (const page of pages.keys()) byPage.set(page, (byPage.get(page) ?? new Set()).add(keyword));
  const clusters = new Map<number, Cluster>();
  const clusterOfPage = new Map<string, number>();
  [...byPage.keys()].sort().forEach((page, id) => {
    clusters.set(id, { id, pages: new Set([page]), keywords: new Set(byPage.get(page)) });
    clusterOfPage.set(page, id);
  });
  const clustersOf = (keyword: string) => new Set([...(pagesOf.get(keyword)?.keys() ?? [])].map((page) => clusterOfPage.get(page) as number));
  const score = (a: Cluster, b: Cluster): number => {
    let shared = 0;
    const [small, big] = a.keywords.size <= b.keywords.size ? [a, b] : [b, a];
    for (const keyword of small.keywords) if (big.keywords.has(keyword)) shared += 1;
    if (shared < Math.min(2, small.keywords.size)) return 0;
    return shared / small.keywords.size;
  };
  const pairKey = (a: number, b: number) => (a < b ? `${a} ${b}` : `${b} ${a}`);
  const scores = new Map<string, number>();
  const neighbours = (cluster: Cluster) => {
    const near = new Set<number>();
    for (const keyword of cluster.keywords) for (const id of clustersOf(keyword)) if (id !== cluster.id) near.add(id);
    return near;
  };
  for (const cluster of clusters.values()) {
    for (const id of neighbours(cluster)) {
      if (id < cluster.id) continue;
      const value = score(cluster, clusters.get(id) as Cluster);
      if (value >= PAGE_JOIN) scores.set(pairKey(cluster.id, id), value);
    }
  }
  for (;;) {
    let best: [string, number] | null = null;
    for (const entry of scores) if (!best || entry[1] > best[1] || (entry[1] === best[1] && entry[0] < best[0])) best = entry;
    if (!best) break;
    const [a, b] = best[0].split(" ").map(Number) as [number, number];
    const keep = clusters.get(a) as Cluster;
    const gone = clusters.get(b) as Cluster;
    for (const page of gone.pages) { keep.pages.add(page); clusterOfPage.set(page, a); }
    for (const keyword of gone.keywords) keep.keywords.add(keyword);
    clusters.delete(b);
    for (const key of [...scores.keys()]) {
      const [x, y] = key.split(" ").map(Number);
      if (x === a || y === a || x === b || y === b) scores.delete(key);
    }
    for (const id of neighbours(keep)) {
      const value = score(keep, clusters.get(id) as Cluster);
      if (value >= PAGE_JOIN) scores.set(pairKey(a, id), value);
    }
  }
  return [...clusters.values()];
}

/** Each keyword's ranking pages, the home page left out, with its best place on each: "2 /app-developers/". */
export function rankingPages(rows: readonly RuleRow[], leftOut: ReadonlySet<string>, pageOf: PageOf = (_site, page) => onePage(page)): Map<string, Map<string, number>> {
  const out = new Map<string, Map<string, number>>();
  for (const row of rows) {
    if (leftOut.has(row.keyword)) continue;
    const page = pageOf(row.site, row.page);
    if (page === "/") continue;
    const id = `${row.site} ${page}`;
    const pages = out.get(row.keyword) ?? new Map<string, number>();
    pages.set(id, Math.min(pages.get(id) ?? Infinity, row.position ?? 101));
    out.set(row.keyword, pages);
  }
  return out;
}

/** The rules' sort of a build's keywords. `previous` is last month's topic of each keyword, so a topic keeps its key. */
export function sortByRules(args: {
  rows: readonly RuleRow[];
  brandWords: readonly string[];
  pageOf?: PageOf;
  previous?: ReadonlyMap<string, string>;
}): RuleSort {
  const volume = new Map<string, number>();
  for (const row of args.rows) volume.set(row.keyword, Math.max(volume.get(row.keyword) ?? 0, row.volume));
  const order = byVolume(volume);
  const keywords = [...volume.keys()].sort(order);
  const brand = new Set(keywords.filter((keyword) => isBrandSearch(keyword, args.brandWords)));
  const places = placeWords(keywords);
  const words = new Map(keywords.map((keyword) => [keyword, mainWords(keyword, places)]));
  const pagesOf = rankingPages(args.rows, brand, args.pageOf);

  // 2. Page groups, and each keyword's pull to each: its pages there, a page it's on Google's page one with counting twice.
  const clusters = pageGroups(pagesOf).sort((a, b) => b.keywords.size - a.keywords.size || [...a.pages][0]!.localeCompare([...b.pages][0]!));
  const clusterOfPage = new Map<string, number>();
  clusters.forEach((cluster, at) => { for (const page of cluster.pages) clusterOfPage.set(page, at); });
  const members: string[][] = clusters.map(() => []);
  const pullOf = new Map<string, [number, number][]>();
  for (const keyword of keywords) {
    const pages = pagesOf.get(keyword);
    if (!pages) continue;
    const pull = new Map<number, number>();
    for (const [page, position] of pages) {
      const at = clusterOfPage.get(page) as number;
      pull.set(at, (pull.get(at) ?? 0) + (position <= 10 ? 2 : 1));
    }
    const ranked = [...pull].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
    pullOf.set(keyword, ranked);
    if (ranked.length === 1 || (ranked[1] as [number, number])[1] < ranked[0]![1] * CLOSE) members[ranked[0]![0]]!.push(keyword);
  }

  // Each page group's main keyword, the most searched it holds for sure, names it.
  const headOf = (list: readonly string[]) => mainKeyword(list, volume, words);
  const heads = members.map((list) => headOf(list));

  // Keywords whose pages pull alike towards two groups: the words decide where they can, else Jev.
  const topicDoubts: { keyword: string; at: [number, number] }[] = [];
  for (const keyword of keywords) {
    const ranked = pullOf.get(keyword);
    if (!ranked || ranked.length < 2 || ranked[1]![1] < ranked[0]![1] * CLOSE) continue;
    const [first, second] = [ranked[0]![0], ranked[1]![0]];
    const near = (at: number) => (heads[at] ? wordShare(words.get(keyword) ?? [], words.get(heads[at] as string) ?? []) : 0);
    const [a, b] = [near(first), near(second)];
    if (Math.abs(a - b) >= 0.2) members[a > b ? first : second]!.push(keyword);
    else topicDoubts.push({ keyword, at: a >= b ? [first, second] : [second, first] });
  }

  // 3. Topics: page groups with the same main words are one; a page group of one keyword joins the topic its words fit.
  type Draft = { keywords: string[]; head: string };
  const drafts: Draft[] = [];
  const draftOfFamily = new Map<string, Draft>();
  const draftOfCluster = new Map<number, Draft>();
  const familyKey = (keyword: string) => familyOf(keyword, places);
  clusters.map((_, at) => at).filter((at) => heads[at]).sort((a, b) => order(heads[a] as string, heads[b] as string)).forEach((at) => {
    const head = heads[at] as string;
    const same = draftOfFamily.get(familyKey(head));
    if (same) { same.keywords.push(...members[at]!); draftOfCluster.set(at, same); return; }
    const draft = { keywords: [...members[at]!], head };
    drafts.push(draft);
    draftOfFamily.set(familyKey(head), draft);
    draftOfCluster.set(at, draft);
  });
  // A topic of a single keyword joins the bigger topic its words fit best.
  const bestByWords = (keyword: string, among: readonly Draft[]) => {
    const mine = words.get(keyword) ?? [];
    return among
      .map((draft) => ({ draft, share: wordShare(mine, words.get(draft.head) ?? []) }))
      .sort((a, b) => b.share - a.share || order(a.draft.head, b.draft.head));
  };
  const big = () => drafts.filter((draft) => draft.keywords.length > 1);
  for (const draft of [...drafts]) {
    if (draft.keywords.length !== 1) continue;
    const [best] = bestByWords(draft.head, big().filter((other) => other !== draft));
    if (best && best.share >= WORD_JOIN) {
      best.draft.keywords.push(draft.head);
      drafts.splice(drafts.indexOf(draft), 1);
      draftOfFamily.set(familyKey(draft.head), best.draft);
    }
  }

  // Keywords no page places: the topic holding their family, else the topic whose words fit, else Jev.
  const sure = new Set(drafts.flatMap((draft) => draft.keywords));
  const inDoubt = new Set(topicDoubts.map((doubt) => doubt.keyword));
  const orphans: string[] = [];
  const byWordsPlaced: string[] = [];
  const wordDoubts: { keyword: string; drafts: Draft[] }[] = [];
  for (const keyword of keywords) {
    if (brand.has(keyword) || sure.has(keyword) || inDoubt.has(keyword)) continue;
    const family = draftOfFamily.get(familyKey(keyword));
    if (family) { family.keywords.push(keyword); byWordsPlaced.push(keyword); continue; }
    const [best, next] = bestByWords(keyword, drafts);
    if (best && best.share >= WORD_JOIN && (!next || next.share < best.share)) { best.draft.keywords.push(keyword); byWordsPlaced.push(keyword); continue; }
    if (best && best.share >= WORD_DOUBT) wordDoubts.push({ keyword, drafts: [best.draft, ...(next && next.share >= WORD_DOUBT ? [next.draft] : [])] });
    else orphans.push(keyword);
  }

  // Orphans that share their main words make a topic of their own, asked about once.
  const orphanTopics = new Map<string, string[]>();
  for (const keyword of orphans) orphanTopics.set(familyKey(keyword), [...(orphanTopics.get(familyKey(keyword)) ?? []), keyword]);
  const orphanDrafts = [...orphanTopics.values()].map((list) => ({ keywords: [] as string[], head: headOf(list) as string, waiting: list }));

  // 5. Names and keys: the most searched keyword names a topic; a topic holding most of last month's topic keeps its key.
  const all = [...drafts, ...orphanDrafts].sort((a, b) => order(a.head, b.head));
  const taken = new Set<string>();
  const keyOf = new Map<Draft, string>();
  const claimed = new Set<string>();
  for (const draft of all) {
    const listed = "waiting" in draft ? (draft as { waiting: string[] }).waiting : draft.keywords;
    const before = new Map<string, number>();
    for (const keyword of listed) {
      const key = args.previous?.get(keyword);
      if (key) before.set(key, (before.get(key) ?? 0) + 1);
    }
    const [kept] = [...before].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    if (kept && kept[1] * 2 > listed.length && !claimed.has(kept[0])) {
      claimed.add(kept[0]);
      taken.add(kept[0]);
      keyOf.set(draft, kept[0]);
    }
  }
  for (const draft of all) if (!keyOf.has(draft)) keyOf.set(draft, keyFor(topicName(draft.head), taken));

  const place = new Map<string, string>();
  for (const draft of drafts) for (const keyword of draft.keywords) place.set(keyword, keyOf.get(draft) as string);
  const keyOfCluster = (at: number) => (heads[at] ? keyOf.get(draftOfCluster.get(at) as Draft) ?? keyOf.get(draftOfFamily.get(familyKey(heads[at] as string)) as Draft) : undefined);

  // 4. The doubts, most searched first.
  const doubts: Doubt[] = [];
  for (const { keyword, at } of topicDoubts) {
    const topics = [...new Set(at.map(keyOfCluster).filter((key): key is string => !!key))];
    if (topics.length < 2) { if (topics[0]) place.set(keyword, topics[0]); continue; }
    doubts.push({ kind: "TOPIC", ask: keyword, volume: volume.get(keyword) ?? 0, keywords: [keyword], topics });
  }
  for (const { keyword, drafts: near } of wordDoubts) {
    const topics = near.map((draft) => keyOf.get(draft) as string);
    doubts.push({ kind: topics.length > 1 ? "TOPIC" : "ORPHAN", ask: keyword, volume: volume.get(keyword) ?? 0, keywords: [keyword], topics });
  }
  for (const draft of orphanDrafts) {
    doubts.push({ kind: "ORPHAN", ask: draft.head, volume: draft.waiting.reduce((sum, keyword) => sum + (volume.get(keyword) ?? 0), 0), keywords: [...draft.waiting], topics: [keyOf.get(draft) as string] });
  }
  // A topic only one tracked website ranks for, named mostly in words the website never ranks with: about the business?
  const ownWords = new Set<string>();
  const sitesOf = new Map<string, Set<number>>();
  for (const row of args.rows) {
    if (row.site === 0 && !brand.has(row.keyword)) for (const word of words.get(row.keyword) ?? []) ownWords.add(word);
    sitesOf.set(row.keyword, (sitesOf.get(row.keyword) ?? new Set()).add(row.site));
  }
  for (const draft of drafts) {
    const sites = new Set(draft.keywords.flatMap((keyword) => [...(sitesOf.get(keyword) ?? [])]));
    if (sites.has(0) || sites.size > 1) continue;
    const named = words.get(draft.head) ?? [];
    if (named.filter((word) => ownWords.has(word)).length * 2 >= named.length) continue;
    const key = keyOf.get(draft) as string;
    for (const keyword of draft.keywords) place.delete(keyword);
    doubts.push({ kind: "BUSINESS", ask: draft.head, volume: draft.keywords.reduce((sum, keyword) => sum + (volume.get(keyword) ?? 0), 0), keywords: [...draft.keywords], topics: [key] });
  }
  doubts.sort((a, b) => b.volume - a.volume || a.ask.localeCompare(b.ask));
  // Every keyword placed is checked too, after the doubts, the most searched first.
  doubts.push(...[...place].sort(([a], [b]) => byVolume(volume)(a, b)).map(([keyword, key]) => ({ kind: "CHECK" as const, ask: keyword, volume: volume.get(keyword) ?? 0, keywords: [keyword], topics: [key] })));

  const topics = all.map((draft) => {
    const key = keyOf.get(draft) as string;
    const held = [...place].filter(([, topic]) => topic === key).map(([keyword]) => keyword);
    return { key, name: topicName(draft.head), keywords: held.sort(order), volume: held.reduce((sum, keyword) => sum + (volume.get(keyword) ?? 0), 0) };
  });
  const byWordsSet = new Set(byWordsPlaced);
  const placed = [...place.keys()];
  return {
    topics,
    place,
    brand,
    doubts,
    byPages: placed.filter((keyword) => !byWordsSet.has(keyword)).length,
    byWords: placed.filter((keyword) => byWordsSet.has(keyword)).length,
  };
}

/**
 * The keyword a list of them is named by: the most searched. Google gives every spelling of one search one figure, so
 * among those it's the one written in the order most of the list writes its words ("website development" over
 * "development websites"), then with the fewest short forms ("website" over "dev"), then the one whose words most of
 * the list use, then the one whose main words most of the list hold, then the shortest, then by the alphabet.
 */
export function mainKeyword(list: readonly string[], volume: ReadonlyMap<string, number>, words: ReadonlyMap<string, readonly string[]>): string | undefined {
  const top = Math.max(...list.map((keyword) => volume.get(keyword) ?? 0));
  const candidates = list.filter((keyword) => (volume.get(keyword) ?? 0) === top);
  if (candidates.length < 2) return candidates[0];
  const written = new Map<string, number>();
  const pairs = new Map<string, number>();
  for (const keyword of list) {
    const tokens = tokensOf(keyword);
    for (const token of new Set(tokens)) written.set(token, (written.get(token) ?? 0) + 1);
    const compared = tokens.map(wordOf);
    for (const pair of new Set(compared.slice(1).map((word, at) => `${compared[at]} ${word}`))) pairs.set(pair, (pairs.get(pair) ?? 0) + 1);
  }
  const held = (keyword: string) => {
    const mine = words.get(keyword) ?? [];
    return list.filter((other) => { const theirs = new Set(words.get(other) ?? []); return mine.every((word) => theirs.has(word)); }).length;
  };
  return candidates
    .map((keyword) => {
      const tokens = tokensOf(keyword);
      const compared = tokens.map(wordOf);
      const order = compared.length > 1 ? compared.slice(1).reduce((sum, word, at) => sum + (pairs.get(`${compared[at]} ${word}`) ?? 0), 0) / (compared.length - 1) : 0;
      return {
        keyword,
        order,
        short: tokens.filter((token) => token in LONG_FORM).length,
        usual: tokens.reduce((sum, token) => sum + (written.get(token) ?? 0), 0) / tokens.length,
        held: held(keyword),
        size: tokens.length,
        odd: /[&0-9]/.test(keyword) ? 1 : 0,
      };
    })
    .sort((a, b) => a.odd - b.odd || b.order - a.order || a.short - b.short || b.usual - a.usual || b.held - a.held || a.size - b.size || a.keyword.localeCompare(b.keyword))[0]?.keyword;
}

/**
 * The keyword a finished topic is named by: its main keyword (`mainKeyword`), chosen from those whose every main word is in
 * another of its searches too. A name only one search holds isn't what the topic is about: "Lightwork AI", another
 * company, named a topic of searches for AI developers (9 December 2026). Spellings and word orders of one search count
 * once. A topic of fewer than `NAMING_LEAST` keywords has too few to tell, and where no keyword passes all of them stand.
 * A short form written with a slash ("s/w development") names a topic only where nothing else can.
 */
export const NAMING_LEAST = 8;
export function namingKeyword(list: readonly string[], volume: ReadonlyMap<string, number>, words: ReadonlyMap<string, readonly string[]>): string | undefined {
  const plain = list.filter((keyword) => !keyword.includes("/"));
  const from = plain.length ? plain : list;
  if (list.length < NAMING_LEAST) return mainKeyword(from, volume, words);
  const searches = new Map(list.map((keyword) => { const held = [...new Set(words.get(keyword) ?? [])].sort(); return [held.join(" "), held] as const; }));
  const holding = new Map<string, number>();
  for (const held of searches.values()) for (const word of held) holding.set(word, (holding.get(word) ?? 0) + 1);
  const shared = from.filter((keyword) => { const held = words.get(keyword) ?? []; return held.length > 0 && held.every((word) => (holding.get(word) ?? 0) >= 2); });
  return mainKeyword(shared.length ? shared : from, volume, words);
}

/** Short forms a name writes in full: "Website dev" is "Website development". */
const LONG_FORM: Record<string, string> = { dev: "development", devs: "developers", ecom: "ecommerce", dept: "department", mgmt: "management" };

/** A topic's name: its most searched keyword in sentence case, short forms in full, at most six words, a lone "&" left out. */
export function topicName(keyword: string): string {
  return sentenceCase(tokensOf(keyword).filter((token) => token !== "&").map((token) => LONG_FORM[token] ?? token).slice(0, 6).join(" ")) || "Topic";
}

/**
 * The topics put into groups, by the main word they share: each topic by the word in its name the fewest other topics
 * share, the groups whose topics are searched most first, `MOST_GROUPS` at most. A topic sharing no group's word joins the group it
 * shares the most ranking pages with (`pages`, each keyword's), else Other. A group is named by the most searched one
 * or two main words its keywords share ("Web design", "App development").
 */
export function groupByRules(
  topics: readonly { key: string; name: string; keywords: readonly { keyword: string; volume: number }[] }[],
  pages: ReadonlyMap<string, Iterable<string>> = new Map(),
): { key: string; name: string; topics: string[] }[] {
  const all = topics.flatMap((topic) => topic.keywords.map((row) => row.keyword));
  const places = placeWords(all);
  // Each topic's words: the main words in at least a third of its searches.
  const profile = new Map<string, Set<string>>();
  const volumeOf = new Map<string, number>();
  for (const topic of topics) {
    const total = topic.keywords.reduce((sum, row) => sum + Math.max(row.volume, 1), 0);
    const weight = new Map<string, number>();
    for (const row of topic.keywords) for (const word of mainWords(row.keyword, places)) weight.set(word, (weight.get(word) ?? 0) + Math.max(row.volume, 1));
    profile.set(topic.key, new Set([...weight].filter(([, value]) => value * 3 >= total).map(([word]) => word)));
    volumeOf.set(topic.key, total);
  }
  // Each topic's word: of its name's main words that another topic holds too, the one the fewest topics hold, so "App
  // developer" goes with the apps, not with everything developed. Groups are those words, the most searched first.
  const topicsHolding = new Map<string, number>();
  for (const words of profile.values()) for (const word of words) topicsHolding.set(word, (topicsHolding.get(word) ?? 0) + 1);
  const wordOfTopic = new Map<string, string>();
  for (const topic of topics) {
    const named = mainWords(topic.name, places).filter((word) => (topicsHolding.get(word) ?? 0) >= 2);
    const [word] = named.sort((a, b) => (topicsHolding.get(a) ?? 0) - (topicsHolding.get(b) ?? 0) || a.localeCompare(b));
    if (word) wordOfTopic.set(topic.key, word);
  }
  const tally = new Map<string, { volume: number; topics: string[] }>();
  for (const topic of [...topics].sort((a, b) => (volumeOf.get(b.key) ?? 0) - (volumeOf.get(a.key) ?? 0) || a.key.localeCompare(b.key))) {
    const word = wordOfTopic.get(topic.key);
    if (!word) continue;
    const held = tally.get(word) ?? { volume: 0, topics: [] };
    tally.set(word, { volume: held.volume + (volumeOf.get(topic.key) ?? 0), topics: [...held.topics, topic.key] });
  }
  const groups = [...tally]
    .filter(([, held]) => held.topics.length >= GROUP_LEAST)
    .sort((a, b) => b[1].volume - a[1].volume || a[0].localeCompare(b[0]))
    .slice(0, MOST_GROUPS)
    .map(([word, held]) => ({ word, topics: [...held.topics] }));
  const grouped = new Set(groups.flatMap((group) => group.topics));
  const left = topics.map((topic) => topic.key).filter((key) => !grouped.has(key));
  // A topic left over joins the group it shares the most ranking pages with, else the group whose word it holds, else Other.
  const pagesOfTopic = new Map(topics.map((topic) => [topic.key, new Set(topic.keywords.flatMap((row) => [...(pages.get(row.keyword) ?? [])]))]));
  const groupPages = groups.map((group) => new Set(group.topics.flatMap((key) => [...(pagesOfTopic.get(key) ?? [])])));
  const other: string[] = [];
  for (const key of left) {
    const mine = pagesOfTopic.get(key) ?? new Set<string>();
    const shared = groupPages.map((held, at) => ({ at, count: [...mine].filter((page) => held.has(page)).length })).sort((a, b) => b.count - a.count || a.at - b.at)[0];
    const words = profile.get(key) ?? new Set<string>();
    const byWord = groups.findIndex((group) => words.has(group.word));
    const home = shared && shared.count > 0 ? shared.at : byWord;
    if (home >= 0) groups[home]?.topics.push(key);
    else other.push(key);
  }
  const taken = new Set<string>();
  const keywordsOf = new Map(topics.map((topic) => [topic.key, topic.keywords]));
  const named = groups.map((group) => {
    const name = groupName(group.word, group.topics.flatMap((key) => keywordsOf.get(key) ?? []), places);
    return { key: keyFor(name, taken), name, topics: group.topics };
  });
  if (other.length) named.push({ key: keyFor(OTHER_GROUP, taken), name: OTHER_GROUP, topics: other });
  return named;
}

/**
 * A group's name: its word as its keywords most often write it ("App", "Branding"), or the two words holding it that
 * half the group's searches hold ("Web design").
 */
function groupName(word: string, rows: readonly { keyword: string; volume: number }[], places: ReadonlySet<string>): string {
  const written = new Map<string, number>();
  const pairs = new Map<string, number>();
  let total = 0;
  for (const row of rows) {
    const searches = Math.max(row.volume, 1);
    total += searches;
    const tokens = tokensOf(row.keyword).filter((token) => mainWords(token, places).length > 0 && !KIND_WORDS.has(wordOf(token)) && !places.has(wordOf(token)));
    const at = tokens.findIndex((token) => wordOf(token) === word);
    if (at < 0) continue;
    const token = tokens[at] as string;
    written.set(token, (written.get(token) ?? 0) + searches);
    for (const pair of [tokens.slice(at, at + 2), tokens.slice(Math.max(0, at - 1), at + 1)]) {
      if (pair.length === 2) pairs.set(pair.join(" "), (pairs.get(pair.join(" ")) ?? 0) + searches);
    }
  }
  const [pair] = [...pairs].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  if (pair && pair[1] * 2 >= total) return sentenceCase(pair[0]);
  const [best] = [...written].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return sentenceCase(best?.[0] ?? word);
}
