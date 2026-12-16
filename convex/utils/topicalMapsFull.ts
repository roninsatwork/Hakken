import { NAME_MOST, WHY_READING_AGE, pageKeyOf, tidySearch, wordsOf, type MapKind } from "./topicalMaps";
import { readingAge } from "./writingRules";
import { DECISION_JUDGE_NAME } from "../aiModelService";

/**
 * The full map's rules, with no database (topical-maps-full-map-plan-2026-12-11.md, "How a map is made, searches first";
 * Anthony, 11 December 2026: "Searches first"). A key topic's map starts from the searches around it: seeds picked by code,
 * Visibility's ideas for them, cleaned here, grouped into pages by the Topical Authority specialist and checked here, then
 * held to Google's first page. The statuses, the links between pages and the plan by month are worked out here too.
 */

/**
 * Searches a key topic starts from, at most, and of those from its own words and Search Console's searches. Anthony, 11
 * December 2026, "Use both": the 15 the first measure started from, whose detail he liked ("i lvoe the level of detail its
 * eacegly what i wanted"), then Jev's sort, which found the Android page and the cost guide.
 */
export const SEEDS_MOST = 30;
export const WORD_SEEDS_MOST = 15;
/** A search made fewer times a month than this is left out (the plan's floor, 10 until Anthony says otherwise). */
export const SEARCH_FLOOR = 10;
/** Searches a key topic's specialist is handed at most (Anthony, 11 December 2026, "Use both": 500, up from 300). */
export const POOL_MOST = 500;
/**
 * Searches asked of Visibility for Google's first page in one step, a piece at a time. Each takes up to six reads, and a
 * step may make 4,096: Ronins' nine key topics put about 3,000 on one map, and asking them in one step stopped it
 * (12 December 2026). Changes nothing on the map.
 */
export const RESULTS_ASKED_AT_ONCE = 400;
/** Pages a key topic's full map holds at most, and groups. */
export const FULL_PAGES_MOST = 120;
export const GROUPS_MOST = 8;
const GROUP_NAME_MOST = 40;
/** Words a seed may have: a longer one finds few ideas. */
const SEED_WORDS_MOST = 5;
/** Searches named as examples when the specialist is sent back for searches it left off. */
const FAULT_EXAMPLES = 5;
/**
 * How a map's searches are chosen. 3: the key topic's own words and Search Console's searches, then Topics Compared's sort,
 * the website's own searches only (11 December 2026). A key topic on a map made another way is made again, never carried on.
 */
export const MAP_METHOD = 3;

export type PoolSearch = { search: string; volume: number | null };
export type LeftOut = { search: string; volume?: number; why: string };
/** A search Visibility gave as an idea, with the search it was an idea for (its seed). */
export type Idea = { search: string; volume: number | null; intent?: string | null; seed?: string };
/** A search Jev sorted into the key topic on Topics Compared that the website itself is found for, with its small topic. */
export type SortedSearch = { search: string; volume: number; small: string };

/** The business's own name in its searches: the first part of its address, "acme" for acme.co.uk. */
export const brandOf = (host: string) => host.toLowerCase().replace(/^www\./, "").split(".")[0] ?? "";

/** The parts of what a key topic covers, as seeds: "iPhone and Android apps" is "iphone apps" and "android apps". */
export function coverParts(covers: string): string[] {
  const parts = covers.split(/,|\band\b|&/i).map(tidySearch).filter((part) => part.length > 2);
  return parts.map((part, at) => {
    if (part.includes(" ")) return part;
    // One word takes the last word of the part after it where that part has more: "iPhone and Android apps".
    const next = parts[at + 1];
    if (!next?.includes(" ")) return part;
    const head = next.split(" ").pop() ?? "";
    return `${part.endsWith("s") && part.length > 3 ? part.slice(0, -1) : part} ${head}`;
  });
}

/**
 * The key topic's own words: its name and the parts of what it covers. Jev checks them like any other search (Anthony, 12
 * December 2026: "Check them"), as "Online shops, Shopify and WooCommerce" put "shopify", 201,000 a month of people looking
 * for Shopify itself, on Ronins' Shopify agency page.
 */
export function ownWords(topic: { name: string; covers: string }, brand: string): string[] {
  return [...new Set([topic.name, ...coverParts(topic.covers)].map(tidySearch).filter((word) => word && !(brand && word.includes(brand))))];
}

/**
 * A single name in what a key topic covers, such as "shopify" in "Online shops, Shopify and WooCommerce": where its searches
 * start, never a search on the map (Anthony, 12 December 2026: "I don't think shopify is a target phrase for us alone").
 * People typing a name on its own want the thing itself. Searches about it, such as "what is shopify", stay.
 */
