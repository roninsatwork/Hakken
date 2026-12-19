import type { FunctionReturnType } from "convex/server";
import type { api } from "@/convex/_generated/api";
import { pageAddress } from "@/convex/utils/urlParts";

/**
 * Part 07's figures and the keyword page's, worked out once for the screens and their eyes alike
 * (insights-page-tracked-ranks-plan-2026-12-18.md): a figure the eye names is the figure on the screen.
 */

export type PageRanks = FunctionReturnType<typeof api.insightsPageRanks.pageRanks>;
export type KeywordRanks = FunctionReturnType<typeof api.insightsPageRanks.keywordRanks>;
/** A tracked website's page as a page is named everywhere: with its website ("tomandco.co.uk/ai-agency-consultancy"). */
/**
 * A tracked website's page as a link to follow: its live page, opened in a new tab outside Hakken (Anthony, 18 December
 * 2026, asked whether it should stay unclickable or open their page: "Open their page"). The one link in Insights that
 * leaves it, by his choice, against "It stays inside Insights".
 */
export const theirUrl = (host: string, page: string | null) => (page === null ? null : `https://${host}${page || "/"}`);

export const theirPage = (host: string, page: string | null, own: string) => (page === null ? undefined : pageAddress(`https://${host}${page || "/"}`, own));

/** What the eye calls the tracked websites, as Visibility's keyword screen names them (`sites.seesNames`). */
export type TrackedNames = { rivals: string; rivalsAbove: string; rivalsMissing: string };

/**
 * The keyword page's figures for its eye, in the shape Visibility's keyword screen hands its own (`searchSees`), so
 * both read the keyword with the same rules (`visibility.keywordRecord`'s findings) and never disagree: the search with
 * the website's position, page and volume, and each website at its position on Google, with its page and the day
 * Visibility checked it. Visibility's newest check only: this page has no dates, so nothing moved is handed.
 */
export function keywordEyeData(read: Extract<KeywordRanks, { state: "READY" }>, host: string, names: TrackedNames) {
  const mine = read.yours?.position ?? null;
  return {
    search: {
      name: read.keyword,
      ...(mine !== null ? { position: mine } : {}),
      ...(read.volume !== null ? { volume: read.volume } : {}),
      ...(read.yours ? { page: read.yours.page || "/" } : {}),
    },
    from: read.from,
    checkedOn: read.yours?.day ?? null,
    // Tracked websites Visibility hasn't checked yet: no place known, never "not on Google".
    notCheckedYet: read.websites.filter((website) => !website.checked).map((website) => website.host),
    names,
    websites: [
      { name: host, you: true, ...(mine !== null ? { placeOnGoogle: mine } : {}) },
      ...read.tracked.map((standing) => ({
        name: standing.host,
        you: false,
        ...(standing.position !== null ? { placeOnGoogle: standing.position } : {}),
        ...(standing.page !== null ? { page: theirPage(standing.host, standing.page, host) } : {}),
        checkedOn: standing.day,
      })),
    ],
  };
}

/**
 * The figures part 07's boxes show, worked out from its rows: every keyword where a tracked website shows on Google
 * (Anthony, 18 December 2026: "Change the boxes"). Keywords counts them all, Outranked on those with a tracked website
 * above the page, You lead on those with every tracked website below it, and Best position is the page's highest on
 * any of them, with its keyword.
 */
export function aheadFigures(read: Extract<PageRanks, { state: "READY" }>) {
  const outranked = read.rows.filter((row) => row.above.length > 0).length;
  const best = read.rows.reduce<(typeof read.rows)[number] | null>((top, row) => (top === null || row.position < top.position ? row : top), null);
  return { keywords: read.rows.length, outranked, lead: read.rows.length - outranked, best };
}

/** Which of part 07's keywords its chart shows: the Show menu's choice, set by a box's link (`?ranks=`). */
export type RanksShown = "all" | "outranked" | "lead";
export const RANKS_SHOWN: readonly RanksShown[] = ["all", "outranked", "lead"];
export const shownOf = (value: string | null): RanksShown => (RANKS_SHOWN as readonly string[]).includes(value ?? "") ? (value as RanksShown) : "all";
export function rowsShown<Row extends { above: readonly unknown[] }>(rows: readonly Row[], shown: RanksShown): Row[] {
  if (shown === "outranked") return rows.filter((row) => row.above.length > 0);
  if (shown === "lead") return rows.filter((row) => row.above.length === 0);
  return [...rows];
}
