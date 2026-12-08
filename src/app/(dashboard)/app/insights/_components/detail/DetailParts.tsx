"use client";

import { useState, type ComponentProps, type ReactNode } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Network } from "lucide-react";
import { DataTable, type DataTableColumn } from "@/src/ui/components/screens/DataTable";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { SITE_SERIES_COLOURS, SiteBarChart } from "@/src/ui/components/charts/SiteCharts";
import { CHART_COMPARATOR_GREY, CHART_ENGAGEMENT_RAMP } from "@/src/ui/components/charts/chartPalette";
import { RecordLinkCell } from "@/src/app/(dashboard)/app/sites/_components/SiteCells";
import { TopicChartCard } from "../TopicChartCard";
import { useSitePager } from "@/src/app/(dashboard)/app/sites/_components/useSitePagedTable";
import { useSiteSortedList, type SiteSortColumns } from "@/src/app/(dashboard)/app/sites/_components/useSiteSort";
import { useSiteSearch } from "@/src/app/(dashboard)/app/sites/_components/useSiteParam";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { HeadingHint, NAME_COLUMN, NARROW, fmt, mono, quietDash } from "../TopicCells";
import { BANDS, STANDINGS, TODO_TONE, bandOf, standingsOf, todoOf, type Band, type KeyRow, type Standing } from "./detailData";

/**
 * The parts Topical Authority's detail screens share, as the Topics canvas drew them (`main.tsx.txt`): the places
 * charts, a page's link, and a topic's keywords table.
 */

/**
 * Every chart here has a hover naming each line, so the key under it is left off (Anthony, 6 December 2026: "i dont
 * want these labels if we have hover states on any chart").
 */
export const NO_KEY = "[&_.recharts-legend-wrapper]:hidden";

/** The places a website ranks in, darkest for the best, as the app's ramps carry a scale. */
const BAND_COLOURS: Record<Band, string> = { top: CHART_ENGAGEMENT_RAMP[0], one: CHART_ENGAGEMENT_RAMP[1], two: CHART_ENGAGEMENT_RAMP[2], further: CHART_ENGAGEMENT_RAMP[3], none: CHART_COMPARATOR_GREY };

/** A page named in a sentence, opening its page. */
export function InlineLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link href={href} className="text-info hover:underline">{children}</Link>;
}

/** A website's page in a table, cut to one line and whole on hover. */
export function PageLink({ href, children }: { href: string; children: string }) {
  return <RecordLinkCell cut href={href} className="text-[12px] text-info">{children}</RecordLinkCell>;
}

/** A table heading that says what it means on hover. */
export const head = (words: string, hover: string) => <HeadingHint words={words} hover={hover} />;

/** The places a ranked keyword can have, best first: a chart of places with "Not ranking" left off. */
export const RANKED: Band[] = BANDS.filter((band) => band !== "none");

/**
 * How many of a set of keywords each website has in each place on Google: a bar a place, a website a colour. A group's
 * websites draw the ranked places only, with a 0 where a website has none (`ranked`, 7 December 2026).
 */
export function PlaceBands({ title, hint, rows, lines, exportName, ranked = false }: {
  title: string;
  hint: string;
  rows: readonly KeyRow[];
  lines: { key: string; name: string; colour: string; place: (row: KeyRow) => number | null }[];
  exportName: string;
  ranked?: boolean;
}) {
  const t = useTranslations("insights.topics.detail.places");
  const data = (ranked ? RANKED : BANDS).map((band) => ({ label: t(band), ...Object.fromEntries(lines.map((line) => [line.key, rows.filter((row) => bandOf(line.place(row)) === band).length])) }));
  return (
    <TopicChartCard tracked title={title} hint={hint} exportName={exportName} enoughData={rows.length > 0}>
      <div className={NO_KEY}>
        <SiteBarChart data={data} named series={lines.map((line) => ({ key: line.key, name: line.name, colour: line.colour }))} labels={(value) => fmt(value)} zeros={ranked} />
      </div>
    </TopicChartCard>
  );
}

