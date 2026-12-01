/**
 * Each website's figures from the chart's lines, as Keywords' screens hand them to the eye (`visibilityKeywords.ts`). This
 * file held what Backlinks' Summary, Compared with rivals, Link quality, Where links come from, Anchors, Referring IPs and
 * New and lost links handed the eye; they came off on 30 November 2026 (backlinks-trim-2026-11-30.md). Referring
 * domains, a linking website and Broken backlinks hand theirs from `visibilityLinkLists.ts`.
 */

type Figures = Record<string, unknown>;
type Line = { host: string; isYou: boolean; points: readonly Figures[]; before: Figures | null };

const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

/**
 * Each website's figures at the end of the dates, and where it stood before them, from the chart's lines
 * (`siteCharts.siteSeries` with rivals): as the Summary's boxes read them (newest in the dates, else the newest before),
 * and the newest check before the dates as "before" only where a check in the dates moved it on.
 */
export function websitesOf(lines: readonly Line[], fields: readonly string[]): Figures[] {
  return lines.map((line) => {
    const row: Figures = { name: line.host, you: line.isYou };
    const before: Figures = {};
    for (const field of fields) {
      const inDates = [...line.points].reverse().find((point) => isNumber(point[field]));
      const earlier = line.before && isNumber(line.before[field]) ? (line.before[field] as number) : undefined;
      const first = line.points.find((point) => isNumber(point[field]));
      const now = inDates ? (inDates[field] as number) : earlier;
      if (now !== undefined) row[field] = now;
      // Before: the newest check before the dates, else the first in them where the dates hold two or more.
      const from = inDates ? (earlier ?? (first !== inDates ? (first?.[field] as number | undefined) : undefined)) : undefined;
      if (from !== undefined) before[field] = from;
    }
    if (isNumber(row.backlinks) && isNumber(row.referringDomains) && row.referringDomains > 0) row.linksPerWebsite = Math.round((row.backlinks / row.referringDomains) * 10) / 10;
    return Object.keys(before).length > 0 ? { ...row, before } : row;
  });
}
