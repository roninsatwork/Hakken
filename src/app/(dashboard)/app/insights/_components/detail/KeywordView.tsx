"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import type { FunctionReturnType } from "convex/server";
import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { Network, Search as SearchIcon } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { SiteLineChart, rivalColour, type SiteSeries } from "@/src/ui/components/charts/SiteCharts";
import { RecordLinkCell } from "@/src/app/(dashboard)/app/sites/_components/SiteCells";
import { TopicChartCard } from "../TopicChartCard";
import { SiteMark } from "@/src/app/(dashboard)/app/sites/_components/SiteMark";
import { datedRow, overTheDates } from "@/src/app/(dashboard)/app/sites/_components/datedRows";
import { formatMonthInWords } from "@/src/app/(dashboard)/app/sites/_components/siteFormat";
import { useSiteSearch } from "@/src/app/(dashboard)/app/sites/_components/useSiteParam";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { sitePageHref, sitePagesHref, subtopicHref, topicPartHref, yourPagesHref } from "../topicHrefs";
import { NARROW, fmt, mono, quietDash } from "../TopicCells";
import { NO_KEY, PageLink, YOU_COLOUR, head } from "./DetailParts";
import { EmptyState, TopicDetailScreen, backToTopic, checkedOfBuild, useLastChecked, type DetailReady } from "./DetailFrame";
import { placeOf, type KeyRow } from "./detailData";

/**
 * A keyword's own page, inside Insights (the Topics canvas's board "keyword"): where each website stands for it, where
 * they've stood at each monthly check, and who ranks with which page.
 */
export function KeywordView() {
  return <TopicDetailScreen>{(ready) => <KeywordPage ready={ready} />}</TopicDetailScreen>;
}

/** A figure's value kept to one line, whole on hover. */
const oneLine = (text: string) => <span className="block truncate" title={text}>{text}</span>;

/** The last day of a month, "2026-11" → "2026-11-30". */
const monthEnd = (month: string) => {
  const [year, at] = month.split("-").map(Number);
  return new Date(Date.UTC(year, at, 0)).toISOString().slice(0, 10);
};

function KeywordPage({ ready }: { ready: DetailReady }) {
  const t = useTranslations("insights.topics.detail");
  const { siteId, topicKey, detail, rows } = ready;
  const keyword = useSearchParams().get("k") ?? "";
  const row = rows.find((entry) => entry.search === keyword);
  const history = useQuery(api.topicPageScreens.topicKeywordLines, row ? { siteId, topicKey, keyword } : "skip");
  if (!row) return <EmptyState back={backToTopic(ready)} icon={SearchIcon} title={t("empty.keywordTitle")} description={t("empty.keyword", { topic: detail.topic.name })} />;
  return <Keyword ready={ready} row={row} history={history ?? null} />;
}

type History = NonNullable<FunctionReturnType<typeof api.topicPageScreens.topicKeywordLines>>;

type Standing = { host: string; position: number | null; page: string | null };

