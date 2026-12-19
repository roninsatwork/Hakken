import { motion } from "framer-motion";
import { DatedChart } from "@/src/ui/components/charts/DatedChart";
import { countLine, datedHere } from "@/src/ui/components/charts/ChartUpdates";
import { inSentence } from "@/src/lib/inSentence";
import {
  CHART_SERIES_ROSE,
} from "@/src/ui/components/charts/chartPalette";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { TrendingUp } from "lucide-react";
import ChartExportWrapper from "@/src/ui/components/charts/ChartExportWrapper";
import { CHART_CROSSHAIR, ChartTooltip } from "@/src/ui/components/charts/ChartTooltip";
import { ChartReveal, revealKey } from "@/src/ui/components/screens/ChartReveal";
import { SectionBar } from "@/src/ui/components/screens/SectionBar";
import type { TimelinePoint, Translate } from "./types";
import { formatCostAxisTick } from "./costFormatters";
import { formatUsdFigure } from "@/src/lib/figureFormat";
import { evenTicks } from "@/src/ui/components/charts/evenTicks";
import { useElementWidth } from "@/src/hooks/useElementWidth";

type AICostTimelineChartProps = {
  aggregationLabel: string;
  noDataLabel: string;
  t: Translate;
  timeline?: TimelinePoint[];
};

export function AICostTimelineChart({
  aggregationLabel,
  noDataLabel,
  t,
  timeline,
}: AICostTimelineChartProps) {
  // Measured, so the day labels are spaced for the real width (`evenTicks`): every day when there's room.
  const [measure, width] = useElementWidth();
  const ticks = evenTicks((timeline ?? []).map((point) => point.date), Math.max(0, width - 80));
  return (
    <div className="flex flex-col gap-6">
      <ChartExportWrapper exportName="ai-daily-cost" className="w-full flex">
        {/* Under its own section bar with nothing behind it: it was a rounded, shadowed card (the new look). */}
        <motion.section
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.5 }}
          className="w-full flex flex-col gap-[22px]"
        >
          <SectionBar number={1} icon={<TrendingUp />} title={t("chart.titleUsd", { label: aggregationLabel })} />

          <div ref={measure} className="w-full min-h-[300px]">
            {timeline && timeline.length > 0 ? (
              <DatedChart name="ai-cost" xKey="date" rows={timeline} updates={{ source: datedHere(timeline, ({ cost }) => ({ cost: cost ?? 0 })), lines: [countLine("cost", inSentence(t("chart.tooltipLabel")), formatUsdFigure)] }}>
                {({ top, axis, lengths }) => (
                  <ChartReveal replay={revealKey(timeline, "date")}>
                    <ResponsiveContainer width="100%" height={300} debounce={50}>
                      <AreaChart data={timeline} margin={{ top: top(5), right: 5, bottom: 5, left: 5 }}>
                        <defs>
                          <linearGradient id="colorCost" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor={CHART_SERIES_ROSE} stopOpacity={0.2} />
                            <stop offset="95%" stopColor={CHART_SERIES_ROSE} stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <XAxis {...axis}
                          dataKey="date"
                          axisLine={false}
                          tickLine={false}
                          tick={{ fontSize: 11 }}
                          stroke="currentColor"
                          className="text-muted"
                          ticks={ticks}
                          interval={0}
                          dy={10}
                        />
                        <YAxis
                          axisLine={false}
                          tickLine={false}
                          tick={{ fontSize: 11 }}
                          stroke="currentColor"
                          className="text-muted"
                          tickFormatter={formatCostAxisTick}
                          width={80}
                        />
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-line-faint)" />
                        <Tooltip
                          cursor={CHART_CROSSHAIR}
                          content={
                            <ChartTooltip
                              formatValue={(value) => formatUsdFigure(Number(value))}
                              seriesLabel={() => t("chart.tooltipLabel")}
                            />
                          }
                        />
                        {/* No entrance animation: it can wedge and render the series as nothing — see GovernanceRunsChart.tsx. */}
                        <Area isAnimationActive={false}
                          type="monotone"
                          dataKey="cost"
                          stroke={CHART_SERIES_ROSE}
                          strokeWidth={3}
                          fillOpacity={1}
                          fill="url(#colorCost)"
                        />
                        {lengths}
                      </AreaChart>
                    </ResponsiveContainer>
                  </ChartReveal>
                )}
              </DatedChart>
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center text-muted">
                <TrendingUp className="w-8 h-8 mb-3" aria-hidden="true" />
                <span className="text-[13px] text-secondary">{noDataLabel}</span>
              </div>
            )}
          </div>
        </motion.section>
      </ChartExportWrapper>
    </div>
  );
}
