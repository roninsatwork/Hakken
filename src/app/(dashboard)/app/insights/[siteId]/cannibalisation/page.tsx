"use client";

import { useMemo } from "react";
import type { FunctionReturnType } from "convex/server";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { Split } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { DatesMenu } from "@/src/ui/components/screens/DatesMenu";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { Notice } from "@/src/ui/components/screens/Notice";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { RecordLinkCell } from "../../../sites/_components/SiteCells";
import { formatNumber } from "../../../sites/_components/siteFormat";
import { useCalendarPeriod } from "../../../sites/_components/useCalendarPeriod";
import { useSitePager } from "../../../sites/_components/useSitePagedTable";
import { useSiteSearch, useSiteTicks } from "../../../sites/_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../../sites/_components/useSiteSort";
import { useCannibalisationLinks } from "../../_components/cannibalisation/cannibalisationHrefs";
import { pairName, positionWords, usePairName, useWaitingWords, useWhenWords } from "../../_components/cannibalisation/cannibalisationWords";
import { usePartHref } from "../../_components/pages/pagesHrefs";
import { useInsightsHost } from "../../_components/pages/PagesWords";
import { ImpsHeading } from "@/src/ui/components/screens/ImpsHeading";

type Row = FunctionReturnType<typeof api.insightsCannibalisation.pairsList>["rows"][number];
type Sort = "pair" | "keywords" | "swaps" | "impressions" | "clicks" | "position";
const SORTS: SiteSortColumns<Row, Sort> = {
  pair: { value: pairName, first: "asc" },
  keywords: { value: (row) => row.keywords, first: "desc" },
  swaps: { value: (row) => row.swaps, first: "desc" },
  impressions: { value: (row) => row.impressions, first: "desc" },
  clicks: { value: (row) => row.clicks, first: "desc" },
  position: { value: (row) => row.position, first: "asc" },
};
const SWAPPED = ["swapped", "never"] as const;
const GOOGLE = ["one", "past"] as const;
const NARROW = "w-px whitespace-nowrap";
const mono = (value: string) => <span className="font-mono text-[12px]">{value}</span>;
const head = (words: string, hover: string) => <span title={hover}>{words}</span>;

/**
 * Insights → Cannibalisation (insights-cannibalisation-plan-2026-12-16.md; the wireframe's board Pairs in
 * docs/plans/assets/insights-keyword-cannibalisation/): every pair of the website's pages Google showed for the same
 * keywords in the dates, from Search Console's saved list of keywords two pages share, one row a pair. A row opens the
 * pair's own page. Swaps are counted from the days Search Console keeps a day at a time, the last 90, so a longer
 * period shows none, as Search Console's own Keyword cannibalisation does.
 */
