"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { Lightbulb } from "lucide-react";
import type { FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { SITE_SERIES_COLOURS, SiteBarChart } from "@/src/ui/components/charts/SiteCharts";
import { RecordLinkCell } from "@/src/app/(dashboard)/app/sites/_components/SiteCells";
import { TopicChartCard } from "../TopicChartCard";
import { useSitePager } from "@/src/app/(dashboard)/app/sites/_components/useSitePagedTable";
import { useSiteSearch } from "@/src/app/(dashboard)/app/sites/_components/useSiteParam";
import { HeadingHint, NAME_COLUMN, NARROW, fmt, mono } from "../TopicCells";
import { keywordHref, sitePageHref, subtopicHref, topicPartHref } from "../topicHrefs";
import { PageLink } from "../detail/DetailParts";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { useTopicHeader, type TopicReady } from "./TopicScreen";
import { GoogleNotIn, KEYLESS, useGoogleChecked, useOf } from "./TopicBits";
import { CheckedOn } from "../map/TopicMapParts";
import { openingKey } from "../openingKey";

type Overviews = NonNullable<FunctionReturnType<typeof api.topicSerpScreens.topicAiOverviews>>;

const bare = (host: string) => host.replace(/^www\./, "").toLowerCase();

/** Whom an AI Overview quotes: you, a tracked website, or other websites only. One can quote you and a tracked website. */
type Quoting = "you" | "tracked" | "others";
const QUOTINGS: Quoting[] = ["you", "tracked", "others"];

/**
 * Google's AI Overviews on the topic's keywords (the Topics canvas's `TopicAiPage`): which websites they quote, from
 * Google's pages bought this month. The pages hold the websites and pages an AI Overview quotes, not its words.
 */
export function TopicAiBoard({ ready }: { ready: TopicReady }) {
  const header = useTopicHeader("ai", ready);
  const overviews = useQuery(api.topicSerpScreens.topicAiOverviews, { siteId: ready.siteId, topicKey: ready.topicKey });
  const checked = useGoogleChecked(ready);
  const params = useSearchParams();
  return (
    <>
      {/* The days Google's pages were saved, which every figure here comes from (8 December 2026). */}
      <DetailHeader {...header} pills={checked?.days ? <CheckedOn span={checked.days} day={null} /> : header.pills} />
      <GoogleNotIn checked={checked} topic={ready.detail.topic.name} host={ready.own} />
      {overviews !== undefined && <Board key={openingKey(params)} ready={ready} overviews={overviews ?? { checked: 0, rows: [], quoted: [], quotedTotal: 0 }} />}
    </>
  );
}

function Board({ ready, overviews }: { ready: TopicReady; overviews: Overviews }) {
  const t = useTranslations("insights.topics.topic.ai");
  const of = useOf();
  const { detail, siteId, topicKey, own } = ready;
  const params = useSearchParams();
  const opening = params.get("show");
  const [shown, setShown] = useState<string[]>(QUOTINGS.includes(opening as Quoting) ? [opening as Quoting] : [...QUOTINGS]);
  const [search, setSearch, settled] = useSiteSearch();
  const matches = wordStartMatcher(settled.toLowerCase());
  const withOne = overviews.rows;
  const quotesYou = (row: Overviews["rows"][number]) => row.quotes.includes(own);
  const quotingOf = (row: Overviews["rows"][number]): Quoting[] => {
    const out: Quoting[] = [];
    if (quotesYou(row)) out.push("you");
    if (row.quotes.some((host) => host !== own)) out.push("tracked");
    return out.length ? out : ["others"];
  };
  const rows = withOne.filter((row) => quotingOf(row).some((quoting) => shown.includes(quoting)) && (!matches || matches(row.keyword)));
  const pager = useSitePager(rows);
  const yourPages = [...new Set(withOne.flatMap((row) => row.yourPages))];
  const quotingYou = withOne.filter(quotesYou).length;
  const trackedQuoted = withOne.filter((row) => row.quotes.some((host) => host !== own)).length;
  const bars = overviews.quoted.map((entry) => ({ label: entry.host, value: entry.count }));
  if (!bars.some((bar) => bar.label === bare(own))) bars.push({ label: bare(own), value: quotingYou });
  const subtopicName = new Map(detail.subtopics.map((sub) => [sub.key, sub.name]));
  // Each box opens the table narrowed to what it counts (8 December 2026: "Your pages quoted 0" opened the topic's pages).
  const opens = (show?: Quoting) => `${topicPartHref(siteId, topicKey, "ai-overviews")}${show ? `?show=${show}` : ""}#overviews`;
  return (
    <>
      <FigureRow columns={4}>
        <Figure label={t("withOne")} value={of(withOne.length, overviews.checked)} href={opens()} detail={t("withOneDetail")} />
        <Figure emphasis label={t("quotingYou")} value={of(quotingYou, withOne.length)} href={opens("you")} />
        <Figure label={t("yourPages")} value={fmt(yourPages.length)} href={opens("you")} />
        <Figure label={t("quotingTracked")} value={of(trackedQuoted, withOne.length)} href={opens("tracked")} />
      </FigureRow>
      <TopicChartCard
        title={t("chartTitle")}
        hint={overviews.quotedTotal > overviews.quoted.length ? t("chartHintMost", { count: fmt(overviews.quoted.length), total: fmt(overviews.quotedTotal) }) : t("chartHint")}
        exportName={`${own}-${topicKey}-ai-overviews`}
        enoughData={overviews.checked > 0}
      >
        <div className={KEYLESS}>
          <SiteBarChart
            data={bars}
            named
            series={[{ key: "value", name: t("series"), colour: SITE_SERIES_COLOURS[1] }]}
            highlight={{ colour: SITE_SERIES_COLOURS[0], rows: (row) => row.label === bare(own) }}
            labels={(value) => fmt(value)}
          />
        </div>
      </TopicChartCard>
      <div id="overviews">
        <DataTable
          rows={pager.pageRows}
          rowKey={(row) => row.keyword}
          search={{ value: search, onChange: setSearch, placeholder: t("search") }}
          filters={<TickSelect align="end" changed={false} label={t("show")} everyWord={t("everyKeyword")} choices={QUOTINGS.map((key) => ({ key, label: t(`quoting.${key}`) }))} ticked={shown} onChange={setShown} />}
          cardHeader={<TableBar footer={pager.footer} noun="keywords" title={t("tableTitle")} description={t("tableDescription")} />}
          empty={{ icon: <Lightbulb className="h-8 w-8 text-muted/30" />, label: withOne.length > 0 ? t("none") : overviews.checked === 0 ? t("notChecked") : t("noneAtAll") }}
          footer={pager.footer}
          columns={[
            { key: "keyword", header: <HeadingHint words={t("keyword")} hover={t("keywordHover")} />, className: NAME_COLUMN, cell: (row) => <RecordLinkCell cut href={keywordHref(siteId, topicKey, row.keyword)}>{row.keyword}</RecordLinkCell> },
            {
              key: "sub",
              header: <HeadingHint words={t("subtopic")} hover={t("subtopicHover")} />,
              className: NARROW,
              cell: (row) => (row.subtopicKey ? <RecordLinkCell href={subtopicHref(siteId, topicKey, row.subtopicKey)}>{subtopicName.get(row.subtopicKey) ?? row.subtopicKey}</RecordLinkCell> : mono("–", true)),
            },
            { key: "volume", header: <HeadingHint words={t("volume")} hover={t("volumeHover")} />, align: "right", className: NARROW, cell: (row) => mono(fmt(row.volume)) },
            {
              key: "you",
              header: <HeadingHint words={t("quotesYou")} hover={t("quotesYouHover")} />,
              className: "w-[24%] max-w-0",
              // The page of yours it quotes, so "Your pages quoted" opens them here.
              cell: (row) => (row.yourPages[0]
                ? <PageLink href={sitePageHref(siteId, topicKey, own, row.yourPages[0])}>{row.yourPages[0]}</PageLink>
                : quotesYou(row) ? <StatusLabel tone="success">{t("yes")}</StatusLabel> : <StatusLabel tone="neutral">{t("no")}</StatusLabel>),
            },
            {
              key: "tracked",
              header: <HeadingHint words={t("tracked")} hover={t("trackedHover")} />,
              align: "right",
              className: NARROW,
              cell: (row) => {
                const count = row.quotes.filter((host) => host !== own).length;
                return mono(fmt(count), count === 0);
              },
            },
          ]}
        />
      </div>
    </>
  );
}
