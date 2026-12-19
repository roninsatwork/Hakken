import { v, type Infer } from "convex/values";
import { shiftDay } from "./insightFacts";

/**
 * What a chart's figures did while a Google update ran (docs/plans/active/google-update-lengths-plan-2026-12-19.md): the
 * days it ran, set against the same days of the week, as few whole weeks back as clear it. November 2026's ran from 10 to 24
 * November, so it's set against 20 October to 3 November. Pure: every chart, the nightly saves and Ask Hakken use this one sum.
 */

const DAY_MS = 86_400_000;
const daysFrom = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);

export type Days = { from: string; to: string };
/** How many days two dates hold, both counted. */
export const daysIn = (days: Days) => daysFrom(days.from, days.to) + 1;

/** An update's two spans. `soFar` while it's still running, or while the source hasn't sent its last days yet. */
export type UpdateSpans = { during: Days; before: Days; soFar: boolean };

/** Null until the source has sent a day of the update. `newest` is the newest day it holds. */
export function updateSpans(update: { startedOn: string; finishedOn: string | null }, newest: string): UpdateSpans | null {
  if (newest < update.startedOn) return null;
  const end = update.finishedOn !== null && update.finishedOn <= newest ? update.finishedOn : newest;
  const during = { from: update.startedOn, to: end };
  const back = 7 * Math.ceil(daysIn(during) / 7);
  return { during, before: { from: shiftDay(during.from, -back), to: shiftDay(during.to, -back) }, soFar: end !== update.finishedOn };
}

/** A chart's figures added up over some days, by name: clicks, impressions, visits. Never a finished rate. */
export type Parts = Record<string, number>;
export const partsValidator = v.record(v.string(), v.number());

/**
 * An update as a chart draws its change. `during` and `before` are null where the days aren't held, and the card then says
 * so: the grey and the dates always show, never a guess.
 */
export const updateChangeValidator = v.object({
  updateId: v.id("googleUpdates"),
  duringDays: v.object({ from: v.string(), to: v.string() }),
  beforeDays: v.object({ from: v.string(), to: v.string() }),
  soFar: v.boolean(),
  during: v.union(partsValidator, v.null()),
  before: v.union(partsValidator, v.null()),
});
export type UpdateChange = Infer<typeof updateChangeValidator>;

/** How a figure moves: a count and a rate by a percentage, an average position by places, where 1 is best. */
export type Moves = "count" | "rate" | "places";

/**
 * How far a figure moved: a whole percentage, or places to one decimal, up always better. Null with nothing to set it
 * against.
 */
export function movedBy(during: number | null, before: number | null, moves: Moves): number | null {
  if (during === null || before === null) return null;
  // Each rounded first, so the move is the one between the two figures the card shows.
  if (moves === "places") return (Math.round(before * 10) - Math.round(during * 10)) / 10;
  // From none to some has no percentage: the card shows both figures. None both times is no change.
  if (during === 0 && before === 0) return 0;
  return before > 0 ? Math.round(((during - before) / before) * 100) : null;
}
