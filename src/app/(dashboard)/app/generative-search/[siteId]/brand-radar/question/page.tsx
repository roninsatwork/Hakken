"use client";

import { useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { FileText, MessageSquareQuote, Plus } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { questionSees } from "@/convex/utils/sees/eyeData/visibilityRadar";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { DetailHeader, PagePrimaryAction } from "@/src/ui/components/screens/PageHeader";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { CUT_COLUMN, PageLinkCell } from "../../../../sites/_components/SiteCells";
import { SiteChartCard } from "../../../../sites/_components/SiteChartCard";
import { SITE_SERIES_COLOURS, SiteBarChart } from "@/src/ui/components/charts/SiteCharts";
import { SiteMark } from "../../../../sites/_components/SiteMark";
import { SiteSees } from "../../../../sites/_components/SiteSees";
import { formatMonth, formatNumber, toCsv } from "../../../../sites/_components/siteFormat";
import { useSite, useSiteId } from "../../../../sites/_components/useSite";
import { useSitePager } from "../../../../sites/_components/useSitePagedTable";
import { useBrandRadarLinks } from "../_components/BrandRadarParts";
import { pageAddress } from "@/convex/utils/urlParts";

const NARROW = "w-px whitespace-nowrap";

/**
 * Generative Search → Brand radar → a question (brand-radar-generative-search-plan-2026-11-26.md; picked as way 2,
 * "Where its answer comes from", `docs/plans/assets/brand-radar-three-ways/Question2.dc.html`): who Google's AI Overview
 * named for one question and which pages it cited, as the kinds of page it trusts, then the pages themselves.
 */
export default function BrandRadarQuestionPage() {
  const t = useTranslations("generativeSearch.brandRadar.question");
  const tk = useTranslations("generativeSearch.brandRadar.kinds");
  const tt = useTranslations("generativeSearch.brandRadar.track");
  const router = useRouter();
  const params = useSearchParams();
  const asked = params.get("question") ?? "";
  const siteId = useSiteId();
  const site = useSite();
  const links = useBrandRadarLinks(siteId);
  const data = useQuery(api.siteRadarDetails.questionDetail, asked ? { siteId, question: asked } : "skip");
  const setup = useQuery(api.generativeAsk.askSetup, { siteId });
  const track = useMutation(api.generativeAsk.trackQuestion);
  const action = useAdminAction({ scope: "brand-radar-question" });
  const pager = useSitePager(data?.pages, { isLoading: data === undefined });
  const tn = useTranslations("sites.seesNames");
  const seen = useMemo(() => questionSees(data, (kind) => tk(`one.${kind}`), site?.host ?? "", { yourRivals: tn("yourRivals") }), [data, tk, site, tn]);
  const back = { label: t("back"), href: links.overview };

  if (!asked || (data && !data.found)) {
    return (
      <>
        <DetailHeader back={back} icon={<MessageSquareQuote className="h-6 w-6 text-brand" />} title={asked || t("notFoundTitle")} />
        <HakkenEmptyState icon={MessageSquareQuote} title={t("notFoundTitle")} description={data?.month ? t("notFoundDescription", { month: formatMonth(data.month) }) : t("notFoundOpen")} />
      </>
    );
  }

  const month = data?.month ? formatMonth(data.month) : "";
  const first = data?.named.find((row) => row.place !== null);
  // You're listed with no place when the AI Overview didn't name you (`questionDetail`).
  const you = data?.named.find((row) => row.you && row.place !== null);
  const kinds = new Map<string, number>();
  for (const page of data?.pages ?? []) kinds.set(page.kind, (kinds.get(page.kind) ?? 0) + 1);
  const byKind = [...kinds.entries()].sort((left, right) => right[1] - left[1]);
  const bars = byKind.map(([kind, count]) => ({ label: tk(`many.${kind}`), pages: count }));
  const credits = setup?.perCheck ?? 0;

  return (
    <>
      <DetailHeader
        back={back}
        icon={<MessageSquareQuote className="h-6 w-6 text-brand" />}
        title={data?.question ?? asked}
        description={month ? t("description", { month }) : undefined}
        pills={data?.tracked ? <StatusLabel tone="success">{tt("tracked")}</StatusLabel> : undefined}
        action={data && !data.tracked ? (
          <PagePrimaryAction icon={<Plus className="h-4 w-4" />} title={tt("hover", { credits })} onClick={() => void action.run(() => track({ siteId, question: data.question }), { key: "track", fallbackMessage: tt("failed") })}>
            {t("track")}
          </PagePrimaryAction>
        ) : undefined}
      />
      <SiteSees section="generativeSearch" screen="question" eye="brandRadarQuestion" seen={data?.seen} data={seen} />

      {data ? (
        <FigureRow>
          <Figure named label={t("figures.first")} value={first ? (first.you ? t("you") : first.host) : t("figures.firstNone")} detail={<span className="text-secondary">{first ? (first.you ? t("figures.firstYou") : t("figures.firstRival")) : "–"}</span>} />
          <Figure named label={t("figures.you")} value={you ? t("figures.youAt", { place: you.place ?? 0 }) : t("figures.youNo")} detail={<span className="text-secondary">{you?.page ? t("figures.yourPage", { page: you.page }) : t("figures.noPage")}</span>} />
          <Figure label={t("figures.searchedShort")} about={t("figures.searched")} value={formatNumber(data.volume)} detail={<span className="text-secondary">{t("figures.searchedDetail", { place: site?.placeLabel ?? "" })}</span>} />
          <Figure label={t("figures.pages")} value={formatNumber(data.pages.length)} detail={<span className="text-secondary">{byKind.slice(0, 2).map(([kind, count]) => t("figures.kindCount", { count, kind: tk(`${count === 1 ? "one" : "many"}.${kind}`).toLowerCase() })).join(t("figures.and"))}</span>} />
        </FigureRow>
      ) : null}

      <SiteChartCard
        dated={false}
        title={t("chart.title")}
        hint={month ? t("chart.hint", { month }) : ""}
        exportName={`${site?.host ?? "site"}-question-kinds`}
        csv={() => toCsv([t("columns.kind"), t("chart.pages")], byKind.map(([kind, count]) => [tk(`many.${kind}`), count]))}
        enoughData={bars.length > 0}
      >
        <SiteBarChart horizontal height={bars.length * 40 + 40} data={bars} series={[{ key: "pages", name: t("chart.pages"), colour: SITE_SERIES_COLOURS[1] }]} formatValue={(value) => formatNumber(value)} updateKey={false} />
      </SiteChartCard>

      <DataTable
        rows={pager.pageRows}
        rowKey={(row) => row.url}
        onRowClick={(row) => router.push(links.page(row.url))}
        cardHeader={<TableBar footer={pager.footer} noun="pages" title={t("table.title")} description={t("table.description")} />}
        empty={{ icon: <FileText className="h-8 w-8 text-muted/30" />, label: t("table.empty") }}
        footer={pager.footer}
        columns={[
          { key: "page", header: t("columns.page"), className: `${CUT_COLUMN.first} min-w-[160px]`, cell: (row) => <PageLinkCell href={links.page(row.url)} page={pageAddress(row.url, row.kind === "YOURS" ? row.host : "")} /> },
          { key: "website", header: t("columns.website"), className: "w-[220px] max-w-[220px]", cell: (row) => <span className="flex min-w-0 items-center gap-2"><SiteMark small host={row.host} owned={row.kind === "YOURS"} /><span className="truncate text-[12px] text-foreground">{row.host}</span></span> },
          { key: "kind", header: t("columns.kind"), className: NARROW, cell: (row) => <TagLabel>{tk(`one.${row.kind}`)}</TagLabel> },
        ]}
      />
    </>
  );
}
