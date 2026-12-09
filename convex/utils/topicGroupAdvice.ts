import { fillFacts, formatFact, type Fact } from "./insightFacts";
import { searchFamily } from "./searchFamilies";
import { mayAdvise, type TopicFit } from "./topicFit";
import { WRITING_RULES, fact, lineFaults, namedAddresses, samePage, type LineFault } from "./topicalAuthority";

/**
 * What to do for a group of topics, such as Web design (Anthony, 9 December 2026: the groups are the main topics, and
 * "only create what to do for the main topics pages leaving the report shorter and we can go into more detail"). Code
 * picks the three topics worth most and finds the group's figures. The Topical Authority specialist writes one paragraph
 * on where the website stands and one for each topic, every figure named by its key and checked. It's the only advice on
 * a topic, so each step is written from the searches the website misses most too.
 *
 * Free of Convex functions, so the run and the tests share one copy.
 */

/** A topic of the group as the build saved it: your website's figures first in `sites`, then each tracked website's. */
export type GroupTopic = {
  key: string;
  name: string;
  keywords: number;
  searches: number;
  /** Keywords a tracked website ranks for and your website doesn't, and the searches a month on them. */
  missing: number;
  missed: number;
  /** Whether the business sells it: absent where nothing was asked. */
  fit?: TopicFit;
  /** The most searched keywords a tracked website ranks for and your website doesn't, for a picked topic. */
  missedSearches?: string[];
  sites: { host: string; ranked: number; top10: number; page: string | null }[];
};

export type GroupFacts = { host: string; group: string; tracked: string[]; topics: GroupTopic[] };

/** A step: the topic, your page for it (null where none ranks, so it needs one), and the specialist's paragraph. */
export type GroupStep = { topicKey: string; topic: string; page: string | null; paragraph: string };
export type GroupAdvice = { stand: string; steps: GroupStep[] };

/** Topics a group's What to do names at most: "These three topics miss the most searches" (the canvas, 9 December 2026). */
export const GROUP_STEPS = 3;

/** The tracked website ranking for the most of a topic's keywords, where it ranks for more than your website. */
export function leaderOf(topic: GroupTopic): GroupTopic["sites"][number] | null {
  const yours = topic.sites[0]?.ranked ?? 0;
  const best = topic.sites.slice(1).sort((a, b) => b.ranked - a.ranked || b.top10 - a.top10 || a.host.localeCompare(b.host))[0];
  return best && best.ranked > yours ? best : null;
}

/** A topic missing fewer searches a month than this is a step only where no topic in the group misses more. */
export const STEP_LEAST_MISSED = 100;

/** Searches named to the writer for each picked topic, at most. */
export const MISSED_SEARCHES = 6;

/** The most searched keywords a tracked website ranks for and your website (site 0) doesn't, each search once however it's spelled. */
export function missedSearches(rows: readonly { keyword: string; volume: number; places?: readonly { site: number }[] }[]): string[] {
  const seen = new Set<string>();
  return rows
    .filter((row) => !!row.places?.length && !row.places.some((place) => place.site === 0))
    .sort((a, b) => b.volume - a.volume || a.keyword.localeCompare(b.keyword))
    .filter((row) => { const family = searchFamily(row.keyword, row.volume); return !seen.has(family) && !!seen.add(family); })
    .slice(0, MISSED_SEARCHES)
    .map((row) => row.keyword);
}

/**
 * The topics a group's steps are about: only what the business sells (`topicFit.mayAdvise`), those a tracked website ranks
 * for more of than your website, the most missed searches first. Where fewer than three, the topics you miss most
 * searches in fill the rest.
 */
export function groupPicks(facts: GroupFacts): GroupTopic[] {
  const missing = facts.topics.filter((topic) => topic.missing > 0 && mayAdvise(topic));
  const worth = missing.filter((topic) => topic.missed >= STEP_LEAST_MISSED);
  const byMissed = [...(worth.length ? worth : missing)].sort((a, b) => b.missed - a.missed || b.missing - a.missing || a.key.localeCompare(b.key));
  const led = byMissed.filter((topic) => leaderOf(topic));
  return [...led, ...byMissed.filter((topic) => !led.includes(topic))].slice(0, GROUP_STEPS);
}

