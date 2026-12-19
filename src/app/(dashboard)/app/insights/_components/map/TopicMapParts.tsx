"use client";

import { useState, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import { Network } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useFigureAbout } from "@/src/ui/components/screens/Figure";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { ChartReadoutTable } from "@/src/ui/components/charts/ChartReadoutTable";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { Select } from "@/src/ui/components/screens/Select";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { useSiteTicks } from "../../../sites/_components/useSiteParam";
import { formatDayInWords, formatVisits } from "../../../sites/_components/siteFormat";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { MOST_TRACKED } from "@/convex/utils/topicCounts";
import { RivalName, andList, fmt, pct } from "../TopicCells";
import { groupSiteHref, groupSitePageHref, topicsHref } from "../topicHrefs";
import { bestTracked, keyTopicsOf, standOf, type Group, type Stand, type Topic, type TopicsModel } from "../topicsModel";

/**
 * The parts the Topics, group and Every topic screens share (the Topics canvas, `main.tsx.txt`, signed off on 6 December
 * 2026): the Show menu, a topic's hover readout, how its keywords split between the websites, the tracked website with
 * the most of something, and the day Visibility last checked the keywords.
 */

export const STANDS: Stand[] = ["LEAD", "BEHIND", "NONE"];

/** Where you stand in the topics a box on Topics counts, as its address asks the Show menu to open: `?show=LEAD,BEHIND`. */
export const showStands = (stands: readonly Stand[]) => `?show=${stands.join(",")}`;

/**
 * The Show menu every way shares: which topics are drawn and listed. It opens on what the address asks, so a box on
 * Topics opens Every topic narrowed to the topics it counts (Anthony, 6 December 2026: "always the detail").
 */
export function useShown(model: Pick<TopicsModel, "sites" | "host">) {
  const t = useTranslations("insights.topics.map");
  const asked = (useSearchParams().get("show") ?? "").split(",").filter((stand): stand is Stand => (STANDS as string[]).includes(stand));
  const [shown, setShown] = useState<string[]>(asked.length > 0 ? asked : [...STANDS]);
  const words: Record<Stand, string> = { LEAD: t("standLead"), BEHIND: t("standBehind"), NONE: t("standNone") };
  const menu = (
    <TickSelect
      align="end"
      changed={false}
      label={t("show")}
      everyWord={t("everyTopic")}
      choices={STANDS.map((stand) => ({ key: stand, label: words[stand] }))}
      ticked={shown}
      onChange={setShown}
    />
  );
  return { shown, menu, keep: (topic: Topic) => shown.includes(standOf(model, topic)) };
}

/** The address's key for the Show menu over Topics' list of groups: `show` is the map's own. */
const GROUPS_SHOWN = "groups";

/** Where a box on Topics opens: the list of groups on the same page, narrowed to those it counts, the map left as it is. */
export const shownGroups = (stands: readonly Stand[], map: string | null) => `?${map ? `map=${map}&` : ""}${GROUPS_SHOWN}=${stands.join(",")}#groups`;

/** The Show menu over Topics' list of groups, kept in the address so a box narrows the list to the key topics it counts. */
export function useShownGroups(model: Pick<TopicsModel, "sites" | "host" | "groups">): { menu: ReactNode; groups: Group[] } {
  const t = useTranslations("insights.topics.map");
  const [ticks, setTicks] = useSiteTicks(GROUPS_SHOWN);
  const shown = ticks ? STANDS.filter((stand) => ticks.includes(stand)) : STANDS;
  const words: Record<Stand, string> = { LEAD: t("seriesLead"), BEHIND: t("seriesBehind"), NONE: t("seriesNone") };
  const menu = (
    <TickSelect
      align="end"
      changed={false}
      label={t("show")}
      everyWord={t("everyGroup")}
      choices={STANDS.map((stand) => ({ key: stand, label: words[stand] }))}
      ticked={shown}
      onChange={setTicks}
    />
  );
  const every = shown.length === STANDS.length;
  return { menu, groups: every ? model.groups : keyTopicsOf(model.groups).filter((group) => shown.includes(standOf(model, group))) };
}

/**
 * The line saying how many topics are left out as not about the business, naming the most searched, or null when none
 * is: Topics and Every topic both say it, so a list never reads as every topic when some are left out.
 */
