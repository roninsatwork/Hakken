"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useLocale, useTranslations } from "next-intl";
import { PieChart } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { generativeMentionsPath } from "@/convex/utils/generativeSearchPaths";
import { shareSees } from "@/convex/utils/sees/aiAnswers";
import { shareSeen } from "@/convex/utils/sees/eyeData/visibility";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { Change, ChangeLine } from "@/src/ui/components/screens/Change";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { useEngineLabel } from "@/src/ui/components/seo/engineLabel";
import { RecordLinkCell } from "../../../sites/_components/SiteCells";
import { SiteChartCard } from "../../../sites/_components/SiteChartCard";
import { SITE_SERIES_COLOURS, SiteLineChart } from "../../../sites/_components/SiteCharts";
import { useSiteRange } from "../../../sites/_components/SiteDateRange";
import { SiteMark } from "../../../sites/_components/SiteMark";
import { SiteSees } from "../../../sites/_components/SiteSees";
import { datedRow } from "../../../sites/_components/datedRows";
import { toCsv } from "../../../sites/_components/siteFormat";
import { useSite, useSiteId } from "../../../sites/_components/useSite";
import { useSitePager } from "../../../sites/_components/useSitePagedTable";
import { useSiteSearch } from "../../../sites/_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../../sites/_components/useSiteSort";

type Share = FunctionReturnType<typeof api.generativeSearch.generativeShare>;
type Website = Share["websites"][number];
type Business = Website & { colour: string };
type Row = { business: Business; share: number; named: number; move: number | null };

/** The rivals drawn when the chart opens: the three named most. The rest are a tick away. */
const OPENING_RIVALS = 3;

const SORTS: SiteSortColumns<Row, "name" | "share" | "move" | "named"> = {
  name: { value: (row) => row.business.name ?? row.business.host, first: "asc" },
  share: { value: (row) => row.share, first: "desc" },
  move: { value: (row) => row.move, first: "desc" },
  named: { value: (row) => row.named, first: "desc" },
};
const nameOfRow = (row: Row) => row.business.name ?? row.business.host;

/**
 * Each website's share, out of 100, of the times the assistants given named any website watched, over the checks given.
 * `named[step][assistant]` is a website's count, as `generativeShare` returns it.
 */
function sharesOf(data: Share, steps: readonly number[], engines: readonly number[]): Map<string, { named: number; share: number }> {
  const named = data.lines.map((line) => steps.reduce((sum, step) => sum + engines.reduce((inner, engine) => inner + (line.named[step]?.[engine] ?? 0), 0), 0));
  const all = named.reduce((sum, value) => sum + value, 0);
  return new Map(data.lines.map((line, at) => [line.websiteId, { named: named[at], share: all === 0 ? 0 : (named[at] / all) * 100 }]));
}

/**
 * Generative Search → Share of voice (docs/plans/active/generative-search-share-of-voice-plan-2026-11-24.md, S2; Way 1
 * of `docs/plans/assets/generative-search-share-of-voice/Way1.dc.html`, picked by Anthony on 24 November 2026): when AI
 * assistants name a business you watch, how often it's you. Four boxes, each business's share over the dates chosen,
 * and every business you watch by share.
 */
