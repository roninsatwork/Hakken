import type { GroupFacts, GroupTopic } from "./topicGroupAdvice";
import { settledPage } from "./topicGroupAdvice";
import { mayAdvise } from "./topicFit";
import { barePage, choicesFor, pageWords, type OwnPageIndex } from "./topicOwnPages";
import { isArticle, sayOn, type PageCheck } from "./topicPageChecks";
import { isQuestion, placeWords, SMALL_WORDS, tokensOf, wordOf } from "./topicWords";

/**
 * What to do for a top-level topic, such as Lighting, as finished steps (topical-authority-points-plan-2026-12-09.md;
 * Anthony, 9 December 2026: "Only the top level topics"). The writer used to choose each step's page as well as its words:
 * it asked More Handles for pages the shop has, named a make it doesn't sell and gave one page three steps. Here each
 * smaller topic is given a page first, those sharing a page become one step, and code writes the step in true sentences.
 *
 * Free of Convex functions, so the run and the tests share one copy.
 */

/** Pages shown to whoever picks a topic's page: the closest by their words, then the closest in its own part of the website. */
export const PAGES_SHOWN = 50;
const IN_SECTION = 15;
/** Steps in one What to do at most. */
export const MOST_STEPS = 6;
/** Searches a step names at most. */
export const STEP_SEARCHES = 4;

/** A topic's page: one the website has, a new one, or none yet (`WAIT`), so it gets no step. */
export type PagePick = { kind: "PAGE"; page: string } | { kind: "NEW" } | { kind: "WAIT" };

export type Search = { search: string; volume: number };
export type PlannedGroup = { key: string; facts: GroupFacts };
export type PlannedStep = {
  groupKey: string;
  /** The page to change, or null for a new one. */
  page: string | null;
  topics: GroupTopic[];
  /** The searches it names, the first the most searched, each with its own figure. Questions are kept apart: a page answers them. */
  searches: Search[];
  questions: Search[];
  keywords: number;
  missing: number;
  /** What it's ordered by, never shown: the figures of its most missed searches, each figure once. */
  worth: number;
  ranked: number;
  /** Of those, the ones in Google's top 3, which get most of the clicks (Anthony, 10 December 2026). */
  top3: number;
  /** The tracked website with the most of the step's keywords in Google's top 3, or ranking for the most where that's level, if it beats yours. */
  leader: { host: string; ranked: number; top3: number; page: string | null } | null;
};

/** The topics a step may come from: what the business sells and misses searches in. */
export const stepTopics = (facts: GroupFacts): GroupTopic[] => facts.topics.filter((topic) => topic.missing > 0 && topic.missed > 0 && mayAdvise(topic));

/**
 * The website's range and service pages closest to a topic, for its page to be picked from. Its own section alone would
 * fill the list: "thumb turn lock" is in Handles, and the shop sells it at "/other-ironmongery/turn-release.html".
 */
export function closestPages(index: OwnPageIndex, keywords: readonly { keyword: string; volume: number }[], section: string | null): string[] {
  const near = choicesFor(index, [keywords], null, PAGES_SHOWN);
  const inside = section === null ? [] : choicesFor(index, [keywords], section, IN_SECTION).filter((page) => barePage(page).split("/")[1] === section);
  const first = near.slice(0, PAGES_SHOWN - IN_SECTION);
  return [...new Set([...first, ...inside, ...near])].slice(0, PAGES_SHOWN);
}

/** A part of an address that lists makes: "/brands/blum", "/buy-by-brand/hettich". */
const BRANDS = /^(?:(?:buy|shop)-by-)?(?:brands?|manufacturers?)$/i;

/** The makes the tracked websites keep a page for and none of the website's own pages names, in an address or a title. */
export function brandsNotSold(groups: readonly PlannedGroup[], index: OwnPageIndex): Set<string> {
  const out = new Set<string>();
  for (const { facts } of groups) for (const topic of facts.topics) for (const site of topic.sites.slice(1)) {
    const parts = barePage(site.page ?? "").split("/");
    const at = parts.findIndex((part) => BRANDS.test(part));
    const name = at < 0 ? [] : pageWords((parts[at + 1] ?? "").replaceAll("-", " "));
    // A make of two words ("carlisle brass") shares its words with things, so only a make of one word is told by it.
    if (name.length === 1 && !index.byWord.has(name[0] as string)) out.add(name[0] as string);
  }
  return out;
}

/** Searches a name must end, each a search without it too ("bathroom lock screwfix"), to be told by that. */
const NAME_ENDS = 8;

