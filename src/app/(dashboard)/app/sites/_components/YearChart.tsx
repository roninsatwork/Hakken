"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Select } from "@/src/ui/components/screens/Select";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { SiteChartCard } from "./SiteChartCard";
import { SITE_SERIES_COLOURS, SiteLineChart, rivalColour } from "@/src/ui/components/charts/SiteCharts";
import { monthRow } from "./datedRows";
import { formatMonthName, toCsv } from "./siteFormat";

export type YearMeasure = { key: string; name: string };
export type YearWebsite = { key: string; name: string; isYou: boolean };
export type YearLines = "you" | "tracked" | "years";

/** This month and the 11 before it, as `2025-12` … `2026-11`: the months a year chart draws, whatever the dates say. */
export function lastTwelveMonths(today: string): string[] {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7)) - 1;
  return Array.from({ length: 12 }, (_, index) => new Date(Date.UTC(year, month - 11 + index, 1)).toISOString().slice(0, 7));
}

/**
 * A website's last 12 months as lines, a point a month, whatever the dates menu says (docs/plans/active/visibility-
 * overview-way-1-plan-2026-11-28.md; Anthony, 28 November 2026: "a chart that does not respect the time box on the page
 * and shows the last 12 months", then of the drawing "make it a standard chart we can reuse"). Checks come about once a
 * month, so a month is the step that always has something to draw.
 *
 * Three ways to draw it, in a Compare menu ("make this a drop down too please"; named Compare on 30 November 2026,
 * Anthony: "what the hell are lines", then "agree compare"): the website's own figures only, each on its own scale,
 * picked in a Show tick list; one figure for the website and its competitors, the websites it tracks, on one scale,
 * the websites picked in a tick list; and this year against last year, January to December.
 */
