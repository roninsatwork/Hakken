"use client";

import { useState } from "react";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import {
  BrainCircuit,
  Plus,
} from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { SearchBar } from "@/src/ui/components/screens/Table";
import { AdminRulesTable } from "@/src/app/(dashboard)/admin/_components/AdminRulesTable";
import { TABLE_PAGE_SIZE } from "@/src/ui/components/screens/pagination";
import useDebounce from "@/src/hooks/useDebounce";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { buttonClasses } from "@/src/ui/components/screens/Button";
import { ControlsBox } from "@/src/ui/components/screens/ControlsBox";



export default function RulesDashboard() {
  const t = useTranslations("ai.rules");

  const [searchTerm, setSearchTerm] = useState("");
  const debouncedSearch = useDebounce(searchTerm, 400);
  const [page, setPage] = useState(1);
  const pageSize = TABLE_PAGE_SIZE;


  const handleSearchChange = (value: string) => {
    setSearchTerm(value);
    setPage(1);
  };

  const rulesData = useQuery(api.aiRules.getOffsetPaginatedRules, {
    searchTerm: debouncedSearch,
    page,
    pageSize
  });

  const isLoading = rulesData === undefined;
  const filteredRules = rulesData?.data || [];
  const totalCount = rulesData?.totalCount || 0;
  const totalPages = rulesData?.totalPages || 1;


  return (
    <div className="flex flex-col gap-6 w-full pb-12">
      {/* Header Area */}
      <PageHeader
        icon={<BrainCircuit className="w-6 h-6 text-brand" />}
        title={t("title")}
        description={t("subtitle")}
        action={
          <Link
            href="/admin/ai/rules/new"
            className={buttonClasses("brand")}
          >
            <Plus className="w-4 h-4" />
            <span>{t("addRule")}</span>
          </Link>
        }
      />
      {/* The search in a box of its own above the table, with a gap (docs/design-system/components/ControlsBox). */}
      <ControlsBox search={<SearchBar value={searchTerm} onChange={handleSearchChange} placeholder={t("searchPlaceholder")} />} />

      <AdminRulesTable
        rules={filteredRules}
        isLoading={isLoading}
        emptyIcon={<BrainCircuit className="w-8 h-8 text-muted/30" />}
        emptyLabel={t("status.noRules")}
        page={page}
        totalPages={totalPages}
        totalCount={totalCount}
        pageSize={pageSize}
        onPageChange={setPage}
        getRowHref={(rule) => `/admin/ai/rules/${rule._id}`}
        labels={{
          priority: t("table.priority"),
          rule: t("table.rule"),
          status: t("table.status"),
          on: t("status.on"),
          off: t("status.off"),
        }}
      />
    </div>
  );
}