/**
 * Names among the searches that aren't the business's, such as "screwfix" or a town it has no page for: a word on none of
 * its pages that people add to the end of searches they make without it.
 */
export const namesNotHeld = (keywords: readonly string[], index: OwnPageIndex): Set<string> => new Set([...placeWords(keywords, NAME_ENDS)].filter((word) => !index.byWord.has(word)));

const namesAny = (words: readonly string[], names: ReadonlySet<string>) => words.some((word) => names.has(word));

/**
 * The page code alone can give a topic: its own, or the range page that ranks for it where that's near it in words too.
 * Ranking isn't enough: the aged pewter range ranks for "black sockets". Any other topic waits for Jev.
 */
export function pageByRules(topic: GroupTopic, index: OwnPageIndex): PagePick {
  const settled = settledPage(topic);
  if (settled) return { kind: "PAGE", page: settled.page };
  const ranking = topic.sites[0]?.page;
  // A make's own range is for that make: "/buy-by-brand/zoo-hardware" ranks for "hardware".
  if (ranking && barePage(ranking).split("/").some((part) => BRANDS.test(part))) return { kind: "WAIT" };
  return ranking && index.ranges.has(barePage(ranking)) && topic.own?.pages.some((page) => barePage(page.page) === barePage(ranking)) ? { kind: "PAGE", page: ranking } : { kind: "WAIT" };
}

const sum = (topics: readonly GroupTopic[], value: (topic: GroupTopic) => number) => topics.reduce((total, topic) => total + value(topic), 0);

function leaderFor(topics: readonly GroupTopic[]): PlannedStep["leader"] {
  const hosts = topics[0]?.sites.slice(1).map((site) => site.host) ?? [];
  const at = (topic: GroupTopic, host: string) => topic.sites.find((site) => site.host === host);
  const [best] = hosts.map((host) => ({ host, ranked: sum(topics, (topic) => at(topic, host)?.ranked ?? 0), top3: sum(topics, (topic) => at(topic, host)?.top3 ?? 0) }))
    .sort((a, b) => b.top3 - a.top3 || b.ranked - a.ranked || a.host.localeCompare(b.host));
  const yours = { ranked: sum(topics, (topic) => topic.sites[0]?.ranked ?? 0), top3: sum(topics, (topic) => topic.sites[0]?.top3 ?? 0) };
  if (!best || best.top3 < yours.top3 || (best.top3 === yours.top3 && best.ranked <= yours.ranked)) return null;
  const strongest = [...topics].sort((a, b) => (at(b, best.host)?.top3 ?? 0) - (at(a, best.host)?.top3 ?? 0) || (at(b, best.host)?.ranked ?? 0) - (at(a, best.host)?.ranked ?? 0))[0];
  return { ...best, page: (strongest && at(strongest, best.host)?.page) ?? null };
}

const spelled = (search: string) => [...new Set(tokensOf(search).filter((token) => !SMALL_WORDS.has(token)).map(wordOf))].sort().join(" ");

/**
 * The searches a step names: each topic's most missed in turn, none for a name in `names` or a tracked website. Each
 * says something new where it can ("web design agency" and "web design company" don't), then other spellings fill the rest.
 */
function searchesFor(topics: readonly GroupTopic[], names: ReadonlySet<string>, volumeOf: (search: string) => number): { searches: Search[]; questions: Search[]; worth: number } {
  const websites = new Set((topics[0]?.sites ?? []).slice(1).map((site) => site.host.replace(/^www\./, "").split(".")[0]?.replaceAll("-", "") ?? ""));
  const usable = (topic: GroupTopic) => (topic.missedSearches ?? []).filter((search) => {
    const words = pageWords(search);
    return words.length > 0 && !search.includes("&") && !namesAny(words, names) && !websites.has(tokensOf(search).join("")) && !tokensOf(search).some((token) => websites.has(token));
  });
  const lists = topics.map(usable);
  const inTurn = Array.from({ length: Math.max(0, ...lists.map((list) => list.length)) }, (_, at) => lists.flatMap((list) => list[at] ?? [])).flat();
  const pick = (from: readonly string[]): Search[] => {
    const out: string[] = [];
    for (const keyOf of [(search: string) => [...pageWords(search)].sort().join(" "), spelled]) {
      const seen = new Set(out.map(keyOf));
      for (const search of from) if (out.length < STEP_SEARCHES && !out.includes(search) && !seen.has(keyOf(search))) { seen.add(keyOf(search)); out.push(search); }
    }
    // Of two searched as often, the shorter is the plainer: "web design agency" before "design website company".
    return out.map((search) => ({ search, volume: volumeOf(search) })).sort((a, b) => b.volume - a.volume || a.search.length - b.search.length);
  };
  // Google gives close spellings one shared figure, so five spellings of "stair handrail" at 33,100 each are 33,100.
  const worth = lists.reduce((total, list) => total + [...new Set(list.map(volumeOf))].reduce((all, volume) => all + volume, 0), 0);
  return { searches: pick(inTurn.filter((search) => !isQuestion(search))), questions: pick(inTurn.filter(isQuestion)).slice(0, 1), worth };
}

