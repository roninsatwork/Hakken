"use client";

import { useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useTranslations } from "next-intl";
import { Globe, MessageSquareQuote } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { sourceWebsiteSees } from "@/convex/utils/sees/eyeData/visibilityRadar";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { CUT_COLUMN, RecordLinkCell } from "../../../../sites/_components/SiteCells";
import { SiteChartCard } from "../../../../sites/_components/SiteChartCard";
import { SITE_SERIES_COLOURS, SiteBarChart } from "@/src/ui/components/charts/SiteCharts";
import { SiteMark } from "../../../../sites/_components/SiteMark";
import { SiteSees } from "../../../../sites/_components/SiteSees";
import { VisitLink } from "../../../../sites/_components/VisitLink";
import { formatMonth, formatNumber, shortHost, toCsv } from "../../../../sites/_components/siteFormat";
import { useSite, useSiteId } from "../../../../sites/_components/useSite";
import { useSitePager } from "../../../../sites/_components/useSitePagedTable";
import { useSiteSearch } from "../../../../sites/_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../../../sites/_components/useSiteSort";
import { useBrandRadarLinks } from "../_components/BrandRadarParts";

type Website = NonNullable<FunctionReturnType<typeof api.siteRadarDetails.websiteDetail>>;
type Question = Website["questions"][number];

const SORTS: SiteSortColumns<Question, "question" | "searched"> = {
  question: { value: (row) => row.question, first: "asc" },
  searched: { value: (row) => row.volume, first: "desc" },
};
const questionOf = (row: Question) => row.question;
const NARROW = "w-px whitespace-nowrap";
const head = (words: string, hover: string) => <span title={hover}>{words}</span>;

/**
 * Generative Search → Brand radar → a website AI cites (brand-radar-generative-search-plan-2026-11-26.md; picked as way
 * 2, "Who it's cited beside", `docs/plans/assets/brand-radar-three-ways/Website2.dc.html`): the times AI Overviews cited
 * one website beside each business you watch, you lit, then the questions it's cited for.
 */
