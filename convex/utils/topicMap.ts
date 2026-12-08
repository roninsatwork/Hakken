/**
 * Sorting a website's keywords, and its tracked websites', into topics and the topics into groups
 * (topical-authority-plan-2026-12-06.md, phase 1). Pure, so it's tested without a model.
 *
 * - **Pages first** (Anthony, 6 December 2026): two keywords sit together when at least two of the websites rank for
 *   both with the same page of theirs. Home pages don't count, as they rank for everything.
 * - **Kept month to month.** A keyword placed last month stays in its topic, and a group of keywords most of which sat
 *   in one topic joins it, so a topic keeps its key and its history lines up.
 * - **The AI places the rest**, names the new topics, puts the topics into groups and says which are outside the
 *   business. Every answer is checked here before it's used.
 * - **One search, one topic** (8 December 2026): the spellings Google counts as one search sit in one topic, so its
 *   searches are counted once in any total of topics (`searchFamilies.ts`).
 */

import { searchFamily, searchesOnce } from "./searchFamilies";

/** One website's ranking for one keyword, from Visibility. `site` is its place in the build's list, the company's own first. */
export type RankRow = { site: number; keyword: string; page: string; position: number | null; volume: number; traffic: number; url?: string | null; day?: string };

/** A keyword's search volume: the largest any website's row gives, as rows can differ by a month. */
export function volumesOf(rows: readonly RankRow[]): Map<string, number> {
  const volumes = new Map<string, number>();
  for (const row of rows) volumes.set(row.keyword, Math.max(volumes.get(row.keyword) ?? 0, row.volume));
  return volumes;
}

/** The words a website's own name is searched by: its host's first part, and each brand name the company gave it. */
export function brandWords(hosts: readonly string[], brandNames: readonly string[]): string[] {
  const words = new Set<string>();
  const add = (word: string) => {
    const squashed = word.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (squashed.length >= 4) words.add(squashed);
  };
  for (const host of hosts) add(host.replace(/^www\./, "").split(".")[0] ?? "");
  for (const name of brandNames) add(name);
  return [...words];
}

/** Whether a keyword searches for a website by its name: "ronins", "ronins london", "chilli apple". */
export function isBrandSearch(keyword: string, words: readonly string[]): boolean {
  const squashed = keyword.toLowerCase().replace(/[^a-z0-9]/g, "");
  return words.some((word) => squashed.includes(word));
}

const isHome = (page: string) => page === "" || page === "/";

/**
 * Keywords joined by the pages that rank for them: two keywords join when at least two websites rank for both with the
 * same page of theirs. Groups of one are left for the AI. A page that ranks for very many keywords (a home page in all
 * but name) joins too much, so pages over `widest` keywords are passed over.
 */
export function pageClusters(rows: readonly RankRow[], leftOut: ReadonlySet<string>, widest = 150): string[][] {
  const byPage = new Map<string, string[]>();
  for (const row of rows) {
    if (isHome(row.page) || leftOut.has(row.keyword)) continue;
    const key = `${row.site}|${row.page}`;
    const list = byPage.get(key) ?? [];
    if (!list.includes(row.keyword)) list.push(row.keyword);
    byPage.set(key, list);
  }
  const shared = new Map<string, Set<number>>();
  for (const [key, keywords] of byPage) {
    if (keywords.length < 2 || keywords.length > widest) continue;
    const site = Number(key.slice(0, key.indexOf("|")));
    const sorted = [...keywords].sort();
    for (let a = 0; a < sorted.length; a += 1) {
      for (let b = a + 1; b < sorted.length; b += 1) {
        const pair = `${sorted[a]}\n${sorted[b]}`;
        const sites = shared.get(pair) ?? new Set<number>();
        sites.add(site);
        shared.set(pair, sites);
      }
    }
  }
  const parent = new Map<string, string>();
  const find = (keyword: string): string => {
    let root = keyword;
    while (parent.get(root) !== undefined && parent.get(root) !== root) root = parent.get(root) as string;
    parent.set(keyword, root);
    return root;
  };
  for (const [pair, sites] of shared) {
    if (sites.size < 2) continue;
    const [a, b] = pair.split("\n") as [string, string];
    if (!parent.has(a)) parent.set(a, a);
    if (!parent.has(b)) parent.set(b, b);
    const rootA = find(a);
    const rootB = find(b);
    if (rootA !== rootB) parent.set(rootB, rootA);
  }
  const groups = new Map<string, string[]>();
  for (const keyword of parent.keys()) {
    const root = find(keyword);
    groups.set(root, [...(groups.get(root) ?? []), keyword]);
  }
  return [...groups.values()].filter((group) => group.length >= 2).map((group) => group.sort());
}

