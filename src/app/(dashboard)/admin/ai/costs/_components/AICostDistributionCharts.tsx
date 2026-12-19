import { motion } from "framer-motion";
import { DatedChart } from "@/src/ui/components/charts/DatedChart";
import { countLine, datedHere, together } from "@/src/ui/components/charts/ChartUpdates";
import { useTranslations } from "next-intl";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { BarChart3, Network, PieChart as PieChartIcon } from "lucide-react";
import ChartExportWrapper from "@/src/ui/components/charts/ChartExportWrapper";
import { CHART_CURSOR, ChartTooltip } from "@/src/ui/components/charts/ChartTooltip";
import { ChartReveal, revealKey } from "@/src/ui/components/screens/ChartReveal";
import { SectionBar } from "@/src/ui/components/screens/SectionBar";
import {
  CHART_SERIES_BLUE,
  CHART_SERIES_EMERALD,
  CHART_SERIES_PALETTE,
} from "@/src/ui/components/charts/chartPalette";
import type { ModelDistributionRow, ProviderDistributionRow, TimelinePoint } from "./types";
import { foldSmallSlices, formatTokenAxisTick } from "./costFormatters";

/**
 * Both sequences are slices of the canonical order, so no chart can be given
 * an adjacent red/green pair without that order changing first.
 *
 * These were hand-written lists, and the model one opened emerald then rose —
 * the first two slices of the one pie on the platform, in the pair the owner
 * cannot tell apart. Reordering the canonical palette on 2026-08-26 did not
 * reach them, because nothing imported it: the fix was real and landed
 * somewhere nothing used. Deriving both from it is what makes the reorder mean
 * something.
 *
 * The provider list is a rotation rather than the same slice, so the two
 * charts beside each other stay distinguishable from one another.
 */
const MODEL_COLORS = CHART_SERIES_PALETTE.slice(0, 6);
const PROVIDER_COLORS = [
  ...CHART_SERIES_PALETTE.slice(4),
  ...CHART_SERIES_PALETTE.slice(0, 2),
];

/**
 * Provider names are brands and stay as written; only the bucket for calls
 * whose provider is no longer known is copy, so only it goes through the
 * catalogue.
 */
function formatProviderName(providerKey: string, unknownLabel: string) {
  if (providerKey === "google") return "Google Vertex AI";
  if (providerKey === "openai") return "OpenAI";
  if (providerKey === "anthropic") return "Anthropic";
  if (providerKey === "openrouter") return "OpenRouter";
  if (providerKey === "unknown") return unknownLabel;
  return providerKey;
}

function withProviderNames(providerDistribution: ProviderDistributionRow[] | undefined, unknownLabel: string) {
  return providerDistribution?.map((provider) => ({
    ...provider,
    name: formatProviderName(provider.providerKey, unknownLabel),
  }));
}

type AICostDistributionChartsProps = {
  modelDistribution?: ModelDistributionRow[];
  providerDistribution?: ProviderDistributionRow[];
  timeline?: TimelinePoint[];
};

