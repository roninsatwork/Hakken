import type { FunctionReturnType } from "convex/server";
import type { api } from "@/convex/_generated/api";
import { OTHER_GROUP } from "@/convex/utils/topicCounts";
import { CHART_SERIES_ORANGE } from "@/src/ui/components/charts/chartPalette";
import { RIVAL_COLOURS } from "@/src/ui/components/charts/SiteCharts";
import { checkedSpan } from "./group/groupData";

/**
 * The Topics screens' model (the Topics canvas, `docs/plans/assets/insights-topics/main.tsx.txt`, signed off on
 * 6 December 2026): a website's newest topic build in the shapes the canvas drew from, so its screens read the same.
 * A website covers a topic as far as it ranks for its keywords: its cover is the share of the topic's keywords
 * Visibility's check found it for, the same check for every website, so they're compared alike.
 */

export type TopicsHome = FunctionReturnType<typeof api.topicScreens.topicsHome>;

/** A website's figures in a topic. `traffic`: the visits a month its keywords there are estimated to bring. */
export type SiteFigures = { ranked: number; top3: number; traffic: number; best: number | null; share: number | null; page: string | null; pages: number };
export type Topic = {
  id: string;
  name: string;
  /** Its group's name, and key. */
  subject: string;
  groupKey: string;
  from: "pages" | "ai";
  /** Its keywords, and the searches a month they bring. */
  searches: number;
  volume: number;
  sites: Record<string, SiteFigures>;
  /** The tracked website covering it most. */
  leader: string | null;
  missing: number;
  missingVolume: number;
};
export type Group = Topic & { topics: Topic[] };

export type TopicsModel = {
  host: string;
  /** The websites compared that rank in a topic, the company's own first, and the tracked websites ranking in none yet, left out. */
  sites: string[];
  tracked: string[];
  unchecked: string[];
  /** Tracked websites in no figure because they weren't in the last check, the day they join, and any past the most compared. */
  waiting: { hosts: string[]; day: string | null; cut: string[] };
  topics: Topic[];
  /** Topics outside the business, such as cheap flights, left out of every figure. */
  offTopics: number;
  groups: Group[];
  /** Topics sharing ranking pages, by their place in `topics`, each pair once. */
  links: { a: number; b: number; shared: number }[];
  pageCounts: { all: Record<string, number>; groups: Record<string, Record<string, number>> };
  colour: Record<string, string>;
  rankedOn: string | null;
  /** The oldest and newest check among the places of the websites compared, when the build saved them. */
  checked: { from: string; to: string } | null;
  /** The days your own website's places were checked, for a page of yours alone. */
  ownChecked: { from: string; to: string } | null;
};

/** The model, from what the build saved: the topics in the business, their groups and the links between them. */
export function topicsModel(home: TopicsHome): TopicsModel {
  const all = home.build?.sites.map((site) => site.host) ?? [];
  const checked = all.filter((_, at) => at === 0 || home.topics.some((topic) => (topic.sites[at]?.ranked ?? 0) > 0));
  // A website not checked yet ranks for nothing either: it's named as not checked, never as ranking for none.
  const unchecked = all.filter((host) => !checked.includes(host) && !home.waiting.hosts.includes(host));
  const groupName = new Map(home.groups.map((group) => [group.key, group.name]));
  const inBusiness = home.topics.filter((topic) => topic.inBusiness);
  const topics: Topic[] = inBusiness.map((topic) => {
    const sites = Object.fromEntries(checked.map((host) => {
      const figures = topic.sites.find((site) => site.host === host);
      const ranked = figures?.ranked ?? 0;
      return [host, { ranked, top3: figures?.top3 ?? 0, traffic: figures?.traffic ?? 0, best: figures?.best ?? null, share: topic.keywords > 0 ? ranked / topic.keywords : null, page: figures?.page ?? null, pages: figures?.pages ?? 0 }];
    }));
    return {
      id: topic.key,
      name: topic.name,
      subject: groupName.get(topic.groupKey) ?? "",
      groupKey: topic.groupKey,
      from: topic.from === "AI" ? "ai" : "pages",
      searches: topic.keywords,
      volume: topic.volume,
      sites,
      leader: leaderAmong(checked.slice(1), sites),
      missing: topic.missing,
      missingVolume: topic.missingVolume,
    };
  });
  const at = new Map(topics.map((topic, index) => [topic.id, index]));
  const links: TopicsModel["links"] = [];
  for (const topic of inBusiness) {
    for (const link of topic.links) {
      const a = at.get(topic.key);
      const b = at.get(link.key);
      if (a === undefined || b === undefined) continue;
      const [low, high] = a < b ? [a, b] : [b, a];
      if (!links.some((held) => held.a === low && held.b === high)) links.push({ a: low, b: high, shared: link.shared });
    }
  }
  const pagesBy = (counts: readonly number[]) => Object.fromEntries(checked.map((host) => [host, counts[all.indexOf(host)] ?? 0]));
  const groups = home.groups
    .map((group) => groupOf(group.name, group.key, topics.filter((topic) => topic.groupKey === group.key), checked, pagesBy(group.pages)))
    .filter((group) => group.topics.length > 0);
  return {
    host: home.host,
    sites: checked,
    tracked: checked.slice(1),
    unchecked,
    waiting: home.waiting,
    topics,
    offTopics: home.topics.length - inBusiness.length,
    groups,
    links,
    pageCounts: { all: pagesBy(home.pages), groups: Object.fromEntries(groups.map((group) => [group.name, Object.fromEntries(checked.map((host) => [host, group.sites[host]?.pages ?? 0]))])) },
    colour: Object.fromEntries(checked.map((host, index) => [host, index === 0 ? CHART_SERIES_ORANGE : RIVAL_COLOURS[(index - 1) % RIVAL_COLOURS.length]])),
    rankedOn: home.build?.rankedOn ?? null,
    checked: checkedSpan(home.build?.checkDays, checked.map((host) => all.indexOf(host))),
    ownChecked: checkedSpan(home.build?.checkDays, [0]),
  };
}

