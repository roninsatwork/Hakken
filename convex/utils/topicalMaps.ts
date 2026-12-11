import { kindOfPage } from "./topicTeamAdvice";
import { readingAge } from "./writingRules";

/**
 * Topical Maps' rules, with no database (topical-maps-build-plan-2026-12-10.md, "How a map is made"). What the Topical
 * Authority specialist is asked for each key topic and how its answer is checked, and how the website's own pages are set
 * against each page on the map before Jev decides.
 */

export type MapKind = "SELLS" | "GUIDE" | "CASE_STUDY";
export type ProposedPage = { key: string; name: string; kind: MapKind; parentKey: string | null; depth: number; searches: string[]; why: string; order: number };

/** A page's name is short enough to read on the map (agreed 10 December 2026: names under 60 characters). */
export const NAME_MOST = 60;
/** The most pages a key topic's map holds, and searches a page is for. */
export const PAGES_MOST = 24;
export const SEARCHES_MOST = 8;
/** The words of "why it's on your map" are for a client to read: reading age 12 is Hakken's standard. */
export const WHY_READING_AGE = 12;
/** Characters a page's address-like key has at most. */
const KEY_LENGTH = 80;
/** Search Console searches of the website's page that Jev is shown, the most shown first. */
const CONSOLE_SHOWN = 15;

/** A page's name as an address, kept month to month while its name is: "iPhone app development" is "iphone-app-development". */
export const pageKeyOf = (name: string) =>
  name.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, KEY_LENGTH) || "page";

/** A search as Visibility and Search Console keep one: lower case, single spaces. */
export const tidySearch = (search: string) => search.toLowerCase().replace(/\s+/g, " ").trim();

export const MAP_FORMAT = [
  "Answer with JSON only, in this shape:",
  '{"pages":[{"name":"Mobile apps","kind":"SELLS","under":null,"searches":["mobile app developers"],"why":"…"}]}',
  "- The first page is the key topic's main page: kind SELLS, under null. There's only one.",
  "- Then the pages under it that sell: kind SELLS, under the main page's name.",
  "- Then guides and case studies: kind GUIDE or CASE_STUDY, under the main page or a page that sells, by its name.",
  "- Three levels at most. A guide or a case study never has a page under it.",
  `- Each name under ${NAME_MOST} characters, in plain words a client would use. No two pages share a name.`,
  `- searches: the Google searches the page is for, 1 to ${SEARCHES_MOST}, in lower case. A guide needs at least one search people really make. Take them from the searches you're given where you can.`,
  "- A case study is always there: at least one, under the main page or a page that sells. Its searches may be empty.",
  "- why: one or two short sentences a 12 year old could read, saying why the page belongs on the map. No dashes between ideas.",
  `- ${PAGES_MOST} pages at most.`,
].join("\n");

export type MapAsk = {
  business: string;
  host: string;
  topic: { name: string; covers: string };
  /** The website's own pages that sell, "path | title", for what it already has. */
  ownPages: readonly string[];
  /** Searches people make in this key topic, with searches a month, from the website's topic build. */
  searches: ReadonlyArray<{ search: string; volume: number }>;
};

export function mapPrompt(ask: MapAsk, faults: readonly string[] = []): string {
  return [
    `The business: ${ask.business}`,
    `Its website: ${ask.host}`,
    `Key topic: ${ask.topic.name}. It covers: ${ask.topic.covers}`,
    "",
    "Make the map of pages this key topic needs on the business's own website, by the wiki's method: the main page, the pages under it that sell, and the guides and case studies under those, linked by what the person searching wants. No other website comes into it.",
    "",
    ask.ownPages.length ? `Pages the website has now that sell (address | title):\n${ask.ownPages.join("\n")}` : "The website's own pages aren't known.",
    "",
    ask.searches.length ? `Searches people make in this key topic, with searches a month:\n${ask.searches.map((row) => `${row.search} (${row.volume})`).join("\n")}` : "No searches are held for this key topic yet.",
    ...(faults.length ? ["", "Your last answer broke these rules. Answer again, keeping to every rule:", ...faults.map((fault) => `- ${fault}`)] : []),
  ].join("\n");
}

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const KINDS = new Set<MapKind>(["SELLS", "GUIDE", "CASE_STUDY"]);

