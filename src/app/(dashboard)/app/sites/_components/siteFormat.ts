/**
 * How the Sites screens write numbers, days and movement — one way, on every
 * page, so "1,937" and "23 Sep 2026" never appear two different ways — in the
 * reader's own language.
 */

/**
 * The reader's language for days and numbers: the page's own (`<html lang>`,
 * which follows the language chosen in the app), so an Italian reader reads
 * "23 set 2026" and "1.937". British English before there is a page to ask,
 * which is only ever before the data has arrived.
 */
function siteLocale(): string {
  const lang = typeof document === "undefined" ? "" : document.documentElement.lang;
  return lang.toLowerCase().startsWith("it") ? "it-IT" : "en-GB";
}

export function formatNumber(value: number | null | undefined): string {
  if (value === null || value === undefined) return "–";
  return Math.round(value).toLocaleString(siteLocale());
}

/**
 * DataForSEO's estimate of visits a month: "<1" for a fraction under one,
 * which rounding would show as 0 — no visits, and so a bug to the reader
 * (Anthony, 2026-09-30: "how do we have zero traffic when we are in good
 * positions"). Most of a local site's searches estimate under one, a map
 * box above the results taking the clicks.
 */
export function formatVisits(value: number | null | undefined): string {
  if (value !== null && value !== undefined && value > 0 && value < 1) return "<1";
  return formatNumber(value);
}

/** Money the supplier gives in US dollars, whole: "$1,240" — what visits would cost as adverts, a month's spend. */
export function formatDollars(value: number | null | undefined): string {
  return value === null || value === undefined ? "–" : `$${formatNumber(value)}`;
}

/** A cost per click, which comes in US dollars: "$11.82". */
export function formatCpc(value: number | null | undefined): string {
  return value === null || value === undefined ? "–" : `$${value.toFixed(2)}`;
}

/** A big number the way a chart axis or a menu wants it: 1.9K, 34K, 1.2M. */
export function formatCompact(value: number | null | undefined): string {
  if (value === null || value === undefined) return "–";
  return new Intl.NumberFormat(siteLocale(), { notation: "compact", maximumFractionDigits: 1 }).format(value);
}

/**
 * A log scale's mark: compact, and one under 1 to its single figure — 0.05, 0.02 — so marks under 0.1 never read alike.
 * Performance's dots reach 0.02 clicks for every 100 impressions, which the compact form wrote "0" (2026-11-17).
 */
export function formatLogMark(value: number): string {
  return value > 0 && value < 1 ? new Intl.NumberFormat(siteLocale(), { maximumSignificantDigits: 1 }).format(value) : formatCompact(value);
}

/** `2026-09-23` as "23 Sep 2026". */
export function formatDay(day: string | null | undefined): string {
  if (!day) return "–";
  return new Date(`${day}T00:00:00Z`).toLocaleDateString(siteLocale(), {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** `2026-09-23` as "23 Sep" — for chart axes, where the year is on the range picker. */
export function formatShortDay(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString(siteLocale(), { day: "numeric", month: "short", timeZone: "UTC" });
}

/** `2026-10-15` as "15/10/26": a table's day as its first column, short and on one line (Anthony, 25 November 2026). */
export function formatNumericDay(day: string): string {
  return `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(2, 4)}`;
}

/** `2026-09` as "Sep": a month of any year, where the chart pairs each with the same month a year before. */
export function formatMonthName(month: string): string {
  return new Date(`${month}-01T00:00:00Z`).toLocaleDateString(siteLocale(), { month: "short", timeZone: "UTC" });
}

/**
 * `2024-12` as "Dec 24": a chart's month along its axis, short enough that
 * two years of months fit a screen, the year on each so none is lost when a
 * narrow screen leaves some out (Anthony, 2026-10-12).
 */
export function formatShortMonth(month: string): string {
  return new Date(`${month}-01T00:00:00Z`).toLocaleDateString(siteLocale(), { month: "short", year: "2-digit", timeZone: "UTC" });
}

/**
 * `2026-10-05` as "5 October": a day inside a sentence, as the redone screens write it ("No change since 5 October").
 * The year only when it isn't this one.
 */
export function formatDayInWords(day: string): string {
  const thisYear = String(new Date().getUTCFullYear());
  return new Date(`${day}T00:00:00Z`).toLocaleDateString(siteLocale(), {
    day: "numeric", month: "long", ...(day.startsWith(thisYear) ? {} : { year: "numeric" as const }), timeZone: "UTC",
  });
}

/** Names joined as a sentence says them: "kyan.com, cow-shed.com and tomandco.co.uk". */
export const andList = (items: readonly string[]) => (items.length > 1 ? `${items.slice(0, -1).join(", ")} and ${items.at(-1)}` : (items[0] ?? ""));

/** `2026-10` as "October": a month inside a sentence ("in October"). */
export function formatMonthInWords(month: string): string {
  return new Date(`${month}-01T00:00:00Z`).toLocaleDateString(siteLocale(), { month: "long", timeZone: "UTC" });
}

/** `2026-09` as "September 2026". */
export function formatMonth(month: string): string {
  return new Date(`${month}-01T00:00:00Z`).toLocaleDateString(siteLocale(), { month: "long", year: "numeric", timeZone: "UTC" });
}

/**
 * Places moved, as text that does not rely on colour: "▲ 3" up, "▼ 2" down.
 * The owner cannot tell red from green, so the arrow carries the meaning and
 * colour only repeats it. Text for a sentence; a cell is the kit's `Change`
 * (this is frozen in the screen kit's `recipes` list).
 */
export function movement(change: number): { text: string; tone: "up" | "down" | "none" } {
  if (change > 0) return { text: `▲ ${change}`, tone: "up" };
  if (change < 0) return { text: `▼ ${Math.abs(change)}`, tone: "down" };
  return { text: "–", tone: "none" };
}

/**
 * Rows to CSV text: quoted where needed, one header row.
 *
 * Text that begins like a spreadsheet formula (`=`, `+`, `-`, `@`) gets a
 * leading apostrophe. Anchors, keywords and answers come from other people's
 * websites, and a cell reading `=HYPERLINK(…)` would otherwise run when the
 * file is opened. Numbers are left alone: a -5 is a number, not a formula.
 */
export function toCsv(headers: string[], rows: Array<Array<string | number | null | undefined>>): string {
  const cell = (value: string | number | null | undefined) => {
    if (value === null || value === undefined) return "";
    const text = typeof value === "string" && /^[=+\-@\t\r]/.test(value) ? `'${value}` : String(value);
    // Quoted on a carriage return or a semicolon too: a spreadsheet may read
    // either as a break, and start the next cell with a formula.
    return /[",;\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return [headers, ...rows].map((row) => row.map(cell).join(",")).join("\n");
}

/**
 * A website's short name for a chart's axis: its address without "www." or a country's part in front, cut at the
 * first dot, "uk.indeed.com" as "indeed" (Anthony, 24 November 2026: "i dont like too long axis labels"). The whole
 * address goes in the hover.
 */
export function shortHost(host: string): string {
  const bare = host.toLowerCase().replace(/^(?:www\d?|uk|en|m)\./, "");
  return bare.split(".")[0] || bare;
}
