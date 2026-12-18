"use client";

import { useState, useMemo } from "react";
import { Network } from "lucide-react";
import { useTranslations } from "next-intl";
import type { Id } from "@/convex/_generated/dataModel";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { Select } from "@/src/ui/components/screens/Select";
import { TopicChartCard } from "../../_components/TopicChartCard";
import { useSiteParam } from "../../../sites/_components/useSiteParam";
import { useTopics } from "../../_components/TopicsContext";
import { fmt } from "../../_components/TopicCells";
import { everyTopicHref, groupHref, yourPagesHref } from "../../_components/topicHrefs";
import { coversBest, keyTopicsOf, type TopicsModel } from "../../_components/topicsModel";
import { BubbleMap, DRAWN, type BubbleSize } from "../../_components/map/BubbleMap";
import { useWebsiteLinked } from "../../_components/group/AdviceLinks";
import { MindMap } from "../../_components/map/MindMap";
import { useTopicTable } from "../../_components/map/TopicTable";
import { CheckedOn, NoTopics, RivalLine, TopicsWebsitePicker, shownGroups, useOffTopics, useShown, useShownGroups } from "../../_components/map/TopicMapParts";
import { TopicsSees, useTopicsLinks } from "../../_components/TopicsSees";
import { topicsEyeData } from "../../_components/topicsEye";

/**
 * Topics, Topical Authority's front page for a website (the Topics canvas's `TopicsPage`, boards "way1" and "way2",
 * signed off on 6 December 2026): the figures, the topic map, then every group in a lean table. The canvas drew the two
 * maps as two boards; here one map shows at a time, picked from the chart's Map menu (Anthony, 6 December 2026: "can we
 * have a toggle to let the user switch between the two to see which they prefer"), the mind map first.
 */

type MapKind = "mind" | "molecule";
const MAPS: MapKind[] = ["mind", "molecule"];
const SIZES: BubbleSize[] = ["volume", "searches"];

export default function TopicsPage() {
  const { siteId, model, loading } = useTopics();
  if (loading) return null;
  if (!model) return <NoTopicsYet siteId={siteId} />;
  return <TopicsScreen model={model} siteId={siteId} />;
}

/** A website with no topics yet, under the page's title, so a company with more than one can still pick another. */
function NoTopicsYet({ siteId }: { siteId: string }) {
  const t = useTranslations("insights.topics.map");
  return (
    <div className="flex flex-col gap-9 pb-8">
      <PageHeader icon={<Network className="h-5 w-5 text-brand" />} title={t("title")} action={<TopicsWebsitePicker siteId={siteId} />} divider />
      <NoTopics />
    </div>
  );
}

/** The first two boxes count the key topics, and narrow the list of groups below to those counted. */
function TopicsFigures({ model, siteId, map }: { model: TopicsModel; siteId: string; map: MapKind }) {
  const t = useTranslations("insights.topics.map");
  const keyTopics = keyTopicsOf(model.groups);
  const asked = map === "mind" ? null : map;
  const ranks = (host: string) => keyTopics.filter((topic) => (topic.sites[host]?.ranked ?? 0) > 0).length;
  const best = (host: string) => keyTopics.filter((topic) => coversBest(model, topic, host)).length;
  const pages = (host: string) => model.pageCounts.all[host] ?? 0;
  const missing = model.topics.reduce((sum, topic) => sum + topic.missing, 0);
  const missingVolume = model.topics.reduce((sum, topic) => sum + topic.missingVolume, 0);
  const rivals = model.tracked.length > 0;
  return (
    <FigureRow columns={4}>
      <Figure arrow={false} label={t("keyRankInShort")} about={t("keyRankIn")} value={fmt(ranks(model.host))} href={shownGroups(["LEAD", "BEHIND"], asked)} detail={rivals ? <RivalLine model={model} count={ranks} words="rankInRival" /> : undefined} />
      <Figure arrow={false} label={t("keyCoverBestShort")} about={t("keyCoverBest")} value={fmt(best(model.host))} href={shownGroups(["LEAD"], asked)} detail={rivals ? <RivalLine model={model} count={best} words="coverBestRival" /> : undefined} />
      <Figure label={t("missingShort")} about={t("missing")} value={fmt(missing)} href={`${everyTopicHref(siteId)}#topics`} detail={t("missingSearched", { volume: fmt(missingVolume) })} />
      <Figure label={t("yourPagesShort")} about={t("yourPages")} value={fmt(pages(model.host))} href={`${yourPagesHref(siteId)}?show=ranks#pages`} detail={rivals ? <RivalLine model={model} count={pages} words="pagesRival" /> : undefined} />
    </FigureRow>
  );
}