export function bareNames(topic: { name: string; covers: string }): string[] {
  const name = tidySearch(topic.name);
  return [...new Set(coverParts(topic.covers).map(tidySearch).filter((part) => part && !part.includes(" ") && part !== name))];
}

/** Why a single name in what a key topic covers is left off its map. */
export const BARE_NAME = "It's a product's name on its own. People searching it want the product, not this business.";

/**
 * Up to 30 searches a key topic starts from (plan step 1). First, up to 15 from its own words: its name, the parts of what it
 * covers, then the website's own Search Console searches that name it, the most shown first. Then the searches Jev sorted into
 * it on Topics Compared that the website is found for itself: one from each small topic in turn, the small topic searched most
 * first, its most searched first. A search with the business's own name in it is never one: it finds the business, not the
 * topic.
 *
 * Mobile apps' first measure started from its own words alone: its map had the detail Anthony liked, Flutter, cross-platform
 * and sectors, but no Android page and no cost guide. Its second started from Jev's sort alone and had those, but lost the
 * detail. Anthony, 11 December 2026: "Use both".
 */
export function seedsFor(
  topic: { name: string; covers: string }, consoleSearches: ReadonlyArray<{ search: string; impressions: number }>, brand: string, sorted: readonly SortedSearch[] = [],
): string[] {
  const seeds = new Set<string>();
  const add = (search: string, most: number) => {
    const tidy = tidySearch(search);
    if (tidy && !(brand && tidy.includes(brand)) && seeds.size < most) seeds.add(tidy);
  };
  add(topic.name, WORD_SEEDS_MOST);
  for (const part of coverParts(topic.covers)) add(part, WORD_SEEDS_MOST);
  const nameWords = [...wordsOf(topic.name)];
  for (const row of [...consoleSearches].sort((a, b) => b.impressions - a.impressions)) {
    const words = wordsOf(row.search);
    if (row.search.split(" ").length <= SEED_WORDS_MOST && nameWords.length && nameWords.every((word) => words.has(word))) add(row.search, WORD_SEEDS_MOST);
  }
  const smalls = new Map<string, SortedSearch[]>();
  for (const row of sorted) smalls.set(row.small, [...(smalls.get(row.small) ?? []), row]);
  const total = (rows: readonly SortedSearch[]) => rows.reduce((sum, row) => sum + row.volume, 0);
  const queues = [...smalls.values()]
    .sort((a, b) => total(b) - total(a))
    .map((rows) => rows.filter((row) => row.search.split(" ").length <= SEED_WORDS_MOST).sort((a, b) => b.volume - a.volume || a.search.localeCompare(b.search)));
  for (let round = 0; seeds.size < SEEDS_MOST && queues.some((queue) => queue.length > round); round += 1) {
    for (const queue of queues) {
      const row = queue[round];
      if (row) add(row.search, SEEDS_MOST);
    }
  }
  return [...seeds];
}

/** Words that don't change what a search is for: "how to hide apps on iphone" and "how do you hide apps on iphone". */
const SMALL_WORDS = new Set(["a", "an", "the", "to", "of", "in", "on", "for", "how", "do", "does", "you", "i", "can", "my", "your", "is", "are", "with", "from"]);

/**
 * A search's words in any order, small words and each word's last "s" off. Two searches alike here, with one Google figure,
 * are one search written two ways: Google gives close variants one figure, and "android auto apps", "apps android auto" and
 * "auto android apps" each held 8,100 on Mobile apps' first measure (11 December 2026).
 */
const squashed = (search: string) => {
  // "agencies" is "agency": "graphic design agencies london" and "graphic design agency london" both hold 320 (12 December 2026).
  const one = (word: string) => (word.length > 4 && word.endsWith("ies") ? `${word.slice(0, -3)}y` : word.length > 3 && word.endsWith("s") ? word.slice(0, -1) : word);
  // A letter on its own says nothing: "logo design d" and "design logo s" are "logo design", all at 14,800 on Branding's ideas.
  // Only a letter typed alone: "h&m brand audit" is about H&M.
  const words = search.split(/\s+/).filter((word) => !/^[a-z]$/.test(word)).join(" ").split(/[^a-z0-9]+/).filter(Boolean).map(one);
  const kept = words.filter((word) => !SMALL_WORDS.has(word));
  return [...new Set(kept.length ? kept : words)].sort().join(" ");
};

/** Why a search Jev said no to is left out. */
export const JEV_NO = `${DECISION_JUDGE_NAME} says people searching it want something this business doesn't sell.`;

