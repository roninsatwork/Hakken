"use client";

import { countLine, datedHere } from "@/src/ui/components/charts/ChartUpdates";
import {
  CHART_SERIES_EMERALD,
  CHART_SERIES_VIOLET,
} from "@/src/ui/components/charts/chartPalette";
import { useParams } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import {
  Building2,
  Users,
  TrendingUp,
  Loader2,
  BrainCircuit,
  Network
} from "lucide-react";
import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import { motion } from "framer-motion";
import { CHART_CROSSHAIR, ChartTooltip } from "@/src/ui/components/charts/ChartTooltip";
import { ChartReveal, revealKey } from "@/src/ui/components/screens/ChartReveal";
import ChartExportWrapper from "@/src/ui/components/charts/ChartExportWrapper";
import { DatesMenu } from "@/src/ui/components/screens/DatesMenu";
import { useAdminDates } from "../../../../_components/useAdminDates";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { Leaderboard } from "@/src/ui/components/screens/Leaderboard";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { SectionBar } from "@/src/ui/components/screens/SectionBar";
import { IncompleteFiguresNotice } from "@/src/ui/components/screens/IncompleteFiguresNotice";

const DatedChart = dynamic(() => import("@/src/ui/components/charts/DatedChart").then((module) => module.DatedChart));
const AreaChart = dynamic(() => import("recharts").then((module) => module.AreaChart));
const Area = dynamic(() => import("recharts").then((module) => module.Area));
const XAxis = dynamic(() => import("recharts").then((module) => module.XAxis));
const YAxis = dynamic(() => import("recharts").then((module) => module.YAxis));
const CartesianGrid = dynamic(() => import("recharts").then((module) => module.CartesianGrid));
const RechartsTooltip = dynamic(() => import("recharts").then((module) => module.Tooltip));
const ResponsiveContainer = dynamic(() => import("recharts").then((module) => module.ResponsiveContainer));


type ProviderDistributionRow = {
  providerKey: string;
  calls: number;
  cost: number;
};

/** Provider names are brands; only the unknown bucket is copy and comes from the caller. */
function formatProviderName(providerKey: string, unknownLabel: string) {
  if (providerKey === "google") return "Google Vertex AI";
  if (providerKey === "openai") return "OpenAI";
  if (providerKey === "anthropic") return "Anthropic";
  if (providerKey === "openrouter") return "OpenRouter";
  if (providerKey === "unknown") return unknownLabel;
  return providerKey;
}

const ProviderUsageList = ({ providers }: { providers?: ProviderDistributionRow[] }) => {
  const t = useTranslations("admin.companyDetails.providerUsage");
  return (
    <section className="flex flex-col gap-[22px]">
      <SectionBar number={2} icon={<Network />} title={t("title")} description={t("subtitle")} />
      <div className="flex flex-col">
        {/* Unranked: this is every provider there is, not the leaders of a
            longer list, and numbering it would imply a race it is not in. */}
        <Leaderboard<ProviderDistributionRow>
          rows={providers ?? []}
          rowKey={(provider) => provider.providerKey}
          ranked={false}
          nameHeader={t("providerColumn")}
          name={(provider) => formatProviderName(provider.providerKey, t("unknownProvider"))}
          sub={(provider) => t("calls", { count: (provider.calls ?? 0).toLocaleString() })}
          empty={t("noData")}
          stats={[
            {
              key: "cost",
              header: t("costColumn"),
              cell: (provider) =>
                `$${(provider.cost ?? 0).toLocaleString("en-GB", { minimumFractionDigits: 4, maximumFractionDigits: 4 })}`,
            },
          ]}
        />
      </div>
    </section>
  );
};

