import { v, type Infer } from "convex/values";
import { classifyProviderError } from "../aiProviderRetryService";
import { fillFacts, type Fact } from "./insightFacts";
import { typedNumbers } from "./insightEditor";
import { readingAge, writingFaults } from "./writingRules";
import { searchesOnce } from "./searchFamilies";

/**
 * The Topical Authority specialist (topical-authority-agent-2026-12-06.md; Anthony, 2026-12-06: "its obvious that you
 * dont understand topical authority and we need to train a special topical authority agent"). Kept free of Convex
 * functions, so the run and the tests share one copy: what it reads from the Reading room, the topic's figures it is handed,
 * the three answers it gives (the topic's map, its advice, then each page's brief) and the checks each answer must pass.
 */

/** The Reading room's topic whose articles teach it, ours and the web's: added in Admin → Knowledge. */
export const TOPICAL_AUTHORITY_TOPIC = "TOPICAL_AUTHORITY";

/** Hakken's reading age (AGENTS.md): every paragraph the specialist writes is measured against it. */
export const MOST_AGE = 12;

// ── What it reads from the Reading room ─────────────────────────────────────

/**
 * The most of one article it reads, and of all of them together: about 25 long articles. The run's log names any
 * article cut short or left out, newest kept first, so a limit is never hidden (Anthony, 2026-12-06: "so I can keep
 * adding to it").
 */
export const ARTICLE_CHARS = 40_000;
export const KNOWLEDGE_CHARS = 150_000;

/** One article from the Reading room's Topical Authority topic, as the specialist reads it. */
export type TopicArticle = { title: string; from: string; url?: string; text: string; chars: number };

/** The articles that fit, each cut to `ARTICLE_CHARS`, and the titles cut short or left out. */
export function fitArticles(articles: readonly TopicArticle[], most = KNOWLEDGE_CHARS): { read: TopicArticle[]; cut: string[]; left: string[] } {
  const read: TopicArticle[] = [];
  const cut: string[] = [];
  const left: string[] = [];
  let used = 0;
  for (const article of articles) {
    if (used + article.text.length > most) {
      left.push(article.title);
      continue;
    }
    used += article.text.length;
    read.push(article);
    if (article.chars > article.text.length) cut.push(article.title);
  }
  return { read, cut, left };
}

