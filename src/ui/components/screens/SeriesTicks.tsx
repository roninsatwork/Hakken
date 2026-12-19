"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { TickSelect } from "./TickSelect";

/** What the menu over a chart is called and says, where "Show" isn't the word: "Channels: Every channel". */
export type SeriesTicksWords = {
  label: string;
  /** What the chip says while every one is ticked: "Every channel". */
  every: string;
  /** In place of the chart with nothing ticked: "Tick a channel in the Channels menu to draw it here." */
  nothing: string;
};

/**
 * Which of a chart's lines or bars are drawn: one drop-down of tick boxes (`TickSelect`) on the chart's toolbar, never a row
 * of tick boxes over it (Anthony, 18 December 2026, of a conversion's chart with fifteen channels ticked in two rows: "Too many
 * boxes like this is banned these need to be in a multi select drop down"). Every chart that lets a reader choose its lines
 * takes it from here.
 *
 * `shown` is what to draw, in its own order. `menu` goes in the card's `controls`, and is nothing where there's one line and so
 * nothing to choose. `nothing` is the words to put in place of the chart while none is ticked, as "Deselect all" leaves it:
 * `{ticks.nothing ?? <SiteLineChart … />}`. Every one starts ticked but those named in `hidden`, and they're off at first
 * again when what's hidden changes (Position bands, as the dates move past where full lines begin).
 */
export function useSeriesTicks<Series extends { key: string; name: string }>(
  series: readonly Series[],
  { hidden = [], bars = false, words }: {
    hidden?: readonly string[];
    /** The chart draws bars, so its words never say "line". */
    bars?: boolean;
    words?: SeriesTicksWords;
  } = {},
): { shown: Series[]; menu: ReactNode; nothing: ReactNode } {
  const t = useTranslations("ui.seriesTicks");
  const [off, setOff] = useState<ReadonlySet<string>>(() => new Set(hidden));
  // Set while drawing, as React has a screen adjust its own state to new props.
  const hiddenKey = hidden.join("|");
  const [offFor, setOffFor] = useState(hiddenKey);
  if (offFor !== hiddenKey) {
    setOffFor(hiddenKey);
    setOff(new Set(hidden));
  }
  const shown = series.filter((entry) => !off.has(entry.key));
  const said = words ?? { label: t("show"), every: t(bars ? "everything" : "everyLine"), nothing: t(bars ? "nothingBars" : "nothingLines") };
  const menu = series.length > 1 ? (
    <TickSelect
      label={said.label}
      everyWord={said.every}
      choices={series.map((entry) => ({ key: entry.key, label: entry.name }))}
      ticked={shown.map((entry) => entry.key)}
      onChange={(next) => setOff((before) => new Set([
        // What's off on lines not here just now stays off: a menu beside this one changes which lines there are.
        ...[...before].filter((key) => !series.some((entry) => entry.key === key)),
        ...series.filter((entry) => !next.includes(entry.key)).map((entry) => entry.key),
      ]))}
      changed={false}
    />
  ) : null;
  const nothing = series.length > 0 && shown.length === 0
    ? <p className="py-10 text-center text-[13px] text-muted">{said.nothing}</p>
    : null;
  return { shown, menu, nothing };
}