/**
 * Last month's places carried on: each keyword still found keeps its topic, and a page group whose placed keywords
 * mostly sit in one topic brings the rest of its keywords into it. What's left are the new page groups, and the
 * keywords for the AI to place.
 */
export function carryOn(keywords: readonly string[], clusters: readonly string[][], previous: ReadonlyMap<string, string>): { placed: Map<string, string>; fromPages: Set<string>; newClusters: string[][]; rest: string[] } {
  const present = new Set(keywords);
  const placed = new Map<string, string>();
  for (const [keyword, topic] of previous) if (present.has(keyword)) placed.set(keyword, topic);
  const fromPages = new Set<string>();
  const newClusters: string[][] = [];
  for (const cluster of clusters) {
    const counts = new Map<string, number>();
    for (const keyword of cluster) {
      const topic = placed.get(keyword);
      if (topic) counts.set(topic, (counts.get(topic) ?? 0) + 1);
    }
    const [top] = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    if (top) {
      for (const keyword of cluster) if (!placed.has(keyword)) { placed.set(keyword, top[0]); fromPages.add(keyword); }
    } else {
      newClusters.push([...cluster]);
      for (const keyword of cluster) fromPages.add(keyword);
    }
  }
  const inClusters = new Set(newClusters.flat());
  const rest = keywords.filter((keyword) => !placed.has(keyword) && !inClusters.has(keyword));
  return { placed, fromPages, newClusters, rest };
}

/**
 * The keywords to move so every spelling of one search sits in one topic: the topic holding most of its spellings,
 * on a tie the topic of the first spelling by name. A spelling left out (a brand search, or unrelated) stays out.
 * On Ronins' build of 7 December 2026, 18 of 633 searches spelled more ways than one were split between topics.
 */
export function oneTopicPerSearch(rows: readonly { keyword: string; volume: number; topicKey?: string }[]): Map<string, string> {
  const families = new Map<string, { keyword: string; topicKey: string }[]>();
  for (const row of rows) {
    if (!row.topicKey || !(row.volume > 0)) continue;
    const family = searchFamily(row.keyword, row.volume);
    families.set(family, [...(families.get(family) ?? []), { keyword: row.keyword, topicKey: row.topicKey }]);
  }
  const moves = new Map<string, string>();
  for (const members of families.values()) {
    const topics = new Map<string, number>();
    for (const member of members) topics.set(member.topicKey, (topics.get(member.topicKey) ?? 0) + 1);
    if (topics.size < 2) continue;
    const first = [...members].sort((a, b) => a.keyword.localeCompare(b.keyword))[0]?.topicKey;
    const [target] = [...topics].sort((a, b) => b[1] - a[1] || Number(b[0] === first) - Number(a[0] === first) || a[0].localeCompare(b[0]))[0] as [string, number];
    for (const member of members) if (member.topicKey !== target) moves.set(member.keyword, target);
  }
  return moves;
}

/** A key for a topic or group from its name, unique among those taken. */
export function keyFor(name: string, taken: Set<string>): string {
  const base = name.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "topic";
  let key = base;
  for (let n = 2; taken.has(key); n += 1) key = `${base}-${n}`;
  taken.add(key);
  return key;
}

// ---------------------------------------------------------------------------------------------------------------------
// What the AI is asked, and the checks on what it says.

export type Checked<T> = { value: T | null; faults: string[] };

const NAME_RULES = [
  "Name each topic in the words people search with, in British English, in sentence case, in at most five words, such as \"App development companies\" or \"AI consultancy\".",
  "Keep keywords together that differ only by place or wording: \"app developers london\" and \"app development company uk\" belong in one topic.",
  "Never name a topic after a website or a brand.",
].join("\n");