const sum = (topics: readonly GroupTopic[], value: (topic: GroupTopic) => number) => topics.reduce((total, topic) => total + value(topic), 0);
const rankedBy = (topic: GroupTopic, host: string) => topic.sites.find((site) => site.host === host)?.ranked ?? 0;

/** The tracked website ranking for the most of the group's keywords, or null where none ranks for any. */
export function groupLeader(facts: GroupFacts): string | null {
  const [best] = facts.tracked.map((host) => ({ host, ranked: sum(facts.topics, (topic) => rankedBy(topic, host)) })).sort((a, b) => b.ranked - a.ranked || a.host.localeCompare(b.host));
  return best && best.ranked > 0 ? best.host : null;
}

/** Every figure the group's What to do may name, by its key: the group's, each website's and each picked topic's ("t1"). */
export function groupFacts(facts: GroupFacts, picks: readonly GroupTopic[]): Fact[] {
  const { topics, group, host } = facts;
  const out: Fact[] = [
    fact("group.topics", topics.length, `topics in ${group}`),
    fact("group.keywords", sum(topics, (topic) => topic.keywords), `keywords in ${group}'s topics`),
    fact("group.searches", sum(topics, (topic) => topic.searches), `searches a month on ${group}'s keywords`),
    fact("you.missing", sum(topics, (topic) => topic.missing), `of ${group}'s keywords a tracked website ranks for and ${host} doesn't`),
    fact("you.missed", sum(topics, (topic) => topic.missed), "searches a month on them"),
  ];
  for (const each of [host, ...facts.tracked]) {
    const key = each === host ? "you" : each;
    out.push(
      fact(`${key}.ranked`, sum(topics, (topic) => rankedBy(topic, each)), `of ${group}'s keywords ${each} ranks for`),
      fact(`${key}.top10`, sum(topics, (topic) => topic.sites.find((site) => site.host === each)?.top10 ?? 0), `of them ${each} is on Google's page one for`),
      fact(`${key}.topics`, topics.filter((topic) => rankedBy(topic, each) > 0).length, `of ${group}'s topics ${each} ranks in`),
    );
  }
  picks.forEach((topic, at) => {
    const id = `t${at + 1}`;
    const leader = leaderOf(topic);
    out.push(
      fact(`${id}.keywords`, topic.keywords, `keywords in ${topic.name}`),
      fact(`${id}.searches`, topic.searches, `searches a month on ${topic.name}'s keywords`),
      fact(`${id}.you`, topic.sites[0]?.ranked ?? 0, `of ${topic.name}'s keywords ${host} ranks for`),
      fact(`${id}.top10`, topic.sites[0]?.top10 ?? 0, `of them ${host} is on Google's page one for`),
      fact(`${id}.missing`, topic.missing, `of ${topic.name}'s keywords a tracked website ranks for and ${host} doesn't`),
      fact(`${id}.missed`, topic.missed, "searches a month on them"),
      ...(leader ? [fact(`${id}.leader`, leader.ranked, `of ${topic.name}'s keywords ${leader.host} ranks for`), fact(`${id}.leaderTop10`, leader.top10, `of them ${leader.host} is on Google's page one for`)] : []),
    );
  });
  return out;
}

const line = (entry: Fact) => `[[${entry.key}]] = ${formatFact(entry)}: ${entry.label}`;