function TopicsScreen({ model, siteId }: { model: TopicsModel; siteId: Id<"companyWebsites"> }) {
  const t = useTranslations("insights.topics.map");
  const { menu, keep } = useShown(model);
  const [map, setMap] = useSiteParam<MapKind>("map", "mind", MAPS);
  const [size, setSize] = useState<BubbleSize>("volume");
  const offTopics = useOffTopics(model, siteId);
  const listed = useShownGroups(model);
  const shown = model.topics.filter(keep).length;
  const eyeLinks = useTopicsLinks(siteId, model.topics, model.groups);
  const linked = useWebsiteLinked(siteId, model);
  const eyeData = useMemo(() => topicsEyeData(model, model.topics, model.groups, model.pageCounts.all), [model]);
  const mapWords: Record<MapKind, string> = { mind: t("mindMap"), molecule: t("bubbleMap") };
  const sizeWords: Record<BubbleSize, string> = { volume: t("sizeVolume"), searches: t("sizeKeywords") };
  const groups = useTopicTable({
    model,
    siteId,
    list: listed.groups,
    filters: listed.menu,
    title: t("everyGroup"),
    word: "group",
    href: (row) => groupHref(siteId, row.id),
    description: [t("groupsDescription"), offTopics].filter(Boolean).join(" "),
  });
  return (
    <div className="flex flex-col gap-9 pb-8">
      {/* What to do for the whole website is written by the eye when it's pressed (advice-in-ask-hakken-2026-12-12.md). */}
      <TopicsSees screen="insights.topics" siteId={siteId} data={eyeData} links={eyeLinks} linked={linked} />
      <PageHeader
        icon={<Network className="h-5 w-5 text-brand" />}
        title={t("title")}
        description={t("description", { host: model.host })}
        pills={<CheckedOn span={model.checked} day={model.rankedOn} />}
        action={<TopicsWebsitePicker siteId={siteId} />}
        divider
      />
      <TopicsFigures model={model} siteId={siteId} map={map} />
      <TopicChartCard
        tracked
        title={t("mapTitle")}
        hint={map === "mind"
          ? t("mindHint")
          : [t("bubbleHint", { size }), shown > DRAWN ? t("bubbleDrawn", { count: DRAWN }) : null].filter(Boolean).join(" ")}
        exportName={`${model.host}-topic-map`}
        enoughData={shown > 0}
        controls={
          <div className="flex flex-wrap items-center gap-3">
            <Select chip={{ label: t("mapChip", { map: mapWords[map] }) }} aria-label={t("mapLabel")} value={map} onChange={(next) => setMap(next as MapKind)}>
              {MAPS.map((choice) => <option key={choice} value={choice}>{mapWords[choice]}</option>)}
            </Select>
            {menu}
            {map === "molecule" ? (
              <Select chip={{ label: t("sizeChip", { size: sizeWords[size] }) }} aria-label={t("sizeLabel")} value={size} onChange={(next) => setSize(next as BubbleSize)}>
                {SIZES.map((choice) => <option key={choice} value={choice}>{sizeWords[choice]}</option>)}
              </Select>
            ) : null}
          </div>
        }
      >
        <div className="flex flex-col gap-3">
          {map === "mind"
            ? <MindMap model={model} siteId={siteId} keep={keep} />
            : <BubbleMap model={model} siteId={siteId} keep={keep} size={size} />}
        </div>
      </TopicChartCard>
      <div id="groups">
        <DataTable {...groups} footer={groups.footer} />
      </div>
    </div>
  );
}
