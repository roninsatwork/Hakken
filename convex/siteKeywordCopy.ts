import type { Doc, Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { keywordsCopyKey, readListCopy } from "./siteListCopies";
import { KEYWORD_COPY_FIELDS } from "./utils/keywordCopyLayout";
import { kdBandFor, type KdBand } from "./utils/siteShapes";

/**
 * The compact copy of a site's keywords (docs/plans/active/
 * sites-table-pages-plan.md §5.2): every search it has a row for, from one
 * place, with what All keywords, a page's keywords, Wins and losses and a
 * competitor's shared searches are searched, filtered and sorted by. Written
 * by the site rebuild, which reads every keyword already
 * (`siteSummaries.rebuildSiteNow`), and read here.
 *
 * The copy keeps the rebuild's two days beside it: the ranking day, whose
 * moves Wins and losses shows (T10), and the latest check, before which a
 * search still held was not seen again (T9).
 */

/** The layout of a copy's rows, kept with its key in `utils/keywordCopyLayout.ts`. */
export { KEYWORD_COPY_FIELDS };

export type KeywordCopyRow = {
  id: Id<"siteKeywordRanks">;
  keyword: string;
  position: number | null;
  band: Doc<"siteKeywordRanks">["band"];
  page: string;
  /** Null when the search's volume is not known. */
  volume: number | null;
  intent: Doc<"siteKeywordRanks">["intent"];
  status: Doc<"siteKeywordRanks">["status"];
  change: number;
  day: string;
  kdBand: KdBand | null;
  cpc: number | null;
  traffic: number | null;
  /** How hard the search is, 0–100: what Content gap shows and sorts by, worked out from these copies (`siteContentGap.ts`). */
  difficulty: number | null;
};

/** A keyword as its row stands, or as the rebuild is about to mark it lost. */
export function keywordCopyTuple(row: Doc<"siteKeywordRanks">, lostOn?: string): unknown[] {
  if (lostOn !== undefined) {
    return [row._id, row.keyword, null, "zz_none", row.page, row.volumeKnown ? row.volume : null, row.intent, "LOST", 0, lostOn, kdBandFor(row.difficulty) ?? null, row.cpc ?? null, null, row.difficulty ?? null];
  }
  return [
    row._id, row.keyword, row.position ?? null, row.band, row.page, row.volumeKnown ? row.volume : null, row.intent, row.status,
    row.change, row.day, kdBandFor(row.difficulty) ?? null, row.cpc ?? null, row.traffic ?? null, row.difficulty ?? null,
  ];
}

function decode(tuple: unknown[]): KeywordCopyRow {
  const [id, keyword, position, band, page, volume, intent, status, change, day, kdBand, cpc, traffic, difficulty] = tuple;
  return {
    id: id as Id<"siteKeywordRanks">,
    keyword: keyword as string,
    position: position as number | null,
    band: band as KeywordCopyRow["band"],
    page: page as string,
    volume: volume as number | null,
    intent: intent as KeywordCopyRow["intent"],
    status: status as KeywordCopyRow["status"],
    change: change as number,
    day: day as string,
    kdBand: kdBand as KeywordCopyRow["kdBand"],
    cpc: cpc as number | null,
    traffic: traffic as number | null,
    difficulty: difficulty as number | null,
  };
}

export type KeywordCopy = {
  rows: KeywordCopyRow[];
  /** The day of the rebuild's last check: the moves Wins and losses shows, as the menu counts them. */
  rankingDay: string | null;
  /** The day of the latest keyword check that has fully arrived (T9), or null when there is none to judge by. */
  latestCheckDay: string | null;
  /** The check before it, of the same kind: a search held then and not at the latest left the list (§4.C). */
  previousCheckDay: string | null;
  /** Whether every keyword is here, or only the most searched (`most`). */
  whole: boolean;
};

/** A site's keyword copy from one place, or null while it has none yet. `most`: only its first parts, the most searched (`partsEach`). */
export async function readKeywordCopy(ctx: { db: QueryCtx["db"] }, websiteId: Id<"websites">, locationCode: number, most?: number): Promise<KeywordCopy | null> {
  const copy = await readListCopy(ctx, "keywords", keywordsCopyKey(websiteId, locationCode), KEYWORD_COPY_FIELDS, most);
  if (!copy) return null;
  const rankingDay = typeof copy.meta.rankingDay === "string" ? copy.meta.rankingDay : null;
  const kept = typeof copy.meta.latestCheckDay === "string" ? copy.meta.latestCheckDay : null;
  const rows = copy.rows.map(decode);
  // The latest check is never past the newest search the copy holds: a copy built while a list that kept only its last,
  // empty page counted as the latest (`listDayReach`, 2026-11-03) called every search "older", and the Keywords page
  // listed none. Read as the check its searches came from, and the check before it as none of its own.
  const newest = rows.reduce<string | null>((latest, row) => (latest === null || row.day > latest ? row.day : latest), null);
  const latestCheckDay = kept !== null && newest !== null && newest < kept ? newest : kept;
  const previous = typeof copy.meta.previousCheckDay === "string" ? copy.meta.previousCheckDay : null;
  const previousCheckDay = previous !== null && latestCheckDay !== null && previous >= latestCheckDay ? null : previous;
  return { rows, rankingDay, latestCheckDay, previousCheckDay, whole: copy.whole };
}

/**
 * A site's latest keyword check from one place, read from its copy's header alone: one lookup, no rows. Where each
 * tracked website stood is read at its own latest check, never from an older one (Anthony, 18 December 2026, of
 * chilliapple.co.uk at 1 for "app building company" from 5 October beside its check of 27 November: "this should be
 * latest checks only"). Unlike `readKeywordCopy`, it can't hold the day to the newest search the copy has, so it's
 * only for judging a row as older, never for listing a copy's searches.
 */
export async function keywordCheckDay(ctx: { db: QueryCtx["db"] }, websiteId: Id<"websites">, locationCode: number): Promise<string | null> {
  const header = await ctx.db
    .query("siteListCopies")
    .withIndex("by_kind_key", (q) => q.eq("kind", "keywords").eq("key", keywordsCopyKey(websiteId, locationCode)))
    .unique();
  if (!header || header.fields.join("\u0000") !== KEYWORD_COPY_FIELDS.join("\u0000")) return null;
  return typeof header.meta.latestCheckDay === "string" ? header.meta.latestCheckDay : null;
}

/**
 * Where a keyword stands against the latest check (T9): `lost`, known to
 * rank no longer; `older`, still held from a check before the latest, not
 * seen since — kept, and never called lost, for a list held below the site's
 * real total says nothing of the searches it left out; or `current`.
 */
export function keywordStanding(row: { status: KeywordCopyRow["status"]; position: number | null; day: string }, latestCheckDay: string | null): "lost" | "older" | "current" {
  if (row.status === "LOST" || row.position === null) return "lost";
  if (latestCheckDay !== null && row.day < latestCheckDay) return "older";
  return "current";
}
