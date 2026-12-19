"use client";

import { useContext, useId, useMemo, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { ChartUpdatesMenu, ChartUpdatesProvider, useCardUpdates, type CardUpdates } from "@/src/ui/components/charts/ChartUpdates";
import ChartExportWrapper from "@/src/ui/components/charts/ChartExportWrapper";
import { cn } from "@/src/ui/lib/utils";
import { useSeesChart } from "./hakkenSeesStore";
import { InSection, SectionBar } from "./SectionBar";

/**
 * No box in the new look (docs/design-system/README.md, "Charts"): a chart is its title, what it shows, its controls and
 * the chart. A chart straight under another has a thin broken line over it, 4px on and 4px off, as Way 4 draws it; the
 * first chart under a section's bar has none, as the bar has its own.
 */
// Written out whole, as Tailwind only builds a class it can read in the file.
const FRAME =
  "[:is([data-chart-frame],[data-chart-export-root])+&]:pt-6 [:is([data-chart-frame],[data-chart-export-root])+&]:bg-[linear-gradient(90deg,var(--line-control)_50%,transparent_50%)] [:is([data-chart-frame],[data-chart-export-root])+&]:bg-[length:8px_1px] [:is([data-chart-frame],[data-chart-export-root])+&]:bg-repeat-x";

/**
 * One chart in its card: its title and what it shows, any tick boxes or tabs,
 * the chart, and a download that is always there — picture, sharp picture or
 * numbers, drawn in the theme the reader is looking at (Sites D16). A chart
 * with too little to draw says so in words (Sites D8), never as a flat line
 * that reads as "nothing changed".
 *
 * `caption` is what a downloaded chart needs to explain itself — website,
 * dates, step, the platform's name — and is the caller's to write, since
 * Sites and Search Console know their dates differently. Without `exportName`
 * the card has no download: a panel of figures in the same frame as the
 * charts beside it. One part where Sites, Search Console and the Overview's
 * panels drew three (2026-10-03 clean-up).
 *
 * A chart over time hands over its `updates`, and its card draws the Google updates drop-down after its other controls
 * (google-update-lengths-plan-2026-12-19.md). One drawn from a check about once a month says "checks". Left out, a chart
 * over time fails its screen's tests (`src/test/chartUpdatesRule.ts`).
 */
export function ChartCard({ updates, ...card }: ChartCardProps & {
  updates?: CardUpdates;
}) {
  // The address key of its drop-down: the download's name where there is one, as no two charts on a page share it.
  return updates ? <ChartUpdatesProvider updates={updates} name={card.exportName ?? card.title}><Card {...card} /></ChartUpdatesProvider> : <Card {...card} />;
}

type ChartCardProps = {
  title: string;
  /** The section's icon on its numbered bar, as the side menu draws it. */
  icon?: ReactNode;
  hint?: ReactNode;
  /** Tick boxes, tabs or a picker, between the title and the chart. */
  controls?: ReactNode;
  /** File name without date or extension; leave out for a card with no download. */
  exportName?: string;
  csv?: () => string;
  caption?: string;
  /** False draws the "fills in as more checks run" note instead of the chart. */
  enoughData?: boolean;
  /** What the card says instead of a chart with nothing to draw, when the screen has its own words for it. */
  emptyText?: string;
  /** Layout only — a height, a scroll, a place in a grid. Never a colour, a frame or a font. */
  className?: string;
  children: ReactNode;
};

function Card({
  title,
  icon,
  hint,
  controls: own,
  exportName,
  csv,
  caption,
  enoughData = true,
  emptyText,
  className,
  children,
}: ChartCardProps) {
  // The drop-down comes last in the row, after the chart's own, and only where the chart has one.
  const updates = useCardUpdates();
  const controls = updates?.menu ? <div className="flex flex-wrap items-center gap-2">{own}<ChartUpdatesMenu /></div> : own;
  const t = useTranslations("ui.chart");
  // The chart's title and its download's figures, for Ask Hakken to redraw from when a conversation starts on this
  // page (ask-hakken-every-chart-page-plan-2026-11-03.md, shared work 9): every chart in the app, read only when asked.
  const id = useId();
  useSeesChart(id, useMemo(() => (csv && enoughData ? { title, csv } : null), [title, csv, enoughData]));
  // Every chart starts with its own numbered bar, its name on it and its Download on the bar's right, then its one line,
  // its drop-downs and the chart (Anthony, 17 December 2026: "these section headings need to go into the pages to make a
  // visual separation between the rows", and of a chart's title: "please make it look like the dashboard style"). The
  // page counts the bars, 01, 02 and on. Inside a part that has its bar already (the Dashboard's sections), the chart
  // keeps its plain title under a broken line.
  const inSection = useContext(InSection);
  const head = !inSection ? (
    <div data-part="chart-card" className="flex flex-col gap-4">
      <SectionBar title={title} icon={icon} description={hint} action={exportName ? <span aria-hidden="true" className="w-36" /> : undefined} />
      {controls}
    </div>
  ) : (
    <div data-part="chart-card" className={exportName ? "flex flex-col gap-3 pr-36" : "flex flex-col gap-3"}>
      <div>
        <h2 data-part-title className="text-[15px] font-semibold text-foreground">{title}</h2>
        {hint ? <p className="mt-1 text-[13px] text-secondary">{hint}</p> : null}
      </div>
      {controls}
    </div>
  );
  const body = (
    <div className="mt-4">
      {enoughData ? children : <p className="py-10 text-center text-[13px] text-secondary">{emptyText ?? t("notEnough")}</p>}
    </div>
  );
  if (!exportName) {
    return (
      <section data-chart-frame="" className={cn(inSection && FRAME, className)}>
        {head}
        {body}
      </section>
    );
  }
  return (
    <ChartExportWrapper
      exportName={exportName}
      formats={["png", "svg", "csv"]}
      csv={csv}
      svgTitle={title}
      caption={caption}
      themedBackground
      alwaysVisible
      onBar={!inSection}
      downloadLabel={t("download")}
      formatLabels={{ png: t("png"), svg: t("svg"), csv: t("csv") }}
      className={cn(inSection && FRAME, className)}
    >
      {head}
      {body}
    </ChartExportWrapper>
  );
}
