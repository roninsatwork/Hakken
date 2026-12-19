import type { QueryCtx } from "./_generated/server";
import { MAX_GOOGLE_UPDATES, updatesRunning } from "./googleUpdates";
import { shiftDay } from "./utils/insightFacts";
import { HISTORY_REACH_DAYS } from "./utils/analyticsHistory";
import { updateSpans, type Days, type Parts, type UpdateChange } from "./utils/updateChanges";

/**
 * What every section's read of its Google updates shares (google-update-lengths-plan-2026-12-19.md): the updates running in
 * a chart's dates, and each one's two totals from the section's own sum. A section saves the totals of a finished update
 * before its days go, keyed by the days themselves, so an update whose dates Google corrects is added up again rather than
 * read wrong.
 */

type Reader = { db: QueryCtx["db"] };

/** How a span is keyed where its total is saved: "2026-11-10_2026-11-24". */
export const spanKeyOf = (days: Days) => `${days.from}_${days.to}`;

/** Each update running in a chart's dates with its two totals. `sum` is null for days the section doesn't hold. */
export async function changesIn(ctx: Reader, chart: Days, newest: string | null | undefined, sum: (days: Days) => Promise<Parts | null>): Promise<UpdateChange[]> {
  if (!newest) return [];
  const changes: UpdateChange[] = [];
  for (const update of await updatesRunning(ctx as QueryCtx, chart)) {
    const spans = updateSpans({ startedOn: update.startedOn, finishedOn: update.finishedOn ?? null }, newest);
    if (!spans) continue;
    const [during, before] = [await sum(spans.during), await sum(spans.before)];
    changes.push({ updateId: update._id, duringDays: spans.during, beforeDays: spans.before, soFar: spans.soFar, during, before });
  }
  return changes;
}

/** Both spans of each update Google says has finished, oldest first, once the days it ran are settled (`settleDays` after its last), back as far as the longest figures are kept. */
async function finishedUpdates(ctx: Reader, newest: string, settleDays: number): Promise<Days[][]> {
  const floor = shiftDay(newest, -(HISTORY_REACH_DAYS - 1));
  return (await updatesRunning(ctx as QueryCtx, { from: floor, to: newest })).slice(-MAX_GOOGLE_UPDATES).flatMap((update) => {
    if (update.finishedOn === undefined || shiftDay(update.finishedOn, settleDays) > newest) return [];
    const found = updateSpans({ startedOn: update.startedOn, finishedOn: update.finishedOn }, newest);
    return found ? [[found.during, found.before]] : [];
  });
}

/**
 * The spans whose totals are saved as of `newest`: both of each finished update. One whose days before aren't all held is
 * left to the section's own sum, which saves nothing for it.
 */
export async function spansToSave(ctx: Reader, newest: string, settleDays: number): Promise<Days[]> {
  // Two updates on the same days share a total.
  return [...new Map((await finishedUpdates(ctx, newest, settleDays)).flat().map((span) => [spanKeyOf(span), span])).values()];
}

/** Past updates one website asks its source for in a night, so eight take four (Anthony, 19 December 2026: "Yes, add it"). */
export const UPDATES_A_NIGHT = 2;

/**
 * Tonight's share of the past updates a section has no totals for and can't add up any more: the newest first. `stateOf` says
 * whether a span is held or has to be asked for, or is one the source no longer has. An update's two spans go together, as
 * neither says anything alone: with one gone, the other isn't asked for.
 */
export async function spansToAsk(ctx: Reader, newest: string, settleDays: number, stateOf: (days: Days) => Promise<"held" | "ask" | "gone">): Promise<Days[]> {
  const asked: Days[] = [];
  let updates = 0;
  for (const spans of (await finishedUpdates(ctx, newest, settleDays)).reverse()) {
    const states: Array<"held" | "ask" | "gone"> = [];
    for (const days of spans) states.push(await stateOf(days));
    const due = spans.filter((days, at) => states[at] === "ask" && !asked.some((one) => spanKeyOf(one) === spanKeyOf(days)));
    if (due.length === 0 || states.includes("gone")) continue;
    asked.push(...due);
    updates += 1;
    if (updates === UPDATES_A_NIGHT) break;
  }
  return asked;
}
