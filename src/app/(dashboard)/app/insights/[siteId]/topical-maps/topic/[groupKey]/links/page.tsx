"use client";

import { useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { Link2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { SITE_SERIES_COLOURS, SiteBarChart } from "@/src/ui/components/charts/SiteCharts";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { Notice } from "@/src/ui/components/screens/Notice";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { RecordLinkCell } from "../../../../../../sites/_components/SiteCells";
import { useSitePager } from "../../../../../../sites/_components/useSitePagedTable";
import { useSiteSearch } from "../../../../../../sites/_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../../../../../sites/_components/useSiteSort";
import { TopicsSees } from "../../../../../_components/TopicsSees";
import { fmt, HeadingHint, NAME_COLUMN, NARROW } from "../../../../../_components/TopicCells";
import { useMaps } from "../../../../../_components/maps/MapsContext";
import { MapChartCard } from "../../../../../_components/maps/MapParts";
import { linksEyeData } from "../../../../../_components/maps/mapsEye";
import { mapPageHref, mapTopicHref, mapsHref } from "../../../../../_components/maps/mapHrefs";
import type { MapPageRow, MapsModel } from "../../../../../_components/maps/mapsModel";

/**
 * Every link on a key topic's map (the canvas's Links board, agreed 11 December 2026): which page should link to which, the
 * words each link should use and whether the website has it. A page that sells and its key topic's main page link to each
 * other, a guide and the page it sends readers to link both ways, and guides in a group link to each other.
 */

export type MapLinkRow = FunctionReturnType<typeof api.topicalMapScreens.mapLinks>[number];
type Row = MapLinkRow & { id: string; fromPage: MapPageRow; toPage: MapPageRow };
type LinkKey = "from" | "to" | "words";
/** The pages the chart draws: those that need the most links. */
const CHART_PAGES = 12;

export default function MapLinksPage() {
  const t = useTranslations("insights.topicalMaps");
  const { model, loading, siteId } = useMaps();
  const groupKey = decodeURIComponent(useParams<{ groupKey: string }>().groupKey);
  const links = useQuery(api.topicalMapScreens.mapLinks, model ? { siteId, groupKey } : "skip");
  if (loading || (model && links === undefined)) return null;
  const topic = model?.topics.find((each) => each.key === groupKey);
  if (!model || !topic || !links) {
    return (
      <div className="flex flex-col gap-6 pb-8">
        <DetailHeader back={{ label: t("title"), href: mapsHref(siteId) }} icon={<Link2 className="h-6 w-6 text-brand" />} title={t("title")} />
        <Notice>{t("topic.gone")}</Notice>
      </div>
    );
  }
  return <LinksScreen model={model} groupKey={groupKey} name={topic.name} links={links} />;
}

function LinksScreen({ model, groupKey, name, links }: { model: MapsModel; groupKey: string; name: string; links: readonly MapLinkRow[] }) {
  const t = useTranslations("insights.topicalMaps");
  const router = useRouter();
  const { siteId } = useMaps();
  const pageOf = new Map(model.pages.filter((row) => row.groupKey === groupKey).map((row) => [row.key, row]));
  const all: Row[] = links.flatMap((link) => {
    const fromPage = pageOf.get(link.from);
    const toPage = pageOf.get(link.to);
    return fromPage && toPage ? [{ ...link, id: `${link.from}>${link.to}`, fromPage, toPage }] : [];
  });
  const [search, setSearch, term] = useSiteSearch();
  const showChoices = [{ key: "have", label: t("links.haveIt") }, { key: "add", label: t("links.toAdd") }];
  const [show, setShow] = useState<string[]>(showChoices.map((choice) => choice.key));
  const matches = wordStartMatcher(term.toLowerCase());
  const list = all.filter((row) => (!matches || matches(row.fromPage.name) || matches(row.toPage.name)) && show.includes(row.have ? "have" : "add"));
  const sorts: SiteSortColumns<Row, LinkKey> = {
    from: { value: (row) => row.fromPage.name, first: "asc" },
    to: { value: (row) => row.toPage.name, first: "asc" },
    words: { value: (row) => row.words, first: "asc" },
  };
  const { rows, tableSort } = useSiteSortedList(list, sorts, { opening: "to", name: (row) => `${row.fromPage.name} ${row.toPage.name}` });
  const pages = useSitePager(rows);
  const have = all.filter((row) => row.have).length;
  const toAdd = all.filter((row) => !row.have);
  const onWrite = toAdd.filter((row) => row.fromPage.status === "WRITE").length;
  const into = [...pageOf.values()].map((page) => ({ page, links: all.filter((row) => row.to === page.key) }))
    .filter((each) => each.links.length > 0)
    .sort((a, b) => b.links.length - a.links.length || (b.page.volume ?? 0) - (a.page.volume ?? 0));
  const eyeData = useMemo(() => linksEyeData(model, groupKey, links), [model, groupKey, links]);
  const hrefOf = (page: MapPageRow) => mapPageHref(siteId, groupKey, page.key);
  return (
    <div className="flex flex-col gap-6 pb-8">
      <TopicsSees screen="insights.mapLinks" siteId={siteId} data={eyeData} links={[{ label: name, href: mapTopicHref(siteId, groupKey) }, ...into.slice(0, 6).map((each) => ({ label: each.page.name, href: hrefOf(each.page) }))]} />
      <DetailHeader
        back={{ label: name, href: mapTopicHref(siteId, groupKey) }}
        icon={<Link2 className="h-6 w-6 text-brand" />}
        title={t("links.title", { name })}
        description={t("links.description")}
      />
      {model.full ? null : <Notice>{t("links.oldMap")}</Notice>}
      <FigureRow columns={3}>
        <Figure emphasis label={t("links.needs")} value={fmt(all.length)} href="#links" detail={t("links.needsDetail")} />
        <Figure label={t("links.have")} value={fmt(have)} href="#links" detail={t("links.haveDetail")} />
        <Figure label={t("links.add")} value={fmt(toAdd.length)} href="#links" detail={t("links.addDetail", { count: onWrite })} />
      </FigureRow>
      <MapChartCard
        title={t("links.chartTitle")}
        hint={into.length > CHART_PAGES ? t("links.chartHintSome", { count: CHART_PAGES, pages: into.length }) : t("links.chartHint")}
        exportName={`${model.host}-${groupKey}-links`}
        enoughData={into.length > 0}
      >
        <SiteBarChart
          keyless
          stacked
          named
          updateKey={false}
          data={into.slice(0, CHART_PAGES).map(({ page, links: its }) => ({ label: page.name, HAVE: its.filter((row) => row.have).length, ADD: its.filter((row) => !row.have).length }))}
          series={[
            { key: "HAVE", name: t("links.haveSeries"), colour: SITE_SERIES_COLOURS[1] },
            { key: "ADD", name: t("links.addSeries"), colour: SITE_SERIES_COLOURS[0] },
          ]}
        />
      </MapChartCard>
      <div id="links">
        <DataTable
          rows={pages.pageRows}
          rowKey={(row) => row.id}
          onRowClick={(row) => router.push(hrefOf(row.fromPage))}
          search={{ value: search, onChange: setSearch, placeholder: t("table.find") }}
          filters={<TickSelect label={t("table.show")} choices={showChoices} ticked={show} onChange={setShow} everyWord={t("links.every")} />}
          cardHeader={<TableBar footer={pages.footer} noun="links" title={t("links.everyTitle")} />}
          empty={{ icon: <Link2 className="h-8 w-8 text-muted/30" />, label: t("links.empty") }}
          footer={pages.footer}
          sort={tableSort}
          columns={[
            { key: "from", header: <HeadingHint words={t("columns.from")} hover={t("columns.fromHover")} />, sortable: true, className: NAME_COLUMN, cell: (row) => <RecordLinkCell href={hrefOf(row.fromPage)} cut>{row.fromPage.name}</RecordLinkCell> },
            { key: "to", header: <HeadingHint words={t("columns.to")} hover={t("columns.toHover")} />, sortable: true, className: NARROW, cell: (row) => <RecordLinkCell href={hrefOf(row.toPage)}>{row.toPage.name}</RecordLinkCell> },
            { key: "words", header: <HeadingHint words={t("columns.words")} hover={t("columns.wordsHover")} />, sortable: true, className: NARROW, cell: (row) => <span className="text-[13px] text-secondary">{row.words}</span> },
            { key: "status", header: <HeadingHint words={t("columns.status")} hover={t("columns.linkStatusHover")} />, className: NARROW, cell: (row) => row.have ? <StatusLabel tone="success">{t("links.haveIt")}</StatusLabel> : <StatusLabel tone="warning">{t("links.toAdd")}</StatusLabel> },
          ]}
        />
      </div>
    </div>
  );
}