/** Whether two topics needing a new page would be one page: every word of one is in the other. */
function samePageNeeded(a: GroupTopic, b: GroupTopic): boolean {
  const [short, long] = [pageWords(a.name), pageWords(b.name)].sort((left, right) => left.length - right.length) as [string[], string[]];
  return short.length > 0 && short.every((word) => long.includes(word));
}

/**
 * Every top-level topic's steps, the most searched first. A topic for a
 * make in `notSold` gets no step, and no step names a search with one or with a name in `names`. A page is in one step on the whole website: topics of
 * other groups that share it join that step, in the group missing the most with it.
 */
export function planSteps(groups: readonly PlannedGroup[], pickOf: (topic: GroupTopic) => PagePick, notSold: ReadonlySet<string>, names: ReadonlySet<string>, volumeOf: (search: string) => number): Map<string, PlannedStep[]> {
  const unnamed = new Set([...notSold, ...names]);
  const onPage = new Map<string, { page: string; held: { groupKey: string; topic: GroupTopic }[] }>();
  const onNew: { groupKey: string; topics: GroupTopic[] }[] = [];
  for (const { key: groupKey, facts } of groups) {
    for (const topic of stepTopics(facts).sort((a, b) => b.missed - a.missed || a.key.localeCompare(b.key))) {
      if (namesAny(pageWords(topic.name), notSold)) continue;
      const pick = pickOf(topic);
      if (pick.kind === "PAGE") {
        const entry = onPage.get(barePage(pick.page)) ?? { page: pick.page, held: [] };
        entry.held.push({ groupKey, topic });
        onPage.set(barePage(pick.page), entry);
      } else if (pick.kind === "NEW") {
        const joined = onNew.find((each) => each.groupKey === groupKey && samePageNeeded(each.topics[0] as GroupTopic, topic));
        if (joined) joined.topics.push(topic);
        else onNew.push({ groupKey, topics: [topic] });
      }
    }
  }
  const out = new Map<string, PlannedStep[]>(groups.map((group) => [group.key, []]));
  const add = (groupKey: string, page: string | null, unsorted: readonly GroupTopic[]) => {
    const topics = [...unsorted].sort((a, b) => b.missed - a.missed || a.key.localeCompare(b.key));
    const { searches, questions, worth } = searchesFor(topics, unnamed, volumeOf);
    if (!searches.length) return;
    out.get(groupKey)?.push({
      groupKey, page, topics, searches, questions, worth,
      keywords: sum(topics, (topic) => topic.keywords), missing: sum(topics, (topic) => topic.missing),
      ranked: sum(topics, (topic) => topic.sites[0]?.ranked ?? 0), top3: sum(topics, (topic) => topic.sites[0]?.top3 ?? 0),
      leader: leaderFor(topics),
    });
  };
  for (const { page, held } of onPage.values()) {
    const missed = new Map<string, number>();
    for (const { groupKey, topic } of held) missed.set(groupKey, (missed.get(groupKey) ?? 0) + topic.missed);
    const [home] = [...missed].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    if (home) add(home[0], page, held.map((each) => each.topic));
  }
  for (const { groupKey, topics } of onNew) add(groupKey, null, topics);
  for (const [key, steps] of out) out.set(key, steps.sort((a, b) => b.worth - a.worth || (a.page ?? "").localeCompare(b.page ?? "")).slice(0, MOST_STEPS));
  return out;
}

const n = (value: number) => value.toLocaleString("en-GB");
const keywords = (value: number) => `${n(value)} ${value === 1 ? "keyword" : "keywords"}`;
const listed = (words: readonly string[]) => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`);
const quoted = (each: Search) => `"${each.search}"`;

/** "You rank for 8 of the 80 keywords, 2 of them in Google's top 3." */
function ranksFor(who: string, ranked: number, of: string, top3: number): string {
  if (ranked === 1) return `${who} 1${of}, ${top3 ? "and it's" : "but not"} in Google's top 3.`;
  return `${who} ${n(ranked)}${of}, ${top3 === ranked ? "all" : top3 ? `${top3 === 1 ? "one" : n(top3)} of them` : "none of them"} in Google's top 3.`;
}

