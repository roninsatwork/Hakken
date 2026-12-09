"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { Network } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { ChartReadoutTable } from "@/src/ui/components/charts/ChartReadoutTable";
import { SiteBarChart } from "@/src/ui/components/charts/SiteCharts";
import { CHART_SERIES_ORANGE } from "@/src/ui/components/charts/chartPalette";
import { RecordLinkCell } from "@/src/app/(dashboard)/app/sites/_components/SiteCells";
import { TopicChartCard } from "../TopicChartCard";
import { useSitePager } from "@/src/app/(dashboard)/app/sites/_components/useSitePagedTable";
import { useSiteSearch } from "@/src/app/(dashboard)/app/sites/_components/useSiteParam";
import { HeadingHint, NAME_COLUMN, NARROW, fmt, mono } from "../TopicCells";
import { sitePageHref, topicPartHref } from "../topicHrefs";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { useTopicHeader, type TopicReady } from "./TopicScreen";
import { KEYLESS, useOf } from "./TopicBits";
import { CheckedOn } from "../map/TopicMapParts";
import { linkRows, ownPart, samePage, shortPage, type LinkRow } from "./topicPageData";
import { openingKey } from "../openingKey";

/** A page none of the website's classifications catches, as the filter keys it. */
const UNCLASSIFIED = "";

/**
 * How a page links with the others, as the Show filter and the boxes over the table split them. A page can be more than
 * one, and shows while any of its own is ticked.
 */
export type LinkShow = "noIn" | "noOut" | "fromMain" | "toMain" | "rest";
export const LINK_SHOWS: LinkShow[] = ["noIn", "noOut", "fromMain", "toMain", "rest"];

/**
 * The links between your pages in the topic (the Topics canvas's `TopicLinksPage`): links in the pages' own words,
 * the menu left out, as the month's read of each page found them.
 */
export function TopicLinksBoard({ ready }: { ready: TopicReady }) {
  const header = useTopicHeader("links", ready);
  const kinds = useQuery(api.topicSerpScreens.topicPageKinds, { siteId: ready.siteId, topicKey: ready.topicKey });
  const part = ownPart(ready.detail);
  const kindOf = new Map((kinds?.pages ?? []).map((page) => [page.page, page.classification ?? UNCLASSIFIED]));
  const rows = (part ? linkRows(part) : []).map((row) => ({ ...row, kind: kindOf.get(row.page) ?? UNCLASSIFIED }));
  const params = useSearchParams();
  return (
    <>
      {/* The days your pages were read, where the links come from (8 December 2026). */}
      <DetailHeader {...header} pills={kinds?.readDays ? <CheckedOn span={kinds.readDays} day={null} /> : header.pills} />
      {kinds !== undefined && <Board key={openingKey(params)} ready={ready} rows={rows} />}
    </>
  );
}

type KindRow = LinkRow & { kind: string };

