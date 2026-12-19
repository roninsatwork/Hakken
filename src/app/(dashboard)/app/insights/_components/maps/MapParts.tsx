"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import type { ReactNode } from "react";
import { Map as MapIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import { useSystemSettings } from "@/src/context/SystemSettingsContext";
import { ChartCard } from "@/src/ui/components/screens/ChartCard";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { ColumnWidth, FoldLines, type FoldColumn } from "@/src/ui/components/screens/FoldLines";
import { Notice } from "@/src/ui/components/screens/Notice";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { Select } from "@/src/ui/components/screens/Select";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { RecordLinkCell } from "../../../sites/_components/SiteCells";
import { formatDayInWords, formatMonth, formatShortMonth } from "../../../sites/_components/siteFormat";
import { useSitePager } from "../../../sites/_components/useSitePagedTable";
import { useSiteSearch } from "../../../sites/_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../../sites/_components/useSiteSort";
import { fmt, HeadingHint, NAME_COLUMN, NARROW } from "../TopicCells";
import type { MapKind } from "../map/PageMindMap";
import { mapPageHref, mapPlanHref, mapsHref, mapTopicHref } from "./mapHrefs";
import type { MapPageRow, MapStatusKey, MapsModel } from "./mapsModel";
import { useMaps } from "./MapsContext";

/** Topical Maps' shared parts: the header's labels, the website picker, a page's status and the table of pages. */

export const KINDS: MapKind[] = ["SELLS", "GUIDE", "CASE_STUDY"];
export const mapIcon = (size: "page" | "detail" = "page") => <MapIcon className={`${size === "page" ? "h-5 w-5" : "h-6 w-6"} text-brand`} />;
export const dayOf = (at: number) => formatDayInWords(new Date(at).toISOString().slice(0, 10));

/** A figure in mono, or a quiet word where there isn't one, saying why on hover. */
export function figure(value: number | null, none: string, hover?: string) {
  return value === null
    ? <span className="text-[12px] text-muted" title={hover}>{none}</span>
    : <span className="font-mono text-[12px] text-foreground">{fmt(value)}</span>;
}

/** A page's status in words with its shape: you have it, to improve or to write. */
export function MapStatus({ status }: { status: MapStatusKey }) {
  const t = useTranslations("insights.topicalMaps.status");
  if (status === "HAVE") return <StatusLabel tone="success">{t("have")}</StatusLabel>;
  if (status === "IMPROVE") return <StatusLabel tone="info">{t("improve")}</StatusLabel>;
  return <StatusLabel tone="warning">{t("write")}</StatusLabel>;
}

/** A plan's month as a chart and a table say it, "Jan 27", and in full, "January 2027". */
export const shortMonth = formatShortMonth;
export const longMonth = formatMonth;

/** When the map was made, and a newer one being made now. */
export function MapLabels({ model }: { model: MapsModel }) {
  const t = useTranslations("insights.topicalMaps");
  return (
    <span className="flex flex-wrap items-center gap-4">
      <StatusLabel tone="success">{t("built", { day: dayOf(model.finishedAt) })}</StatusLabel>
      {model.making ? <StatusLabel tone="info">{t("making", { done: model.making.done, topics: model.making.topics })}</StatusLabel> : null}
    </span>
  );
}

/** The company's websites, for one with more than one: each opens its own maps. */
export function MapsWebsitePicker() {
  const t = useTranslations("insights.topicalMaps");
  const router = useRouter();
  const { siteId } = useMaps();
  const websites = useQuery(api.topicScreens.topicWebsites, {});
  if (!websites || websites.length < 2) return null;
  const host = websites.find((website) => website.siteId === siteId)?.host ?? "";
  return (
    <Select chip={{ label: t("website"), choice: host, changed: false }} aria-label={t("website")} value={siteId} onChange={(next) => router.push(mapsHref(next))}>
      {websites.map((website) => <option key={website.siteId} value={website.siteId}>{website.host}</option>)}
    </Select>
  );
}

/**
 * A Topical Maps chart: the kit's `ChartCard`, with the caption a downloaded chart carries, the website and the platform's
 * name. It reads the website from the map, never Visibility's site read (`SiteChartCard`), so the pages open whether
 * Visibility is on or off, as Topics' `TopicChartCard` does. Its charts over time are a map's cover and places, checked
 * once a month, and the months a plan still has to come.
 */
export function MapChartCard({ title, hint, exportName, enoughData, controls, children }: { title: string; hint: ReactNode; exportName: string; enoughData: boolean; controls?: ReactNode; children: ReactNode }) {
  const { platformName } = useSystemSettings();
  const { model } = useMaps();
  const caption = [model?.host, platformName].filter(Boolean).join(" · ");
  return <ChartCard title={title} hint={hint} exportName={exportName} caption={caption} enoughData={enoughData} controls={controls} updates="checks">{children}</ChartCard>;
}

/** A website with no map yet: being made, stopped, or waiting for its key topics. Under the page's title. */
export function NoMapYet() {
  const t = useTranslations("insights.topicalMaps");
  const { home } = useMaps();
  const making = home?.making;
  return (
    <div className="flex flex-col gap-9 pb-8">
      <PageHeader icon={mapIcon()} title={t("title")} action={<MapsWebsitePicker />} divider />
      {making
        ? <Notice>{t("none.making", { done: making.done, topics: making.topics })}</Notice>
        : home?.stopped
          ? <Notice tone="warning">{t("none.stopped", { why: home.stopped })}</Notice>
          : <Notice>{t("none.waiting")}</Notice>}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// The table of pages, on a key topic's page and the list of every page (the canvas's Way 2, agreed 11 December 2026:
// "go with way 2"). Its rows are the pages that sell, its main page among them, the most searched first. Each opens to show
// the guides and case studies that send readers to it, lined up with the table's columns (`FoldLines`). A guide or case
// study whose page isn't in the list is a row of its own. A row stays while it, or a page under it, fits the search and the
// tick lists. A key topic's table shows each page's month in the plan.

type PageKey = "page" | "kind" | "searches" | "plan";
/** What the Show list ticks: pages you have, to improve, to write and pages a person set, each a part of the list. */
export type ShowKey = "have" | "improve" | "write" | "changed";
const SHOW_OF: Record<MapStatusKey, ShowKey> = { HAVE: "have", IMPROVE: "improve", WRITE: "write" };
const TOPIC_WIDTH = 150;
const KIND_WIDTH = 120;
const STATUS_WIDTH = 150;
const SEARCHES_WIDTH = 124;
const PLAN_WIDTH = 130;
const mostSearched = (a: MapPageRow, b: MapPageRow) => (b.volume ?? -1) - (a.volume ?? -1) || a.order - b.order;
const rowKey = (row: MapPageRow) => `${row.groupKey}/${row.key}`;
/** The page a guide or case study sends readers to, by its key: the page it feeds, or for an older map the page it's under. */
const fedOf = (row: MapPageRow) => (row.kind === "SELLS" ? null : (row.feeds ?? row.parentKey));

/**
 * Why a page you have has nothing to do, never claiming a check that didn't run: a page with no searches has nothing to
 * check, and on a map made before plans no page was checked on Google's first page (the fresh readers, 11 December 2026).
 */
export const nothingHoverOf = (row: Pick<MapPageRow, "searches" | "mainSearch">) =>
  row.searches.length === 0 ? "plan.nothingNoSearchHover" : row.mainSearch ? "plan.nothingHover" : "plan.nothingOldHover";

/** A page's month in its plan, opening the plan, or "Nothing to do" for a page Google shows well, or "Not planned" on a map made before plans. */
export function PlanCell({ siteId, row }: { siteId: string; row: MapPageRow }) {
  const t = useTranslations("insights.topicalMaps");
  if (row.month) return <RecordLinkCell href={mapPlanHref(siteId, row.groupKey)}>{shortMonth(row.month)}</RecordLinkCell>;
  // A page still to write or improve on a map made before plans has no month, which isn't "nothing to do".
  return row.status === "HAVE"
    ? <span className="text-[12px] text-muted" title={t(nothingHoverOf(row))}>{t("map.nothingToDo")}</span>
    : <span className="text-[12px] text-muted" title={t("plan.notPlannedHover")}>{t("plan.notPlanned")}</span>;
}

export function PageTable({ siteId, list, title, everyTopic, opening }: {
  siteId: string;
  list: readonly MapPageRow[];
  title: string;
  everyTopic: boolean;
  /** The Show list's ticks to start: a figure box opens it on those it counts. */
  opening?: ShowKey[];
}) {
  const t = useTranslations("insights.topicalMaps");
  const { model } = useMaps();
  const router = useRouter();
  const [search, setSearch, term] = useSiteSearch();
  const showChoices: { key: ShowKey; label: string }[] = [
    { key: "have", label: t("status.have") }, { key: "improve", label: t("status.improve") }, { key: "write", label: t("status.write") }, { key: "changed", label: t("table.changed") },
  ];
  const [show, setShow] = useState<string[]>(opening ?? showChoices.map((choice) => choice.key));
  const [kinds, setKinds] = useState<string[]>(KINDS);
  const kindChoices = KINDS.map((key) => ({ key, label: t(`kinds.${key}`) }));
  const matches = wordStartMatcher(term.toLowerCase());
  const sells = new Set(list.filter((row) => row.kind === "SELLS").map(rowKey));
  // A page is shown where any of its parts is ticked: Changed by you alone shows only the pages a person set.
  const fits = (row: MapPageRow) =>
    (!matches || matches(row.name)) && kinds.includes(row.kind) && (show.includes(SHOW_OF[row.status]) || (show.includes("changed") && row.from === "PERSON"));
  const underOf = (row: MapPageRow) => row.kind !== "SELLS" ? [] : list.filter((page) => page.groupKey === row.groupKey && fedOf(page) === row.key && fits(page)).sort(mostSearched);
  const kept = list
    .filter((row) => row.kind === "SELLS" || !fedOf(row) || !sells.has(`${row.groupKey}/${fedOf(row)}`))
    .filter((row) => fits(row) || underOf(row).length > 0);
  const sorts: SiteSortColumns<MapPageRow, PageKey> = {
    page: { value: (row) => row.name, first: "asc" },
    kind: { value: (row) => t(`kinds.${row.kind}`), first: "asc" },
    searches: { value: (row) => row.volume, first: "desc" },
    plan: { value: (row) => row.month, first: "asc" },
  };
  const { rows, tableSort } = useSiteSortedList(kept, sorts, { opening: "searches", name: (row) => row.name });
  const pages = useSitePager(rows);
  // The title counts every page, those in the folds too.
  const counted = { ...pages.footer, totalCount: kept.length + kept.reduce((sum, row) => sum + underOf(row).length, 0) };
  const hrefOf = (row: MapPageRow) => mapPageHref(siteId, row.groupKey, row.key);
  const searches = (row: MapPageRow) => row.searches.length ? figure(row.volume, t("noneYet"), t("noneYetHover")) : figure(null, "–", t("columns.noSearches"));
  const foldColumns: FoldColumn<MapPageRow>[] = [
    ...(everyTopic ? [{ key: "topic", width: TOPIC_WIDTH, cell: (row: MapPageRow) => <RecordLinkCell href={mapTopicHref(siteId, row.groupKey)} cut>{row.topic}</RecordLinkCell> }] : []),
    { key: "kind", width: KIND_WIDTH, cell: (row) => <TagLabel>{t(`kinds.${row.kind}`)}</TagLabel> },
    { key: "status", width: STATUS_WIDTH, cell: (row) => <MapStatus status={row.status} /> },
    { key: "searches", width: SEARCHES_WIDTH, align: "right", cell: searches },
    ...(everyTopic ? [] : [{ key: "plan", width: PLAN_WIDTH, cell: (row: MapPageRow) => <PlanCell siteId={siteId} row={row} /> }]),
  ];
  return (
    <div id="pages">
      <DataTable
        rows={pages.pageRows}
        rowKey={rowKey}
        onRowClick={(row) => router.push(hrefOf(row))}
        rowDetail={{
          label: (row) => t("table.under", { name: row.name }),
          content: (row) => {
            const under = underOf(row);
            return under.length ? <FoldLines rows={under} rowKey={rowKey} name={(page) => <RecordLinkCell href={hrefOf(page)} cut>{page.name}</RecordLinkCell>} columns={foldColumns} /> : null;
          },
        }}
        search={{ value: search, onChange: setSearch, placeholder: t("table.find") }}
        filters={
          <div className="flex flex-wrap items-center gap-3">
            <TickSelect label={t("table.show")} choices={showChoices} ticked={show} onChange={setShow} everyWord={t("table.everyPage")} />
            <TickSelect label={t("table.kind")} choices={kindChoices} ticked={kinds} onChange={setKinds} everyWord={t("table.everyKind")} />
          </div>
        }
        cardHeader={<TableBar footer={counted} noun="pages" title={title} />}
        empty={{ icon: <MapIcon className="h-8 w-8 text-muted/30" />, label: t("table.empty") }}
        footer={pages.footer}
        sort={tableSort}
        columns={[
          { key: "page", header: t("columns.page"), sortable: true, className: NAME_COLUMN, cell: (row) => <RecordLinkCell href={hrefOf(row)} cut>{row.name}</RecordLinkCell> },
          ...(everyTopic ? [{
            key: "topic", header: <HeadingHint words={t("columns.topic")} hover={t("columns.topicHover")} />, className: NARROW,
            cell: (row: MapPageRow) => <ColumnWidth width={TOPIC_WIDTH}><RecordLinkCell href={mapTopicHref(siteId, row.groupKey)} cut>{row.topic}</RecordLinkCell></ColumnWidth>,
          }] : []),
          { key: "kind", header: <HeadingHint words={t("columns.kind")} hover={t("columns.kindHover")} />, sortable: true, className: NARROW, cell: (row) => <ColumnWidth width={KIND_WIDTH}><TagLabel>{t(`kinds.${row.kind}`)}</TagLabel></ColumnWidth> },
          { key: "status", header: <HeadingHint words={t("columns.status")} hover={model?.full === false ? t("columns.statusHoverOld") : t("columns.statusHover")} />, className: NARROW, cell: (row) => <ColumnWidth width={STATUS_WIDTH}><MapStatus status={row.status} /></ColumnWidth> },
          { key: "searches", header: <HeadingHint words={t("columns.searches")} hover={t("columns.searchesHover")} />, sortable: true, align: "right", className: NARROW, cell: (row) => <ColumnWidth width={SEARCHES_WIDTH} right>{searches(row)}</ColumnWidth> },
          ...(everyTopic ? [] : [{
            key: "plan", header: <HeadingHint words={t("columns.plan")} hover={t("columns.planHover")} />, sortable: true, className: NARROW,
            cell: (row: MapPageRow) => <ColumnWidth width={PLAN_WIDTH}><PlanCell siteId={siteId} row={row} /></ColumnWidth>,
          }]),
        ]}
      />
    </div>
  );
}
