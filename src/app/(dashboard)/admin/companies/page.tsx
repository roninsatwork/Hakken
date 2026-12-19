"use client";

import { api } from "@/convex/_generated/api";
import { useState } from "react";
import {
  Building2,
  Plus,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useServerPagedTable } from "@/src/hooks/useServerPagedTable";
import {
  PageHeader,
  PagePrimaryAction,
} from "@/src/ui/components/screens/PageHeader";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { toneForStatus } from "@/src/ui/components/screens/statusTone";
import {
  TABLE_PAGE_SIZE,
} from "@/src/ui/components/screens/pagination";
import { useRunFormat } from "@/src/app/(dashboard)/admin/companies/[id]/websites/runs/runFormat";

export default function CompaniesPage() {
  const router = useRouter();
  const t = useTranslations('admin.companies');
  // A collection's status in the words its own Collection runs screens use.
  const tCollection = useTranslations("admin.seoCollection");
  const { when } = useRunFormat();

  const [searchTerm, setSearchTerm] = useState("");

  const itemsPerPage = TABLE_PAGE_SIZE;
  // The house footer — Previous, Page X of Y, Next — over a query that still
  // pages on the server.
  const companiesTable = useServerPagedTable(
    api.companies.getPaginatedCompanies,
    { searchTerm },
    itemsPerPage
  );
  const paginatedCompanies = companiesTable.rows;
  const isLoading = companiesTable.isLoading;

  const handleSearch = (v: string) => {
    setSearchTerm(v);
  };


  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        divider
        icon={<Building2 className="w-6 h-6 text-brand" />}
        title={t('title')}
        description={t('subtitle')}
        action={
          <PagePrimaryAction variant="brand" icon={<Plus className="w-4 h-4" />} onClick={() => router.push("/admin/companies/new")}>
            {t('newCompany')}
          </PagePrimaryAction>
        }
      />

      {/* Table */}
      <DataTable
        rows={isLoading ? undefined : paginatedCompanies}
        rowKey={(company) => company._id}
        search={{ value: searchTerm, onChange: handleSearch, placeholder: t('searchPlaceholder') }}
        onRowClick={(company) => router.push(`/admin/companies/${company._id}`)}
        empty={{ icon: <Building2 className="w-8 h-8 text-muted/30" />, label: t('emptyState') }}
        footer={{
          mode: "paged",
          page: companiesTable.page,
          totalPages: companiesTable.totalPages,
          totalCount: companiesTable.loadedCount,
          pageSize: itemsPerPage,
          isLoading: companiesTable.isBusy,
          onPageChange: companiesTable.goToPage,
          labels: { empty: t('emptyState') },
        }}
        columns={[
          {
            key: "name",
            header: t('tenantName'),
            cell: (company) => (
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 border border-line flex items-center justify-center text-foreground font-semibold text-[13px]">
                  {company.name.charAt(0).toUpperCase()}
                </div>
                <span className="font-medium text-[13px] text-foreground block leading-tight">
                  {company.name}
                </span>
              </div>
            ),
          },
          {
            key: "collection",
            header: t('collection'),
            cell: (company) => (
              // Each website has its own day (monthly-collection-plan-2026-11-30.md), so the company has no schedule line.
              <StatusLabel tone={company.collection.isActive ? "success" : "neutral"}>
                {company.collection.isActive ? t('collectionOn') : t('collectionOff')}
              </StatusLabel>
            ),
          },
          {
            key: "lastCollection",
            header: t('lastCollection'),
            cell: (company) => company.collection.last ? (
              <span className="flex flex-col gap-1.5">
                <span className="text-[12px] text-foreground">{when(company.collection.last.startedAt)}</span>
                <StatusLabel tone={toneForStatus(company.collection.last.status)}>
                  {tCollection(`status.${company.collection.last.status}`)}
                </StatusLabel>
              </span>
            ) : (
              <span className="text-[12px] text-secondary">{t('neverCollected')}</span>
            ),
          },
          {
            key: "nextCollection",
            header: t('nextCollection'),
            cell: (company) => company.collection.nextAt !== null ? (
              <span className="text-[12px] text-foreground">{when(company.collection.nextAt)}</span>
            ) : (
              <span className="text-[12px] text-secondary">
                {company.collection.nextWhy === "NOT_SCHEDULED" ? t('notScheduled') : t('collectionOff')}
              </span>
            ),
          },
          {
            key: "users",
            header: t('assignedUsers'),
            cell: (company) => (
              <TagLabel>
                {t('users', { count: company.userCount || 0 })}{company.userCountIsCapped ? "+" : ""}
              </TagLabel>
            ),
          },
        ]}
      />

    </div>
  );
}
