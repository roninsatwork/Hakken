"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Network } from "lucide-react";
import { useTranslations } from "next-intl";
import type { Id } from "@/convex/_generated/dataModel";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { buttonClasses } from "@/src/ui/components/screens/Button";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { Select } from "@/src/ui/components/screens/Select";
import { SITE_SERIES_COLOURS, SiteBarChart } from "@/src/ui/components/charts/SiteCharts";
import { TopicChartCard } from "../../../../_components/TopicChartCard";
import { useTopics } from "../../../../_components/TopicsContext";
import { fmt, pct } from "../../../../_components/TopicCells";
import { groupHref, groupSiteHref, groupSitesHref, topicHref, topicsHref } from "../../../../_components/topicHrefs";
import type { Group, TopicsModel } from "../../../../_components/topicsModel";
import { useTopicTable } from "../../../../_components/map/TopicTable";
import { CheckedOn, NoTopics, RivalLine, showStands, useShown } from "../../../../_components/map/TopicMapParts";
import { TOPICS_MEASURED } from "@/convex/utils/topicCounts";
import { openingKey } from "../../../../_components/openingKey";
import { TopicsSees, useTopicsLinks } from "../../../../_components/TopicsSees";
import { topicsEyeData } from "../../../../_components/topicsEye";
import { GroupAdvice } from "../../../../_components/group/GroupAdvice";

/**
 * A group's own page, between Topics and a topic (the Topics canvas's `GroupPage`, board "group", signed off on
 * 6 December 2026): its topics' figures added up, who covers its topics, What to do (9 December 2026), then its topics
 * in a lean table.
 */

type By = "ranked" | "pages";
const BYS: By[] = ["ranked", "pages"];

/** The group's key from the address, as `groupHref` wrote it. */
function useGroupKey(): string {
  const { groupKey } = useParams<{ groupKey: string }>();
  try {
    return decodeURIComponent(groupKey ?? "");
  } catch {
    return groupKey ?? "";
  }
}

export default function GroupPage() {
  const { siteId, model, loading } = useTopics();
  const groupKey = useGroupKey();
  const params = useSearchParams();
  if (loading) return null;
  if (!model) return <NoTopics />;
  const group = model.groups.find((entry) => entry.id === groupKey);
  if (!group) return <GroupGone siteId={siteId} />;
  // Keyed on the address, so a box that opens the topics narrowed starts the Show menu again.
  return <GroupScreen key={openingKey(params)} model={model} siteId={siteId} group={group} />;
}

function GroupGone({ siteId }: { siteId: string }) {
  const t = useTranslations("insights.topics.map");
  return (
    <HakkenEmptyState
      icon={Network}
      title={t("groupGoneTitle")}
      description={t("groupGone")}
      action={<Link href={topicsHref(siteId)} className={buttonClasses("quiet")}>{t("back")}</Link>}
    />
  );
}

/**
 * Each website's keywords ranking in a group's topics, or its pages that rank in them, yours highlighted. Its button
 * opens each website's keywords and pages in the group (Anthony, 7 December 2026, of lightflows.co.uk's 342 keywords in
 * Web design: "where can i see them and what pages they have").
 */
function CoverBars({ model, group, siteId }: { model: TopicsModel; group: Group; siteId: string }) {
  const t = useTranslations("insights.topics.map");
  const [by, setBy] = useState<By>("ranked");
  const words: Record<By, string> = { ranked: t("byRanked"), pages: t("byPages") };
  const bars = model.sites.map((host) => ({ label: host, value: group.sites[host]?.[by] ?? 0 })).sort((a, b) => b.value - a.value);
  return (
    <TopicChartCard
      tracked
      title={by === "ranked" ? t("coversTitle") : t("pagesTitle")}
      hint={by === "ranked" ? t("coversHint") : t("pagesHint")}
      exportName={`${model.host}-${group.id}-${by}`}
      enoughData
      controls={
        <div className="flex flex-wrap items-center gap-2">
          <Select chip={{ label: t("showChip", { by: words[by] }) }} aria-label={t("show")} value={by} onChange={(next) => setBy(next as By)}>
            {BYS.map((choice) => <option key={choice} value={choice}>{words[choice]}</option>)}
          </Select>
          <Link href={groupSitesHref(siteId, group.id)} className={buttonClasses("quiet")}>{t("seeWebsites")}</Link>
        </div>
      }
    >
      <SiteBarChart
        data={bars}
        named
        series={[{ key: "value", name: by === "ranked" ? t("seriesKeywords") : t("seriesPages"), colour: SITE_SERIES_COLOURS[1] }]}
        highlight={{ colour: SITE_SERIES_COLOURS[0], rows: (row) => row.label === model.host }}
        labels={(value) => fmt(value)}
        zeros
      />
    </TopicChartCard>
  );
}

