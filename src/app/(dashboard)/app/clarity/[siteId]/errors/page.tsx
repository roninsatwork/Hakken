"use client";

import { updatesFrom } from "@/src/ui/components/charts/ChartUpdates";
import { inSentence } from "@/src/lib/inSentence";
import { useMemo } from "react";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Bug } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { ChartCard } from "@/src/ui/components/screens/ChartCard";
import { Change } from "@/src/ui/components/screens/Change";
import { MirrorBars } from "@/src/ui/components/screens/MirrorBars";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { HakkenSees, type HakkenSeesStep } from "@/src/ui/components/screens/HakkenSees";
import { NoFigure } from "@/src/ui/components/screens/NoFigure";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { Select } from "@/src/ui/components/screens/Select";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { CUT_COLUMN, PageLinkCell } from "../../../sites/_components/SiteCells";
import { ListDownload } from "../../../sites/_components/SiteDownloads";
import { formatDay, formatNumber, toCsv } from "../../../sites/_components/siteFormat";
import { Notice } from "@/src/ui/components/screens/Notice";
import { useSitePager } from "../../../sites/_components/useSitePagedTable";
import { useSiteParam, useSiteSearch } from "../../../sites/_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../../sites/_components/useSiteSort";
import { ThanLine, WatchLink, mono, quiet, tooFew, useClaritySeesWords, useClaritySpanWords, useCountedWords, useDeviceName, useWaitingWords } from "../../_components/ClarityParts";
import { errorsSees } from "@/convex/utils/sees/eyeData/clarity";
import { pageLinks } from "../../_components/claritySees";
import { useClarityArgs, useClarityPageHref, useClarityStatus, useClarityChosen } from "../../_components/useClarity";
import { LoadingBlock } from "@/src/ui/components/screens/LoadingBlock";

type ErrorRow = FunctionReturnType<typeof api.clarityScreens.clarityErrors>["pages"][number];
type Sort = "page" | "visits" | "errors" | "moved";
const SORTS: SiteSortColumns<ErrorRow, Sort> = {
  page: { value: (row) => row.line.page, first: "asc" },
  visits: { value: (row) => row.line.now.visits, first: "desc" },
  errors: { value: (row) => row.line.now.errors, first: "desc" },
  moved: { value: (row) => (row.line.errorsBefore === null ? null : row.line.now.errors - row.line.errorsBefore), first: "asc" },
};
const nameOf = (row: ErrorRow) => row.line.page;

/**
 * Clarity's Errors, Way 1 of "Microsoft Clarity, redrawn" (docs/plans/active/clarity-picks-build-plan-2026-11-23.md; Anthony,
 * 23 November 2026, "love errors way 1"): four boxes against the dates before, where fewer is the good news; the visits
 * where a page broke each day, the dates chosen above the line and the dates before under it; then the pages that broke,
 * in the lean table, each with the browser it mostly broke on and a recording to watch in Clarity.
 */