/**
 * A key topic's ideas cleaned in code (plan step 3), each search left out keeping its reason: the business's own name, a
 * search for one company's website, one made under the floor or with no figure, another way to write a search with the same
 * Google figure (the fault found on 8 December 2026), and one already on another key topic's map. The seeds stay, figure or
 * not: Visibility is asked for theirs.
 *
 * The specialist is handed a fair share from each seed in turn, each seed's most searched first, never the most searched
 * overall. On Mobile apps' first measure (11 December 2026) the key topic's name and the words it covers ("mobile apps",
 * "iphone apps", "android apps") gave 521 phone users' searches, such as "how to hide apps on iphone", and the agency seeds
 * 336. The most searched overall left 10 agency searches in the 300 and the map 6 pages.
 */
export function cleanIdeas(
  ideas: readonly Idea[],
  opts: { seeds: readonly string[]; floor: number; brand: string; taken: ReadonlyMap<string, string>; most: number; first?: readonly string[]; own?: readonly string[]; bare?: readonly string[]; unfit?: ReadonlySet<string> },
): { pool: PoolSearch[]; leftOut: LeftOut[] } {
  const best = new Map<string, Idea>();
  const seedsOf = new Map<string, Set<string>>();
  for (const seed of opts.seeds) best.set(tidySearch(seed), { search: tidySearch(seed), volume: null });
  for (const idea of ideas) {
    const search = tidySearch(idea.search);
    if (!search) continue;
    const held = best.get(search);
    if (!held || (idea.volume ?? -1) > (held.volume ?? -1)) best.set(search, { ...idea, search });
    if (idea.seed) seedsOf.set(search, (seedsOf.get(search) ?? new Set()).add(tidySearch(idea.seed)));
  }
  const seeds = new Set(opts.seeds.map(tidySearch));
  const first = new Set((opts.first ?? []).map(tidySearch));
  const own = new Set((opts.own ?? []).map(tidySearch));
  const bare = new Set((opts.bare ?? []).map(tidySearch));
  const leftOut: LeftOut[] = [];
  const out = (idea: Idea, why: string) => leftOut.push({ search: idea.search, ...(idea.volume !== null ? { volume: idea.volume } : {}), why });
  const kept: Idea[] = [];
  const written = new Map<string, Idea>();
  // The most searched first; of two with one figure, the one written plainly (no hyphens), then the shorter.
  const marks = (search: string) => search.replace(/[a-z0-9 ]/g, "").length;
  // A seed or a search the website is found for keeps its own wording: "graphic design agencies", a seed, was left out as
  // "agency graphic design" written another way (12 December 2026).
  const ours = (search: string) => (seeds.has(search) || first.has(search) ? 1 : 0);
  const ordered = [...best.values()].sort((a, b) => (b.volume ?? -1) - (a.volume ?? -1) || ours(b.search) - ours(a.search) || marks(a.search) - marks(b.search) || a.search.length - b.search.length || a.search.localeCompare(b.search));
  for (const idea of ordered) {
    const other = opts.taken.get(idea.search);
    if (other) { out(idea, `It's on the map for ${other}.`); continue; }
    if (opts.brand && idea.search.includes(opts.brand)) { out(idea, "It searches for this business by name."); continue; }
    if (bare.has(idea.search)) { out(idea, BARE_NAME); continue; }
    // The seeds stay whatever Visibility calls them: "mobile app developer near me", 480 a month, was called a search for one
    // company's website on Mobile apps' first full map (11 December 2026).
    if (!seeds.has(idea.search)) {
      if (idea.intent === "navigational" && !first.has(idea.search)) { out(idea, "It looks for one company's own website."); continue; }
      if (idea.volume === null) { out(idea, "Google holds no figure for it."); continue; }
      if (idea.volume < opts.floor) { out(idea, `Fewer than ${opts.floor} people search for it a month.`); continue; }
    }
    // Alike and with one figure: "hide apps iphone" and "iphone hide apps" at 4,400 are one search, beside "how hide apps on
    // iphone" at 8,100, which is another (11 December 2026).
    const key = `${squashed(idea.search)} ${idea.volume ?? "none"}`;
    const same = written.get(key);
    if (same && idea.volume !== null) { out(idea, `It's "${same.search}" written another way, with the same Google figure.`); continue; }
    if (!same) written.set(key, idea);
    // Jev's no, asked of every search left but those the website is found for and the seeds taken from them
    // (`searchesToCheck`). The key topic's own words are asked too.
    if (opts.unfit?.has(idea.search) && !first.has(idea.search) && (!seeds.has(idea.search) || own.has(idea.search))) { out(idea, JEV_NO); continue; }
    kept.push(idea);
  }
  // The searches the website is found for, sorted into this key topic by Jev, go in first, the most searched first.
  const chosen = new Set<Idea>();
  for (const idea of kept) if (first.has(idea.search) && chosen.size < opts.most) chosen.add(idea);
  // Then a queue for each seed, in the seeds' order, its own search first; a search from no seed goes in the last.
  const queues = new Map<string, Idea[]>([...[...seeds].map((seed): [string, Idea[]] => [seed, []]), ["", []]]);
  for (const idea of kept) {
    if (first.has(idea.search)) continue;
    if (seeds.has(idea.search)) { queues.get(idea.search)?.unshift(idea); continue; }
    const from = seedsOf.get(idea.search);
    queues.get([...seeds].find((seed) => from?.has(seed)) ?? "")?.push(idea);
  }
  for (let moved = true; moved && chosen.size < opts.most; ) {
    moved = false;
    for (const queue of queues.values()) {
      const next = queue.shift();
      if (!next) continue;
      chosen.add(next);
      moved = true;
      if (chosen.size >= opts.most) break;
    }
  }
  for (const idea of kept) {
    if (chosen.has(idea)) continue;
    out(idea, first.has(idea.search) ? `This key topic's ${opts.most} were filled by searches the website is found for.` : `This key topic's ${opts.most} were filled, a share from each search it started from.`);
  }
  return { pool: kept.filter((idea) => chosen.has(idea)).map((idea) => ({ search: idea.search, volume: idea.volume })), leftOut };
}