/** The short list the group's What to do is written from: its figures by key, then each picked topic and its page. */
export function groupPrompt(facts: GroupFacts, picks: readonly GroupTopic[], held: readonly Fact[]): string {
  const byKey = new Map(held.map((entry) => [entry.key, entry]));
  const said = (keys: readonly string[], indent = "") => keys.map((key) => byKey.get(key)).filter((entry): entry is Fact => !!entry).map((entry) => `${indent}${line(entry)}`);
  const leader = groupLeader(facts);
  const lines = [
    `The website: ${facts.host}. The group of topics: ${facts.group}. Its tracked websites: ${facts.tracked.join(", ")}.`,
    "Where the website stands in the group, each figure by its key:",
    ...said(["group.topics", "group.keywords", "group.searches", "you.ranked", "you.top10", "you.topics", "you.missing", "you.missed"]),
  ];
  if (leader) lines.push(`${leader}, the tracked website that ranks for the most of the group's keywords:`, ...said([`${leader}.ranked`, `${leader}.top10`, `${leader}.topics`], "  "));
  lines.push("The topics to work on, the most missed searches first. Write one step for each, in this order:");
  picks.forEach((topic, at) => {
    const id = `t${at + 1}`;
    const page = topic.sites[0]?.page ?? null;
    const top = leaderOf(topic);
    lines.push(
      `${id} ${topic.name} | ${page ? `its page: ${page}, the page of your website that ranks for the most of its keywords` : "no page of your website ranks for it, so it needs a new page"}`,
      ...(top ? [`  the tracked website that ranks for the most of its keywords: ${top.host}${top.page ? `, with ${top.host}${top.page}` : ""}`] : ["  no tracked website ranks for more of its keywords than your website"]),
      ...said([`${id}.keywords`, `${id}.searches`, `${id}.you`, `${id}.top10`, `${id}.missing`, `${id}.missed`, `${id}.leader`, `${id}.leaderTop10`], "  "),
      ...(topic.missedSearches?.length ? [`  the searches your website misses most here, the most searched first: ${topic.missedSearches.map((search) => `"${search}"`).join(", ")}`] : []),
    );
  });
  return lines.join("\n");
}

export const GROUP_FORMAT = [
  "Write what to do in the group of topics. Reply with only JSON: {\"stand\": one paragraph, \"steps\": [{\"topic\": \"t1\", \"paragraph\": one paragraph}]}.",
  "\"stand\": where the website stands in the group against its tracked websites, and why these topics come first. The only reason is that they're the topics the business sells where the website misses the most searches: never give another.",
  "\"steps\": one for each topic listed, in the order given. Each says what to change on the topic's page, or the new page it needs, against which tracked website, and why it's worth it. This is the only advice the reader gets on the topic, so be clear what the page should cover: name one to three of the searches listed for it, in quotation marks exactly as listed, and say what the page must answer for them. Leave out a listed search that names another company or that the business doesn't sell. A topic's name is its most searched keyword, so never read more into it than its searches show.",
  "Each topic is one page. Never split a topic into smaller topics or pages.",
  ...WRITING_RULES,
].join("\n");

/** The answer as the specialist gave it, its figures still keys: what its lines are mended in and checked again. */
export type GroupAnswer = { stand: string; steps: Array<{ topic: string; paragraph: string }> };

/** The answer checked: `whole` asks for it again whole (a step missing), `lines` asks again for only those lines. */
export type GroupChecked = { advice: GroupAdvice | null; faults: string[]; whole: string[]; lines: LineFault[]; raw: GroupAnswer | null };

/** What a line has in quotation marks, with a comma or full stop that fell inside them taken off. */
const quotedIn = (line: string) => [...line.matchAll(/"([^"]+)"|\u201c([^\u201d]+)\u201d/g)].map((match) => (match[1] ?? match[2] ?? "").trim().replace(/[.,]+$/, "")).filter(Boolean);

const text = (value: unknown) => (typeof value === "string" ? value.trim().slice(0, 2000) : "");

/** Where the checks name each line, so a mended line goes back in its place. */
export const STAND_WHERE = "Where you stand";
export const stepWhere = (at: number) => `Step ${at + 1}`;