/**
 * The specialist's answer read as pages, and each rule it broke: three levels, one main page, a guide only with searches, names
 * under 60 characters and no two alike, at least one case study, and words a 12 year old could read. A page that breaks a rule
 * badly is left out and said in `faults`; asked again once, what still breaks a rule stays out.
 */
export function checkMap(answer: unknown, topicName: string): { pages: ProposedPage[]; faults: string[] } {
  const faults: string[] = [];
  const list = answer && typeof answer === "object" && Array.isArray((answer as { pages?: unknown }).pages) ? (answer as { pages: unknown[] }).pages : null;
  if (!list?.length) return { pages: [], faults: ["The answer held no pages."] };
  const byName = new Map<string, ProposedPage>();
  const pages: ProposedPage[] = [];
  let main: ProposedPage | null = null;
  for (const [order, raw] of list.slice(0, PAGES_MOST).entries()) {
    const row = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
    const name = text(row.name).replace(/\s+/g, " ");
    const kind = text(row.kind).toUpperCase() as MapKind;
    const under = text(row.under);
    const why = text(row.why);
    const searches = [...new Set((Array.isArray(row.searches) ? row.searches : []).map((one) => tidySearch(text(one))).filter(Boolean))].slice(0, SEARCHES_MOST);
    if (!name) { faults.push(`Page ${order + 1} has no name.`); continue; }
    if (name.length >= NAME_MOST) { faults.push(`"${name}" is ${name.length} characters: a name is under ${NAME_MOST}.`); continue; }
    if (!KINDS.has(kind)) { faults.push(`"${name}" has no kind of SELLS, GUIDE or CASE_STUDY.`); continue; }
    const key = pageKeyOf(name);
    if (byName.has(key)) { faults.push(`"${name}" is on the map twice.`); continue; }
    if (!why) { faults.push(`"${name}" says nothing in why.`); continue; }
    if (/[—–]/.test(why)) faults.push(`"${name}": its why has a dash between ideas.`);
    const age = readingAge(why);
    // One decimal: "12.3" says it's over 12, where a rounded "12" told the specialist a line at 12 was at fault.
    if (age !== null && age > WHY_READING_AGE) faults.push(`"${name}": its why reads at age ${age.toFixed(1)}, over ${WHY_READING_AGE}. Write it for a 12 year old.`);
    if (kind === "GUIDE" && !searches.length) { faults.push(`"${name}" is a guide with no search: a guide is on the map only where people search for it.`); continue; }
    const parent = under ? byName.get(pageKeyOf(under)) : undefined;
    if (!main) {
      if (under || kind !== "SELLS") faults.push(`The first page, "${name}", isn't the main page: kind SELLS, under null.`);
      main = { key, name, kind: "SELLS", parentKey: null, depth: 1, searches, why, order };
      byName.set(key, main);
      pages.push(main);
      continue;
    }
    if (!parent) { faults.push(`"${name}" is under "${under || "nothing"}", which isn't a page on the map above it.`); continue; }
    if (parent.kind !== "SELLS") { faults.push(`"${name}" is under "${parent.name}", a ${parent.kind === "GUIDE" ? "guide" : "case study"}: nothing goes under one.`); continue; }
    const depth = parent.depth + 1;
    if (depth > 3) { faults.push(`"${name}" would be a fourth level: three at most.`); continue; }
    if (kind === "SELLS" && depth !== 2) { faults.push(`"${name}" sells, so it goes under the main page.`); continue; }
    const page: ProposedPage = { key, name, kind, parentKey: parent.key, depth: kind === "SELLS" ? 2 : depth, searches, why, order };
    byName.set(key, page);
    pages.push(page);
  }
  if (main && !pages.some((page) => page.kind === "CASE_STUDY")) faults.push(`${topicName}'s map has no case study: there's always one.`);
  return { pages, faults };
}

/** A page of the website's own, with what Search Console says Google showed it for. */
/** One of the website's pages as the matching sees it: its title, its Page classification and Search Console's searches for it. */
export type OwnPageFacts = { page: string; title?: string; classed?: string; searches: ReadonlyMap<string, { impressions: number; position: number }> };

