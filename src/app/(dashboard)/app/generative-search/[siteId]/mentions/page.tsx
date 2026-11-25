"use client";

import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useLocale, useTranslations } from "next-intl";
import { Sparkles } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { MOST_TICKED_QUESTIONS } from "@/convex/utils/generativeSearchLimits";
import { generativeQuestionPath } from "@/convex/utils/generativeSearchPaths";
import { aiMentionsSeen } from "@/convex/utils/sees/eyeData/visibility";
import { mentionsSees } from "@/convex/utils/sees/aiAnswers";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TickActions, tickColumn, type TableTicks } from "@/src/ui/components/screens/TableTicks";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { useEngineLabel } from "@/src/ui/components/seo/engineLabel";
import { RecordLinkCell } from "../../../sites/_components/SiteCells";
import { SiteChartCard } from "../../../sites/_components/SiteChartCard";
import { SITE_SERIES_COLOURS, SiteLineChart } from "../../../sites/_components/SiteCharts";
import { useSiteRange } from "../../../sites/_components/SiteDateRange";
import { SiteMarks } from "../../../sites/_components/SiteMark";
import { SiteSees } from "../../../sites/_components/SiteSees";
import { datedRow } from "../../../sites/_components/datedRows";
import { formatDay, toCsv } from "../../../sites/_components/siteFormat";
import { useSite, useSiteId } from "../../../sites/_components/useSite";
import { useSitePager } from "../../../sites/_components/useSitePagedTable";
import { sharedSiteQuery, useSiteSearch, useSiteTicks } from "../../../sites/_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../../sites/_components/useSiteSort";

type Mentions = FunctionReturnType<typeof api.generativeSearch.generativeMentions>;
type Website = Mentions["websites"][number];

/** Who a question's newest answers named: the four groups of the Show menu, in the order the table opens on. */
const KINDS = ["rivalsOnly", "none", "both", "youOnly"] as const;
type Kind = (typeof KINDS)[number];
type Row = Mentions["rows"][number] & { kind: Kind };

const kindOf = (row: Mentions["rows"][number]): Kind => (row.you > 0 ? (row.rivals.length > 0 ? "both" : "youOnly") : row.rivals.length > 0 ? "rivalsOnly" : "none");

/** The columns that sort, and the hidden order the table opens on: the questions where only rivals are named first. */
const SORTS: SiteSortColumns<Row, "kind" | "question" | "you" | "rivals"> = {
  kind: { value: (row) => KINDS.indexOf(row.kind), first: "asc" },
  question: { value: (row) => row.prompt, first: "asc" },
  you: { value: (row) => row.you, first: "desc" },
  rivals: { value: (row) => row.rivals.length, first: "desc" },
};
const promptOf = (row: Row) => row.prompt;

/** The rivals drawn when the chart opens: the three named most. The rest are a tick away. */
const OPENING_RIVALS = 3;

/**
 * Generative Search → Mentions (docs/plans/active/generative-search-mentions-plan-2026-11-24.md, G2; drawn and
 * agreed as `docs/plans/assets/generative-search-mentions/Mentions.dc.html`, 24 November 2026): where AI assistants
 * name you and where they name your rivals. A chart of how often each website is named over the dates chosen, then
 * each question once, with how many assistants named you and the rivals they named.
 */
