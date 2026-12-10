import { namedIn } from "./placeNames";
import { pageWords } from "./topicOwnPages";
import { tokensOf, wordOf } from "./topicWords";
import { readingAge, writingFaults } from "./writingRules";

/**
 * What a page should have, learnt from the wiki, as yes or no checks (topical-authority-points-plan-2026-12-09.md, "Can Jev
 * see what a page already has?"). The Topical Authority specialist reads the wiki once and writes the checks. Jev reads the
 * whole of the website's page and the tracked website's, and only what theirs has and ours plainly hasn't becomes advice.
 * Never found by looking for words: that said Ronins' AI page had no client quote (Anthony, 10 December 2026: "I have
 * quotes for clients on every service line"). Free of Convex functions.
 */

/** One check. A yes is good. `say` is what to do where it's a no, and goes into a step as it stands. */
export type PageCheck = { key: string; asks: string; counts: string; say: string };

/** The two checks tried on 103 pages of seven websites on 10 December 2026, with no page wrongly said to lack one. */
export const TRIED_CHECKS: readonly PageCheck[] = [
  {
    key: "client-words",
    asks: "Does `text` contain any words from a client of `business` about working with `business`?",
    counts: "It's often a short passage with no quotation marks and no heading: someone outside the business says what the team did for them or what it was like (\"They fixed our heating the same day\", \"I would use this firm again\"), and then that person's name. Words the business says about itself or its own work don't count, and neither do a list of clients' names or logos.",
    say: "Add a few words from a client about working with you.",
  },
  {
    key: "work-shown",
    asks: "Does `text` describe any piece of work `business` did for one particular client?",
    counts: "A case study or a project: it says what was made for that client, or what changed for them. The client may be named, or only described (\"a family bakery\"). General talk of what the business does for its clients doesn't count, and neither do a list of clients' names or logos, or work by another company.",
    say: "Show a piece of work you did for a client and what changed for them.",
  },
];

const FEWEST_CHECKS = 4;
const MOST_CHECKS = 14;
/** Hakken's standard for every word a client reads. */
const READING_AGE = 12;

/** Who the checks are for: a shop's page shows a range of products and an agency's sells its work, so each has its own list. */
export type CheckedKind = "SHOP" | "SERVICE";

/** The checks every list starts with. A shop has no work for one client to show, so its list is all the specialist's. */
export const triedFor = (kind: CheckedKind): readonly PageCheck[] => (kind === "SHOP" ? [] : TRIED_CHECKS);

export const pageChecksFormat = (kind: CheckedKind): string => [
  `You aren't writing about one website. From the method you've just read, write the yes or no checks you'd make on one page ${kind === "SHOP" ? "of an online shop that sells a range of products, such as brass door handles" : "that sells a service, such as boiler repairs"}, to see what it's missing. Later, a careful reader answers each check on the business's page and on a tracked website's page that does better. Where theirs is a yes and the business's is a plain no, your advice is shown to the business owner as you wrote it.`,
  "The reader is given the page's whole words and nothing else. They can't see pictures, layout, links, the menu, other pages, speed or Google. So every check must be one the page's own words settle.",
  "Each check asks whether one plain thing is there. Two careful people reading the page would give the same answer. Never ask whether something is good, clear, strong or enough.",
  ...(triedFor(kind).length ? [`These are checked already, so leave them out: ${triedFor(kind).map((each) => each.asks).join(" ")}`] : []),
  "Also leave out whether the page talks about the searches it should win, which is checked for each search.",
  "Reply with only JSON: {\"checks\": [ ... ]}, 8 to 10 of them, the most useful first. Each:",
  "{\"key\": two to four small words joined by dashes, such as \"says-the-price\",",
  " \"asks\": one question, starting \"Does `text`\", about one thing. A yes is good. Call the business `business`,",
  " \"counts\": one to three sentences saying what counts as a yes, however it's worded, and what looks like it but doesn't count,",
  " \"say\": one short sentence to the owner, of 16 words at most, starting with what to do}",
  "Write \"say\" for a reading age of 12: short everyday words, no SEO terms, no numbers, no names, no promise of a result, no dashes, no colons and no comma before the last \"and\" of a list. It must be true and useful for any business whose page lacks the thing.",
].join("\n");

/** What is always added to the specialist's brief, shown read-only on its Instructions page. */
export const TOPICAL_FIXED = [
  "It writes the checks made on a page, once for shops and once for businesses that sell their work, and again when the Reading room articles ticked \"Teaches the agents\" change. It reads the global wiki's short pages on topical authority, learnt from those articles, as other people's words to learn the method from, never to copy. Its log names the pages it read, or says the wiki has none yet.",
  pageChecksFormat("SERVICE"),
].join("\n\n");