/** Ask the AI to name the new page groups, using last month's names where a group is the same topic. */
export function namePrompt(clusters: readonly string[][], known: readonly string[]): string {
  return [
    "Each group below is a set of Google searches that the same web pages rank for. Name the topic each group is about.",
    NAME_RULES,
    "Two groups about the same topic take the same name. Where a group is one of the topics already named below, use that name exactly.",
    known.length ? `Topics already named:\n${known.map((name) => `- ${name}`).join("\n")}` : "",
    `Groups:\n${clusters.map((cluster, at) => `${at + 1}: ${cluster.slice(0, 20).join("; ")}${cluster.length > 20 ? `; and ${cluster.length - 20} more` : ""}`).join("\n")}`,
    'Answer in JSON only: {"names":[{"group":1,"name":"App development companies"}]}, one entry for each group.',
  ].filter(Boolean).join("\n\n");
}

export function checkNames(answer: unknown, count: number): Checked<string[]> {
  const list = (answer as { names?: unknown })?.names;
  if (!Array.isArray(list)) return { value: null, faults: ["The answer has no names list."] };
  const names: (string | null)[] = Array.from({ length: count }, () => null);
  const faults: string[] = [];
  for (const entry of list as { group?: unknown; name?: unknown }[]) {
    const at = Number(entry?.group) - 1;
    const name = typeof entry?.name === "string" ? entry.name.trim() : "";
    if (!Number.isInteger(at) || at < 0 || at >= count) { faults.push(`Group ${String(entry?.group)} isn't one of the groups.`); continue; }
    if (!name || name.split(/\s+/).length > 6) { faults.push(`Group ${at + 1} needs a name of at most five words.`); continue; }
    names[at] = name;
  }
  names.forEach((name, at) => { if (name === null) faults.push(`Group ${at + 1} has no name.`); });
  return { value: names.map((name, at) => name ?? `Topic ${at + 1}`), faults };
}

export type TopicCard = { key: string; name: string; sample: readonly string[] };

/** Ask the AI to put each keyword into one of the topics, a new topic, or nowhere when it's unrelated to them all. */
export function placePrompt(topics: readonly TopicCard[], keywords: readonly string[], business: string): string {
  return [
    `The business: ${business || "not described"}.`,
    "Put each Google search below into the topic it belongs to. Use a topic's key. Where none fits, start a new topic, named by the rules below, and put every search that belongs to it there.",
    NAME_RULES,
    "A search for a person, a place to visit or anything else that would never lead to the business or to any topic here is unrelated.",
    `Topics (key: name, with a few of its searches):\n${topics.map((topic) => `${topic.key}: ${topic.name} (${topic.sample.slice(0, 4).join("; ")})`).join("\n")}`,
    `Searches:\n${keywords.join("\n")}`,
    'Answer in JSON only: {"placed":{"topic-key":["search","search"]},"new":[{"name":"...","searches":["..."]}],"unrelated":["..."]}. Every search appears once, word for word. Write the JSON on one line, with no spaces between its parts.',
  ].join("\n\n");
}

export type Placement = { placed: Map<string, string>; created: { name: string; searches: string[] }[]; unrelated: string[] };