/** "other.example ranks for 26 of the 44, with 20 in Google's top 3." */
function theyRank({ host, ranked, top3 }: NonNullable<PlannedStep["leader"]>, of: number): string {
  const part = ranked === 1 ? (top3 ? "and it's" : "but not") : top3 === ranked ? "all" : `with ${top3 ? (top3 === 1 ? "one" : n(top3)) : "none"}`;
  return `${host} ranks for ${n(ranked)} of the ${n(of)}, ${part} in Google's top 3.`;
}

/**
 * What reading the step's page found (`topicPageChecks.ts`). `gaps`: what the tracked website's page has and ours hasn't,
 * without what most of the website's pages lack (`missingEverywhere`).
 * `unsaid`: a search the page doesn't speak to, and whether the page's title does. `links`: the other websites found linking to the page now, lost links left out, null where that isn't
 * known. `onlyPage`: no other page of the website is on the subject, articles included.
 */
export type StepFound = { gaps: readonly PageCheck[]; unsaid: { search: string; word: string; inTitle: boolean } | null; links: number | null; onlyPage: boolean };

/** The thing a search is for, the kind of seller off its end: "php web development company" is a search for PHP web development. */
function thingIn(search: string): string {
  const words = search.split(/\s+/);
  while (words.length > 1 && !pageWords(words.at(-1) ?? "").length) words.pop();
  return words.join(" ");
}

/** Whether there's a tracked website to compare with at all. */
const tracks = (step: PlannedStep) => (step.topics[0]?.sites.length ?? 0) > 1;

/** Whether the website has more of the step's keywords in Google's top 3 than every tracked website, so other pages come first. */
const isAhead = (step: PlannedStep) => step.top3 > 0 && tracks(step) && !step.leader
  && (step.topics[0]?.sites.slice(1) ?? []).every(({ host }) => sum(step.topics, (topic) => topic.sites.find((site) => site.host === host)?.top3 ?? 0) < step.top3);

/** Who may link to the website: a shop's customers have no website to link from, and its suppliers do. */
const askWhom = (shop: boolean) => (shop ? "suppliers and partners" : "clients and partners");

/**
 * What to do, for a page that has been read: only what it plainly lacks (Anthony, 10 December 2026: "I have quotes for clients
 * on every service line"). "Say what you do for each one" told Ronins to write what most of its pages already said.
 */
function toDo(step: PlannedStep, page: string, found: StepFound, shop: boolean): string[] {
  const { leader } = step;
  const theirs = leader?.page ? `${leader.host}${leader.page === "/" ? "" : leader.page}` : null;
  const article = leader?.page && isArticle(leader.page) ? theirs : null;
  const out: string[] = [];
  found.gaps.forEach((gap, at) => out.push(at ? gap.say : sayOn(page, gap)));
  if (out.length && theirs) out.push(`See ${theirs} for an example.`);
  if (found.unsaid) {
    const { word, inTitle } = found.unsaid;
    const offer = thingIn(found.unsaid.search);
    const sell = shop ? "sell" : "offer";
    out.push(...(inTitle ? [`Say on ${page} that you ${sell} "${offer}".`, `"${word}" is in the page's title, but not in the words on the page.`] : [`If you ${sell} "${offer}", say so on ${page}.`, `The words on the page never say "${word}".`]));
  }
  if (article && found.onlyPage) out.push(`Write an article for people who search ${quoted(step.searches[0] as Search)}.`, `Link it to ${page} and back.`, `${leader?.host} ranks with an article, ${article}.`);
  if (out.length) return out;
  if (isAhead(step)) return [`Put your other pages before ${page} for now.`, "You have more of its keywords in Google's top 3 than any website you track."];
  out.push(`Get more websites to link to ${page}.`);
  if (found.links !== null) out.push(found.links ? `We found ${n(found.links)} that ${found.links === 1 ? "does" : "do"}.` : "We didn't find any that do.");
  return [...out, `Ask ${askWhom(shop)} to link to it from their websites.`];
}

/**
 * A step in whole plain sentences, each true as it stands: what to do first, then why. It gives the figure of one search and
 * never a total, as Google's shared figures make a total too high. A page nobody has read is only to be checked: code can't
 * know what it says. `shop`: the website sells things, not work.
 */
