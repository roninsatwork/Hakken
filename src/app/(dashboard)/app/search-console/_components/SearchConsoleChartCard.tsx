"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { useSystemSettings } from "@/src/context/SystemSettingsContext";
import type { CardUpdates } from "@/src/ui/components/charts/ChartUpdates";
import { ChartCard } from "@/src/ui/components/screens/ChartCard";
import { formatDay } from "../../sites/_components/siteFormat";

/**
 * A Search Console chart: the kit's `ChartCard`, with the caption a
 * downloaded chart carries — the website, the dates, the step when the chart
 * runs by one, and the platform's name (D16). The Sites card reads the Sites
 * website; this one is told the host, dates and step, and lays its
 * drop-downs out in a row.
 */
export function SearchConsoleChartCard({ title, hint, controls, exportName, csv, host, from, to, step, updates, children }: {
  title: string;
  hint: ReactNode;
  controls?: ReactNode;
  exportName: string;
  csv: () => string;
  host: string;
  from: string | null;
  to: string | null;
  /** What each point or bar is, as the chart draws it. */
  step?: "day" | "week" | "month";
  /** A chart over time's Google updates (`ChartCard`). */
  updates?: CardUpdates;
  children: ReactNode;
}) {
  const { platformName } = useSystemSettings();
  const tr = useTranslations("sites.range");
  const steps = { day: tr("daily"), week: tr("weekly"), month: tr("monthly") } as const;
  const caption = [host, from && to ? `${formatDay(from)} – ${formatDay(to)}` : null, step ? steps[step] : null, platformName].filter(Boolean).join(" · ");
  return (
    <ChartCard
      title={title}
      hint={hint}
      controls={controls ? <div className="flex flex-wrap items-center gap-2">{controls}</div> : undefined}
      exportName={exportName}
      csv={csv}
      caption={caption}
      updates={updates}

    >
      {children}
    </ChartCard>
  );
}
