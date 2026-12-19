"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { useSystemSettings } from "@/src/context/SystemSettingsContext";
import { ChartCard } from "@/src/ui/components/screens/ChartCard";
import { useSiteRange } from "./SiteDateRange";
import { andList, formatDay, formatDayInWords } from "./siteFormat";
import { useSite } from "./useSite";

/**
 * One chart on a Sites page: the kit's `ChartCard`, with the caption a
 * downloaded Sites chart carries — the website, the dates and step chosen,
 * and the platform's name (D16) — read from the Sites screen it is on.
 *
 * Every chart in it is drawn from a check about once a month, so none has a Google updates drop-down (Anthony, 19 December
 * 2026: "leave it off for thise charts").
 */
export function SiteChartCard({
  title,
  hint,
  controls,
  exportName,
  csv,
  enoughData,
  dated = true,
  dates,
  weeklyBefore,
  tracked,
  radar,
  children,
}: {
  title: string;
  hint?: string;
  /** Tick boxes, tabs or a picker, between the title and the chart. */
  controls?: ReactNode;
  /** File name without date or extension: site, chart and dates. */
  exportName: string;
  csv?: () => string;
  /** False draws the "fills in as more checks run" note instead of the chart. */
  enoughData: boolean;
  /** Whether the chart follows the dates chosen; a snapshot (a split of the newest check) says no. */
  dated?: boolean;
  /**
   * The caption's dates and step, when the chart draws its own rather than the
   * page's: the Overview's twelve months against the twelve before.
   */
  dates?: string;
  /**
   * A positions chart reaching back past the 90 days kept day by day: the
   * first day still daily, said after the hint, since before it each week
   * shows only its last check (dataforseo-cost-plan.md, B1).
   */
  weeklyBefore?: string | null;
  /**
   * It draws the tracked websites beside this one: its hint names any not checked yet, which it leaves out (Anthony,
   * 6 December 2026, "across all charts that mention tracked sites"). True reads them from the website's own read; a
   * list names fewer, as a competitor's page names its own.
   */
  tracked?: true | readonly string[];
  /**
   * It draws Brand radar's readings of the tracked websites: its hint names those with no reading yet. Brand radar reads
   * every tracked website, so none is left out (7 December 2026).
   */
  radar?: { notRead: readonly string[]; nextDay: string | null };
  children: ReactNode;
}) {
  const tr = useTranslations("sites.range");
  const { platformName } = useSystemSettings();
  const site = useSite();
  const range = useSiteRange();
  const steps = { day: tr("daily"), week: tr("weekly"), month: tr("monthly") } as const;
  const caption = [
    site?.host,
    dates ?? (dated ? `${formatDay(range.from)} – ${formatDay(range.to)}` : null),
    dates ? null : dated ? steps[range.step] : null,
    platformName,
  ].filter(Boolean).join(" · ");
  const tc = useTranslations("sites.common");
  const notChecked = useNotCheckedLine(tracked === true ? site?.rivalsNotChecked ?? [] : tracked ?? []);
  const lines = [
    hint,
    weeklyBefore ? tr("weeklyBefore", { day: formatDay(weeklyBefore) }) : null,
    notChecked,
    radar?.notRead.length
      ? radar.nextDay
        ? tc("notRead", { count: radar.notRead.length, hosts: andList(radar.notRead), day: formatDayInWords(radar.nextDay) })
        : tc("notReadOff", { count: radar.notRead.length, hosts: andList(radar.notRead) })
      : null,
  ];
  return (
    <ChartCard title={title} hint={lines.filter(Boolean).join(" ") || undefined} controls={controls} exportName={exportName} csv={csv} caption={caption} enoughData={enoughData} updates="checks">
      {children}
    </ChartCard>
  );
}

/**
 * The line naming the tracked websites a chart leaves out because nothing is filed for them yet, or null when there are
 * none: `SiteChartCard`'s, and a chart drawn outside the Sites screens (the Dashboard's tracked websites).
 */
export function useNotCheckedLine(hosts: readonly string[]): string | null {
  const tc = useTranslations("sites.common");
  return hosts.length ? tc("rivalsNotChecked", { count: hosts.length, hosts: andList(hosts) }) : null;
}
