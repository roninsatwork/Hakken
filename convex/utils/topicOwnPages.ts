import { isQuestion, KIND_WORDS, SMALL_WORDS, tokensOf, wordOf, wordShare } from "./topicWords";

/**
 * The pages of the company's own website that are for a topic, whether or not Google ranks them (Anthony, 9 December
 * 2026, "Fix it": What to do told a shop to make a brass door knobs page and an agency to make a bespoke software page,
 * and both had one). Code compares the words of each page's address and title with the words of the topic's most
 * searched keywords. The pages are those Hakken holds for the website (`holdPages`): its sitemap, Search Console,
 * Analytics and rankings.
 *
 * A page that sells a range or a service is told apart from one product's page. The first can be a topic's page. The
 * second can't, but it shows the shop sells the thing.
 *
 * Free of Convex functions, so the build and the tests share one copy.
 */

/** A page of the company's own website as `holdPages` keeps it. `seen`: it ranks, is in the sitemap or had a visit or click. */
export type OwnPage = { page: string; title?: string; kind?: string; clicks: number; seen: boolean };

/** A page that could be a topic's. `same`: its address or title is the topic's own words, so the topic has a page already. */
export type NearPage = { page: string; title?: string; same: boolean };

/**
 * What the website holds for a topic: its nearest range or service pages, and how many single products are the thing.
 * `mayBeNew`: a new page could be made for it. A shop can't fill one for a thing it sells fewer than three of, so it adds to
 * a page it has.
 */
export type OwnForTopic = { pages: NearPage[]; products: number; mayBeNew: boolean };
export const NOTHING_OWN: OwnForTopic = { pages: [], products: 0, mayBeNew: true };

/** Kinds of page that sell nothing, so never the page for something the business sells. */
const NOT_SELLING = new Set(["HOME", "ARTICLE", "CASE_STUDY", "ABOUT", "CONTACT", "LOCATION", "CAREERS", "LEGAL", "OTHER"]);
/** Kinds of page that sell a range of things or a service. */
const RANGE = new Set(["CATEGORY", "SERVICE"]);
/** Addresses that list posts, people or a list's later pages. */
const LISTING = /^\/(?:blog|news|author|tag|category|insights|hub|case-study|case-study-category|case-studies)(?:\/|$)|-insights(?:\/|$)|\/page\/\d+|\/view\/|[?=]/i;

/** Pages named for one topic, at most. */
export const NEAR_PAGES = 4;
/** The share of words a page and a topic's searches must have in common for the page to be near it. */
export const NEAR_SHARE = 0.5;
/** Products that are the thing searched for, for code alone to say the shop sells it. */
export const PRODUCTS_SELL = 3;
/** Single products a website must have for a page nobody has judged to count as one product. */
const SHOP_PRODUCTS = 20;
/** Words in a range's address at most, where nobody has judged the page. */
const RANGE_NAME_WORDS = 5;
/** A topic's most searched keywords compared with each page. */
const SEARCHES_COMPARED = 8;

/** One address for a page with and without its ending: "/hinges/rising-butt-hinges" and "/hinges/rising-butt-hinges.html". */
export const barePage = (page: string) => page.toLowerCase().replace(/\.(?:html?|php|aspx?)$/, "").replace(/\/+$/, "") || "/";

/** A page's or a search's words as they're compared: small words and kinds of seller left out, endings off. */
export const pageWords = (text: string): string[] => [...new Set(tokensOf(text).filter((token) => !SMALL_WORDS.has(token)).map(wordOf).filter((word) => !KIND_WORDS.has(word)))];

/**
 * What a page's address and title say it's for, each as words: the address's last part, the title's first part, and each
 * further part of the title or side of its "&" with two words or more ("Screw On" and "Lock" end many products' titles).
 */
function phrasesOf(key: string, title: string): string[][] {
  const [first = "", ...rest] = title.split(/\s[|–—-]\s|\sat\s/);
  const sides = [first, ...rest].flatMap((part) => part.split(/\s(?:&|and)\s/i)).filter((part) => part !== first);
  const further = [...rest, ...sides].map(pageWords).filter((words) => words.length >= 2);
  return [...[key.split("/").pop() ?? "", first].map(pageWords).filter((words) => words.length > 0), ...further];
}

type Indexed = { page: OwnPage; range: boolean; phrases: string[][] };
export type OwnPageIndex = { pages: Indexed[]; byWord: Map<string, number[]>; ranges: Set<string>; shop: boolean };

