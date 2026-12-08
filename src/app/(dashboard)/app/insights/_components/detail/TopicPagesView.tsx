"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { FileText, Network } from "lucide-react";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { SITE_SERIES_COLOURS, SiteBarChart } from "@/src/ui/components/charts/SiteCharts";
import { RecordLinkCell } from "@/src/app/(dashboard)/app/sites/_components/SiteCells";
import { TopicChartCard } from "../TopicChartCard";
import { useSitePager } from "@/src/app/(dashboard)/app/sites/_components/useSitePagedTable";
import { useSiteSortedList, type SiteSortColumns } from "@/src/app/(dashboard)/app/sites/_components/useSiteSort";
import { useSiteSearch } from "@/src/app/(dashboard)/app/sites/_components/useSiteParam";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { sitePageHref, subtopicHref } from "../topicHrefs";
import { NARROW, fmt, mono, quietDash } from "../TopicCells";
import { NO_KEY, PageLink, head } from "./DetailParts";
import { TopicDetailScreen, backToTopic, checkedOfBuild, useLastChecked, type DetailReady } from "./DetailFrame";
import { mostOften, pageOf, placeOf, type KeyRow } from "./detailData";
import { leftOut } from "../topic/topicPageData";

/**
 * Every website's pages ranking in a topic, opened from its Your pages box (the Topics canvas's board "pages"): how
 * many each website has, then every page with the subtopic it ranks in most.
 */
export function TopicPagesView() {
  return <TopicDetailScreen>{(ready) => <TopicPages ready={ready} />}</TopicDetailScreen>;
}

type PageRow = { key: string; host: string; page: string; keywords: number; subs: number; main: string | null; best: number | null };

const SORTS: SiteSortColumns<PageRow, "page" | "subs" | "keywords" | "best"> = {
  page: { value: (row) => row.key, first: "asc" },
  subs: { value: (row) => row.subs, first: "desc" },
  keywords: { value: (row) => row.keywords, first: "desc" },
  best: { value: (row) => row.best, first: "asc" },
};

/**
 * Each website's pages that rank for the topic's keywords, home pages too, with what each ranks for. Its subtopics are
 * counted among `counted` alone when it's given: the subtopics the business should answer, as the topic page counts them.
 */
export function pageRows(rows: readonly KeyRow[], sites: readonly string[], counted?: ReadonlySet<string>): PageRow[] {
  return sites.flatMap((host) => {
    const by = new Map<string, KeyRow[]>();
    for (const row of rows) {
      const page = pageOf(row, host);
      if (page) by.set(page, [...(by.get(page) ?? []), row]);
    }
    return [...by.entries()].map(([page, held]) => {
      const places = held.map((row) => placeOf(row, host)).filter((place): place is number => place !== null);
      return {
        key: `${host}${page}`,
        host,
        page,
        keywords: held.length,
        subs: new Set(held.map((row) => row.sub).filter((sub) => sub && (!counted || counted.has(sub)))).size,
        main: mostOften(held, (row) => row.sub)?.value ?? null,
        best: places.length ? Math.min(...places) : null,
      };
    });
  });
}

function TopicPages({ ready }: { ready: DetailReady }) {
  const t = useTranslations("insights.topics.detail.pages");
  const tt = useTranslations("insights.topics.detail.table");
  const { detail, rows, sites, own, siteId, topicKey } = ready;
  const name = detail.topic.name;
  // Subtopics the business should answer, as the topic page's "Subtopics on page one" counts them (8 December 2026: 12 here, 11 there).
  const counted = new Set(detail.subtopics.filter((subtopic) => !leftOut(subtopic)).map((subtopic) => subtopic.key));
  const all = pageRows(rows, sites, counted);
  const subtopicName = new Map(detail.subtopics.map((subtopic) => [subtopic.key, subtopic.name]));
  // A website's own link to its pages ticks that website alone ("Click a website to see its pages").
  const only = useSearchParams().get("site");
  const [ticked, setTicked] = useState<string[]>(() => (only && sites.includes(only) ? [only] : [...sites]));
  const [search, setSearch, settled] = useSiteSearch();
  const matches = wordStartMatcher(settled.toLowerCase());
  const list = all.filter((row) => ticked.includes(row.host) && (!matches || matches(row.key.replace(/[/.-]/g, " "))));
  const { rows: sorted, tableSort } = useSiteSortedList(list, SORTS, { opening: "keywords", name: (row) => row.key });
  const pager = useSitePager(sorted);
  const bars = sites.map((host) => ({ label: host, value: all.filter((row) => row.host === host).length })).sort((a, b) => b.value - a.value);
  const checked = useLastChecked(checkedOfBuild(detail.build));
  return (
    <>
      <DetailHeader
        back={backToTopic(ready)}
        icon={<FileText className="h-6 w-6 text-brand" />}
        title={t("title", { topic: name })}
        description={t("description", { topic: name })}
        pills={checked}
      />
      <TopicChartCard tracked title={t("chartTitle")} hint={t("chartHint")} exportName={`${own}-${topicKey}-pages`} enoughData={all.length > 0}>
        <div className={NO_KEY}>
          <SiteBarChart data={bars} named series={[{ key: "value", name: t("series"), colour: SITE_SERIES_COLOURS[1] }]} highlight={{ colour: SITE_SERIES_COLOURS[0], rows: (row) => row.label === own }} labels={(value) => fmt(value)} />
        </div>
      </TopicChartCard>
      <DataTable
        rows={pager.pageRows}
        rowKey={(row) => row.key}
        search={{ value: search, onChange: setSearch, placeholder: t("search") }}
        filters={<TickSelect align="end" changed={false} label={t("website")} everyWord={t("everyWebsite")} choices={sites.map((host) => ({ key: host, label: ready.named(host) }))} ticked={ticked} onChange={setTicked} />}
        cardHeader={<TableBar footer={pager.footer} noun="pages" title={t("tableTitle")} description={t("tableDescription")} />}
        empty={{ icon: <Network className="h-8 w-8 text-muted/30" />, label: t("noMatch") }}
        footer={pager.footer}
        sort={tableSort}
        columns={[
          { key: "page", header: head(t("page"), t("pageHover")), sortable: true, className: "w-[42%] max-w-0 min-w-[160px]", cell: (row) => <PageLink href={sitePageHref(siteId, topicKey, row.host, row.page)}>{row.key}</PageLink> },
          { key: "main", header: head(t("subtopic"), t("subtopicHover")), className: NARROW, cell: (row) => { const sub = row.main ? subtopicName.get(row.main) : undefined; return row.main && sub ? <RecordLinkCell href={subtopicHref(siteId, topicKey, row.main)}>{sub}</RecordLinkCell> : quietDash(tt("noSubtopic")); } },
          { key: "subs", header: head(t("subtopics"), t("subtopicsHover", { count: counted.size })), sortable: true, align: "right", className: NARROW, cell: (row) => mono(fmt(row.subs)) },
          { key: "keywords", header: head(t("keywords"), t("keywordsHover", { topic: name })), sortable: true, align: "right", className: NARROW, cell: (row) => mono(fmt(row.keywords)) },
          { key: "best", header: head(t("best"), t("bestHover", { topic: name })), sortable: true, align: "right", className: NARROW, cell: (row) => mono(row.best === null ? "–" : String(row.best), row.best === null) },
        ]}
      />
    </>
  );
}
