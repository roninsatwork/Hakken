"use client";

import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { useMemo, useState } from "react";
import { ReceiptText } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { formatExactGBP } from "@/src/lib/currency";
import { RecordLinkCell } from "@/src/app/(dashboard)/app/sites/_components/SiteCells";
import { Checkbox } from "@/src/ui/components/screens/Checkbox";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { DownloadButton, saveTextFile } from "@/src/ui/components/screens/DownloadButton";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { Select } from "@/src/ui/components/screens/Select";
import { TableBar } from "@/src/ui/components/screens/TableBar";

/** `YYYY-MM` as people say it: "December 2026". */
function monthName(month: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { month: "long", year: "numeric", timeZone: "UTC" }).format(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 15));
}

/** The month before a `YYYY-MM` month, named. */
function monthBeforeName(month: string, locale: string): string {
  const at = Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 2, 15);
  return new Intl.DateTimeFormat(locale, { month: "long", timeZone: "UTC" }).format(at);
}

const csvCell = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`;

/**
 * Admin → Settings → Invoices (plans-and-credit-packs-plan-2026-12-02.md, the Invoices board): what to put on each
 * company's invoice for a month while invoices go out by hand, with a tick once each is sent.
 */
export default function InvoicesPage() {
  const t = useTranslations("admin.invoices");
  const locale = useLocale();
  const router = useRouter();
  const [month, setMonth] = useState<string | undefined>(undefined);
  const report = useQuery(api.creditPacks.invoicesForMonth, month ? { month } : {});
  const setSent = useMutation(api.creditPacks.setInvoiceSent);
  const action = useAdminAction({ scope: "admin-invoices" });
  const [search, setSearch] = useState("");

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase();
    return report?.rows.filter((row) => !term || row.companyName.toLowerCase().includes(term));
  }, [report, search]);
  const shown = report?.month ?? month;
  const totals = useMemo(() => {
    const all = report?.rows ?? [];
    return {
      total: all.reduce((sum, row) => sum + row.totalGBP, 0),
      plans: all.reduce((sum, row) => sum + row.planGBP, 0),
      onPlans: all.filter((row) => row.planGBP > 0).length,
      packs: all.reduce((sum, row) => sum + row.packGBP + row.extraGBP, 0),
      packCount: all.filter((row) => row.packGBP > 0).length + all.reduce((sum, row) => sum + row.extras, 0),
    };
  }, [report]);

  const tick = (companyId: Id<"companies">, sent: boolean) => {
    if (!shown) return;
    void action.run(() => setSent({ companyId, month: shown, sent }), { fallbackMessage: t("tickFailed") });
  };

  const download = () => {
    if (!report || !shown) return;
    const lines = [
      [t("columns.company"), t("columns.plan"), t("columns.pack"), t("columns.extra"), t("columns.total"), t("columns.sent")].map(csvCell).join(","),
      ...report.rows.map((row) => [row.companyName, row.planGBP, row.packGBP, row.extraGBP, row.totalGBP, row.sent ? t("yes") : t("no")].map(csvCell).join(",")),
    ];
    saveTextFile(`${lines.join("\n")}\n`, `invoices-${shown}.csv`);
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader divider icon={<ReceiptText className="w-6 h-6 text-brand" />} title={t("title")} description={t("description")} />
      <div className="flex flex-wrap items-center gap-3">
        <Select aria-label={t("month")} value={shown ?? ""} onChange={(next) => setMonth(next)} className="w-[200px]">
          {(report?.months ?? (shown ? [shown] : [])).map((one) => <option key={one} value={one}>{monthName(one, locale)}</option>)}
        </Select>
      </div>
      <FigureRow columns={3}>
        <Figure label={t("figures.total")} value={formatExactGBP(totals.total)} detail={t("figures.companies", { count: report?.rows.length ?? 0 })} />
        <Figure label={t("figures.plans")} value={formatExactGBP(totals.plans)} detail={t("figures.plansDetail", { count: totals.onPlans })} />
        <Figure label={t("figures.packs")} value={formatExactGBP(totals.packs)} detail={t("figures.packsDetail", { count: totals.packCount })} />
      </FigureRow>
      <DataTable
        rows={rows}
        rowKey={(row) => row.companyId}
        empty={{ icon: <ReceiptText className="w-8 h-8 text-muted/30" />, label: shown ? t("empty", { month: monthName(shown, locale) }) : "" }}
        search={{ value: search, onChange: setSearch, placeholder: t("search") }}
        cardHeader={
          <TableBar
            footer={{ isLoading: rows === undefined, totalCount: rows?.length ?? 0 }}
            noun="companies"
            actions={<DownloadButton label={t("download")} onClick={download} disabled={!report || report.rows.length === 0} />}
          />
        }
        onRowClick={(row) => router.push(`/admin/companies/${row.companyId}/plan`)}
        columns={[
          { key: "company", header: t("columns.company"), className: "min-w-[160px]", cell: (row) => <RecordLinkCell href={`/admin/companies/${row.companyId}/plan`} cut>{row.companyName}</RecordLinkCell> },
          { key: "plan", header: t("columns.plan"), align: "right", cell: (row) => <span className="font-mono text-[12px] tabular-nums">{formatExactGBP(row.planGBP)}</span> },
          {
            key: "pack",
            header: <span title={t("columns.packFull")}>{t("columns.pack")}</span>,
            align: "right",
            cell: (row) => <span className="font-mono text-[12px] tabular-nums">{row.packGBP > 0 ? formatExactGBP(row.packGBP) : t("noPack")}</span>,
          },
          {
            key: "extra",
            header: <span title={shown ? t("columns.extraFull", { month: monthBeforeName(shown, locale) }) : undefined}>{t("columns.extra")}</span>,
            align: "right",
            cell: (row) => <span className="font-mono text-[12px] tabular-nums">{formatExactGBP(row.extraGBP)}</span>,
          },
          { key: "total", header: t("columns.total"), align: "right", cell: (row) => <span className="font-mono text-[12px] tabular-nums text-foreground">{formatExactGBP(row.totalGBP)}</span> },
          {
            key: "sent",
            header: <span title={t("columns.sentFull")}>{t("columns.sent")}</span>,
            // Its own click only: ticking it never opens the company as the rest of the row does.
            cell: (row) => (
              <span onClick={(event) => event.stopPropagation()}>
                <Checkbox labelHidden label={t("sentFor", { company: row.companyName })} checked={row.sent} onChange={(sent) => tick(row.companyId, sent)} />
              </span>
            ),
          },
        ]}
      />
      <p className="text-[12px] text-secondary">{t("note")}</p>
    </div>
  );
}
