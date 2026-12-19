/**
 * A Search Console list as a download (search-console-plan.md §13.1, "Download
 * all (CSV)"): the figures a file can hold and how each is written, shared by
 * the server, which builds a ready-made list's file, and the page, which
 * builds the file of a list asked of Google from the rows it already holds
 * (drift fixes, 2026-10-03: those lists had no download). Pure.
 */

/** The figures a download can hold, by the row's own names. */
export const EXPORT_FIELDS = [
  "key", "clicks", "change", "impressions", "ctr", "position", "positionChange", "count", "top", "tracked", "kind",
  "volume", "brand", "usualCtr", "expected", "topShare", "next", "nextShare", "gap", "previousClicks", "previousPosition", "swaps", "longTail",
] as const;
export type ExportField = (typeof EXPORT_FIELDS)[number];

// A field a row may leave out (Keyword cannibalisation's `swaps`) is blank in the file.
type ExportRow = { [Field in ExportField]?: string | number | boolean | null };

/**
 * A position in a downloaded file: one decimal, a half to the even tenth as Search Console writes it and the screen
 * shows it (`formatPosition`): 9.25 is 9.2, 8.75 is 8.8 and a move of -0.75 is -0.8. It reads the number as written
 * (16.95, not the 16.949… stored), as the screen's rounding does. Rounding every half up wrote 9.3 where the screen and
 * Google say 9.2 (data audit, 16 December 2026).
 */
export function filePosition(value: number | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  const written = Math.abs(value).toString();
  // A number written with an exponent is far too big or too small to sit on a half.
  if (written.includes("e")) return Math.round(value * 10) / 10 || 0;
  const [whole, decimals = ""] = written.split(".");
  const tenths = Number(whole) * 10 + Number(decimals[0] ?? "0");
  const next = Number(decimals[1] ?? "0");
  const up = next > 5 || (next === 5 && (decimals.length > 2 || tenths % 2 === 1));
  const rounded = (tenths + (up ? 1 : 0)) / 10;
  return value < 0 && rounded !== 0 ? -rounded : rounded;
}

/** A rate or a share, 0–1, in a downloaded file: a percentage with two decimals. */
export function filePercent(value: number | null | undefined): number | null {
  return value === null || value === undefined ? null : Math.round(value * 10_000) / 100;
}

/** A figure as a spreadsheet reads it: rates in per cent, positions to one place. */
export function exportValue(row: ExportRow, field: ExportField): string | number | null {
  const value = row[field];
  if (value === null || value === undefined) return null;
  if (typeof value === "boolean") return value ? "yes" : "";
  if (typeof value === "string") return value;
  if (field === "ctr" || field === "usualCtr" || field === "topShare" || field === "nextShare") return filePercent(value);
  if (field === "position" || field === "positionChange" || field === "previousPosition") return filePosition(value);
  return value;
}

/** What a download's file name says it holds: the page's rule, a tracked list's kind too, or the list — and its dates. */
export function exportFileName(host: string, view: string | undefined, dimension: string, from: string, to: string): string {
  const list = view === "tracked" ? `tracked-${dimension}` : view && view !== "all" ? view : dimension;
  return `${host}-search-console-${list}-${from}-${to}.csv`;
}