/** The tracked website ranking for the most of the keywords, or null when none ranks for any. */
function leaderAmong(tracked: readonly string[], sites: Record<string, SiteFigures>): string | null {
  return tracked.filter((host) => (sites[host]?.ranked ?? 0) > 0).sort((a, b) => (sites[b]?.ranked ?? 0) - (sites[a]?.ranked ?? 0))[0] ?? null;
}

/** A group of topics, its topics' figures added up, in a topic's shape so the same table and chart read it. */
function groupOf(name: string, key: string, topics: Topic[], hosts: readonly string[], pages: Record<string, number>): Group {
  const add = (figure: (topic: Topic) => number) => topics.reduce((sum, topic) => sum + figure(topic), 0);
  const searches = add((topic) => topic.searches);
  const sites = Object.fromEntries(hosts.map((host) => {
    const bests = topics.map((topic) => topic.sites[host]?.best ?? null).filter((best): best is number => best !== null);
    const ranked = add((topic) => topic.sites[host]?.ranked ?? 0);
    return [host, { ranked, top3: add((topic) => topic.sites[host]?.top3 ?? 0), traffic: add((topic) => topic.sites[host]?.traffic ?? 0), best: bests.length ? Math.min(...bests) : null, share: searches > 0 ? ranked / searches : null, page: null, pages: pages[host] ?? 0 }];
  }));
  return {
    id: key,
    name,
    subject: name,
    groupKey: key,
    from: "pages",
    searches,
    volume: add((topic) => topic.volume),
    sites,
    leader: leaderAmong(hosts.slice(1), sites),
    missing: add((topic) => topic.missing),
    missingVolume: add((topic) => topic.missingVolume),
    topics,
  };
}

/** Whether a website ranks for the most of a topic's keywords, ties included. */
export function coversBest(model: Pick<TopicsModel, "sites">, topic: Topic, host: string): boolean {
  const most = Math.max(...model.sites.map((site) => topic.sites[site]?.ranked ?? 0));
  return most > 0 && topic.sites[host]?.ranked === most;
}

/**
 * The top-level topics Topics' boxes count (Anthony, 10 December 2026: "the hero boxes need to reflect the top level topics
 * on this page, not the sub topics"). Other is no topic, so a map made before the website had key topics leaves it out.
 */
export const keyTopicsOf = (groups: readonly Group[]): Group[] => groups.filter((group) => group.name !== OTHER_GROUP);

/** Where you stand in a topic: you cover it best, a tracked website covers it better, or you don't rank in it. */
export type Stand = "LEAD" | "BEHIND" | "NONE";
export function standOf(model: Pick<TopicsModel, "sites" | "host">, topic: Topic): Stand {
  if ((topic.sites[model.host]?.ranked ?? 0) === 0) return "NONE";
  return coversBest(model, topic, model.host) ? "LEAD" : "BEHIND";
}

/** The website ranking for the most of a topic's keywords, you included. */
export function leaderOf(model: Pick<TopicsModel, "sites">, topic: Topic): string | null {
  const most = Math.max(...model.sites.map((host) => topic.sites[host]?.ranked ?? 0));
  return most > 0 ? (model.sites.find((host) => topic.sites[host]?.ranked === most) ?? null) : null;
}

/** The tracked websites with the most of a count, every one of them when they tie, and that count. */
export function bestTracked(model: Pick<TopicsModel, "tracked">, count: (host: string) => number) {
  const value = model.tracked.length ? Math.max(...model.tracked.map(count)) : 0;
  const hosts = model.tracked.filter((host) => count(host) === value);
  return { hosts, value, many: hosts.length > 1 };
}