/**
 * The searches Jev is asked about before the specialist gets a key topic's: every one the code keeps but those the website is
 * found for and the seeds taken from them, which stay whatever it says (Anthony, 12 December 2026: "Yes, build it"). The key
 * topic's own words are asked too ("Check them", the same day).
 */
export function searchesToCheck(ideas: readonly Idea[], opts: Parameters<typeof cleanIdeas>[1]): string[] {
  const own = new Set((opts.own ?? []).map(tidySearch));
  const kept = new Set([...opts.seeds.map(tidySearch).filter((seed) => !own.has(seed)), ...(opts.first ?? []).map(tidySearch)]);
  return cleanIdeas(ideas, { ...opts, most: Number.POSITIVE_INFINITY, unfit: new Set() }).pool.map((row) => row.search).filter((search) => !kept.has(search));
}

export type FullPage = {
  key: string; name: string; kind: MapKind; group: string | null; side: "SELLS" | "AROUND";
  /** The page a guide or a case study sends readers to, by its key, or null for a page that sells. */
  feeds: string | null;
  parentKey: string | null; depth: number; searches: string[]; mainSearch: string | null; why: string; order: number;
};

export const GROUP_FORMAT = [
  "Answer with JSON only, in this shape:",
  '{"groups":["Platforms","Costs"],"pages":[{"name":"Mobile apps","kind":"SELLS","group":null,"feeds":null,"searches":["mobile app developers"],"why":"…"}],"leftOut":[{"search":"…","why":"…"}]}',
  `- groups: 2 to ${GROUPS_MOST} short names for the parts of this key topic, each under ${GROUP_NAME_MOST} characters, in words a client would use.`,
  "- The first page is the key topic's main page: kind SELLS, group null, feeds null. There's only one.",
  "- Then the pages that sell (kind SELLS), and the guides and case studies around them (kind GUIDE or CASE_STUDY). Every page but the main page has one of your groups.",
  "- feeds: for a guide or a case study, the name of the page that sells it sends readers to, or the main page's name. Null for a page that sells.",
  `- Each name under ${NAME_MOST} characters, in plain words a client would use. No two pages share a name.`,
  "- searches: every search you're given goes on exactly one page or in leftOut. Copy each search exactly as given. One page answers one need: searches whose readers want the same page go together.",
  "- A guide needs at least one search. A case study is always there: at least one, and its searches may be empty.",
  "- leftOut: a search that fits no page of this key topic, with why in a few plain words.",
  "- why: one or two short sentences a 12 year old could read, saying why the page belongs on the map. No dashes between ideas.",
  `- ${FULL_PAGES_MOST} pages at most.`,
].join("\n");

export type GroupAsk = {
  business: string; host: string; topic: { name: string; covers: string }; ownPages: readonly string[]; pool: readonly PoolSearch[];
  /** The business's own offices, by address, from the Local section's Google profiles: the only places a page may be for. */
  offices: readonly string[];
  /** The map as it stands, when it's sent back to be mended: each page with its kind, group and searches. */
  current?: readonly string[];
};

/** A map as the specialist reads it when it's sent back: "Shopify agency | SELLS | Platforms | feeds - | shopify agency, …". */
export const mapLines = (pages: ReadonlyArray<Pick<FullPage, "name" | "kind" | "group" | "searches"> & { feedsName: string | null }>) =>
  pages.map((page) => `${page.name} | ${page.kind} | ${page.group ?? "main page"} | sends readers to ${page.feedsName ?? "nobody"} | ${page.searches.join(", ")}`);