export function checkPlacement(answer: unknown, keywords: readonly string[], topicKeys: ReadonlySet<string>): Checked<Placement> {
  const body = answer as { placed?: unknown; new?: unknown; unrelated?: unknown };
  if (!body || typeof body !== "object") return { value: null, faults: ["The answer isn't JSON."] };
  const asked = new Set(keywords);
  const seen = new Set<string>();
  const faults: string[] = [];
  const take = (search: unknown): string | null => {
    if (typeof search !== "string") return null;
    const word = search.trim().toLowerCase();
    if (!asked.has(word)) { faults.push(`"${search}" isn't one of the searches asked about.`); return null; }
    if (seen.has(word)) { faults.push(`"${search}" is answered twice.`); return null; }
    seen.add(word);
    return word;
  };
  const placed = new Map<string, string>();
  const lists = body.placed && typeof body.placed === "object" && !Array.isArray(body.placed) ? (body.placed as Record<string, unknown>) : {};
  for (const [rawKey, searches] of Object.entries(lists)) {
    const topic = rawKey.trim();
    if (!topicKeys.has(topic)) { faults.push(`"${topic}" isn't a topic key, so its ${Array.isArray(searches) ? searches.length : 0} searches weren't placed.`); continue; }
    for (const each of Array.isArray(searches) ? searches : []) {
      const search = take(each);
      if (search) placed.set(search, topic);
    }
  }
  const created: { name: string; searches: string[] }[] = [];
  for (const entry of Array.isArray(body.new) ? (body.new as { name?: unknown; searches?: unknown }[]) : []) {
    const name = typeof entry?.name === "string" ? entry.name.trim() : "";
    if (!name || name.split(/\s+/).length > 6) { faults.push("A new topic needs a name of at most five words."); continue; }
    const searches = (Array.isArray(entry?.searches) ? entry.searches : []).map(take).filter((search): search is string => search !== null);
    if (searches.length) created.push({ name, searches });
  }
  const unrelated = (Array.isArray(body.unrelated) ? body.unrelated : []).map(take).filter((search): search is string => search !== null);
  const missed = keywords.filter((keyword) => !seen.has(keyword));
  if (missed.length) faults.push(`${missed.length} searches have no answer: ${missed.slice(0, 10).join("; ")}.`);
  return { value: { placed, created, unrelated }, faults };
}

/** Ask the AI to put the topics into groups, such as Apps or AI, and say which are outside the business. */
export function groupPrompt(topics: readonly (TopicCard & { volume: number })[], business: string, known: readonly string[]): string {
  return [
    `The business: ${business || "not described"}.`,
    "Put these topics into groups a business owner would recognise, such as Apps, AI or Web design. Aim for 5 to 12 groups. Name each group in one or two words, in British English.",
    known.length ? `Groups used last month, kept where they still fit: ${known.join("; ")}.` : "",
    "Then list the topics outside the business: those its customers would never search on the way to buying from it, such as cheap flights for a software agency.",
    `Topics (key: name, searches a month, a few searches):\n${topics.map((topic) => `${topic.key}: ${topic.name}, ${topic.volume} (${topic.sample.slice(0, 3).join("; ")})`).join("\n")}`,
    'Answer in JSON only: {"groups":[{"name":"Apps","topics":["key"]}],"outside":["key"]}. Every topic sits in one group, even one outside the business.',
  ].filter(Boolean).join("\n\n");
}

export type Grouping = { groups: { name: string; topics: string[] }[]; outside: Set<string> };

export function checkGrouping(answer: unknown, topicKeys: readonly string[]): Checked<Grouping> {
  const body = answer as { groups?: unknown; outside?: unknown };
  if (!body || !Array.isArray(body.groups)) return { value: null, faults: ["The answer has no groups list."] };
  const known = new Set(topicKeys);
  const seen = new Set<string>();
  const faults: string[] = [];
  const groups: { name: string; topics: string[] }[] = [];
  for (const entry of body.groups as { name?: unknown; topics?: unknown }[]) {
    const name = typeof entry?.name === "string" ? entry.name.trim() : "";
    if (!name || name.split(/\s+/).length > 3) { faults.push("Each group needs a name of one or two words."); continue; }
    const topics: string[] = [];
    for (const key of Array.isArray(entry?.topics) ? entry.topics : []) {
      if (typeof key !== "string" || !known.has(key)) { faults.push(`"${String(key)}" isn't a topic key.`); continue; }
      if (seen.has(key)) { faults.push(`"${key}" is in two groups.`); continue; }
      seen.add(key);
      topics.push(key);
    }
    if (topics.length) groups.push({ name, topics });
  }
  const missed = topicKeys.filter((key) => !seen.has(key));
  if (missed.length) faults.push(`${missed.length} topics are in no group: ${missed.slice(0, 10).join("; ")}.`);
  const outside = new Set((Array.isArray(body.outside) ? body.outside : []).filter((key): key is string => typeof key === "string" && known.has(key)));
  return { value: { groups, outside }, faults };
}

