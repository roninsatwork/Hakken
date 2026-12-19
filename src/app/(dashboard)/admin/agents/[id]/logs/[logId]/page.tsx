"use client";

import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { use, useState } from "react";
import { FileText, Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { CodeBlock } from "@/src/ui/components/screens/CodeBlock";
import { Select } from "@/src/ui/components/screens/Select";

export default function ExecutionTraceDetailPage({ params }: { params: Promise<{ id: Id<"agents">, logId: Id<"agentLogs"> }> }) {
  const t = useTranslations("admin.agents.details.logs.detail");
  const unwrappedParams = use(params);
  const agentId = unwrappedParams.id;
  const logId = unwrappedParams.logId;

  const log = useQuery(api.agentLogs.getLogById, { id: logId });
  
  const [activeTab, setActiveTab] = useState<"payload" | "config">("payload");

  if (log === undefined) {
    return (
      <div className="flex w-full min-h-[40vh] items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-muted" />
      </div>
    );
  }

  if (log === null) {
    return (
      <div className="flex w-full min-h-[40vh] items-center text-destructive">
        {t("notFound")}
      </div>
    );
  }

  const isFailed = log.interactionType.toUpperCase().includes("ERROR") || log.interactionType.toUpperCase().includes("FAIL");
  const formattedDate = new Date(log.createdAt).toLocaleString("en-GB", { 
    day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" 
  });

  return (
    <div className="flex flex-col gap-6 w-full h-full pb-10 animate-in fade-in duration-300 min-h-0">
      
      {/* A record's page: the kit's header, its way back on a quiet row above the title. */}
      <DetailHeader
        back={{ label: t("back"), href: `/admin/agents/${agentId}/logs` }}
        icon={<FileText className="w-6 h-6 text-brand" />}
        title={t("title")}
        description={t("recorded", { date: formattedDate })}
        pills={
          <StatusLabel tone={isFailed ? "danger" : "success"} size="md">
            {log.interactionType}
          </StatusLabel>
        }
      />

      {/* Which half of the call to show: a drop-down, never a row of tabs that switches the view (AGENTS.md, "No view
          switches"). The block has its own Copy. */}
      <Select
        value={activeTab}
        onChange={(next) => setActiveTab(next as "payload" | "config")}
        className="self-start"
        chip={{ label: t("showLabel"), choice: activeTab === "payload" ? t("tabs.payload") : t("tabs.config"), changed: false }}
      >
        <option value="payload">{t("tabs.payload")}</option>
        <option value="config">{t("tabs.config")}</option>
      </Select>

      <CodeBlock
        label={activeTab === "payload" ? t("tabs.payload") : t("tabs.config")}
        value={activeTab === "payload" ? log.responseContent : log.promptContent}
        className="flex-1 min-h-0"
      />

    </div>
  );
}