/** The website's selling pages, ready to compare. */
export function ownPageIndex(all: readonly OwnPage[]): OwnPageIndex {
  const known = (page: OwnPage) => Number(!!page.kind && page.kind !== "UNJUDGED");
  const kept = new Map<string, OwnPage>();
  const parents = new Set<string>();
  for (const page of all) {
    if (!page.seen || NOT_SELLING.has(page.kind ?? "") || LISTING.test(page.page)) continue;
    const key = barePage(page.page);
    if (key === "/") continue;
    const held = kept.get(key);
    if (!held || (known(page) - known(held) || page.clicks - held.clicks) > 0) kept.set(key, page);
    parents.add(key.slice(0, key.lastIndexOf("/")));
  }
  const products = [...kept].filter(([, page]) => page.kind === "PRODUCT");
  const shop = products.length >= SHOP_PRODUCTS;
  // A shop whose products all sit at the top ("/brass-hook.html") keeps only its ranges inside its sections
  // ("/front-door-furniture/door-chains.html"), so a page there nobody has judged is a range, unless its last part is a
  // product's at the top too: many shops serve a product at both. A long name, or
  // one with a number in it ("frelan-indicator-bolt-jv2662"), is a product's as well.
  const inSection = (key: string) => key.split("/").length > 2;
  const rangesInside = shop && products.filter(([key]) => inSection(key)).length * 10 < products.length;
  const atTop = new Set([...kept.keys()].filter((key) => !inSection(key)).map((key) => key.slice(1)));
  const nested = (key: string) => {
    const last = key.slice(key.lastIndexOf("/") + 1);
    return rangesInside && inSection(key) && !atTop.has(last) && !/\d/.test(last) && last.split("-").length <= RANGE_NAME_WORDS;
  };
  const pages = [...kept].map(([key, page]) => ({
    page,
    // Judged a range or a service, or with pages beneath it. On a shop a page nobody has judged is one product.
    range: RANGE.has(page.kind ?? "") || parents.has(key) || (page.kind !== "PRODUCT" && (!shop || nested(key))),
    phrases: phrasesOf(key, page.title ?? ""),
  }));
  const byWord = new Map<string, number[]>();
  pages.forEach((each, at) => {
    for (const word of new Set(each.phrases.flat())) {
      const held = byWord.get(word);
      if (held) held.push(at);
      else byWord.set(word, [at]);
    }
  });
  return { pages, byWord, ranges: new Set(pages.filter((each) => each.range).map((each) => barePage(each.page.page))), shop };
}

/** What the website holds for a topic, its nearest pages first: those for it outright, then those sharing half its words. */
export function ownForTopic(index: OwnPageIndex, keywords: readonly { keyword: string; volume: number }[]): OwnForTopic {
  const searches = [...keywords].sort((a, b) => b.volume - a.volume || a.keyword.localeCompare(b.keyword)).slice(0, SEARCHES_COMPARED)
    .map((row) => ({ words: pageWords(row.keyword), volume: Math.max(row.volume, 1) })).filter((row) => row.words.length > 0);
  if (!searches.length) return { pages: [], products: 0, mayBeNew: !index.shop };
  const total = searches.reduce((sum, row) => sum + row.volume, 0);
  const at = new Set(searches.flatMap((row) => row.words.flatMap((word) => index.byWord.get(word) ?? [])));
  const near: { page: OwnPage; weighed: number; same: boolean }[] = [];
  // By its address's last part, as a shop may serve one product at two addresses.
  const products = new Set<string>();
  for (const place of at) {
    const { page, range, phrases } = index.pages[place] as Indexed;
    if (!range) {
      // A product is the thing searched for when its name holds every word of a search for it, two words at least.
      const held = new Set(phrases.slice(0, 2).flat());
      const volume = searches.filter((row) => row.words.length >= 2 && row.words.every((word) => held.has(word))).reduce((sum, row) => sum + row.volume, 0);
      if (volume * 4 >= total) products.add(barePage(page.page).split("/").pop() ?? "");
      continue;
    }
    const shares = searches.map((row) => ({ share: Math.max(...phrases.map((words) => wordShare(words, row.words))), volume: row.volume }));
    const weighed = shares.reduce((sum, row) => sum + row.share * row.volume, 0) / total;
    const same = shares.filter((row) => row.share === 1).reduce((sum, row) => sum + row.volume, 0) * 2 >= total;
    // A page whose address and title hold every word of a main search between them is near it too, however they're split:
    // "/switch-and-socket-ranges/heritage-brass-vintage-range.html" for "vintage brass socket".
    const all = new Set([...phrases.flat(), ...pageWords(barePage(page.page).replaceAll(/[/-]/g, " "))]);
    const covered = searches.filter((row) => row.words.length >= 2 && row.words.every((word) => all.has(word))).reduce((sum, row) => sum + row.volume, 0) / total;
    if (same || weighed >= NEAR_SHARE * 0.8 || covered >= 0.25) near.push({ page, weighed: Math.max(weighed, covered), same });
  }
  near.sort((a, b) => Number(b.same) - Number(a.same) || b.weighed - a.weighed || b.page.clicks - a.page.clicks || a.page.page.localeCompare(b.page.page));
  return { pages: near.slice(0, NEAR_PAGES).map(({ page, same }) => ({ page: page.page, ...(page.title ? { title: page.title } : {}), same })), products: products.size, mayBeNew: !index.shop || products.size >= PRODUCTS_SELL };
}

