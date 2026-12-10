import type { GroupTopic } from "./topicGroupAdvice";
import { bareHost } from "./topicMapBatches";
import { barePage, pageWords, type OwnPage, type OwnPageIndex } from "./topicOwnPages";
import { everywhereSentences, isArticle, mayBeUnsaid, missingEverywhere, missingFrom, unsaidSearch, type PageCheck } from "./topicPageChecks";
import { pageAsk, pickFrom, searchAsk, searchesOnPage, settledBySearches, tornBetween, type Business, type PageAsk, type PageSaid, type SearchAsk } from "./topicPagePick";
import { brandsNotSold, namesNotHeld, pageByRules, planSteps, stepTopics, writtenSteps, type PagePick, type PlannedGroup, type PlannedStep, type ReadStep, type StepFound, type WrittenStep } from "./topicSteps";
import { WHOLE_WEBSITE } from "./topicCounts";

/**
 * The monthly build's What to do from what's known so far (topical-authority-points-plan-2026-12-09.md): which topics Jev is
 * asked about, the steps its answers make, the pages to read for them and the words saved. `topicAdviceRun.ts` asks and reads,
 * saving each answer. Everything here is worked out again from those answers, so a step begun again asks nothing twice.
 *
 * Free of Convex functions, so the run and the tests share one copy.
 */

/** A group with the part of a shop's website it is, such as "lighting". Null where the groups aren't the website's own parts. */
export type WorkGroup = PlannedGroup & { section: string | null };
export type Keyword = { keyword: string; topicKey?: string; volume: number };
export type StepWork = {
  groups: readonly WorkGroup[];
  index: OwnPageIndex;
  keywords: readonly Keyword[];
  /** Each topic's most missed searches, the most searched first. */
  missed: ReadonlyMap<string, readonly string[]>;
  business: Business;
};
/** Jev's answers so far. Null where it gave none. */
export type StepAnswers = { pageOf: (topicKey: string) => PageSaid | null; likelyOf: (topicKey: string, page: string, search: string) => number | null };

/**
 * Topics Jev is asked about for one website, at most: the most missed of each group in turn. More Handles, a large shop, has
 * 461. One past it gets no step.
 */
export const TOPICS_ASKED = 600;
/** A topic's most missed searches checked against its page. */
const SEARCHES_CHECKED = 3;

/** The topics that may get a step, each group's most missed in turn, and how many are past the limit. */
export function topicsAsked(groups: readonly WorkGroup[]): { asked: { topic: GroupTopic; section: string | null }[]; past: number } {
  const lists = groups.map((group) => stepTopics(group.facts).sort((a, b) => b.missed - a.missed || a.key.localeCompare(b.key)).map((topic) => ({ topic, section: group.section })));
  const inTurn = Array.from({ length: Math.max(0, ...lists.map((list) => list.length)) }, (_, at) => lists.flatMap((list) => list[at] ?? [])).flat();
  return { asked: inTurn.slice(0, TOPICS_ASKED), past: Math.max(0, inTurn.length - TOPICS_ASKED) };
}

export const searchKey = (topicKey: string, page: string, search: string) => `${topicKey}::${barePage(page)}::${search}`;

const membersOf = (keywords: readonly Keyword[]): Map<string, Keyword[]> => {
  const out = new Map<string, Keyword[]>();
  for (const row of keywords) {
    if (!row.topicKey) continue;
    const held = out.get(row.topicKey);
    if (held) held.push(row);
    else out.set(row.topicKey, [row]);
  }
  return out;
};

/** The ask for each topic's page. */
export function pageAsks(work: StepWork): PageAsk[] {
  const members = membersOf(work.keywords);
  return topicsAsked(work.groups).asked.flatMap(({ topic, section }) => pageAsk(topic.key, members.get(topic.key) ?? [], section, work.index, work.business) ?? []);
}

/**
 * The page of each topic by Jev's answers, or by code's own rules where there's none. One that needs a new page waits: Jev was
 * sure of that for none of 532 topics, and steps asking for pages the website had are what this replaced.
 */
const picksOf = (work: StepWork, answers: StepAnswers): Map<string, PagePick> =>
  new Map(topicsAsked(work.groups).asked.map(({ topic }) => [topic.key, pickFrom(answers.pageOf(topic.key), pageByRules(topic, work.index))]));

const asksFor = (work: StepWork, topicKey: string, page: string, searches: readonly string[]): SearchAsk[] =>
  searches.map((search) => searchAsk(searchKey(topicKey, page, search), search, page, work.index, work.business));

