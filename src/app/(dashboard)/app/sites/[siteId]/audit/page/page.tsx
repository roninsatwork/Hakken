"use client";

import { useMemo } from "react";
import { pageAddress } from "@/convex/utils/urlParts";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { FileText } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import type { StatusTone } from "@/src/ui/components/screens/statusTone";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { ExternalUrlCell, RecordLinkCell } from "../../../_components/SiteCells";
import { SITE_SERIES_COLOURS } from "@/src/ui/components/charts/SiteCharts";
import { YearBars } from "../../../_components/YearBars";
import { lastTwelveMonths } from "../../../_components/YearChart";
import { ukDay } from "@/convex/utils/calendarPeriods";
import { formatDay, formatNumber } from "../../../_components/siteFormat";
import { useRecordBack, useRecordKey, useSiteRecordHref } from "../../../_components/siteRecordLinks";
import { useSite, useSiteId } from "../../../_components/useSite";
import { CentralityPart } from "../../../_components/CentralityPart";
import { SiteSees } from "../../../_components/SiteSees";
import { centralityHref } from "../../../../insights/_components/centrality/centralityHrefs";
import { useQueryOrFailed } from "@/src/hooks/useQueryOrFailed";
import { useSitePager } from "../../../_components/useSitePagedTable";
import { useSiteSortedList, type SiteSortColumns } from "../../../_components/useSiteSort";
import { auditCheckNameFrom } from "@/convex/utils/sees/eyeData/visibility";
import { auditPageEye, pageCentralityEye } from "@/convex/utils/sees/eyeData/centrality";
import { auditPageSees } from "@/convex/utils/sees/site";

type Severity = "ERROR" | "WARNING" | "NOTICE";
const SEVERITY_TONES: Record<Severity, StatusTone> = { ERROR: "danger", WARNING: "warning", NOTICE: "neutral" };
/** A visit's problems, by how serious, as the chart's parts: bottom first. */
const PARTS = ["errors", "warnings", "notices"] as const;
/** How serious, as a number to sort by: the worst the most. */
const SEVERITY_WEIGHTS: Record<Severity, number> = { ERROR: 3, WARNING: 2, NOTICE: 1 };
type Problem = { check: string; severity: Severity; pages: number };

/**
 * A page's own site audit (Site › Site audit › a problem › a page; site-audit-redo-plan-2026-11-30.md; Anthony, 30
 * November 2026: "or do we need a third level page which you have somehow not drawn yet"). What the newest site audit
 * found on one page: its figures, each with a typical page's under it; its problems at each visit over the last 12
 * months as stacked bars ("where is the over time chart for a page, lets make it a stacked bar chart"); and its
 * problems worst first, each saying what is wrong on this page. No Dates menu: it is the newest site audit, as Site
 * audit is.
 */
