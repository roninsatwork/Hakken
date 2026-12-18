import { describe, expect, test } from "vitest";
import { chosenActions } from "./campaignActions";

/** Each thing's counts campaign by campaign, as rows the chooser reads. */
const places = (counts: Record<string, readonly number[]>) => {
  const most = Math.max(0, ...Object.values(counts).map((list) => list.length));
  return Array.from({ length: most }, (_, at) => new Map(Object.entries(counts).map(([event, list]) => [event, list[at] ?? 0])));
};

describe("which things people did get a column", () => {
  test("a shop's October: the four most counted, with Bought's twin left out", () => {
    const rows = places({
      add_to_cart: [5000, 2500, 1278], begin_checkout: [2000, 1000, 434], checkout_complete: [360, 202, 100], purchase: [356, 200, 98], newsletter_sign_ups: [80, 400, 72],
      contact_us_submit: [4, 2, 1], "contact-us-submit": [4, 2, 1], confirmation: [0, 0, 0], order_form: [], view_cart: [],
    });
    expect(chosenActions(rows)).toEqual(["add_to_cart", "begin_checkout", "purchase", "newsletter_sign_ups"]);
  });

  test("two different things with close totals both keep their column", () => {
    // Twelve months of one shop's campaigns: 5,573 sales and 5,441 newsletter sign-ups, a fifth apart campaign by campaign.
    const rows = places({ purchase: [3000, 1800, 773], checkout_complete: [3010, 1808, 778], newsletter_sign_ups: [2500, 2300, 641], add_to_cart: [40_000, 20_000, 17_839] });
    expect(chosenActions(rows)).toEqual(["add_to_cart", "purchase", "newsletter_sign_ups"]);
  });

  test("two spellings of one thing are one column, however few the campaigns", () => {
    const chosen = chosenActions(places({ contact_us_submit: [7], "contact-us-submit": [7], phone_click: [3] }));
    expect(chosen).toHaveLength(2);
    expect(chosen[1]).toBe("phone_click");
  });

  test("one or two campaigns can't show that two totals are one thing", () => {
    expect(chosenActions(places({ form_sent: [40], brochure_download: [41] }))).toEqual(["brochure_download", "form_sent"]);
  });

  test("two campaigns whose counts match exactly can, once the thing happened often enough", () => {
    expect(chosenActions(places({ purchase: [60, 30], checkout_complete: [60, 30] }))).toEqual(["purchase"]);
    expect(chosenActions(places({ purchase: [60, 30], newsletter_sign_ups: [58, 32] }))).toHaveLength(2);
    expect(chosenActions(places({ form_sent: [3, 1], phone_click: [3, 1] }))).toHaveLength(2);
  });

  test("with a floor, two small counts are never called the same thing", () => {
    const rows = places({ form_sent: [2, 1, 1], phone_click: [2, 1, 1] });
    expect(chosenActions(rows)).toHaveLength(1);
    expect(chosenActions(rows, 4, 30)).toHaveLength(2);
  });

  test("a website with no shop keeps its own conversions", () => {
    expect(chosenActions(places({ form_submit: [40], phone_number_click: [12], email_link_click: [9] }))).toEqual(["form_submit", "phone_number_click", "email_link_click"]);
  });

  test("things nobody did get no column, and nothing done means no columns", () => {
    expect(chosenActions(places({ purchase: [0], contact: [0] }))).toEqual([]);
    expect(chosenActions([])).toEqual([]);
  });

  test("the most it takes is four", () => {
    expect(chosenActions(places({ a: [1000], b: [500], c: [250], d: [120], e: [60], f: [30] }))).toEqual(["a", "b", "c", "d"]);
  });

  test("a purchase is kept, however few, while it's among the four or not", () => {
    expect(chosenActions(places({ a: [1000], b: [500], c: [250], d: [120], purchase: [3] }))).toEqual(["a", "b", "c", "purchase"]);
  });
});
