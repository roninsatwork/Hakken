"use client";

import { useState, type ReactNode } from "react";
import type { FunctionReturnType } from "convex/server";
import { useTranslations } from "next-intl";
import type { api } from "@/convex/_generated/api";
import { CHART_COMPARATOR_GREY, CHART_SERIES_ORANGE } from "@/src/ui/components/charts/chartPalette";
import type { ChartReadoutTableProps } from "@/src/ui/components/charts/ChartReadoutTable";
import { BarsCard } from "@/src/ui/components/screens/BarsCard";
import { formatNumber, toCsv } from "../../sites/_components/siteFormat";
import { useSiteParam } from "../../sites/_components/useSiteParam";
import { formatPercent } from "./analyticsFormat";
import { useAnalyticsStatus } from "./useAnalytics";
import { useThingDone } from "./useEventName";
import { useSpanInWords, useSpanWords, type spansOfList } from "./VisitsCharts";

type Did = NonNullable<FunctionReturnType<typeof api.googleAnalyticsCampaignReads.analyticsCampaignPage>>["did"];
type Count = "times" | "per100" | "rate";
const COUNTS: readonly Count[] = ["times", "per100", "rate"];

/**
 * What people did after they arrived from one campaign (its own page, 18 December 2026): a bar for each counted thing, the most done
 * first, counted as Campaigns' squares count them: the times, those for every 100 visits, or the share of visits that did it. The
 * dates before are grey bars beside them. The visits that did a thing aren't held for the dates before, so a share stands alone.
 */
export function CampaignDidCard({ did, visits, dates, sells }: { did: Did; visits: { now: number; before: number | null }; dates: ReturnType<typeof spansOfList>; sells: boolean }) {
  const t = useTranslations("googleAnalytics.campaignPage.did");
  const ts = useTranslations("googleAnalytics.campaigns.squares");
  const td = useTranslations("googleAnalytics.campaigns.daily");
  const status = useAnalyticsStatus();
  const thing = useThingDone();
  const spans = useSpanWords(...dates);
  const inWords = useSpanInWords(...dates);
  const hasRates = did.some((one) => one.visits !== null);
  const hasBefore = visits.before !== null && did.some((one) => one.timesBefore !== null);
  const [chosen, setCount] = useSiteParam<Count>("did", "times", COUNTS);
  const count: Count = chosen === "rate" && !hasRates ? "times" : chosen;
  const [against, setAgainst] = useState<"before" | "none">("before");
  const comparing = hasBefore && against === "before" && count !== "rate";
  const per100 = (times: number, of: number | null) => (of ? (100 * times) / of : 0);
  const rows = did.map((one) => ({
    key: one.event,
    label: thing(one.event),
    now: count === "times" ? one.times : count === "per100" ? per100(one.times, visits.now) : per100(one.visits ?? 0, visits.now),
    ...(comparing ? { before: count === "times" ? one.timesBefore ?? 0 : per100(one.timesBefore ?? 0, visits.before) } : {}),
  }));
  const figure = (value: number) => (count === "times" ? formatNumber(value) : count === "rate" ? formatPercent(value / 100) : value.toFixed(1));
  const countName = (one: Count) => ts(`counts.${one === "rate" && !sells ? "rateEvents" : one}`);
  const series = [
    { key: "now", name: spans.now, colour: CHART_SERIES_ORANGE },
    ...(comparing ? [{ key: "before", name: spans.beforeTitle, colour: CHART_COMPARATOR_GREY }] : []),
  ];
  const readout = ({ row, heading }: { row: Record<string, unknown>; heading: ReactNode }): ChartReadoutTableProps => ({
    heading,
    columns: [{ key: "figure", label: countName(count), tone: "band", drawn: true }],
    rows: series.map((one) => ({ key: one.key, name: one.name, colour: one.colour, cells: { figure: { text: figure(Number(row[one.key] ?? 0)) } } })),
  });
  return (
    <BarsCard
      title={ts("title")}
      hint={t("hint", { when: inWords.now })}
      exportName="google-analytics-campaign-did"
      csv={() => toCsv(
        [t("what"), ts("counts.times"), ...(hasBefore ? [`${ts("counts.times")}, ${inWords.before}`] : []), ...(hasRates ? [countName("rate")] : [])],
        did.map((one) => [thing(one.event), one.times, ...(hasBefore ? [one.timesBefore ?? 0] : []), ...(hasRates ? [Math.round(per100(one.visits ?? 0, visits.now) * 10) / 10] : [])]),
      )}
      host={status?.host ?? ""}
      waiting={null}
      controls={[
        { kind: "select", key: "did", label: ts("count"), value: count, options: COUNTS.filter((one) => one !== "rate" || hasRates).map((one) => ({ value: one, label: countName(one) })), onChange: (next) => setCount(next as Count) },
        ...(hasBefore && count !== "rate" ? [{ kind: "select" as const, key: "against", label: td("compareWith"), value: against, options: [{ value: "before", label: spans.beforeTitle }, { value: "none", label: td("nothing") }], onChange: (next: string) => setAgainst(next as "before" | "none") }] : []),
      ]}
      rows={rows}
      series={series}
      readout={readout}
      labels={(value: number) => (Number.isFinite(value) ? figure(value) : null)}
      formatScale={count === "rate" ? figure : undefined}
      anything={rows.some((row) => row.now > 0 || Number(row.before ?? 0) > 0)}
      empty={t("none")}
    />
  );
}
