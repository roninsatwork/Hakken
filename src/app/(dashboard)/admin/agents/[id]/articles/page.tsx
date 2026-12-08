"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { BookOpen } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { TABLE_PAGE_SIZE } from "@/src/ui/components/screens/pagination";
import { CUT_COLUMN, RecordLinkCell } from "@/src/app/(dashboard)/app/sites/_components/SiteCells";
import { TeachingStateLabel, teachingArticleHref } from "@/src/app/(dashboard)/admin/content/_components/TeachesAgentsTick";

/**
 * An agent's Articles page (topical-authority-cheap-plan-2026-12-08.md): the
 * Knowledge articles ticked Teaches the agents, each opening its own page,
 * where it is ticked or unticked. One tick teaches the whole app through the
 * global wiki, so every agent lists the same articles, the Topical Authority
 * agent among them, and the heading says so.
 */
export default function AgentArticlesPage() {
  const t = useTranslations("admin.teachesAgents.agentPage");
  const tKnowledge = useTranslations("admin.knowledgeArticles");
  const router = useRouter();
  const rows = useQuery(api.knowledgeTeaching.listTeachingArticles, {});
  const [page, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil((rows?.length ?? 0) / TABLE_PAGE_SIZE));
  const shown = rows?.slice((page - 1) * TABLE_PAGE_SIZE, page * TABLE_PAGE_SIZE);

  return (
    <div className="flex w-full flex-col gap-5 pb-12">
      <PageHeader icon={<BookOpen className="h-6 w-6 text-brand" />} title={t("title")} description={t("description")} />
      <DataTable
        rows={shown}
        rowKey={(row) => row.articleId}
        onRowClick={(row) => router.push(teachingArticleHref(row))}
        empty={{ icon: <BookOpen className="h-8 w-8 text-muted/30" />, label: t("empty") }}
        footer={{
          mode: "paged",
          page,
          totalPages,
          totalCount: rows?.length ?? 0,
          pageSize: TABLE_PAGE_SIZE,
          isLoading: rows === undefined,
          onPageChange: setPage,
        }}
        columns={[
          {
            key: "title",
            header: tKnowledge("columns.article"),
            className: `${CUT_COLUMN.first} min-w-[160px]`,
            cell: (row) => <RecordLinkCell href={teachingArticleHref(row)} cut>{row.title}</RecordLinkCell>,
          },
          {
            key: "from",
            header: tKnowledge("columns.from"),
            cell: (row) => <span className="whitespace-nowrap text-[13px] text-foreground">{row.kind === "OURS" ? tKnowledge("from.ours") : row.fromName}</span>,
          },
          {
            key: "words",
            header: tKnowledge("columns.words"),
            align: "right",
            cell: (row) => <span className="font-mono text-[12px] tabular-nums">{row.words.toLocaleString("en-GB")}</span>,
          },
          { key: "state", header: tKnowledge("columns.status"), cell: (row) => <TeachingStateLabel state={row.state} /> },
        ]}
      />
    </div>
  );
}
