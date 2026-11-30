"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { FileText } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { Notice } from "@/src/ui/components/screens/Notice";
import { SettingsCard } from "@/src/ui/components/screens/SettingsCard";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { Change } from "@/src/ui/components/screens/Change";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { CUT_COLUMN, ExternalUrlCell, PageTypeLabel, RecordLinkCell } from "../../../../_components/SiteCells";
import { SiteChartCard } from "../../../../_components/SiteChartCard";
import { SITE_SERIES_COLOURS, SiteLineChart, type SiteSeries } from "../../../../_components/SiteCharts";
import { useSiteRange } from "../../../../_components/SiteDateRange";
import { SiteFacts, type SiteFact } from "../../../../_components/SiteRecordParts";
import { datedRow } from "../../../../_components/datedRows";
import { formatDayInWords, formatMonthInWords, formatNumber, toCsv } from "../../../../_components/siteFormat";
import { useRecordBack, useRecordKey, useSiteRecordHref } from "../../../../_components/siteRecordLinks";
import { sharedSiteQuery } from "../../../../_components/useSiteParam";
import { useSearchParams } from "next/navigation";
import { useSite, useSiteId } from "../../../../_components/useSite";
import { pageRecordSees } from "@/convex/utils/sees/organic";
import { SiteSees } from "../../../../_components/SiteSees";
import { pageSees } from "@/convex/utils/sees/eyeData/visibilityKeywords";
import { useSitePager } from "../../../../_components/useSitePagedTable";
import { useSiteSortedList, type SiteSortColumns } from "../../../../_components/useSiteSort";
import { useSiteSearch } from "../../../../_components/useSiteParam";
import { isPartHeld } from "../../../../_components/SiteCoverage";
import { usePageKinds } from "../../../../../_components/usePageKinds";
import { wordStartMatcher } from "@/convex/utils/wordStarts";

/** One of the page's searches, as `sitePageChecks.pageChecks` gives it for the dates chosen. */
type Search = { keyword: string; position: number | null; before: number | null; volume: number | null; traffic: number | null };

/**
 * The searches table's columns that sort (docs/plans/active/sites-table-sorting-plan.md): the keyword A to Z, the
 * position from the top, the biggest rise, and the most searched and most visits first.
 */
const SEARCH_SORTS: SiteSortColumns<Search, "keyword" | "position" | "change" | "volume" | "traffic"> = {
  keyword: { value: (row) => row.keyword, first: "asc" },
  position: { value: (row) => row.position, first: "asc" },
  change: { value: (row) => (row.position !== null && row.before !== null ? row.before - row.position : null), first: "desc" },
  volume: { value: (row) => row.volume, first: "desc" },
  traffic: { value: (row) => row.traffic, first: "desc" },
};
const keywordOf = (row: Search) => row.keyword;

/** Each tracked website keeps one colour whichever are ticked. Orange is this page's; amber is left out beside it. */
const TRACKED_COLOURS = [SITE_SERIES_COLOURS[1], SITE_SERIES_COLOURS[2], SITE_SERIES_COLOURS[4], SITE_SERIES_COLOURS[6], SITE_SERIES_COLOURS[5]];
const hostKey = (host: string) => `t_${host.replace(/[^a-z0-9]/gi, "")}`;

/** The last day of a month, from any day in it. */
const lastOfMonth = (day: string) => new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)), 0)).toISOString().slice(0, 10);

/**
 * One page's own screen (Organic search › Top pages › a page), as Anthony picked it on 27 November 2026 (Way 3,
 * visibility-top-pages-and-page-detail-plan-2026-11-27.md; "remember to wire up the page to what hakken sees too"):
 * the page's header; the eye; four boxes; its searches on page one beside your tracked websites, a line each behind a
 * tick list; its searches; and About this page. Every figure from a check follows the dates menu. Visits are known for
 * the newest check alone, and the links count only those that still point at the page, each one listed a click away.
 *
 * Opened from Top pages, a keyword's screen or the Site audit, never as a modal, and Back returns to where it was
 * opened from. No worth of the page's visits (Anthony, 2026-11-03, on every guessed money figure: "Yes, all of it").
 */
