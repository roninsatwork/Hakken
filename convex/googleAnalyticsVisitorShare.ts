import type { QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { slotKey } from "./googleAnalyticsCollect";
import type { ListRow, VisitorList } from "./googleAnalyticsLists";
import { readSlot } from "./googleAnalyticsRows";
import type { AnalyticsPeriod } from "./googleAnalyticsSchema";
import { isUnknownValue } from "./utils/analyticsUnknown";

/**
 * Whether two spans' ages, genders or interests can be set against each other. Google knows these for only some visits, and the
 * share it knows can drop on its own: it stopped sending interests for every website on 4 December 2026 while ages went on. One
 * shop's This month then held three days of interests beside ten before, and read as a fall of three quarters in a month its
 * visits rose 21% (18 December 2026).
 *
 * So the spans are compared only where Google knew about as large a share of the visits in both. It asks nothing of Google and
 * needs no date: it answers the same for a gap now, one long past, and one Google fills in later.
 */

/** The lists Google knows for only some visits. */
const PLACED_LISTS: readonly string[] = ["age", "gender", "interest"] satisfies VisitorList[];

/** The least one span's share may be of the other's: under half, and the two aren't compared. November's shares sat within a third of October's on every website read. */
export const ALIKE_SHARE = 0.5;

/** The span Google knew far fewer visits in: the dates chosen, or those before. */
export type Apart = "now" | "before";

/** The visits whose age, gender or interest Google knew, for each visit it counted. A person has many interests, so theirs can pass one. */
function placedShare(rows: ReadonlyArray<Pick<ListRow, "key" | "visits">>, visits: number): number {
  return rows.reduce((sum, row) => sum + (isUnknownValue(row.key) ? 0 : row.visits), 0) / visits;
}

export function placedApart(now: { rows: ReadonlyArray<Pick<ListRow, "key" | "visits">>; visits: number }, before: { rows: ReadonlyArray<Pick<ListRow, "key" | "visits">>; visits: number }): Apart | null {
  // With no visits in a span there was nobody for Google to know.
  if (now.visits === 0 || before.visits === 0) return null;
  const shares = { now: placedShare(now.rows, now.visits), before: placedShare(before.rows, before.visits) };
  if (shares.now < shares.before * ALIKE_SHARE) return "now";
  return shares.before < shares.now * ALIKE_SHARE ? "before" : null;
}

/** The same for a list as it's kept, its visits read from the website's own totals: null for a list Google knows for every visit. */
export async function spansApart(
  ctx: { db: QueryCtx["db"] }, holdId: Id<"companyWebsites">, list: string, dates: { period: AnalyticsPeriod; device: string; country?: string },
  now: ReadonlyArray<ListRow>, before: ReadonlyArray<ListRow> | null,
): Promise<Apart | null> {
  if (!before || !PLACED_LISTS.includes(list)) return null;
  const visitsIn = async (which: "NOW" | "BEFORE") =>
    (await readSlot(ctx, holdId, slotKey("total", dates.period, which, dates.device, dates.country ?? "")))?.rows.reduce((sum, row) => sum + row.visits, 0) ?? 0;
  return placedApart({ rows: now, visits: await visitsIn("NOW") }, { rows: before, visits: await visitsIn("BEFORE") });
}