/** The answer read and checked, every figure filled in from its key. */
export function checkGroupAdvice(answer: unknown, facts: GroupFacts, picks: readonly GroupTopic[], held: ReadonlyMap<string, Fact>): GroupChecked {
  const raw = answer as { stand?: unknown; steps?: unknown } | null;
  if (!raw || typeof raw !== "object") return { advice: null, faults: ["The answer isn't JSON."], whole: ["The answer isn't JSON."], lines: [], raw: null };
  const faults: string[] = [];
  const whole: string[] = [];
  const lines: LineFault[] = [];
  // A topic's name in quotation marks is a name, never a figure typed.
  const names = new Set([...facts.topics.map((topic) => topic.name), ...picks.flatMap((topic) => topic.missedSearches ?? [])].map((name) => name.toLowerCase()));
  const pages = new Set<string>(["/"]);
  for (const topic of facts.topics) for (const site of topic.sites) if (site.page) pages.add(samePage(site.page));
  const check = (where: string, words: string) => {
    const found = [...lineFaults(where, words, held, true, names)];
    const unknown = namedAddresses(words).filter((address) => !pages.has(samePage(address.path))).map((address) => `${address.host ?? ""}${address.path}`);
    if (unknown.length) found.push(`${where} names ${[...new Set(unknown)].join(", ")}, which isn't in the facts: name only pages the facts list.`);
    const quoted = quotedIn(words).filter((name) => !names.has(name.toLowerCase()));
    if (quoted.length) found.push(`${where} quotes ${quoted.map((name) => `"${name}"`).join(", ")}, which isn't a search or topic listed: quote only those, exactly as listed.`);
    if (found.length) lines.push({ where, text: words, paragraph: true, faults: found });
    faults.push(...found);
  };
  const stand = text(raw.stand);
  if (!stand) {
    whole.push('"stand" is missing.');
    faults.push('"stand" is missing.');
  } else check(STAND_WHERE, stand);
  const items = (Array.isArray(raw.steps) ? raw.steps : []) as Array<Record<string, unknown>>;
  const written: GroupAnswer["steps"] = [];
  const steps: GroupStep[] = [];
  picks.forEach((topic, at) => {
    const id = `t${at + 1}`;
    const item = items.find((entry) => entry?.topic === id) ?? items[at];
    const paragraph = text(item?.paragraph);
    if (!paragraph) {
      whole.push(`There's no step for ${id} ${topic.name}.`);
      faults.push(`There's no step for ${id} ${topic.name}.`);
    } else check(stepWhere(at), paragraph);
    written.push({ topic: id, paragraph });
    steps.push({ topicKey: topic.key, topic: topic.name, page: topic.sites[0]?.page ?? null, paragraph: fillFacts(paragraph, held).text });
  });
  return { advice: stand ? { stand: fillFacts(stand, held).text, steps: steps.filter((step) => step.paragraph) } : null, faults, whole, lines, raw: { stand, steps: written } };
}

/** The answer as written with each mended line in its place: nothing else moves. */
export function mendGroupAdvice(answer: GroupAnswer, fixes: ReadonlyMap<string, string>): GroupAnswer {
  return {
    stand: fixes.get(STAND_WHERE) ?? answer.stand,
    steps: answer.steps.map((step, at) => ({ ...step, paragraph: fixes.get(stepWhere(at)) ?? step.paragraph })),
  };
}

/**
 * A group's standing, as its What to do depends on it: what code would hand the specialist. Last month's What to do is
 * carried on while this is the same, so a month where nothing moved asks nothing.
 */
export function groupStanding(facts: GroupFacts, picks: readonly GroupTopic[]): string {
  return JSON.stringify({ facts: groupFacts(facts, picks).map((entry) => [entry.key, entry.value]), picks: picks.map((topic) => [topic.key, topic.sites[0]?.page ?? null, topic.missedSearches ?? []]) });
}

/** What is always added to the specialist's brief, shown read-only on its Instructions page. */
export const TOPICAL_FIXED = [
  "Each run reads the global wiki's short pages on topical authority, learnt from the Reading room articles ticked \"Teaches the agents\", as other people's words to learn the method from, never to copy. Its log names the pages it read, or says the wiki has none yet.",
  GROUP_FORMAT,
].join("\n\n");
