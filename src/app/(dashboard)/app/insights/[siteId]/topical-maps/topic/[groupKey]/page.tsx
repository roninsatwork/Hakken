"use client";

import { useMemo } from "react";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { Notice } from "@/src/ui/components/screens/Notice";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { TopicsSees } from "../../../../_components/TopicsSees";
import { fmt } from "../../../../_components/TopicCells";
import { PageMindMap, type MapKind } from "../../../../_components/map/PageMindMap";
import { useMaps } from "../../../../_components/maps/MapsContext";
import { MapChartCard, MapLabels, PageTable, mapIcon } from "../../../../_components/maps/MapParts";
import { LineLink, MonthsLine } from "../../../../_components/maps/MapWords";
import { topicEyeData } from "../../../../_components/maps/mapsEye";
import { mapLinksHref, mapPageHref, mapPlanHref, mapsHref } from "../../../../_components/maps/mapHrefs";
import {
  changedHref, changedPages, firstToDo, mainPageOf, percentOf, searchesOf, toImprove, toWrite, topicBranches, youHave, type MapsModel,
} from "../../../../_components/maps/mapsModel";

/**
 * A key topic's map (the canvas's Topic board, agreed 11 December 2026): four figure boxes, how much of it you cover month by
 * month, links to its plan and its links, its map with the pages that sell on the left and the guides and case studies on the right, then
 * every page on it, each page that sells opening the guides and case studies that send readers to it.
 */
export default function MapTopicPage() {
  const { model, loading } = useMaps();
  const groupKey = decodeURIComponent(useParams<{ groupKey: string }>().groupKey);
  if (loading) return null;
  return <TopicScreen model={model} groupKey={groupKey} />;
}

/** The pages first in the plan the eye links to. */
const FIRST_STEPS = 3;

function TopicScreen({ model, groupKey }: { model: MapsModel | null; groupKey: string }) {
  const t = useTranslations("insights.topicalMaps");
  const { siteId } = useMaps();
  const topic = model?.topics.find((each) => each.key === groupKey);
  const eyeData = useMemo(() => (model && topic ? topicEyeData(model, groupKey) : null), [model, topic, groupKey]);
  const back = { label: t("title"), href: mapsHref(siteId) };
  if (!model || !topic) {
    return (
      <div className="flex flex-col gap-9 pb-8">
        <DetailHeader back={back} icon={mapIcon("detail")} title={t("title")} />
        <Notice>{t("topic.gone")}</Notice>
      </div>
    );
  }
  const rows = model.pages.filter((row) => row.groupKey === groupKey);
  const main = mainPageOf(model, groupKey);
  const write = toWrite(rows);
  const changed = changedPages(rows);
  const cover = percentOf(topic.cover);
  const branches = topicBranches(model, siteId, groupKey, (kind: MapKind) => t(`kinds.${kind}`));
  const sided = branches.some((branch) => branch.side === 1);
  // Open to start: the first group on each side, and the main page's searches, first in the first group of pages that sell.
  const groupOn = (side: 0 | 1) => branches.find((branch) => branch.side === side);
  const opening = [groupOn(0)?.key, groupOn(1)?.key, main ? `${groupKey}/${main.key}` : undefined].flatMap((key) => (key ? [key] : []));
  const first = firstToDo(rows, FIRST_STEPS);
  const covers = model.covers.filter((each) => each.groupKey === groupKey).map((each) => ({ month: each.month, value: Math.round(each.share * 100) }));
  const links = [
    ...(main ? [{ label: main.name, href: mapPageHref(siteId, groupKey, main.key) }] : []),
    { label: t("plan.title", { name: topic.name }), href: mapPlanHref(siteId, groupKey) },
    { label: t("links.title", { name: topic.name }), href: mapLinksHref(siteId, groupKey) },
    ...first.map((row) => ({ label: row.name, href: mapPageHref(siteId, groupKey, row.key) })),
  ];
  return (
    <div className="flex flex-col gap-9 pb-8">
      {eyeData ? <TopicsSees screen="insights.topicalMap" siteId={siteId} data={eyeData} links={links} /> : null}
      <DetailHeader
        back={back}
        icon={mapIcon("detail")}
        title={topic.name}
        description={t("topic.description", { name: topic.name })}
        pills={<MapLabels model={model} />}
      />
      {topic.failed ? <Notice tone="warning">{t("topic.failed", { why: topic.failed })}</Notice> : null}
      <FigureRow columns={4}>
        <Figure label={t("figures.coverShort")} about={t("figures.cover")} value={cover === null ? "–" : `${cover}%`} href="#cover" detail={cover === null ? t("figures.coverNone") : t("figures.coverDetail")} />
        <Figure label={t("figures.have")} value={t("figures.haveOf", { have: fmt(youHave(rows).length), pages: fmt(rows.length) })} href="#pages" detail={t("figures.needWork", { count: toImprove(rows).length })} />
        <Figure label={t("figures.write")} value={fmt(write.length)} href="#pages" detail={t("figures.searched", { searches: fmt(searchesOf(write)) })} />
        <Figure label={t("figures.changedShort")} about={t("figures.changed")} value={fmt(changed.length)} href={changedHref(siteId, rows)} detail={changed.length === 1 ? changed[0].name : t("figures.changedDetail")} />
      </FigureRow>
      <div id="cover">
        <MapChartCard title={t("cover.title", { name: topic.name })} hint={t("cover.hint")} exportName={`${model.host}-${groupKey}-cover`} enoughData={covers.length > 0}>
          <MonthsLine month={model.month} held={covers} name={model.host} percent />
        </MapChartCard>
      </div>
      {/* What to do first is written by the eye when it's pressed, never shown here (advice-in-ask-hakken-2026-12-12.md).
          The plan and the links still open from here. */}
      <div className="flex flex-wrap gap-6 text-[13px]" data-part="map-pages">
        <LineLink href={mapPlanHref(siteId, groupKey)}>{t("todo.seePlan")}</LineLink>
        <LineLink href={mapLinksHref(siteId, groupKey)}>{t("todo.seeLinks")}</LineLink>
      </div>
      {main ? (
        <MapChartCard title={t("map.topicTitle")} hint={t("map.topicHintOneSide")} exportName={`${model.host}-${groupKey}-map`} enoughData={branches.length > 0}>
          <PageMindMap
            centre={{ name: topic.name, href: "#pages" }}
            branches={branches}
            opening={opening}
            heads={sided ? [t("map.sellsHead"), t("map.aroundHead")] : undefined}
          />
        </MapChartCard>
      ) : null}
      <PageTable siteId={siteId} list={rows} title={t("topic.everyPage")} everyTopic={false} />
    </div>
  );
}
