"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { Plus, Sparkles } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { PageHeader, PagePrimaryAction } from "@/src/ui/components/screens/PageHeader";
import { matchesSearchTerm, paginateItems } from "@/src/ui/components/screens/pagination";
import { formatContentDay as formatDay, formatContentMonth } from "../_components/contentDays";
import { TranslationStatus } from "../_components/ContentEditPage";

type GoogleUpdate = FunctionReturnType<typeof api.googleUpdates.listGoogleUpdates>[number];

const BASE = "/admin/content/google-updates";

/**
 * Admin → Content → Google updates (docs/plans/active/knowledge-news-and-
 * digest-plan.md, D6): entered by hand when Google announces one, each on its
 * own page. Each shows in News at once, and as a marker on every dated Sites
 * chart (phase 10).
 */
export default function GoogleUpdatesAdminPage() {
  const t = useTranslations("admin.googleUpdates");
  const router = useRouter();
  const updates = useQuery(api.googleUpdates.listGoogleUpdates, {});

  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const matching = updates?.filter((update) => matchesSearchTerm(search, [update.titleEn]));
  const paged = paginateItems(matching ?? [], page);
  const open = (update: GoogleUpdate) => router.push(`${BASE}/${update._id}`);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        divider
        icon={<Sparkles className="h-6 w-6 text-brand" />}
        title={t("title")}
        description={t("subtitle")}
        action={
          <PagePrimaryAction variant="brand" icon={<Plus className="h-4 w-4" />} onClick={() => router.push(`${BASE}/new`)}>
            {t("create")}
          </PagePrimaryAction>
        }
      />

      <DataTable
        rows={updates === undefined ? undefined : paged.items}
        rowKey={(update) => update._id}
        onRowClick={open}
        search={{
          value: search,
          onChange: (value) => {
            setSearch(value);
            setPage(1);
          },
          placeholder: t("searchPlaceholder"),
        }}
        empty={{ icon: <Sparkles className="h-8 w-8 text-muted/30" />, label: search ? t("noMatch") : t("empty") }}
        footer={{
          mode: "paged",
          page: paged.page,
          totalPages: paged.totalPages,
          totalCount: paged.totalItems,
          pageSize: paged.pageSize,
          isLoading: updates === undefined,
          onPageChange: setPage,
        }}
        columns={[
          {
            key: "title",
            header: t("columns.update"),
            cell: (update) => (
              <span className="flex flex-col gap-0.5">
                <span className="text-[13px] font-medium text-foreground">{update.titleEn}</span>
                <span className="line-clamp-1 text-[12px] text-secondary">{update.descriptionEn}</span>
              </span>
            ),
          },
          {
            key: "started",
            header: t("columns.started"),
            // Announced by Google and not released: its saved day is the announcement's, so it says when it starts instead.
            cell: (update) => (
              <span className="whitespace-nowrap text-[12px] text-foreground">
                {update.comingIn === null
                  ? formatDay(update.startedOn)
                  : update.comingIn ? t("startsIn", { month: formatContentMonth(update.comingIn) }) : t("notStarted")}
              </span>
            ),
          },
          {
            key: "finished",
            header: t("columns.finished"),
            cell: (update) => (
              <span className="text-[12px] text-secondary">
                {update.comingIn !== null ? null : update.finishedOn ? formatDay(update.finishedOn) : t("rollingOut")}
              </span>
            ),
          },
          { key: "translations", header: t("columns.translations"), cell: (update) => <TranslationStatus progress={update.translations} compact /> },
        ]}
      />
    </div>
  );
}
