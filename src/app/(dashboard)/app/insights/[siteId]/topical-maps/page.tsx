"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { Map as MapIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { RecordLinkCell } from "../../../sites/_components/SiteCells";
import { useSitePager } from "../../../sites/_components/useSitePagedTable";
import { useSiteSearch } from "../../../sites/_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../../sites/_components/useSiteSort";
import { TopicsSees } from "../../_components/TopicsSees";
import { fmt, HeadingHint, NAME_COLUMN, NARROW } from "../../_components/TopicCells";
import { PageMindMap, sidesOf, type MapKind, type MapNode } from "../../_components/map/PageMindMap";
import { useMaps } from "../../_components/maps/MapsContext";
import { MapChartCard, MapLabels, MapsWebsitePicker, NoMapYet, figure, mapIcon } from "../../_components/maps/MapParts";
import { mapsEyeData } from "../../_components/maps/mapsEye";
import { mapPagesHref, mapTopicHref } from "../../_components/maps/mapHrefs";
import { changedHref, changedPages, percentOf, toImprove, toWrite, websiteBranches, youHave, type KeyTopicRow, type MapsModel } from "../../_components/maps/mapsModel";

/**
 * Topical Maps, a website's front page (topical-maps-full-map-plan-2026-12-11.md; the canvas's Main board, agreed 11
 * December 2026): four figure boxes on one line, the website's map with every level opening where it sits, then a row for
 * each key topic.
 */

type TopicKey = "topic" | "cover" | "pages" | "have" | "write" | "searches";

export default function TopicalMapsPage() {
  const { model, loading } = useMaps();
  if (loading) return null;
  if (!model) return <NoMapYet />;
  return <MapsScreen model={model} />;
}

/**
 * The boxes open to start: the most searched key topic on each side of the map, so both halves show pages (the two most
 * searched once sat on one side, 11 December 2026). The most searched opens its first group of pages that sell and of
 * guides; the other opens its first group.
 */
function openingOf(branches: readonly MapNode[]): string[] {
  const sides = sidesOf(branches);
  const bySearches = (a: MapNode, b: MapNode) => (b.searches ?? 0) - (a.searches ?? 0);
  const top = ([0, 1] as const)
    .flatMap((side) => branches.filter((_, at) => sides[at] === side).sort(bySearches).slice(0, 1))
    .sort(bySearches);
  return top.flatMap((topic, at) => {
    const groups = at === 0
      ? [topic.children.find((group) => group.side === 0), topic.children.find((group) => group.side === 1)]
      : [topic.children[0]];
    return [topic.key, ...groups.flatMap((group) => (group ? [group.key] : []))];
  });
}

