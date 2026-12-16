"use client";

import { useMemo, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { Stethoscope } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { DataTable, type DataTableColumn } from "@/src/ui/components/screens/DataTable";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import type { StatusTone } from "@/src/ui/components/screens/statusTone";
import { CUT_COLUMN, ExternalUrlCell, PageLinkCell } from "../../../_components/SiteCells";
import { hostOfUrl, pageAddress, pathOfUrl } from "@/convex/utils/urlParts";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { SITE_SERIES_COLOURS } from "@/src/ui/components/charts/SiteCharts";
import { YearBars } from "../../../_components/YearBars";
import { lastTwelveMonths } from "../../../_components/YearChart";
import { ukDay } from "@/convex/utils/calendarPeriods";
import { formatDay, formatNumber } from "../../../_components/siteFormat";
import { useRecordBack, useRecordKey, useSiteRecordHref } from "../../../_components/siteRecordLinks";
import { useSite, useSiteId } from "../../../_components/useSite";
import { problemSees } from "@/convex/utils/sees/site";
import { SiteSees } from "../../../_components/SiteSees";
import { useSitePager } from "../../../_components/useSitePagedTable";
import { useSiteSortedList, type SiteSortColumns } from "../../../_components/useSiteSort";

const SEVERITY_TONES: Record<string, StatusTone> = { ERROR: "danger", WARNING: "warning", NOTICE: "neutral" };

type Found = {
  page: string;
  url: string;
  statusCode: number | null;
  brokenLinks: Array<{ to: string; statusCode: number | null }>;
  insecureLinks: Array<{ to: string }>;
  redirectTo: string | null;
  loadMs: number | null;
  sizeBytes: number | null;
  words: number | null;
  textRate: number | null;
  duplicateMetaTags: string[];
};

/** A row of the list: a page, or one of its links where the links are the problem. */
type Row = { key: string; page: string; link: string | null; linkCode: number | null; found: Found };

/** The figure that says what is wrong for a problem, from the page's saved figures (site-audit-redo-plan-2026-11-30.md). */
type Detail = "goesTo" | "speed" | "size" | "text" | "words" | "tags";
const DETAILS: Partial<Record<string, Detail>> = {
  is_redirect: "goesTo",
  redirect_chain: "goesTo",
  high_loading_time: "speed",
  has_render_blocking_resources: "speed",
  large_page_size: "size",
  size_greater_than_3mb: "size",
  low_content_rate: "text",
  low_character_count: "words",
  duplicate_meta_tags: "tags",
};
const DETAIL_VALUE: Record<Detail, (found: Found) => number | string | null> = {
  goesTo: (found) => found.redirectTo,
  speed: (found) => found.loadMs,
  size: (found) => found.sizeBytes,
  text: (found) => found.textRate,
  words: (found) => found.words,
  tags: (found) => found.duplicateMetaTags.join(", ") || null,
};

const SORTS: SiteSortColumns<Row, "page" | "link" | "detail"> = {
  page: { value: (row) => row.page, first: "asc" },
  link: { value: (row) => row.link, first: "asc" },
};
const pageOf = (row: Row) => row.page;

/**
 * One Site audit problem's own screen (Site › Site audit › a problem): what it means and what to do, how many pages had
 * it at each visit over the last 12 months, and the pages of the newest site audit with it (site-audit-redo-plan-
 * 2026-11-30.md; Anthony, 30 November 2026: "these are not very detailed, these are almost pointless"). Where links are
 * the problem, each link is a row: a broken link with the answer it gave, an insecure one with the address to use
 * instead. Other problems show the figure that says what is wrong, where the site audit keeps one. Each row opens what
 * the site audit found on its page.
 *
 * This was the one modal in the Sites section. Anthony, 2026-09-24: "I don't want any modals that are clickable from
 * the tables or anywhere in this section. These are all new screens with a back button."
 */
export default function SiteAuditProblemPage() {
  const t = useTranslations("sites.problemRecord");
  const ta = useTranslations("sites.audit");
  const router = useRouter();
  const siteId = useSiteId();
  const site = useSite();
  const back = useRecordBack("problem");
  const recordHref = useSiteRecordHref(siteId);
  const check = useRecordKey("problem");
  const months = useMemo(() => lastTwelveMonths(ukDay()), []);
  const audit = useQuery(api.siteCrawl.siteAudit, check ? { siteId } : "skip");
  const year = useQuery(api.siteCrawl.siteAuditYear, check ? { siteId, from: `${months[0]}-01` } : "skip");
  const found = useQuery(api.siteCrawlDetail.crawlProblemPages, check ? { siteId, check } : "skip");
  const linked = check === "broken_links" || check === "https_to_http_links";
  const detail = DETAILS[check] ?? null;
  // One row a page, or one a link where links are the problem.
  const rows = useMemo<Row[] | undefined>(() => found?.rows.flatMap((row): Row[] => {
    if (check === "broken_links" && row.brokenLinks.length > 0) return row.brokenLinks.map((link) => ({ key: `${row.url} ${link.to}`, page: row.page, link: link.to, linkCode: link.statusCode, found: row }));
    if (check === "https_to_http_links" && row.insecureLinks.length > 0) return row.insecureLinks.map((link) => ({ key: `${row.url} ${link.to}`, page: row.page, link: link.to, linkCode: null, found: row }));
    return [{ key: row.url, page: row.page, link: null, linkCode: null, found: row }];
  }), [found, check]);
  const sorts = useMemo<SiteSortColumns<Row, "page" | "link" | "detail">>(() => (detail
    ? { ...SORTS, detail: { value: (row) => DETAIL_VALUE[detail](row.found), first: detail === "goesTo" || detail === "tags" ? "asc" : "desc" } }
    : SORTS), [detail]);
  const { rows: sorted, tableSort } = useSiteSortedList(rows, sorts, { opening: "page", name: pageOf });
  const table = useSitePager(sorted ?? [], { isLoading: rows === undefined, cut: found?.cut });
  const visitOf = useMemo(() => new Map((year ?? []).map((visit) => [visit.day.slice(0, 7), visit])), [year]);

  if (!check) {
    return <DetailHeader back={back} icon={<Stethoscope className="h-6 w-6 text-brand" />} title={t("missingTitle")} description={t("missingBody")} />;
  }

  const label = ta.has(`checks.${check}`) ? ta(`checks.${check}`) : check.replace(/_/g, " ");
  const issue = audit?.issues.find((entry) => entry.check === check) ?? null;
  const answer = (code: number | null) =>
    code === null ? t("answers.unknown")
      : code === 404 ? t("answers.notFound", { code })
        : code === 410 ? t("answers.gone", { code })
          : code >= 500 ? t("answers.serverError", { code })
            : t("answers.other", { code });
  const shown = (row: Row): ReactNode => {
    if (!detail) return null;
    const value = DETAIL_VALUE[detail](row.found);
    if (value === null) return "–";
    switch (detail) {
      case "speed": return t("seconds", { value: (Number(value) / 1000).toFixed(1) });
      case "size": return t("kilobytes", { value: formatNumber(Math.round(Number(value) / 1000)) });
      case "text": return t("share", { value: Math.round(Number(value) * 100) });
      case "words": return formatNumber(Number(value));
      default: return String(value);
    }
  };
  const pageColumn: DataTableColumn<Row> = {
    key: "page",
    header: t("columns.page"),
    sortable: true,
    className: CUT_COLUMN.first,
    cell: (row) => <PageLinkCell href={recordHref({ kind: "auditPage", page: row.page })} page={row.page} />,
  };
  const words = (value: ReactNode, mono = true) => <span className={`block truncate text-[12px] ${mono ? "font-mono" : ""} text-secondary`} title={typeof value === "string" ? value : undefined}>{value}</span>;
  // A link by its address since 16 December 2026, as every screen names a page: this website's own page by its path,
  // opening its page here, another website's with its host, opening there. An insecure link keeps its "http://",
  // which is the problem it's listed for.
  const linkCell = (link: string | null) => {
    if (!link) return words("–");
    const own = Boolean(site?.host) && hostOfUrl(link) === hostOfUrl(`https://${site?.host}`);
    const label = check === "https_to_http_links" ? `http://${pageAddress(link, "")}` : pageAddress(link, own ? site?.host : "");
    return own
      ? <PageLinkCell href={recordHref({ kind: "page", page: pathOfUrl(link) })} page={label} />
      : <ExternalUrlCell url={link} label={label} cut />;
  };
  const columns: Array<DataTableColumn<Row>> = linked
    ? [
      pageColumn,
      { key: "link", header: t("columns.link"), sortable: true, className: CUT_COLUMN.second, cell: (row) => linkCell(row.link) },
      // The address to change an insecure link to is advice, written by the eye when it's pressed (12 December 2026).
      ...(check === "broken_links" ? [{ key: "answer", header: t("columns.answer"), cell: (row: Row) => words(row.link ? answer(row.linkCode) : "–", false) }] : []),
    ]
    : [
      pageColumn,
      ...(detail ? [{ key: "detail", header: t(`columns.${detail}`), sortable: true, align: detail === "goesTo" || detail === "tags" ? undefined : "right" as const, className: detail === "goesTo" || detail === "tags" ? "max-w-0" : undefined, cell: (row: Row) => words(shown(row), detail !== "tags") }] : []),
    ];

  return (
    <div className="flex flex-col gap-6">
      <DetailHeader
        back={back}
        icon={<Stethoscope className="h-6 w-6 text-brand" />}
        title={label}
        description={ta.has(`explain.${check}`) ? ta(`explain.${check}`) : t("description")}
        pills={issue ? (
          <>
            <StatusLabel tone={SEVERITY_TONES[issue.severity] ?? "neutral"}>{ta(`severities.${issue.severity}`)}</StatusLabel>
            {audit ? <span className="text-[12px] text-secondary">{ta("asOf", { day: formatDay(audit.day) })}</span> : null}
          </>
        ) : undefined}
      />
      <SiteSees screen="auditProblem" seen={found && problemSees(found.rows, issue?.pages ?? null, label)} data={found && { check, issue, found }} />

      {/* How many pages had it at each visit, a bar for each visit over the last 12 months (Anthony, 30 November 2026:
          "do we see this over time too", then "maybe this should be a bar chart"). */}
      <YearBars
        visits
        title={t("chartTitle")}
        hint={t("chartHint")}
        exportName={`${site?.host ?? "site"}-${check}`}
        months={months}
        parts={[{ key: "pages", name: t("chartPart"), colour: SITE_SERIES_COLOURS[0] }]}
        value={(month) => {
          const visit = visitOf.get(month);
          return visit ? visit.issues.find((entry) => entry.check === check)?.pages ?? 0 : null;
        }}
      />

      <DataTable
        rows={table.pageRows}
        rowKey={(row) => row.key}
        onRowClick={(row) => router.push(recordHref({ kind: "auditPage", page: row.page }))}
        cardHeader={<TableBar footer={table.footer} noun={linked ? "links" : "pages"} />}
        empty={{ icon: <Stethoscope className="h-8 w-8 text-muted/30" />, label: ta("problemPages.none") }}
        footer={table.footer}
        sort={tableSort}
        columns={columns}
      />
    </div>
  );
}
