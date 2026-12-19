"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { FileText } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { REPORT_TYPES, type ReportType } from "@/convex/utils/seoReportShape";
import { useSystemSettings } from "@/src/context/SystemSettingsContext";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { Select } from "@/src/ui/components/screens/Select";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { RecordLinkCell } from "../../../sites/_components/SiteCells";
import { useSitePager } from "../../../sites/_components/useSitePagedTable";
import { reportHref, reportsHref } from "../../_components/reports/reportHrefs";
import { useWrittenWhen } from "../../_components/reports/ReportWords";

type Listed = { reportId: Id<"reports">; kind: ReportType; month: string; runDay: string; writtenAt: number };

// Written keeps a third of the table and Report sits beside it, not across the page from it (Anthony, 17 December
// 2026: "I dont like the way the text on the row is spaced too far apart").
const NAME_COLUMN = "w-[30%] max-w-0 min-w-[160px]";
const NARROW = "whitespace-nowrap";

/**
 * Reports, the page the menu opens (insights-seo-report-plan-2026-12-07.md, "Reports, the list"): the monthly SEO
 * Reports for the website, newest first, the whole row opening the report. The SEO Report is the only type so far;
 * the Type tick list takes the next one when it comes (R9). A company with more than one website picks it here.
 */
export default function ReportsPage() {
  const t = useTranslations("insights.reports.list");
  const types = useTranslations("insights.reports.types");
  const { siteId } = useParams<{ siteId: string }>();
  const router = useRouter();
  const { platformName } = useSystemSettings();
  const when = useWrittenWhen();
  const list = useQuery(api.seoReportReads.listReports, { siteId: siteId as Id<"companyWebsites"> });
  const websites = useQuery(api.seoReportReads.reportWebsites, {});
  const [search, setSearch] = useState("");
  const [kinds, setKinds] = useState<string[]>([...REPORT_TYPES]);
  const [sort, setSort] = useState<{ key: string; direction: "asc" | "desc" }>({ key: "written", direction: "desc" });

  const host = list?.host ?? websites?.find((website) => website.siteId === siteId)?.host ?? "";
  const words = search.trim().toLowerCase();
  const rows: Listed[] | undefined = list?.reports
    .filter((row) => kinds.includes(row.kind) && `${types(row.kind)} ${when(row.writtenAt)}`.toLowerCase().includes(words))
    .sort((a, b) => {
      const by = sort.key === "report" ? types(a.kind).localeCompare(types(b.kind)) || a.writtenAt - b.writtenAt : a.writtenAt - b.writtenAt;
      return sort.direction === "asc" ? by : -by;
    });
  const pager = useSitePager(rows);
  const onSort = (key: string) => setSort((now) => (now.key === key
    ? { key, direction: now.direction === "desc" ? "asc" : "desc" }
    : { key, direction: key === "report" ? "asc" : "desc" }));
  const narrowed = words !== "" || kinds.length < REPORT_TYPES.length;

  return (
    <>
      <PageHeader
        icon={<FileText className="h-5 w-5 text-brand" />}
        title={t("title")}
        description={host ? t("description", { host }) : undefined}
        divider
        action={websites && websites.length > 1 ? (
          <Select chip={{ label: t("website"), choice: host, changed: false }} aria-label={t("website")} value={siteId} onChange={(next) => router.push(reportsHref(next))}>
            {websites.map((website) => <option key={website.siteId} value={website.siteId}>{website.host}</option>)}
          </Select>
        ) : undefined}
      />
      <DataTable
        rows={pager.pageRows}
        footer={pager.footer}
        rowKey={(row) => row.reportId}
        search={{ value: search, onChange: setSearch, placeholder: t("search") }}
        filters={(
          <TickSelect
            label={t("type")}
            everyWord={t("allTypes")}
            choices={REPORT_TYPES.map((kind) => ({ key: kind, label: types(kind) }))}
            ticked={kinds}
            onChange={setKinds}
          />
        )}
        onRowClick={(row) => router.push(reportHref(siteId, row.reportId))}
        empty={{ icon: <FileText className="h-8 w-8 text-muted/30" />, label: narrowed || !host ? t("noMatch") : t("noneYet", { host }) }}
        sort={{ ...sort, onSort }}
        columns={[
          // Written first, and it opens the report (Anthony, 7 December 2026: "written needs to be the first column").
          {
            key: "written", header: <span className="whitespace-nowrap" title={t("writtenHover", { platformName })}>{t("written")}</span>, sortable: true, className: NAME_COLUMN,
            cell: (row) => <RecordLinkCell cut href={reportHref(siteId, row.reportId)}>{when(row.writtenAt)}</RecordLinkCell>,
          },
          {
            key: "report", header: <span className="whitespace-nowrap" title={t("reportHover")}>{t("report")}</span>, sortable: true, className: NARROW,
            cell: (row) => <span className="text-[13px] text-foreground">{types(row.kind)}</span>,
          },
          // No Covers column (Anthony, 7 December 2026: "we dont need the covers column").
        ]}
      />
    </>
  );
}
