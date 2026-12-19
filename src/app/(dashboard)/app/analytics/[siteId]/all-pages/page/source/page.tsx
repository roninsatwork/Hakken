"use client";

import { useMemo, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import { Link2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import { SOURCE_SHOWS, othersAverage, pageSourceEyeData, sourcesDrawn, type PageSource, type SourceShow } from "@/convex/utils/sees/eyeData/googleAnalyticsPageSource";
import { CHART_SERIES_ORANGE, CHART_SERIES_SLATE } from "@/src/ui/components/charts/chartPalette";
import type { ChartReadoutTableProps } from "@/src/ui/components/charts/ChartReadoutTable";
import { BarsCard } from "@/src/ui/components/screens/BarsCard";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { Notice } from "@/src/ui/components/screens/Notice";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { formatNumber, toCsv } from "../../../../../sites/_components/siteFormat";
import { useSiteParam } from "../../../../../sites/_components/useSiteParam";
import { AnalyticsGate } from "../../../../_components/AnalyticsNotices";
import { AnalyticsSees } from "../../../../_components/AnalyticsSees";
import { formatPercent, formatPerVisit, formatTime, pathOf } from "../../../../_components/analyticsFormat";
import { useSourceName } from "../../../../_components/PageStory";
import { useBackTo } from "../../../../_components/useBackTo";
import { useAnalyticsArgs, useAnalyticsHref, useAnalyticsSiteId, useAnalyticsStatus, usePageHref } from "../../../../_components/useAnalytics";

/**
 * One source of a page's visits (Anthony, 18 December 2026: "yes" to "a page for each source"), opened from the table "Where visitors
 * came from" on a page's own screen: the visits that came from it and started on the page, and the page's other sources beside it. It
 * holds what came off that table for a laptop's width too: how often people read a page to the end, and how many had been before. Read
 * from the same story that table reads, so the two always agree. No dates before are kept by source, so nothing here is compared with
 * them. Nothing is asked of Google.
 */
export default function AnalyticsPageSourceScreen() {
  const status = useAnalyticsStatus();
  const siteId = useAnalyticsSiteId();
  return status ? (
    <AnalyticsGate status={status} siteId={siteId}>
      <SourceOfPage host={status.host} currency={status.connection?.currency ?? null} />
    </AnalyticsGate>
  ) : null;
}

const VALUES: Record<SourceShow, (row: PageSource) => number | null> = {
  visits: (row) => row.visits, pages: (row) => row.pages, time: (row) => row.time, read: (row) => row.read, back: (row) => row.back, conversions: (row) => row.conversions,
};
const WORDS: Record<SourceShow, (value: number) => string> = {
  visits: formatNumber, pages: (value) => formatPerVisit(value), time: (value) => formatTime(value), read: (value) => formatPercent(value), back: (value) => formatPercent(value), conversions: formatNumber,
};

function SourceOfPage({ host, currency }: { host: string; currency: string | null }) {
  const t = useTranslations("googleAnalytics.pageSource");
  const ts = useTranslations("googleAnalytics.page.story");
  const tp = useTranslations("googleAnalytics.page");
  const tm = useTranslations("googleAnalytics.menu");
  const params = useSearchParams();
  const page = params.get("key") ?? "";
  const key = params.get("source") ?? "";
  const args = useAnalyticsArgs();
  const hrefFor = useAnalyticsHref(args.siteId);
  const pageHref = usePageHref()(page);
  const backTo = useBackTo(args.siteId, { label: tp("backToPage"), href: pageHref });
  const main = useQuery(api.googleAnalyticsPageReads.analyticsPage, page ? { ...args, page } : "skip");
  const told = useQuery(api.googleAnalyticsPageReads.analyticsPageStory, page ? { ...args, page } : "skip");
  const nameOf = useSourceName();
  const story = told?.story;
  const sources = story && !story.live ? story.sources : undefined;
  const own = sources?.find((row) => row.key === key) ?? null;
  // The source's own words are in its key, so the title stands before the figures come. Google's own codes have brackets.
  const source = key.split("\u001f")[1] ?? "";
  const name = own ? nameOf(own) : source ? nameOf({ source, name: source.startsWith("(") ? null : source }) : "…";
  const names = useMemo(() => ({ others: t("chart.otherSources"), allVisits: t("allVisits"), allConversions: t("allConversions"), pages: t("pages"), read: ts("readEnd"), back: ts("back") }), [t, ts]);
  const data = useMemo(() => pageSourceEyeData(sources, key, { name, names }), [sources, key, name, names]);
  const links = useMemo(() => [
    { label: tp("backToPage"), href: pageHref },
    { label: tm("channels"), href: hrefFor("channels") },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- hrefFor is new each draw; the dates, device and country decide.
  ], [tm, tp, pageHref, args.period, args.device, args.country]);
  const all = (sources ?? []).reduce((sum, row) => sum + row.visits, 0);
  /** A box's (i): what the figure is, then the page's other sources together. */
  const beside = (words: string, show: "pages" | "time") => {
    const others = othersAverage(sources ?? [], key, VALUES[show]);
    return others === null ? words : `${words} ${t("others", { others: WORDS[show](others) })}`;
  };
  const address = main?.address ?? "";
  return (
    <div className="flex flex-col gap-9">
      <DetailHeader
        back={backTo}
        icon={<Link2 className="h-6 w-6 text-brand" />}
        title={name}
        description={address ? t("description", { page: pathOf(address) }) : ""}
        pills={own ? <TagLabel>{own.channel}</TagLabel> : undefined}
      />
      <AnalyticsSees screen="pageSource" seen={null} keep={false} currency={currency} data={data} links={links} />
      {main === null || told === null ? <Notice>{tp("notFound")}</Notice> : story?.live ? <Notice>{ts("collecting")}</Notice> : sources && !own ? <Notice>{t("none")}</Notice> : null}
      {told === undefined ? (
        // Loading: the four boxes, empty, so the page doesn't jump when the figures come.
        <FigureRow columns={4}>{(["visits", "pages", "time", "conversions"] as const).map((box) => <Figure key={box} label={t(box)} value="–" />)}</FigureRow>
      ) : null}
      {own && sources ? (
        <>
          <FigureRow columns={4}>
            <Figure label={t("visits")} value={formatNumber(own.visits)} about={t("visitsAbout", { share: formatPercent(all > 0 ? own.visits / all : 0) })} href={pageHref} />
            <Figure label={t("pages")} value={formatPerVisit(own.pages)} about={beside(t("pagesAbout"), "pages")} />
            <Figure label={t("time")} value={formatTime(own.time)} about={beside(t("timeAbout"), "time")} />
            <Figure label={t("conversions")} value={formatNumber(own.conversions)} about={t("conversionsAbout")} href={hrefFor("conversions")} />
          </FigureRow>
          <SourcesCard sources={sources} own={own} nameOf={nameOf} host={host} />
        </>
      ) : null}
    </div>
  );
}

/** What a figure counts, said under the title where its name alone doesn't: the page's table says them on its headings. */
const TITLES: Partial<Record<SourceShow, "readEndTitle" | "backTitle">> = { read: "readEndTitle", back: "backTitle" };

/** The page's busiest sources as bars, this one in orange: one figure at a time, the two that came off the page's table among them. */
function SourcesCard({ sources, own, nameOf, host }: { sources: PageSource[]; own: PageSource; nameOf: (row: PageSource) => string; host: string }) {
  const t = useTranslations("googleAnalytics.pageSource.chart");
  const ts = useTranslations("googleAnalytics.page.story");
  const [show, setShow] = useSiteParam<SourceShow>("show", "visits", SOURCE_SHOWS);
  const showNames: Record<SourceShow, string> = { visits: ts("visits"), pages: ts("pages"), time: ts("time"), read: ts("readEnd"), back: ts("back"), conversions: ts("conversions") };
  const drawn = sourcesDrawn(sources, own.key);
  // Two sources can share a name ("google" from a search and from an ad), so a name said twice has its channel beside it.
  const said = new Map<string, number>();
  for (const row of drawn) said.set(nameOf(row), (said.get(nameOf(row)) ?? 0) + 1);
  const labelOf = (row: PageSource) => ((said.get(nameOf(row)) ?? 0) > 1 ? `${nameOf(row)}, ${row.channel}` : nameOf(row));
  const rows = drawn.map((row) => ({ key: row.key, label: labelOf(row), value: VALUES[show](row) }));
  const isOwn = (row: Record<string, unknown>) => row.key === own.key;
  const readout = ({ row, heading }: { row: Record<string, unknown>; heading: ReactNode }): ChartReadoutTableProps => ({
    heading,
    columns: [{ key: "figure", label: showNames[show], tone: "band", drawn: true }],
    rows: [{ key: "value", name: String(row.label), colour: isOwn(row) ? CHART_SERIES_ORANGE : CHART_SERIES_SLATE, cells: { figure: typeof row.value === "number" ? { text: WORDS[show](row.value) } : { text: "–", quiet: true } } }],
  });
  return (
    <BarsCard
      title={t("title")}
      hint={[t("hint", { count: sources.length }), TITLES[show] ? ts(TITLES[show]) : null].filter(Boolean).join(" ")}
      exportName="google-analytics-page-source"
      csv={() => toCsv([ts("source"), ts("kind"), ...SOURCE_SHOWS.map((one) => showNames[one])], drawn.map((row) => [nameOf(row), row.channel, ...SOURCE_SHOWS.map((one) => { const value = VALUES[one](row); return value === null ? null : WORDS[one](value); })]))}
      host={host}
      waiting={null}
      controls={[{ kind: "select", key: "show", label: t("show"), value: show, options: SOURCE_SHOWS.map((one) => ({ value: one, label: showNames[one] })), onChange: (next) => setShow(next as SourceShow) }]}
      rows={rows}
      series={[{ key: "value", name: showNames[show], colour: CHART_SERIES_SLATE }]}
      highlight={{ colour: CHART_SERIES_ORANGE, rows: isOwn }}
      formatScale={WORDS[show]}
      readout={readout}
      labels={(value: number) => (Number.isFinite(value) ? WORDS[show](value) : null)}
      anything={rows.some((row) => Number(row.value ?? 0) > 0)}
      empty={ts("empty")}
    />
  );
}
