"use client";

import type { Id } from "@/convex/_generated/dataModel";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { CompactList } from "@/src/ui/components/screens/CompactList";
import { Notice } from "@/src/ui/components/screens/Notice";
import { SectionBar } from "@/src/ui/components/screens/SectionBar";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import type { StatusTone } from "@/src/ui/components/screens/statusTone";
import { AlertTriangle, Sparkles } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";

type AreaState = "NEEDS_ATTENTION" | "SET_HERE" | "NOT_CONFIGURED";

export type Area = {
  key: string;
  label: string;
  state: AreaState;
  summary: string;
  action?: string;
  href: string;
};

export type CompanyAiReadiness = {
  state: string;
  needsAttentionCount: number;
  areas: Area[];
};

const STATE_ORDER: Record<AreaState, number> = {
  NEEDS_ATTENTION: 0,
  SET_HERE: 1,
  NOT_CONFIGURED: 2,
};

function getStateLabelKey(state: AreaState) {
  if (state === "NEEDS_ATTENTION") return "stateNeedsAttention";
  if (state === "SET_HERE") return "stateSetHere";
  return "stateNotConfigured";
}

function getStateTone(state: AreaState): StatusTone {
  if (state === "NEEDS_ATTENTION") return "warning";
  if (state === "SET_HERE") return "success";
  return "neutral";
}

export default function CompanyAiOverviewContent({
  companyId,
  readiness,
}: {
  companyId: Id<"companies">;
  readiness: CompanyAiReadiness;
}) {
  const t = useTranslations("admin.companyDetails.aiOverview");
  const sortedAreas = [...readiness.areas].sort((a, b) => STATE_ORDER[a.state] - STATE_ORDER[b.state]);
  const needsAttention = sortedAreas.filter((area) => area.state === "NEEDS_ATTENTION");
  const isReady = readiness.state === "READY";
  const linkTo = (href: string) => `/admin/companies/${companyId}${href}`;

  return (
    <>
      <PageHeader
        icon={<Sparkles className="h-6 w-6 text-brand" />}
        title={t("headerTitle")}
        description={t("headerDescription")}
      />
      <Notice tone={isReady ? "done" : "warning"}>
        <span className="font-medium">{isReady ? t("ready") : t("needsAttention")}</span>{" "}
        <span className="text-secondary">
          {isReady
            ? t("nothingNeedsAttention")
            : t("areasCount", { count: readiness.needsAttentionCount, total: readiness.areas.length })}
        </span>
      </Notice>

      <p className="text-[13px] leading-relaxed text-secondary">{t("intro")}</p>

      {needsAttention.length > 0 && (
        <section className="flex flex-col gap-[22px]">
          <SectionBar number={1} icon={<AlertTriangle />} title={t("fixFirst")} />
          <CompactList
            framed
            density="tight"
            rows={needsAttention}
            rowKey={(area) => area.key}
            empty={null}
            rowLink={{ href: (area) => linkTo(area.href), label: (area) => area.label }}
            columns={[
              {
                key: "area",
                cell: (area) => (
                  <span className="flex flex-col gap-0.5">
                    <span className="text-[13px] font-medium text-foreground">{area.label}</span>
                    <span className="text-[13px] leading-relaxed text-secondary">{area.summary}</span>
                  </span>
                ),
              },
              {
                key: "action",
                align: "right",
                className: "whitespace-nowrap text-[13px] text-foreground",
                cell: (area) => area.action,
              },
            ]}
          />
        </section>
      )}

      <DataTable
        rows={sortedAreas}
        rowKey={(area) => area.key}
        empty={{ icon: <Sparkles className="h-8 w-8 text-muted/30" />, label: t("empty") }}
        footer={{
          mode: "paged",
          page: 1,
          totalPages: 1,
          totalCount: sortedAreas.length,
          pageSize: Math.max(sortedAreas.length, 1),
          isLoading: false,
          onPageChange: () => {},
          labels: {
            empty: t("empty"),
            showing: (_start, _end, total) => t("showing", { count: total }),
          },
        }}
        columns={[
          {
            key: "area",
            header: t("columnArea"),
            className: "w-[24%]",
            cell: (area) => (
              <Link href={linkTo(area.href)} className="text-[13px] text-foreground transition-colors hover:text-brand">
                {area.label}
              </Link>
            ),
          },
          {
            key: "summary",
            header: t("columnSummary"),
            className: "w-[47%]",
            cell: (area) => <span className="text-[13px] leading-relaxed text-secondary">{area.summary}</span>,
          },
          {
            key: "state",
            header: t("columnState"),
            className: "w-[29%]",
            cell: (area) => (
              <StatusLabel tone={getStateTone(area.state)}>
                {t(getStateLabelKey(area.state))}
              </StatusLabel>
            ),
          },
        ]}
      />
    </>
  );
}