export function groupPrompt(ask: GroupAsk, faults: readonly string[] = []): string {
  return [
    `The business: ${ask.business}`,
    `Its website: ${ask.host}`,
    `Key topic: ${ask.topic.name}. It covers: ${ask.topic.covers}`,
    "",
    "Make the full topical map for this key topic on the business's own website, by the wiki's method, from the searches below: the main page, the pages that sell, and the guides and case studies that send readers to them. Group the searches into pages by what the person searching wants. No other website comes into it.",
    "",
    ask.ownPages.length ? `Pages the website has now that sell (address | title):\n${ask.ownPages.join("\n")}` : "The website's own pages aren't known.",
    "",
    // Anthony, 6 December 2026: "you cannot just make up cities without having offices there". Google calls pages for places
    // a business doesn't serve from doorway pages.
    ask.offices.length
      ? `The business's offices, from its Google profiles:\n${ask.offices.join("\n")}\nMake a page for a town, city or area only where the business has an office, and say so in its why. Google treats pages for places a business has no office in as doorway pages. Leave out searches for other places, with why.`
      : "The business's offices aren't known, so make no page for a town, city or area. Leave out searches for places, with why.",
    "",
    `The searches, with searches a month (none where Google's figure isn't held yet):\n${ask.pool.map((row) => `${row.search} (${row.volume ?? "none"})`).join("\n")}`,
    ...(ask.current?.length ? ["", "Your map as it stands (name | kind | group | where it sends readers | searches). Keep what's right and mend what the rules below say:", ...ask.current] : []),
    ...(faults.length ? ["", "Your last answer broke these rules. Answer again, keeping to every rule:", ...faults.map((fault) => `- ${fault}`)] : []),
  ].join("\n");
}

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const KINDS = new Set<MapKind>(["SELLS", "GUIDE", "CASE_STUDY"]);
const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/**
 * The specialist's grouping read as pages, and each rule it broke (plan step 4): every search placed once or left out with a
 * reason, names under 60 characters and no two alike, a guide only with searches, every page in one of the key topic's
 * groups, a guide sending readers to a page that sells, at least one case study, and words a 12 year old could read.
 * `unplaced` are the searches it neither placed nor left out.
 */
