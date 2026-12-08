"use client";

import { useMemo, type ReactNode } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { Network, type LucideIcon } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { buttonClasses } from "@/src/ui/components/screens/Button";
import { formatDayInWords } from "@/src/app/(dashboard)/app/sites/_components/siteFormat";
import { useTopics } from "../TopicsContext";
import { keywordHref, sitePageHref, subtopicHref, topicHref, topicsHref } from "../topicHrefs";
import { CheckedOn } from "../map/TopicMapParts";
import { checkedSpan, type CheckDays } from "../group/groupData";
import { keyRowsOf, type KeyRow, type TopicDetail } from "./detailData";
import type { KeywordLinks } from "./DetailParts";

/** Each detail screen's frame: the page's parts in the app's column, as the section's layout wraps it. */
export function DetailColumn({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-6 pb-8">{children}</div>;
}

/** A part of the address, as `topicHrefs.ts` wrote it. */
export function useRouteKey(name: "topicKey" | "subtopicKey" | "groupKey"): string {
  const params = useParams<Record<string, string>>();
  const value = params?.[name] ?? "";
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** The days Visibility checked the places a page shows: the oldest and newest of the websites', and the newest alone. */
export type Checked = { span: { from: string; to: string } | null; day: string | null };

/** A build's checked days across every website it compared. */
export function checkedOfBuild(build: { rankedOn: string | null; checkDays?: ReadonlyArray<CheckDays> }): Checked {
  return { span: checkedSpan(build.checkDays, build.checkDays?.map((_, at) => at) ?? []), day: build.rankedOn };
}

/**
 * "Last checked 6 December", or "Checked between 27 November and 6 December" when the websites' latest checks fall on
 * different days. Every Topics page says the same, from the days the places were checked (8 December 2026: the topic
 * pages said the day the build finished, and the front the newest check alone).
 */
export function useLastChecked(checked: Checked): ReactNode {
  return <CheckedOn span={checked.span} day={checked.day} />;
}

/** A detail screen that can't be drawn, saying why in its place, with the way back to the page it opened from. */
export function EmptyState({ back, icon = Network, title, description }: { back?: { label: string; href: string }; icon?: LucideIcon; title: string; description: string }) {
  const action = back ? <Link href={back.href} className={buttonClasses("quiet")}>{back.label}</Link> : undefined;
  return <HakkenEmptyState icon={icon} title={title} description={description} action={action} />;
}

/** The same, as the whole screen. */
export function EmptyDetail(props: Parameters<typeof EmptyState>[0]) {
  return (
    <DetailColumn>
      <EmptyState {...props} />
    </DetailColumn>
  );
}

/** What a topic's detail screens read, once it's all there. */
export type DetailReady = {
  siteId: Id<"companyWebsites">;
  topicKey: string;
  detail: TopicDetail;
  /** The topic's keywords, most searched first. */
  rows: KeyRow[];
  /** Your website's host, the build's websites in order, and those compared, yours first. */
  own: string;
  hosts: string[];
  sites: string[];
  tracked: string[];
  colour: Record<string, string>;
  /** Search Console's dates the build read, when it was connected. */
  searchConsole: { from: string; to: string } | null;
  links: KeywordLinks;
  named: (host: string) => string;
};

const isDay = (value: string | undefined) => !!value && /^\d{4}-\d{2}-\d{2}$/.test(value);

/**
 * A topic's detail screen: the topic's saved figures and keywords read once, then the screen. A website with no build
 * or a topic not in it says so in its place.
 */
export function TopicDetailScreen({ children }: { children: (ready: DetailReady) => ReactNode }) {
  const t = useTranslations("insights.topics.detail.empty");
  const tb = useTranslations("insights.topics.detail");
  const tc = useTranslations("insights.topics.common");
  const { siteId, model, loading } = useTopics();
  const topicKey = useRouteKey("topicKey");
  const detail = useQuery(api.topicScreens.topicDetail, { siteId, topicKey });
  const saved = useQuery(api.topicScreens.topicKeywordRows, { siteId, topicKey });
  const shares = useQuery(api.topicPageScreens.topicKeywordShares, { siteId, topicKey });
  const ready = useMemo<DetailReady | null>(() => {
    if (!model || !detail || !saved) return null;
    const hosts = detail.build.sites.map((site) => site.host);
    const own = hosts[0] ?? model.host;
    const sites = model.sites.length ? model.sites : hosts;
    const subtopicName = new Map(detail.subtopics.map((subtopic) => [subtopic.key, subtopic.name]));
    const sc = detail.searchConsole;
    const rows = keyRowsOf(saved, hosts, new Map((shares ?? []).map((share) => [share.keyword, { top: share.top, next: share.next }])));
    return {
      siteId,
      topicKey,
      detail,
      rows,
      own,
      hosts,
      sites,
      tracked: sites.filter((host) => host !== own),
      colour: model.colour,
      searchConsole: sc && isDay(sc.from) && isDay(sc.to) ? { from: formatDayInWords(sc.from), to: formatDayInWords(sc.to) } : null,
      links: {
        keyword: (row) => keywordHref(siteId, topicKey, row.search),
        leader: (row) => (row.leader && row.leaderPage ? sitePageHref(siteId, topicKey, row.leader, row.leaderPage) : null),
        subtopic: (row) => {
          const name = row.sub ? subtopicName.get(row.sub) : undefined;
          return row.sub && name ? { name, href: subtopicHref(siteId, topicKey, row.sub) } : null;
        },
      },
      named: (host) => (host === own ? tc("you", { host }) : host),
    };
  }, [model, detail, saved, shares, siteId, topicKey, tc]);
  if (loading || detail === undefined || saved === undefined || shares === undefined) return null;
  const back = { label: tb("topics"), href: topicsHref(siteId) };
  if (!model) return <EmptyDetail back={back} title={t("noBuildTitle")} description={t("noBuild")} />;
  if (!detail || !ready) return <EmptyDetail back={back} title={t("topicTitle")} description={t("topic")} />;
  return <DetailColumn>{children(ready)}</DetailColumn>;
}

/** The back row to a topic's own page. */
export const backToTopic = (ready: Pick<DetailReady, "siteId" | "topicKey" | "detail">) => ({ label: ready.detail.topic.name, href: topicHref(ready.siteId, ready.topicKey) });