/** Whether each topic's most missed searches belong on the page picked for it. */
export const searchAsks = (work: StepWork, answers: StepAnswers): SearchAsk[] =>
  [...picksOf(work, answers)].flatMap(([key, pick]) => (pick.kind === "PAGE" ? asksFor(work, key, pick.page, (work.missed.get(key) ?? []).slice(0, SEARCHES_CHECKED)) : []));

type Settled = { page: string; searches: string[] };

function planWith(work: StepWork, settled: ReadonlyMap<string, Settled>): Map<string, PlannedStep[]> {
  const groups = work.groups.map(({ key, facts }) => ({ key, facts: { ...facts, topics: facts.topics.map((topic) => ({ ...topic, missedSearches: settled.get(topic.key)?.searches ?? [] })) } }));
  const volume = new Map(work.keywords.map((row) => [row.keyword, row.volume]));
  const pickOf = (topic: GroupTopic): PagePick => { const held = settled.get(topic.key); return held ? { kind: "PAGE", page: held.page } : { kind: "WAIT" }; };
  return planSteps(groups, pickOf, brandsNotSold(groups, work.index), namesNotHeld(work.keywords.map((row) => row.keyword), work.index), (search) => volume.get(search) ?? 0);
}

function settledFirst(work: StepWork, answers: StepAnswers): Map<string, Settled> {
  const out = new Map<string, Settled>();
  for (const [key, pick] of picksOf(work, answers)) {
    if (pick.kind !== "PAGE") continue;
    const searches = searchesOnPage((work.missed.get(key) ?? []).slice(0, SEARCHES_CHECKED), (search) => answers.likelyOf(key, pick.page, search));
    if (searches.length) out.set(key, { page: pick.page, searches });
  }
  return out;
}

const emptyTopics = (work: StepWork, plan: ReadonlyMap<string, readonly PlannedStep[]>) => {
  const empty = new Set(work.groups.filter((group) => !plan.get(group.key)?.length).map((group) => group.key));
  return topicsAsked(work.groups.filter((group) => empty.has(group.key))).asked.map(({ topic }) => topic.key);
};

/** For a group left with no step, each missed search against the two pages Jev was torn between. */
export const tornAsks = (work: StepWork, answers: StepAnswers): SearchAsk[] =>
  emptyTopics(work, planWith(work, settledFirst(work, answers))).flatMap((key) => tornBetween(answers.pageOf(key)).flatMap((page) => asksFor(work, key, page, work.missed.get(key) ?? [])));

/** Every group's steps, once every ask above has been answered or given up on. */
export function planFrom(work: StepWork, answers: StepAnswers): Map<string, PlannedStep[]> {
  const settled = settledFirst(work, answers);
  const first = planWith(work, settled);
  let more = false;
  for (const key of emptyTopics(work, first)) {
    const got = settledBySearches(tornBetween(answers.pageOf(key)), work.missed.get(key) ?? [], (page, search) => answers.likelyOf(key, page, search));
    if (!got) continue;
    settled.set(key, got);
    more = true;
  }
  return more ? planWith(work, settled) : first;
}

/** One name for a page of any website, however its address is written. */
export const pageId = (host: string, page: string): string => `${bareHost(host)}${barePage(page) === "/" ? "" : barePage(page)}`;

export type PageToRead = { id: string; host: string; page: string; ours: boolean; article: boolean };

/** The pages to read for the steps: each step's own, and the page of the tracked website that does best. */
export function pagesToRead(host: string, plan: ReadonlyMap<string, readonly PlannedStep[]>): PageToRead[] {
  const out = new Map<string, PageToRead>();
  const add = (of: string, page: string, ours: boolean) => { const id = pageId(of, page); if (!out.has(id)) out.set(id, { id, host: of, page, ours, article: !ours && isArticle(page) }); };
  for (const step of [...plan.values()].flat()) {
    if (step.page) add(host, step.page, true);
    if (step.page && step.leader?.page) add(step.leader.host, step.leader.page, false);
  }
  return [...out.values()];
}

/** What reading the pages gave: each page's words, Jev's answers on them and the links to them. */
export type PagesRead = {
  host: string;
  checks: readonly PageCheck[];
  textOf: (id: string) => string | null;
  /** How likely each check is a yes on a page, by its key. Null where Jev didn't answer for it. */
  checkedOf: (id: string) => Readonly<Record<string, number>> | null;
  offersOf: (id: string, search: string) => number | null;
  linksOf: (page: string) => number | null;
  /** Every page of the website, its articles too. */
  ownPages: readonly OwnPage[];
};

