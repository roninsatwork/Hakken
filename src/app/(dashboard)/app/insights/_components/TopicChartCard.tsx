"use client";

import type { ReactNode } from "react";
import { useSystemSettings } from "@/src/context/SystemSettingsContext";
import { ChartCard } from "@/src/ui/components/screens/ChartCard";
import { useTopics } from "./TopicsContext";
import { useLeftOut } from "./map/TopicMapParts";

/**
 * One chart on a Topics screen: the kit's `ChartCard`, with the caption a downloaded chart carries, the website, the
 * dates when the chart has its own and the platform's name, and on a chart of the tracked websites, any left out. It reads the website from the Topics screens' own build,
 * never Visibility's site read (`SiteChartCard`), so the Topics screens open whether Visibility is on or off.
 */
export function TopicChartCard({
  title,
  hint,
  controls,
  exportName,
  csv,
  enoughData,
  dates,
  tracked = false,
  children,
}: {
  title: string;
  hint?: string;
  /** A picker or tick list, between the title and the chart. */
  controls?: ReactNode;
  /** File name without extension. */
  exportName: string;
  csv?: () => string;
  /** False draws the "fills in as more checks run" note instead of the chart. */
  enoughData: boolean;
  /** The months or days the chart draws, when it draws a span of its own. */
  dates?: string;
  /**
   * It draws the tracked websites beside the company's own: its hint says which are missing and why, not checked yet,
   * past the most a check compares or ranking for none (Anthony, 6 December 2026, "across all charts that mention
   * tracked sites").
   */
  tracked?: boolean;
  children: ReactNode;
}) {
  const { platformName } = useSystemSettings();
  const { model } = useTopics();
  const leftOut = useLeftOut(tracked ? model : null);
  const caption = [model?.host, dates, platformName].filter(Boolean).join(" · ");
  return (
    <ChartCard title={title} hint={[hint, leftOut].filter(Boolean).join(" ") || undefined} controls={controls} exportName={exportName} csv={csv} caption={caption} enoughData={enoughData}>
      {children}
    </ChartCard>
  );
}