export default function BrandRadarWebsitePage() {
  const t = useTranslations("generativeSearch.brandRadar.website");
  const tk = useTranslations("generativeSearch.brandRadar.kinds");
  const router = useRouter();
  const params = useSearchParams();
  const asked = params.get("website") ?? "";
  const siteId = useSiteId();
  const site = useSite();
  const links = useBrandRadarLinks(siteId);
  const data = useQuery(api.siteRadarDetails.websiteDetail, asked ? { siteId, host: asked } : "skip");
  const [search, setSearch, settled] = useSiteSearch();
  const matches = wordStartMatcher(settled.toLowerCase());
  const rows = data ? data.questions.filter((row) => !matches || matches(row.question)) : undefined;
  const { rows: sorted, tableSort } = useSiteSortedList(rows, SORTS, { opening: "searched", name: questionOf });
  const pager = useSitePager(sorted, { isLoading: data === undefined });
  const tn = useTranslations("sites.seesNames");
  const seen = useMemo(() => sourceWebsiteSees(data, (kind) => tk(`one.${kind}`), { besideRivals: tn("besideRivals"), pagesNamingYou: tn("pagesNamingYou") }), [data, tk, tn]);
  const back = { label: t("back"), href: links.websites };

  if (!asked || (data && data.times === 0)) {
    return (
      <>
        <DetailHeader back={back} icon={<Globe className="h-6 w-6 text-brand" />} title={asked || t("notFoundTitle")} />
        <HakkenEmptyState icon={Globe} title={t("notFoundTitle")} description={data?.month ? t("notFoundDescription", { month: formatMonth(data.month) }) : t("notFoundOpen")} />
      </>
    );
  }

  const month = data?.month ? formatMonth(data.month) : "";
  // A tracked website with no reading yet is left off, not drawn at nothing, and the hint names it.
  const notRead = data?.notRead ?? [];
  const beside = [...(data?.businesses ?? [])].filter((row) => row.you || !notRead.includes(row.host)).sort((left, right) => right.quotedBeside - left.quotedBeside);
  const most = beside.find((row) => row.quotedBeside > 0);
  const bars = beside.map((row) => ({ label: row.you ? t("you") : shortHost(row.host), host: row.host, times: row.quotedBeside }));
  const youHost = beside.find((row) => row.you)?.host;

  return (
    <>
      <DetailHeader
        back={back}
        icon={<SiteMark host={asked} owned={false} />}
        title={data?.host ?? asked}
        description={month ? t("description", { month }) : undefined}
        action={<VisitLink icon href={`https://${data?.host ?? asked}`}>{t("open")}</VisitLink>}
      />
      <SiteSees section="generativeSearch" screen="website" eye="brandRadarWebsite" seen={data?.seen} data={seen} />

      {data ? (
        <FigureRow>
          <Figure emphasis label={t("figures.cited")} value={formatNumber(data.times)} detail={<span className="text-secondary">{month ? t("figures.citedDetail", { month }) : "–"}</span>} />
          <Figure label={t("figures.besideYou")} value={formatNumber(data.besideYou)} detail={<span className="text-secondary">{t("figures.besideRivals", { count: data.besideRivals })}</span>} />
          <Figure label={t("figures.questions")} value={formatNumber(data.questions.length)} detail={<span className="text-secondary">{t("figures.questionsDetail", { searched: formatNumber(data.asks) })}</span>} />
          <Figure label={t("figures.pages")} value={formatNumber(data.pages.length)} detail={<span className="text-secondary">{most ? t("figures.pagesDetail", { name: most.you ? t("youLower") : most.host }) : "–"}</span>} />
        </FigureRow>
      ) : null}

      <SiteChartCard
        dated={false}
        title={t("chart.title")}
        hint={month ? t("chart.hint", { month }) : ""}
        radar={{ notRead, nextDay: data?.nextDay ?? null }}
        exportName={`${site?.host ?? "site"}-${data?.host ?? "website"}-beside`}
        csv={() => toCsv([t("chart.business"), t("chart.times")], beside.map((row) => [row.host, row.quotedBeside]))}
        enoughData={beside.some((row) => row.quotedBeside > 0)}
      >
        <SiteBarChart
          horizontal
          height={bars.length * 40 + 40}
          data={bars}
          series={[{ key: "times", name: t("chart.times"), colour: SITE_SERIES_COLOURS[1] }]}
          highlight={{ colour: SITE_SERIES_COLOURS[0], rows: (row) => row.host === youHost }}
          formatValue={(value) => formatNumber(value)}
          updateKey={false}
        />
      </SiteChartCard>

      <DataTable
        rows={pager.pageRows}
        rowKey={questionOf}
        onRowClick={(row) => router.push(links.question(row.question))}
        search={{ value: search, onChange: setSearch, placeholder: t("table.search") }}
        cardHeader={<TableBar footer={pager.footer} noun="questions" title={t("table.title")} description={t("table.description")} />}
        empty={{ icon: <MessageSquareQuote className="h-8 w-8 text-muted/30" />, label: t("table.noMatch") }}
        footer={pager.footer}
        sort={tableSort}
        columns={[
          { key: "question", header: t("columns.question"), sortable: true, className: `${CUT_COLUMN.first} min-w-[160px]`, cell: (row) => <RecordLinkCell cut href={links.question(row.question)}>{row.question}</RecordLinkCell> },
          { key: "searched", header: head(t("columns.searched"), t("columns.searchedHover", { place: site?.placeLabel ?? "" })), sortable: true, align: "right", className: NARROW, cell: (row) => <span className="font-mono text-[12px] text-foreground">{formatNumber(row.volume)}</span> },
          { key: "page", header: head(t("columns.page"), t("columns.pageHover")), className: "w-[300px] max-w-[300px]", cell: (row) => (row.page ? <RecordLinkCell cut href={links.page(row.page)} className="text-[12px] text-info">{row.page.replace(/^https?:\/\/[^/]+/, "") || "/"}</RecordLinkCell> : <span className="text-[12px] text-muted">–</span>) },
        ]}
      />
    </>
  );
}
