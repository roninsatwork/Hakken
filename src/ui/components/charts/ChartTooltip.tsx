"use client";

import type { ReactNode } from "react";

/**
 * One hover readout for every chart in the platform.
 *
 * Before this, each chart answered the hover question on its own: several
 * pinned a panel in place with hardcoded blacks that turn illegible in light
 * mode, and one shipped nothing at all and got Recharts' factory default — a
 * white box printing the raw column name, "companies : 6". A reader hovering
 * two charts on one screen was reading two different components.
 *
 * The shape follows how a hover is actually read. The pointer already says
 * which bar it is on, so the number leads and what it counts follows in
 * quieter ink. Series are keyed by a short stroke of their own colour rather
 * than a filled chip, because at this size a solid block is data-weight ink
 * doing a label's job.
 */

export type ChartTooltipEntry = {
  dataKey?: string | number;
  name?: string | number;
  value?: number | string;
  color?: string;
  payload?: Record<string, unknown>;
  /** Recharts' `tooltipType`: "none" for a mark drawn without a row of its own. */
  type?: string;
};

type ChartTooltipProps = {
  /** Injected by Recharts. */
  active?: boolean;
  /** Injected by Recharts. */
  payload?: ChartTooltipEntry[];
  /** Injected by Recharts. */
  label?: string | number;
  /** Heading above the rows. Defaults to whatever the axis calls this point. */
  title?: (label: string, entries: ChartTooltipEntry[]) => ReactNode;
  /** What a row is called. Defaults to the series name — never the raw column key. */
  seriesLabel?: (entry: ChartTooltipEntry) => ReactNode;
  /** How a row's number reads. Defaults to a grouped whole number. */
  formatValue?: (value: number, entry: ChartTooltipEntry) => ReactNode;
  /** Drop rows sitting at nought, so a stacked column lists only what it holds. */
  hideEmptyRows?: boolean;
  /** A row drawn in a colour of its own, as `SiteBarChart`'s `highlight` is: its mark in the readout is that colour too. */
  colourOf?: (row: Record<string, unknown>) => string | undefined;
};

/** The band that follows the pointer across bars. Reads in both themes. */
export const CHART_CURSOR = { fill: "var(--color-hover)" } as const;

/** The hairline that finds the date on a line or area chart. */
export const CHART_CROSSHAIR = {
  stroke: "var(--color-secondary)",
  strokeWidth: 1,
  strokeDasharray: "4 4",
  strokeOpacity: 0.5,
} as const;

/** The lift a hovered bar gets, so the mark visibly answers the pointer. */
export const CHART_ACTIVE_BAR = {
  stroke: "var(--color-foreground)",
  strokeOpacity: 0.35,
  strokeWidth: 1,
} as const;

/**
 * The panel every hover readout is drawn on. Charts with a bespoke row layout
 * render into this rather than restating the border, surface and shadow, so
 * one change moves every tooltip in the platform at once.
 */
export function ChartTooltipSurface({ heading, children, wide = false }: {
  heading?: ReactNode;
  children: ReactNode;
  /**
   * Room for a readout of several figures a line, at the app's standard 13px:
   * a page's "Visits needed for one conversion, by channel" (Anthony,
   * 2026-10-20, Hover B on the page-conversion canvas; "not a fan of the super
   * small fonts", then "why is the font not our standard size … this is
   * huge"). Every other chart keeps the narrow panel. Either panel grows as wide as its longest line needs, so every
   * figure keeps to one line (Anthony, 23 November 2026: "make the hover wider if necessary but always one single line
   * per stat").
   */
  wide?: boolean;
}) {
  return (
    <div className={`pointer-events-none w-max max-w-none border border-border-dim bg-card shadow-lg ${wide ? "min-w-[14rem] px-3.5 py-2.5" : "min-w-[8rem] px-3 py-2"}`}>
      {heading ? <div className={`font-medium text-secondary ${wide ? "text-[13px]" : "text-[11px]"}`}>{heading}</div> : null}
      <div className={`flex flex-col gap-1 ${heading ? "mt-1.5" : ""}`}>{children}</div>
    </div>
  );
}

/**
 * A chart's own readout in place of the rows (`SiteLineChart`'s `readout`):
 * handed the hovered point's row and the heading the chart gives it — its
 * dates, a part-week's days — and drawn by the chart, on `ChartTooltipSurface`.
 */
export function ChartReadoutTooltip({ active, payload, label, title, render }: Pick<ChartTooltipProps, "active" | "payload" | "label" | "title"> & {
  render: (point: { row: Record<string, unknown>; heading: ReactNode }) => ReactNode;
}) {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  const rawLabel = label === undefined || label === null ? "" : String(label);
  return <>{render({ row, heading: title ? title(rawLabel, payload ?? []) : rawLabel })}</>;
}

/**
 * One line of a readout: the series' stroke, the number, what it counts.
 * Every chart's hover draws its lines with this, and so do bars drawn by hand
 * (the Sites Overview's), so the two read as one.
 */
/**
 * One line of a readout: its mark, its figure and what the figure counts, always on one line. A long label is never cut
 * (Anthony, 18 November 2026: "Google keeps these searches private, so it doesn't say which pag…") and never wraps
 * (23 November 2026: "one line per stat always"): the panel widens to hold it (`ChartTooltipSurface`).
 */
export function ChartTooltipRow({ colour, value, label }: { colour?: string; value: ReactNode; label: ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <span
        aria-hidden
        className="h-[2px] w-3 shrink-0 rounded-full"
        style={{ backgroundColor: colour ?? "var(--color-muted)" }}
      />
      <span className="shrink-0 text-[13px] font-semibold tabular-nums text-foreground">{value}</span>
      <span data-part-readout-label className="whitespace-nowrap text-[12px] text-secondary">{label}</span>
    </div>
  );
}

function defaultLabel(entry: ChartTooltipEntry): string {
  return String(entry.name ?? entry.dataKey ?? "");
}

export function ChartTooltip({
  active,
  payload,
  label,
  title,
  seriesLabel,
  formatValue,
  hideEmptyRows = false,
  colourOf,
}: ChartTooltipProps) {
  if (!active || !payload?.length) return null;

  // A mark drawn with `tooltipType="none"` has no row, as in Recharts' own readout: a lone line's fill shares its
  // line's key, and listed it twice (2026-11-03).
  const listed = payload.filter((entry) => entry.type !== "none");
  const rows = hideEmptyRows ? listed.filter((entry) => Number(entry.value ?? 0) !== 0) : listed;
  if (rows.length === 0) return null;

  const rawLabel = label === undefined || label === null ? "" : String(label);
  const heading = title ? title(rawLabel, payload) : rawLabel;

  return (
    <ChartTooltipSurface heading={heading}>
      {rows.map((entry, index) => {
        const swatch =
          (entry.payload && colourOf?.(entry.payload as Record<string, unknown>)) ?? entry.color ?? (typeof entry.payload?.fill === "string" ? entry.payload.fill : undefined);
        const value = Number(entry.value ?? 0);

        return (
          <ChartTooltipRow
            key={String(entry.dataKey ?? entry.name ?? index)}
            colour={swatch}
            value={formatValue ? formatValue(value, entry) : value.toLocaleString()}
            label={seriesLabel ? seriesLabel(entry) : defaultLabel(entry)}
          />
        );
      })}
    </ChartTooltipSurface>
  );
}
