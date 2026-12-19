/**
 * A CSV cell of a file built on the server: quoted when it needs to be, and text that begins like a spreadsheet formula
 * made harmless with a leading apostrophe, as keywords, pages and answers come from other people's websites (`toCsv` in
 * the Sites screens does the same). Quoted on a carriage return too, which some spreadsheets read as a new row, and on a
 * semicolon, which a spreadsheet set to Italian splits on: either could otherwise start a cell with a formula mid-line.
 * Shared since 19 December 2026 by Visibility's, Search Console's and Insights' downloads.
 */
export function csvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) return "";
  const text = typeof value === "string" && /^[=+\-@\t\r]/.test(value) ? `'${value}` : String(value);
  return /[",;\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** One row of the file. */
export const csvLine = (values: ReadonlyArray<string | number | boolean | null | undefined>): string => values.map(csvCell).join(",");