/** A line that starts what follows an article on its page: related posts, sharing, sign-ups, the author's box. */
const TAIL = /^(?:#{1,6}\s*)?(?:\*\*)?\s*(?:related (?:content|posts|articles)|keep learning|you might also like|more from|share(?: this)?\b|subscribe\b|newsletter|get my .{0,40} by email|let.s talk|about the author|post by\b|leave a (?:comment|reply))/i;

const plain = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/**
 * An article's own words, as kept in Knowledge: from its title's heading (else its first heading) to the line that
 * starts what follows it on the page. Firecrawl keeps the whole page, and the Ahrefs article's copy began with 536 lines
 * of its cookie banner (6 December 2026). Words pasted by hand, with no headings, are read whole.
 */
export function articleText(title: string, body: string): string {
  const lines = body.split("\n");
  const wanted = plain(title);
  let start = lines.findIndex((line) => /^#{1,2}\s/.test(line) && plain(line.replace(/^#+/, "")) === wanted);
  if (start < 0) start = lines.findIndex((line) => /^#\s/.test(line));
  if (start < 0) start = 0;
  let end = lines.length;
  for (let at = start + 1; at < lines.length; at += 1) {
    if (TAIL.test(lines[at].trim())) {
      end = at;
      break;
    }
  }
  return lines.slice(start, end).join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

// ── The topic's figures it is handed ───────────────────────────────────────

export const topicKeywordValidator = v.object({
  search: v.string(),
  /** Searches a month, from the monthly collection; null where it isn't known. */
  volume: v.union(v.number(), v.null()),
  /** Hakken's reading of what the person searching wants. */
  intent: v.union(v.literal("BUYING"), v.literal("RESEARCHING"), v.literal("UNJUDGED")),
  /** The website's own place and page, from Visibility's monthly collection; null where it doesn't rank. */
  you: v.union(v.null(), v.object({ place: v.number(), page: v.string() })),
  /** Each tracked website that ranks for it, with its place and page. */
  sites: v.array(v.object({ host: v.string(), place: v.number(), page: v.string() })),
  /** Search Console's average place over its span, how often it was shown and the page it showed most. */
  sc: v.union(v.null(), v.object({ shown: v.number(), position: v.number(), page: v.string() })),
  /** Two of the website's pages Search Console shows for it, when they share it. */
  shared: v.optional(v.union(v.null(), v.object({ top: v.string(), next: v.string() }))),
});

export const topicFactsValidator = v.object({
  /** The website the advice is for. */
  host: v.string(),
  /** The topic's name, as the Topics report shows it. */
  topic: v.string(),
  /** The company's tracked websites. */
  tracked: v.array(v.string()),
  /** The day of Visibility's monthly collection the places are from. */
  rankedOn: v.string(),
  /** The span Search Console's figures cover. */
  searchConsole: v.object({ from: v.string(), to: v.string() }),
  /** The day of the site audit the pages are from. */
  crawledOn: v.string(),
  keywords: v.array(topicKeywordValidator),
  /** The website's pages in the topic, from the site audit. */
  pages: v.array(v.object({ page: v.string(), words: v.number(), depth: v.union(v.number(), v.null()), linksIn: v.number() })),
  /**
   * Every other page in the site audit, by address: so a page the website has is never planned as a new one. The first
   * monthly maps planned a website's /web-application-development/ as new when the website has it (6 December 2026).
   */
  otherPages: v.optional(v.array(v.string())),
});

export type TopicKeyword = Infer<typeof topicKeywordValidator>;
export type TopicFacts = Infer<typeof topicFactsValidator>;

const COUNT = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });

/** A keyword's id in the prompts: k1, k2 and so on, in the order the facts hold them. */
export const keywordId = (at: number) => `k${at + 1}`;

/** A page's address with one closing slash, so "/a" and "/a/" are one page. */
export const samePage = (page: string) => `${page.replace(/\/+$/, "")}/`;

/** Search Console has the website 4th to 15th for it, on average: the quickest to lift. */
export const isNear = (row: TopicKeyword) => !!row.sc && row.sc.position >= 4 && row.sc.position <= 15;

/** Every page of the website the facts name: the site audit's, and any that ranks or is shown for a keyword. */
export function yourPages(facts: TopicFacts): Set<string> {
  const pages = new Set(facts.pages.map((page) => samePage(page.page)));
  for (const row of facts.keywords) {
    if (row.you) pages.add(samePage(row.you.page));
    if (row.sc) pages.add(samePage(row.sc.page));
  }
  return pages;
}

/** Every page the website has, in the topic or not: what a page of its own may be, and a new page never is. */
export function sitePages(facts: TopicFacts): Set<string> {
  return new Set([...yourPages(facts), ...(facts.otherPages ?? []).map(samePage)]);
}

/** Each keyword as one line the specialist reads: every keyword, or only those given by their place in the list. */
export function keywordLines(facts: TopicFacts, only?: readonly number[]): string {
  return (only ?? facts.keywords.map((_, at) => at)).map((at) => {
    const row = facts.keywords[at];
    const parts = [
      keywordId(at),
      `"${row.search}"`,
      row.volume === null ? "searches unknown" : `${COUNT.format(row.volume)} searches a month`,
      row.intent === "BUYING" ? "buying" : row.intent === "RESEARCHING" ? "researching" : "intent not judged",
      row.you ? `you ${row.you.place} with ${samePage(row.you.page)}` : "you not ranked",
      row.sc ? `Search Console ${row.sc.position.toFixed(1)} with ${samePage(row.sc.page)}, shown ${COUNT.format(row.sc.shown)} times` : "",
      row.shared ? `two of your pages share it, ${samePage(row.shared.top)} and ${samePage(row.shared.next)}` : "",
      ...facts.tracked.map((host) => {
        const site = row.sites.find((entry) => entry.host === host);
        return site ? `${host} ${site.place} with ${site.page}` : `${host} not ranked`;
      }),
    ];
    return parts.filter(Boolean).join(" | ");
  }).join("\n");
}

/**
 * A page's address as it is named: the website's own with one closing slash, so "/a" and "/a/" are one page, and a
 * tracked website's as that website has it. Adding a slash to chilliapple.co.uk's "/mobile-app-development-agency" named
 * an address it doesn't have, and the first run's advice copied it (6 December 2026).
 */
const named = (facts: TopicFacts, host: string, page: string) => (host === facts.host ? samePage(page) : page);

/** A website's pages in the topic: how many of its keywords each ranks for, is first for and is in the top 3 for. */
export function pagesOf(facts: TopicFacts, host: string): Array<{ page: string; ranked: number; first: number; top3: number }> {
  const counts = new Map<string, { page: string; ranked: number; first: number; top3: number }>();
  for (const row of facts.keywords) {
    const at = host === facts.host ? row.you : row.sites.find((site) => site.host === host) ?? null;
    if (!at) continue;
    const key = samePage(at.page);
    const entry = counts.get(key) ?? { page: named(facts, host, at.page), ranked: 0, first: 0, top3: 0 };
    entry.ranked += 1;
    if (at.place === 1) entry.first += 1;
    if (at.place <= 3) entry.top3 += 1;
    counts.set(key, entry);
  }
  return [...counts.values()].sort((a, b) => b.ranked - a.ranked || b.first - a.first);
}

/** The website's pages, each with the site audit's figures and what it ranks for, as one line each. */
export function yourPageLines(facts: TopicFacts): string {
  const ranked = new Map(pagesOf(facts, facts.host).map((entry) => [entry.page, entry]));
  const shown = new Map<string, number>();
  for (const row of facts.keywords) if (row.sc) shown.set(samePage(row.sc.page), (shown.get(samePage(row.sc.page)) ?? 0) + 1);
  const audit = new Map(facts.pages.map((page) => [samePage(page.page), page]));
  return [...yourPages(facts)].map((page) => {
    const crawl = audit.get(page);
    const own = ranked.get(page);
    return [
      page,
      crawl ? `${COUNT.format(crawl.words)} words, ${crawl.depth === null ? "not reached from the home page" : `${crawl.depth} clicks from the home page`}, ${COUNT.format(crawl.linksIn)} links in` : "not in the site audit",
      own ? `ranks for ${own.ranked} of the topic's keywords, first for ${own.first}, top 3 for ${own.top3}` : "ranks for none of the topic's keywords",
      `Search Console shows it most for ${shown.get(page) ?? 0} of them`,
    ].join(" | ");
  }).join("\n");
}

/** Each tracked website's strongest pages in the topic, as one line each. */
export function trackedPageLines(facts: TopicFacts, most = 6): string {
  return facts.tracked.flatMap((host) => pagesOf(facts, host).slice(0, most).map((entry) => `${host}${entry.page} | ranks for ${entry.ranked}, first for ${entry.first}, top 3 for ${entry.top3}`)).join("\n");
}

// ── The first answer: the topic's map ──────────────────────────────────────

export const PAGE_KINDS = ["MAIN", "OWN", "NEW", "JOIN", "LEAVE"] as const;
export type PageKind = (typeof PAGE_KINDS)[number];

export const MAP_FORMAT = [
  "First, map the topic. Reply with only JSON: {\"main\": the main page's address, \"subtopics\": [ ... ]}. Each subtopic:",
  "{\"id\": \"s1\", \"s2\" and so on,",
  " \"name\": its name in the words people search with, at most 6 words,",
  " \"wants\": what the person searching wants, at most 12 words,",
  " \"keywords\": the ids of its keywords, such as [\"k1\", \"k7\"],",
  " \"page\": {\"kind\": \"MAIN\", \"path\": the main page's address} or {\"kind\": \"OWN\", \"path\": a page of the website's from its list} or {\"kind\": \"NEW\", \"path\": a new address} or {\"kind\": \"JOIN\", \"joins\": the id of the subtopic whose page answers it too} or {\"kind\": \"LEAVE\"},",
  " \"why\": one sentence on why that page, naming the tracked website's page it is set against where one ranks}.",
  "Every keyword id goes in exactly one subtopic. Exactly one subtopic is MAIN. A page of the website is the page of one subtopic at most: a subtopic it should answer too JOINs that subtopic.",
  "A new address is lower case words joined by hyphens between slashes, beneath the page it belongs to where that helps, and is never the address of a page the website has. LEAVE is for keywords the business shouldn't chase: off the subject, or a city where it has no office.",
].join("\n");

export type Subtopic = { id: string; name: string; wants: string; keywords: number[]; page: { kind: PageKind; path?: string; joins?: string }; why: string };
export type TopicMap = { main: string; subtopics: Subtopic[] };

const NEW_ADDRESS = /^\/[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*\/$/;
const text = (value: unknown, most: number) => (typeof value === "string" ? value.trim().slice(0, most) : "");

/** Subtopics one topic's map holds at most: a map has about a dozen, and every screen reads up to this many. */
export const MOST_SUBTOPICS = 40;

/**
 * The map read and checked: every keyword placed once, one main page, a page of the website's used once, a new address
 * well made and new, and a JOIN that leads to a page. Faults are said so the specialist can be asked again with them.
 */
export function checkMap(answer: unknown, facts: TopicFacts): { map: TopicMap | null; faults: string[] } {
  const faults: string[] = [];
  const raw = answer as { main?: unknown; subtopics?: unknown } | null;
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.subtopics) || raw.subtopics.length === 0) return { map: null, faults: ["The answer has no subtopics."] };
  if (raw.subtopics.length > MOST_SUBTOPICS) return { map: null, faults: [`The answer has ${raw.subtopics.length} subtopics: write ${MOST_SUBTOPICS} at most, joining the smallest.`] };
  const yours = sitePages(facts);
  const main = typeof raw.main === "string" ? samePage(raw.main.trim()) : "";
  const placed = new Map<number, string>();
  const subtopics: Subtopic[] = [];
  const ids = new Set<string>();
  for (const item of raw.subtopics as Array<Record<string, unknown>>) {
    const id = text(item?.id, 12);
    if (!/^s\d+$/.test(id) || ids.has(id)) {
      faults.push(`A subtopic's id "${id}" is missing, not like "s1" or used twice.`);
      continue;
    }
    ids.add(id);
    const name = text(item.name, 80);
    if (!name) faults.push(`${id} has no name.`);
    const keywords: number[] = [];
    for (const key of Array.isArray(item.keywords) ? item.keywords : []) {
      const at = typeof key === "string" && /^k\d+$/.test(key) ? Number(key.slice(1)) - 1 : -1;
      if (at < 0 || at >= facts.keywords.length) {
        faults.push(`${id} names a keyword id that isn't in the list: ${String(key)}.`);
        continue;
      }
      if (placed.has(at)) {
        faults.push(`${keywordId(at)} is in both ${placed.get(at)} and ${id}: put it in one.`);
        continue;
      }
      placed.set(at, id);
      keywords.push(at);
    }
    if (keywords.length === 0) faults.push(`${id} has no keywords.`);
    const page = (item.page ?? {}) as { kind?: unknown; path?: unknown; joins?: unknown };
    const kind = PAGE_KINDS.find((known) => known === page.kind);
    if (!kind) {
      faults.push(`${id}'s page kind isn't one of ${PAGE_KINDS.join(", ")}.`);
      continue;
    }
    const path = typeof page.path === "string" ? samePage(page.path.trim()) : undefined;
    const joins = typeof page.joins === "string" ? page.joins.trim() : undefined;
    subtopics.push({ id, name, wants: text(item.wants, 120), keywords, page: { kind, ...(path ? { path } : {}), ...(joins ? { joins } : {}) }, why: text(item.why, 400) });
  }
  const missing = facts.keywords.map((_, at) => at).filter((at) => !placed.has(at));
  if (missing.length > 0) faults.push(`These keyword ids are in no subtopic: ${missing.slice(0, 60).map(keywordId).join(", ")}${missing.length > 60 ? ` and ${missing.length - 60} more` : ""}.`);
  const mains = subtopics.filter((sub) => sub.page.kind === "MAIN");
  if (mains.length !== 1) faults.push(`Exactly one subtopic must be MAIN, and ${mains.length} are.`);
  if (mains[0] && mains[0].page.path !== main) faults.push(`The MAIN subtopic's address must be the main page, ${main || "which is missing"}.`);
  const used = new Map<string, string>();
  for (const sub of subtopics) {
    const { kind, path, joins } = sub.page;
    if (kind === "MAIN" || kind === "OWN" || kind === "NEW") {
      if (!path) {
        faults.push(`${sub.id} needs its page's address.`);
        continue;
      }
      if (used.has(path)) faults.push(`${path} is the page of both ${used.get(path)} and ${sub.id}: one JOINs the other.`);
      used.set(path, sub.id);
      if (kind === "OWN" && !yours.has(path)) faults.push(`${sub.id}'s page ${path} isn't on the website's list: use NEW for a page it doesn't have.`);
      if (kind === "NEW" && yours.has(path)) faults.push(`${sub.id}'s new address ${path} is a page the website already has: use OWN.`);
      if ((kind === "NEW" || (kind === "MAIN" && !yours.has(path))) && !NEW_ADDRESS.test(path)) faults.push(`${sub.id}'s new address ${path} must be lower case words joined by hyphens between slashes.`);
    }
    if (kind === "JOIN") {
      const host = subtopics.find((other) => other.id === joins);
      if (!host || host.id === sub.id || !["MAIN", "OWN", "NEW"].includes(host.page.kind)) faults.push(`${sub.id} JOINs "${joins ?? ""}", which isn't a subtopic with a page of its own.`);
    }
    if (!sub.why) faults.push(`${sub.id} has no reason.`);
  }
  return { map: faults.length === 0 || subtopics.length > 0 ? { main, subtopics } : null, faults };
}

/** The subtopic code makes for keywords the specialist didn't place: left out, and given no brief. */
export const NOT_PLACED = "Not placed";

/**
 * The best map the specialist gave, made whole where code can: a keyword it left out joins a subtopic named for it,
 * left out, so every keyword is still counted. Null when the map is broken in a way code can't mend.
 */
export function settleMap(map: TopicMap | null, faults: readonly string[], facts: TopicFacts): { map: TopicMap; mended: number } | null {
  if (!map) return null;
  const mendable = faults.every((fault) => fault.startsWith("These keyword ids are in no subtopic") || / is in both /.test(fault) || / names a keyword id that isn't in the list/.test(fault));
  if (!mendable) return null;
  const placed = new Set(map.subtopics.flatMap((sub) => sub.keywords));
  const left = facts.keywords.map((_, at) => at).filter((at) => !placed.has(at));
  if (left.length > facts.keywords.length / 10) return null;
  if (left.length === 0) return { map, mended: 0 };
  const id = `s${map.subtopics.length + 1}`;
  return { map: { ...map, subtopics: [...map.subtopics, { id, name: NOT_PLACED, wants: "", keywords: left, page: { kind: "LEAVE" }, why: "The specialist didn't place these keywords." }] }, mended: left.length };
}

// ── What code works out from the map ───────────────────────────────────────

export type Priority = "HIGH" | "MEDIUM" | "LOW";

/** High from 2,000 missed searches a month, Medium from 500 (the Topics canvas's plan). */
export const priorityOf = (missed: number): Priority => (missed >= 2000 ? "HIGH" : missed >= 500 ? "MEDIUM" : "LOW");

export type PageRow = {
  id: string;
  path: string;
  kind: "MAIN" | "OWN" | "NEW";
  /** The subtopic whose page it is first, then those that join it. */
  subtopics: string[];
  keywords: number[];
  priority: Priority;
  /** The tracked website's page that ranks for the most of its keywords. */
  theirs: { host: string; page: string } | null;
};

/** Each page the map names, with the subtopics it answers, the tracked website's page to set it against, and its order. */
export function pageRows(map: TopicMap, facts: TopicFacts): PageRow[] {
  const rows: PageRow[] = [];
  for (const sub of map.subtopics) {
    if (sub.page.kind !== "MAIN" && sub.page.kind !== "OWN" && sub.page.kind !== "NEW") continue;
    const joined = map.subtopics.filter((other) => other.page.kind === "JOIN" && other.page.joins === sub.id);
    const keywords = [...sub.keywords, ...joined.flatMap((other) => other.keywords)];
    rows.push({ id: "", path: sub.page.path as string, kind: sub.page.kind, subtopics: [sub.id, ...joined.map((other) => other.id)], keywords, priority: priorityOf(missedOf(keywords, facts)), theirs: theirPage(keywords, facts) });
  }
  const order: Record<Priority, number> = { HIGH: 0, MEDIUM: 1, LOW: 2 };
  rows.sort((a, b) => order[a.priority] - order[b.priority] || missedOf(b.keywords, facts) - missedOf(a.keywords, facts));
  return rows.map((row, at) => ({ ...row, id: `p${at + 1}` }));
}

/** Searches a month on the keywords the website doesn't rank for, each search counted once however it's spelled. */
/**
 * A keyword the website is missing: a tracked website ranks for it and the website doesn't, as every Topics screen
 * counts Missing (`utils/topicMap.ts`, `screenFigures`). A keyword no tracked website ranks for isn't missing (8 December
 * 2026: the advice said 536 missing where the screens said 415).
 */
export const isMissing = (row: TopicFacts["keywords"][number]) => !row.you && row.sites.length > 0;

/** Searches a month on the keywords the website is missing, each search counted once. */
export const missedOf = (keywords: readonly number[], facts: TopicFacts) => searchesOnce(keywords.filter((at) => isMissing(facts.keywords[at])).map((at) => ({ keyword: facts.keywords[at].search, volume: facts.keywords[at].volume })));

/** The tracked website's page that ranks for the most of these keywords, ties to the one first for more. */
export function theirPage(keywords: readonly number[], facts: TopicFacts): { host: string; page: string } | null {
  const counts = new Map<string, { host: string; page: string; ranked: number; first: number }>();
  for (const at of keywords) {
    for (const site of facts.keywords[at].sites) {
      const key = `${site.host}|${samePage(site.page)}`;
      const entry = counts.get(key) ?? { host: site.host, page: site.page, ranked: 0, first: 0 };
      entry.ranked += 1;
      if (site.place === 1) entry.first += 1;
      counts.set(key, entry);
    }
  }
  const best = [...counts.values()].sort((a, b) => b.ranked - a.ranked || b.first - a.first)[0];
  return best ? { host: best.host, page: best.page } : null;
}

/**
 * The tracked website's page that is first for the most of these keywords, or null where none is first. It can be
 * another page than the one that ranks for the most: chilliapple.co.uk's agency page was first for 45 of the main page's
 * keywords to pixelfield.co.uk's 33, and the first run called it "also" (6 December 2026).
 */
export function firstPage(keywords: readonly number[], facts: TopicFacts): { host: string; page: string; first: number } | null {
  const counts = new Map<string, { host: string; page: string; first: number }>();
  for (const at of keywords) {
    for (const site of facts.keywords[at].sites) {
      if (site.place !== 1) continue;
      const key = `${site.host}|${samePage(site.page)}`;
      const entry = counts.get(key) ?? { host: site.host, page: site.page, first: 0 };
      entry.first += 1;
      counts.set(key, entry);
    }
  }
  return [...counts.values()].sort((a, b) => b.first - a.first)[0] ?? null;
}

const fact = (key: string, value: number, label: string, source: Fact["source"] = "market", unit: Fact["unit"] = "count"): Fact => ({ key, value, unit, source, label });

/**
 * Every figure the advice may name, each by its key: the topic's, each website's, each page's and each subtopic's.
 * Worked out by code from the facts and the map, so a figure in the advice is always one Hakken holds.
 */
export function adviceFacts(map: TopicMap, rows: readonly PageRow[], facts: TopicFacts): Fact[] {
  const out: Fact[] = [];
  const all = facts.keywords.map((_, at) => at);
  // Each search counted once, however many ways it's spelled among the keywords (`searchFamilies.ts`).
  const volume = (keywords: readonly number[]) => searchesOnce(keywords.map((at) => ({ keyword: facts.keywords[at].search, volume: facts.keywords[at].volume })));
  out.push(fact("topic.keywords", all.length, `keywords in ${facts.topic}`), fact("topic.searches", volume(all), `searches a month on ${facts.topic}'s keywords`));
  for (const host of [facts.host, ...facts.tracked]) {
    const key = host === facts.host ? "you" : host;
    const places = facts.keywords.map((row) => (host === facts.host ? row.you : row.sites.find((site) => site.host === host) ?? null)).filter((at) => at !== null);
    out.push(
      fact(`${key}.ranked`, places.length, `of ${facts.topic}'s keywords ${host} ranks for`),
      fact(`${key}.first`, places.filter((at) => at.place === 1).length, `of them ${host} is first for`),
      fact(`${key}.top3`, places.filter((at) => at.place <= 3).length, `of them ${host} is in the top 3 for`),
    );
    const top = pagesOf(facts, host)[0];
    if (top && host !== facts.host) out.push(fact(`${key}.top.ranked`, top.ranked, `of the topic's keywords ${host}${top.page} ranks for`), fact(`${key}.top.first`, top.first, `of them ${host}${top.page} is first for`));
  }
  const missing = all.filter((at) => isMissing(facts.keywords[at]));
  out.push(fact("you.missing", missing.length, `of the topic's keywords a tracked website ranks for and ${facts.host} doesn't`), fact("you.missed", missedOf(all, facts), "searches a month on them"));
  out.push(fact("you.near", all.filter((at) => isNear(facts.keywords[at])).length, "of the topic's keywords Search Console has the website 4th to 15th for", "searchConsole"));
  const audit = new Map(facts.pages.map((page) => [samePage(page.page), page]));
  for (const row of rows) {
    const keywords = row.keywords;
    const yours = keywords.filter((at) => facts.keywords[at].you);
    const onPage = keywords.filter((at) => facts.keywords[at].you && samePage(facts.keywords[at].you?.page ?? "") === row.path);
    const seen = keywords.filter((at) => isNear(facts.keywords[at]) && samePage(facts.keywords[at].sc?.page ?? "") === row.path);
    out.push(
      fact(`${row.id}.keywords`, keywords.length, `keywords ${row.path} is for`),
      fact(`${row.id}.searches`, volume(keywords), `searches a month on ${row.path}'s keywords`),
      fact(`${row.id}.you`, yours.length, `of ${row.path}'s keywords any page of ${facts.host} ranks for`),
      fact(`${row.id}.page`, onPage.length, `of ${row.path}'s keywords ${row.path} itself ranks for`),
      fact(`${row.id}.top3`, yours.filter((at) => (facts.keywords[at].you?.place ?? 99) <= 3).length, `of ${row.path}'s keywords the website is in the top 3 for`),
      fact(`${row.id}.missing`, keywords.filter((at) => isMissing(facts.keywords[at])).length, `of ${row.path}'s keywords a tracked website ranks for and the website doesn't`),
      fact(`${row.id}.missed`, missedOf(keywords, facts), `searches a month on those keywords`),
      fact(`${row.id}.near`, keywords.filter((at) => isNear(facts.keywords[at])).length, `of ${row.path}'s keywords Search Console has the website 4th to 15th for`, "searchConsole"),
      fact(`${row.id}.seen`, seen.length, `of ${row.path}'s keywords Search Console has ${row.path} itself 4th to 15th for`, "searchConsole"),
    );
    const crawl = audit.get(row.path);
    if (crawl) {
      out.push(fact(`${row.id}.words`, crawl.words, `words on ${row.path} in the site audit`, "crawl"), fact(`${row.id}.linksIn`, crawl.linksIn, `links to ${row.path} from the website's other pages`, "crawl"));
      if (crawl.depth !== null) out.push(fact(`${row.id}.depth`, crawl.depth, `clicks from the home page to ${row.path}`, "crawl"));
    }
    const leader = firstPage(keywords, facts);
    if (leader && !(row.theirs && leader.host === row.theirs.host && samePage(leader.page) === samePage(row.theirs.page))) {
      out.push(fact(`${row.id}.leader.first`, leader.first, `of ${row.path}'s keywords ${leader.host}${leader.page} is first for, more than any other tracked website's page`));
    }
    if (row.theirs) {
      const theirs = keywords.map((at) => facts.keywords[at].sites.find((site) => site.host === row.theirs?.host && samePage(site.page) === samePage(row.theirs.page)) ?? null);
      const both = keywords.filter((at, index) => theirs[index] && facts.keywords[at].you);
      const name = `${row.theirs.host}${row.theirs.page}`;
      out.push(
        fact(`${row.id}.theirs.ranked`, theirs.filter(Boolean).length, `of ${row.path}'s keywords ${name} ranks for`),
        fact(`${row.id}.theirs.first`, theirs.filter((site) => site?.place === 1).length, `of them ${name} is first for`),
        fact(`${row.id}.both`, both.length, `of ${row.path}'s keywords both ${name} and the website rank for`),
        fact(`${row.id}.above`, keywords.filter((at, index) => (theirs[index]?.place ?? 999) < (facts.keywords[at].you?.place ?? 0)).length, `of those ${name} is above the website for`),
      );
    }
  }
  for (const sub of map.subtopics) {
    out.push(
      fact(`${sub.id}.keywords`, sub.keywords.length, `keywords in the subtopic ${sub.name}`),
      fact(`${sub.id}.searches`, volume(sub.keywords), `searches a month on ${sub.name}'s keywords`),
      fact(`${sub.id}.missing`, sub.keywords.filter((at) => isMissing(facts.keywords[at])).length, `of ${sub.name}'s keywords a tracked website ranks for and the website doesn't`),
      fact(`${sub.id}.missed`, missedOf(sub.keywords, facts), `searches a month on those keywords`),
    );
  }
  return out;
}

/** The map, the pages and the figures as the specialist reads them for the advice. */
export function mapLines(map: TopicMap, rows: readonly PageRow[], facts: TopicFacts): string {
  const subs = new Map(map.subtopics.map((sub) => [sub.id, sub]));
  const searches = (keywords: readonly number[]) => keywords.map((at) => `${keywordId(at)} "${facts.keywords[at].search}"`).join(", ");
  const pages = rows.map((row) => [
    `${row.id} ${row.path} | ${row.kind === "MAIN" ? "the main page" : row.kind === "OWN" ? "a page the website has" : "a new page"} | ${row.priority.toLowerCase()} priority`,
    `  set against: ${row.theirs ? `${row.theirs.host}${row.theirs.page}, the tracked website's page that ranks for the most of them` : "no tracked website ranks for these"}`,
    ...(() => {
      const leader = firstPage(row.keywords, facts);
      return leader ? [`  first for the most of them: ${leader.host}${leader.page}`] : [];
    })(),
    ...row.subtopics.map((id) => {
      const sub = subs.get(id) as Subtopic;
      return `  ${id} ${sub.name} (${sub.page.kind === "JOIN" ? "joins this page" : "its own"}) | wants: ${sub.wants} | why: ${sub.why} | keywords: ${searches(sub.keywords)}`;
    }),
  ].join("\n"));
  const left = map.subtopics.filter((sub) => sub.page.kind === "LEAVE").map((sub) => `${sub.id} ${sub.name} | why: ${sub.why} | keywords: ${searches(sub.keywords)}`);
  return [`The main page: ${map.main}`, "The pages, most at stake first:", ...pages, ...(left.length ? ["Left out:", ...left] : [])].join("\n");
}

// ── The second answer: the advice ──────────────────────────────────────────

/** How every paragraph the specialist writes is written, in the advice and in each page's brief. */
const WRITING_RULES = [
  "Every paragraph is 4 to 6 sentences at a reading age of 12 or under: short sentences and plain words.",
  "Name figures only by their keys in double square brackets, such as [[p1.missing]]: never type a number. Places on Google are said in words, such as \"4th to 15th\" or \"the top 3\". Name a page by its address and a keyword in quotation marks as people search it.",
  "No dashes between ideas, no colon joining two ideas, no semicolons and no comma before the \"and\" that ends a list.",
  // The first run's loose lines (6 December 2026): "wins 19 of these keywords" where the page ranked for 19 and was first
  // for 2, "ranks for 0 of them" and "all 24 of the 24", and "grow from 102 toward 144 and 163" with no website named.
  "Say a page ranks for a keyword, never that it wins it, unless it is first. Where a figure is 0, say none or no instead of naming it, and never write \"all 3 of the 3\". Name the website or page every figure belongs to.",
  // The fresh reader's faults in the first run (6 December 2026): "It covers 148 keywords" of a page that ranked for 16,
  // "also wins many national searches on its main page" of the page first for the most, "has city pages for them" where
  // one city showed a Leeds page, "this space is open to win" when only the tracked websites' places are known, guides
  // called 1 click from the home page with the service pages, and brand searches to watch that Hakken doesn't hold here.
  "A page's keywords are the ones it is for: say \"is for\", and say \"covers\" or \"ranks for\" only of keywords it ranks for. Call a tracked website's page by its address, never its main page. Where a tracked page is first for the most, say so before any page that only ranks for more.",
  "Say only what the facts and the keyword lines show. Where one keyword or page differs from the rest, say so rather than speak of them all. You know only the tracked websites' places, so never say what other websites do. Advise watching only what these facts measure.",
  // The advice of 8 December 2026 said pixelfield.co.uk "make separate city pages for places like Manchester", where it
  // had no Manchester page and its other city addresses all sent people on to its London page.
  "Say a website has a page only when its address is in the facts or the keyword lines, and name it by that address. Never say a website has pages for places or kinds of things unless each one is listed.",
  "Use one name for each thing: \"your website\", \"the main page\", \"tracked websites\". Search Console's place is an average, so say \"4th to 15th on average\". Call a page a child page only when its address sits beneath the main page's. Don't say the same figure twice in one paragraph.",
];

export const ADVICE_FORMAT = [
  "Then write the advice. Reply with only JSON: {\"stand\": [ ... ], \"steps\": [ ... ], \"pages\": [ ... ]}.",
  "\"stand\": one or two paragraphs on where the website stands in the topic against its tracked websites.",
  "\"steps\": What to do, in the order to do it, 5 to 12 steps. Each step: {\"title\": at most 10 words saying what to do and where, \"page\": the id of the page it is about (\"p1\") or null, \"paragraphs\": 2 to 4 paragraphs}. One step for each page that needs work, the most at stake first. Then one for what to leave out, if anything is left out. Then one for the links between the pages. Then one for how to tell it is working.",
  "\"pages\": one for each page: {\"page\": \"p1\", \"target\": the id of the keyword the page is built round, from that page's keywords, \"why\": one sentence on what the page must do}.",
  "Each step says what to change, on which page, and against which tracked website's page.",
  ...WRITING_RULES,
].join("\n");

export type AdviceStep = { title: string; page: string | null; paragraphs: string[] };
export type Advice = { stand: string[]; steps: AdviceStep[]; pages: Array<{ page: string; path: string; target: string; why: string }> };

/** Places on Google said as words, which name a band, never a figure the writer made up. */
const PLACE_WORDS = /\b(?:the\s+)?top\s+(?:3|10)\b|\b\d{1,2}(?:st|nd|rd|th)\b/gi;

/** A sentence count, as the canvas's paragraphs were measured. */
export const sentences = (paragraph: string) => paragraph.trim().split(/(?<=[.?!])\s+/).filter(Boolean).length;

/**
 * A line with its names taken out: a page's address ("/blog/10-tips/") and a keyword quoted as people search it ("app
 * developers 2026"). Their digits are part of the name, never a figure the writer typed.
 */
export function withoutNames(line: string, searches: ReadonlySet<string>): string {
  return line
    .replace(/"([^"]*)"|\u201c([^\u201d]*)\u201d/g, (whole, plainQuote: string | undefined, curly: string | undefined) => (searches.has((plainQuote ?? curly ?? "").toLowerCase().trim()) ? " " : whole))
    .replace(/\S*\/\S*/g, " ")
    .replace(PLACE_WORDS, " ");
}

/** One written line's faults: a figure typed or not held, a writing rule broken, too hard to read. */
export function lineFaults(where: string, line: string, facts: ReadonlyMap<string, Fact>, paragraph: boolean, searches: ReadonlySet<string> = new Set()): string[] {
  const faults: string[] = [];
  const typed = typedNumbers(withoutNames(line, searches));
  const words = line.trim().split(/\s+/).length;
  if (typed.length > 0) faults.push(`${where} types ${typed.join(", ")}: name each figure by its key.`);
  const filled = fillFacts(line, facts);
  if (filled.missing.length > 0) faults.push(`${where} names figures that aren't held: ${filled.missing.join(", ")}.`);
  for (const fault of writingFaults(filled.text)) if (fault.rule !== "reading-age") faults.push(`${where}: ${fault.fix}`);
  if (/;/.test(filled.text)) faults.push(`${where} has a semicolon: make it two sentences.`);
  if (paragraph) {
    const count = sentences(filled.text);
    if (count < 4 || count > 6) faults.push(`${where} has ${count} sentences: write 4 to 6.`);
  }
  // A page's "why" is read too: six of the first run's eight read over 14, unmeasured. The checks measure a line of 8 words
  // or more (scripts/reading-age.mjs), as here.
  if (paragraph || words >= 8) {
    const age = readingAge(filled.text);
    if (age !== null && age > MOST_AGE) faults.push(`${where} reads at age ${age.toFixed(1)}: make it 12 or under with shorter sentences and plainer words.`);
  }
  return faults;
}

type LineCheck = (where: string, line: string, paragraph: boolean) => string[];

/** Every address a line names: a path such as "/web-design-london/", on its own or after a website such as pixelfield.co.uk. */
export function namedAddresses(line: string): Array<{ host: string | null; path: string }> {
  const out: Array<{ host: string | null; path: string }> = [];
  for (const match of line.matchAll(/(?:^|[\s(\["'\u201c\u2018])((?:[a-z0-9-]+\.)+[a-z]{2,})?(\/[^\s"'\u201d\u2019),;\]]*)/gi)) {
    const path = (match[2] as string).replace(/[.:!?]+$/, "");
    if (path === "/" || /[a-z]/i.test(path)) out.push({ host: match[1]?.toLowerCase().replace(/^www\./, "") ?? null, path });
  }
  return out;
}

/** The addresses the facts hold, by website: the advice and the briefs may name only these, and new pages the map plans. */
export function heldAddresses(facts: TopicFacts, planned: readonly string[] = []): (host: string | null, path: string) => boolean {
  const own = facts.host.toLowerCase().replace(/^www\./, "");
  const held = new Set<string>();
  const add = (host: string, path: string) => held.add(`${host.toLowerCase().replace(/^www\./, "")}|${samePage(path)}`);
  for (const path of [...planned, ...facts.pages.map((page) => page.page), ...(facts.otherPages ?? [])]) add(own, path);
  for (const row of facts.keywords) {
    if (row.you) add(own, row.you.page);
    for (const site of row.sites) add(site.host, site.page);
    if (row.sc?.page) add(own, row.sc.page);
  }
  // A home page is always there. A path named alone is the website's own, or any tracked website's that the facts hold.
  return (host, path) => samePage(path) === "/" || (host ? held.has(`${host}|${samePage(path)}`) : [...held].some((key) => key.endsWith(`|${samePage(path)}`)));
}

/** A line's faults for an address the facts don't hold. */
function addressFaults(where: string, line: string, isHeld: (host: string | null, path: string) => boolean): string[] {
  const unknown = namedAddresses(line).filter((address) => !isHeld(address.host, address.path)).map((address) => `${address.host ?? ""}${address.path}`);
  return unknown.length ? [`${where} names ${[...new Set(unknown)].join(", ")}, which isn't in the facts: name only pages the facts list.`] : [];
}

/** One step of what to do read and checked: a title of at most 10 words and 2 to 4 paragraphs, each figure filled in. */
function readStep(item: Record<string, unknown> | undefined, where: string, lineFaultsOf: LineCheck, fill: (line: string) => string): BriefStep & { faults: string[] } {
  const faults: string[] = [];
  const title = text(item?.title, 160);
  if (!title) faults.push(`${where} has no title.`);
  else {
    if (title.split(/\s+/).length > 10) faults.push(`${where}'s title has more than 10 words.`);
    faults.push(...lineFaultsOf(`${where}'s title`, title, false));
  }
  const paragraphs = (Array.isArray(item?.paragraphs) ? item.paragraphs : []).map((line) => text(line, 2000)).filter(Boolean);
  if (paragraphs.length < 2 || paragraphs.length > 4) faults.push(`${where} has ${paragraphs.length} paragraphs: write 2 to 4.`);
  paragraphs.forEach((line, index) => faults.push(...lineFaultsOf(`${where}, paragraph ${index + 1}`, line, true)));
  return { title: fill(title), paragraphs: paragraphs.map(fill), faults };
}

/**
 * The advice read and checked, every figure filled in from its key: the faults are said so the specialist can be
 * asked again with them, and the advice is kept with its keys showing wherever a figure isn't held.
 */
export function checkAdvice(answer: unknown, rows: readonly PageRow[], facts: TopicFacts, held: ReadonlyMap<string, Fact>): { advice: Advice | null; faults: string[] } {
  const raw = answer as { stand?: unknown; steps?: unknown; pages?: unknown } | null;
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.steps)) return { advice: null, faults: ["The answer has no steps."] };
  const faults: string[] = [];
  const fill = (line: string) => fillFacts(line, held).text;
  const searches = new Set(facts.keywords.map((row) => row.search.toLowerCase().trim()));
  const isHeld = heldAddresses(facts, rows.map((row) => row.path));
  const lineFaultsOf: LineCheck = (where, line, paragraph) => [...lineFaults(where, line, held, paragraph, searches), ...addressFaults(where, line, isHeld)];
  const stand = (Array.isArray(raw.stand) ? raw.stand : []).map((line) => text(line, 2000)).filter(Boolean);
  if (stand.length < 1 || stand.length > 2) faults.push(`"stand" has ${stand.length} paragraphs: write 1 or 2.`);
  stand.forEach((line, at) => faults.push(...lineFaultsOf(`Where you stand, paragraph ${at + 1}`, line, true)));
  const ids = new Set(rows.map((row) => row.id));
  const steps: AdviceStep[] = [];
  const items = raw.steps as Array<Record<string, unknown>>;
  if (items.length < 5 || items.length > 12) faults.push(`There are ${items.length} steps: write 5 to 12.`);
  items.forEach((item, at) => {
    const where = `Step ${at + 1}`;
    const step = readStep(item, where, lineFaultsOf, fill);
    faults.push(...step.faults);
    const page = typeof item?.page === "string" && ids.has(item.page) ? item.page : null;
    if (typeof item?.page === "string" && !ids.has(item.page)) faults.push(`${where} is about a page id that isn't held: ${item.page}.`);
    steps.push({ title: step.title, page, paragraphs: step.paragraphs });
  });
  for (const row of rows) if (row.kind !== "MAIN" && !steps.some((step) => step.page === row.id)) faults.push(`No step is about ${row.id} ${row.path}.`);
  const pages: Advice["pages"] = [];
  for (const row of rows) {
    const item = (Array.isArray(raw.pages) ? raw.pages : []).find((entry: Record<string, unknown>) => entry?.page === row.id) as Record<string, unknown> | undefined;
    const target = typeof item?.target === "string" && /^k\d+$/.test(item.target) ? Number(item.target.slice(1)) - 1 : -1;
    if (!item) faults.push(`"pages" has nothing for ${row.id}.`);
    else if (!row.keywords.includes(target)) faults.push(`${row.id}'s target must be one of its own keywords' ids.`);
    const why = text(item?.why, 400);
    if (item && why) faults.push(...lineFaultsOf(`${row.id}'s why`, why, false));
    pages.push({ page: row.id, path: row.path, target: target >= 0 && target < facts.keywords.length ? facts.keywords[target].search : "", why: fill(why) });
  }
  return { advice: { stand: stand.map(fill), steps, pages }, faults };
}

// ── The third answer: each page's brief ────────────────────────────────────

// Anthony, 6 December 2026, on the briefs' What to do: "the paragraphs are still not there … when i have asked for that
// many times", then "its a standard component we can re-use we need to fix it across everything". Every page of the plan
// and every subtopic left out gets its own steps, each opening to 2 to 4 paragraphs, written by the specialist.
export const BRIEF_FORMAT = [
  "Last, write each page's brief: what to do on that page, step by step, for someone who has never done it. Reply with only JSON: {\"briefs\": [{\"for\": the brief's id, such as \"p1\" or \"s9\", \"steps\": [ ... ]}]}, one for each brief asked for.",
  "Each brief has 4 to 6 steps, in the order to do them. Each step: {\"title\": at most 10 words saying what to do, \"paragraphs\": 2 to 4 paragraphs}. Each paragraph says what to do, where on the page, why it helps and how to do it well, with this page's own keywords, figures and pages.",
  "A new page's brief starts with whether to make it at all, which is only if the business offers what it is about. A page the website has starts with what the page is for and what it needs.",
  "Then cover what applies to the page. That is the keyword to build it round and where it goes (the title, the main heading and the first lines), the keywords to add grouped by what the person searching wants, and the keywords Search Console has it 4th to 15th for on average. Then the proof only the business can give (its own work, clients and results), the links between it, the main page and the plan's other pages, and what to learn from the tracked website's page set against it without copying it. Last, how to tell it is working from Visibility's monthly check and Search Console.",
  "A subtopic left out gets a brief too. It says why the subtopic has no page for now, what would make a page right and what to do meanwhile. A city page is right only where the business has an office or clients in that city. Google's spam rules count pages made only to catch each city's searches as doorway pages.",
  "Agree with the topic's advice about the page. Build the page round the target keyword the advice gave it, and never round another. Add to the advice and never go against it. Each step gives something no other step in the brief gives.",
  // The first briefs (6 December 2026): four built their page round another keyword than the plan's target, and one said
  // "none of the tracked websites has a dedicated page for DIY app software", where only the pages that rank are known.
  // The fresh reader's untrue lines in the first briefs: "shows its iPhone and iOS work" and "explains its process" of
  // tracked pages nobody has read, and "that shows Google wants a page of its own" from one tracked website's page.
  "You know only the pages each website ranks with. Never say what pages a website has or hasn't got beyond those, and never what a page says, shows or looks like. Never say what Google wants from what one website's page does.",
  ...WRITING_RULES,
].join("\n");

export type BriefStep = { title: string; paragraphs: string[] };
/** A brief for a page of the plan ("p1") or for a subtopic left out ("s9"). */
export type Brief = { for: string; path: string | null; steps: BriefStep[] };
export type BriefFor = { id: string; kind: "MAIN" | "OWN" | "NEW" | "LEAVE"; path: string | null; keywords: number[]; subtopics: string[] };

/** What gets a brief: each page of the plan, most at stake first, then each subtopic left out but the keywords code placed. */
export function briefsFor(map: TopicMap, rows: readonly PageRow[]): BriefFor[] {
  return [
    ...rows.map((row): BriefFor => ({ id: row.id, kind: row.kind, path: row.path, keywords: row.keywords, subtopics: row.subtopics })),
    ...map.subtopics.filter((sub) => sub.page.kind === "LEAVE" && sub.name !== NOT_PLACED).map((sub): BriefFor => ({ id: sub.id, kind: "LEAVE", path: null, keywords: sub.keywords, subtopics: [sub.id] })),
  ];
}

/** Each keyword's searches a month, as a figure a brief may name: [[k12.searches]]. */
export function briefFacts(facts: TopicFacts): Fact[] {
  return facts.keywords.flatMap((row, at) => (row.volume === null ? [] : [fact(`${keywordId(at)}.searches`, row.volume, `searches a month on "${row.search}"`)]));
}

const KIND_WORDS = { MAIN: "the main page", OWN: "a page the website has", NEW: "a new page" } as const;

/** The prompt for some of the briefs: the plan, the figures every brief may name, then each brief's page in full. */
export function briefPrompt(map: TopicMap, rows: readonly PageRow[], advice: Advice, facts: TopicFacts, held: readonly Fact[], wanted: readonly BriefFor[]): string {
  const subs = new Map(map.subtopics.map((sub) => [sub.id, sub]));
  const audit = new Map(facts.pages.map((page) => [samePage(page.page), page]));
  const factLine = (entry: Fact) => `[[${entry.key}]] = ${COUNT.format(entry.value)}: ${entry.label}`;
  const blocks = wanted.map((want) => {
    const row = rows.find((entry) => entry.id === want.id);
    const planned = advice.pages.find((entry) => entry.page === want.id);
    const parts = want.subtopics.map((id) => subs.get(id)).filter((sub): sub is Subtopic => !!sub);
    const quoted = want.keywords.map((at) => `"${facts.keywords[at].search.toLowerCase()}"`);
    // What the topic's advice says about it: its own steps, or for a subtopic left out the steps that name its keywords.
    const said = advice.steps.filter((step) => (row ? step.page === row.id : step.page === null && quoted.some((search) => [step.title, ...step.paragraphs].join(" ").toLowerCase().includes(search))));
    const crawl = row ? audit.get(row.path) : undefined;
    const leader = firstPage(want.keywords, facts);
    const keys = new Set([...want.keywords.map((at) => `${keywordId(at)}.`), `${want.id}.`, ...want.subtopics.map((id) => `${id}.`)]);
    return [
      `Brief ${want.id}: ${row ? `${row.path} | ${KIND_WORDS[row.kind]} | ${row.priority.toLowerCase()} priority` : "a subtopic left out, with no page for now"}`,
      ...(row ? [`  set against: ${row.theirs ? `${row.theirs.host}${row.theirs.page}, the tracked website's page that ranks for the most of them` : "no tracked website ranks for these"}`] : []),
      ...(planned?.target ? [`  its target keyword, from the topic's advice: "${planned.target}". Build the page round it. ${planned.why}`] : []),
      ...(leader ? [`  first for the most of them: ${leader.host}${leader.page}`] : []),
      ...(crawl ? [`  in the site audit: ${COUNT.format(crawl.words)} words, ${crawl.depth === null ? "not reached from the home page" : `${crawl.depth} clicks from the home page`}, ${COUNT.format(crawl.linksIn)} links in`] : []),
      ...parts.map((sub) => `  ${sub.id} ${sub.name} | wants: ${sub.wants} | why: ${sub.why}`),
      ...(said.length ? ["  what the topic's advice says about it:", ...said.map((step) => `    ${step.title}: ${step.paragraphs.join(" ")}`)] : []),
      "  its figures:",
      ...held.filter((entry) => [...keys].some((prefix) => entry.key.startsWith(prefix))).map((entry) => `    ${factLine(entry)}`),
      "  its keywords:",
      keywordLines(facts, want.keywords).split("\n").map((line) => `    ${line}`).join("\n"),
    ].join("\n");
  });
  return [
    `The website: ${facts.host}. The topic: ${facts.topic}. Its tracked websites: ${facts.tracked.join(", ")}.`,
    `The main page: ${map.main}`,
    "The plan's pages:",
    ...rows.map((row) => `${row.id} ${row.path} | ${KIND_WORDS[row.kind]}`),
    "The figures every brief may name, each by its key:",
    ...held.filter((entry) => !/^[psk]\d+\./.test(entry.key)).map(factLine),
    `Write a brief for each of these: ${wanted.map((want) => want.id).join(", ")}.`,
    ...blocks,
  ].join("\n");
}

/**
 * Each brief asked for, read and checked: its faults are said so it can be asked again on its own, with them. With the
 * topic's advice, a page's brief must name the target keyword the advice gave it and build round no other.
 */
export function checkBriefs(answer: unknown, wanted: readonly BriefFor[], facts: TopicFacts, held: ReadonlyMap<string, Fact>, advice?: Advice): Map<string, { brief: Brief | null; faults: string[] }> {
  const raw = answer as { briefs?: unknown } | null;
  // Each page's target keyword, as the topic's advice gave it: its brief builds the page round it.
  const targets = new Map((advice?.pages ?? []).filter((entry) => entry.target).map((entry) => [entry.page, entry.target.toLowerCase()]));
  const items = raw && typeof raw === "object" && Array.isArray(raw.briefs) ? (raw.briefs as Array<Record<string, unknown>>) : [];
  const searches = new Set(facts.keywords.map((row) => row.search.toLowerCase().trim()));
  const isHeld = heldAddresses(facts, [...(advice?.pages ?? []).map((entry) => entry.path), ...wanted.flatMap((want) => (want.path ? [want.path] : []))]);
  const lineFaultsOf: LineCheck = (where, line, paragraph) => [...lineFaults(where, line, held, paragraph, searches), ...addressFaults(where, line, isHeld)];
  const fill = (line: string) => fillFacts(line, held).text;
  const out = new Map<string, { brief: Brief | null; faults: string[] }>();
  for (const want of wanted) {
    const item = items.find((entry) => entry?.for === want.id);
    if (!item || !Array.isArray(item.steps)) {
      out.set(want.id, { brief: null, faults: [`There is no brief for ${want.id}.`] });
      continue;
    }
    const listed = item.steps as Array<Record<string, unknown>>;
    const faults: string[] = [];
    if (listed.length < 4 || listed.length > 6) faults.push(`${want.id} has ${listed.length} steps: write 4 to 6.`);
    const steps = listed.map((step, at) => readStep(step, `${want.id}, step ${at + 1}`, lineFaultsOf, fill));
    for (const step of steps) faults.push(...step.faults);
    const target = targets.get(want.id);
    if (target) {
      const said = steps.flatMap((step) => [step.title, ...step.paragraphs]).join(" ").toLowerCase();
      const rounds = [...said.matchAll(/\bround\s+["\u201c]([^"\u201d]+)["\u201d]/g)].map((match) => match[1].trim()).filter((search) => search !== target);
      if (!said.includes(`"${target}"`) && !said.includes(`\u201c${target}\u201d`)) faults.push(`${want.id} never names its target keyword "${target}": build the page round it.`);
      for (const search of new Set(rounds)) faults.push(`${want.id} builds the page round "${search}", but its target is "${target}": build it round the target.`);
    }
    out.set(want.id, { brief: { for: want.id, path: want.path, steps: steps.map(({ title, paragraphs }) => ({ title, paragraphs })) }, faults });
  }
  return out;
}

/** A prompt asked again, with what broke the rules. */
export function askedAgain(prompt: string, faults: readonly string[]): string {
  return `${prompt}\n\nYour last answer broke these rules. Write it again, fixing each:\n${faults.slice(0, 40).join("\n")}`;
}

/** The first prompt: the topic, the website's pages, the tracked websites' pages and every keyword. */
export function mapPrompt(facts: TopicFacts): string {
  return [
    `The website: ${facts.host}. The topic: ${facts.topic}. Its tracked websites: ${facts.tracked.join(", ")}.`,
    `Places are from Visibility's monthly collection on ${facts.rankedOn}. Search Console covers ${facts.searchConsole.from} to ${facts.searchConsole.to}. The site audit is from ${facts.crawledOn}.`,
    "The website's pages:",
    yourPageLines(facts),
    ...(facts.otherPages?.length ? ["The website's other pages, which rank for none of the topic's keywords. Any of them can be a page of its own, and none is new:", facts.otherPages.join(", ")] : []),
    "The tracked websites' strongest pages in the topic:",
    trackedPageLines(facts),
    `The topic's ${facts.keywords.length} keywords:`,
    keywordLines(facts),
  ].join("\n");
}

/** The second prompt: the map, the pages and every figure the advice may name. */
export function advicePrompt(map: TopicMap, rows: readonly PageRow[], facts: TopicFacts, held: readonly Fact[]): string {
  return [
    `The website: ${facts.host}. The topic: ${facts.topic}. Its tracked websites: ${facts.tracked.join(", ")}.`,
    mapLines(map, rows, facts),
    "The website's pages:",
    yourPageLines(facts),
    "The figures you may name, each by its key:",
    ...held.map((entry) => `[[${entry.key}]] = ${COUNT.format(entry.value)}: ${entry.label}`),
  ].join("\n");
}

/** What is always added to the specialist's brief, shown read-only on its Instructions page. */
export const TOPICAL_FIXED = [
  "Each run reads the Reading room's Topical Authority articles, ours and the web's, as other people's words to learn the method from, never to copy. If there are too many to read at once, it reads ours and the newest first, and its log names any it cut short or left out.",
  MAP_FORMAT,
  ADVICE_FORMAT,
  BRIEF_FORMAT,
].join("\n\n");

/**
 * The AI said "not now" rather than "no": too busy, out of its allowance for the minute (a 429 from Google's Vertex
 * on 6 December 2026, which failed a topic's map) or slower than the time it was given. The monthly build's step waits
 * and asks again, `BUSY_WAITS` times a topic at most, rather than counting it as an answer that broke the rules.
 */
export const isBusy = (error: unknown) => classifyProviderError(error).retryable === true;
/** How long a step waits for a busy AI, and how many times a topic is asked in all before it's failed for it. */
export const BUSY_WAIT_MS = 10 * 60 * 1000;
export const BUSY_WAITS = 3;