function GroupScreen({ model, siteId, group }: { model: TopicsModel; siteId: string; group: Group }) {
  const t = useTranslations("insights.topics.map");
  const { menu, keep } = useShown(model);
  const host = model.host;
  const ranks = (site: string) => group.topics.filter((topic) => (topic.sites[site]?.ranked ?? 0) > 0).length;
  const pages = (site: string) => group.sites[site]?.pages ?? 0;
  const top = group.leader;
  const rivals = model.tracked.length > 0;
  const eyeLinks = useTopicsLinks(siteId, group.topics, null, `${groupHref(siteId, group.id)}#what-to-do`);
  const eyeData = useMemo(() => ({ group: group.name, ...topicsEyeData(model, group.topics, null, Object.fromEntries(model.sites.map((site) => [site, group.sites[site]?.pages ?? 0]))) }), [model, group]);
  const topics = useTopicTable({
    model,
    siteId,
    list: group.topics.filter(keep),
    filters: menu,
    title: t("topicsIn", { group: group.name }),
    word: "topic",
    href: (row) => topicHref(siteId, row.id),
    description: t("groupTopicsDescription", { count: TOPICS_MEASURED }),
  });
  return (
    <div className="flex flex-col gap-6 pb-8">
      <TopicsSees screen="insights.topicGroup" siteId={siteId} data={eyeData} links={eyeLinks} />
      <DetailHeader
        back={{ label: t("back"), href: topicsHref(siteId) }}
        icon={<Network className="h-6 w-6 text-brand" />}
        title={group.name}
        description={t("groupDescription", { group: group.name })}
        pills={model.rankedOn || model.checked ? <CheckedOn span={model.checked} day={model.rankedOn} /> : undefined}
      />
      <FigureRow columns={4}>
        <Figure emphasis label={t("youCover")} value={pct(group.sites[host]?.share ?? null)} href="#topics" detail={top ? t("leaderCovers", { host: top, share: pct(group.sites[top]?.share ?? null) }) : undefined} />
        <Figure label={t("rankIn")} value={fmt(ranks(host))} href={`${groupHref(siteId, group.id)}${showStands(["LEAD", "BEHIND"])}#topics`} detail={rivals ? <RivalLine model={model} count={ranks} words="rankInRival" /> : undefined} />
        <Figure label={t("missing")} value={fmt(group.missing)} href="#topics" detail={t("missingSearched", { volume: fmt(group.missingVolume) })} />
        <Figure label={t("yourPages")} value={fmt(pages(host))} href={`${groupSiteHref(siteId, group.id, host)}#its`} detail={rivals ? <RivalLine model={model} count={pages} words="pagesRival" /> : undefined} />
      </FigureRow>
      <CoverBars model={model} group={group} siteId={siteId} />
      {/* What to do sits under the chart and over the topics (the canvas's GroupAdvice, 9 December 2026). The eye's
          steps open it by this anchor. */}
      <div id="what-to-do">
        <GroupAdvice siteId={siteId as Id<"companyWebsites">} group={group} own={host} />
      </div>
      <div id="topics">
        <DataTable {...topics} footer={topics.footer} />
      </div>
    </div>
  );
}
