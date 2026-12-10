import { describe, expect, test } from "vitest";

import { FIT_PAGES, FIT_SEARCHES, fitOf, fitState, fitWithOwn, mayAdvise } from "./topicFit";
import { NOTHING_OWN } from "./topicOwnPages";

/** Whether the business sells a topic: what Jev reads, and what its answer means for What to do. */

const answer = (choice: string, acted = true) => ({ acted, choice, source: "TYPESAFE" as const });

describe("whether the business sells a topic", () => {
  test("Jev reads the topic's searches and the pages that rank for them, so a client's project shows as one", () => {
    const business = { address: "ronins.co.uk", does: "Web design and apps" };
    expect(fitState({ key: "app-land", name: "App land", searches: ["app land", "land app"], pages: [{ website: "plugandplaydesign.co.uk", page: "/work/land-app/" }], own: { pages: [{ page: "/apps/", title: "Apps", same: false }], products: 2, mayBeNew: true }, sold: false }, business)).toEqual({
      business,
      topic: { name: "App land", searches: ["app land", "land app"], pages: ["plugandplaydesign.co.uk/work/land-app/"], ownPages: ["/apps/ (Apps)"], ownProducts: 2 },
    });
    const long = fitState({ key: "k", name: "K", searches: Array.from({ length: 20 }, (_, at) => `s${at}`), pages: Array.from({ length: 9 }, (_, at) => ({ website: "a.uk", page: `/${at}/` })), own: NOTHING_OWN, sold: false }, business) as { topic: { searches: string[]; pages: string[] } };
    expect([long.topic.searches.length, long.topic.pages.length]).toEqual([FIT_SEARCHES, FIT_PAGES]);
  });

  test("a sure answer decides, an unsure one is unsure, and a rule's answer is none", () => {
    expect(["sells", "reads", "outside", "other"].map((choice) => fitOf(answer(choice)))).toEqual(["SELLS", "READS", "OUTSIDE", "UNSURE"]);
    expect(fitOf(answer("sells", false))).toBe("UNSURE");
    expect(fitOf({ acted: true, choice: "sells", source: "RULES" })).toBeNull();
    expect(fitOf(null)).toBeNull();
  });

  test("what the website itself sells is sold, whatever Jev wasn't sure of, unless people only read about it", () => {
    expect((["SELLS", "READS", "OUTSIDE", "UNSURE"] as const).map((fit) => fitWithOwn(fit, true))).toEqual(["SELLS", "READS", "SELLS", "SELLS"]);
    expect((["SELLS", "READS", "OUTSIDE", "UNSURE"] as const).map((fit) => fitWithOwn(fit, false))).toEqual(["SELLS", "READS", "OUTSIDE", "UNSURE"]);
  });

  test("only what it sells gets a step, or any topic where nothing was asked", () => {
    expect((["SELLS", "READS", "OUTSIDE", "UNSURE"] as const).map((fit) => mayAdvise({ fit }))).toEqual([true, false, false, false]);
    expect(mayAdvise({})).toBe(true);
  });
});