/**
 * Each website's keywords from a set, a bar a website split by the place it has on Google. A group's websites give it
 * their own title, put the website with the most first and write each bar's total over it, 0 included (`totals`,
 * 7 December 2026).
 */
export function CoverChart({ rows, sites, own, exportName, title, hint, totals = false }: {
  rows: readonly KeyRow[];
  sites: readonly string[];
  own: string;
  exportName: string;
  title?: string;
  hint?: string;
  totals?: boolean;
}) {
  const t = useTranslations("insights.topics.detail");
  const tc = useTranslations("insights.topics.common");
  const count = (host: string) => rows.filter((row) => row.at[host]).length;
  const order = totals ? [...sites].sort((a, b) => count(b) - count(a)) : sites;
  const data = order.map((host) => ({
    label: host === own ? tc("you", { host }) : host,
    ...Object.fromEntries(RANKED.map((band) => [band, rows.filter((row) => row.at[host] && bandOf(row.at[host].position) === band).length])),
  }));
  return (
    <TopicChartCard tracked title={title ?? t("cover.title")} hint={hint ?? t("cover.hint")} exportName={exportName} enoughData={rows.length > 0}>
      <div className={NO_KEY}>
        <SiteBarChart
          data={data}
          named
          stacked
          series={RANKED.map((band) => ({ key: band, name: t(`places.${band}`), colour: BAND_COLOURS[band] }))}
          {...(totals ? { zeros: true, labels: (value: number, key: string) => (key === "whole" ? fmt(value) : null) } : {})}
        />
      </div>
    </TopicChartCard>
  );
}

/** Where a keyword table's names open. */
export type KeywordLinks = {
  keyword: (row: KeyRow) => string;
  /** The tracked website in the best place, opening its page. */
  leader: (row: KeyRow) => string | null;
  /** The keyword's subtopic, by name, opening its brief. */
  subtopic: (row: KeyRow) => { name: string; href: string } | null;
};

type KeywordSort = "keyword" | "volume" | "you" | "best";
const KEYWORD_SORTS: SiteSortColumns<KeyRow, KeywordSort> = {
  keyword: { value: (row) => row.search, first: "asc" },
  volume: { value: (row) => row.volume, first: "desc" },
  you: { value: (row) => row.you, first: "asc" },
  best: { value: (row) => row.leaderPosition, first: "asc" },
};

type TopicKeywordsProps = {
  list: readonly KeyRow[];
  title: string;
  links: KeywordLinks;
  filtered?: boolean;
  /** The last column: the keyword's subtopic, what to do, or the page the tracked website in the best place ranks with. */
  last?: "sub" | "page" | "todo";
  id?: string;
  /** Search Console's dates, when its figures are in the rows. */
  searchConsole?: { from: string; to: string } | null;
};

/**
 * A screen ending in a topic's keywords: its header, its figures and charts, then the keywords. The keywords pages, a
 * subtopic's and your page's are all built this way, as the canvas drew them.
 */
export function KeywordsScreen({ header, children, keywords }: { header: ComponentProps<typeof DetailHeader>; children?: ReactNode; keywords: TopicKeywordsProps }) {
  return (
    <>
      <DetailHeader {...header} />
      {children}
      <TopicKeywords {...keywords} />
    </>
  );
}

/**
 * A topic's keywords, shared by its keywords pages, a subtopic's and your page's. Where you stand on each: two of your
 * pages compete for it, a near miss, missing, or the rest you rank for. A keyword shows while any of its own is ticked.
 */
