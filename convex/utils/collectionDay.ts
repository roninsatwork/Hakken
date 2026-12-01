import { parseScheduleConfig } from "../workflowScheduleService";

/**
 * A website's collection: once a month, on a day of its own
 * (docs/plans/active/monthly-collection-plan-2026-11-30.md; Anthony,
 * 2026-11-30: "only once a month a date we choose at the site level").
 *
 * Still the shared schedule format, so the dispatcher's helpers read it
 * (`workflowScheduleService`). Only the day is chosen: it falls due at the
 * first minute of that day, UK time, so the Planner's one run a day queues it
 * that day. A time of its own did nothing but make a website late, when it
 * came after the Planner's run.
 */
const COLLECTION_TIME = "00:00";
const COLLECTION_TIMEZONE = "Europe/London";

/** The last day of the month a website can be collected on: the one every month has. */
export const LAST_COLLECTION_DAY = 28;

/** A website's collection interval: once a month, on `day`. */
export function monthlyCollectionInterval(day: number): string {
  return JSON.stringify({
    version: 2,
    kind: "recurring",
    cadence: "monthly",
    dayOfMonth: day,
    timeLocal: COLLECTION_TIME,
    timezone: COLLECTION_TIMEZONE,
  });
}

/** The day of the month a collection interval falls on, or null when it isn't a monthly one. */
export function collectionDayOf(intervalStr: string | null | undefined): number | null {
  if (!intervalStr) return null;
  const config = parseScheduleConfig(intervalStr);
  if (!config || !("version" in config) || config.kind !== "recurring" || config.cadence !== "monthly") return null;
  return config.dayOfMonth;
}