export function checkGrouping(answer: unknown, pool: readonly PoolSearch[], topicName: string): { pages: FullPage[]; leftOut: LeftOut[]; faults: string[]; unplaced: string[] } {
  const faults: string[] = [];
  const record = answer && typeof answer === "object" ? (answer as Record<string, unknown>) : {};
  const rawPages = listOf(record.pages);
  if (!rawPages.length) return { pages: [], leftOut: [], faults: ["The answer held no pages."], unplaced: pool.map((row) => row.search) };
  const volumeOf = new Map(pool.map((row) => [row.search, row.volume]));
  const groups = new Map<string, string>();
  for (const raw of listOf(record.groups)) {
    const name = text(raw).replace(/\s+/g, " ");
    if (!name) continue;
    if (name.length >= GROUP_NAME_MOST) { faults.push(`The group "${name}" is ${name.length} characters: a group's name is under ${GROUP_NAME_MOST}.`); continue; }
    if (groups.size >= GROUPS_MOST) { faults.push(`${topicName} has more than ${GROUPS_MOST} groups.`); break; }
    groups.set(name.toLowerCase(), name);
  }
  if (groups.size < 2) faults.push(`${topicName} needs 2 to ${GROUPS_MOST} groups.`);
  const placed = new Set<string>();
  const byKey = new Map<string, FullPage>();
  const feedsName = new Map<string, string>();
  const pages: FullPage[] = [];
  for (const [order, raw] of rawPages.slice(0, FULL_PAGES_MOST).entries()) {
    const row = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
    const name = text(row.name).replace(/\s+/g, " ");
    const kind = text(row.kind).toUpperCase() as MapKind;
    const why = text(row.why);
    if (!name) { faults.push(`Page ${order + 1} has no name.`); continue; }
    if (name.length >= NAME_MOST) { faults.push(`"${name}" is ${name.length} characters: a name is under ${NAME_MOST}.`); continue; }
    if (!KINDS.has(kind)) { faults.push(`"${name}" has no kind of SELLS, GUIDE or CASE_STUDY.`); continue; }
    const key = pageKeyOf(name);
    if (byKey.has(key)) { faults.push(`"${name}" is on the map twice.`); continue; }
    if (!why) { faults.push(`"${name}" says nothing in why.`); continue; }
    if (/[—–]/.test(why)) faults.push(`"${name}": its why has a dash between ideas.`);
    const age = readingAge(why);
    if (age !== null && age > WHY_READING_AGE) faults.push(`"${name}": its why reads at age ${age.toFixed(1)}, over ${WHY_READING_AGE}. Write it for a 12 year old.`);
    const searches: string[] = [];
    for (const one of listOf(row.searches)) {
      const search = tidySearch(text(one));
      if (!search) continue;
      if (!volumeOf.has(search)) { faults.push(`"${name}" has "${search}", which isn't one of the searches given.`); continue; }
      if (placed.has(search)) { faults.push(`"${search}" is on more than one page: it goes on one.`); continue; }
      placed.add(search);
      searches.push(search);
    }
    const isMain = pages.length === 0;
    if (kind === "GUIDE" && !searches.length) { faults.push(`"${name}" is a guide with no search: a guide is on the map only where people search for it.`); continue; }
    const groupName = text(row.group);
    const group = isMain ? null : (groups.get(groupName.toLowerCase()) ?? null);
    if (isMain && kind !== "SELLS") faults.push(`The first page, "${name}", isn't the main page: kind SELLS.`);
    if (!isMain && !group) faults.push(`"${name}" is in the group "${groupName || "none"}", which isn't one of the groups.`);
    const mainSearch = [...searches].sort((a, b) => (volumeOf.get(b) ?? -1) - (volumeOf.get(a) ?? -1))[0] ?? null;
    const page: FullPage = {
      key, name, kind: isMain ? "SELLS" : kind, group, side: isMain || kind === "SELLS" ? "SELLS" : "AROUND", feeds: null,
      parentKey: null, depth: 1, searches, mainSearch, why, order,
    };
    if (!isMain && kind !== "SELLS") feedsName.set(key, text(row.feeds));
    byKey.set(key, page);
    pages.push(page);
  }
  const main = pages[0];
  for (const page of pages.slice(1)) {
    if (page.kind === "SELLS") { page.parentKey = main.key; page.depth = 2; continue; }
    const target = byKey.get(pageKeyOf(feedsName.get(page.key) ?? ""));
    if (!target || target.kind !== "SELLS") faults.push(`"${page.name}" sends readers to "${feedsName.get(page.key) || "nothing"}", which isn't a page that sells on the map.`);
    const to = target?.kind === "SELLS" ? target : main;
    page.feeds = to.key;
    page.parentKey = to.key;
    page.depth = to.depth + 1;
  }
  if (main && !pages.some((page) => page.kind === "CASE_STUDY")) faults.push(`${topicName}'s map has no case study: there's always one.`);
  const leftOut: LeftOut[] = [];
  for (const raw of listOf(record.leftOut)) {
    const row = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
    const search = tidySearch(text(row.search));
    if (!volumeOf.has(search) || placed.has(search)) continue;
    const why = text(row.why) || "It fits no page of this key topic.";
    placed.add(search);
    const volume = volumeOf.get(search);
    leftOut.push({ search, ...(volume !== null && volume !== undefined ? { volume } : {}), why });
  }
  const unplaced = pool.map((row) => row.search).filter((search) => !placed.has(search));
  if (unplaced.length) faults.push(`${unplaced.length} searches are on no page and not in leftOut, such as ${unplaced.slice(0, FAULT_EXAMPLES).map((search) => `"${search}"`).join(", ")}. Every search goes on one page or in leftOut.`);
  return { pages, leftOut, faults, unplaced };
}

/**
 * The searches on a page that share none of Google's top 10 with any other search on it (plan step 6). Only a check: a page
 * with them is sent back to the specialist once. A search with no first page held isn't judged.
 */
export function unsharedSearches(pages: ReadonlyArray<Pick<FullPage, "name" | "searches">>, resultsOf: ReadonlyMap<string, ReadonlySet<string>>): { name: string; searches: string[] }[] {
  const found: { name: string; searches: string[] }[] = [];
  for (const page of pages) {
    const held = page.searches.filter((search) => resultsOf.has(search));
    if (held.length < 2) continue;
    const alone = held.filter((search) => {
      const mine = resultsOf.get(search)!;
      return !held.some((other) => other !== search && [...resultsOf.get(other)!].some((url) => mine.has(url)));
    });
    if (alone.length) found.push({ name: page.name, searches: alone });
  }
  return found;
}

/** A fault for each page whose searches share none of Google's top 10, as the specialist is told when it's sent back. */
export const unsharedFaults = (found: ReadonlyArray<{ name: string; searches: string[] }>) =>
  found.map((page) => `On "${page.name}", Google shows none of the same pages for ${page.searches.map((search) => `"${search}"`).join(", ")} as for its other searches. Move each to the page it fits, a new page, or leftOut.`);

/** An address without "www." and a last "/": what two addresses of one page share. */
export const bareAddress = (url: string) => {
  try {
    const at = new URL(url);
    return `${at.hostname.replace(/^www\./, "")}${at.pathname.replace(/\/+$/, "") || ""}`.toLowerCase();
  } catch {
    return url.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/+$/, "");
  }
};

