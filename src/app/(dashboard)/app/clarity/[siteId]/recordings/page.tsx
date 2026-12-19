"use client";

import { useQuery } from "convex/react";
import { useLocale, useTranslations } from "next-intl";
import { PlayCircle } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { CHART_SERIES_AMBER, CHART_SERIES_BLUE, CHART_SERIES_ORANGE, CHART_SERIES_ROSE, CHART_SERIES_TEAL, CHART_SERIES_VIOLET } from "@/src/ui/components/charts/chartPalette";
import { BarsCard } from "@/src/ui/components/screens/BarsCard";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { NoFigure } from "@/src/ui/components/screens/NoFigure";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { Select } from "@/src/ui/components/screens/Select";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { CUT_COLUMN, PageLinkCell } from "../../../sites/_components/SiteCells";
import { ListDownload } from "../../../sites/_components/SiteDownloads";
import { datedRow } from "../../../sites/_components/datedRows";
import { toCsv } from "../../../sites/_components/siteFormat";
import { useSitePager } from "../../../sites/_components/useSitePagedTable";
import { useSiteParam, useSiteSearch } from "../../../sites/_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../../sites/_components/useSiteSort";
import { WatchLink, duration, formatWhen, mono, quiet, useSourceName } from "../../_components/ClarityParts";
import { useRecordingWords, type ClarityRecordingRow } from "../../_components/RecordingsList";
import { useClarityPageHref, useClaritySiteId, useClarityStatus } from "../../_components/useClarity";

const KINDS = ["ERRORS", "ERROR_CLICKS", "RAGE", "DEAD", "QUICK_BACK", "LONGEST"] as const;
/** Each kind's colour on the bars, the longest visits in blue as on the board. */
const KIND_COLOURS: Readonly<Record<(typeof KINDS)[number], string>> = { ERRORS: CHART_SERIES_ROSE, ERROR_CLICKS: CHART_SERIES_AMBER, RAGE: CHART_SERIES_TEAL, DEAD: CHART_SERIES_VIOLET, QUICK_BACK: CHART_SERIES_ORANGE, LONGEST: CHART_SERIES_BLUE };
type Sort = "when" | "page" | "length";
const SORTS: SiteSortColumns<ClarityRecordingRow, Sort> = {
  when: { value: (row) => row.startedAt, first: "desc" },
  page: { value: (row) => row.page, first: "asc" },
  length: { value: (row) => row.activeSeconds, first: "desc" },
};
const nameOf = (row: ClarityRecordingRow) => row.link;

/**
 * Recordings worth watching, Way 1 of "Microsoft Clarity, redrawn" with Way 3's chart (docs/plans/active/clarity-picks-build-plan-2026-11-23.md;
 * Anthony, 23 November 2026, "move this to way 1 recordings" and "i would prefer this to be a drop down to be consistent with
 * the other screens"): the recordings each day, stacked by what each shows, then the lean table with the "What it shows"
 * menu. Every recording Clarity still keeps, whatever the date menu says, which this screen does not draw (item 11.6).
 */
