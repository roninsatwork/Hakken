import { describe, expect, test } from "vitest";
import { keyedFaults, plainWordFaults, scaleOf } from "./answerRules";
import { factsByKey, type Fact } from "./insightFacts";
import { typedNumbers } from "./insightEditor";

/**
 * The rules every Ask Hakken answer keeps, whichever way it is reached (ask-hakken-one-team-plan-2026-12-08.md, step 1),
 * from ronins.co.uk's SEO Report of 8 December 2026: "reaching 4.3", "Your 1 tracked page", "more enquiries" and "Keep
 * building helpful content".
 */
const facts: Fact[] = [
  { key: "volatility.highest", value: 4.3, unit: "score", source: "searchConsole", label: "How much Google's results moved on the day they moved most, 10 November, out of 10" },
  { key: "health.score.now", value: 96, unit: "score", source: "crawl", label: "Site audit health score out of 100, at the newest audit" },
  { key: "health.score.change", value: 1, unit: "score", source: "crawl", label: "Site audit health score, how far it rose in points since the audit before" },
  { key: "tracked.pages", value: 1, unit: "count", source: "searchConsole", label: "Tracked pages" },
  { key: "pages.up", value: 28, unit: "count", source: "searchConsole", label: "Pages with more Google clicks", from: "2026-11-07", to: "2026-12-06" },
];
const byKey = factsByKey(facts);

describe("the rules every Ask Hakken answer keeps", () => {
  test("a score says its scale, and a change in points needs none", () => {
    expect(scaleOf(facts[0])).toBe("out of 10");
    expect(scaleOf(facts[2])).toBeNull();
    expect(keyedFaults("Results moved most on 10 November, reaching [[volatility.highest]].", byKey)).toEqual([
      "gives [[volatility.highest]] with no scale. Write \"[[volatility.highest]] out of 10\".",
    ]);
    expect(keyedFaults("Your score is [[health.score.now]] out of 100, [[health.score.change]] point higher.", byKey)).toEqual([]);
  });

  test("the scale after a key is never a typed number", () => {
    expect(typedNumbers("Your score is [[health.score.now]] out of 100.")).toEqual([]);
    expect(typedNumbers("Your score is 96 out of 100.")).toContain("96");
  });

  test("\"your\" never comes before a count of one", () => {
    expect(keyedFaults("Your [[tracked.pages]] tracked page got fewer clicks.", byKey)[0]).toContain("your [[tracked.pages]]");
    expect(keyedFaults("Your [[pages.up]] pages got more clicks.", byKey)).toEqual([]);
  });

  test("the eye and the chat never say enquiries or give advice that fits any website", () => {
    expect(plainWordFaults("This can bring more enquiries.")).toEqual(["says \"enquiries\". Say conversions."]);
    expect(plainWordFaults("Keep building helpful content.")[0]).toContain("Say which page or searches to work on");
    expect(plainWordFaults("You had fewer conversions.")).toEqual([]);
  });
});
