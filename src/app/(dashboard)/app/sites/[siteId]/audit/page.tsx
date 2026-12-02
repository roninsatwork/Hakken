"use client";

import { useCallback, useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { Stethoscope } from "lucide-react";
import { api } from "@/convex/_generated/api";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import type { StatusTone } from "@/src/ui/components/screens/statusTone";
import { CUT_COLUMN, RecordLinkCell } from "../../_components/SiteCells";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { SITE_SERIES_COLOURS } from "@/src/ui/components/charts/SiteCharts";
import { YearBars } from "../../_components/YearBars";
import { lastTwelveMonths } from "../../_components/YearChart";
import { ukDay } from "@/convex/utils/calendarPeriods";
import { formatDay, formatNumber } from "../../_components/siteFormat";
import { useSite, useSiteId } from "../../_components/useSite";
import { auditSees } from "@/convex/utils/sees/site";
import { SiteSees } from "../../_components/SiteSees";
import { auditCheckNameFrom, auditSeen, auditYearLine } from "@/convex/utils/sees/eyeData/visibility";
import { Figure } from "@/src/ui/components/screens/Figure";
import { Notice } from "@/src/ui/components/screens/Notice";
import { useSiteRecordHref } from "../../_components/siteRecordLinks";
import { sharedSiteQuery, useSiteSearch, useSiteTicks } from "../../_components/useSiteParam";
import { useSitePager } from "../../_components/useSitePagedTable";
import { useSiteSortedList, type SiteSortColumns } from "../../_components/useSiteSort";
import { ListDownload } from "../../_components/SiteDownloads";
import { CompetitorNotCollected, useIsCompetitor } from "../../_components/CompetitorNotCollected";
import { wordStartMatcher } from "@/convex/utils/wordStarts";

type Severity = "ERROR" | "WARNING" | "NOTICE";
const SEVERITIES: Severity[] = ["ERROR", "WARNING", "NOTICE"];
const SEVERITY_TONES: Record<Severity, StatusTone> = { ERROR: "danger", WARNING: "warning", NOTICE: "neutral" };
/** How serious, as a number to sort by: the worst the most. */
const SEVERITY_WEIGHTS: Record<Severity, number> = { ERROR: 3, WARNING: 2, NOTICE: 1 };
type Issue = { check: string; severity: Severity; pages: number };
const pagesOf = (row: Issue) => row.pages;


/** A visit's problems, by how serious, as the chart's parts: bottom first. */
const PARTS = [
  { key: "errors", severity: "ERROR" },
  { key: "warnings", severity: "WARNING" },
  { key: "notices", severity: "NOTICE" },
] as const;

/**
 * Site audit: what the newest site audit found, and only that (site-audit-redo-plan-2026-11-30.md; Anthony, 30
 * November 2026: "the current page is too long and it does too many things") — Site health, crawled pages and the
 * problems by how serious, each visit's problems over the last 12 months as stacked bars, then each problem as a count
 * of pages, worst first. No Dates menu: nothing on it follows the dates. A competitor is not crawled (finish-off plan,
 * item 6), and its page says so; a crawl the website turned away says that too (item 7).
 */
export default function SiteAuditPage() {
  const t = useTranslations("sites.audit");
  const siteId = useSiteId();
  const site = useSite();
  const competitor = useIsCompetitor();
  const audit = useQuery(api.siteCrawl.siteAudit, { siteId });
  const months = useMemo(() => lastTwelveMonths(ukDay()), []);
  const year = useQuery(api.siteCrawl.siteAuditYear, { siteId, from: `${months[0]}-01` });
  const router = useRouter();
  const params = useSearchParams();
  const recordHref = useSiteRecordHref(siteId);
  const [search, setSearch, term] = useSiteSearch();
  const [severityTicks, setSeverities] = useSiteTicks("severity");
  const severities = (severityTicks ?? SEVERITIES).filter((entry): entry is Severity => (SEVERITIES as string[]).includes(entry));
  // A severity's figure narrows the table below to it, on this same page: the tick list then has that one ticked.
  const shared = sharedSiteQuery(params);
  const severityHref = (wanted: Severity) => `/app/sites/${siteId}/audit${shared ? `${shared}&` : "?"}severity=${wanted}`;

  // The rule a chat app's question names them by too (chatAppEyes/visibility.ts).
  const label = useMemo(() => auditCheckNameFrom(t), [t]);
  const issues = audit?.issues ?? [];
  const matches = wordStartMatcher(term);
  const matching = audit === undefined ? undefined : issues
    .filter((issue) => severities.includes(issue.severity) && (!matches || matches(label(issue.check))));
  // The columns that sort (docs/plans/active/sites-table-sorting-plan.md):
  // the problem A to Z as it reads, how serious — the worst first, then the
  // most pages, the order it opens on — and the most pages first. Last
  // checked is the same day on every row, and does not.
  const columns = useMemo<SiteSortColumns<Issue, "issue" | "severity" | "pages">>(() => ({
    issue: { value: (row) => label(row.check), first: "asc" },
    severity: { value: (row) => SEVERITY_WEIGHTS[row.severity] * 1_000_000 + row.pages, first: "desc" },
    pages: { value: pagesOf, first: "desc" },
  }), [label]);
  const nameOf = useCallback((row: Issue) => label(row.check), [label]);
  const { rows: sorted, tableSort } = useSiteSortedList(matching, columns, { opening: "severity", name: nameOf });
  const pager = useSitePager(sorted, { isLoading: audit === undefined });
  const count = (wanted: Severity) => issues.filter((issue) => issue.severity === wanted).length;
  // A month's bar is its newest visit (the visits come oldest first).
  const visitOf = useMemo(() => new Map((year ?? []).map((visit) => [visit.day.slice(0, 7), visit])), [year]);
  // What the crawl reached of the site: every page it found, or how many it
  // found in all, as the supplier counted them (sites-data-completeness-plan.md, B8).
  const pagesDetail = !audit ? null
    : audit.pagesFound !== null
      ? (audit.pagesFound > audit.pagesCrawled ? t("pagesFound", { found: formatNumber(audit.pagesFound) }) : t("pagesEvery"))
      : audit.maxPages ? t("pagesOf", { max: formatNumber(audit.maxPages) }) : null;

  // What the eye reads (ask-hakken-every-chart-page-plan-2026-11-03.md, section 10): the newest crawl's boxes and its
  // problems by their names on screen, and the newest visit against the one before it in the last 12 months.
  const te = useTranslations("sites.audit.eye");
  const seen = useMemo(() => (audit && year ? auditSeen(audit, auditYearLine(site?.host ?? "", year), null, label, { host: site?.host ?? "", errors: te("errors") }) : undefined), [audit, year, site?.host, label, te]);

  if (competitor) {
    return (
      <CompetitorNotCollected
        icon={<Stethoscope className="h-5 w-5 text-brand" />}
        title={t("title")}
        description={t("description")}
        notice={t("competitor")}
        tab="audit"
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={<Stethoscope className="h-5 w-5 text-brand" />}
        title={t("title")}
        description={t("description")}
        pills={audit ? (
          <span className="text-[12px] text-secondary">
            {t("asOf", { day: formatDay(audit.day) })}{audit.cms ? ` · ${t("builtWith", { cms: audit.cms })}` : ""}
          </span>
        ) : null}
      />
      <SiteSees screen="audit" seen={audit === undefined ? undefined : auditSees(audit, label)} data={seen} />

      {/* A crawl turned away at the door says so, rather than reading as an empty or a perfect audit (finish-off plan, item 7). */}
      {audit?.turnedAway ? (
        <Notice tone="warning">{t(`turnedAway.${audit.turnedAway}`, { count: audit.pagesCrawled })}</Notice>
      ) : null}

      {audit === null ? (
        <HakkenEmptyState icon={Stethoscope} title={t("title")} description={t("empty")} />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <Figure label={t("score")} value={formatNumber(audit?.onPageScore)} detail={<span className="text-muted">{t("scoreScale")}</span>} />
          <Figure
            label={t("pages")}
            value={formatNumber(audit?.pagesCrawled)}
            detail={pagesDetail === null ? undefined : <span className="text-muted">{pagesDetail}</span>}
          />
          {/* Pressing one narrows the list below, on this page: no arrow (the kit's Figure, `arrow={false}`). */}
          <Figure label={t("errors")} value={audit ? String(count("ERROR")) : "–"} href={severityHref("ERROR")} arrow={false} />
          <Figure label={t("warnings")} value={audit ? String(count("WARNING")) : "–"} href={severityHref("WARNING")} arrow={false} />
          <Figure label={t("notices")} value={audit ? String(count("NOTICE")) : "–"} href={severityHref("NOTICE")} arrow={false} />
        </div>
      )}

      {/* Each visit's problems by how serious, a bar for each visit over the last 12 months, every month on the axis
          (Anthony, 30 November 2026: "maybe this is best served a stacked bar chart"). */}
      <YearBars
        visits
        title={t("chartTitle")}
        hint={t("chartHint")}
        exportName={`${site?.host ?? "site"}-site-audit-problems`}
        months={months}
        parts={PARTS.map((part, index) => ({ key: part.key, name: t(part.key), colour: SITE_SERIES_COLOURS[index] }))}
        value={(month, part) => {
          const visit = visitOf.get(month);
          return visit ? visit[part as "errors" | "warnings" | "notices"] : null;
        }}
      />

      <DataTable
        rows={pager.pageRows}
        rowKey={(row) => row.check}
        onRowClick={(row) => router.push(recordHref({ kind: "problem", check: row.check }))}
        search={{ value: search, onChange: setSearch, placeholder: t("searchPlaceholder") }}
        filters={
          <TickSelect
            label={t("severityFilter")}
            everyWord={t("anySeverity")}
            choices={SEVERITIES.map((entry) => ({ key: entry, label: t(`severities.${entry}`) }))}
            ticked={severities}
            onChange={setSeverities}
          />
        }
        cardHeader={<TableBar footer={pager.footer} noun="problems" actions={<ListDownload fileName={`${site?.host ?? "site"}-site-audit`} rows={sorted} columns={[{ header: t("columns.issue"), value: (row) => label(row.check) }, { header: t("columns.severity"), value: (row) => t(`severities.${row.severity}`) }, { header: t("columns.pages"), value: (row) => row.pages }]} />} />}
        empty={{ icon: <Stethoscope className="h-8 w-8 text-muted/30" />, label: audit === null ? t("empty") : term || severities.length < SEVERITIES.length ? t("noMatch") : audit?.turnedAway ? t("notComplete") : t("noIssues") }}
        footer={pager.footer}
        sort={tableSort}
        columns={[
          { key: "issue", header: t("columns.issue"), sortable: true, className: `${CUT_COLUMN.first} min-w-[160px]`, cell: (row) => <RecordLinkCell cut href={recordHref({ kind: "problem", check: row.check })}>{label(row.check)}</RecordLinkCell> },
          { key: "severity", header: t("columns.severity"), sortable: true, cell: (row) => <StatusLabel tone={SEVERITY_TONES[row.severity]}>{t(`severities.${row.severity}`)}</StatusLabel> },
          { key: "pages", header: t("columns.pages"), align: "right", sortable: true, cell: (row) => <span className="font-mono text-[12px] text-foreground">{formatNumber(row.pages)}</span> },
        ]}
      />
    </div>
  );
}
