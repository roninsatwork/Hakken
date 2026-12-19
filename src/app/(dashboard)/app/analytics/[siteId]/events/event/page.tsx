"use client";

import { analyticsLine, inSentence, partOf, useAnalyticsUpdates } from "../../../_components/analyticsUpdates";
import { useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { MousePointerClick } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { OTHER_ROWS } from "@/convex/utils/analyticsSharedLists";
import { eventEyeData } from "@/convex/utils/sees/eyeData/googleAnalyticsConversions";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { Notice } from "@/src/ui/components/screens/Notice";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { TableBar, type TableNoun } from "@/src/ui/components/screens/TableBar";
import { CUT_COLUMN, ExternalUrlCell } from "../../../../sites/_components/SiteCells";
import { ListDownload } from "../../../../sites/_components/SiteDownloads";
import { SiteViewSwitch } from "../../../../sites/_components/SiteViewSwitch";
import { formatNumber } from "../../../../sites/_components/siteFormat";
import { useSitePager } from "../../../../sites/_components/useSitePagedTable";
import { useSiteParam, useSiteSearch } from "../../../../sites/_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../../../sites/_components/useSiteSort";
import { AnalyticsGate } from "../../../_components/AnalyticsNotices";
import { AnalyticsSees } from "../../../_components/AnalyticsSees";
import { ChangeCell, PageLink } from "../../../_components/AnalyticsCells";
import { ChannelsChart, TopBars } from "../../../_components/AnalyticsChart";
import { ConversionScreen } from "../../../_components/ConversionScreen";
import { BeforeLine } from "../../../_components/AnalyticsFigures";
import {} from "../../../_components/AnalyticsListScreen";
import { formatPercent, pathOf } from "../../../_components/analyticsFormat";
import { useEventName } from "../../../_components/useEventName";
import { useEventNoteFor } from "../../../_components/useEventNote";
import { useBackTo } from "../../../_components/useBackTo";
import { useAnalyticsArgs, useAnalyticsHref, useAnalyticsSiteId, useAnalyticsStatus, useDevice, usePageHref, usePeriod, type AnalyticsStatus, periodWord } from "../../../_components/useAnalytics";

type Answer = NonNullable<FunctionReturnType<typeof api.googleAnalyticsEventReads.analyticsEvent>>;
/** A row of what it was about, or of its pages: a page carries its title. */
type AboutRow = Answer["pages"][number];
type Detail = NonNullable<Answer["detail"]>;
type Showing = Detail | "pages";

/** The bars' ten biggest, as drawn. */
const BARS = 10;

/** What each list counts, for its table's count. */
const NOUNS: Record<Showing, TableNoun> = { linkUrl: "links", fileName: "files", searchTerm: "searches", percentScrolled: "depths", videoTitle: "videos", pages: "pages" };

const SORTS: SiteSortColumns<AboutRow, "name" | "times" | "people" | "change"> = {
  name: { value: (row) => row.label, first: "asc" },
  times: { value: (row) => row.times, first: "desc" },
  people: { value: (row) => row.people, first: "desc" },
  change: { value: (row) => row.change, first: "desc" },
};
const nameOfRow = (row: AboutRow) => row.label;
/** Its pages sort by their addresses since 16 December 2026, as every screen names a page. */
const PAGE_SORTS: typeof SORTS = { ...SORTS, name: { value: (row) => pathOf(row.label), first: "asc" } };
const pageNameOfRow = (row: AboutRow) => pathOf(row.label);

/**
 * An event's own screen (GA30; §18.2 board 23): What Hakken sees, its times,
 * people and visits with one against the span before and the website's, its
 * times a day, and what it was about — the links clicked, the files, the
 * words searched, how far people scrolled, the videos — as bars and a table
 * switching to the pages it happened on. What it was about and its pages are
 * asked of Google when the screen opens and held until the next collection.
 */
export default function AnalyticsEventScreen() {
  const status = useAnalyticsStatus();
  const siteId = useAnalyticsSiteId();
  return status ? (
    <AnalyticsGate status={status} siteId={siteId}>
      <EventRoute status={status} />
    </AnalyticsGate>
  ) : null;
}

/**
 * An event that counts as a conversion opens the conversion's own screen
 * (board "Conversion" of the Conversions canvas, 2026-10-30); every other
 * event keeps this screen. Decided once the event is read; the event's own
 * read is shared, so the screen below asks nothing twice.
 */
function EventRoute({ status }: { status: AnalyticsStatus }) {
  const args = useAnalyticsArgs();
  const event = useSearchParams().get("key") ?? "";
  const answer = useQuery(api.googleAnalyticsEventReads.analyticsEvent, event ? { ...args, event } : "skip");
  if (answer?.counted) return <ConversionScreen status={status} event={event} answer={answer} />;
  return <EventBody status={status} />;
}

function EventBody({ status }: { status: AnalyticsStatus }) {
  const t = useTranslations("googleAnalytics.eventScreen");
  const tl = useTranslations("googleAnalytics.eventList");
  const tf = useTranslations("googleAnalytics.filters");
  const args = useAnalyticsArgs();
  const [period] = usePeriod();
  const [device] = useDevice();
  const hrefFor = useAnalyticsHref(args.siteId);
  const backTo = useBackTo(args.siteId, { label: t("back"), href: hrefFor("conversions") });
  const pageHref = usePageHref();
  const nameOf = useEventName();
  const event = useSearchParams().get("key") ?? "";
  const answer = useQuery(api.googleAnalyticsEventReads.analyticsEvent, event ? { ...args, event } : "skip");
  const detail = answer?.detail ?? null;
  // Opened on what it was about, when Google records that for the event; else, and when switched, its pages.
  const [chosen, setChosen] = useSiteParam<"about" | "pages">("show", "about", ["about", "pages"]);
  const showing: Showing = detail && chosen === "about" ? detail : "pages";
  const updatesOf = useAnalyticsUpdates();
  const [search, setSearch, term] = useSiteSearch();
  const currency = status.connection?.currency ?? null;
  const note = useEventNoteFor(status, event);
  // The rest past its 20 biggest is one row (ga-stored-figures-plan.md SF14).
  // A page by its address since 16 December 2026, as every screen names a page; a search still finds it by its title.
  const labelOf = (row: AboutRow) => (row.key === OTHER_ROWS ? t("theRest") : showing === "percentScrolled" ? t("scrolled", { percent: row.label }) : showing === "pages" ? pathOf(row.label) : row.label);
  const rows: AboutRow[] | undefined = answer ? (showing === "pages" ? answer.pages : answer.about) : undefined;
  const matches = wordStartMatcher(term.toLowerCase());
  const matching = rows?.filter((row) => !matches || matches(labelOf(row), row.label, row.title));
  const { rows: sorted, tableSort } = useSiteSortedList(matching, showing === "pages" ? PAGE_SORTS : SORTS, { opening: "times", name: showing === "pages" ? pageNameOfRow : nameOfRow });
  const pager = useSitePager(sorted, { isLoading: rows === undefined });
  const periodName = tf(`periods.${periodWord(period)}`);
  const bar = [periodName, tf(`devices.${device}`).toLowerCase()].join(" · ");
  const name = nameOf(event);
  const what = t.has(`what.${event}`) ? t(`what.${event}`, { host: status.host }) : null;
  const figures = answer?.figures ?? null;
  // The bars stay on what it was about, as drawn, whichever list the table shows.
  const opening: Showing = detail ?? "pages";

  return (
    <div className="flex flex-col gap-9">
      <DetailHeader
        // Back to where it was opened from, Connection's list of events included; else Conversions, which lists every
        // event (ga-conversions-visitors-plan.md CV1).
        back={backTo}
        icon={<MousePointerClick className="h-5 w-5 text-brand" />}
        title={event ? name : "…"}
        description={what ? t("descriptionWhat", { google: event, what }) : t("description", { google: event })}
        pills={answer?.counted ? <StatusLabel tone="success">{t("countsAsConversion")}</StatusLabel> : undefined}
      />
      <AnalyticsSees screen="event" seen={answer?.seen} currency={currency} data={eventEyeData(answer)} />
      {/* What's worth knowing about the event, from Connection's table (Seven tables made lean, 17 December 2026). */}
      {note ? <Notice>{note}</Notice> : null}

      {figures ? (
        <FigureRow columns={4}>
          <Figure label={t("times")} value={formatNumber(figures.times)} detail={<BeforeLine now={figures.times} before={figures.timesBefore} />} />
          <Figure label={t("people")} value={formatNumber(figures.people)} detail={<span className="text-secondary">{figures.peopleShare === null ? "–" : t("peopleShare", { rate: formatPercent(figures.peopleShare) })}</span>} />
          <Figure label={t("visits")} value={formatNumber(figures.visits)} detail={<span className="text-secondary">{figures.visitsShare === null ? "–" : t("visitsShare", { rate: formatPercent(figures.visitsShare) })}</span>} />
          {/* People, not visits: Google cannot join an event to conversions in the same visit (Anthony, 2026-10-11). */}
          <Figure
            label={t("afterShort")} about={t("after")}
            value={answer?.after ? formatNumber(answer.after.converted) : "–"}
            detail={(
              <span className="text-secondary">
                {!answer?.counting ? t("afterNothingCounts") : answer.after ? t("afterOf", { did: answer.after.did }) : answer.afterLive ? t("collecting") : t("afterUnknown")}
              </span>
            )}
          />
        </FigureRow>
      ) : null}

      <ChannelsChart
        channels={[t("times")]}
        rest={false}
        points={(answer?.points ?? []).map((point) => ({ day: point.day, lastDay: point.lastDay, visits: [point.times] }))}
        host={status.host}
        from={null}
        to={null}
        exportName={`google-analytics-event-${event}`}
        updates={updatesOf({ lines: { of: "event", eventName: event }, drawn: [analyticsLine({ key: "times", noun: inSentence(t("times")), count: partOf(0, "times") })] })}
        title={{ ...t.raw("chartTitle") as { day: string; week: string; month: string }, hint: t("chartHint", { period: periodName }) }}
      />
      <TopBars
        title={t(`about.${opening}`)}
        hint={t("barsHint", { period: periodName })}
        rows={answer && !answer.live ? (opening === "pages" ? answer.pages : answer.about).slice(0, BARS).map((row) => ({
          label: row.key === OTHER_ROWS ? t("theRest") : opening === "percentScrolled" ? t("scrolled", { percent: row.label }) : opening === "pages" ? pathOf(row.label) : row.label,
          value: row.times,
        })) : undefined}
        measure={tl("times")}
        exportName={`google-analytics-event-${event}-bars`}
        host={status.host}
        from={null}
        to={null}
      />

      <DataTable
        rows={pager.pageRows}
        rowKey={(row) => row.key}
        search={{ value: search, onChange: setSearch, placeholder: t(`find.${showing}`) }}
        filters={detail ? (
          <SiteViewSwitch
            label={t("showing")}
            options={[{ value: detail, label: t(`about.${detail}`) }, { value: "pages", label: t("about.pages") }]}
            value={showing}
            onChange={(next) => setChosen(next === "pages" ? "pages" : "about")}
          />
        ) : undefined}
        cardHeader={
          <TableBar
            footer={pager.footer}
            noun={NOUNS[showing]}
            actions={sorted ? (
              <ListDownload
                label={t("download")}
                fileName={`${status.host}-google-analytics-${event}-${showing}`}
                rows={sorted}
                columns={[
                  { header: t(`column.${showing}`), value: (row) => labelOf(row) },
                  ...(showing === "pages" ? [{ header: t("column.pages"), value: (row: AboutRow) => (row.key === OTHER_ROWS ? "" : row.label) }] : []),
                  { header: tl("columns.times"), value: (row) => row.times },
                  { header: tl("columns.people"), value: (row) => row.people },
                  { header: tl("csv.change"), value: (row) => (row.change === null ? null : Math.round(row.change * 1000) / 10) },
                ]}
              />
            ) : undefined}
          >
            <span className="text-[12px] text-secondary">{answer?.live ? t("collecting") : bar}</span>
          </TableBar>
        }
        sort={tableSort}
        empty={{ icon: <MousePointerClick className="h-8 w-8 text-muted/30" />, label: answer?.live ? t("collecting") : term ? t("noMatch") : t("empty") }}
        footer={pager.footer}
        columns={[
          {
            key: "name",
            header: t(`column.${showing}`),
            sortable: true,
            className: CUT_COLUMN.first,
            cell: (row) => row.key === OTHER_ROWS
              ? <span className="block truncate text-[13px] text-secondary">{t("theRest")}</span>
              : showing === "pages"
              ? <PageLink address={row.label} href={row.key.startsWith("~") ? pageHref(row.key) : null} title={row.title} />
              : showing === "linkUrl" && /^https?:\/\//.test(row.key)
                // The page a link went to, by its address on its own website ("example.com/page/"), as every screen names a page since 16 December 2026.
                ? <ExternalUrlCell url={row.key} label={row.label} cut />
                : <span className="block truncate text-[13px] text-foreground" title={labelOf(row)}>{labelOf(row)}</span>,
          },
          { key: "times", header: tl("columns.times"), align: "right", sortable: true, cell: (row) => <span className="font-mono text-[12px] text-foreground">{formatNumber(row.times)}</span> },
          { key: "people", header: tl("columns.people"), align: "right", sortable: true, cell: (row) => <span className="font-mono text-[12px] text-secondary">{formatNumber(row.people)}</span> },
          { key: "change", header: <span title={tl("columns.changeTitle")}>{tl("columns.change")}</span>, align: "right", sortable: true, cell: (row) => <ChangeCell change={row.change} /> },
        ]}
      />
    </div>
  );
}
