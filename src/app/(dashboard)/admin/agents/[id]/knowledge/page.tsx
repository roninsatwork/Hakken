"use client";

import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Library } from "lucide-react";
import type { Id } from "@/convex/_generated/dataModel";
import { KnowledgeManager } from "@/src/app/(dashboard)/admin/_features/knowledge/KnowledgeManager";

export default function AgentKnowledgePage() {
  const t = useTranslations("admin.agents.details.knowledge.agent");
  const params = useParams();
  const agentId = params.id as Id<"agents">;

  return (
    <KnowledgeManager
      scope={{ type: "agent", agentId }}
      header={(
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <PageHeader icon={<Library className="w-6 h-6 text-brand" />} title={t("headerTitle")} description={t("headerDescription")} />
        </div>
      )}
      emptyDocumentDescription={t("emptyDescription")}
      deleteDocumentDescription={(title) => t.rich("deleteDescription", {
        title: title ?? "",
        highlight: (chunks) => <strong>{chunks}</strong>,
      })}
    />
  );
}