export default function SiteAuditPagePage() {
  const t = useTranslations("sites.auditPage");
  const ta = useTranslations("sites.audit");
  const tc = useTranslations("sites.centrality");
  const tp = useTranslations("sites.problemRecord");
  const router = useRouter();
  const siteId = useSiteId();
  const site = useSite();
  const back = useRecordBack("auditPage");
  const recordHref = useSiteRecordHref(siteId);
  const page = useRecordKey("auditPage");
  const months = useMemo(() => lastTwelveMonths(ukDay()), []);
  const audit = useQuery(api.siteCrawlDetail.crawlPageAudit, page ? { siteId, page, from: `${months[0]}-01` } : "skip");
  // Null for a company without Insights: its pages aren't read for this, so the screen keeps Links in, the menu's count.
  const reach = useQueryOrFailed(api.sitePageReach.pageReach, page ? { siteId, page } : "skip");
  const label = useMemo(() => auditCheckNameFrom(ta), [ta]);
  const problems = audit?.problems;
  // The columns that sort, as Site audit's (sites-table-sorting-plan.md): the problem A to Z, and how serious, the
  // worst first, then the most pages, the order it opens on.
  const sorts = useMemo<SiteSortColumns<Problem, "problem" | "severity">>(() => ({
    problem: { value: (row) => label(row.check), first: "asc" },
    severity: { value: (row) => SEVERITY_WEIGHTS[row.severity] * 1_000_000 + row.pages, first: "desc" },
  }), [label]);
  const { rows: sorted, tableSort } = useSiteSortedList(problems, sorts, { opening: "severity", name: (row) => label(row.check) });
  const table = useSitePager(sorted ?? [], { isLoading: audit === undefined });
  // A month's bar is its newest visit (the visits come oldest first).
  const visitOf = useMemo(() => new Map((audit?.history ?? []).map((visit) => [visit.day.slice(0, 7), visit])), [audit]);

  const centrality = reach === null || reach === undefined ? null : (
    <section id="reach" className="scroll-mt-20">
      <CentralityPart read={reach} page={page} hrefs={{ links: recordHref({ kind: "auditLinkers", page }), all: centralityHref(siteId, page), dot: (other) => recordHref({ kind: "auditPage", page: other }) }} />
    </section>
  );
  const placed = reach && reach !== "FAILED" && reach.page ? reach : null;
  if (!page || audit === null) {
    return (
      <div className="flex flex-col gap-9">
        <DetailHeader back={back} icon={<FileText className="h-6 w-6 text-brand" />} title={page || t("missingTitle")} description={!page ? t("chooseBody") : placed ? t("missingAudit") : t("missingBody")} />
        {page ? <SiteSees screen="auditPage" seen={auditPageSees(null, label, page)} data={placed ? { page, centrality: pageCentralityEye(placed) } : null} /> : null}
        {/* A page in the sitemap the audit never reached still has its place, and why nothing links to it. */}
        {placed ? centrality : null}
      </div>
    );
  }

  const answer = (code: number | null) =>
    code === null ? tp("answers.unknown")
      : code === 404 ? tp("answers.notFound", { code })
        : code === 410 ? tp("answers.gone", { code })
          : code >= 500 ? tp("answers.serverError", { code })
            : tp("answers.other", { code });
  // A link to this website's own page reads as its path, as the page's own title does.
  // A link by its address, as every screen names a page (16 December 2026): its path on this website, its website too
  // on any other, never the whole "https://" address.
  const onSite = (to: string) => pageAddress(to, site?.host ?? "");
  const more = (text: string, others: number) => (others > 0 ? t("andMore", { text, count: others }) : text);
  // What is wrong on this page for each problem: the links behind it, or the figure that says so, or how many other
  // pages share it.
  const onThisPage = (check: string, pages: number): string => {
    if (!audit) return "";
    if (check === "broken_links" && audit.brokenLinks.length > 0) {
      const [first] = audit.brokenLinks;
      return more(t("found.broken", { to: onSite(first.to), answer: answer(first.statusCode) }), audit.brokenLinks.length - 1);
    }
    if (check === "https_to_http_links" && audit.insecureLinks.length > 0) {
      const [first] = audit.insecureLinks;
      return more(t("found.insecure", { to: first.to, secure: first.to.replace(/^http:/i, "https:") }), audit.insecureLinks.length - 1);
    }
    if (check === "duplicate_meta_tags" && audit.duplicateMetaTags.length > 0) return t("found.tags", { tags: audit.duplicateMetaTags.join(` ${t("and")} `) });
    if (check === "low_content_rate" && audit.textRate !== null) return t("found.text", { value: Math.round(audit.textRate * 100) });
    if ((check === "high_loading_time" || check === "has_render_blocking_resources") && audit.loadMs !== null) return t("found.speed", { value: (audit.loadMs / 1000).toFixed(1) });
    if ((check === "is_redirect" || check === "redirect_chain") && audit.redirectTo) return t("found.goesTo", { to: audit.redirectTo });
    return pages > 1 ? t("found.alsoOn", { count: pages - 1 }) : t("found.onlyHere");
  };
  // Each problem by its own name, so a step about one opens that one, then the part and the list about its links.
  const eyeLinks = [
    ...(problems ?? []).map((problem) => ({ label: label(problem.check), href: recordHref({ kind: "problem", check: problem.check }) })),
    ...(placed ? [{ label: tc("linkers.title"), href: recordHref({ kind: "auditLinkers", page }) }] : []),
  ];
  const errors = (problems ?? []).filter((problem) => problem.severity === "ERROR").length;
  const typical = (value: string | null) => (value === null ? undefined : <span className="text-muted">{t("typical", { value })}</span>);
  const seconds = (ms: number | null) => (ms === null ? null : t("seconds", { value: (ms / 1000).toFixed(1) }));
  const kilobytes = (bytes: number | null) => (bytes === null ? null : t("kilobytes", { value: formatNumber(Math.round(bytes / 1000)) }));
  const whole = (value: number | null) => (value === null ? null : formatNumber(Math.round(value)));

  return (
    <div className="flex flex-col gap-9">
      <DetailHeader
        back={back}
        icon={<FileText className="h-6 w-6 text-brand" />}
        title={page}
        description={t("description")}
        pills={audit ? (
          <>
            <StatusLabel tone={errors > 0 ? "danger" : "neutral"}>{t("errors", { count: errors })}</StatusLabel>
            <span className="text-[12px] text-secondary">{ta("asOf", { day: formatDay(audit.day) })}</span>
          </>
        ) : undefined}
        action={audit ? <ExternalUrlCell url={audit.url} label={`${t("openPage")} ↗`} /> : undefined}
      />
      <SiteSees screen="auditPage" seen={audit && auditPageSees(audit, label, page)} data={audit && auditPageEye(page, audit, reach === "FAILED" ? null : reach, label)} links={eyeLinks} />

      <FigureRow columns={reach === null ? 5 : 4}>
        <Figure label={t("score")} value={whole(audit?.score ?? null) ?? "–"} detail={typical(whole(audit?.typical.score ?? null))} />
        <Figure label={t("speed")} value={seconds(audit?.loadMs ?? null) ?? "–"} detail={typical(seconds(audit?.typical.loadMs ?? null))} />
        <Figure label={t("size")} value={kilobytes(audit?.sizeBytes ?? null) ?? "–"} detail={typical(kilobytes(audit?.typical.sizeBytes ?? null))} />
        <Figure label={t("words")} value={whole(audit?.words ?? null) ?? "–"} detail={typical(whole(audit?.typical.words ?? null))} />
        {reach === null ? <Figure label={t("incomingShort")} about={t("incoming")} value={whole(audit?.inboundLinks ?? null) ?? "–"} detail={typical(whole(audit?.typical.inboundLinks ?? null))} /> : null}
      </FigureRow>

      <YearBars
        visits
        title={t("chartTitle")}
        hint={t("chartHint")}
        exportName={`${site?.host ?? "site"}-page-audit`}
        months={months}
        parts={PARTS.map((part, index) => ({ key: part, name: ta(part), colour: SITE_SERIES_COLOURS[index] }))}
        value={(month, part) => {
          const visit = visitOf.get(month);
          return visit ? visit[part as (typeof PARTS)[number]] : null;
        }}
      />

      {centrality}

      <DataTable
        rows={table.pageRows}
        rowKey={(row) => row.check}
        onRowClick={(row) => router.push(recordHref({ kind: "problem", check: row.check }))}
        cardHeader={<TableBar footer={table.footer} noun="problems" />}
        empty={{ icon: <FileText className="h-8 w-8 text-muted/30" />, label: t("noProblems") }}
        footer={table.footer}
        sort={tableSort}
        columns={[
          { key: "problem", header: ta("columns.issue"), sortable: true, className: "w-[30%] min-w-[160px] max-w-0", cell: (row) => <RecordLinkCell cut href={recordHref({ kind: "problem", check: row.check })}>{label(row.check)}</RecordLinkCell> },
          { key: "severity", header: ta("columns.severity"), sortable: true, className: "w-[14%] whitespace-nowrap", cell: (row) => <StatusLabel tone={SEVERITY_TONES[row.severity]}>{ta(`severities.${row.severity}`)}</StatusLabel> },
          { key: "here", header: t("onThisPage"), className: "max-w-0", cell: (row) => { const words = onThisPage(row.check, row.pages); return <span className="block truncate text-[13px] text-secondary" title={words}>{words}</span>; } },
        ]}
      />
    </div>
  );
}
