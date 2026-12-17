"use client";

import { useAdminDates } from "../../_components/useAdminDates";
import { useQuery } from "convex/react";
import { motion } from "framer-motion";
import { Loader2 } from "lucide-react";
import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";

import { api } from "@/convex/_generated/api";
import { AICostLeaderboards } from "./_components/AICostLeaderboards";
import { AICostsHeader } from "./_components/AICostsHeader";
import { AICostsMetricGrid } from "./_components/AICostsMetricGrid";
import type { AICostsData } from "./_components/types";
import { IncompleteFiguresNotice } from "@/src/ui/components/screens/IncompleteFiguresNotice";

const AICostDistributionCharts = dynamic(() =>
  import("./_components/AICostDistributionCharts").then((module) => module.AICostDistributionCharts),
);
const AICostTimelineChart = dynamic(() =>
  import("./_components/AICostTimelineChart").then((module) => module.AICostTimelineChart),
);

export default function AICostsDashboard() {
  const dates = useAdminDates();

  const t = useTranslations("ai.costs");
  const adminOverview = useTranslations("admin.overview");

  const data = useQuery(api.analytics.getGlobalAnalytics, dates.range) as AICostsData | undefined;

  const getAggregationLabel = (aggregationType: string) => {
    if (aggregationType === "month") return adminOverview("charts.monthly") || t("aggregation.month");
    if (aggregationType === "week") return adminOverview("charts.weekly") || t("aggregation.week");
    return adminOverview("charts.daily") || t("aggregation.day");
  };

  return (
    <div className="flex flex-col gap-8 w-full pb-12 antialiased">
      <IncompleteFiguresNotice coverage={data?.coverage} />
      <AICostsHeader
        dates={dates.choice}
        onDatesChange={dates.setChoice}
        subtitle={t("subtitle")}
        title={t("title")}
      />
      {data === undefined ? (
        <div className="w-full h-[400px] flex items-center justify-center p-20">
          <Loader2 className="w-8 h-8 animate-spin text-brand opacity-80" />
        </div>
      ) : (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col gap-8 w-full">
          <AICostTimelineChart
            aggregationLabel={getAggregationLabel(data.aggregates.aggregationType)}
            noDataLabel={adminOverview("charts.noData")}
            t={t}
            timeline={data.timeline}
          />
          <AICostsMetricGrid aggregates={data.aggregates} t={t} />
          <AICostDistributionCharts
            modelDistribution={data.modelDistribution}
            providerDistribution={data.providerDistribution}
            timeline={data.timeline}
          />
          <AICostLeaderboards
            adminOverview={adminOverview}
            topAgents={data.topAgents}
            topCompanies={data.topCompanies}
            topUsers={data.topUsers}
          />
        </motion.div>
      )}
    </div>
  );
}