/** Those asked again are told what broke a rule last time. */
export function askedAgain(prompt: string, faults: readonly string[]): string {
  return `${prompt}\n\nYour last answer broke these rules. Answer again, fixing each:\n${faults.slice(0, 30).map((fault) => `- ${fault}`).join("\n")}`;
}

// ---------------------------------------------------------------------------------------------------------------------
// Each website's figures in a topic.

export type SiteFigures = { ranked: number; top10: number; best: number | null; page: string | null; pages: number; traffic: number };

/**
 * A website's page as the counts take it: where its address lands, when Hakken read it and it sends people on
 * (`topicMap.landedAddressesInternal`), with one closing slash, so a page counts once (topical-authority-plan, "Old
 * addresses still rank"). `site` is the website's place in the build's list.
 */
export type PageOf = (site: number, page: string) => string;

/** A path with one closing slash, so "/a" and "/a/" are one page. The home page stays "/". */
export const onePage = (page: string): string => `${page.replace(/\/+$/, "")}/`;

const asWritten: PageOf = (_site, page) => onePage(page);

/** A page as the screens show it: where it lands when that's another page, else as Google shows it. */
export function shownPage(pageOf: PageOf, site: number, page: string): string {
  const landed = pageOf(site, page);
  return landed === onePage(page) ? page : landed;
}

export function figuresFor(keywords: readonly string[], rowsByKeyword: ReadonlyMap<string, readonly RankRow[]>, siteCount: number, pageOf: PageOf = asWritten): SiteFigures[] {
  return Array.from({ length: siteCount }, (_, site) => {
    let ranked = 0;
    let top10 = 0;
    let best: number | null = null;
    let traffic = 0;
    const pageCounts = new Map<string, number>();
    const shown = new Map<string, string>();
    for (const keyword of keywords) {
      const row = rowsByKeyword.get(keyword)?.find((entry) => entry.site === site);
      if (!row || row.position === null) continue;
      ranked += 1;
      if (row.position <= 10) top10 += 1;
      best = best === null ? row.position : Math.min(best, row.position);
      traffic += row.traffic;
      const page = pageOf(site, row.page);
      pageCounts.set(page, (pageCounts.get(page) ?? 0) + 1);
      if (!shown.has(page)) shown.set(page, shownPage(pageOf, site, row.page));
    }
    const [top] = [...pageCounts.entries()].sort((a, b) => b[1] - a[1]);
    return { ranked, top10, best, page: top ? (shown.get(top[0]) ?? top[0]) : null, pages: pageCounts.size, traffic: Math.round(traffic * 10) / 10 };
  });
}

// ── What the screens read beside each topic's figures ──────────────────────

/** A website's place for a keyword: the website by its place in the build's list (yours 0), and its page. */
export type KeywordPlace = { site: number; position: number; page: string };

/** Each website ranking for a keyword, best placed first. */
export function placesOf(keyword: string, rowsByKeyword: ReadonlyMap<string, readonly RankRow[]>): KeywordPlace[] {
  return (rowsByKeyword.get(keyword) ?? [])
    .filter((row) => row.position !== null)
    .map((row) => ({ site: row.site, position: row.position as number, page: row.page }))
    .sort((a, b) => a.position - b.position || a.site - b.site);
}

/** A website's oldest and newest check among the places the screens show, or null where it ranks for none. */
export type CheckDays = { from: string; to: string } | null;

/**
 * Each website's check days among some keywords' places, in the order of the build's websites (Anthony, 7 December
 * 2026, on Web design's page saying "Last checked 6 December" when most of its places were from 27 November and some
 * from 26 September). Since 8 December 2026 a build reads only each website's latest check (`latestKeywordCheck`), so
 * a website's days are that check's. A build made before then kept older places, which could span more than one.
 */
export function checkDaysOf(keywords: readonly string[], rowsByKeyword: ReadonlyMap<string, readonly RankRow[]>, siteCount: number): CheckDays[] {
  const days: CheckDays[] = Array.from({ length: siteCount }, () => null);
  for (const keyword of keywords) {
    for (const row of rowsByKeyword.get(keyword) ?? []) {
      if (row.position === null || !row.day || row.site >= siteCount) continue;
      const held = days[row.site];
      days[row.site] = held ? { from: row.day < held.from ? row.day : held.from, to: row.day > held.to ? row.day : held.to } : { from: row.day, to: row.day };
    }
  }
  return days;
}

