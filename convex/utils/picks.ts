import { v } from "convex/values";

/**
 * A filter's picks, as a list is asked for them: several since the filters became tick lists (Anthony, 2026-11-26: "make this a
 * rule - multi select drop downs"), one from a link or another reader, and none at all for everything. A row is kept when its own
 * value is among them. Nothing ticked is an empty list, which keeps no row.
 */
export const picksValidator = v.optional(v.union(v.string(), v.array(v.string())));

export type Picks = string | readonly string[] | undefined;

export const picksOf = (picks: Picks): readonly string[] | null => (picks === undefined ? null : typeof picks === "string" ? [picks] : picks);

export function isPicked(picks: Picks, value: string): boolean {
  const list = picksOf(picks);
  return list === null || list.includes(value);
}