/** Pages of the website the writer may choose from or link to in one group, at most: about 1,500 tokens of addresses. */
export const GROUP_CHOICES = 80;

/** Enough to put every page of the group's own section before one elsewhere that shares only a common word. */
const SECTION_WEIGHS = 2;

/**
 * The website's range and service pages for one group's What to do, the nearest its picked topics first. An agency has
 * fewer than 80, so it's all of them; a shop's are those sharing words with the topics, then the rest of `section`, the
 * part of the website the group is. Four near pages weren't enough: "branding company" shares no word with
 * "/brand-design-agency/", and "thumb turn lock" is sold at "/turn-release.html".
 */
export function choicesFor(index: OwnPageIndex, topics: readonly (readonly { keyword: string; volume: number }[])[], section: string | null, most = GROUP_CHOICES): string[] {
  const searches = topics.map((keywords) => {
    const top = [...keywords].sort((a, b) => b.volume - a.volume || a.keyword.localeCompare(b.keyword)).slice(0, SEARCHES_COMPARED);
    return top.map((row) => ({ words: pageWords(row.keyword), volume: Math.max(row.volume, 1) })).filter((row) => row.words.length > 0);
  });
  // A word on few of the website's range pages says more than one on most of them.
  const held = new Map<string, number>();
  const ranges = index.pages.filter((each) => each.range);
  for (const each of ranges) for (const word of new Set(each.phrases.flat())) held.set(word, (held.get(word) ?? 0) + 1);
  const tells = (word: string) => Math.log(1 + ranges.length / (held.get(word) ?? ranges.length));
  return ranges.map(({ page, phrases }) => {
    const words = new Set(phrases.flat());
    const near = Math.max(0, ...searches.map((rows) => {
      const total = rows.reduce((sum, row) => sum + row.volume, 0);
      return total ? rows.reduce((sum, row) => sum + row.volume * row.words.filter((word) => words.has(word)).reduce((all, word) => all + tells(word), 0) / row.words.length, 0) / total : 0;
    }));
    return { page, score: near + (section !== null && barePage(page.page).split("/")[1] === section ? SECTION_WEIGHS : 0) };
  }).sort((a, b) => b.score - a.score || b.page.clicks - a.page.clicks || a.page.page.localeCompare(b.page.page)).slice(0, most).map((each) => each.page.page);
}

/** A range page ranks for this many of a topic's keywords at least, and a quarter of them, to show the business sells it. */
export const RANKED_SELLS = 3;

/**
 * Whether the website itself shows the business sells a topic, so nobody need be asked: it has a page for it, three
 * products that are it, or a range or service page ranking for a good part of it. Never where most of its searches are
 * questions, which people read about.
 */
export function ownSells(index: OwnPageIndex, own: OwnForTopic, keywords: readonly { keyword: string; volume: number }[], ranking: { page: string | null; ranked: number } | undefined): boolean {
  const total = keywords.reduce((sum, row) => sum + Math.max(row.volume, 1), 0);
  const asked = keywords.filter((row) => isQuestion(row.keyword)).reduce((sum, row) => sum + Math.max(row.volume, 1), 0);
  if (asked * 2 >= total) return false;
  const ranks = !!ranking?.page && ranking.ranked >= RANKED_SELLS && ranking.ranked * 4 >= keywords.length && index.ranges.has(barePage(ranking.page));
  return ranks || own.products >= PRODUCTS_SELL || own.pages.some((page) => page.same);
}
