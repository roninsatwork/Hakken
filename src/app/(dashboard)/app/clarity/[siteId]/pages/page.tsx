"use client";

import { together, updatesFrom, type UpdateLine } from "@/src/ui/components/charts/ChartUpdates";
import { readLine } from "../../_components/ClarityScrollDays";
import { useMemo, useState } from "react";
import { useConvex, useQuery } from "convex/react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { FileText } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { CHART_TICKED_SERIES } from "@/src/ui/components/charts/chartPalette";
import { Change } from "@/src/ui/components/screens/Change";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { DaysChart, type DaysLine } from "@/src/ui/components/screens/DaysChart";
import { DownloadButton, saveTextFile } from "@/src/ui/components/screens/DownloadButton";
import { HakkenSees } from "@/src/ui/components/screens/HakkenSees";
import { Notice } from "@/src/ui/components/screens/Notice";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { Select } from "@/src/ui/components/screens/Select";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TickActions, TickCount, tickColumn } from "@/src/ui/components/screens/TableTicks";
import { CUT_COLUMN, PageLinkCell } from "../../../sites/_components/SiteCells";
import { usePageKinds } from "../../../_components/usePageKinds";
import { useTickedRows } from "../../../_components/useTickedRows";
import { formatNumber, toCsv } from "../../../sites/_components/siteFormat";
import { useSiteListPage } from "../../../sites/_components/useSitePagedTable";
import { useSiteParam, useSiteSearch } from "../../../sites/_components/useSiteParam";
import { useSiteSort } from "../../../sites/_components/useSiteSort";
import { Judged, mono, percent, useClaritySeesWords, useDeviceName, usePeriodWords, useWaitingWords, useClaritySpanWords } from "../../_components/ClarityParts";
import { pagesSees } from "@/convex/utils/sees/eyeData/clarity";
import { pageLinks } from "../../_components/claritySees";
import { useClarityArgs, useClarityDevice, useClarityPageHref, useClaritySiteId, useClarityStatus, useClarityChosen } from "../../_components/useClarity";

type Sort = "page" | "visits" | "moved" | "scroll" | "quickBack" | "errors";
const FIRSTS: Readonly<Record<Sort, "asc" | "desc">> = { page: "asc", visits: "desc", moved: "desc", scroll: "asc", quickBack: "desc", errors: "desc" };
const SCROLLED = ["", "LOW"] as const;
type Shown = "read" | "visits";

/**
 * Clarity's Pages, Way 3 of "Microsoft Clarity, redrawn" (docs/plans/active/clarity-picks-build-plan-2026-11-23.md;
 * Anthony, 23 November 2026, "i think way 3"): how far down people read each ticked page, day by day, the three busiest
 * ticked to start and up to five, as Search Console's Pages draws its ticked lines. Then every page in the lean table:
 * its tick, its visits and their move, how far down people read it, how many left in seconds and how many it broke for.
 * A row opens the page's own screen. Sorted by its headings over the whole list on the server.
 */
