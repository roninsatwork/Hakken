"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useAction } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useLocale, useTranslations } from "next-intl";
import { ChartNoAxesCombined } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { useServerPagedTable } from "@/src/hooks/useServerPagedTable";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { Button } from "@/src/ui/components/screens/Button";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { SaveError } from "@/src/ui/components/screens/SaveControls";
import { TABLE_PAGE_SIZE } from "@/src/ui/components/screens/pagination";

type Overview = FunctionReturnType<typeof api.billingMetrics.overview>;
/** Every billing status a company can show, "manual" being a company with no billing account. */
/** The boxes whose names are said short ("Paid users"), each with its whole name in its (i). */
const SHORT_NAMES = new Set(["paidUsers", "cancelling", "pending", "canceled"]);
const BILLING_STATUSES = ["active", "trialing", "pending", "incomplete", "incomplete_expired", "past_due", "unpaid", "paused", "unsupported", "canceled", "manual"];
/** The figure boxes that are a list of statuses open the table narrowed to them (AGENTS.md: "a figure box opens the list behind its number"). */
const FIGURE_STATUSES: Partial<Record<string, string[]>> = {
  pending: ["pending", "incomplete", "trialing"],
  canceled: ["canceled", "incomplete_expired"],
  totalCompanies: BILLING_STATUSES,
};

export default function BillingOverviewPage() {
  const t = useTranslations("billingAdmin");
  const state = useTranslations("billing.states");
  const locale = useLocale();
  const overview = useAction(api.billingMetrics.overview);
  const [report, setReport] = useState<Overview | null>(null);
  const [failed, setFailed] = useState(false);
  const [request, setRequest] = useState(0);
  const [searchTerm, setSearchTerm] = useState("");
  // A tick list beside the search (AGENTS.md: "Filters are tick lists"); every status ticked asks for none.
  const params = useSearchParams();
  // A figure box's link (`?show=pending,incomplete`) ticks its statuses; ticks made since hold until the link changes.
  const shown = params.get("show");
  const [picked, setPicked] = useState<{ from: string | null; ticks: string[] } | null>(null);
  const statuses = picked && picked.from === shown
    ? picked.ticks
    : shown === null ? BILLING_STATUSES : BILLING_STATUSES.filter(key => shown.split(",").includes(key));
  const setStatuses = (ticks: string[]) => setPicked({ from: shown, ticks });
  const narrowed = statuses.length !== BILLING_STATUSES.length;
  const companies = useServerPagedTable(api.billingAdmin.listCompanies, { searchTerm, ...(narrowed ? { statuses } : {}) }, TABLE_PAGE_SIZE, { fill: true });
  useEffect(() => {
    let current = true;
    void overview({}).catch(() => { if (current) setFailed(true); return null; }).then(data => { if (current && data) setReport(data); });
    return () => { current = false; };
  }, [overview, request]);
  const money = (amount: number, currency: string) => new Intl.NumberFormat(locale, { style: "currency", currency }).format(amount / 100);
  const date = (time: number) => new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(time);
  return <div className="flex flex-col gap-6 pb-12">
    <PageHeader icon={<ChartNoAxesCombined className="h-6 w-6 text-brand" />} title={t("overview")} description={t("overviewDescription")}
      action={<Button variant="quiet" disabled={!report && !failed} onClick={() => { setReport(null); setFailed(false); setRequest(n => n + 1); }}>{t("refresh")}</Button>} />
    <SaveError>{failed ? t("failed") : null}</SaveError>
    {!report && !failed && <p role="status">{t("calculating")}</p>}
    {report && <>
      <p className="text-sm text-secondary">{t("reportTime", { date: date(report.completedAt), mode: t(report.mode === "live" ? "live" : "test") })}</p>
      {/* The kit's figure boxes, not settings cards drawn as figures (the new look). */}
      <FigureRow>
        {(["paidCompanies", "paidUsers", "paymentIssues", "cancelling", "totalCompanies", "totalUsers", "pending", "canceled"] as const).map(key => {
          const opens = FIGURE_STATUSES[key];
          // A name too long for its box is said short, with the whole name in the (i) (docs/design-system/components/Figure).
          const short = SHORT_NAMES.has(key);
          return <Figure key={key} label={t(short ? `${key}Short` : key)} about={short ? t(key) : undefined} value={report[key].toLocaleString(locale)} href={opens ? `/admin/settings/billing?show=${opens.join(",")}` : undefined} />;
        })}
      </FigureRow>
      <FigureRow columns={1}>
        <Figure
          label={t("monthlyValue")}
          value={report.monthlyValue.length ? report.monthlyValue.map(row => money(row.amountMinor, row.currency)).join(" · ") : t("noPaidSubscriptions")}
          detail={report.staleAccounts > 0 ? `${t("metricDefinition")} ${t("stale", { count: report.staleAccounts })}` : t("metricDefinition")}
        />
      </FigureRow>
    </>}
    <PageHeader icon={<ChartNoAxesCombined className="h-5 w-5 text-secondary" />} title={t("companies")} description={t("companiesDescription")} />
    <DataTable rows={statuses.length === 0 ? [] : companies.isLoading ? undefined : companies.rows} rowKey={row => row.companyId}
      search={{ value: searchTerm, onChange: setSearchTerm, placeholder: t("search") }}
      filters={<TickSelect label={t("filterStatus")} everyWord={t("allCompanies")} choices={BILLING_STATUSES.map(key => ({ key, label: state.has(key) ? state(key) : key }))} ticked={statuses} onChange={setStatuses} />}
      empty={{ icon: <ChartNoAxesCombined className="h-8 w-8 text-muted" />, label: t("empty") }} footer={{ mode: "paged", page: companies.page, totalPages: companies.totalPages, totalCount: companies.loadedCount, pageSize: TABLE_PAGE_SIZE, isLoading: companies.isBusy, onPageChange: companies.goToPage }}
      columns={[
        { key: "company", header: t("company"), cell: row => <Link className="text-foreground underline underline-offset-4" href={`/admin/companies/${row.companyId}/overview`}>{row.companyName}</Link> },
        { key: "plan", header: t("plan"), cell: row => row.planName || t("noPlan") },
        { key: "status", header: t("status"), cell: row => state.has(row.status) ? state(row.status) : row.status },
        { key: "amount", header: t("monthlyValue"), cell: row => row.amountMinor !== null && row.currency ? money(row.amountMinor, row.currency) : "—" },
        { key: "paid", header: t("paidThrough"), cell: row => row.paidThrough ? date(row.paidThrough) : "—" },
        { key: "cancel", header: t("cancellation"), cell: row => row.cancelAtPeriodEnd ? t("atPeriodEnd") : "—" },
        { key: "sync", header: t("lastSync"), cell: row => row.syncedAt ? date(row.syncedAt) : t("never") },
        { key: "stripe", header: t("stripe"), cell: row => row.stripeUrl ? <a href={row.stripeUrl} target="_blank" rel="noopener noreferrer" className="text-secondary underline underline-offset-4">{t("openStripe")}</a> : "—" },
      ]} />
  </div>;
}