export function AICostDistributionCharts({ modelDistribution, providerDistribution, timeline }: AICostDistributionChartsProps) {
  const t = useTranslations("ai.costs.distribution");
  const providerChartData = withProviderNames(providerDistribution, t("unknownProvider"));
  // The biggest five use cases and one slice for the rest: the pie has six colours. No legend on
  // either pie — the hover names the slice (Anthony, 2026-10-29).
  const modelChartData = modelDistribution ? foldSmallSlices(modelDistribution, MODEL_COLORS.length, (count) => t("other", { count })) : [];

  const tu = useTranslations("sites.googleUpdates");
  const tokenLines = [countLine("inputTokens", t("inputSeries"), formatTokenAxisTick), countLine("outputTokens", t("outputSeries"), formatTokenAxisTick)];
  return (
    <div className="flex flex-col gap-6 mt-2">
      {/* Every chart full width, one under the other (AGENTS.md, "No half-width charts"). They stood three abreast. */}
      <div className="flex flex-col gap-9">
        <ChartExportWrapper exportName="ai-model-logistics" className="flex w-full flex-col">
          <motion.section
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.55 }}
            className="flex flex-col gap-[22px] w-full"
          >
            <SectionBar number={2} icon={<PieChartIcon />} title={t("modelTitle")} description={t("modelSub")} />
            <div className="h-[260px] min-h-[260px] w-full flex items-center justify-center">
              {!modelDistribution || modelDistribution.length === 0 ? (
                <div className="text-center text-[13px] text-secondary">
                  {t("noData")}
                </div>
              ) : (
                <ChartReveal replay={revealKey(modelChartData, "name")} motion="fade">
                  <ResponsiveContainer width="100%" height={260} debounce={50}>
                    <PieChart>
                      {/* No entrance animation: it can wedge and render the series as nothing — see GovernanceRunsChart.tsx. */}
                      <Pie isAnimationActive={false}
                        data={modelChartData}
                        cx="50%"
                        cy="50%"
                        innerRadius={76}
                        outerRadius={100}
                        paddingAngle={5}
                        dataKey="calls"
                        stroke="none"
                      >
                        {modelChartData.map((_, index) => (
                          <Cell key={`cell-${index}`} fill={MODEL_COLORS[index % MODEL_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        content={
                          <ChartTooltip
                            title={(_, entries) => String(entries[0]?.name ?? "")}
                            seriesLabel={() => t("callsUnit")}
                          />
                        }
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </ChartReveal>
              )}
            </div>
          </motion.section>
        </ChartExportWrapper>

        <ChartExportWrapper exportName="ai-provider-distribution" className="flex w-full flex-col">
          <motion.section
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.6 }}
            className="flex flex-col gap-[22px] w-full"
          >
            <SectionBar number={3} icon={<Network />} title={t("providerTitle")} description={t("providerSub")} />
            <div className="h-[260px] min-h-[260px] w-full flex items-center justify-center">
              {!providerChartData || providerChartData.length === 0 ? (
                <div className="text-center text-[13px] text-secondary">
                  {t("noData")}
                </div>
              ) : (
                <ChartReveal replay={revealKey(providerChartData, "name")} motion="fade">
                  <ResponsiveContainer width="100%" height={260} debounce={50}>
                    <PieChart>
                      <Pie isAnimationActive={false}
                        data={providerChartData}
                        cx="50%"
                        cy="50%"
                        innerRadius={76}
                        outerRadius={100}
                        paddingAngle={5}
                        dataKey="cost"
                        nameKey="name"
                        stroke="none"
                      >
                        {providerChartData.map((_, index) => (
                          <Cell key={`provider-cell-${index}`} fill={PROVIDER_COLORS[index % PROVIDER_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        content={<ChartTooltip formatValue={(value) => `$${value.toFixed(4)}`} />}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </ChartReveal>
              )}
            </div>
          </motion.section>
        </ChartExportWrapper>

        <ChartExportWrapper exportName="ai-token-flux" className="flex w-full flex-col">
          <motion.section
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.65 }}
            className="flex flex-col gap-[22px] w-full"
          >
            <SectionBar number={4} icon={<BarChart3 />} title={t("tokenTitle")} description={t("tokenSub")} />
            <div className="min-h-[260px] w-full flex items-center justify-center">
              {!timeline || timeline.length === 0 ? (
                <div className="text-center text-[13px] text-secondary">
                  {t("noData")}
                </div>
              ) : (
                <DatedChart name="ai-tokens" xKey="date" rows={timeline} updates={{ source: datedHere(timeline, ({ inputTokens, outputTokens }) => ({ inputTokens: inputTokens ?? 0, outputTokens: outputTokens ?? 0 })), lines: tokenLines, together: together(tokenLines, tu("together")) }}>
                  {({ top, axis, lengths }) => (
                    <ChartReveal replay={revealKey(timeline, "date")} motion="rise">
                      <ResponsiveContainer width="100%" height={260} debounce={50}>
                        <BarChart data={timeline} margin={{ top: top(5), right: 5, bottom: 5, left: 5 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ffffff10" />
                          <XAxis {...axis} dataKey="date" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: "#888" }} dy={10} hide />
                          <YAxis
                            axisLine={false}
                            tickLine={false}
                            tick={{ fontSize: 11, fill: "#888" }}
                            tickFormatter={formatTokenAxisTick}
                            width={40}
                          />
                          <Tooltip
                            cursor={CHART_CURSOR}
                            content={<ChartTooltip formatValue={(value) => formatTokenAxisTick(value)} />}
                          />
                          <Bar isAnimationActive={false} dataKey="inputTokens" name={t("inputSeries")} stackId="a" fill={CHART_SERIES_EMERALD} />
                          <Bar isAnimationActive={false} dataKey="outputTokens" name={t("outputSeries")} stackId="a" fill={CHART_SERIES_BLUE} />
                          {lengths}
                        </BarChart>
                      </ResponsiveContainer>
                    </ChartReveal>
                  )}
                </DatedChart>
              )}
            </div>
          </motion.section>
        </ChartExportWrapper>
      </div>
    </div>
  );
}
