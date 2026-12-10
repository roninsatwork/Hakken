import type { OwnPageIndex } from "./topicOwnPages";
import { barePage } from "./topicOwnPages";
import { closestPages, type PagePick } from "./topicSteps";

/**
 * What Jev is asked to pick a topic's page, and what its answer means (topical-authority-points-plan-2026-12-09.md, step 2).
 * Free of Convex functions, so tested without a model. Asking is `topicStepJudge.ts`.
 */

export type Business = { address: string; does: string };
/** A topic's ask: its most typed searches, and the pages its answer is picked from. */
export type PageAsk = { key: string; state: { business: Business; searches: string[] }; pages: { page: string; title: string | null }[] };
/** Jev's answer: what it chose, whether it was sure enough to act on, and its most likely answers. */
export type PageSaid = { choice: string; sure: boolean; likely: { choice: string; value: number }[] };
export type SearchAsk = { key: string; state: { business: Business; page: { address: string; title?: string }; search: string } };

/** Searches shown to Jev for one topic. */
const ASK_SEARCHES = 6;
const TITLE_CHARS = 80;

/** Each index's titles by page, made once: looking through a shop's 20,000 pages for each of 50 pages and 600 topics took over a minute. */
const titles = new WeakMap<OwnPageIndex, Map<string, string>>();
const titleOf = (index: OwnPageIndex, page: string): string | null => {
  let held = titles.get(index);
  if (!held) {
    held = new Map();
    for (const { page: each } of index.pages) if (!held.has(barePage(each.page))) held.set(barePage(each.page), each.title?.trim().slice(0, TITLE_CHARS) ?? "");
    titles.set(index, held);
  }
  return held.get(barePage(page)) || null;
};

/** The ask for a topic's page, or null where the website has no page to pick. */
export function pageAsk(key: string, keywords: readonly { keyword: string; volume: number }[], section: string | null, index: OwnPageIndex, business: Business): PageAsk | null {
  const pages = closestPages(index, keywords, section);
  if (!pages.length) return null;
  const searches = [...keywords].sort((a, b) => b.volume - a.volume || a.keyword.localeCompare(b.keyword)).slice(0, ASK_SEARCHES).map((row) => row.keyword);
  return { key, state: { business, searches }, pages: pages.map((page) => ({ page, title: titleOf(index, page) })) };
}

/** The ask for whether a search belongs on a page. */
export function searchAsk(key: string, search: string, page: string, index: OwnPageIndex, business: Business): SearchAsk {
  const title = titleOf(index, page);
  return { key, state: { business, page: { address: page, ...(title ? { title } : {}) }, search } };
}

/**
 * The topic's page by Jev's answer. Code's own pick (`pageByRules`) stands only where Jev gave none. One it isn't sure of
 * waits: of 53 such picks marked on 10 December 2026, 36 were right, against 82 of the 87 it was sure of.
 */
export function pickFrom(said: PageSaid | null, byRules: PagePick): PagePick {
  if (!said) return byRules;
  if (!said.sure) return { kind: "WAIT" };
  if (said.choice === "new-page") return { kind: "NEW" };
  return said.choice.startsWith("/") ? { kind: "PAGE", page: said.choice } : { kind: "WAIT" };
}

/** How likely a search must be to belong on the page for a step to name it, and for it to count as belonging at all. */
export const NAMED_LIKELY = 0.7;
const BELONGS_LIKELY = 0.5;

/**
 * The searches of a topic a step may name on its page, by how likely Jev said each is to belong there. One Jev didn't
 * answer for stays. Empty where half or fewer belong: the page is then the wrong one for the topic, so it waits.
 */
export function searchesOnPage(searches: readonly string[], likelyOf: (search: string) => number | null): string[] {
  const likely = searches.map((search) => ({ search, value: likelyOf(search) ?? 1 }));
  if (likely.filter((each) => each.value >= BELONGS_LIKELY).length * 2 <= searches.length) return [];
  return likely.filter((each) => each.value >= NAMED_LIKELY).map((each) => each.search);
}

/** The least Jev must have put on its first page for a topic it wasn't sure of to be settled by its searches. */
const LEANS = 0.5;

/**
 * The two pages Jev was torn between, for a topic whose top-level topic would have no step at all (Anthony, 10 December
 * 2026: "For ronins we need branding and ai"). None where Jev didn't lean to one page, or leaned away from them all.
 */
export function tornBetween(said: PageSaid | null): string[] {
  if (!said || said.sure || !said.choice.startsWith("/") || (said.likely[0]?.value ?? 0) < LEANS) return [];
  return said.likely.map((each) => each.choice).filter((choice) => choice.startsWith("/")).slice(0, 2);
}

/** Which of the pages a topic's searches belong on best, and the searches a step may name there. Null where none may be. */
export function settledBySearches(pages: readonly string[], searches: readonly string[], likelyOf: (page: string, search: string) => number | null): { page: string; searches: string[] } | null {
  const [best] = pages.map((page) => {
    const named = searches.filter((search) => (likelyOf(page, search) ?? 0) >= NAMED_LIKELY);
    return { page, searches: named, sum: named.reduce((total, search) => total + (likelyOf(page, search) ?? 0), 0) };
  }).sort((a, b) => b.searches.length - a.searches.length || b.sum - a.sum);
  return best?.searches.length ? { page: best.page, searches: best.searches } : null;
}