export function stepSentences(step: PlannedStep, shop: boolean, found: StepFound | null = null): string[] {
  const top = step.searches[0] as Search;
  const one = step.searches.length === 1;
  const named = listed(step.searches.map(quoted));
  const first = step.page && found ? toDo(step, step.page, found, shop) : [];
  const ahead = !!first[0]?.startsWith("Put your other pages");
  const out = !step.page ? [`Make one new page for ${named}.`, `${shop ? "Show what you sell" : "Say what you do"} for ${one ? "it" : "each one"}.`]
    : found ? [...first, ...(ahead || (one && found.unsaid) ? [] : [`${first[0]?.startsWith("Write an article") ? "The article" : "Your page"} could come up for ${named}.`])]
      : [`Check that ${step.page} covers ${named}.`];
  const [question] = step.questions;
  if (question && !found) out.push(`${step.page ? "Check that it answers" : "Answer"} ${quoted(question)}${step.page ? "" : " there"} too.`);
  if (top.volume > 0 && !ahead) out.push(`People search ${quoted(top)} ${n(top.volume)} times a month, and you don't rank for it.`);
  // A step for one keyword has said already that you don't rank for it.
  const single = step.keywords === 1 && !step.ranked;
  if (!single) out.push(step.ranked ? ranksFor("You rank for", step.ranked, ahead ? ` of its ${keywords(step.keywords)}` : ` of the ${keywords(step.keywords)} like ${one ? "this" : "these"}`, step.top3) : `You rank for none of the ${keywords(step.keywords)} like ${one ? "this" : "these"}.`);
  if (step.leader) {
    out.push(single ? `${step.leader.host} ranks for it, ${step.leader.top3 ? "" : "but not "}in Google's top 3.` : theyRank(step.leader, step.keywords));
    if (!found && step.leader.page && step.leader.page !== "/") out.push(`Compare your page with ${step.leader.host}${step.leader.page}.`);
  } else if (found && !single && tracks(step) && !isAhead(step)) out.push(step.top3 ? `No website you track has more of the ${n(step.keywords)} in Google's top 3.` : `No website you track has any of the ${n(step.keywords)} in Google's top 3 either.`);
  return out;
}

/** A step as a What to do page shows it: its first sentence as the heading, then its paragraphs. */
export type WrittenStep = { title: string; paragraphs: string[] };
/** `found` is null where its page, or the one it would be compared with, couldn't be read or checked: it's then only to be checked. */
export type ReadStep = { step: PlannedStep; found: StepFound | null };

const asTitle = (sentence: string) => sentence.replace(/\.$/, "");
const whyAt = (sentences: readonly string[]) => sentences.findIndex((each, at) => at > 0 && /^(?:Your page could|The article could|People search|You rank)/.test(each));

/**
 * One top-level topic's What to do: what to fix or check first, then the pages that need links in one
 * step, as the advice is the same for each, then the pages that can wait.
 */
export function writtenSteps(steps: readonly ReadStep[], shop: boolean): WrittenStep[] {
  const all = steps.map(({ step, found }) => ({ step, found, said: stepSentences(step, shop, found) }));
  const isLinks = (said: readonly string[]) => !!said[0]?.startsWith("Get more websites");
  const isWaiting = (said: readonly string[]) => !!said[0]?.startsWith("Put your other pages");
  const written = (said: readonly string[]): WrittenStep => {
    const why = whyAt(said);
    const parts = why < 0 ? [said.slice(1)] : [said.slice(1, why), said.slice(why)];
    return { title: asTitle(said[0] ?? ""), paragraphs: parts.filter((part) => part.length).map((part) => part.join(" ")) };
  };
  const links = all.filter(({ said }) => isLinks(said));
  const joined: WrittenStep[] = links.length < 2 ? links.map(({ said }) => written(said)) : [{
    title: `Get more websites to link to these ${links.length} pages`,
    paragraphs: [`Ask ${askWhom(shop)} to link to them from their websites.`, ...links.map(({ step, found, said }) => [
      ...(!found || found.links === null ? [] : [found.links ? `We found ${n(found.links)} ${found.links === 1 ? "website that links" : "websites that link"} to ${step.page}.` : `We didn't find any websites that link to ${step.page}.`]),
      // With no sentence on its links to name the page, the next one does.
      ...said.slice(whyAt(said)).map((each) => (!found || found.links === null ? each.replace(/^Your page could/, `${step.page} could`) : each)),
    ].join(" "))],
  }];
  return [...all.filter(({ said }) => !isLinks(said) && !isWaiting(said)).map(({ said }) => written(said)), ...joined, ...all.filter(({ said }) => isWaiting(said)).map(({ said }) => written(said))];
}
