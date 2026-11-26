"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useTranslations } from "next-intl";
import { FileText, MessageSquareQuote } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { pageSeen } from "@/convex/utils/sees/eyeData/brandRadar";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { CUT_COLUMN, RecordLinkCell } from "../../../../sites/_components/SiteCells";
import { SiteChartCard } from "../../../../sites/_components/SiteChartCard";
import { SITE_SERIES_COLOURS, SiteBarChart } from "../../../../sites/_components/SiteCharts";
import { SiteSees } from "../../../../sites/_components/SiteSees";
import { VisitLink } from "../../../../sites/_components/VisitLink";
import { formatMonth, formatNumber, toCsv } from "../../../../sites/_components/siteFormat";
import { useSite, useSiteId } from "../../../../sites/_components/useSite";
import { useSitePager } from "../../../../sites/_components/useSitePagedTable";
import { useSiteSearch } from "../../../../sites/_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../../../sites/_components/useSiteSort";
import { TrackQuestionButton, useBrandRadarLinks } from "../_components/BrandRadarParts";

type Page = FunctionReturnType<typeof api.siteBrandRadarRecords.pageDetail>;
type Question = Page["questions"][number];

const SORTS: SiteSortColumns<Question, "question" | "searched" | "you"> = {
  question: { value: (row) => row.question, first: "asc" },
  searched: { value: (row) => row.volume, first: "desc" },
  you: { value: (row) => row.you, first: "asc" },
};
const questionOf = (row: Question) => row.question;
const NARROW = "w-px whitespace-nowrap";
const head = (words: string, hover: string) => <span title={hover}>{words}</span>;
/** The bars the chart draws: the page's questions searched most. */
const TOP = 8;

/**
 * Generative Search → Brand radar → a page AI cites (brand-radar-generative-search-plan-2026-11-26.md; picked as way 2,
 * "Its biggest questions", `docs/plans/assets/brand-radar-three-ways/Page2.dc.html`): the questions Google's AI
 * Overviews cite one page for, the ones searched most as bars, then all of them, each a question to answer on a page
 * of yours.
 */