export function YearChart({ title, exportName, host, months, measures, opening, openingLines = "you", own, tracked, notChecked, years, onLinesChange, onMeasuresChange, dated = true, businesses = false, reversed = [] }: {
  title: string;
  exportName: string;
  /** The website the chart is about, for its own line among the tracked websites: "example.co.uk (you)". */
  host: string;
  /** The months to draw, oldest first (`lastTwelveMonths`). */
  months: readonly string[];
  /** Every figure the Show menu offers, in its order; each takes its colour from that order. */
  measures: readonly YearMeasure[];
  /** The figures ticked to start. */
  opening: readonly string[];
  /**
   * The Compare choice it opens on: the website alone, unless a page compares first (Competitor comparison, which opens on
   * its competitors: competitor-comparison-plan-2026-12-01.md).
   */
  openingLines?: YearLines;
  /** The website's own figure in a month, or null for a month it has none. */
  own: (month: string, measure: string) => number | null;
  /** The websites the company tracks, the website among them, and the figures that are counted the same way for each. */
  tracked?: { websites: readonly YearWebsite[]; measures: readonly string[]; value: (website: string, month: string, measure: string) => number | null };
  /**
   * The tracked websites its hint names as not checked yet, which the lines leave out (`SiteChartCard`'s `tracked`):
   * every one the website tracks unless a page names fewer, as a competitor's page names its own. Never for businesses.
   */
  notChecked?: readonly string[];
  /** The website's figure in any month (`2025-03`), for this year against last. */
  years?: (month: string, measure: string) => number | null;
  /** Told when the Compare menu changes, so a page asks for the tracked websites' figures only once they're drawn. */
  onLinesChange?: (lines: YearLines) => void;
  /**
   * Told the figures drawn whenever the Show menu or Compare changes, so a page asks for a figure's months only once it's
   * drawn: a search's own page on Local reads its businesses' ratings and reviews only then (Seven tables made lean,
   * 17 December 2026).
   */
  onMeasuresChange?: (drawn: readonly string[]) => void;
  /**
   * Whether the screen has a Dates menu. Without one (Top pages, 30 November 2026), the hint can't say "whatever dates
   * you choose".
   */
  dated?: boolean;
  /**
   * The lines are businesses, not websites: a Google profile and its competitors on Visibility's Reviews pages
   * (reviews-redo-plan-2026-12-01.md). The menus say Your profile only and Businesses, where a website's say Your website
   * only and Websites.
   */
  businesses?: boolean;
  /**
   * The figures drawn with the best at the top: a local rank, where 1 is best (local-redo-plan-2026-12-01.md). Their
   * line falls as the rank gets worse.
   */
  reversed?: readonly string[];
}) {
  const t = useTranslations("sites.yearChart");
  const kind = (key: "views.you" | "views.tracked" | "websites" | "everyWebsite") => (businesses ? t(`business.${key}`) : t(key));
  // A choice's words: a business chart names its own (its tracked businesses aren't all websites).
  const viewWord = (view: YearLines) => (view === "you" || view === "tracked" ? kind(`views.${view}`) : t(`views.${view}`));
  const [lines, setLines] = useState<YearLines>(openingLines);
  const [shown, setShown] = useState<string[]>([...opening]);
  const [picked, setPicked] = useState<string>(opening[0] ?? measures[0]?.key ?? "");
  const [ticked, setTicked] = useState<string[] | null>(null);
  const views: YearLines[] = ["you", ...(tracked ? ["tracked" as const] : []), ...(years ? ["years" as const] : [])];
  const nameOf = (key: string) => measures.find((measure) => measure.key === key)?.name ?? key;
  const colourOf = (key: string) => SITE_SERIES_COLOURS[Math.max(0, measures.findIndex((measure) => measure.key === key)) % SITE_SERIES_COLOURS.length];
  const thisMonth = months[months.length - 1];
  // The figures drawn: the ticked ones on the website alone, else the one Show picks (a tracked chart's falling back to
  // its first when the pick isn't counted for every website).
  const drawnOf = (view: YearLines, pick: string, ticks: readonly string[]) =>
    view === "you" ? [...ticks] : [view === "tracked" && tracked && !tracked.measures.includes(pick) ? tracked.measures[0] : pick];
  const choose = (next: YearLines) => {
    setLines(next);
    onLinesChange?.(next);
    onMeasuresChange?.(drawnOf(next, picked, shown));
  };
  const pick = (next: string) => {
    setPicked(next);
    onMeasuresChange?.(drawnOf(lines, next, shown));
  };
  const tick = (next: string[]) => {
    setShown(next);
    onMeasuresChange?.(drawnOf(lines, picked, next));
  };

  let headers: string[];
  let rows: Array<Record<string, unknown>>;
  // Whether any month has a figure to draw: the rows keep every month.
  let drawn = true;
  let chart;
  let menus;
  if (lines === "tracked" && tracked) {
    const measure = tracked.measures.includes(picked) ? picked : tracked.measures[0];
    const websites = tracked.websites.filter((website) => (ticked ?? tracked.websites.map((entry) => entry.key)).includes(website.key));
    // Every one of the 12 months on the axis, a month with nothing left empty (Anthony, 30 November 2026: "when we
    // show graphs over time and say the last 12 months show the last 12 months").
    rows = months.map((month) => monthRow(month, Object.fromEntries(websites.map((website) => [website.key, tracked.value(website.key, month, measure)])), { part: month === thisMonth }));
    drawn = rows.some((row) => websites.some((website) => row[website.key] !== null && row[website.key] !== undefined));
    headers = ["month", ...websites.map((website) => website.name)];
    // Every website's line solid, as Generative Search draws a company and its rivals: a dashed line is an earlier period
    // everywhere in the app (Search Console, Google Analytics), and thin dashed rivals drew these charts faint beside
    // theirs (Anthony, 2 December 2026: "the brightness needs to be similar"). Yours is always the orange one, named
    // "(you)", wherever it comes in the list; the others take the rivals' colours, each keeping its own when ticked off.
    const others = tracked.websites.filter((website) => !website.isYou);
    const colourOfWebsite = (website: YearWebsite) => website.isYou ? SITE_SERIES_COLOURS[0] : rivalColour(others.indexOf(website));
    chart = (
      <SiteLineChart
        data={rows}
        sharedScale
        reversed={reversed.includes(measure)}
        series={websites.map((website) => ({
          key: website.key,
          name: website.isYou ? t("you", { host }) : website.name,
          colour: colourOfWebsite(website),
        }))}
      />
    );
    menus = (
      <>
        <Select chip={{ label: `${t("show")}: ${nameOf(measure)}` }} aria-label={t("show")} value={measure} onChange={pick}>
          {tracked.measures.map((key) => <option key={key} value={key}>{nameOf(key)}</option>)}
        </Select>
        <TickSelect
          label={kind("websites")}
          everyWord={kind("everyWebsite")}
          changed={false}
          choices={tracked.websites.map((website) => ({ key: website.key, label: website.isYou ? t("you", { host }) : website.name }))}
          ticked={ticked ?? tracked.websites.map((website) => website.key)}
          onChange={setTicked}
        />
      </>
    );
  } else if (lines === "years" && years) {
    // January to December of this year, each beside the same month a year before: matched by month, never by
    // position, so a month with nothing can't shift the rest; months still to come are left blank.
    const year = Number(thisMonth.slice(0, 4));
    rows = Array.from({ length: 12 }, (_, index) => {
      const month = `${year}-${String(index + 1).padStart(2, "0")}`;
      return { label: formatMonthName(month), thisYear: month <= thisMonth ? years(month, picked) : null, lastYear: years(`${year - 1}-${month.slice(5)}`, picked) };
    });
    headers = ["month", String(year), String(year - 1)];
    chart = (
      <SiteLineChart
        data={rows}
        sharedScale
        series={[
          { key: "thisYear", name: String(year), colour: SITE_SERIES_COLOURS[0] },
          { key: "lastYear", name: String(year - 1), colour: SITE_SERIES_COLOURS[1], dashed: true },
        ]}
      />
    );
    menus = (
      <Select chip={{ label: `${t("show")}: ${nameOf(picked)}` }} aria-label={t("show")} value={picked} onChange={pick}>
        {measures.map((measure) => <option key={measure.key} value={measure.key}>{measure.name}</option>)}
      </Select>
    );
  } else {
    const chosen = measures.filter((measure) => shown.includes(measure.key));
    rows = months.map((month) => monthRow(month, Object.fromEntries(chosen.map((measure) => [measure.key, own(month, measure.key)])), { part: month === thisMonth }));
    drawn = rows.some((row) => chosen.some((measure) => row[measure.key] !== null && row[measure.key] !== undefined));
    headers = ["month", ...chosen.map((measure) => measure.name)];
    chart = <SiteLineChart data={rows} series={chosen.map((measure) => ({ key: measure.key, name: measure.name, colour: colourOf(measure.key), reversed: reversed.includes(measure.key) }))} />;
    menus = (
      <TickSelect
        label={t("show")}
        everyWord=""
        changed={false}
        choices={measures.map((measure) => ({ key: measure.key, label: measure.name }))}
        ticked={shown}
        onChange={tick}
      />
    );
  }

  const valueKeys = Object.keys(rows[0] ?? {}).filter((key) => !["day", "lastDay", "label", "readout", "part", "month"].includes(key));
  return (
    <SiteChartCard
      title={title}
      hint={t(dated || lines === "years" ? `hint.${lines}` : `hint.${lines}Undated`)}
      exportName={`${exportName}-${lines}`}
      csv={() => toCsv(headers, rows.map((row) => [String(row.month ?? row.label ?? ""), ...valueKeys.map((key) => row[key] as number | null)]))}
      enoughData={rows.length > 0 && drawn}
      tracked={lines === "tracked" && !businesses ? (notChecked ?? true) : undefined}
      dates={lines === "years" ? t("yearsCaption", { year: Number(thisMonth.slice(0, 4)), lastYear: Number(thisMonth.slice(0, 4)) - 1 }) : t("caption")}
      controls={
        <div className="flex flex-wrap items-center gap-3">
          <Select chip={{ label: `${t("lines")}: ${viewWord(lines)}` }} aria-label={t("lines")} value={lines} onChange={(next) => choose(next as YearLines)}>
            {views.map((view) => <option key={view} value={view}>{viewWord(view)}</option>)}
          </Select>
          {menus}
        </div>
      }
    >
      {chart}
    </SiteChartCard>
  );
}
