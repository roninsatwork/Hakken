import { PURCHASE_EVENT } from "./analyticsEvents";

/**
 * Which things people did get a column in "What people did after they arrived" (docs/plans/active/campaigns-new-page-plan-2026-11-05.md,
 * step 5): the website's most counted things, at most four. One that's nearly the same as another is left out, as it's the same
 * thing counted twice: More Handles counts `checkout_complete` 662 times and `purchase` 654. A purchase is kept over its twin.
 */
export const MOST_ACTIONS = 4;
/**
 * A thing is one already chosen when their counts, taken campaign by campaign (or channel by channel), are this close. Totals alone
 * took two different things for one: over 12 months a shop's campaigns brought 5,573 sales and 5,441 newsletter sign-ups, and the
 * sign-ups lost their column (18 December 2026). Campaign by campaign those are a fifth apart, and a sale counted twice under a
 * tenth.
 */
const NEARLY_THE_SAME = 0.1;
/** Campaigns or channels two things must share before near counts can show they're one: with fewer, two totals meet by chance. */
const PLACES_TO_TELL = 3;
/** With only two, they're one when both match exactly and the thing happened this often: 60 and 30 twice over isn't chance. */
const MATCHED_IN_TWO = 20;

/** One name whatever joins its words: `contact_us_submit` and `contact-us-submit`. */
const spelling = (event: string) => event.toLowerCase().replace(/[^a-z0-9]+/g, "");

/**
 * `places`: each campaign's (or channel's) counts by event. With `nearlyFrom`, two counts under it are never called the same thing:
 * Channels' Events menu lists every key event, and a small website's form and phone click can happen four times each by chance
 * (channels-new-page-plan-2026-11-06.md, step 4).
 */
export function chosenActions(places: ReadonlyArray<ReadonlyMap<string, number>>, most = MOST_ACTIONS, nearlyFrom = 0): string[] {
  const totals = new Map<string, number>();
  for (const place of places) for (const [event, count] of place) totals.set(event, (totals.get(event) ?? 0) + count);
  const sameThing = (one: string, other: string) => {
    const most = Math.max(totals.get(one) ?? 0, totals.get(other) ?? 0);
    if (most < nearlyFrom) return false;
    const both = places.map((place) => [place.get(one) ?? 0, place.get(other) ?? 0] as const).filter(([a, b]) => a > 0 || b > 0);
    if (both.length < PLACES_TO_TELL && spelling(one) !== spelling(other)) return both.length === 2 && most >= MATCHED_IN_TWO && both.every(([a, b]) => a === b);
    return both.reduce((sum, [a, b]) => sum + Math.abs(a - b), 0) <= NEARLY_THE_SAME * most;
  };
  const ranked = [...totals.entries()].filter(([, count]) => count > 0).sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]));
  const purchase = ranked.find(([event]) => event === PURCHASE_EVENT);
  const chosen: Array<[string, number]> = purchase ? [purchase] : [];
  for (const entry of ranked) {
    if (chosen.length >= most) break;
    if (chosen.some(([event]) => event === entry[0] || sameThing(event, entry[0]))) continue;
    chosen.push(entry);
  }
  return chosen.sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0])).map(([event]) => event);
}

/** Ask Hakken's words for the things people do in a shop. Any other goes by Google's name, with its dashes taken out. */
const ACTION_WORDS: Readonly<Record<string, string>> = {
  add_to_cart: "Added to basket",
  begin_checkout: "Started checkout",
  purchase: "Bought",
  newsletter_sign_ups: "Signed up for emails",
};
export const actionWords = (event: string) => ACTION_WORDS[event] ?? event.replace(/[_-]+/g, " ").trim();