/**
 * A page's status (plan step 8): to write where the website hasn't got it; you have it where Google shows that page on its
 * first page for its main search; to improve where you have it and Google doesn't. Google's first page is read where it's
 * held, and Search Console's place for the main search otherwise. A page with no main search, such as a case study, is had.
 */
export function statusOf(
  page: { mainSearch: string | null },
  had: { page: string | null; have: boolean },
  host: string,
  firstPage: ReadonlyArray<{ url?: string; domain: string }> | undefined,
  consolePlace: { page: string; position: number } | undefined,
): "HAVE" | "IMPROVE" | "WRITE" {
  if (!had.have || !had.page) return "WRITE";
  if (!page.mainSearch) return "HAVE";
  const mine = bareAddress(`https://${host}${had.page}`);
  if (firstPage) return firstPage.some((result) => result.url && bareAddress(result.url) === mine) ? "HAVE" : "IMPROVE";
  if (consolePlace) return consolePlace.page === had.page && consolePlace.position <= 10 ? "HAVE" : "IMPROVE";
  return "IMPROVE";
}

/** A page's address as links are matched: lower case, no last "/". The keys of a map of a page's links are these too. */
export const barePath = (path: string) => path.toLowerCase().replace(/\/+$/, "") || "/";

export type LinkPage = Pick<FullPage, "key" | "name" | "kind" | "group" | "feeds" | "depth" | "order"> & { searches: string[]; page: string | null; status: "HAVE" | "IMPROVE" | "WRITE" };
export type MapLink = { from: string; to: string; words: string; have: boolean; rule: "MAIN" | "FEEDS" | "SIBLING" | "COMPARE" | "WORK" };
/** Other guides in its group a guide links to, at most: every one in a group of up to 7, the nearest on the map past that. */
const SIBLINGS_MOST = 6;

/** The two pages a comparison compares, by its name: "Shopify vs WooCommerce". */
const sidesOfComparison = (name: string) => {
  const parts = name.split(/\s+(?:vs\.?|versus|or)\s+/i);
  return parts.length === 2 ? parts : null;
};

/**
 * The links a key topic's map needs (plan step 10), with the words to use and whether the website has each:
 * - a page that sells links to the main page, and the main page to it (MAIN);
 * - a guide or a case study links to the page it sends readers to, and that page back to it (FEEDS, or WORK for a case study);
 * - a guide links to the other guides in its group, up to 6, the nearest on the map (SIBLING);
 * - a comparison links to both pages it compares (COMPARE).
 * Link words come from the page linked to, its main search first, varied so no two links to it say the same. A link is had
 * where both pages are and the page it's from links to the other in its words, the menu left out.
 */
export function linksFor(pages: readonly LinkPage[], linksOnPage: ReadonlyMap<string, ReadonlySet<string>>): MapLink[] {
  const main = pages.find((page) => page.depth === 1);
  if (!main) return [];
  const byKey = new Map(pages.map((page) => [page.key, page]));
  const links: MapLink[] = [];
  const seen = new Set<string>();
  const add = (from: LinkPage, to: LinkPage, rule: MapLink["rule"]) => {
    const id = `${from.key}>${to.key}`;
    if (from.key === to.key || seen.has(id)) return;
    seen.add(id);
    const have = Boolean(from.page && to.page && from.status !== "WRITE" && to.status !== "WRITE" && linksOnPage.get(barePath(from.page))?.has(barePath(to.page)));
    links.push({ from: from.key, to: to.key, words: "", have, rule });
  };
  for (const page of pages) {
    if (page === main) continue;
    if (page.kind === "SELLS") { add(page, main, "MAIN"); add(main, page, "MAIN"); continue; }
    const to = page.feeds ? byKey.get(page.feeds) : undefined;
    if (to) { add(page, to, page.kind === "CASE_STUDY" ? "WORK" : "FEEDS"); add(to, page, page.kind === "CASE_STUDY" ? "WORK" : "FEEDS"); }
  }
  const guides = pages.filter((page) => page.kind === "GUIDE").sort((a, b) => a.order - b.order);
  for (const page of guides) {
    const group = guides.filter((other) => other.group === page.group && other !== page);
    const near = [...group].sort((a, b) => Math.abs(a.order - page.order) - Math.abs(b.order - page.order)).slice(0, SIBLINGS_MOST);
    for (const other of near) add(page, other, "SIBLING");
  }
  for (const page of pages) {
    const sides = sidesOfComparison(page.name);
    if (!sides) continue;
    for (const side of sides) {
      const words = wordsOf(side);
      const match = pages.filter((other) => other !== page && !sidesOfComparison(other.name) && [...words].every((word) => wordsOf(other.name).has(word)))
        .sort((a, b) => (a.kind === "SELLS" ? 0 : 1) - (b.kind === "SELLS" ? 0 : 1) || a.name.length - b.name.length)[0];
      if (match) add(page, match, "COMPARE");
    }
  }
  // The words: the page linked to's searches, its main search first, then its name, a different one for each link to it.
  const used = new Map<string, number>();
  for (const link of links) {
    const to = byKey.get(link.to)!;
    const choices = [...to.searches, to.name.toLowerCase()];
    const at = used.get(link.to) ?? 0;
    used.set(link.to, at + 1);
    link.words = choices[at % choices.length]!;
  }
  return links;
}