/** Topics a topic is linked to on the map: the ones sharing the most ranking pages with it. */
export const LINKS_A_TOPIC = 3;

/**
 * The figures the Topics screens read beside each topic's own (the Topics canvas, 6 December 2026): the keywords
 * you're missing in each topic (ones a tracked website ranks for and you don't) and the searches they bring, each
 * search counted once however it's spelled (`searchFamilies.ts`), each topic's strongest links to other topics by the
 * ranking pages they share (home pages left out there, as a home page ranks in nearly every topic and would link
 * them all), and each website's ranking pages counted once in each group and in all. Pages are counted as each topic's
 * own are (`figuresFor`), by where they land, the home page with them, as on every Topics page (Anthony, 8 December
 * 2026: "home in", after the front's box said 67 and Your pages 66).
 */
export function screenFigures(args: {
  /** A topic outside the business still gets its own figures, but its pages count in no total. */
  topics: readonly { key: string; groupKey: string; keywords: readonly string[]; inBusiness?: boolean }[];
  rowsByKeyword: ReadonlyMap<string, readonly RankRow[]>;
  volumeOf: (keyword: string) => number;
  siteCount: number;
  pageOf?: PageOf;
}): {
  topics: Map<string, { missing: number; missingVolume: number; links: { key: string; shared: number }[] }>;
  groups: Map<string, number[]>;
  all: number[];
} {
  const pagesBySite = () => Array.from({ length: args.siteCount }, () => new Set<string>());
  const all = pagesBySite();
  const groups = new Map<string, Set<string>[]>();
  const topicsOfPage = new Map<string, string[]>();
  const topics = new Map<string, { missing: number; missingVolume: number; links: { key: string; shared: number }[] }>();
  const pageOf = args.pageOf ?? asWritten;
  for (const topic of args.topics) {
    const group = groups.get(topic.groupKey) ?? pagesBySite();
    groups.set(topic.groupKey, group);
    const linking = new Set<string>();
    const missed: { keyword: string; volume: number }[] = [];
    for (const keyword of topic.keywords) {
      const places = placesOf(keyword, args.rowsByKeyword).filter((place) => place.site < args.siteCount);
      // Missing: a tracked website ranks for it and you don't. A keyword nobody compared ranks for isn't missing.
      if (!places.some((place) => place.site === 0) && places.some((place) => place.site > 0)) missed.push({ keyword, volume: args.volumeOf(keyword) });
      for (const place of places) {
        const page = pageOf(place.site, place.page);
        // The home page counts as a page like any other, in each group and in all (Anthony, 8 December 2026: "home in").
        if (topic.inBusiness !== false) {
          all[place.site]?.add(page);
          group[place.site]?.add(page);
        }
        if (page !== "/") linking.add(`${place.site} ${page}`);
      }
    }
    for (const page of linking) topicsOfPage.set(page, [...(topicsOfPage.get(page) ?? []), topic.key]);
    topics.set(topic.key, { missing: missed.length, missingVolume: searchesOnce(missed), links: [] });
  }
  const shared = new Map<string, Map<string, number>>();
  for (const keys of topicsOfPage.values()) {
    for (const a of keys) {
      for (const b of keys) {
        if (a === b) continue;
        const with_ = shared.get(a) ?? new Map<string, number>();
        with_.set(b, (with_.get(b) ?? 0) + 1);
        shared.set(a, with_);
      }
    }
  }
  for (const [key, figures] of topics) {
    figures.links = [...(shared.get(key) ?? new Map<string, number>())]
      .map(([other, count]) => ({ key: other, shared: count }))
      .sort((a, b) => b.shared - a.shared || a.key.localeCompare(b.key))
      .slice(0, LINKS_A_TOPIC);
  }
  return {
    topics,
    groups: new Map([...groups].map(([key, sets]) => [key, sets.map((set) => set.size)])),
    all: all.map((set) => set.size),
  };
}
