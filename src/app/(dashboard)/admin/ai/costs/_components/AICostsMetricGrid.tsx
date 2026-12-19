import type { AnalyticsAggregates, Translate } from "./types";
import { FigureRow } from "@/src/ui/components/screens/Figure";
import { formatCountFigure, formatUsdFigure } from "@/src/lib/figureFormat";
import { MetricBlock } from "./MetricBlock";

type AICostsMetricGridProps = {
  aggregates: AnalyticsAggregates;
  t: Translate;
};

/** The four cost figures in one row of thin lines, in the order they always had. */
export function AICostsMetricGrid({ aggregates, t }: AICostsMetricGridProps) {
  return (
    <FigureRow>
      <MetricBlock
        title={t("metrics.periodCost")}
        value={formatUsdFigure(aggregates.totalCostUsd)}
        sub={t("metrics.exchangeSub")}
      />
      <MetricBlock
        title={t("metrics.avgCostConv")}
        value={formatUsdFigure(aggregates.avgCostPerMessage)}
        sub={t("metrics.avgCostConvSub")}
      />
      <MetricBlock
        title={t("metrics.avgCostUser")}
        value={formatUsdFigure(aggregates.costPerActiveUser)}
        sub={t("metrics.avgCostUserSub")}
      />
      <MetricBlock
        title={t("metrics.tokensProcessed")}
        value={formatCountFigure(aggregates.totalTokens)}
        sub={t("metrics.tokenSub", {
          input: (aggregates.totalInputTokens ?? 0).toLocaleString(),
          output: (aggregates.totalOutputTokens ?? 0).toLocaleString(),
        })}
      />
    </FigureRow>
  );
}