export function useOffTopics(model: Pick<TopicsModel, "offTopics">, siteId: Id<"companyWebsites"> | string): string | null {
  const t = useTranslations("insights.topics.map");
  // The same read the section's model comes from, for the name of a topic left out.
  const home = useQuery(api.topicScreens.topicsHome, { siteId: siteId as Id<"companyWebsites"> });
  const example = home?.topics.filter((topic) => !topic.inBusiness).sort((a, b) => b.volume - a.volume)[0]?.name ?? null;
  return model.offTopics > 0 && example ? t("offTopics", { count: model.offTopics, example }) : null;
}

/** A website as a table or chart names it: yours with "(you)". */
export function useNamed(model: Pick<TopicsModel, "host">) {
  const t = useTranslations("insights.topics.common");
  return (host: string) => (host === model.host ? t("you", { host }) : host);
}

/** How the keywords ranking in a topic split between the websites, yours first: a website ranking for more takes more. */
export function partsOf(model: Pick<TopicsModel, "sites" | "colour">, topic: Topic) {
  const total = model.sites.reduce((sum, host) => sum + (topic.sites[host]?.ranked ?? 0), 0) || 1;
  return model.sites.map((host) => ({ key: host, share: (topic.sites[host]?.ranked ?? 0) / total, colour: model.colour[host] }));
}

/**
 * The hover over a topic: every website, the share of its keywords it ranks for, how many, how many
 * of those are in Google's top 3, the visits a month they're estimated to bring it, and its pages. A group's box
 * on the mind map leaves its pages out (`pages={false}`): it adds up the topics shown, and a page ranking in two of them
 * would be counted twice.
 */
export function TopicReadout({ model, topic, pages: withPages = true }: { model: Pick<TopicsModel, "sites" | "colour">; topic: Topic; pages?: boolean }) {
  const t = useTranslations("insights.topics.map");
  return (
    <ChartReadoutTable
      heading={topic.name}
      note={t("readoutNote", { keywords: topic.searches, volume: fmt(topic.volume) })}
      columns={[
        { key: "cover", label: t("readoutCovers"), tone: "band" },
        { key: "ranked", label: t("readoutKeywords") },
        { key: "top3", label: t("readoutTop3") },
        { key: "traffic", label: t("readoutTraffic") },
        ...(withPages ? [{ key: "pages", label: t("readoutPages") }] : []),
      ]}
      rows={model.sites.map((host) => {
        const site = topic.sites[host];
        const ranked = site?.ranked ?? 0;
        const top3 = site?.top3 ?? 0;
        // Saved to one decimal place, so a website that ranks can hold 0: it reads "<1", never no visits at all.
        const traffic = ranked ? Math.max(site?.traffic ?? 0, 0.1) : 0;
        const pages = site?.pages ?? 0;
        return {
          key: host,
          name: host,
          colour: model.colour[host],
          cells: {
            cover: { text: ranked ? pct(site?.share ?? null) : "–", quiet: !ranked },
            ranked: { text: fmt(ranked), quiet: ranked === 0 },
            top3: { text: fmt(top3), quiet: top3 === 0 },
            traffic: { text: formatVisits(traffic), quiet: traffic === 0 },
            pages: { text: fmt(pages), quiet: pages === 0 },
          },
        };
      })}
    />
  );
}

/**
 * A figure's line about the tracked website with the most, one line however many tie: "chilliapple.co.uk ranks in 69",
 * or "Two tracked websites rank in 69" with the two named on hover. Nothing while no tracked website is compared.
 */
export function RivalLine({ model, count, words }: {
  model: Pick<TopicsModel, "tracked">;
  count: (host: string) => number;
  /** The words after the website, from `insights.topics.map`, given `tied` (how many tie) and `value`. */
  words: "rankInRival" | "coverBestRival" | "pagesRival" | "keywordsRival";
}): ReactNode {
  const t = useTranslations("insights.topics.map");
  const locale = useLocale();
  const rival = bestTracked(model, count);
  // In a box it goes in the (i), every tied website named (docs/design-system/components/Figure).
  const said = rival.hosts.length === 0 ? null : `${new Intl.ListFormat(locale, { type: "conjunction" }).format(rival.hosts)} ${t(words, { tied: rival.hosts.length, value: fmt(rival.value) })}`;
  const inFigure = useFigureAbout(said);
  if (rival.hosts.length === 0 || inFigure) return undefined;
  return (
    <>
      <RivalName hosts={rival.hosts} />
      {` ${t(words, { tied: rival.hosts.length, value: fmt(rival.value) })}`}
    </>
  );
}

