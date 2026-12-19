"use client";

import { useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useMutation } from "convex/react";
import { CalendarDays } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { useCanWriteHere } from "@/src/ui/components/screens/AccessLevel";
import { SITE_SERIES_COLOURS, SiteBarChart } from "@/src/ui/components/charts/SiteCharts";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { Notice } from "@/src/ui/components/screens/Notice";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { SaveError } from "@/src/ui/components/screens/SaveControls";
import { Select } from "@/src/ui/components/screens/Select";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { RecordLinkCell } from "../../../../../../sites/_components/SiteCells";
import { useSitePager } from "../../../../../../sites/_components/useSitePagedTable";
import { useSiteSearch } from "../../../../../../sites/_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../../../../../sites/_components/useSiteSort";
import { TopicsSees } from "../../../../../_components/TopicsSees";
import { fmt, HeadingHint, NAME_COLUMN, NARROW } from "../../../../../_components/TopicCells";
import { useMaps } from "../../../../../_components/maps/MapsContext";
import { MapChartCard, MapStatus, figure, longMonth, shortMonth } from "../../../../../_components/maps/MapParts";
import { planEyeData } from "../../../../../_components/maps/mapsEye";
import { mapPageHref, mapTopicHref, mapsHref } from "../../../../../_components/maps/mapHrefs";
import { planMonths, searchesOf, toImprove, toWrite, type MapPageRow, type MapsModel } from "../../../../../_components/maps/mapsModel";

/**
 * A key topic's plan (the canvas's Plan board, agreed 11 December 2026): the order to write and improve the pages on its map,
 * a month at a time. Pages to improve come first, then the most searched, a page that sells counting half as much again. The
 * pages a month are chosen for the whole website, as a person can only do so many, so a key topic's pages share the months
 * with every other key topic's. The plan starts the month after the map was made.
 */

type PlanKey = "page" | "month" | "kind" | "searches";
const PACES = [2, 4, 6, 8];

export default function MapPlanPage() {
  const t = useTranslations("insights.topicalMaps");
  const { model, loading, siteId } = useMaps();
  const groupKey = decodeURIComponent(useParams<{ groupKey: string }>().groupKey);
  if (loading) return null;
  const topic = model?.topics.find((each) => each.key === groupKey);
  if (!model || !topic) {
    return (
      <div className="flex flex-col gap-9 pb-8">
        <DetailHeader back={{ label: t("title"), href: mapsHref(siteId) }} icon={<CalendarDays className="h-6 w-6 text-brand" />} title={t("title")} />
        <Notice>{t("topic.gone")}</Notice>
      </div>
    );
  }
  return <PlanScreen model={model} groupKey={groupKey} name={topic.name} />;
}

function PaceChoice({ pace }: { pace: number }) {
  const t = useTranslations("insights.topicalMaps.plan");
  const { siteId } = useMaps();
  const canWrite = useCanWriteHere();
  const setPace = useMutation(api.topicalMapScreens.setMapPace);
  const action = useAdminAction({ scope: "topical-map-pace" });
  const [error, setError] = useState("");
  if (!canWrite) return null;
  const choose = async (next: number) => {
    setError("");
    const outcome = await action.run(() => setPace({ siteId: siteId as Id<"companyWebsites">, pace: next }), { key: "pace", suppressErrorToast: true, fallbackMessage: t("failed") });
    if (!outcome.ok && !outcome.deduplicated) setError(outcome.message || t("failed"));
  };
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Select chip={{ label: t("paceChip", { pace }), changed: false }} aria-label={t("paceLabel")} value={String(pace)} disabled={action.isBusy("pace")} onChange={(next) => void choose(Number(next))}>
        {PACES.map((count) => <option key={count} value={String(count)}>{t("paceOption", { pace: count })}</option>)}
      </Select>
      {error ? <SaveError>{error}</SaveError> : null}
    </div>
  );
}