/** What's wrong with the words an owner would read, or null. */
const faultIn = (say: string): string | null => {
  if (/\d|\[\[|`/.test(say)) return "it gives a number or a code";
  const age = readingAge(say) ?? 0;
  return age > READING_AGE ? `its reading age is ${age.toFixed(1)}` : writingFaults(say)[0]?.fix ?? null;
};

/** The advice of a check that broke a rule, to be written again on its own. */
export type SayFault = { key: string; say: string; why: string };

/** The ask for those lines again: only them, never the whole list. */
export const SAY_AGAIN_FORMAT = "Each line below is advice to a business owner that broke a rule. Write each again so it says the same thing and keeps every rule: one short sentence of 16 words at most, starting with what to do, for a reading age of 12, with short everyday words, no numbers, no names, no dashes, no colons and no comma before the last \"and\" of a list. Reply with only JSON: {\"lines\": {\"the-key\": \"the new sentence\"}}";
export const sayAgainPrompt = (lines: readonly SayFault[]): string => lines.map((each) => `${each.key}: "${each.say}" Wrong: ${each.why}.`).join("\n");

/** An answer with the lines written again put in place. */
export function withSaid(answer: unknown, again: unknown): unknown {
  const rows = (answer as { checks?: unknown } | null)?.checks;
  const lines = (again as { lines?: Record<string, unknown> } | null)?.lines;
  if (!Array.isArray(rows) || !lines || typeof lines !== "object") return answer;
  return { checks: rows.map((row: { key?: unknown } | null) => (typeof row?.key === "string" && typeof lines[row.key] === "string" ? { ...row, say: lines[row.key] } : row)) };
}

/** The checks read and held to the rules, the tried ones first, and why any other was left out. Null where too few hold. `lines` are those whose advice alone is at fault. */
export function readPageChecks(answer: unknown, kind: CheckedKind = "SERVICE"): { checks: PageCheck[] | null; faults: string[]; lines: SayFault[] } {
  const rows = (answer as { checks?: unknown } | null)?.checks;
  if (!Array.isArray(rows)) return { checks: null, faults: ["It isn't a list of checks."], lines: [] };
  const held = new Map(triedFor(kind).map((each) => [each.key, each]));
  const faults: string[] = [];
  const lines: SayFault[] = [];
  for (const row of rows.slice(0, MOST_CHECKS) as Partial<Record<keyof PageCheck, unknown>>[]) {
    const [key, asks, counts, say] = [row?.key, row?.asks, row?.counts, row?.say].map((value) => (typeof value === "string" ? value.trim() : "")) as [string, string, string, string];
    const why = !/^[a-z]+(?:-[a-z]+)*$/.test(key) || held.has(key) ? "its key can't be used"
      : !counts || !say ? "a part is missing"
        : !/^Does `text` [^?]+\?$/.test(asks) ? "it isn't one question about the page's words"
          : null;
    const fault = why ? null : faultIn(say);
    if (fault) lines.push({ key, say, why: fault });
    if (why ?? fault) faults.push(`${key || "One with no key"}: ${why ?? fault}.`);
    else held.set(key, { key, asks, counts, say });
  }
  return { checks: held.size >= triedFor(kind).length + FEWEST_CHECKS ? [...held.values()] : null, faults, lines };
}

const namesPlace = (search: string): boolean => { const { places, near } = namedIn(search, null); return near || places.length > 0; };

/** A page's words as the checks read them: the whole page, with pictures and the addresses behind its links left out. */
export function wordsOfPage(markdown: string): string {
  return markdown.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\n{3,}/g, "\n\n").trim();
}

/**
 * How unlikely a thing must be on the website's page to be called missing, and how likely on the tracked website's to be
 * shown. In 294 answers marked blind on 10 December 2026, nothing that was there scored under 0.52 and one that could be
 * argued either way scored 0.15.
 */
export const PLAINLY_MISSING = 0.25;
export const PLAINLY_THERE = 0.9;

/** An article, by its address: it's read, not bought from, so what a selling page should have isn't looked for on it. */
export const isArticle = (page: string): boolean => /\/(?:blogs?|insights?|news|articles?|guides?|hub|journal|resources|learn)\//i.test(page);

/**
 * The checks to advise on: what the tracked website's page plainly has and the website's own plainly hasn't. An unsure one is
 * never said, and neither is one with no page to compare: a business may hold no certificate to name.
 */
export function missingFrom(checks: readonly PageCheck[], ours: Readonly<Record<string, number>>, theirs: Readonly<Record<string, number>> | null): PageCheck[] {
  return theirs ? checks.filter((check) => (ours[check.key] ?? 1) <= PLAINLY_MISSING && (theirs[check.key] ?? 0) >= PLAINLY_THERE) : [];
}

/**
 * Whether a text says each word of a search, as it's put there or joined to the word beside it: "letter box" is said by
 * "letterbox", and "letterbox" by "letter box" (More Handles, 10 December 2026, told its page of letterboxes never said "box").
 */
function wordsSaid(text: string): (words: readonly string[], at: number) => boolean {
  const tokens = tokensOf(text);
  const held = new Set(pageWords(text));
  const pairs = new Set(tokens.slice(1).map((token, before) => wordOf(`${tokens[before]}${token}`)));
  const joined = new Set([...tokens, ...tokens.map(wordOf)]);
  // "letterboxes" and "boxes" keep an "e" once their "s" is off, so a word is looked for with each ending too.
  const has = (token: string) => token !== "" && [wordOf(token), token, `${token}s`, `${token}es`].some((each) => joined.has(each));
  return (words, at) => {
    const [word] = pageWords(words[at] ?? "");
    if (word === undefined || held.has(word) || pairs.has(word)) return true;
    const beside = [words[at] ?? "", ...(at > 0 ? [`${words[at - 1]}${words[at]}`] : []), ...(at + 1 < words.length ? [`${words[at]}${words[at + 1]}`] : [])];
    return beside.some((each) => has(tokensOf(each).join("")));
  };
}

/**
 * A word that asks what a thing costs, which nobody offers: Ronins was told "If you offer "charges for website maintenance", say
 * so" (10 December 2026). Never "rate" or "charge" alone, which are part of things sold: conversion rate, charge points.
 */
const ASKS_PRICE = /^(?:prices?|pricing|costs?|charges|fees?)$/i;

/**
 * The first search with a word the page never says, where Jev isn't sure the page offers it either: "php web development" on
 * a page that never says PHP. The tracked website's page says the word, or Jev thinks ours doesn't offer it. A word alone
 * proves nothing: "s/w development" is on no page that says "software". One naming a place is passed over, as nobody offers "web
 * design agency london".
 */
export function unsaidSearch(searches: readonly string[], offersOf: (search: string) => number | null, ours: { text: string; title: string }, theirs: string | null): { search: string; word: string; inTitle: boolean } | null {
  const here = wordsSaid(ours.text);
  const there = wordsSaid(theirs ?? "");
  const title = new Set(pageWords(ours.title));
  for (const search of searches) {
    if (namesPlace(search)) continue;
    const offers = offersOf(search) ?? 1;
    if (offers >= PLAINLY_THERE) continue;
    const word = search.split(/\s+/).find((each, at, words) => !ASKS_PRICE.test(each) && !here(words, at) && (there(words, at) || offers < 0.5));
    if (word) return { search, word, inTitle: pageWords(word).some((each) => title.has(each)) };
  }
  return null;
}

/**
 * Whether `offersOf` is worth asking of a search: the page never says one of its words. One whose every word is there is never
 * called unsaid, so nothing is asked.
 */
export const mayBeUnsaid = (search: string, text: string): boolean => { if (namesPlace(search)) return false; const here = wordsSaid(text); return search.split(/\s+/).some((each, at, words) => !ASKS_PRICE.test(each) && !here(words, at)); };

/** Whether a page says the business offers what a search is for, as Jev is asked it (tried on 49 searches, 10 December 2026). */
export const OFFERS_CHECK = {
  key: "offers",
  asks: "Does `text` say that `business` offers what a person typing `search` into Google is looking for?",
  counts: "It counts however it's worded: \"we design brands\" answers \"brand designers\". A wider service that plainly takes it in counts. A place in the search counts only if the page names that place or a wider one around it. It doesn't count where the page never speaks of that service, or only names it in passing as a link to another page.",
} as const;

/** Pages of the website that must have been read before anything is said of them all. */
const OURS_LEAST = 3;
/** Tracked websites' pages that must plainly have a thing before the whole website is told to add it. */
const THEIRS_LEAST = 3;

/** What most of the website's pages plainly lack and several tracked pages have: said once for the website, never page by page. */
export type MissingEverywhere = { check: PageCheck; read: number; none: boolean; examples: string[] };

/** Nothing that was there scored this low in the blind marks, so a thing under it on every page is on none of them. */
const LIKELY_THERE = 0.5;

export function missingEverywhere(checks: readonly PageCheck[], ours: readonly Readonly<Record<string, number>>[], theirs: readonly { page: string; said: Readonly<Record<string, number>> }[]): MissingEverywhere[] {
  return checks.flatMap((check) => {
    const lacking = ours.filter((said) => (said[check.key] ?? 1) <= PLAINLY_MISSING).length;
    const have = theirs.filter((each) => (each.said[check.key] ?? 0) >= PLAINLY_THERE).sort((a, b) => (b.said[check.key] ?? 0) - (a.said[check.key] ?? 0) || a.page.localeCompare(b.page));
    return ours.length >= OURS_LEAST && lacking * 2 > ours.length && have.length >= THEIRS_LEAST ? [{ check, read: ours.length, none: ours.every((said) => (said[check.key] ?? 1) < LIKELY_THERE), examples: have.slice(0, 2).map((each) => each.page) }] : [];
  });
}

/** A check's advice with where to do it first: "On /branding/, share your prices." The page is named, so "on this page" isn't said again. */
export const sayOn = (where: string, check: PageCheck): string => `On ${where}, ${check.say.charAt(0).toLowerCase()}${check.say.slice(1).replace(/ on this page(?=\.?$)/, "")}`;

/** The step for the whole website, in plain sentences. */
export const everywhereSentences = (missing: MissingEverywhere, shop = false): string[] => [
  sayOn(shop ? "each page that shows a range of products" : "each page that sells your work", missing.check),
  `We read ${missing.read} of your pages and didn't find this on ${missing.none ? "any" : "most"} of them.`,
  `See how it's done on ${missing.examples.join(" and ")}.`,
];