export default function GenerativeMentionsPage() {
  const t = useTranslations("generativeSearch.mentions");
  const locale = useLocale();
  const router = useRouter();
  const siteId = useSiteId();
  const site = useSite();
  const range = useSiteRange();
  const engineLabel = useEngineLabel();
  const params = useSearchParams();
  const data = useQuery(api.generativeSearch.generativeMentions, { siteId });

  // The table: each question once, filtered by the Show menu and the search.
  const [shownTicks, setShown] = useSiteTicks("show");
  const shown = useMemo(() => shownTicks ?? [...KINDS], [shownTicks]);
  const [search, setSearch, settled] = useSiteSearch();
  const matches = wordStartMatcher(settled.toLowerCase());
  const rows = useMemo(
    () => data?.rows.map((row) => ({ ...row, kind: kindOf(row) })).filter((row) => shown.includes(row.kind) && (!matches || matches(row.prompt))),
    [data, shown, matches],
  );
  const { rows: sorted, tableSort } = useSiteSortedList(rows, SORTS, { opening: "kind", name: promptOf });
  const pager = useSitePager(sorted, { isLoading: data === undefined });
  const [ticked, setTicked] = useState<string[]>([]);
  const ticks: TableTicks = { keys: ticked, set: setTicked, most: MOST_TICKED_QUESTIONS, limit: t("table.tickLimit", { most: MOST_TICKED_QUESTIONS }) };
  // A question opens its own page, inside Generative Search, keeping the dates (generative-search-question-plan-2026-11-25.md, Q1).
  const answersHref = (prompt: string) => `${generativeQuestionPath(siteId, prompt)}${sharedSiteQuery(params).replace(/^\?/, "&")}`;

  // The rivals, the most named first, each keeping its colour on the chart. You keep orange.
  const websites = useMemo(() => new Map((data?.websites ?? []).map((entry) => [entry.websiteId, entry])), [data]);
  const you = data?.websites.find((entry) => entry.isYou);
  const rivals = useMemo(() => {
    const named = new Map<string, number>();
    for (const row of data?.rows ?? []) for (const rival of row.rivals) named.set(rival.websiteId, (named.get(rival.websiteId) ?? 0) + rival.count);
    return (data?.websites ?? [])
      .filter((entry) => !entry.isYou)
      .sort((left, right) => (named.get(right.websiteId) ?? 0) - (named.get(left.websiteId) ?? 0) || left.host.localeCompare(right.host))
      .map((entry, at) => ({ ...entry, colour: SITE_SERIES_COLOURS[1 + (at % (SITE_SERIES_COLOURS.length - 1))] }));
  }, [data]);
  const [rivalsTicked, setRivalsTicked] = useState<string[] | null>(null);
  const rivalsShown = rivalsTicked ?? rivals.slice(0, OPENING_RIVALS).map((entry) => entry.websiteId);
  const answering = (data?.engines ?? []).filter((engine) => !data?.waiting.includes(engine));
  const [enginesTicked, setEnginesTicked] = useState<string[] | null>(null);
  const enginesShown = enginesTicked ?? answering;
  const drawn = [
    ...(you ? [{ ...you, colour: SITE_SERIES_COLOURS[0] }] : []),
    ...rivals.filter((entry) => rivalsShown.includes(entry.websiteId)),
  ];
  const lines = useQuery(
    api.generativeSearch.generativeMentionsSeries,
    data && enginesShown.length > 0
      ? { siteId, from: range.from, to: range.to, step: range.step, websites: drawn.map((entry) => entry.websiteId), engines: enginesShown as Mentions["engines"], prompts: ticked }
      : "skip",
  );
  const points = lines?.[0]?.points ?? [];
  const chartRows = points.map((point, at) => datedRow(point, Object.fromEntries((lines ?? []).map((line) => [line.websiteId, line.points[at]?.named ?? 0]))));

  // The chart's dates by name, as the redone hints say them: "in October", or "from 25 August to 24 November".
  // British English writes the day first, "25 August", as every screen does.
  const dayName = (day: string, options: Intl.DateTimeFormatOptions) => new Date(`${day}T12:00:00Z`).toLocaleDateString(locale === "en" ? "en-GB" : locale, { ...options, timeZone: "UTC" });
  const when = range.period === "lastMonth" || range.period === "thisMonth"
    ? t("chart.inMonth", { month: dayName(range.from, { month: "long" }) })
    : t("chart.fromTo", { from: dayName(range.from, { day: "numeric", month: "long" }), to: dayName(range.to, { day: "numeric", month: "long" }) });
  const counting = ticked.length === 0 ? t("chart.countAll") : t("chart.countSome", { count: ticked.length });
  // Short names in the key: "You", and each rival's business name, else its address (Anthony, 24 November 2026: "i
  // dont like too long axis labels").
  const nameOf = (entry: Pick<Website, "host" | "isYou" | "name">) => (entry.isYou ? t("chart.you") : entry.name ?? entry.host);
  const waiting = (data?.waiting ?? []).map(engineLabel);
  const listed = waiting.length <= 1 ? waiting.join("") : `${waiting.slice(0, -1).join(", ")} ${t("table.and")} ${waiting.at(-1)}`;

  // What the eye reads: the same figures Visibility's Mentions gave it (ask-hakken-every-chart-page-plan-2026-11-03.md, section 10).
  const te = useTranslations("sites.aiMentions.eye");
  const eyeRows = useQuery(api.siteAi.listMentions, { siteId });
  const eyeSeries = useQuery(api.siteCharts.siteSeries, { siteId, from: range.from, to: range.to, step: range.step });
  const seen = useMemo(() => (eyeRows ? aiMentionsSeen(eyeRows, eyeSeries?.[0], engineLabel, { never: te("never"), warned: te("warned"), before: te("before") }) : undefined), [eyeRows, eyeSeries, engineLabel, te]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader icon={<Sparkles className="h-5 w-5 text-brand" />} title={t("title")} description={t("description")} />
      <SiteSees section="generativeSearch" screen="aiMentions" eye="mentions" seen={eyeRows && mentionsSees(eyeRows)} data={seen} />

      <SiteChartCard
        title={t("chart.title")}
        hint={t("chart.hint", { when, counting })}
        controls={
          <div className="flex flex-wrap items-center gap-2">
            <TickSelect label={t("chart.rivals")} everyWord={t("chart.everyRival")} changed={false} choices={rivals.map((entry) => ({ key: entry.websiteId, label: entry.host }))} ticked={rivalsShown} onChange={setRivalsTicked} />
            <TickSelect label={t("chart.assistants")} everyWord={t("chart.everyAssistant")} changed={false} choices={answering.map((engine) => ({ key: engine, label: engineLabel(engine) }))} ticked={enginesShown} onChange={setEnginesTicked} />
          </div>
        }
        exportName={`${site?.host ?? "site"}-ai-mentions-${range.from}-to-${range.to}`}
        csv={() => toCsv(["day", ...drawn.map((entry) => entry.host)], chartRows.map((row) => [row.day, ...drawn.map((entry) => Number(row[entry.websiteId] ?? 0))]))}
        enoughData={enginesShown.length === 0 || chartRows.length > 0}
      >
        {enginesShown.length > 0 ? (
          <SiteLineChart
            sharedScale
            pointDots={false}
            data={chartRows}
            // Every website a solid line in its own colour: a dotted line means an earlier period beside this one, as on
            // Search Console (Anthony, 24 November 2026: "same as search console dots are date comparisons").
            series={drawn.map((entry) => ({ key: entry.websiteId, name: nameOf(entry), colour: entry.colour }))}
          />
        ) : (
          <p className="py-16 text-center text-[13px] text-secondary">{t("chart.noAssistant")}</p>
        )}
      </SiteChartCard>

      <DataTable
        rows={pager.pageRows}
        rowKey={promptOf}
        onRowClick={(row) => router.push(answersHref(row.prompt))}
        search={{ value: search, onChange: setSearch, placeholder: t("table.search") }}
        filters={<TickSelect align="end" label={t("table.show")} everyWord={t("table.allQuestions")} choices={KINDS.map((kind) => ({ key: kind, label: t(`table.kinds.${kind}`) }))} ticked={shown} onChange={setShown} />}
        cardHeader={
          <TableBar
            footer={pager.footer}
            noun="questions"
            title={t("table.title")}
            description={[data?.newestDay ? t("table.description", { day: formatDay(data.newestDay) }) : null, waiting.length > 0 ? t("table.waiting", { count: waiting.length, engines: listed }) : null].filter(Boolean).join(" ")}
            actions={<TickActions ticks={ticks} rows={pager.pageRows ?? []} rowKey={promptOf} />}
          />
        }
        empty={{ icon: <Sparkles className="h-8 w-8 text-muted/30" />, label: settled || shown.length < KINDS.length ? t("table.noMatch") : t("table.empty") }}
        footer={pager.footer}
        sort={tableSort}
        columns={[
          tickColumn<Row>(ticks, { rowKey: promptOf, label: (row) => t("table.tickLabel", { question: row.prompt }), heading: t("table.tickHeading") }),
          // The whole question where there's room: it takes every pixel the other columns leave, on one line, whole on hover.
          { key: "question", header: t("table.columns.question"), sortable: true, className: "w-full max-w-0 min-w-[160px]", cell: (row) => <RecordLinkCell cut href={answersHref(row.prompt)}>{row.prompt}</RecordLinkCell> },
          { key: "you", header: <span title={t("table.columns.youHover")}>{t("table.columns.you")}</span>, sortable: true, align: "right", className: "w-px whitespace-nowrap", cell: (row) => <span className="font-mono text-[12px]">{row.you}</span> },
          {
            key: "rivals",
            header: <span title={t("table.columns.rivalsHover")}>{t("table.columns.rivals")}</span>,
            sortable: true,
            // As wide as its icons, up to nine on one line, never a fixed width (Anthony, 24 November 2026).
            className: "w-px whitespace-nowrap",
            cell: (row) => (
              <SiteMarks
                sites={row.rivals.flatMap((rival) => {
                  const entry = websites.get(rival.websiteId as Id<"websites">);
                  return entry ? [{ key: rival.websiteId, host: entry.host, owned: false, iconUrl: entry.iconUrl, count: rival.count }] : [];
                })}
                // The rival's name alone (Anthony, 24 November 2026: "the hover state needs to be a competitor name"), else its address.
                label={(entry) => websites.get(entry.key as Id<"websites">)?.name ?? entry.host}
              />
            ),
          },
        ]}
      />
    </div>
  );
}
