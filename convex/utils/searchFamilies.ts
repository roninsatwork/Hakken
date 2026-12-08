/**
 * One search, however it's spelled (Anthony, 8 December 2026: "i dont trust the data i am seeing", then "can you fix
 * them all"). Google gives close spellings of a search one shared figure: "web development", "website development",
 * "development web" and four more each showed 8,100 searches a month, which Topics added up to 56,700. So a total of
 * searches counts each search once, by its family.
 *
 * Two keywords are one family when Google gives them the same figure and they have the same words once spelling is
 * set aside: word order, plurals, small words ("and", "the", "in") and the three short forms seen in Hakken's own
 * keywords (website for web, app for application, dev for development). The same figure is part of the rule, so two
 * different searches that only share words ("web designer", "web design") stay apart unless Google counts them as one.
 */

/** Small words left out when two spellings are compared: "web design agency in london" is "web design agency london". */
const SMALL_WORDS = new Set(["a", "an", "and", "the", "of", "for", "in", "to", "&"]);

/** Short forms Google counts as one search with the long form, as Hakken's keywords showed (8 December 2026). */
const SAME_WORD: Record<string, string> = {
  website: "web",
  application: "app",
  dev: "development",
};

/** A word as it's compared: lower case, a plural's "s" or "ies" taken off, then its short form. */
function wordOf(raw: string): string {
  let word = raw.toLowerCase();
  if (word.length > 4 && word.endsWith("ies")) word = `${word.slice(0, -3)}y`;
  else if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) word = word.slice(0, -1);
  return SAME_WORD[word] ?? word;
}

/** A keyword's family: its search figure and its words, sorted, once each. Keywords with no searches are each their own. */
export function searchFamily(keyword: string, volume: number): string {
  if (!(volume > 0)) return `0|${keyword.toLowerCase()}`;
  const words = (keyword.toLowerCase().match(/[a-z0-9&]+/g) ?? []).filter((word) => !SMALL_WORDS.has(word)).map(wordOf);
  return `${volume}|${[...new Set(words)].sort().join(" ")}`;
}

/** Searches a month on some keywords, each search counted once however many ways it's spelled among them. */
export function searchesOnce(rows: Iterable<{ keyword: string; volume: number | null | undefined }>): number {
  const seen = new Set<string>();
  let total = 0;
  for (const row of rows) {
    const volume = row.volume ?? 0;
    if (!(volume > 0)) continue;
    const family = searchFamily(row.keyword, volume);
    if (seen.has(family)) continue;
    seen.add(family);
    total += volume;
  }
  return total;
}