/** The searches worth asking about on each step's own page. */
export const offerAsks = (host: string, plan: ReadonlyMap<string, readonly PlannedStep[]>, textOf: (id: string) => string | null): { id: string; search: string }[] =>
  [...plan.values()].flat().flatMap((step) => {
    const id = step.page ? pageId(host, step.page) : null;
    const text = id ? textOf(id) : null;
    return id && text ? step.searches.filter(({ search }) => mayBeUnsaid(search, text)).map(({ search }) => ({ id, search })) : [];
  });

const asTitle = (sentence: string) => sentence.replace(/\.$/, "");

export type SavedSteps = { groupKey: string; steps: WrittenStep[]; stepsIn?: string };

/**
 * Each group's What to do as it's saved, and the whole website's. A step whose page, or the page it's compared with, couldn't be
 * read or checked is never told what it lacks or that links are the trouble: it's only to be checked.
 */
export function whatToDo(work: Pick<StepWork, "groups" | "index">, plan: ReadonlyMap<string, readonly PlannedStep[]>, read: PagesRead): SavedSteps[] {
  const { shop } = work.index;
  const checked = pagesToRead(read.host, plan).flatMap((page) => { const said = read.checkedOf(page.id); return said ? [{ ...page, said }] : []; });
  const shown = (page: PageToRead) => `${page.host}${page.page === "/" ? "" : page.page}`;
  const everywhere = missingEverywhere(read.checks, checked.filter((page) => page.ours).map((page) => page.said), checked.filter((page) => !page.ours && !page.article).map((page) => ({ page: shown(page), said: page.said })));
  const said = new Set(everywhere.map((each) => each.check.key));
  const own = new Map<string, Set<string>>();
  for (const { page, title } of read.ownPages) own.set(barePage(page), new Set([...(own.get(barePage(page)) ?? []), ...pageWords(page.replace(/[-/]/g, " ")), ...pageWords(title ?? "")]));
  const pagesWith = new Map<string, number>();
  for (const words of own.values()) for (const word of words) pagesWith.set(word, (pagesWith.get(word) ?? 0) + 1);
  const titles = new Map(read.ownPages.flatMap(({ page, title }) => (title ? [[barePage(page), title] as const] : [])));

  const foundOn = (step: PlannedStep): StepFound | null => {
    if (!step.page) return null;
    const id = pageId(read.host, step.page);
    const text = read.textOf(id);
    const ours = read.checkedOf(id);
    if (!text || !ours) return null;
    const leader = step.leader?.page ? { id: pageId(step.leader.host, step.leader.page), article: isArticle(step.leader.page) } : null;
    const theirs = leader && !leader.article ? read.checkedOf(leader.id) : null;
    if (leader && !leader.article && !theirs) return null;
    const here = own.get(barePage(step.page));
    return {
      gaps: missingFrom(read.checks, ours, theirs).filter((check) => !said.has(check.key)),
      unsaid: unsaidSearch(step.searches.map((each) => each.search), (search) => read.offersOf(id, search), { text, title: titles.get(barePage(step.page)) ?? "" }, leader ? read.textOf(leader.id) : null),
      links: read.linksOf(step.page),
      onlyPage: step.searches.some(({ search }) => pageWords(search).some((word) => !!here?.has(word) && pagesWith.get(word) === 1)),
    };
  };

  // The group whose step holds each topic, for a group whose topics all went into another's.
  const groupOf = new Map([...plan].flatMap(([key, steps]) => steps.flatMap((step) => step.topics.map((topic) => [topic.key, key] as const))));
  const elsewhere = (group: WorkGroup): string | undefined => {
    const missed = new Map<string, number>();
    for (const topic of stepTopics(group.facts)) { const at = groupOf.get(topic.key); if (at && at !== group.key) missed.set(at, (missed.get(at) ?? 0) + topic.missed); }
    return [...missed].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0];
  };
  const website = everywhere.map((each) => { const [title = "", ...rest] = everywhereSentences(each, shop); return { title: asTitle(title), paragraphs: [rest.join(" ")] }; });
  return [{ groupKey: WHOLE_WEBSITE, steps: website }, ...work.groups.map((group) => {
    const steps = writtenSteps((plan.get(group.key) ?? []).map((step): ReadStep => ({ step, found: foundOn(step) })), shop);
    const stepsIn = steps.length ? undefined : elsewhere(group);
    return { groupKey: group.key, steps, ...(stepsIn ? { stepsIn } : {}) };
  })];
}