const STOP = new Set(["a", "an", "and", "the", "for", "of", "to", "in", "on", "with", "how", "what", "why", "do", "does", "is", "are", "we", "our", "your", "you", "i", "my", "it", "by", "at", "from", "uk", "near", "me", "best", "top"]);
/** The words that say what a page is about, plurals as one, small words left out. */
export const wordsOf = (value: string) =>
  new Set(value.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 1 && !STOP.has(word)).map((word) => (word.length > 3 && word.endsWith("s") ? word.slice(0, -1) : word)));

/** A client's project page, by its address. */
const CASE_STUDY_PAGE = /\/(?:case-stud(?:y|ies)(?:-categor(?:y|ies))?|work|portfolio|projects?|clients?)\//i;
/**
 * An article's page, by a part of its address: "/hub/…" and "/blog/…", and a section named for its articles, such as
 * "/mobile-app-insights/development/". That one was had as Ronins' "Mobile app development" page (11 December 2026).
 */
const ARTICLE_PART = /(?:^|-)(?:blog|insights?|hub|news|journal|guides?|articles?|resources?|learn)(?:-|$)/i;
const isArticle = (page: string) => kindOfPage(page) !== "SERVICE" || page.split("/").some((part) => ARTICLE_PART.test(part));
/** The Page classifications of a page that sells. A page about the company, a contact page and the like is no page of the map. */
const SELLING_CLASSES = new Set(["SERVICE", "PRODUCT", "CATEGORY", "LOCATION"]);

/**
 * The sort of map page a website's page could be, or null for none (an about or contact page). Its Page classification
 * says, where the website's pages have been classified, and its address otherwise. Many of Ronins' guides sit at the top
 * of the website ("/internal-external-stakeholders-identification/"), which only the classification tells apart.
 */
export function sortOf(page: string, classed?: string): MapKind | null {
  if (classed === "CASE_STUDY") return "CASE_STUDY";
  if (classed === "ARTICLE") return "GUIDE";
  if (classed && SELLING_CLASSES.has(classed)) return "SELLS";
  if (classed && classed !== "UNJUDGED") return null;
  if (CASE_STUDY_PAGE.test(page)) return "CASE_STUDY";
  return isArticle(page) ? "GUIDE" : "SELLS";
}

/** Whether a website's page is of the map page's sort: a page that sells, a guide or a case study. */
export const kindFits = (kind: MapKind, page: string, classed?: string): boolean => sortOf(page, classed) === kind;

/**
 * Whether a website's page may count as the map's page at all, whatever Jev says. A page that sells is never had by an
 * article or a project's page: "Brand audit service" isn't had by /hub/brand-audit/ (Ronins' first map, 11 December
 * 2026). A case study is never had by an article: "Digital Marketing Case Study" isn't had by
 * /web-design-insights/digital-marketing/ (the third map, the same day). A guide may be at any page but one about the
 * company or the like.
 */
export const mayHave = (kind: MapKind, page: string, classed?: string) => {
  const sort = sortOf(page, classed);
  return kind === "SELLS" ? sort === "SELLS" : kind === "CASE_STUDY" ? sort !== null && sort !== "GUIDE" : sort !== null;
};

/**
 * How well a page's address names the map's page: whether every word of the name is in the address, and how many words
 * the address adds. "/ai-agency/" names "AI agency" with none added; "/web-design-london/" names "Web design" with one.
 */
export function addressFit(name: string, page: string): { named: boolean; extra: number } {
  const nameWords = wordsOf(name);
  const address = wordsOf(page.replace(/[/-]+/g, " "));
  return { named: nameWords.size > 0 && [...nameWords].every((word) => address.has(word)), extra: [...address].filter((word) => !nameWords.has(word)).length };
}

/**
 * A list of pages, never one client's: "/case-study-category/apps/" named "Treasure Trails app platform case study" by its
 * "apps" on Ronins' third map (11 December 2026).
 */
const LISTING = /\/(?:[a-z-]*categor(?:y|ies)|tags?)\/|\/page\/\d+\/?$/i;
/** The words of a project's address that name no client: its section's own, such as "/case-study/page/2/". */
const SECTION_WORDS = new Set(["case", "study", "studie", "category", "categorie", "work", "portfolio", "project", "client", "page"]);
/**
 * Whether a page's address names the client a case study on the map is about: every word of its address's last part is
 * in the case study's name, and it names more than its section. "/case-study/conterra/" names "Conterra AI threat
 * intelligence". "/case-study/" and a list of case studies name no client. Jev said no to Ronins' own case studies on the
 * second map (11 December 2026), reading each as about more or less than the map's.
 */