export default function ClarityErrorsPage() {
  const t = useTranslations("clarity.errors");
  const tp = useTranslations("common.periods");
  const tc = useTranslations("clarity.common");
  const locale = useLocale();
  const router = useRouter();
  const status = useClarityStatus();
  const args = useClarityArgs();
  const chosen = useClarityChosen();
  const pageHref = useClarityPageHref();
  const deviceName = useDeviceName();
  const countedWords = useCountedWords();
  const waitingWords = useWaitingWords();
  const spanWords = useClaritySpanWords();
  const data = useQuery(api.clarityScreens.clarityErrors, args);
  // What the eye reads: the answer, its days and browsers in the screen's own words (claritySees.ts).
  const seesWords = useClaritySeesWords(chosen);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const seen = useMemo(() => (data ? errorsSees(data, seesWords) : undefined), [data, chosen, status?.host, locale]);
  const [search, setSearch, settled] = useSiteSearch();
  const [browser, setBrowser] = useSiteParam<string>("browser", "");
  const matches = settled ? wordStartMatcher(settled.toLowerCase()) : null;
  const listed = data?.pages.filter((row) => (!matches || matches(row.line.page)) && (!browser || row.mostly?.browser === browser));
  const { rows, tableSort } = useSiteSortedList(listed, SORTS, { opening: "errors", name: nameOf });
  const pager = useSitePager(rows, { isLoading: data === undefined });
  const header = <PageHeader icon={<Bug className="h-5 w-5 text-brand" />} title={t("title")} description={t("descriptionPlain")} />;
  if (data === undefined) return <>{header}<LoadingBlock className="h-40" /></>;

  const { now, before, period } = data;
  // Errors are counted from the first day they were read: the days kept before hold none.
  const span = countedWords(period, chosen, data.byDay);
  const waiting = waitingWords(period, chosen);
  const beforeWords = spanWords(period.before);
  const nowName = chosen === "custom" ? spanWords(period.now) ?? span : tp(chosen);
  const where = (mostly: ErrorRow["mostly"]) => (mostly ? tc("browserOn", { browser: mostly.browser, device: deviceName(mostly.device).toLowerCase() }) : null);
  const daysBroke = (days: ReadonlyArray<{ errors: number | null }>) => days.filter((day) => (day.errors ?? 0) > 0).length;
  // The page that broke on the most visits, the figure its line says: the list itself is ranked by errors and failed clicks together.
  const top = [...data.pages].filter((row) => row.line.now.errors > 0).sort((a, b) => b.line.now.errors - a.line.now.errors)[0];
  const says = now.errors + now.errorClicks === 0
    ? [t("sees.nonePlain", { span })]
    : [
      t("sees.countPlain", { count: now.errors, span }),
      ...(top ? [t(top.mostly ? "sees.topOnPlain" : "sees.topPlain", { page: top.line.page, count: top.line.now.errors, where: where(top.mostly) ?? "" })] : []),
    ];
  const steps: HakkenSeesStep[] = top
    ? [{
      words: top.mostly ? t("do.fixPlain", { page: top.line.page, where: where(top.mostly) ?? "" }) : t("do.fixFirstPlain", { page: top.line.page }),
      link: top.recording ? tc("watchIt") : t("do.seePage"),
      href: top.recording ?? pageHref(top.line.page),
      external: Boolean(top.recording),
    }]
    : [];
  // Each day beside its own in the dates before, first under first, so a week's weekend sits under its weekend.
  const week = data.byDay.length === 7 && new Date(`${data.byDay[0].day}T12:00:00Z`).getUTCDay() === 1;
  const dayLabel = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString(locale, week ? { weekday: "short", timeZone: "UTC" } : { day: "numeric", month: "short", timeZone: "UTC" });
  const bars = data.byDay.map((day, at) => {
    const earlier = data.beforeByDay[at];
    return {
      key: day.day,
      day: day.day,
      label: dayLabel(day.day),
      heading: formatDay(day.day),
      top: day.errors ?? 0,
      bottom: earlier?.errors ?? 0,
      readout: [{ value: formatNumber(day.errors ?? 0), label: formatDay(day.day) }, ...(earlier ? [{ value: formatNumber(earlier.errors ?? 0), label: formatDay(earlier.day) }] : [])],
    };
  });
  const browsers = [...new Set(data.pages.flatMap((row) => (row.mostly ? [row.mostly.browser] : [])))].sort();

  return (
    <>
      {header}
      {waiting ? <Notice>{waiting}</Notice> : null}
      {period.countedFrom ? <Notice>{tc("countedFrom", { day: formatDay(period.countedFrom) })}</Notice> : null}
      <HakkenSees says={says} steps={steps} page={{ screen: "clarity.errors", siteId: args.siteId, data: seen, links: pageLinks(data.pages.slice(0, 3).map((row) => row.line.page), pageHref) }} />
      <FigureRow columns={4}>
        <Figure label={tc("brokeShort")} about={tc("broke")} value={formatNumber(now.errors)} detail={<ThanLine now={now.errors} before={before?.errors} beforeWords={beforeWords} better="down" />} />
        <Figure label={t("figures.clicksPlainShort")} about={t("figures.clicksPlain")} value={formatNumber(now.errorClicks)} detail={<ThanLine now={now.errorClicks} before={before?.errorClicks} beforeWords={beforeWords} better="down" />} />
        <Figure label={t("figures.pagesPlain")} value={formatNumber(data.pages.length)} detail={<ThanLine now={data.pages.length} before={data.errorPages?.before} beforeWords={beforeWords} better="down" />} />
        <Figure label={t("figures.daysPlainShort")} about={t("figures.daysPlain")} value={formatNumber(daysBroke(data.byDay))} detail={<ThanLine now={daysBroke(data.byDay)} before={data.beforeByDay.length > 0 ? daysBroke(data.beforeByDay) : null} beforeWords={beforeWords} better="down" />} />
      </FigureRow>

      <ChartCard
        title={t("dayChart.titlePlain")}
        exportName={`${status?.host ?? "site"}-clarity-errors-by-day`}
        csv={() => toCsv([tc("day"), nowName, beforeWords ?? ""], bars.map((bar) => [bar.key, bar.top, bar.bottom]))}
        enoughData={bars.length > 0}
        updates={{
          source: updatesFrom(api.clarityUpdateChanges.clarityUpdates, { siteId: args.siteId, pages: [], ...(args.device ? { device: args.device } : {}) }),
          lines: [{ key: "errors", noun: inSentence(tc("broke")), moves: "count", count: (parts) => parts["website:errors"] ?? 0, say: formatNumber }],
        }}
        emptyText={t("dayChart.empty")}
      >
        <MirrorBars
          bars={bars}
          zones={week ? [{ upTo: data.byDay[4].day, name: t("dayChart.weekdays") }, { upTo: data.byDay[6].day, name: t("dayChart.weekend") }] : []}
          topLabel={nowName}
          bottomLabel={beforeWords ?? tc("noComparison")}
          format={formatNumber}
        />
      </ChartCard>

      <DataTable
        rows={pager.pageRows}
        rowKey={(row) => row.line.page}
        search={{ value: search, onChange: setSearch, placeholder: t("searchPages") }}
        filters={
          <Select chip={{ label: tc("columns.browser"), choice: browser || null }} value={browser} onChange={setBrowser} aria-label={tc("columns.browser")}>
            <option value="">{t("everyBrowser")}</option>
            {browsers.map((name) => <option key={name} value={name}>{name}</option>)}
          </Select>
        }
        cardHeader={
          <TableBar
            footer={pager.footer}
            noun="pages"
            actions={
              <ListDownload
                label={tc("downloadCsv")}
                fileName={`${status?.host ?? "site"}-clarity-errors`}
                rows={rows}
                columns={[
                  { header: tc("columns.page"), value: (row) => row.line.page },
                  { header: tc("visits"), value: (row) => row.line.now.visits },
                  { header: tc("broke"), value: (row) => row.line.now.errors },
                  { header: beforeWords ?? "", value: (row) => row.line.errorsBefore ?? "" },
                  { header: t("figures.clicksPlain"), value: (row) => row.line.now.errorClicks },
                  { header: tc("columns.mostlyOn"), value: (row) => where(row.mostly) ?? "" },
                ]}
              />
            }
          >
            {data.browsers && data.browsers.cutDays > 0 ? <span className="text-[12px] text-secondary">{tc("cutBrowsers", { count: data.browsers.cutDays })}</span> : null}
          </TableBar>
        }
        empty={{ icon: <Bug className="h-8 w-8 text-muted/30" />, label: settled || browser ? t("noMatch") : t("emptyPlain", { span }) }}
        footer={pager.footer}
        sort={tableSort}
        onRowClick={(row) => router.push(pageHref(row.line.page))}
        columns={[
          { key: "page", header: tc("columns.page"), sortable: true, className: `${CUT_COLUMN.first} min-w-[160px]`, cell: (row) => <PageLinkCell href={pageHref(row.line.page)} page={row.line.page} title={row.line.title} /> },
          { key: "visits", header: tc("visits"), sortable: true, align: "right", cell: (row) => mono(formatNumber(row.line.now.visits)) },
          { key: "errors", header: <span title={tc("broke")}>{t("columns.errors")}</span>, sortable: true, align: "right", className: "whitespace-nowrap", cell: (row) => <span className={tooFew(row.line.now.visits) ? "text-muted" : ""}>{mono(formatNumber(row.line.now.errors))}</span> },
          { key: "moved", header: <span title={t("columns.movedTitle", { before: beforeWords ?? "" })}>{t("columns.moved")}</span>, sortable: true, align: "right", className: "whitespace-nowrap", cell: (row) => <Change by={row.line.errorsBefore === null ? null : row.line.now.errors - row.line.errorsBefore} isNew={row.line.errorsBefore === 0 && row.line.now.errors > 0} fewerIsBetter format={formatNumber} /> },
          { key: "mostly", header: tc("columns.mostlyOn"), className: "whitespace-nowrap", cell: (row) => (row.mostly ? quiet(where(row.mostly)) : <NoFigure />) },
          { key: "watch", header: "", align: "right", cell: (row) => (row.recording ? <WatchLink href={row.recording} /> : <NoFigure />) },
        ]}
      />
    </>
  );
}