export default function GenerativeSharePage() {
  const t = useTranslations("generativeSearch.share");
  const tc = useTranslations("generativeSearch.mentions.chart");
  const locale = useLocale();
  const router = useRouter();
  const siteId = useSiteId();
  const site = useSite();
  const range = useSiteRange();
  const engineLabel = useEngineLabel();
  const data = useQuery(api.generativeSearch.generativeShare, { siteId, from: range.from, to: range.to, step: range.step });

  const everyStep = useMemo(() => (data?.steps ?? []).map((_, at) => at), [data]);
  const everyEngine = useMemo(() => (data?.engines ?? []).map((_, at) => at), [data]);
  const all = useMemo(() => (data ? sharesOf(data, everyStep, everyEngine) : new Map<string, { named: number; share: number }>()), [data, everyStep, everyEngine]);

  // You in orange, then the rivals, the most named first, each keeping its colour on the chart.
  const businesses: Business[] = useMemo(() => {
    const websites = data?.websites ?? [];
    const you = websites.filter((entry) => entry.isYou);
    const rivals = websites.filter((entry) => !entry.isYou)
      .sort((left, right) => (all.get(right.websiteId)?.named ?? 0) - (all.get(left.websiteId)?.named ?? 0) || left.host.localeCompare(right.host));
    return [
      ...you.map((entry) => ({ ...entry, colour: SITE_SERIES_COLOURS[0] })),
      ...rivals.map((entry, at) => ({ ...entry, colour: SITE_SERIES_COLOURS[1 + (at % (SITE_SERIES_COLOURS.length - 1))] })),
    ];
  }, [data, all]);
  const you = useMemo(() => businesses.find((entry) => entry.isYou), [businesses]);
  const rivals = useMemo(() => businesses.filter((entry) => !entry.isYou), [businesses]);
  const nameOf = (entry: Website) => entry.name ?? entry.host;

  // The dates by name, as the redone hints say them: "in October", or "from 25 August to 24 November".
  const dayName = (day: string, options: Intl.DateTimeFormatOptions) => new Date(`${day}T12:00:00Z`).toLocaleDateString(locale === "en" ? "en-GB" : locale, { ...options, timeZone: "UTC" });
  const dayWords = (day: string) => dayName(day, { day: "numeric", month: "long" });
  const when = range.period === "lastMonth" || range.period === "thisMonth"
    ? tc("inMonth", { month: dayName(range.from, { month: "long" }) })
    : tc("fromTo", { from: dayWords(range.from), to: dayWords(range.to) });
  const percent = (value: number) => `${Math.round(value)}%`;

  // The first and newest checks in the dates, for Up or down and the line under Your share.
  const steps = data?.steps ?? [];
  const twoChecks = steps.length >= 2;
  const first = useMemo(() => (twoChecks && data ? sharesOf(data, [0], everyEngine) : null), [twoChecks, data, everyEngine]);
  const newest = useMemo(() => (twoChecks && data ? sharesOf(data, [data.steps.length - 1], everyEngine) : null), [twoChecks, data, everyEngine]);
  const firstDay = steps[0]?.lastDay;
  const newestDay = steps.at(-1)?.lastDay;

  const rows: Row[] = useMemo(() => businesses.map((business) => ({
    business,
    share: all.get(business.websiteId)?.share ?? 0,
    named: all.get(business.websiteId)?.named ?? 0,
    move: first && newest ? (newest.get(business.websiteId)?.share ?? 0) - (first.get(business.websiteId)?.share ?? 0) : null,
  })), [businesses, all, first, newest]);

  // The four boxes, over every assistant in the dates chosen.
  const mine = rows.find((row) => row.business.isYou);
  const ranked = [...rows].sort((left, right) => right.share - left.share);
  const place = mine ? ranked.indexOf(mine) + 1 : 0;
  const closest = ranked.find((row) => !row.business.isYou);
  const byAssistant = data ? data.engines.map((engine, at) => ({ engine, share: sharesOf(data, everyStep, [at]).get(you?.websiteId ?? "")?.share ?? 0 })).sort((left, right) => right.share - left.share) : [];
  const shareLine = () => {
    if (!you || !first || !newest || !firstDay || !newestDay) return t("boxes.oneCheck", { when });
    const was = first.get(you.websiteId)?.share ?? 0;
    const now = newest.get(you.websiteId)?.share ?? 0;
    const by = Math.round(now) - Math.round(was);
    const words = by === 0
      ? t("boxes.same", { newest: dayWords(newestDay), first: dayWords(firstDay) })
      : t(by > 0 ? "boxes.up" : "boxes.down", { now: percent(now), was: percent(was), newest: dayWords(newestDay), first: dayWords(firstDay) });
    return <ChangeLine by={by}>{words}</ChangeLine>;
  };

  // The chart: a line for you and each rival ticked, their share at each step, from the assistants ticked.
  const [rivalsTicked, setRivalsTicked] = useState<string[] | null>(null);
  const rivalsShown = useMemo(() => rivalsTicked ?? rivals.slice(0, OPENING_RIVALS).map((entry) => entry.websiteId), [rivalsTicked, rivals]);
  const [enginesTicked, setEnginesTicked] = useState<string[] | null>(null);
  const enginesShown = useMemo(() => enginesTicked ?? data?.engines ?? [], [enginesTicked, data]);
  const drawn = useMemo(() => [...(you ? [you] : []), ...rivals.filter((entry) => rivalsShown.includes(entry.websiteId))], [you, rivals, rivalsShown]);
  const chartRows = useMemo(() => {
    if (!data) return [];
    const engines = data.engines.flatMap((engine, at) => (enginesShown.includes(engine) ? [at] : []));
    return data.steps.map((step, at) => {
      const shares = sharesOf(data, [at], engines);
      return datedRow(step, Object.fromEntries(drawn.map((entry) => [entry.websiteId, Math.round(shares.get(entry.websiteId)?.share ?? 0)])));
    });
  }, [data, enginesShown, drawn]);

  // The table: every business you watch, by share.
  const [search, setSearch, settled] = useSiteSearch();
  const matches = wordStartMatcher(settled.toLowerCase());
  const matching = useMemo(() => rows.filter((row) => !matches || matches(nameOf(row.business)) || matches(row.business.host)), [rows, matches]);
  const { rows: sorted, tableSort } = useSiteSortedList(data ? matching : undefined, SORTS, { opening: "share", name: nameOfRow });
  const pager = useSitePager(sorted, { isLoading: data === undefined });
  const mentionsHref = generativeMentionsPath(siteId);
  const moveHover = firstDay && newestDay && twoChecks ? t("table.columns.moveHover", { first: dayWords(firstDay), newest: dayWords(newestDay) }) : t("table.columns.moveNone");

  // What the eye reads: each assistant's answers and every website's count, over the dates chosen, in the shape
  // Visibility's Share of voice gave it (ask-hakken-every-chart-page-plan-2026-11-03.md, section 10).
  const voice = useMemo(() => (data ? data.engines.map((engine, at) => ({
    engine,
    asked: data.asked[at] ?? 0,
    lastDay: data.steps.at(-1)?.lastDay ?? null,
    sites: data.websites.map((entry) => ({ host: entry.host, isYou: entry.isYou, named: data.lines.find((line) => line.websiteId === entry.websiteId)?.named.reduce((sum, step) => sum + (step[at] ?? 0), 0) ?? 0 })),
  })) : undefined), [data]);
  const seen = useMemo(() => (voice ? shareSeen(voice, engineLabel) : undefined), [voice, engineLabel]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader icon={<PieChart className="h-5 w-5 text-brand" />} title={t("title")} description={t("description")} />
      <SiteSees section="generativeSearch" screen="aiShare" eye="share" seen={voice && shareSees(voice)} data={seen} />

      {data && mine ? (
        <FigureRow>
          <Figure emphasis label={t("boxes.share")} value={percent(mine.share)} detail={shareLine()} />
          <Figure label={t("boxes.place")} value={t("boxes.placeValue", { place })} detail={t("boxes.outOf", { count: businesses.length })} />
          <Figure named label={t("boxes.closest")} value={closest ? nameOf(closest.business) : "–"} detail={closest ? t("boxes.closestShare", { share: percent(closest.share) }) : undefined} />
          <Figure named label={t("boxes.namesMost")} value={byAssistant[0] ? engineLabel(byAssistant[0].engine) : "–"} detail={byAssistant[0] ? t("boxes.namesMostShare", { share: percent(byAssistant[0].share), engine: engineLabel(byAssistant[0].engine) }) : undefined} />
        </FigureRow>
      ) : null}

      <SiteChartCard
        title={t("chart.title")}
        hint={t("chart.hint", { when })}
        controls={
          <div className="flex flex-wrap items-center gap-2">
            <TickSelect label={tc("rivals")} everyWord={tc("everyRival")} changed={false} choices={rivals.map((entry) => ({ key: entry.websiteId, label: nameOf(entry) }))} ticked={rivalsShown} onChange={setRivalsTicked} />
            <TickSelect label={tc("assistants")} everyWord={tc("everyAssistant")} changed={false} choices={(data?.engines ?? []).map((engine) => ({ key: engine, label: engineLabel(engine) }))} ticked={enginesShown} onChange={setEnginesTicked} />
          </div>
        }
        exportName={`${site?.host ?? "site"}-share-of-voice-${range.from}-to-${range.to}`}
        csv={() => toCsv(["day", ...drawn.map((entry) => entry.host)], chartRows.map((row) => [row.day, ...drawn.map((entry) => Number(row[entry.websiteId] ?? 0))]))}
        enoughData={enginesShown.length === 0 || chartRows.length > 0}
      >
        {enginesShown.length > 0 ? (
          <SiteLineChart
            sharedScale
            pointDots={false}
            data={chartRows}
            formatScale={percent}
            formatValue={(value) => percent(value)}
            // Short names in the key, solid lines and no dots, as on Mentions (Anthony, 24 November 2026).
            series={drawn.map((entry) => ({ key: entry.websiteId, name: entry.isYou ? tc("you") : nameOf(entry), colour: entry.colour }))}
          />
        ) : (
          <p className="py-16 text-center text-[13px] text-secondary">{tc("noAssistant")}</p>
        )}
      </SiteChartCard>

      <DataTable
        rows={pager.pageRows}
        rowKey={(row) => row.business.websiteId}
        onRowClick={() => router.push(mentionsHref)}
        search={{ value: search, onChange: setSearch, placeholder: t("table.search") }}
        cardHeader={<TableBar footer={pager.footer} noun="businesses" title={t("table.title")} description={t("table.description")} />}
        empty={{ icon: <PieChart className="h-8 w-8 text-muted/30" />, label: settled ? t("table.noMatch") : t("table.empty") }}
        footer={pager.footer}
        sort={tableSort}
        columns={[
          {
            key: "name",
            header: t("table.columns.business"),
            sortable: true,
            className: "w-full max-w-0 min-w-[160px]",
            cell: (row) => (
              <span className="flex min-w-0 items-center gap-2" title={row.business.host}>
                <SiteMark small host={row.business.host} owned={row.business.isYou} iconUrl={row.business.iconUrl} />
                <RecordLinkCell cut href={mentionsHref}>{nameOf(row.business)}</RecordLinkCell>
                {row.business.isYou ? <TagLabel>{t("table.you")}</TagLabel> : null}
              </span>
            ),
          },
          { key: "share", header: <span title={t("table.columns.shareHover")}>{t("table.columns.share")}</span>, sortable: true, align: "right", className: "w-px whitespace-nowrap", cell: (row) => <span className="font-mono text-[12px]">{percent(row.share)}</span> },
          { key: "move", header: <span title={moveHover}>{t("table.columns.move")}</span>, sortable: true, align: "right", className: "w-px whitespace-nowrap", cell: (row) => <Change by={row.move === null ? null : Math.round(row.move)} same /> },
          { key: "named", header: <span title={t("table.columns.namedHover")}>{t("table.columns.named")}</span>, sortable: true, align: "right", className: "w-px whitespace-nowrap", cell: (row) => <span className="font-mono text-[12px]">{row.named}</span> },
        ]}
      />
    </div>
  );
}