export default function InsightsCannibalisationPage() {
  const t = useTranslations("insights.cannibalisation");
  const router = useRouter();
  const { siteId } = useParams<{ siteId: string }>();
  const id = siteId as Id<"companyWebsites">;
  const host = useInsightsHost(siteId);
  const links = useCannibalisationLinks(siteId);
  const named = usePairName();
  const waiting = useWaitingWords();
  const partHref = usePartHref();
  const [period, setPeriod] = useCalendarPeriod();
  const [search, setSearch, settled] = useSiteSearch();
  const [swappedTicks, setSwapped] = useSiteTicks("swaps");
  const [googleTicks, setGoogle] = useSiteTicks("google");
  const answer = useQuery(api.insightsCannibalisation.pairsList, { siteId: id, period });
  const counted = answer?.swapsCounted ?? false;
  const swapped = useMemo(() => swappedTicks ?? [...SWAPPED], [swappedTicks]);
  const google = useMemo(() => googleTicks ?? [...GOOGLE], [googleTicks]);
  const matches = wordStartMatcher(settled.toLowerCase());
  const kept = useMemo(() => answer?.rows.filter((row) => (!matches || matches(row.a.path) || matches(row.b.path))
    && (!counted || swapped.includes((row.swaps ?? 0) > 0 ? "swapped" : "never"))
    && google.includes(row.pageOne > 0 ? "one" : "past")), [answer, matches, counted, swapped, google]);
  const { rows, tableSort } = useSiteSortedList(kept, SORTS, { opening: "impressions", name: pairName });
  const pages = useSitePager(rows, { isLoading: answer === undefined, cut: answer?.cut ?? null });

  const span = answer?.span ?? null;
  const whenWords = useWhenWords();
  const when = span ? whenWords(span) : null;
  const totals = answer?.totals;
  const filtered = Boolean(settled) || swappedTicks !== null || googleTicks !== null;
  const description = when ? t("table.inDates", { when }) : undefined;

  return (
    <div className="flex flex-col gap-9 pb-8">
      <PageHeader
        icon={<Split className="h-6 w-6 text-brand" />}
        title={t("title")}
        description={t("description", { host })}
        action={<DatesMenu value={{ period }} newest={answer?.newest ?? null} custom={false} onChange={(choice) => setPeriod(choice.period)} />}
        divider
      />
      {answer?.state === "PREPARING" ? <Notice>{t("preparing", { host })}</Notice> : null}
      {answer?.state === "OFF" ? <Notice>{t("off", { host })}</Notice> : null}
      {answer?.state === "WAITING" ? <Notice>{waiting(period, answer.newest)}</Notice> : null}
      {answer?.state === "READY" && totals ? (
        <FigureRow>
          <Figure label={t("figures.pairs")} value={formatNumber(answer.rows.length + (answer.cut ?? 0))} detail={t("figures.pairsDetail")} href={partHref("pairs")} />
          <Figure label={t("figures.keywordsShort")} about={t("figures.keywords")} value={formatNumber(totals.keywords)} detail={t("figures.keywordsDetail")} href={partHref("pairs")} />
          <Figure label={t("figures.swaps")} value={totals.swaps === null ? "–" : formatNumber(totals.swaps)} detail={totals.swaps === null ? t("figures.swapsNotCounted") : t("figures.swapsDetail")} href={partHref("pairs")} />
          <Figure label={t("figures.clicksShort")} about={t("figures.clicks")} value={formatNumber(totals.clicks)} detail={t("figures.clicksDetail", { impressions: formatNumber(totals.impressions) })} href={partHref("pairs")} />
        </FigureRow>
      ) : null}
      {answer && answer.state !== "READY" ? null : <div id="pairs" className="scroll-mt-6">
        <DataTable
          rows={answer?.state === "READY" ? pages.pageRows : answer ? [] : undefined}
          rowKey={(row) => `${row.a.key} ${row.b.key}`}
          onRowClick={(row) => router.push(links.pair(row.a.key, row.b.key))}
          search={{ value: search, onChange: setSearch, placeholder: t("search") }}
          filters={
            <div className="flex flex-wrap items-center gap-3">
              {counted ? (
                <TickSelect
                  label={t("filters.swaps")}
                  choices={[{ key: "swapped", label: t("filters.swapped") }, { key: "never", label: t("filters.neverSwapped") }]}
                  ticked={swapped}
                  onChange={setSwapped}
                  everyWord={t("filters.everyPair")}
                />
              ) : null}
              <TickSelect
                label={t("filters.google")}
                choices={[{ key: "one", label: t("filters.pageOne") }, { key: "past", label: t("filters.pastPageOne") }]}
                ticked={google}
                onChange={setGoogle}
                everyWord={t("filters.everyPair")}
              />
            </div>
          }
          cardHeader={<TableBar footer={pages.footer} noun="pairs" title={t("table.title")} description={description} />}
          empty={{ icon: <Split className="h-8 w-8 text-muted/30" />, label: filtered ? t("table.noMatch") : t("table.none", { when: when ?? whenWords(null) }) }}
          footer={pages.footer}
          sort={tableSort}
          columns={[
            {
              key: "pair",
              header: t("columns.pages"),
              sortable: true,
              className: "w-full max-w-0 min-w-[160px]",
              cell: (row) => <RecordLinkCell href={links.pair(row.a.key, row.b.key)} cut className="text-[12px] text-info" hover={named(row)}>{named(row)}</RecordLinkCell>,
            },
            { key: "keywords", header: head(t("columns.keywords"), t("columns.keywordsHover")), sortable: true, align: "right", className: NARROW, cell: (row) => mono(formatNumber(row.keywords)) },
            ...(counted ? [{ key: "swaps", header: head(t("columns.swaps"), t("columns.swapsHover")), sortable: true, align: "right" as const, className: NARROW, cell: (row: Row) => mono(formatNumber(row.swaps ?? 0)) }] : []),
            { key: "impressions", header: <ImpsHeading hover={t("columns.impressionsHover")} />, sortable: true, align: "right", className: NARROW, cell: (row) => mono(formatNumber(row.impressions)) },
            { key: "clicks", header: head(t("columns.clicks"), t("columns.clicksHover")), sortable: true, align: "right", className: NARROW, cell: (row) => mono(formatNumber(row.clicks)) },
            { key: "position", header: head(t("columns.position"), t("columns.positionHover")), sortable: true, align: "right", className: NARROW, cell: (row) => mono(positionWords(row.position)) },
          ]}
        />
      </div>}
    </div>
  );
}
