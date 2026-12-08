"use client";

import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { FileText, Network } from "lucide-react";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { rivalColour } from "@/src/ui/components/charts/SiteCharts";
import { RecordLinkCell } from "@/src/app/(dashboard)/app/sites/_components/SiteCells";
import { useSitePager } from "@/src/app/(dashboard)/app/sites/_components/useSitePagedTable";
import { useSiteSortedList, type SiteSortColumns } from "@/src/app/(dashboard)/app/sites/_components/useSiteSort";
import { useSiteSearch } from "@/src/app/(dashboard)/app/sites/_components/useSiteParam";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { sitePageHref } from "../topicHrefs";
import { NAME_COLUMN, NARROW, fmt, mono, quietDash } from "../TopicCells";
import { PlaceBands, YOU_COLOUR, head } from "./DetailParts";
import { EmptyState, TopicDetailScreen, backToTopic, checkedOfBuild, useLastChecked, type DetailReady } from "./DetailFrame";
import { YourPageScreen } from "./YourPageViews";
import { mostOften, pageOf, placeOf, samePage, sameHost, type KeyRow } from "./detailData";

/**
 * A website's page in a topic, opened from a keyword, a plan or a brief (the Topics canvas's board "page"): a tracked
 * website's page with every keyword in the topic it ranks for, and where you rank for the same ones. Your own page
 * opens as your page's own page (board "yourpage").
 */
export function SitePageView() {
  const params = useSearchParams();
  const host = params.get("host") ?? "";
  const path = params.get("path") ?? "";
  return (
    <TopicDetailScreen>
      {(ready) => sameHost(host, ready.own)
        ? <YourPageScreen siteId={ready.siteId} path={path} back={backToTopic(ready)} hosts={ready.hosts} checked={checkedOfBuild(ready.detail.build)} />
        : <TrackedPage ready={ready} host={ready.hosts.find((each) => sameHost(each, host)) ?? host} path={path} />}
    </TopicDetailScreen>
  );
}

type Sort = "keyword" | "volume" | "its" | "you";

function TrackedPage({ ready, host, path }: { ready: DetailReady; host: string; path: string }) {
  const t = useTranslations("insights.topics.detail");
  const { detail, own, tracked, siteId, topicKey } = ready;
  const name = detail.topic.name;
  const rows = ready.rows.filter((row) => row.at[host] && samePage(row.at[host].page) === samePage(path));
  const [search, setSearch, settled] = useSiteSearch();
  const matches = wordStartMatcher(settled.toLowerCase());
  const list = rows.filter((row) => !matches || matches(row.search));
  const sorts: SiteSortColumns<KeyRow, Sort> = {
    keyword: { value: (row) => row.search, first: "asc" },
    volume: { value: (row) => row.volume, first: "desc" },
    its: { value: (row) => placeOf(row, host), first: "asc" },
    you: { value: (row) => row.you, first: "asc" },
  };
  const { rows: sorted, tableSort } = useSiteSortedList(list, sorts, { opening: "volume", name: (row) => row.search });
  const pager = useSitePager(sorted);
  const checked = useLastChecked(checkedOfBuild(detail.build));
  if (rows.length === 0) return <EmptyState back={backToTopic(ready)} icon={FileText} title={t("empty.pageTitle")} description={t("empty.page", { topic: name })} />;
  const yours = rows.filter((row) => row.you !== null).length;
  const first = rows.filter((row) => placeOf(row, host) === 1).length;
  const yourFirst = rows.filter((row) => row.you === 1).length;
  const subs = new Set(rows.map((row) => row.sub).filter(Boolean)).size;
  const nearest = mostOften(rows, (row) => pageOf(row, own));
  const split = detail.topic.measured && detail.subtopics.length > 0;
  return (
    <>
      <DetailHeader
        back={backToTopic(ready)}
        icon={<FileText className="h-6 w-6 text-brand" />}
        title={`${host}${path}`}
        description={t("sitePage.description", { host, topic: name })}
        pills={checked}
      />
      <FigureRow columns={4}>
        <Figure emphasis label={t("sitePage.keywords")} value={fmt(rows.length)} href="#its-keywords" detail={t("sitePage.keywordsDetail", { count: fmt(yours) })} />
        <Figure label={t("sitePage.subtopics")} value={split ? fmt(subs) : "–"} href="#its-keywords" detail={split ? t("sitePage.subtopicsDetail", { count: fmt(detail.subtopics.length), topic: name }) : t("sitePage.notSplit")} />
        <Figure label={t("sitePage.first")} value={fmt(first)} href="#its-keywords" detail={t("sitePage.firstDetail", { count: yourFirst, total: fmt(rows.length) })} />
        <Figure
          label={t("sitePage.yourPage")}
          named
          value={<span className="block truncate" title={nearest?.value ?? undefined}>{nearest?.value ?? "–"}</span>}
          href={nearest ? sitePageHref(siteId, topicKey, own, nearest.value) : undefined}
          detail={nearest ? t("sitePage.yourPageDetail", { count: fmt(nearest.count) }) : t("sitePage.noYourPage")}
        />
      </FigureRow>
      <PlaceBands
        title={t("sitePage.chartTitle")}
        hint={t("sitePage.chartHint")}
        rows={rows}
        exportName={`${own}-${host}-places`}
        lines={[
          { key: "page", name: host, colour: ready.colour[host] ?? rivalColour(Math.max(0, tracked.indexOf(host))), place: (row) => placeOf(row, host) },
          { key: "you", name: ready.named(own), colour: YOU_COLOUR, place: (row) => row.you },
        ]}
      />
      <div id="its-keywords">
        <DataTable
          rows={pager.pageRows}
          rowKey={(row) => row.search}
          search={{ value: search, onChange: setSearch, placeholder: t("table.search") }}
          cardHeader={<TableBar footer={pager.footer} noun="keywords" title={t("sitePage.tableTitle")} description={t("table.describe")} />}
          empty={{ icon: <Network className="h-8 w-8 text-muted/30" />, label: t("table.noMatch") }}
          footer={pager.footer}
          sort={tableSort}
          columns={[
            { key: "keyword", header: head(t("table.keyword"), t("table.keywordHover")), sortable: true, className: NAME_COLUMN, cell: (row) => <RecordLinkCell cut href={ready.links.keyword(row)}>{row.search}</RecordLinkCell> },
            { key: "volume", header: head(t("table.volume"), t("table.volumeHover")), sortable: true, align: "right", className: NARROW, cell: (row) => mono(fmt(row.volume)) },
            { key: "its", header: head(t("sitePage.its"), t("sitePage.itsHover")), sortable: true, align: "right", className: NARROW, cell: (row) => mono(String(placeOf(row, host) ?? "–")) },
            { key: "you", header: head(t("table.you"), t("table.youHover")), sortable: true, align: "right", className: NARROW, cell: (row) => mono(row.you === null ? "–" : String(row.you), row.you === null) },
            { key: "sub", header: head(t("table.subtopic"), t("table.subtopicHover")), className: NARROW, cell: (row) => { const sub = ready.links.subtopic(row); return sub ? <RecordLinkCell href={sub.href}>{sub.name}</RecordLinkCell> : quietDash(t("table.noSubtopic")); } },
          ]}
        />
      </div>
    </>
  );
}