export function clientNamed(name: string, page: string): boolean {
  if (LISTING.test(page)) return false;
  const last = page.split("/").filter(Boolean).pop() ?? "";
  const words = [...wordsOf(last.replace(/-/g, " "))].filter((word) => !SECTION_WORDS.has(word) && !/^\d+$/.test(word));
  const nameWords = wordsOf(name);
  return words.length > 0 && words.every((word) => nameWords.has(word));
}

/**
 * Whether the map's page is had at a website's page: Jev's yes, for a page that may be it, or a case study at the page of
 * the client it names.
 */
export const isHad = (page: Pick<ProposedPage, "name" | "kind">, at: Pick<OwnPageFacts, "page" | "classed">, sure: number | null, likelyYes: number) =>
  (page.kind === "CASE_STUDY" && sortOf(at.page, at.classed) === "CASE_STUDY" && clientNamed(page.name, at.page))
  || (typeof sure === "number" && sure >= likelyYes && mayHave(page.kind, at.page, at.classed));

/**
 * The website's pages that could be a page on the map, the closest first (plan step 3). Each sort of page has its own
 * order, as each is found by different things:
 * - a page that sells: of the right sort first, then one whose address names it (the fewest words added first);
 * - a guide: one whose address names it, then of the right sort, then the fewest words added;
 * - a case study: a page naming its client first, then a project's page.
 * After those, by the searches Search Console says Google showed each for that the map's page is for, then by the words
 * its address and title share with the map page's name and searches. A page shares a search, or half the name's words,
 * or it isn't close. The home page is never one: it's the whole website, not a page of a key topic.
 *
 * The address comes before the searches since Ronins' first map (11 December 2026): Jev was asked whether
 * /ai-services/ai-strategy/ was the "AI agency" page, as Google showed it for more of the searches, and never about
 * /ai-agency/.
 */
export function candidatesFor(page: Pick<ProposedPage, "name" | "searches"> & { kind?: MapKind }, own: readonly OwnPageFacts[], most = 5): string[] {
  const wanted = new Set(page.searches);
  const words = wordsOf([page.name, ...page.searches].join(" "));
  const nameWords = wordsOf(page.name);
  const scored = own.flatMap((each) => {
    if (each.page === "/" || each.page === "") return [];
    const shared = [...wanted].filter((search) => each.searches.has(search)).length;
    const theirs = wordsOf(`${each.page.replace(/[/-]+/g, " ")} ${each.title ?? ""}`);
    const sameWords = [...words].filter((word) => theirs.has(word)).length;
    const nameShare = nameWords.size ? [...nameWords].filter((word) => theirs.has(word)).length / nameWords.size : 0;
    const client = page.kind === "CASE_STUDY" && clientNamed(page.name, each.page) ? 1 : 0;
    if (!shared && nameShare < 0.5 && !client) return [];
    const fit = addressFit(page.name, each.page);
    const sort = page.kind ? (kindFits(page.kind, each.page, each.classed) ? 1 : 0) : 0;
    return [{ page: each.page, client, sort, named: fit.named ? 1 : 0, extra: fit.named ? fit.extra : 0, shared, sameWords, nameShare }];
  });
  type Scored = (typeof scored)[number];
  const byWords = (a: Scored, b: Scored) => b.shared - a.shared || b.nameShare - a.nameShare || b.sameWords - a.sameWords;
  const byName = (a: Scored, b: Scored) => b.named - a.named || a.extra - b.extra;
  const order = page.kind === "SELLS"
    ? (a: Scored, b: Scored) => b.sort - a.sort || byName(a, b) || byWords(a, b)
    : page.kind === "CASE_STUDY"
      ? (a: Scored, b: Scored) => b.client - a.client || b.sort - a.sort || byName(a, b) || byWords(a, b)
      : (a: Scored, b: Scored) => b.named - a.named || b.sort - a.sort || a.extra - b.extra || byWords(a, b);
  return scored
    .sort((a, b) => order(a, b) || a.page.length - b.page.length)
    .slice(0, most)
    .map((each) => each.page);
}