function PlanScreen({ model, groupKey, name }: { model: MapsModel; groupKey: string; name: string }) {
  const t = useTranslations("insights.topicalMaps");
  const router = useRouter();
  const { siteId } = useMaps();
  const list = model.pages.filter((row) => row.groupKey === groupKey && row.month);
  const months = planMonths(list);
  const [search, setSearch, term] = useSiteSearch();
  const matches = wordStartMatcher(term.toLowerCase());
  const sorts: SiteSortColumns<MapPageRow, PlanKey> = {
    page: { value: (row) => row.name, first: "asc" },
    month: { value: (row) => row.month, first: "asc" },
    kind: { value: (row) => t(`kinds.${row.kind}`), first: "asc" },
    searches: { value: (row) => row.volume, first: "desc" },
  };
  const { rows, tableSort } = useSiteSortedList(list.filter((row) => !matches || matches(row.name)), sorts, { opening: "month", name: (row) => row.name });
  const pages = useSitePager(rows);
  const bars = months.map((month) => {
    const done = list.filter((row) => row.month === month);
    return { label: shortMonth(month), WRITE: searchesOf(toWrite(done)), IMPROVE: searchesOf(toImprove(done)) };
  });
  const first = months.length ? list.filter((row) => row.month === months[0]) : [];
  const eyeData = useMemo(() => planEyeData(model, groupKey), [model, groupKey]);
  const hrefOf = (row: MapPageRow) => mapPageHref(siteId, groupKey, row.key);
  const links = [
    { label: name, href: mapTopicHref(siteId, groupKey) },
    ...first.map((row) => ({ label: row.name, href: hrefOf(row) })),
  ];
  return (
    <div className="flex flex-col gap-9 pb-8">
      <TopicsSees screen="insights.mapPlan" siteId={siteId} data={eyeData} links={links} />
      <DetailHeader
        back={{ label: name, href: mapTopicHref(siteId, groupKey) }}
        icon={<CalendarDays className="h-6 w-6 text-brand" />}
        title={t("plan.title", { name })}
        description={t("plan.description")}
      />
      {model.full ? null : <Notice>{t("plan.oldMap")}</Notice>}
      <FigureRow columns={4}>
        <Figure label={t("plan.pagesShort")} about={t("plan.pages")} value={fmt(list.length)} href="#plan" detail={t("plan.pagesDetail", { write: toWrite(list).length, improve: toImprove(list).length })} />
        <Figure label={t("plan.months")} value={fmt(months.length)} href="#plan" detail={t("plan.monthsDetail", { pace: model.pace })} />
        <Figure named label={t("plan.first")} value={months.length ? longMonth(months[0]) : "–"} href="#plan" detail={months.length ? t("plan.firstDetail", { count: first.length, searches: fmt(searchesOf(first)) }) : model.full ? t("plan.none") : t("plan.notPlanned")} />
        <Figure label={t("plan.reachesShort")} about={t("plan.reaches")} value={fmt(searchesOf(list))} href="#plan" detail={t("plan.reachesDetail")} />
      </FigureRow>
      <MapChartCard
        title={t("plan.chartTitle")}
        hint={t("plan.chartHint")}
        exportName={`${model.host}-${groupKey}-plan`}
        enoughData={bars.length > 0}
        controls={<PaceChoice pace={model.pace} />}
      >
        <SiteBarChart
          keyless
          stacked
          updateKey={false}
          data={bars}
          series={[
            { key: "IMPROVE", name: t("plan.improveSeries"), colour: SITE_SERIES_COLOURS[1] },
            { key: "WRITE", name: t("plan.writeSeries"), colour: SITE_SERIES_COLOURS[0] },
          ]}
        />
      </MapChartCard>
      <div id="plan">
        <DataTable
          rows={pages.pageRows}
          rowKey={(row) => row.key}
          onRowClick={(row) => router.push(hrefOf(row))}
          search={{ value: search, onChange: setSearch, placeholder: t("table.find") }}
          cardHeader={<TableBar footer={pages.footer} noun="pages" title={t("plan.every")} />}
          empty={{ icon: <CalendarDays className="h-8 w-8 text-muted/30" />, label: t("plan.empty") }}
          footer={pages.footer}
          sort={tableSort}
          columns={[
            { key: "page", header: t("columns.page"), sortable: true, className: NAME_COLUMN, cell: (row) => <RecordLinkCell href={hrefOf(row)} cut>{row.name}</RecordLinkCell> },
            { key: "month", header: <HeadingHint words={t("columns.month")} hover={t("columns.monthHover")} />, sortable: true, className: NARROW, cell: (row) => <span className="font-mono text-[12px] text-foreground">{shortMonth(row.month ?? "")}</span> },
            { key: "job", header: <HeadingHint words={t("columns.job")} hover={t("columns.jobHover")} />, className: NARROW, cell: (row) => <MapStatus status={row.status} /> },
            { key: "kind", header: <HeadingHint words={t("columns.kind")} hover={t("columns.kindHover")} />, sortable: true, className: NARROW, cell: (row) => <TagLabel>{t(`kinds.${row.kind}`)}</TagLabel> },
            { key: "searches", header: <HeadingHint words={t("columns.searches")} hover={t("columns.searchesHover")} />, sortable: true, align: "right", className: NARROW, cell: (row) => figure(row.volume, t("noneYet"), t("noneYetHover")) },
          ]}
        />
      </div>
    </div>
  );
}