export default function ClarityRecordingsPage() {
  const t = useTranslations("clarity.recordings");
  const tc = useTranslations("clarity.common");
  const siteId = useClaritySiteId();
  const status = useClarityStatus();
  const pageHref = useClarityPageHref();
  const words = useRecordingWords();
  const sourceName = useSourceName();
  const locale = useLocale();
  const data = useQuery(api.clarityScreens.clarityRecordingsList, { siteId });
  const [search, setSearch, settled] = useSiteSearch();
  const [kind, setKind] = useSiteParam<(typeof KINDS)[number] | "">("kind", "", ["", ...KINDS]);
  const matches = settled ? wordStartMatcher(settled.toLowerCase()) : null;
  const listed = data?.recordings.filter((row) => (!matches || matches(row.page)) && (!kind || row.kind === kind));
  const { rows, tableSort } = useSiteSortedList(listed, SORTS, { opening: "when", name: nameOf });
  const pager = useSitePager(rows, { isLoading: data === undefined });
  const counts = new Map(KINDS.map((one) => [one, data?.recordings.filter((row) => row.kind === one).length ?? 0]));
  const shownKinds = KINDS.filter((one) => (counts.get(one) ?? 0) > 0);
  // Each day's recordings by what they show, in London's days, the oldest first.
  const dayOf = (at: number) => new Date(at).toLocaleDateString("en-CA", { timeZone: "Europe/London" });
  const byDay = new Map<string, Record<string, number>>();
  for (const row of data?.recordings ?? []) {
    if (row.startedAt <= 0) continue;
    const day = dayOf(row.startedAt);
    const held = byDay.get(day) ?? {};
    held[row.kind] = (held[row.kind] ?? 0) + 1;
    byDay.set(day, held);
  }
  const dayRows = [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([day, held]) => datedRow(
    { day },
    Object.fromEntries(shownKinds.map((one) => [one, held[one] ?? 0])),
    new Date(`${day}T12:00:00Z`).toLocaleDateString(locale, { day: "numeric", month: "short", timeZone: "UTC" }),
  ));

  return (
    <>
      <PageHeader icon={<PlayCircle className="h-5 w-5 text-brand" />} title={t("title")} description={t("descriptionPlain")} />
      <BarsCard
        title={t("chart.title")}
        hint={t("chart.hint")}
        exportName={`${status?.host ?? "site"}-clarity-recordings-each-day`}
        csv={() => toCsv([tc("day"), ...shownKinds.map((one) => t(`kindsPlain.${one}`))], dayRows.map((row) => [row.label, ...shownKinds.map((one) => Number((row as Record<string, unknown>)[one] ?? 0))]))}
        host={status?.host ?? ""}
        // A few recordings picked each day, never all of them: how many were picked says nothing about an update.
        updates={{ source: "noDays", lines: [] }}
        waiting={data === undefined ? undefined : null}
        controls={[]}
        rows={dayRows}
        series={shownKinds.map((one) => ({ key: one, name: t(`kindsPlain.${one}`), colour: KIND_COLOURS[one] }))}
        figure={t("chart.figure")}
        stacked
        upright
        labels={() => null}
        anything={dayRows.length > 0}
        empty={t("empty")}
      />
      <DataTable
        rows={pager.pageRows}
        rowKey={(row) => row.link}
        search={{ value: search, onChange: setSearch, placeholder: t("search") }}
        filters={
          <Select chip={{ label: t("kindFilter"), choice: kind ? t(`kindsPlain.${kind}`) : null }} value={kind} onChange={(next) => setKind(next as (typeof KINDS)[number] | "")} aria-label={t("kindFilter")}>
            <option value="">{t("everyKind")}</option>
            {KINDS.map((one) => <option key={one} value={one}>{t("kindCount", { kind: t(`kindsPlain.${one}`), count: counts.get(one) ?? 0 })}</option>)}
          </Select>
        }
        cardHeader={
          <TableBar
            footer={pager.footer}
            noun="recordings"
            actions={
              <ListDownload
                label={tc("downloadCsv")}
                fileName={`${status?.host ?? "site"}-clarity-recordings`}
                rows={rows}
                columns={[
                  { header: tc("columns.recording"), value: (row) => words(row) },
                  { header: tc("columns.page"), value: (row) => row.page },
                  { header: tc("columns.from"), value: (row) => sourceName(row.referrer ?? "") },
                  { header: tc("columns.when"), value: (row) => new Date(row.startedAt).toISOString() },
                  { header: tc("columns.activeSeconds"), value: (row) => row.activeSeconds },
                  { header: tc("columns.pages"), value: (row) => row.pages },
                  { header: tc("columns.clicks"), value: (row) => row.clicks },
                  { header: tc("columns.link"), value: (row) => row.link },
                ]}
              />
            }
          >
            <span className="text-[12px] text-secondary">{t("tableNote")}</span>
          </TableBar>
        }
        empty={{ icon: <PlayCircle className="h-8 w-8 text-muted/30" />, label: settled || kind ? t("noMatch") : t("empty") }}
        footer={pager.footer}
        sort={tableSort}
        columns={[
          { key: "page", header: tc("columns.page"), sortable: true, className: `${CUT_COLUMN.first} min-w-[160px]`, cell: (row) => <PageLinkCell href={pageHref(row.page)} page={row.page} title={row.title} /> },
          { key: "what", header: tc("columns.recording"), className: "whitespace-nowrap", cell: (row) => <span className="whitespace-nowrap text-[13px] text-secondary" title={words(row)}>{t(`kindOne.${row.kind}`)}</span> },
          { key: "from", header: tc("columns.from"), className: "whitespace-nowrap", cell: (row) => quiet(sourceName(row.referrer ?? "")) },
          { key: "when", header: tc("columns.when"), sortable: true, align: "right", className: "whitespace-nowrap", cell: (row) => (row.startedAt > 0 ? mono(formatWhen(row.startedAt), "text-secondary") : <NoFigure />) },
          { key: "length", header: tc("columns.length"), sortable: true, align: "right", cell: (row) => mono(duration(row.activeSeconds), "text-secondary") },
          { key: "watch", header: "", align: "right", cell: (row) => <WatchLink href={row.link} /> },
        ]}
      />
    </>
  );
}
