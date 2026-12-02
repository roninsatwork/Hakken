"use client";

import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { useState } from "react";
import { CreditCard, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import { PageHeader, PagePrimaryAction } from "@/src/ui/components/screens/PageHeader";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { RecordLinkCell } from "@/src/app/(dashboard)/app/sites/_components/SiteCells";
import { formatExactGBP } from "@/src/lib/currency";
import { useServerPagedTable } from "@/src/hooks/useServerPagedTable";
import { TABLE_PAGE_SIZE } from "@/src/ui/components/screens/pagination";

/**
 * Admin → Settings → Plans (plans-and-credit-packs-plan-2026-12-02.md, the Plans board): one lean row a plan, each
 * opening its own page. The pop-up that edited a plan here is gone: a form is a page.
 */
export default function PlansPage() {
  const t = useTranslations("admin.plansPage");
  const router = useRouter();
  const [search, setSearch] = useState("");
  // A page of plans at a time, searched on the server, as every admin list is.
  const plans = useServerPagedTable(api.plans.getPaginatedPlans, { searchTerm: search }, TABLE_PAGE_SIZE);
  const rows = plans.isLoading ? undefined : plans.rows;
  const counts = useQuery(api.plans.planCompanyCounts, rows && rows.length > 0 ? { planIds: rows.map((plan) => plan._id) } : "skip");
  const companiesOn = new Map(counts?.map((row) => [row.planId, row.companies]));

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        divider
        icon={<CreditCard className="w-6 h-6 text-brand" />}
        title={t("title")}
        description={t("description")}
        action={
          <PagePrimaryAction variant="brand" icon={<Plus className="w-4 h-4" />} onClick={() => router.push("/admin/settings/plans/new")}>
            {t("add")}
          </PagePrimaryAction>
        }
      />
      <DataTable
        rows={rows}
        rowKey={(plan) => plan._id}
        empty={{ icon: <CreditCard className="w-8 h-8 text-muted/30" />, label: t("empty") }}
        search={{ value: search, onChange: setSearch, placeholder: t("search") }}
        cardHeader={<TableBar footer={{ isLoading: plans.isBusy, totalCount: plans.loadedCount }} noun="plans" />}
        footer={{
          mode: "paged",
          page: plans.page,
          totalPages: plans.totalPages,
          totalCount: plans.loadedCount,
          pageSize: TABLE_PAGE_SIZE,
          isLoading: plans.isBusy,
          onPageChange: plans.goToPage,
          labels: { empty: t("empty") },
        }}
        onRowClick={(plan) => router.push(`/admin/settings/plans/${plan._id}`)}
        columns={[
          {
            key: "name",
            header: t("columns.plan"),
            className: "min-w-[160px]",
            cell: (plan) => <RecordLinkCell href={`/admin/settings/plans/${plan._id}`} cut>{plan.name}</RecordLinkCell>,
          },
          {
            key: "price",
            header: <span title={t("columns.priceFull")}>{t("columns.price")}</span>,
            align: "right",
            cell: (plan) => <span className="font-mono text-[12px] tabular-nums">{formatExactGBP(plan.priceGBP)}</span>,
          },
          {
            key: "features",
            header: <span title={t("columns.featuresFull")}>{t("columns.features")}</span>,
            align: "right",
            cell: (plan) => <span className="font-mono text-[12px] tabular-nums">{plan.grantedModules?.length ?? 0}</span>,
          },
          {
            key: "companies",
            header: t("columns.companies"),
            align: "right",
            cell: (plan) => <span className="font-mono text-[12px] tabular-nums">{companiesOn.get(plan._id) ?? "…"}</span>,
          },
          {
            key: "status",
            header: t("columns.status"),
            cell: (plan) => <StatusLabel tone={plan.isActive ? "success" : "neutral"}>{plan.isActive ? t("inUse") : t("switchedOff")}</StatusLabel>,
          },
        ]}
      />
    </div>
  );
}