function MapsScreen({ model }: { model: MapsModel }) {
  const t = useTranslations("insights.topicalMaps");
  const router = useRouter();
  const { siteId } = useMaps();
  const [search, setSearch, term] = useSiteSearch();
  const matches = wordStartMatcher(term.toLowerCase());
  const sorts: SiteSortColumns<KeyTopicRow, TopicKey> = {
    topic: { value: (row) => row.name, first: "asc" },
    cover: { value: (row) => row.cover, first: "desc" },
    pages: { value: (row) => row.pages, first: "desc" },
    have: { value: (row) => row.have, first: "desc" },
    write: { value: (row) => row.write, first: "desc" },
    searches: { value: (row) => row.searches, first: "desc" },
  };
  const { rows, tableSort } = useSiteSortedList(model.topics.filter((row) => !matches || matches(row.name)), sorts, { opening: "topic", name: (row) => row.name });
  const pages = useSitePager(rows);
  const write = toWrite(model.pages);
  const have = youHave(model.pages);
  const changed = changedPages(model.pages);
  const cover = percentOf(model.cover);
  const branches = websiteBranches(model, siteId, (kind: MapKind) => t(`kinds.${kind}`));
  const opening = openingOf(branches);
  const eyeData = useMemo(() => mapsEyeData(model), [model]);
  const links = [
    { label: t("pages.title"), href: mapPagesHref(siteId) },
    ...model.topics.map((topic) => ({ label: topic.name, href: mapTopicHref(siteId, topic.key) })),
  ];
  return (
    <div className="flex flex-col gap-6 pb-8">
      <TopicsSees screen="insights.topicalMaps" siteId={siteId} data={eyeData} links={links} />
      <PageHeader
        icon={mapIcon()}
        title={t("title")}
        description={t("description", { host: model.host })}
        pills={<MapLabels model={model} />}
        action={<MapsWebsitePicker />}
        divider
      />
      <FigureRow columns={4}>
        <Figure emphasis label={t("figures.cover")} value={cover === null ? "–" : `${cover}%`} href={mapPagesHref(siteId)} detail={cover === null ? t("figures.coverNone") : t("figures.coverDetail")} />
        <Figure label={t("figures.have")} value={t("figures.haveOf", { have: fmt(have.length), pages: fmt(model.pages.length) })} href={mapPagesHref(siteId, "have")} detail={t("figures.needWork", { count: toImprove(model.pages).length })} />
        <Figure label={t("figures.write")} value={fmt(write.length)} href={mapPagesHref(siteId, "write")} detail={t("figures.writeDetail")} />
        <Figure label={t("figures.changed")} value={fmt(changed.length)} href={changedHref(siteId, model.pages)} detail={changed.length === 1 ? changed[0].name : t("figures.changedDetail")} />
      </FigureRow>
      <MapChartCard title={t("map.websiteTitle")} hint={t("map.websiteHint")} exportName={`${model.host}-topical-map`} enoughData={branches.length > 0}>
        <PageMindMap centre={{ name: model.host, href: mapPagesHref(siteId), host: model.host }} branches={branches} opening={opening} />
      </MapChartCard>
      <DataTable
        rows={pages.pageRows}
        rowKey={(row) => row.key}
        onRowClick={(row) => router.push(mapTopicHref(siteId, row.key))}
        search={{ value: search, onChange: setSearch, placeholder: t("topics.find") }}
        cardHeader={<TableBar footer={pages.footer} noun="keyTopics" title={t("topics.title")} />}
        empty={{ icon: <MapIcon className="h-8 w-8 text-muted/30" />, label: t("topics.empty") }}
        footer={pages.footer}
        sort={tableSort}
        columns={[
          { key: "topic", header: t("columns.topic"), sortable: true, className: NAME_COLUMN, cell: (row) => <RecordLinkCell href={mapTopicHref(siteId, row.key)} cut>{row.name}</RecordLinkCell> },
          {
            key: "cover", header: <HeadingHint words={t("columns.cover")} hover={t("columns.coverHover")} />, sortable: true, align: "right", className: NARROW,
            cell: (row) => row.cover === null ? figure(null, "–", t("figures.coverNone")) : <span className="font-mono text-[12px] text-foreground">{percentOf(row.cover)}%</span>,
          },
          { key: "pages", header: <HeadingHint words={t("columns.pages")} hover={t("columns.pagesHover")} />, sortable: true, align: "right", className: NARROW, cell: (row) => row.failed ? <span className="text-[12px] text-muted" title={t("topic.failed")}>{t("topics.notMapped")}</span> : figure(row.pages, "–") },
          { key: "have", header: <HeadingHint words={t("columns.have")} hover={t("columns.haveHover")} />, sortable: true, align: "right", className: NARROW, cell: (row) => figure(row.have, "–") },
          { key: "write", header: <HeadingHint words={t("columns.write")} hover={t("columns.writeHover")} />, sortable: true, align: "right", className: NARROW, cell: (row) => figure(row.write, "–") },
          { key: "searches", header: <HeadingHint words={t("columns.searches")} hover={t("columns.mapSearchesHover")} />, sortable: true, align: "right", className: NARROW, cell: (row) => figure(row.searches, "–") },
        ]}
      />
    </div>
  );
}