export default function BrandRadarPagePage() {
  const t = useTranslations("generativeSearch.brandRadar.page");
  const tk = useTranslations("generativeSearch.brandRadar.kinds");
  const router = useRouter();
  const params = useSearchParams();
  const asked = params.get("url") ?? "";
  const siteId = useSiteId();
  const site = useSite();
  const links = useBrandRadarLinks(siteId);
  const data = useQuery(api.siteBrandRadarRecords.pageDetail, asked ? { siteId, url: asked } : "skip");
  const setup = useQuery(api.generativeAsk.askSetup, { siteId });
  const [search, setSearch, settled] = useSiteSearch();
  const matches = wordStartMatcher(settled.toLowerCase());
  const rows = data ? data.questions.filter((row) => !matches || matches(row.question)) : undefined;
  const { rows: sorted, tableSort } = useSiteSortedList(rows, SORTS, { opening: "searched", name: questionOf });
  const pager = useSitePager(sorted, { isLoading: data === undefined });
  const tracked = useQuery(api.generativeAsk.trackedQuestions, { siteId });
  const back = { label: t("back"), href: links.websites };

  if (!asked || (data && !data.found)) {
    return (
      <>
        <DetailHeader back={back} icon={<FileText className="h-6 w-6 text-brand" />} title={asked.replace(/^https?:\/\/(www\.)?/, "") || t("notFoundTitle")} />
        <HakkenEmptyState icon={FileText} title={t("notFoundTitle")} description={data?.month ? t("notFoundDescription", { month: formatMonth(data.month) }) : t("notFoundOpen")} />
      </>
    );
  }

  const month = data?.month ? formatMonth(data.month) : "";
  const questions = data?.questions ?? [];
  const top = [...questions].sort((left, right) => right.volume - left.volume).slice(0, TOP);
  const bars = top.map((row) => ({ label: row.question, searched: row.volume }));
  const trackedSet = new Set((tracked?.rows ?? []).map((row) => row.prompt.toLowerCase()));
  const whose = !data ? undefined : data.kind === "YOURS" ? t("whose.yours") : data.kind === "RIVAL" ? t("whose.rival", { host: data.host }) : t("whose.other", { kind: tk(`one.${data.kind}`), host: data.host });
  const credits = setup?.perCheck ?? 0;

  return (
    <>
      <DetailHeader
        back={back}
        icon={<FileText className="h-6 w-6 text-brand" />}
        title={data ? `${data.host}${data.path}` : asked.replace(/^https?:\/\/(www\.)?/, "")}
        description={whose}
        action={<VisitLink icon href={asked}>{t("open")}</VisitLink>}
      />
      {/* The eye reads totals over every question: it keeps only a list's first rows (`eyeData/brandRadar.ts`). */}
      <SiteSees section="generativeSearch" screen="aiPage" eye="brandRadarPage" seen={null} data={pageSeen(data)} />

      {data ? (
        <FigureRow>
          <Figure emphasis label={t("figures.cited")} value={formatNumber(data.times)} detail={<span className="text-secondary">{month ? t("figures.citedDetail", { month }) : "–"}</span>} />
          <Figure label={t("figures.questions")} value={formatNumber(questions.length)} detail={<span className="text-secondary">{t("figures.questionsDetail", { searched: formatNumber(questions.reduce((sum, row) => sum + row.volume, 0)) })}</span>} />
          <Figure label={t("figures.namedYou")} value={formatNumber(questions.filter((row) => row.you !== null).length)} detail={<span className="text-secondary">{t("figures.namedYouDetail", { count: questions.length })}</span>} />
          {data.kind === "YOURS" ? null : <Figure label={t("figures.yourPage")} value={formatNumber(questions.filter((row) => row.yourPage !== null).length)} detail={<span className="text-secondary">{t("figures.yourPageDetail")}</span>} />}
        </FigureRow>
      ) : null}

      <SiteChartCard
        dated={false}
        title={t("chart.title")}
        hint={t("chart.hint")}
        exportName={`${site?.host ?? "site"}-page-questions`}
        csv={() => toCsv([t("columns.question"), t("chart.searched")], top.map((row) => [row.question, row.volume]))}
        enoughData={top.length > 0}
      >
        <SiteBarChart horizontal height={bars.length * 36 + 40} data={bars} series={[{ key: "searched", name: t("chart.searched"), colour: SITE_SERIES_COLOURS[1] }]} formatValue={(value) => formatNumber(value)} updateKey={false} />
      </SiteChartCard>

      <DataTable
        rows={pager.pageRows}
        rowKey={questionOf}
        onRowClick={(row) => router.push(links.question(row.question))}
        search={{ value: search, onChange: setSearch, placeholder: t("table.search") }}
        cardHeader={<TableBar footer={pager.footer} noun="questions" title={t("table.title")} description={data?.kind === "YOURS" ? t("table.descriptionYours") : t("table.description")} />}
        empty={{ icon: <MessageSquareQuote className="h-8 w-8 text-muted/30" />, label: t("table.noMatch") }}
        footer={pager.footer}
        sort={tableSort}
        columns={[
          { key: "question", header: t("columns.question"), sortable: true, className: `${CUT_COLUMN.first} min-w-[160px]`, cell: (row) => <RecordLinkCell cut href={links.question(row.question)}>{row.question}</RecordLinkCell> },
          { key: "searched", header: head(t("columns.searched"), t("columns.searchedHover", { place: site?.placeLabel ?? "" })), sortable: true, align: "right", className: NARROW, cell: (row) => <span className="font-mono text-[12px] text-foreground">{formatNumber(row.volume)}</span> },
          { key: "you", header: head(t("columns.you"), t("columns.youHover")), sortable: true, align: "right", className: NARROW, cell: (row) => <span className="font-mono text-[12px] text-foreground">{row.you === null ? "–" : t("place", { place: row.you })}</span> },
          { key: "track", header: <span className="sr-only">{t("columns.track")}</span>, className: NARROW, cell: (row) => <TrackQuestionButton siteId={siteId} question={row.question} tracked={trackedSet.has(row.question.toLowerCase())} credits={credits} /> },
        ]}
      />
    </>
  );
}