function Board({ ready, rows }: { ready: TopicReady; rows: KindRow[] }) {
  const t = useTranslations("insights.topics.topic.links");
  const of = useOf();
  const { detail, siteId, topicKey, own } = ready;
  const kinds = [...new Set(rows.map((row) => row.kind))].sort((a, b) => (a === UNCLASSIFIED ? 1 : b === UNCLASSIFIED ? -1 : a.localeCompare(b)));
  const [ticked, setTicked] = useState<string[]>(kinds);
  const opening = useSearchParams().get("show");
  const [showing, setShowing] = useState<string[]>(LINK_SHOWS.includes(opening as LinkShow) ? [opening as LinkShow] : [...LINK_SHOWS]);
  const [search, setSearch, settled] = useSiteSearch();
  const matches = wordStartMatcher(settled.toLowerCase());
  const pageHref = (path: string) => sitePageHref(siteId, topicKey, own, path);
  const kindName = (kind: string) => (kind === UNCLASSIFIED ? t("unclassified") : kind);

  // The topic's page on your website, and the others.
  const mainPath = detail.page && !detail.page.isNew ? detail.page.path : null;
  const main = mainPath ? rows.find((row) => samePage(row.path) === samePage(mainPath)) ?? null : null;
  const others = rows.filter((row) => row !== main);
  const links = ownPart(detail)?.links ?? [];
  const linkedFromMain = (row: KindRow) => !!main && row !== main && links.some((link) => link.from === main.page && link.to === row.page);
  const linkingToMain = (row: KindRow) => !!main && row !== main && links.some((link) => link.from === row.page && link.to === main.page);
  const showsOf = (row: KindRow): LinkShow[] => {
    const out: LinkShow[] = [];
    if (row.linksIn === 0) out.push("noIn");
    if (row.linksOut === 0) out.push("noOut");
    if (linkedFromMain(row)) out.push("fromMain");
    if (linkingToMain(row)) out.push("toMain");
    return out.length ? out : ["rest"];
  };
  const shown = rows.filter((row) => ticked.includes(row.kind) && showsOf(row).some((show) => showing.includes(show)) && (!matches || matches(row.path.replace(/[/-]/g, " "))));
  const pager = useSitePager(shown);
  const bars = rows.map((row) => ({ label: row === main ? t("mainPage") : shortPage(row.path), path: row.path, words: row.linksIn }));
  // Each box opens the table narrowed to the pages it counts (8 December 2026).
  const opens = (show: LinkShow) => `${topicPartHref(siteId, topicKey, "links")}?show=${show}#links`;

  return (
    <>
      <FigureRow columns={4}>
        <Figure emphasis label={t("noLinksIn")} value={of(rows.filter((row) => row.linksIn === 0).length, rows.length)} href={opens("noIn")} />
        <Figure label={t("noLinksOut")} value={of(rows.filter((row) => row.linksOut === 0).length, rows.length)} href={opens("noOut")} />
        <Figure label={t("fromMain")} value={of(others.filter(linkedFromMain).length, others.length)} href={opens("fromMain")} />
        <Figure label={t("toMain")} value={of(others.filter(linkingToMain).length, others.length)} href={opens("toMain")} />
      </FigureRow>
      <TopicChartCard title={t("chartTitle")} hint={t("chartHint")} exportName={`${own}-${topicKey}-links`} enoughData>
        <div className={KEYLESS}>
          <SiteBarChart
            data={bars}
            named
            series={[{ key: "words", name: t("linking"), colour: CHART_SERIES_ORANGE }]}
            labels={(value) => fmt(value)}
            readout={({ row }) => (
              <ChartReadoutTable
                heading={String(row.path)}
                columns={[{ key: "count", label: t("linking") }]}
                rows={[{ key: "words", name: t("linking"), colour: CHART_SERIES_ORANGE, cells: { count: { text: fmt(Number(row.words)) } } }]}
              />
            )}
          />
        </div>
      </TopicChartCard>
      <div id="links">
        <DataTable
          rows={pager.pageRows}
          rowKey={(row) => row.page}
          search={{ value: search, onChange: setSearch, placeholder: t("search") }}
          filters={
            <>
              <TickSelect align="end" changed={false} label={t("show")} everyWord={t("everyPage")} choices={LINK_SHOWS.map((key) => ({ key, label: t(`shows.${key}`) }))} ticked={showing} onChange={setShowing} />
              <TickSelect align="end" changed={false} label={t("classification")} everyWord={t("everyClassification")} choices={kinds.map((kind) => ({ key: kind, label: kindName(kind) }))} ticked={ticked} onChange={setTicked} />
            </>
          }
          cardHeader={<TableBar footer={pager.footer} noun="pages" title={t("tableTitle")} description={t("tableDescription")} />}
          empty={{ icon: <Network className="h-8 w-8 text-muted/30" />, label: t("none") }}
          footer={pager.footer}
          columns={[
            { key: "page", header: <HeadingHint words={t("page")} hover={t("pageHover")} />, className: NAME_COLUMN, cell: (row) => <RecordLinkCell cut href={pageHref(row.path)}>{row.path}</RecordLinkCell> },
            { key: "kind", header: <HeadingHint words={t("kind")} hover={t("kindHover")} />, className: NARROW, cell: (row) => <span className="text-[13px] text-muted">{kindName(row.kind)}</span> },
            { key: "words", header: <HeadingHint words={t("linksIn")} hover={t("linksInHover")} />, align: "right", className: NARROW, cell: (row) => mono(fmt(row.linksIn), row.linksIn === 0) },
            { key: "out", header: <HeadingHint words={t("linksOut")} hover={t("linksOutHover")} />, align: "right", className: NARROW, cell: (row) => mono(fmt(row.linksOut), row.linksOut === 0) },
          ]}
        />
      </div>
    </>
  );
}
