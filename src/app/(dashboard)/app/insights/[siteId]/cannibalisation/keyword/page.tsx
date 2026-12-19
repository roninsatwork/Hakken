"use client";

import { useMemo } from "react";
import type { FunctionReturnType } from "convex/server";
import { useParams, usePathname, useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import { TextSearch } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { DatesMenu } from "@/src/ui/components/screens/DatesMenu";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { Notice } from "@/src/ui/components/screens/Notice";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { PageLinkCell, RecordLinkCell } from "../../../../sites/_components/SiteCells";
import { formatDayInWords, formatNumber } from "../../../../sites/_components/siteFormat";
import { useCalendarPeriod } from "../../../../sites/_components/useCalendarPeriod";
import { useSitePager } from "../../../../sites/_components/useSitePagedTable";
import { useSiteSearch, useSiteTicks } from "../../../../sites/_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../../../sites/_components/useSiteSort";
import { cannibalisationHref, useCannibalisationBack } from "../../../_components/cannibalisation/cannibalisationHrefs";
import { positionWords, usePairName, useWaitingWords, useWhenWords } from "../../../_components/cannibalisation/cannibalisationWords";
import { WhichPageChart } from "../../../_components/cannibalisation/WhichPageChart";
import { PagePart } from "../../../_components/pages/PageParts";
import { useListLinks, usePartHref } from "../../../_components/pages/pagesHrefs";
import { useInsightsHost } from "../../../_components/pages/PagesWords";
import { useActionRead } from "@/src/hooks/useActionRead";
import { LoadingBlock } from "@/src/ui/components/screens/LoadingBlock";

/** The page's parts, one under the next, spaced as every Insights page spaces them. */
const SCREEN = "flex flex-col gap-9 pb-8";

type Detail = FunctionReturnType<typeof api.insightsCannibalisation.keywordDetail>;
type Result = NonNullable<Detail["results"]>["results"][number];
type ResultSort = "website" | "position" | "page";
const WHOSE = ["YOURS", "TRACKED", "OTHER"] as const;
const NARROW = "w-px whitespace-nowrap";
const RESULT_SORTS: SiteSortColumns<Result, ResultSort> = {
  website: { value: (row) => row.domain, first: "asc" },
  position: { value: (row) => row.position, first: "asc" },
  page: { value: (row) => row.page, first: "asc" },
};

/**
 * Insights → Cannibalisation → a keyword two pages share (insights-cannibalisation-plan-2026-12-16.md; the wireframe's
 * board Keyword): which of the two pages Google showed for it each day, and, for a keyword tracked in Visibility,
 * Google's results down to the website's page at Visibility's last check. Your own page opens its Insights page; other
 * websites' pages open nothing, as they aren't the company's. A click stays inside Insights.
 */
export default function CannibalisationKeywordPage() {
  const t = useTranslations("insights.cannibalisation.keyword");
  const tc = useTranslations("insights.cannibalisation");
  const { siteId } = useParams<{ siteId: string }>();
  const id = siteId as Id<"companyWebsites">;
  const params = useSearchParams();
  const a = params.get("a") ?? "";
  const b = params.get("b") ?? "";
  const keyword = params.get("keyword") ?? "";
  const host = useInsightsHost(siteId);
  const pairBack = `${cannibalisationHref(siteId)}/pair?${new URLSearchParams({ a, b }).toString()}`;
  const back = useCannibalisationBack(pairBack);
  const partHref = usePartHref();
  const pathname = usePathname();
  // A box's link to the chart drawing its own figure (the page audit, 16 December 2026).
  const showHref = (show: string) => {
    const next = new URLSearchParams(params.toString());
    next.set("show", show);
    return `${pathname}?${next.toString()}#google`;
  };
  const named = usePairName();
  const waiting = useWaitingWords();
  const [period, setPeriod] = useCalendarPeriod();
  const detail = useQuery(api.insightsCannibalisation.keywordDetail, { siteId: id, period, a, b, keyword });
  const row = detail?.row ?? null;
  const days = useActionRead(api.insightsCannibalisation.pairDays, row ? { siteId: id, period, a, b, keywords: [row.keyword] } : null);
  const span = detail?.span ?? null;
  const when = useWhenWords()(span);
  const pairName = detail?.pair ? named(detail.pair) : named({ a: { path: a }, b: { path: b } });

  const pageLink = useListLinks(siteId).page;
  const header = (description?: React.ReactNode) => (
    <DetailHeader
      back={{ label: pairName, href: back }}
      icon={<TextSearch className="h-6 w-6 text-brand" />}
      title={keyword}
      description={description}
      action={<DatesMenu value={{ period }} newest={detail?.newest ?? null} custom={false} onChange={(choice) => setPeriod(choice.period)} />}
    />
  );
  if (detail === undefined || !host) return <div className={SCREEN}>{header()}<LoadingBlock className="h-40" /></div>;
  if (detail.state === "OFF") return <div className={SCREEN}>{header()}<Notice>{tc("off", { host })}</Notice></div>;
  if (detail.state === "PREPARING") return <div className={SCREEN}>{header()}<Notice>{tc("preparing", { host })}</Notice></div>;
  if (detail.state === "WAITING") return <div className={SCREEN}>{header()}<Notice>{waiting(period, detail.newest)}</Notice></div>;

  const pair = detail.pair;
  const first = pair?.a.path ?? a;
  const second = pair?.b.path ?? b;
  const held = days === undefined || days === "FAILED" ? null : days.days.length;
  return (
    <div className={SCREEN}>
      {header(t.rich("description", {
        a: first,
        b: second,
        when,
        // Both pages open their own Insights page, as everything named on a screen does (the page audit, 16 December 2026).
        first: (chunks) => (pair ? <RecordLinkCell href={pageLink(pair.a.key)} className="text-info">{chunks}</RecordLinkCell> : chunks),
        second: (chunks) => (pair ? <RecordLinkCell href={pageLink(pair.b.key)} className="text-info">{chunks}</RecordLinkCell> : chunks),
      }))}
      {row ? (
        <>
          <FigureRow>
            <Figure label={t("boxes.impressions")} value={formatNumber(row.impressions)} detail={t("boxes.bothPages")} href={partHref("google")} />
            <Figure label={t("boxes.clicks")} value={formatNumber(row.clicks)} detail={tc("figures.clicksDetail", { impressions: formatNumber(row.impressions) })} href={showHref("clicks")} />
            <Figure
              label={t("boxes.swapped")}
              value={row.swaps === null ? "–" : formatNumber(row.swaps)}
              detail={row.swaps === null ? tc("figures.swapsNotCounted") : held === null ? undefined : tc("pair.boxes.swappedDetail", { days: held })}
              href={partHref("google")}
            />
            <Figure label={t("boxes.position")} value={positionWords(row.position)} detail={t("boxes.positionDetail")} href={showHref("position")} />
          </FigureRow>
          <PagePart name={tc("pair.parts.google")} id="google">
            <WhichPageChart
            ask={{ siteId: id, period, a, b, keywords: [keyword] }}
              title={t("chartTitle", { keyword: row.keyword })}
              lead={t("chartLead")}
              read={days}
              a={first}
              b={second}
              host={host}
              exportName={`${host || "site"}-cannibalisation-keyword-days`}
            />
          </PagePart>
        </>
      ) : <HakkenEmptyState icon={TextSearch} title={t("notSharedTitle")} description={t("notShared", { keyword, a: first, b: second, when })} />}
      <div id="results" className="scroll-mt-6">
        <ResultsTable results={detail.results} keyword={keyword} host={host} siteId={siteId} />
      </div>
    </div>
  );
}

/**
 * How deep Google's results were checked: Visibility checks the top 10 or the top 100, so the lowest place saved is
 * rounded up to the one it reached (the fresh reader, 16 December 2026: the lowest place alone read "top 97").
 */
function checkedDepth(results: ReadonlyArray<{ position: number }>): number {
  return Math.max(...results.map((one) => one.position)) <= 10 ? 10 : 100;
}

/**
 * Google's results for the keyword at Visibility's newest check, down to the website's page: Visibility keeps a
 * website's best page only. Only for a keyword the company tracks in Visibility, as its own keyword screen shows them.
 */
function ResultsTable({ results, keyword, host, siteId }: { results: Detail["results"]; keyword: string; host: string; siteId: string }) {
  // A page's own Insights page, with the dates and this screen as its way back (the page audit, 16 December 2026).
  const pageLink = useListLinks(siteId).page;
  const t = useTranslations("insights.cannibalisation.keyword.results");
  const [search, setSearch, settled] = useSiteSearch();
  const [whoseTicks, setWhose] = useSiteTicks("whose");
  const whose = useMemo(() => whoseTicks ?? [...WHOSE], [whoseTicks]);
  const matches = wordStartMatcher(settled.toLowerCase());
  const own = results?.results.find((row) => row.whose === "YOURS") ?? null;
  // Down to the website's page; all of them when it isn't on the page.
  const shown = useMemo(() => (results?.results ?? []).filter((row) => !own || row.position <= own.position), [results, own]);
  const kept = useMemo(() => shown.filter((row) => (!matches || matches(row.domain) || matches(row.page)) && whose.includes(row.whose)), [shown, matches, whose]);
  const { rows, tableSort } = useSiteSortedList(kept, RESULT_SORTS, { opening: "position", name: (row) => row.domain });
  const pages = useSitePager(rows);
  const description = !results ? t("notTracked", { keyword }) : own ? t("checked", { day: formatDayInWords(results.day) }) : results.results.length === 0 ? t("checked", { day: formatDayInWords(results.day) }) : t("checkedNotIn", { day: formatDayInWords(results.day), host, depth: checkedDepth(results.results) });
  return (
    <DataTable
      rows={results ? pages.pageRows : []}
      rowKey={(row) => `${row.position} ${row.domain}`}
      search={{ value: search, onChange: setSearch, placeholder: t("search") }}
      filters={<TickSelect label={t("show")} choices={[{ key: "YOURS", label: t("yours") }, { key: "TRACKED", label: t("tracked") }, { key: "OTHER", label: t("other") }]} ticked={whose} onChange={setWhose} everyWord={t("everyWebsite")} />}
      cardHeader={<TableBar footer={pages.footer} noun="results" title={own ? t("titleDown") : t("title")} description={description} />}
      empty={{ icon: <TextSearch className="h-8 w-8 text-muted/30" />, label: !results ? t("none") : t("noMatch") }}
      footer={pages.footer}
      sort={tableSort}
      columns={[
        { key: "website", header: t("website"), sortable: true, className: "w-full max-w-0 min-w-[160px]", cell: (row) => <span className={`block truncate text-[13px] ${row.whose === "YOURS" ? "text-brand" : "text-foreground"}`} title={row.domain}>{row.domain}</span> },
        { key: "position", header: <span title={t("positionHover")}>{t("position")}</span>, sortable: true, align: "right", className: NARROW, cell: (row) => <span className="font-mono text-[12px]">{formatNumber(row.position)}</span> },
        {
          key: "page",
          header: t("page"),
          sortable: true,
          className: "w-[320px] max-w-[320px]",
          cell: (row) => (row.whose === "YOURS" && row.key ? <PageLinkCell href={pageLink(row.key)} page={row.page} />
            : <span className="block truncate text-[12px] text-secondary" title={row.page}>{row.page || "–"}</span>),
        },
        { key: "whose", header: "", hiddenHeader: t("whose"), className: NARROW, cell: (row) => (row.whose === "YOURS" ? <TagLabel>{t("tagYours")}</TagLabel> : row.whose === "TRACKED" ? <TagLabel>{t("tagTracked")}</TagLabel> : null) },
      ]}
    />
  );
}