/** The pages a month to start with, and the choices a person has (agreed on the canvas, 11 December 2026). */
export const PACE_START = 6;
export const PACES = [2, 4, 6, 8] as const;
/** A page that sells counts half as much again as a guide in the plan's order. */
const SELLS_WEIGHT = 1.5;

/** The month after another, "2026-12" to "2027-01". */
export const nextMonth = (month: string, by = 1) => {
  const [year, at] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year!, at! - 1 + by, 1));
  return date.toISOString().slice(0, 7);
};

/** A case study counts as half the page it backs up (the canvas's plan, 11 December 2026). */
const CASE_WEIGHT = 0.5;

export type PlanPage = { key: string; kind: MapKind; status: "HAVE" | "IMPROVE" | "WRITE"; volume: number | null; /** For a case study: the searches a month of the page it backs up. */ backs?: number | null };

/**
 * The plan by month (plan step 11), for the whole website: pages to improve first, as they're nearest Google's first page,
 * the most searched first; then pages to write, by searches a month, with a page that sells counting half as much again
 * and a case study half the page it backs up. `pace` pages a month, from the month after the map's (`start`). A page you
 * have isn't in the plan.
 */
export function planOf(pages: readonly PlanPage[], pace: number, start: string): Map<string, string> {
  const score = (page: PlanPage) => (page.kind === "CASE_STUDY" ? (page.backs ?? 0) * CASE_WEIGHT : (page.volume ?? 0) * (page.kind === "SELLS" ? SELLS_WEIGHT : 1));
  const improve = pages.filter((page) => page.status === "IMPROVE").sort((a, b) => (b.volume ?? 0) - (a.volume ?? 0));
  const write = pages.filter((page) => page.status === "WRITE").sort((a, b) => score(b) - score(a));
  const months = new Map<string, string>();
  const each = Math.max(1, Math.round(pace));
  [...improve, ...write].forEach((page, at) => months.set(page.key, nextMonth(start, 1 + Math.floor(at / each))));
  return months;
}

/**
 * A page's place on Google: Search Console's average place for its searches where Google shows that page, weighted by
 * searches a month (a search with no figure counts as 1), to one decimal. Null with no page, or where Google shows it for none.
 */
export function placeOf(page: string | null | undefined, searches: ReadonlyArray<{ volume?: number | null; place?: number | null; page?: string | null }>): number | null {
  if (!page) return null;
  const mine = searches.filter((each) => typeof each.place === "number" && each.page && barePath(each.page) === barePath(page));
  if (!mine.length) return null;
  const weight = (each: (typeof mine)[number]) => Math.max(1, each.volume ?? 0);
  const total = mine.reduce((sum, each) => sum + weight(each), 0);
  return Math.round((mine.reduce((sum, each) => sum + (each.place as number) * weight(each), 0) / total) * 10) / 10;
}

/** A map's pages as the plan reads them, keyed by `id`: each case study with the searches a month of the page it backs up. */
export function plannedPages(pages: ReadonlyArray<{ id: string; groupKey: string; key: string; kind: MapKind; status: "HAVE" | "IMPROVE" | "WRITE"; volume: number | null; feeds: string | null }>): PlanPage[] {
  const volumeOf = new Map(pages.map((page) => [`${page.groupKey}/${page.key}`, page.volume]));
  return pages.map((page) => ({ key: page.id, kind: page.kind, status: page.status, volume: page.volume, ...(page.feeds ? { backs: volumeOf.get(`${page.groupKey}/${page.feeds}`) ?? null } : {}) }));
}

/**
 * How much of a set of searches the website covers (plan step 12): the share of their searches a month where Google shows
 * the website on its first page, counting only searches whose first page is held. Null where none is.
 */
export function coverOf(searches: ReadonlyArray<{ search: string; volume?: number }>, shown: (search: string) => boolean | undefined): { share: number; searches: number; volume: number } | null {
  let checked = 0;
  let volume = 0;
  let covered = 0;
  for (const row of searches) {
    const on = shown(row.search);
    if (on === undefined) continue;
    checked += 1;
    const weight = Math.max(row.volume ?? 0, 0);
    volume += weight;
    if (on) covered += weight;
  }
  if (!checked) return null;
  return { share: volume ? covered / volume : 0, searches: checked, volume };
}