export default function ClarityPagesPage() {
  const t = useTranslations("clarity.pages");
  const tc = useTranslations("clarity.common");
  const tu = useTranslations("sites.googleUpdates");
  const router = useRouter();
  const convex = useConvex();
  const siteId = useClaritySiteId();
  const status = useClarityStatus();
  const args = useClarityArgs();
  const device = useClarityDevice();
  const deviceName = useDeviceName();
  const pageHref = useClarityPageHref();
  const periodWords = usePeriodWords();
  const waitingWords = useWaitingWords();
  const spanWords = useClaritySpanWords();
  const kinds = usePageKinds(siteId);
  const [search, setSearch, settled] = useSiteSearch();
  const [group, setGroup] = useSiteParam<string>("group", "");
  const [scrolled, setScrolled] = useSiteParam<(typeof SCROLLED)[number]>("scrolled", "", SCROLLED);
  const [shown, setShown] = useState<Shown>("read");
  const order = useSiteSort(FIRSTS, "visits");
  const filters = { ...args, ...(settled ? { q: settled } : {}), ...(group ? { group } : {}), ...(scrolled ? { scrolled } : {}), sort: order.key, direction: order.direction };
  const list = useSiteListPage(api.clarityScreens.clarityPagesList, status?.connection?.newestDay ? filters : "skip");
  const answer = list.result;
  const ticks = useTickedRows(t("chart.limit"), answer ? answer.busiest.slice(0, 3).map((line) => line.page) : null);
  const days = useQuery(api.clarityScreens.clarityPagesDays, status?.connection?.newestDay && ticks.keys.length > 0 ? { ...args, pages: [...ticks.keys] } : "skip");
  const { run, isBusy } = useAdminAction({ scope: "clarity-pages-download" });
  const chosen = useClarityChosen();
  const span = periodWords(answer?.period, chosen, "pages");
  const waiting = waitingWords(answer?.period, chosen);
  // What the eye reads: the table's page, the busiest and the summary over every page, in the screen's words.
  const seesWords = useClaritySeesWords(chosen, kinds);
  const locale = useLocale();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const seen = useMemo(() => (answer ? pagesSees(answer, seesWords) : undefined), [answer, chosen, kinds.choices, status?.host, locale]);

  const says = !answer
    ? [t("sees.loading")]
    : answer.count === 0
      ? [t("sees.none")]
      : [
        t("sees.count", { count: answer.count, span }),
        answer.low > 0 ? t("sees.lowPlain", { count: answer.low, pages: answer.lowest.join(", ") }) : t("sees.noneLowPlain"),
        ...(answer.furthest ? [t("sees.furthestPlain", { page: answer.furthest.page, scroll: percent(answer.furthest.now.scroll) })] : []),
      ];
  const worst = answer?.worst ?? null;
  const steps = worst ? [{ words: t("do.startWithPlain", { page: worst.page, scroll: percent(worst.now.scroll) }), link: t("do.seePage"), href: pageHref(worst.page) }] : [];

  const lines: DaysLine[] = (days?.rows ?? []).map((row, at) => ({
    key: row.page,
    name: row.page,
    colour: CHART_TICKED_SERIES[at % CHART_TICKED_SERIES.length],
    gaps: true,
    points: row.days.filter((day) => shown === "visits" || day.scroll !== null).map((day) => ({ day: day.day, value: shown === "visits" ? day.visits : day.scroll ?? 0 })),
  }));
  const ticked = ticks.keys.length;
  const updateLines = lines.map((line, at): UpdateLine => (shown === "visits"
    ? { key: line.key, noun: line.name, moves: "count", count: (parts) => parts[`${at}:visits`] ?? 0, say: formatNumber }
    : readLine(String(at), line.name)));
  return (
    <>
      <PageHeader icon={<FileText className="h-5 w-5 text-brand" />} title={t("title")} description={t("descriptionTicks")} />
      {waiting ? <Notice>{waiting}</Notice> : null}
      <HakkenSees says={says} steps={steps} page={{ screen: "clarity.pages", siteId, data: seen, links: pageLinks([answer?.summary.scrollFell[0]?.page, answer?.summary.scrollRose[0]?.page, answer?.worst?.page], pageHref) }} />
      <DaysChart
        title={shown === "visits" ? t("chart.visitsTitle") : tc("readEachDay")}
        hint={ticked === 0 ? t("chart.nothingTicked", { most: ticks.most }) : t("chart.hintTicked", { count: ticked, when: span })}
        exportName={`${status?.host ?? "site"}-clarity-ticked-pages`}
        updates={{
          source: updatesFrom(api.clarityUpdateChanges.clarityUpdates, { siteId: args.siteId, pages: lines.map((line) => line.key), ...(args.device ? { device: args.device } : {}) }),
          lines: updateLines,
          ...(updateLines.length > 1 ? { together: together(updateLines, tu("together")) } : {}),
        }}
        csvDay={tc("day")}
        host={status?.host ?? ""}
        step={days?.step ?? "day"}
        waiting={ticked === 0 ? null : days === undefined ? undefined : null}
        controls={[{ kind: "select", key: "show", label: tc("show"), value: shown, options: [{ value: "read", label: tc("read") }, { value: "visits", label: tc("visits") }], onChange: (next) => setShown(next as Shown) }]}
        nothingTicked={ticked === 0 ? t("chart.nothingTicked", { most: ticks.most }) : null}
        lines={lines}
        figure={shown === "visits" ? tc("visits") : tc("read")}
        format={shown === "visits" ? formatNumber : (value) => `${Math.round(value)}%`}
        empty={t("chart.empty")}
        height={300}
      />
      <DataTable
        rows={list.pageRows}
        rowKey={(row) => row.page}
        search={{ value: search, onChange: setSearch, placeholder: t("searchPages") }}
        filters={
          <>
            <Select chip={{ label: t("kindFilter"), choice: group ? kinds.label(group) : null }} value={group} onChange={setGroup} aria-label={t("kindFilter")}>
              <option value="">{t("everyKind")}</option>
              {kinds.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </Select>
            <Select chip={{ label: t("howFarFilter"), choice: scrolled ? t("scrolledLow") : null }} value={scrolled} onChange={(next) => setScrolled(next as (typeof SCROLLED)[number])} aria-label={t("howFarFilter")}>
              <option value="">{t("scrolledAny")}</option>
              <option value="LOW">{t("scrolledLow")}</option>
            </Select>
          </>
        }
        cardHeader={
          <TableBar
            footer={list.footer}
            noun="pages"
            actions={
              <>
                <TickActions ticks={ticks} rows={list.pageRows ?? []} rowKey={(row) => row.page} />
                <DownloadButton
                  label={tc("downloadCsv")}
                  busyLabel={tc("downloading")}
                  busy={isBusy()}
                  onClick={async () => {
                    const outcome = await run(() => convex.query(api.clarityScreens.clarityPagesAll, filters), { fallbackMessage: tc("downloadFailed") });
                    if (!outcome.ok) return;
                    const headers = [tc("columns.page"), tc("columns.group"), tc("visits"), t("columns.visitsBefore"), tc("read"), tc("left"), tc("broke")];
                    const rows = outcome.data.rows.map((line) => [line.page, line.kindName ?? kinds.label(line.kind), line.now.visits, line.visitsBefore, line.now.scroll, line.now.quickBack, line.now.errors]);
                    saveTextFile(toCsv(headers, rows), `${status?.host ?? "site"}-clarity-pages.csv`);
                  }}
                />
              </>
            }
          >
            <TickCount ticks={ticks} />
          </TableBar>
        }
        empty={{ icon: <FileText className="h-8 w-8 text-muted/30" />, label: settled || group || scrolled ? t("noMatch") : device ? t("emptyDevice", { device: deviceName(device).toLowerCase(), span }) : t("empty") }}
        footer={list.footer}
        sort={order.tableSort}
        onRowClick={(row) => router.push(pageHref(row.page))}
        columns={[
          tickColumn<NonNullable<typeof list.pageRows>[number]>(ticks, { rowKey: (row) => row.page, label: (row) => t("chart.tickLabel", { name: row.page }), heading: t("chart.tickHeading") }),
          { key: "page", header: tc("columns.page"), sortable: true, className: `${CUT_COLUMN.first} min-w-[160px]`, cell: (row) => <PageLinkCell href={pageHref(row.page)} page={row.page} title={row.title} /> },
          { key: "visits", header: tc("visits"), sortable: true, align: "right", cell: (row) => mono(formatNumber(row.now.visits)) },
          { key: "moved", header: <span title={t("columns.movedTitle", { before: spanWords(answer?.period.before) ?? "" })}>{t("columns.moved")}</span>, sortable: true, align: "right", className: "whitespace-nowrap", cell: (row) => <Change by={answer?.period.before ? row.now.visits - row.visitsBefore : null} isNew={Boolean(answer?.period.before) && row.visitsBefore === 0 && row.now.visits > 0} format={formatNumber} /> },
          { key: "scroll", header: <span title={tc("read")}>{t("columns.howFar")}</span>, sortable: true, align: "right", className: "whitespace-nowrap", cell: (row) => <Judged text={percent(row.now.scroll)} visits={row.now.visits} /> },
          { key: "quickBack", header: <span title={tc("left")}>{t("columns.leftFast")}</span>, sortable: true, align: "right", className: "whitespace-nowrap", cell: (row) => mono(formatNumber(row.now.quickBack), "text-secondary") },
          { key: "errors", header: <span title={tc("broke")}>{t("columns.errors")}</span>, sortable: true, align: "right", className: "whitespace-nowrap", cell: (row) => mono(formatNumber(row.now.errors), "text-secondary") },
        ]}
      />
    </>
  );
}