function TopicKeywords({ list, title, links, filtered = true, last = "sub", id, searchConsole }: TopicKeywordsProps) {
  const t = useTranslations("insights.topics.detail.table");
  const present = STANDINGS.filter((standing) => list.some((row) => standingsOf(row).includes(standing)));
  const [shown, setShown] = useState<Standing[]>(present);
  const [search, setSearch, settled] = useSiteSearch();
  const matches = wordStartMatcher(settled.toLowerCase());
  const rows = list.filter((row) => (!filtered || standingsOf(row).some((standing) => shown.includes(standing))) && (!matches || matches(row.search)));
  const { rows: sorted, tableSort } = useSiteSortedList(rows, KEYWORD_SORTS, { opening: "volume", name: (row) => row.search });
  const pager = useSitePager(sorted);
  const lastColumn: DataTableColumn<KeyRow> = last === "todo"
    ? { key: "todo", header: head(t("todo"), t("todoHover")), className: NARROW, cell: (row) => { const todo = todoOf(row); return <StatusLabel tone={TODO_TONE[todo]}>{t(todo)}</StatusLabel>; } }
    : last === "sub"
      ? { key: "sub", header: head(t("subtopic"), t("subtopicHover")), className: NARROW, cell: (row) => { const sub = links.subtopic(row); return sub ? <RecordLinkCell href={sub.href}>{sub.name}</RecordLinkCell> : quietDash(t("noSubtopic")); } }
      : { key: "page", header: head(t("theirPage"), t("theirPageHover")), className: "w-[26%] max-w-0", cell: (row) => { const href = links.leader(row); return row.leaderPage && href ? <PageLink href={href}>{row.leaderPage}</PageLink> : quietDash(t("noTracked")); } };
  return (
    <div id={id}>
      <DataTable
        rows={pager.pageRows}
        rowKey={(row) => `${row.topicKey ?? ""}|${row.search}`}
        search={{ value: search, onChange: setSearch, placeholder: t("search") }}
        filters={filtered ? (
          <TickSelect align="end" changed={false} label={t("show")} everyWord={t("every")} choices={present.map((standing) => ({ key: standing, label: t(standing) }))} ticked={shown} onChange={(next) => setShown(next as Standing[])} />
        ) : undefined}
        cardHeader={<TableBar footer={pager.footer} noun="keywords" title={title} description={filtered && searchConsole ? t("describeSearchConsole", searchConsole) : t("describe")} />}
        empty={{ icon: <Network className="h-8 w-8 text-muted/30" />, label: t("noMatch") }}
        footer={pager.footer}
        sort={tableSort}
        columns={[
          { key: "keyword", header: head(t("keyword"), t("keywordHover")), sortable: true, className: last === "page" ? "w-[34%] max-w-0 min-w-[160px]" : NAME_COLUMN, cell: (row) => <RecordLinkCell cut href={links.keyword(row)}>{row.search}</RecordLinkCell> },
          { key: "volume", header: head(t("volume"), t("volumeHover")), sortable: true, align: "right", className: NARROW, cell: (row) => mono(fmt(row.volume)) },
          { key: "you", header: head(t("you"), t("youHover")), sortable: true, align: "right", className: NARROW, cell: (row) => mono(row.you === null ? "–" : String(row.you), row.you === null) },
          { key: "best", header: head(t("best"), t("bestHover")), sortable: true, align: "right", className: NARROW, cell: (row) => mono(row.leaderPosition === null ? "–" : String(row.leaderPosition), row.leaderPosition === null) },
          // Who has their best place, on every table: the subtopic's named no website (8 December 2026).
          { key: "who", header: head(t("who"), t("whoHover")), className: NARROW, cell: (row: KeyRow) => { const href = links.leader(row); return row.leader && href ? <RecordLinkCell href={href}>{row.leader}</RecordLinkCell> : quietDash(t("noTracked")); } },
          lastColumn,
        ]}
      />
    </div>
  );
}

/** Yours orange, the best tracked website's colour, or the comparator grey: a chart's lines beside yours. */
export const YOU_COLOUR = SITE_SERIES_COLOURS[0];
