"use client";

import type { ReactNode } from "react";
import { ChartUpdatesMenu, ChartUpdatesProvider, type ChartUpdates } from "./ChartUpdates";
import { GoogleUpdateFrame, GoogleUpdateMarkers, useGoogleUpdates, type GoogleUpdates } from "./GoogleUpdateMarkers";

/** What a chart drawn by hand takes from its Google updates: room at its top and under its axis, and the drawing itself. */
export type DatedChartParts = { google: GoogleUpdates; top: (own: number) => number; axis: { tickMargin?: number; height?: number }; lengths: ReactNode };

/**
 * Google's updates on a chart over time that isn't in the shared card: the admin screens', drawn with Recharts by the page
 * itself (google-update-lengths-plan-2026-12-19.md; Anthony, 19 December 2026: "all charts over time anywhere in the app
 * outside of hero boxes"). It puts the Google updates drop-down over the chart and hands the chart what to draw. Off, the
 * chart is as it was, with no G on it.
 */
export function DatedChart({ name, updates, rows, xKey, children }: {
  /** Its drop-down's name in the page's address. */
  name: string;
  updates: ChartUpdates;
  /** The chart's rows, each with its `day`. */
  rows: ReadonlyArray<Record<string, unknown>>;
  /** What the chart's axis runs on, where it isn't `day`: the figures' own "2 Dec". */
  xKey?: string;
  children: (parts: DatedChartParts) => ReactNode;
}) {
  return (
    <ChartUpdatesProvider updates={updates} name={name}>
      <div className="flex w-full flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2"><ChartUpdatesMenu /></div>
        <Drawn rows={rows} xKey={xKey}>{children}</Drawn>
      </div>
    </ChartUpdatesProvider>
  );
}

function Drawn({ rows, xKey, children }: { rows: ReadonlyArray<Record<string, unknown>>; xKey?: string; children: (parts: DatedChartParts) => ReactNode }) {
  const google = useGoogleUpdates(rows, { xKey });
  return (
    <GoogleUpdateFrame google={google}>
      {children({ google, top: google.top, axis: google.axisRoom, lengths: google.on ? <GoogleUpdateMarkers google={google} /> : null })}
    </GoogleUpdateFrame>
  );
}