/** A website with no finished topic build yet: the section front's own words for it. */
export function NoTopics() {
  const t = useTranslations("insights.topics.front");
  return <HakkenEmptyState icon={Network} title={t("noneTitle")} description={t("none")} />;
}

/**
 * Which of the company's own websites Topics shows, for a company with more than one, as Reports picks it. Without it
 * the menu always opened the first website, and the others could be reached only by editing the address. Null for a
 * company with one website.
 */
export function TopicsWebsitePicker({ siteId }: { siteId: string }) {
  const t = useTranslations("insights.topics.map");
  const router = useRouter();
  const websites = useQuery(api.topicScreens.topicWebsites, {});
  if (!websites || websites.length < 2) return null;
  const host = websites.find((website) => website.siteId === siteId)?.host ?? "";
  return (
    <Select chip={{ label: t("website"), choice: host, changed: false }} aria-label={t("website")} value={siteId} onChange={(next) => router.push(topicsHref(next))}>
      {websites.map((website) => <option key={website.siteId} value={website.siteId}>{website.host}</option>)}
    </Select>
  );
}

/**
 * Why tracked websites are missing from the Topics charts, said on every Topics page that draws them (Anthony,
 * 6 December 2026: "fix and collect … across all charts that mention tracked sites"): not checked yet and the day they
 * join, past the most one check compares, or ranking for none of the topics' keywords. Null when none is missing.
 */
export function useLeftOut(model: Pick<TopicsModel, "unchecked" | "waiting"> | null): string | null {
  const tc = useTranslations("insights.topics.common");
  if (!model) return null;
  const { hosts, day, cut } = model.waiting;
  const lines = [
    hosts.length === 0 ? null
      : day === null ? tc("waitingOff", { count: hosts.length, hosts: andList(hosts) })
        : tc("waiting", { count: hosts.length, hosts: andList(hosts), day: formatDayInWords(day) }),
    cut.length ? tc("cut", { count: cut.length, hosts: andList(cut), most: MOST_TRACKED }) : null,
    model.unchecked.length ? tc("unchecked", { count: model.unchecked.length, hosts: andList(model.unchecked) }) : null,
  ];
  return lines.filter(Boolean).join(" ") || null;
}

/** "Last checked 27 November": the day Visibility last checked the keywords the topics are built from. */
export function LastChecked({ day }: { day: string | null }) {
  const t = useTranslations("insights.topics.map");
  if (!day) return null;
  return <StatusLabel tone="success">{t("lastChecked", { day: formatDayInWords(day) })}</StatusLabel>;
}

/**
 * "Checked between 26 September and 6 December" when a page's places come from more than one check, else "Last
 * checked" (Anthony, 7 December 2026: Web design said "Last checked 6 December" when most of its places were from
 * 27 November). A build made before its check days were saved says the newest day, as before.
 */
export function CheckedOn({ span, day }: { span: { from: string; to: string } | null; day: string | null }) {
  const t = useTranslations("insights.topics.map");
  if (span && span.from !== span.to) return <StatusLabel tone="success">{t("checkedBetween", { from: formatDayInWords(span.from), to: formatDayInWords(span.to) })}</StatusLabel>;
  return <LastChecked day={span?.to ?? day} />;
}

/**
 * Where a leader's name opens, inside the topic's group: the page of theirs that ranks for the most of its keywords, or
 * their website in the group with no such page. A topic has no page of its own since 9 December 2026.
 */
export function leaderHref(siteId: string, row: Topic & { topics?: Topic[] }, host: string): string {
  const topics = row.topics ?? [row];
  const best = [...topics]
    .filter((topic) => topic.sites[host]?.page)
    .sort((a, b) => (b.sites[host]?.ranked ?? 0) - (a.sites[host]?.ranked ?? 0))[0];
  if (best) return groupSitePageHref(siteId, row.groupKey, host, best.sites[host]?.page as string);
  return groupSiteHref(siteId, row.groupKey, host);
}