function Keyword({ ready, row, history }: { ready: DetailReady; row: KeyRow; history: History | null }) {
  const t = useTranslations("insights.topics.detail");
  const { siteId, topicKey, detail, own, sites, tracked, hosts } = ready;
  const name = detail.topic.name;
  const sub = row.sub ? detail.subtopics.find((entry) => entry.key === row.sub) : undefined;
  const subRows = sub ? ready.rows.filter((entry) => entry.sub === sub.key) : [];
  const checked = useLastChecked(checkedOfBuild(detail.build));

  // The lines: yours, then each tracked website Visibility checked for it, each keeping its colour when others are off.
  const lines = new Map((history?.lines ?? []).map((line) => [hosts[line.site], line.points]));
  const drawn = tracked.filter((host) => (lines.get(host) ?? []).length > 0);
  const [picked, setPicked] = useState<string[] | null>(null);
  const ticked = picked ?? drawn;
  const keyOf = (host: string) => `p_${host.replace(/[^a-z0-9]/gi, "_")}`;
  const series: SiteSeries[] = [
    { key: keyOf(own), name: ready.named(own), colour: YOU_COLOUR },
    ...drawn.filter((host) => ticked.includes(host)).map((host) => ({ key: keyOf(host), name: host, colour: ready.colour[host] ?? rivalColour(tracked.indexOf(host)) })),
  ];
  const byMonth = new Map<string, { day: string; lastDay: string; values: Record<string, number | null> }>();
  for (const host of [own, ...drawn.filter((entry) => ticked.includes(entry))]) {
    for (const point of lines.get(host) ?? []) {
      const step = byMonth.get(point.month) ?? { day: `${point.month}-01`, lastDay: point.lastDay, values: {} };
      step.values[keyOf(host)] = point.position;
      if (point.lastDay > step.lastDay) step.lastDay = point.lastDay;
      byMonth.set(point.month, step);
    }
  }
  const chartRows = history
    ? overTheDates([...byMonth.values()].sort((a, b) => a.day.localeCompare(b.day)).map((step) => datedRow(step, step.values)), `${history.from}-01`, monthEnd(history.to), "month")
    : [];
  const months = [...lines.values()].flatMap((points) => points.map((point) => point.month)).sort();
  const began = history && months[0] && months[0] > history.from ? formatMonthInWords(months[0]) : null;

  const best = tracked.map((host) => ({ host, place: placeOf(row, host) })).filter((entry): entry is { host: string; place: number } => entry.place !== null).sort((a, b) => a.place - b.place)[0];
  const sc = ready.searchConsole;
  const scDetail = row.sc && sc ? oneLine(t("keyword.average", sc)) : sc ? t("keyword.notShown", sc) : t("keyword.notChecked");

  const [search, setSearch, settled] = useSiteSearch("sites");
  const matches = wordStartMatcher(settled.toLowerCase());
  // The page Google showed, the home page too: on this page "Not ranking" means no place at all.
  const standings: Standing[] = sites.map((host) => ({ host, position: placeOf(row, host), page: row.at[host]?.page ?? null }))
    .sort((a, b) => (a.position ?? 999) - (b.position ?? 999))
    .filter((entry) => !matches || matches(entry.host));
  // The list this keyword is in: the keywords you rank for, the ones you're missing (a tracked website ranks for it and
  // you don't), or neither, when no website ranks for it, so the box opens who ranks for it on this page.
  const searchesHref = row.you !== null ? topicPartHref(siteId, topicKey, "keywords") : row.leader !== null ? topicPartHref(siteId, topicKey, "missing") : "#who";
  return (
    <>
      <DetailHeader
        back={backToTopic(ready)}
        icon={<SearchIcon className="h-5 w-5 text-brand" />}
        title={row.search}
        description={t("keyword.description")}
        pills={checked}
      />
      <FigureRow columns={4}>
        <Figure emphasis label={t("keyword.yourPlace")} href="#who" value={row.you === null ? "–" : String(row.you)} detail={best ? t("keyword.theirPlace", { host: best.host, place: best.place }) : undefined} />
        <Figure label={t("keyword.searches")} href={searchesHref} value={fmt(row.volume)} detail={t("keyword.searchesDetail")} />
        <Figure
          label={t("keyword.inSearchConsole")}
          href={row.sc ? sitePageHref(siteId, topicKey, own, row.sc.page) : yourPagesHref(siteId)}
          value={row.sc ? t("ordinal", { place: Math.round(row.sc.position) }) : "–"}
          detail={scDetail}
        />
        <Figure
          label={t("keyword.subtopic")}
          named
          value={sub ? oneLine(sub.name) : "–"}
          href={sub ? subtopicHref(siteId, topicKey, sub.key) : undefined}
          detail={sub ? t("keyword.subtopicDetail", { count: fmt(subRows.filter((entry) => entry.you !== null).length), total: fmt(subRows.length) }) : t("table.noSubtopic")}
        />
      </FigureRow>
      <TopicChartCard
        tracked
        title={t("keyword.chartTitle")}
        hint={began ? t("keyword.chartHintBegan", { month: began }) : t("keyword.chartHint")}
        exportName={`${own}-${row.search.replace(/[^a-z0-9]+/gi, "-")}-places`}
        enoughData={byMonth.size > 0}
        controls={drawn.length ? (
          <TickSelect align="end" label={t("keyword.trackedWebsites")} everyWord="" choices={drawn.map((host) => ({ key: host, label: host }))} ticked={ticked} onChange={setPicked} changed={false} />
        ) : undefined}
      >
        <div className={NO_KEY}>
          <SiteLineChart reversed sharedScale breakGaps data={chartRows} series={series} />
        </div>
      </TopicChartCard>
      <div id="who">
        <DataTable
          rows={standings}
          rowKey={(entry) => entry.host}
          rowClassName={(entry) => (entry.host === own ? "bg-brand/5" : "")}
          search={{ value: search, onChange: setSearch, placeholder: t("keyword.search") }}
          cardHeader={<TableBar footer={{ isLoading: false, totalCount: standings.length }} noun="websites" title={t("keyword.tableTitle")} description={t("keyword.tableDescription", { topic: name })} />}
          empty={{ icon: <Network className="h-8 w-8 text-muted/30" />, label: t("keyword.noMatch") }}
          columns={[
            {
              key: "website",
              header: head(t("keyword.website"), t("keyword.websiteHover")),
              className: "w-[36%] max-w-0 min-w-[160px]",
              cell: (entry) => (
                <span className="flex min-w-0 items-center gap-2.5">
                  <SiteMark host={entry.host} owned={entry.host === own} small />
                  <span className="min-w-0"><RecordLinkCell cut href={sitePagesHref(siteId, topicKey, entry.host)} hover={t("keyword.itsPages", { topic: name })}>{ready.named(entry.host)}</RecordLinkCell></span>
                </span>
              ),
            },
            { key: "position", header: head(t("keyword.place"), t("keyword.placeHover")), align: "right", className: NARROW, cell: (entry) => mono(entry.position === null ? "–" : String(entry.position), entry.position === null) },
            { key: "page", header: head(t("keyword.page"), t("keyword.pageHover")), className: "w-[42%] max-w-0", cell: (entry) => (entry.page ? <PageLink href={sitePageHref(siteId, topicKey, entry.host, entry.page)}>{entry.page}</PageLink> : quietDash(t("keyword.notRanking"))) },
          ]}
        />
      </div>
    </>
  );
}
