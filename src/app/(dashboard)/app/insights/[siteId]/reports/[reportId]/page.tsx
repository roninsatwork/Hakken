"use client";

import { useParams } from "next/navigation";
import { useQuery } from "convex/react";
import { FileText } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import { useSystemSettings } from "@/src/context/SystemSettingsContext";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { HakkenSees } from "@/src/ui/components/screens/HakkenSees";
import { reportEyeLinks, reportsHref } from "../../../_components/reports/reportHrefs";
import { topicsHref } from "../../../_components/topicHrefs";
import { ReportProvider, useReportSpans, useWrittenWhen } from "../../../_components/reports/ReportWords";
import { CoreUpdates, ExecutiveSummary, Leaderboards, Performance, Volatility } from "../../../_components/reports/ReportTopParts";
import { Conversions } from "../../../_components/reports/ReportConversions";
import {
  AiAnswers, HowPeopleRead, KeywordsWonAndLost, Leads, PagesUpAndDown, QuickWins, SiteHealth, TrackedPages,
} from "../../../_components/reports/ReportMoreParts";
import { LoadingBlock } from "@/src/ui/components/screens/LoadingBlock";

/**
 * One SEO Report, as it was saved (insights-seo-report-plan-2026-12-07.md, "The report"): the header, then each part
 * in Anthony's order, standing on the page as it does on its own screen, with no outer box. It draws only what the
 * report saved, so an old report never changes (R5). Nothing on it opens another page but each Google update's story
 * (R11, R19): a figure box opens the details under its own chart.
 */
export default function ReportPage() {
  const t = useTranslations("insights.reports.report");
  const types = useTranslations("insights.reports.types");
  const parts = useTranslations("insights.reports");
  const menu = useTranslations("sidebar");
  const { siteId, reportId } = useParams<{ siteId: string; reportId: string }>();
  const { platformName } = useSystemSettings();
  const when = useWrittenWhen();
  const report = useQuery(api.seoReportReads.report, { reportId });
  const spans = useReportSpans(report?.body);
  const back = { label: t("back"), href: reportsHref(siteId) };

  if (report === undefined) return <LoadingBlock className="h-64" />;
  if (report === null || report.siteId !== siteId || !spans) {
    return (
      <>
        <DetailHeader back={back} icon={<FileText className="h-5 w-5 text-brand" />} title={t("notFoundTitle")} />
        <HakkenEmptyState icon={FileText} title={t("notFoundTitle")} description={t("notFound")} />
      </>
    );
  }

  return (
    <ReportProvider value={{ reportId: report.reportId, siteId: report.siteId, host: report.host, runDay: report.runDay, body: report.body, spans }}>
      <DetailHeader
        back={back}
        icon={<FileText className="h-5 w-5 text-brand" />}
        title={types(report.kind)}
        pills={<StatusLabel tone="success">{t("writtenBy", { platformName, when: when(report.writtenAt) })}</StatusLabel>}
      />
      {/* The eye and Ask Hakken, under the header as on every code-first page (plan phase 9). It reads the report as it
          was saved, whole (`seoReportFindings`, convex/utils/sees/own/insights.ts). Its steps point at the report's own
          lists and Topical Authority, never another section (`reportEyeLinks`). The kit's eye itself, not Visibility's
          SiteSees: that one reads Visibility's own advice and website, which stay shut when Visibility is off. */}
      <HakkenSees
        says={[]}
        steps={[]}
        advice="insights.seoReport"
        page={{
          screen: "insights.seoReport",
          siteId: report.siteId,
          // Won and lost keywords Search Console refused are left out, so the eye never reads them as none.
          data: report.body.keywordsMoved.unavailable ? { ...report.body, keywordsMoved: undefined } : report.body,
          links: reportEyeLinks(siteId, report.reportId, (key) => parts(key), { label: menu("topicalAuthority"), href: topicsHref(siteId) }),
        }}
      />
      <ExecutiveSummary />
      <CoreUpdates />
      <Volatility />
      <Leaderboards />
      <Performance />
      <Conversions />
      <PagesUpAndDown />
      <KeywordsWonAndLost />
      <QuickWins />
      <Leads />
      <AiAnswers />
      <SiteHealth />
      <TrackedPages />
      <HowPeopleRead />
    </ReportProvider>
  );
}
