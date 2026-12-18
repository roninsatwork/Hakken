"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import { useLocale, useTranslations } from "next-intl";
import { Store } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { generativeBusinessesPath, generativeQuestionPath } from "@/convex/utils/generativeSearchPaths";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { ChangeLine } from "@/src/ui/components/screens/Change";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { useEngineLabel } from "@/src/ui/components/seo/engineLabel";
import { RecordLinkCell } from "../../../../sites/_components/SiteCells";
import { SiteChartCard } from "../../../../sites/_components/SiteChartCard";
import { SITE_SERIES_COLOURS, SiteLineChart } from "@/src/ui/components/charts/SiteCharts";
import { useSiteRange } from "../../../../sites/_components/SiteDateRange";
import { SiteMark } from "../../../../sites/_components/SiteMark";
import { SiteSees } from "../../../../sites/_components/SiteSees";
import { shareSees } from "@/convex/utils/sees/aiAnswers";
import { businessSeen } from "@/convex/utils/sees/eyeData/generativeSearch";
import { VisitLink } from "../../../../sites/_components/VisitLink";
import { datedRow } from "../../../../sites/_components/datedRows";
import { formatNumericDay, toCsv } from "../../../../sites/_components/siteFormat";
import { useSite, useSiteId } from "../../../../sites/_components/useSite";
import { useSitePager } from "../../../../sites/_components/useSitePagedTable";
import { sharedSiteQuery, useSiteSearch } from "../../../../sites/_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../../../sites/_components/useSiteSort";

type Answer = { prompt: string; engine: string; day: string; named: boolean; card: boolean; you: boolean };
const SORTS: SiteSortColumns<Answer, "question" | "day" | "engine" | "how" | "you"> = {
  question: { value: (row) => row.prompt, first: "asc" },
  day: { value: (row) => row.day, first: "desc" },
  engine: { value: (row) => row.engine, first: "asc" },
  how: { value: (row) => (row.named ? 1 : 0) + (row.card ? 2 : 0), first: "desc" },
  you: { value: (row) => (row.you ? 1 : 0), first: "asc" },
};
const keyOf = (row: Answer) => `${row.engine} ${row.prompt}`;

/**
 * Generative Search → a business (docs/plans/active/generative-search-four-pages-plan-2026-11-25.md, F2; drawn as the
 * board "A business"): one business the assistants name or show for your questions. Its share against yours over the
 * dates, how often it's named, its cards and rating, then each question's newest answer from each assistant that named
 * it or showed its card. It opens on top of Businesses, as a record does.
 */