export default function SitePageRecordPage() {
  const t = useTranslations("sites.pageRecord");
  const tr = useTranslations("sites.record");
  const tk = useTranslations("sites.keywordRecord");
  const tc = useTranslations("sites.audit.checks");
  const router = useRouter();
  const params = useSearchParams();
  const siteId = useSiteId();
  const site = useSite();
  const range = useSiteRange();
  // A list held in part cannot say a page ranks for nothing: only for none of the searches held (§4.F).
  const partHeld = isPartHeld(site?.coverage);
  const back = useRecordBack("page");
  const recordHref = useSiteRecordHref(siteId);
  const asked = useRecordKey("page");
  const pageKinds = usePageKinds(siteId);

  const record = useQuery(api.siteRecords.pageRecord, asked ? { siteId, page: asked } : "skip");
  const checks = useQuery(api.sitePageChecks.pageChecks, asked ? { siteId, page: asked, from: range.from, to: range.to, step: range.step } : "skip");
  const [search, setSearch, settled] = useSiteSearch();
  // Tracked websites left out of the chart; every one is ticked to start.
  const [hidden, setHidden] = useState<string[]>([]);

  const problemLabel = (check: string) => (tc.has(check) ? tc(check) : check.replace(/_/g, " ").replace(/^./, (first) => first.toUpperCase()));
  const tn = useTranslations("sites.seesNames");
  // The eye, and Ask Hakken through it, read what the page shows for the dates chosen, never a guessed money figure.
  const sees = useMemo(
    () => pageSees(record, checks, { thisPage: t("chart.thisPage"), rivals: tn("trackedTypical") }, { from: range.from, to: range.to }),
    [record, checks, t, tn, range.from, range.to],
  );

  const steps = checks?.steps ?? [];
  const first = steps[0] ?? null;
  const last = steps.at(-1) ?? null;
  // The dates chosen, said as the keyword page's chart says them: "in October", else "from 28 May to 27 November".
  const wholeMonth = range.from.endsWith("-01") && range.to === lastOfMonth(range.from);
  const when = wholeMonth
    ? tk("when.inMonth", { month: formatMonthInWords(range.from.slice(0, 7)) })
    : tk("when.fromTo", { from: formatDayInWords(range.from), to: formatDayInWords(range.to) });

  const rows = useMemo(() => {
    const matches = wordStartMatcher(settled.toLowerCase());
    return checks?.searches.filter((row) => row.position !== null && (!matches || matches(row.keyword)));
  }, [checks, settled]);
  const { rows: sorted, tableSort } = useSiteSortedList(rows, SEARCH_SORTS, { opening: "position", name: keywordOf });
  const pager = useSitePager(sorted);

  if (!asked) {
    return <DetailHeader back={back} icon={<FileText className="h-6 w-6 text-brand" />} title={t("missingTitle")} description={t("missingBody")} />;
  }

  const rank = record?.rank ?? null;
  const crawl = record?.crawl ?? null;
  const kind = record?.kind ?? null;
  const address = rank?.url ?? crawl?.url ?? null;
  const visitsDay = checks?.visitsDay ?? null;
  const onlyNewest = rank ? t("figures.onlyNewest", { day: formatDayInWords(rank.day) }) : null;

  /** A box's line under a count: the move since the first check in the dates, in the redone screens' words. */
  const countLine = (now: number, then: number) => {
    if (!first || !last || first.day === last.day) return t("figures.checkedOnce", { day: formatDayInWords(last?.lastDay ?? range.to) });
    const before = formatDayInWords(first.lastDay);
    if (now === then) return t("figures.same", { before });
    return now > then ? t("figures.more", { change: formatNumber(now - then), before }) : t("figures.fewer", { change: formatNumber(then - now), before });
  };
  const placeLine = (now: number | null, then: number | null) => {
    if (!first || !last || first.day === last.day || now === null || then === null) return t("figures.checkedOnce", { day: formatDayInWords(last?.lastDay ?? range.to) });
    const before = formatDayInWords(first.lastDay);
    if (now === then) return t("figures.same", { before });
    return now < then ? t("figures.better", { change: then - now, before }) : t("figures.worse", { change: now - then, before });
  };

  // The tracked websites with a page-one place on these searches, the most first, each keeping its colour.
  const tracked = [...(checks?.tracked ?? [])].sort((left, right) => Math.max(...right.steps.map((step) => step.pageOne)) - Math.max(...left.steps.map((step) => step.pageOne)) || left.host.localeCompare(right.host));
  const drawn = tracked.filter((site) => !hidden.includes(site.host));
  const series: SiteSeries[] = [
    { key: "page", name: t("chart.thisPage"), colour: SITE_SERIES_COLOURS[0] },
    ...drawn.map((site) => ({ key: hostKey(site.host), name: site.host, colour: TRACKED_COLOURS[tracked.indexOf(site) % TRACKED_COLOURS.length], dashed: true })),
  ];
  const chartRows = steps.map((step) => datedRow(step, {
    page: step.pageOne,
    ...Object.fromEntries(drawn.map((site) => [hostKey(site.host), site.steps.find((entry) => entry.day === step.day)?.pageOne ?? null])),
  }));

  const linksHref = `/app/sites/${siteId}/backlinks/all?to=${encodeURIComponent(asked)}`;
  const folderHref = rank ? `/app/sites/${siteId}/keywords/pages${sharedSiteQuery(params) ? `${sharedSiteQuery(params)}&` : "?"}section=${encodeURIComponent(rank.section)}` : "#";
  const andList = (words: string[]) => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} ${t("about.and")} ${words.at(-1)}`);

  const aboutFacts: SiteFact[] = [
    ...(rank ? [
      {
        key: "biggest",
        label: t("about.biggest"),
        value: (
          <span className="flex flex-col items-end">
            <RecordLinkCell href={recordHref({ kind: "keyword", keyword: rank.topKeyword })}>{rank.topKeyword}</RecordLinkCell>
            <span className="text-[11px] text-muted" title={t("about.estimated")}>{t("about.searchesAMonth", { count: formatNumber(rank.topKeywordVolume) })}</span>
          </span>
        ),
      },
      { key: "folder", label: t("about.folder"), value: <RecordLinkCell href={folderHref}>{rank.section}</RecordLinkCell> },
      { key: "strength", label: t("about.strength"), value: rank.pageRank === null ? "–" : t("about.strengthValue", { value: formatNumber(rank.pageRank) }) },
    ] : []),
    {
      key: "audit",
      label: t("about.audit"),
      value: <span className="text-secondary">{!crawl ? t("about.auditNotReached") : crawl.problems.length === 0 ? t("about.auditClear") : andList(crawl.problems.map(problemLabel))}</span>,
    },
    {
      key: "ai",
      label: t("about.ai"),
      value: <span className="text-secondary">{(record?.cited.times ?? 0) > 0 ? t("cited.times", { count: record?.cited.times ?? 0 }) : t("about.aiNone")}</span>,
    },
    ...(rank ? [{ key: "since", label: t("about.since"), value: formatDayInWords(rank.firstSeenDay) }] : []),
    { key: "checks", label: t("about.checks"), value: steps.length === 0 ? t("about.checksNone") : andList(steps.map((step) => formatDayInWords(step.lastDay))) },
  ];

  // Past the 500 searches read, the table and the first box count only those: say so, with the page's own count.
  const listed = checks?.searches.filter((row) => row.position !== null).length ?? 0;
  // Only where the dates end at the newest check, whose count the page's record keeps, and the table lists fewer.
  const cutLine = checks?.cut && rank && checks.visitsDay && listed < rank.keywords ? t("searches.cut", { shown: formatNumber(listed), total: formatNumber(rank.keywords) }) : null;
  const loading = record === undefined || checks === undefined;
  return (
    <div className="flex flex-col gap-6">
      <DetailHeader
        back={back}
        icon={<FileText className="h-6 w-6 text-brand" />}
        title={asked}
        description={t("description", { host: site?.host ?? "" })}
        pills={kind || rank || (record?.cited.times ?? 0) > 0 ? (
          <>
            {kind ? <PageTypeLabel type={kind} kinds={pageKinds} /> : rank ? <PageTypeLabel type={rank.pageType} /> : null}
            {(record?.cited.times ?? 0) > 0 ? <StatusLabel tone="info">{t("citedPill")}</StatusLabel> : null}
          </>
        ) : undefined}
        action={address ? <ExternalUrlCell url={address} label={`${t("openPage")} ↗`} /> : undefined}
      />
      <SiteSees screen="pageRecord" seen={record && pageRecordSees(record, problemLabel)} data={sees} />

      {/* Until the page's checks are in, the boxes, chart and table would read as "not checked". */}
      {loading ? (
        <div className="h-40 animate-pulse rounded-2xl bg-sidebar/30" aria-busy="true" aria-label={tr("loading")} />
      ) : (
        <>
          {!rank ? <Notice>{t(partHeld ? "notInHeld" : "notRanking")}</Notice> : null}

          <FigureRow columns={4}>
            <Figure
              emphasis
              label={t("figures.keywords")}
              value={last ? formatNumber(last.ranking) : "–"}
              detail={<span className="text-muted">{cutLine ?? (last && first ? countLine(last.ranking, first.ranking) : t("figures.notChecked", { when }))}</span>}
            />
            <Figure
              label={t("figures.best")}
              value={last?.best ?? "–"}
              detail={<span className="text-muted">{last ? placeLine(last.best, first?.best ?? null) : t("figures.notChecked", { when })}</span>}
            />
            <Figure
              label={t("figures.traffic")}
              value={visitsDay && rank ? formatNumber(rank.traffic) : "–"}
              detail={<span className="text-muted">{visitsDay ? t("figures.visitsOn", { day: formatDayInWords(visitsDay) }) : onlyNewest ?? "–"}</span>}
            />
            {/* The websites whose links still point at the page, every one listed a click away (back-up-every-stat). */}
            <Figure
              label={t("figures.linking")}
              value={checks.links.preparing ? "–" : formatNumber(checks.links.websites)}
              detail={<span className="text-muted">{checks.links.preparing ? tr("loading") : t("figures.links", { count: checks.links.live })}</span>}
              href={linksHref}
            />
          </FigureRow>

          <SiteChartCard
            title={t("chart.title")}
            hint={t("chart.hint", { when })}
            exportName={`${site?.host ?? "site"}-${asked.replace(/[^a-z0-9]+/gi, "-")}-page-one`}
            csv={() => toCsv(["day", ...series.map((line) => line.name)], chartRows.map((row) => [String(row.day), ...series.map((line) => ((row as Record<string, unknown>)[line.key] as number | null | undefined) ?? "")]))}
            controls={tracked.length > 0 ? (
              <TickSelect
                align="end"
                label={t("chart.tracked")}
                everyWord=""
                choices={tracked.map((entry) => ({ key: entry.host, label: entry.host }))}
                ticked={tracked.map((entry) => entry.host).filter((host) => !hidden.includes(host))}
                onChange={(ticked) => setHidden(tracked.map((entry) => entry.host).filter((host) => !ticked.includes(host)))}
                changed={false}
              />
            ) : undefined}
            enoughData={chartRows.length > 0}
          >
            <SiteLineChart sharedScale={series.length > 1} data={chartRows} series={series} />
          </SiteChartCard>

          <DataTable
            rows={pager.pageRows}
            rowKey={(row) => row.keyword}
            onRowClick={(row) => router.push(recordHref({ kind: "keyword", keyword: row.keyword }))}
            search={{ value: search, onChange: setSearch, placeholder: t("searches.search") }}
            cardHeader={<TableBar
                footer={pager.footer}
                noun="searches"
                title={t("searches.title")}
                description={[
                  last ? t("searches.at", { day: formatDayInWords(last.lastDay) }) : t("searches.nothing"),
                  cutLine,
                ].filter(Boolean).join(" ")}
              />}
            empty={{ icon: <FileText className="h-8 w-8 text-muted/30" />, label: t(partHeld ? "notInHeld" : "notRanking") }}
            footer={pager.footer}
            sort={tableSort}
            columns={[
              {
                key: "keyword",
                header: t("searches.keyword"),
                sortable: true,
                className: CUT_COLUMN.first,
                cell: (row) => <RecordLinkCell cut href={recordHref({ kind: "keyword", keyword: row.keyword })}>{row.keyword}</RecordLinkCell>,
              },
              { key: "position", header: t("searches.position"), align: "right", sortable: true, cell: (row) => <span className="font-mono text-[12px] text-foreground">{row.position}</span> },
              {
                key: "change",
                header: <span title={first && last && first.day !== last.day ? t("searches.changeHover", { day: formatDayInWords(first.lastDay) }) : t("searches.changeHoverPlain")}>{t("searches.change")}</span>,
                align: "right",
                sortable: true,
                cell: (row) => (row.position !== null && row.before !== null && first && last && first.day !== last.day
                  ? <Change by={row.before - row.position} />
                  : <span className="text-[12px] text-muted">–</span>),
              },
              {
                key: "volume",
                header: <span title={t("searches.searchedHover")}>{t("searches.searched")}</span>,
                align: "right",
                sortable: true,
                cell: (row) => <span className="font-mono text-[12px] text-secondary">{formatNumber(row.volume)}</span>,
              },
              {
                key: "traffic",
                header: <span title={t("searches.visitsHover")}>{t("searches.visits")}</span>,
                align: "right",
                sortable: true,
                cell: (row) => (visitsDay
                  ? <span className="font-mono text-[12px] text-foreground">{row.traffic === null ? "–" : row.traffic < 1 ? "<1" : formatNumber(row.traffic)}</span>
                  : <span className="text-[12px] text-muted" title={onlyNewest ?? undefined}>–</span>),
              },
            ]}
          />

          <SettingsCard title={t("about.title")}>
            <SiteFacts facts={aboutFacts} empty={t(partHeld ? "notInHeld" : "notRanking")} />
          </SettingsCard>
        </>
      )}
    </div>
  );
}