/** A map page's match, as the match step holds it before saving. */
export type MatchedRow = { groupKey: string; name: string; depth: number; status: "HAVE" | "WRITE"; page: string | null; sure: number | null; from: "HAKKEN" | "PERSON"; mainSearch?: string | null };

/**
 * One page of the website is had by one page of a key topic's map. Where Jev said yes to the same page for several, the
 * map page its address names best keeps it (then the one Jev is surest of, then the higher on the map), and the rest are
 * to write, with that page as their closest. A person's own choice always stands, and wins the page from Jev's. On
 * Ronins' first map (11 December 2026), /seo-agency/ was had by "SEO Agency" and "SEO Agency Surrey", and /ai-agency/ by
 * three pages. Returns how many were moved to write.
 *
 * The address is matched to a page's main search as well as its name, the better of the two: on Mobile apps' first full map
 * (11 December 2026), /mobile-app-developers/ went to "Custom mobile app developers" and not to the key topic's main page,
 * "Mobile app development", whose main search is "mobile app developers".
 */
export function oneClaimEach(rows: MatchedRow[]): number {
  const claims = new Map<string, MatchedRow[]>();
  for (const row of rows) {
    if (row.status !== "HAVE" || !row.page) continue;
    const key = `${row.groupKey}|${row.page}`;
    claims.set(key, [...(claims.get(key) ?? []), row]);
  }
  let moved = 0;
  for (const claimed of claims.values()) {
    if (claimed.length < 2) continue;
    const people = claimed.filter((row) => row.from === "PERSON");
    const fitOf = (row: MatchedRow) => [row.name, ...(row.mainSearch ? [row.mainSearch] : [])].map((words) => addressFit(words, row.page ?? "")).sort((a, b) => Number(b.named) - Number(a.named) || a.extra - b.extra)[0];
    const ranked = (people.length ? people : claimed.filter((row) => row.from === "HAKKEN")).map((row) => ({ row, fit: fitOf(row) }))
      .sort((a, b) => Number(b.fit.named) - Number(a.fit.named) || a.fit.extra - b.fit.extra || (b.row.sure ?? 0) - (a.row.sure ?? 0) || a.row.depth - b.row.depth);
    const keeps = new Set(people.length ? people : [ranked[0].row]);
    for (const row of claimed) {
      if (keeps.has(row) || row.from === "PERSON") continue;
      row.status = "WRITE";
      moved += 1;
    }
  }
  return moved;
}

/** What Jev reads to decide whether the website's page is the map's page: both pages, and what Google showed it for. */
export function matchText(page: Pick<ProposedPage, "name" | "kind" | "searches" | "why">, topic: string, own: OwnPageFacts | undefined, path: string): string {
  const shown = own ? [...own.searches].sort((a, b) => b[1].impressions - a[1].impressions).slice(0, CONSOLE_SHOWN) : [];
  const kind = page.kind === "SELLS" ? "a page that sells" : page.kind === "GUIDE" ? "a guide" : "a case study";
  return [
    `The page the map needs: "${page.name}", ${kind}, in the key topic ${topic}.`,
    `It's for the searches: ${page.searches.join(", ") || "none named"}.`,
    `Why it's on the map: ${page.why}`,
    "",
    `The business's page: ${path}${own?.title ? ` | ${own.title}` : ""}`,
    shown.length
      ? `Searches Google showed it for in the last 3 months (Search Console), with its place: ${shown.map(([search, figures]) => `${search} (${Math.round(figures.position)})`).join(", ")}`
      : "Google showed it for no search in the last 3 months.",
  ].join("\n");
}

export const MATCH_CHECK = {
  key: "MAP_PAGE",
  asks: "Does `text` show that the business's page is the page the map needs, so a person looking for it would be happy to land there?",
  counts: "The page must be about the same thing, as its address, title and the searches Google showed it for say. A page about a wider or narrower thing doesn't count, such as a page about apps in general for a page about iPhone apps, or a page about one client's project for a page that sells the service.",
} as const;

/** Searches a month across a page's searches, or null where none of them has a figure yet. */
export function volumeOf(searches: ReadonlyArray<{ volume?: number }>): number | null {
  const held = searches.filter((search) => search.volume !== undefined);
  return held.length ? held.reduce((sum, search) => sum + (search.volume ?? 0), 0) : null;
}