export default function GenerativeBusinessPage() {
  const t = useTranslations("generativeSearch.business");
  const tChange = useTranslations("ui.change");
  const tb = useTranslations("generativeSearch.businesses");
  const ts = useTranslations("generativeSearch.share");
  const tc = useTranslations("generativeSearch.mentions.chart");
  const locale = useLocale();
  const siteId = useSiteId();
  const site = useSite();
  const params = useSearchParams();
  const asked = params.get("business") ?? "";
  const range = useSiteRange();
  const engineLabel = useEngineLabel();
  const data = useQuery(api.generativeSearch.generativeBusiness, asked ? { siteId, business: asked } : "skip");
  const share = useQuery(api.generativeSearch.generativeShare, { siteId, from: range.from, to: range.to, step: range.step });
  const back = { label: t("back"), href: `${generativeBusinessesPath(siteId)}${sharedSiteQuery(params)}` };

  const dayName = (day: string, options: Intl.DateTimeFormatOptions) => new Date(`${day}T12:00:00Z`).toLocaleDateString(locale === "en" ? "en-GB" : locale, { ...options, timeZone: "UTC" });
  const dayWords = (day: string) => dayName(day, { day: "numeric", month: "long" });
  const when = range.period === "lastMonth" || range.period === "thisMonth"
    ? tc("inMonth", { month: dayName(range.from, { month: "long" }) })
    : tc("fromTo", { from: dayWords(range.from), to: dayWords(range.to) });
  const percent = (value: number) => `${Math.round(value)}%`;

  // Its share and yours, from the assistants ticked, at each step of the dates: only for a business you watch.
  const [enginesTicked, setEnginesTicked] = useState<string[] | null>(null);
  const enginesShown = useMemo(() => enginesTicked ?? share?.engines ?? [], [enginesTicked, share]);
  const youId = share?.websites.find((entry) => entry.isYou)?.websiteId;
  const itId = data?.websiteId ?? null;
  const drawn = useMemo(() => [youId, itId === youId ? null : itId].filter((entry): entry is NonNullable<typeof entry> => Boolean(entry)), [youId, itId]);
  const sharesAt = (steps: readonly number[], engines: readonly number[]) => {
    if (!share) return new Map<string, { named: number; share: number }>();
    const named = share.lines.map((line) => steps.reduce((sum, step) => sum + engines.reduce((inner, engine) => inner + (line.named[step]?.[engine] ?? 0), 0), 0));
    const total = named.reduce((sum, value) => sum + value, 0);
    return new Map(share.lines.map((line, at) => [line.websiteId as string, { named: named[at], share: total === 0 ? 0 : (named[at] / total) * 100 }]));
  };
  const everyStep = (share?.steps ?? []).map((_, at) => at);
  const everyEngine = (share?.engines ?? []).map((_, at) => at);
  const all = sharesAt(everyStep, everyEngine);
  const steps = share?.steps ?? [];
  const firstDay = steps[0]?.lastDay;
  const newestDay = steps.at(-1)?.lastDay;
  const chartRows = useMemo(() => {
    if (!share) return [];
    const engines = share.engines.flatMap((engine, at) => (enginesShown.includes(engine) ? [at] : []));
    return share.steps.map((step, at) => {
      const named = share.lines.map((line) => engines.reduce((sum, engine) => sum + (line.named[at]?.[engine] ?? 0), 0));
      const total = named.reduce((sum, value) => sum + value, 0);
      return datedRow(step, Object.fromEntries(drawn.map((websiteId) => {
        const index = share.lines.findIndex((line) => line.websiteId === websiteId);
        return [websiteId, total === 0 || index < 0 ? 0 : Math.round((named[index] / total) * 100)];
      })));
    });
  }, [share, enginesShown, drawn]);
  const shareLine = () => {
    if (!itId || !firstDay || !newestDay || steps.length < 2) return t("boxes.shareWhen", { when });
    const was = sharesAt([0], everyEngine).get(itId)?.share ?? 0;
    const now = sharesAt([steps.length - 1], everyEngine).get(itId)?.share ?? 0;
    const by = Math.round(now) - Math.round(was);
    // Under the number, only the move; the days it's set against go in the box's (i) (docs/design-system/components/Figure).
    const words = by === 0 ? tChange("noChange") : tChange(by > 0 ? "upFrom" : "downFrom", { figure: percent(was) });
    return <ChangeLine by={by} against={ts("boxes.against", { newest: dayWords(newestDay), first: dayWords(firstDay) })}>{words}</ChangeLine>;
  };

  // What the eye reads: each assistant's answers and every website's count, as Businesses hands it.
  const voice = useMemo(() => (share ? share.engines.map((engine, at) => ({
    engine,
    asked: share.asked[at] ?? 0,
    lastDay: share.steps.at(-1)?.lastDay ?? null,
    sites: share.websites.map((entry) => ({ host: entry.host, isYou: entry.isYou, named: share.lines.find((line) => line.websiteId === entry.websiteId)?.named.reduce((sum, step) => sum + (step[at] ?? 0), 0) ?? 0 })),
  })) : undefined), [share]);
  // The business's own eye (generative-search-four-pages-plan-2026-11-25.md, F7): how often the newest answers named it,
  // with you and without, and its cards.
  const youHost = share?.websites.find((entry) => entry.isYou)?.host ?? null;
  const seen = useMemo(() => (data ? businessSeen(
    { name: data.name, isYou: data.isYou, cards: data.cards, cardAnswers: data.cardAnswers },
    data.answers,
    { name: youHost ?? "you", cards: null },
  ) : undefined), [data, youHost]);

  const [search, setSearch, settled] = useSiteSearch();
  const matches = wordStartMatcher(settled.toLowerCase());
  const rows = useMemo(() => (data?.answers ?? []).filter((row) => !matches || matches(row.prompt)), [data, matches]);
  const { rows: sorted, tableSort } = useSiteSortedList(data === undefined ? undefined : rows, SORTS, { opening: "day", name: (row) => row.prompt });
  const pager = useSitePager(sorted, { isLoading: data === undefined });
  const howWords = (row: Answer) => (row.named && row.card ? t("table.hows.both") : row.card ? t("table.hows.card") : t("table.hows.named"));

  if (!asked || data === null) {
    return (
      <>
        <DetailHeader back={back} icon={<Store className="h-6 w-6 text-brand" />} title={asked || t("notFoundTitle")} />
        <HakkenEmptyState icon={Store} title={t("notFoundTitle")} description={t("notFoundDescription")} />
      </>
    );
  }

  const description = !data ? undefined : data.isYou ? t("you", { host: data.host ?? "" }) : data.websiteId ? t("rival", { host: data.host ?? "" }) : data.host ? t("other", { host: data.host }) : t("otherNoWebsite");
  return (
    <>
      <DetailHeader
        back={back}
        icon={data ? <SiteMark host={data.host ?? data.name} iconUrl={data.iconUrl} owned={data.isYou} /> : <Store className="h-6 w-6 text-brand" />}
        title={data?.name ?? asked}
        description={description}
        action={data?.host ? <VisitLink icon href={`https://${data.host}`}>{t("open")}</VisitLink> : undefined}
      />
      {/* The eye reads the shares as Businesses' does, until a business has rules of its own (plan F7). */}
      <SiteSees section="generativeSearch" screen="aiShare" eye="business" seen={voice && shareSees(voice)} data={seen} />

      {data && share ? (
        <FigureRow>
          <Figure label={t("boxes.share")} value={itId ? percent(all.get(itId)?.share ?? 0) : "–"} detail={itId ? shareLine() : t("boxes.notWatched")} />
          <Figure label={t("boxes.named")} value={itId ? (all.get(itId)?.named ?? 0) : "–"} detail={itId ? t("boxes.namedDetail", { when }) : undefined} />
          <Figure label={t("boxes.cards")} value={data.cardAnswers === 0 ? "–" : data.cards} detail={data.cardAnswers === 0 ? tb("boxes.noCards") : tb("boxes.cardsDetail", { count: data.cardAnswers })} />
          <Figure label={t("boxes.rating")} value={data.rating === null ? "–" : data.rating.toFixed(1)} detail={data.rating === null ? t("boxes.noRating") : t("boxes.ratingDetail", { count: data.reviews ?? 0 })} />
        </FigureRow>
      ) : null}

      {itId && !data?.isYou ? (
        <SiteChartCard
          title={t("chart.title")}
          hint={ts("chart.hint", { when })}
          controls={<TickSelect label={tc("assistants")} everyWord={tc("everyAssistant")} changed={false} choices={(share?.engines ?? []).map((engine) => ({ key: engine, label: engineLabel(engine) }))} ticked={enginesShown} onChange={setEnginesTicked} />}
          exportName={`${site?.host ?? "site"}-${data?.host ?? "business"}-share-${range.from}-to-${range.to}`}
          csv={() => toCsv(["day", ...drawn], chartRows.map((row) => [row.day, ...drawn.map((websiteId) => Number(row[websiteId] ?? 0))]))}
          enoughData={enginesShown.length === 0 || chartRows.length > 0}
        >
          {enginesShown.length > 0 ? (
            <SiteLineChart
              sharedScale
              pointDots={false}
              data={chartRows}
              formatScale={percent}
              formatValue={(value) => percent(value)}
              series={drawn.map((websiteId, at) => ({ key: websiteId, name: websiteId === youId ? tc("you") : data?.name ?? "", colour: SITE_SERIES_COLOURS[at] }))}
            />
          ) : (
            <p className="py-16 text-center text-[13px] text-secondary">{tc("noAssistant")}</p>
          )}
        </SiteChartCard>
      ) : null}

      <DataTable
        rows={pager.pageRows}
        rowKey={keyOf}
        search={{ value: search, onChange: setSearch, placeholder: t("table.search") }}
        cardHeader={<TableBar footer={pager.footer} noun="answers" title={t("table.title")} description={t("table.description")} />}
        empty={{ icon: <Store className="h-8 w-8 text-muted/30" />, label: settled ? t("table.noMatch") : t("table.empty") }}
        footer={pager.footer}
        sort={tableSort}
        columns={[
          { key: "question", header: t("table.columns.question"), sortable: true, className: "w-full max-w-0 min-w-[160px]", cell: (row) => <RecordLinkCell cut href={`${generativeQuestionPath(siteId, row.prompt)}${sharedSiteQuery(params).replace(/^\?/, "&")}`}>{row.prompt}</RecordLinkCell> },
          { key: "day", header: t("table.columns.checked"), sortable: true, className: "w-px whitespace-nowrap", cell: (row) => <span className="block truncate font-mono text-[12px] text-foreground" title={dayWords(row.day)}>{formatNumericDay(row.day)}</span> },
          { key: "engine", header: t("table.columns.assistant"), sortable: true, className: "w-px whitespace-nowrap", cell: (row) => <span className="text-[13px] text-foreground">{engineLabel(row.engine as never)}</span> },
          { key: "how", header: <span title={t("table.columns.howHover")}>{t("table.columns.how")}</span>, sortable: true, className: "w-px whitespace-nowrap", cell: (row) => <span className="text-[13px] text-secondary">{howWords(row)}</span> },
          ...(data?.isYou ? [] : [{ key: "you", header: <span title={t("table.columns.youHover")}>{t("table.columns.you")}</span>, sortable: true, className: "w-px whitespace-nowrap", cell: (row: Answer) => <StatusLabel tone={row.you ? "success" : "danger"}>{row.you ? t("table.namedYou") : t("table.notYou")}</StatusLabel> }]),
        ]}
      />
    </>
  );
}