export default function CompanyAiUsagePage() {
  const params = useParams();
  const companyId = params.id as Id<"companies">;
  const t = useTranslations('admin.companyDetails');

  const dates = useAdminDates();

  const data = useQuery(api.analytics.getCompanyMetrics, {
    companyId,
    ...dates.range,
  });

  const planStatus = useQuery(api.plans.getCompanyPlanStatus, { companyId });

  const getAggregationLabel = (agg: string) => {
    if (agg === "month") return t('aggregation.month');
    if (agg === "week") return t('aggregation.week');
    return t('aggregation.day');
  };

  return (
    <div className="flex flex-col gap-9 w-full pb-12 antialiased">
      <IncompleteFiguresNotice coverage={data?.coverage} />
      <PageHeader
        icon={<Building2 className="w-6 h-6 text-brand" />}
        title={t('aiUsageTitle')}
        description={t('aiUsageSubtitle')}
        action={
          <DatesMenu value={dates.choice} newest={null} onChange={dates.setChoice} />
        }
      />

      {/* Synchronized Loader */}
      {data === undefined ? (
        <div className="w-full h-[400px] flex items-center justify-center p-20">
          <Loader2 className="w-8 h-8 animate-spin text-brand opacity-80" />
        </div>
      ) : (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="flex flex-col gap-9 w-full"
        >
          <FigureRow>
            <Figure
              label={t('metrics.tokenVolume')}
              value={(data.aggregates.totalTokens ?? 0).toLocaleString()}
              detail={<span className="text-secondary">{t("metrics.tokensInOut", { input: (data.aggregates.totalInputTokens ?? 0).toLocaleString(), output: (data.aggregates.totalOutputTokens ?? 0).toLocaleString() })}</span>}
            />
            <Figure
              label={t("monthlyQuota")}
              value={(planStatus?.messagesUsed ?? 0).toLocaleString()}
              detail={
                <span className="text-secondary">
                  {planStatus
                    ? planStatus.messageLimit === -1
                      ? t("metrics.noLimit")
                      : t("metrics.limit", { limit: (planStatus.messageLimit ?? 0).toLocaleString() })
                    : t("metrics.loading")}
                </span>
              }
            />
            <Figure
              label={t("knowledgeAssets")}
              value={(data.aggregates.knowledgeDocuments ?? 0).toLocaleString()}
              detail={<span className="text-secondary">{t("knowledgeAssetsSub")}</span>}
            />
            <Figure
              label={t('metrics.activeIndividuals')}
              value={(data.aggregates.activeUsers ?? 0).toLocaleString()}
              detail={<span className="text-secondary">{t('metrics.loginsDesc')}</span>}
            />
          </FigureRow>

          {/* Main Analytical Dynamic Recharts Span */}
          <div className="flex flex-col gap-6">
            <ChartExportWrapper exportName={`company-${companyId}-daily`} className="w-full flex">
            <div className="w-full flex flex-col gap-[22px] min-h-[400px]">
              <SectionBar number={1} icon={<TrendingUp />} title={getAggregationLabel(data.aggregates.aggregationType)} />

              <div className="w-full min-h-[300px]">
                {data.timeline && data.timeline.length > 0 ? (
                  <DatedChart name="company-messages" xKey="date" rows={data.timeline} updates={{ source: datedHere(data.timeline, ({ internalMessages, externalMessages }) => ({ internalMessages, externalMessages })), lines: [countLine("internalMessages", t("internalExecutions"), (value) => value.toLocaleString("en-GB")), countLine("externalMessages", t("externalWidgetTraffic"), (value) => value.toLocaleString("en-GB"))] }}>
                    {({ top, axis, lengths }) => (
                      <ChartReveal replay={revealKey(data.timeline, "date")}>
                        <ResponsiveContainer width="100%" height={300} debounce={50}>
                          <AreaChart data={data.timeline} margin={{ top: top(5), right: 5, bottom: 5, left: 5 }}>
                            <defs>
                              <linearGradient id="colorInternal" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor={CHART_SERIES_VIOLET} stopOpacity={0.1} />
                                <stop offset="95%" stopColor={CHART_SERIES_VIOLET} stopOpacity={0} />
                              </linearGradient>
                              <linearGradient id="colorExternal" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor={CHART_SERIES_EMERALD} stopOpacity={0.1} />
                                <stop offset="95%" stopColor={CHART_SERIES_EMERALD} stopOpacity={0} />
                              </linearGradient>
                            </defs>
                            <XAxis {...axis}
                              dataKey="date"
                              axisLine={false}
                              tickLine={false}
                              tick={{ fontSize: 11, fill: '#888888' }}
                              dy={10}
                            />
                            <YAxis
                              yAxisId="left"
                              axisLine={false}
                              tickLine={false}
                              tick={{ fontSize: 11, fill: '#888888' }}
                              width={40}
                            />
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ffffff10" />
                            <RechartsTooltip
                              cursor={CHART_CROSSHAIR}
                              content={
                                <ChartTooltip
                                  seriesLabel={(entry) =>
                                    entry.dataKey === "internalMessages" ? t("internalExecutions") : t("externalWidgetTraffic")
                                  }
                                />
                              }
                            />

                            {/* No entrance animation: it can wedge and render the series as nothing — see GovernanceRunsChart.tsx. */}
                            <Area isAnimationActive={false}
                              yAxisId="left"
                              type="monotone"
                              dataKey="internalMessages"
                              stroke={CHART_SERIES_VIOLET}
                              strokeWidth={3}
                              fillOpacity={1}
                              fill="url(#colorInternal)"
                            />
                            <Area isAnimationActive={false}
                              yAxisId="left"
                              type="monotone"
                              dataKey="externalMessages"
                              stroke={CHART_SERIES_EMERALD}
                              strokeWidth={3}
                              fillOpacity={1}
                              fill="url(#colorExternal)"
                            />
                            {lengths}
                          </AreaChart>
                        </ResponsiveContainer>
                      </ChartReveal>
                    )}
                  </DatedChart>
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center text-muted opacity-50 relative z-10 bottom-8">
                    <AreaChart className="w-12 h-12 mb-3" />
                    <span className="text-[12px]">{t('chart.noData')}</span>
                  </div>
                )}
              </div>
            </div>
            </ChartExportWrapper>
          </div>

          <ProviderUsageList providers={data.providerDistribution} />

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="flex flex-col gap-[22px]">
              <SectionBar number={3} icon={<Users />} title={t('leaderboard.title')} />
              <div className="flex flex-col">
                <Leaderboard
                  rows={data.topUsers}
                  rowKey={(user) => user.id}
                  nameHeader={t('leaderboard.personColumn')}
                  name={(user) => user.name}
                  sub={(user) => user.email}
                  avatar={{ src: (user) => user.image }}
                  empty={t('leaderboard.empty')}
                  stats={[
                    {
                      key: "actions",
                      header: t('leaderboard.actions'),
                      cell: (user) => (user.messages ?? 0).toLocaleString(),
                    },
                  ]}
                />
              </div>
            </section>

            <section className="flex flex-col gap-[22px]">
              <SectionBar number={4} icon={<BrainCircuit />} title={t('leaderboard.orchestratorsTitle')} />
              <div className="flex flex-col">
                <Leaderboard
                  rows={data.topAgents}
                  rowKey={(agent) => agent.id}
                  nameHeader={t('leaderboard.agentColumn')}
                  name={(agent) => agent.name}
                  sub={() => t('leaderboard.agentType')}
                  avatar={{ src: (agent) => agent.avatar }}
                  empty={t('leaderboard.empty')}
                  stats={[
                    {
                      key: "actions",
                      header: t('leaderboard.actions'),
                      cell: (agent) => (agent.interactions ?? 0).toLocaleString(),
                    },
                  ]}
                />
              </div>
            </section>
          </div>

        </motion.div>
      )}
    </div>
  );
}
