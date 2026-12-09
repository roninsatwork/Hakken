import { describe, expect, test } from "vitest";
import { keyedFaults, plainWordFaults, scaleOf } from "./answerRules";
import { factsByKey, type Fact } from "./insightFacts";
import { typedNumbers } from "./insightEditor";

/**
 * The rules every Ask Hakken answer keeps, whichever way it is reached (ask-hakken-one-team-plan-2026-12-08.md, step 1),
 * from ronins.co.uk's SEO Report of 8 December 2026: "reaching 4.3", "Your 1 tracked page", "more enquiries", "Keep
 * building helpful content" and "rose by 5.5% from 9 October to 7 November".
 */
const facts: Fact[] = [
  { key: "volatility.highest", value: 4.3, unit: "score", source: "searchConsole", label: "How much Google's results moved on the day they moved most, 10 November, out of 10" },
  { key: "health.score.now", value: 96, unit: "score", source: "crawl", label: "Site audit health score out of 100, at the newest audit" },
  { key: "health.score.change", value: 1, unit: "score", source: "crawl", label: "Site audit health score, how far it rose in points since the audit before" },
  { key: "tracked.pages", value: 1, unit: "count", source: "searchConsole", label: "Tracked pages" },
  { key: "pages.up", value: 28, unit: "count", source: "searchConsole", label: "Pages with more Google clicks", from: "2026-11-07", to: "2026-12-06" },
  { key: "quickWins.change", value: 5.5, unit: "percent", source: "searchConsole", label: "Searches 4th to 15th, how far it rose", from: "2026-11-07", to: "2026-12-06" },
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

  test("a change is said with \"than\", never \"from\" the earlier dates", () => {
    const options = { earlierStarts: ["8 October"] };
    expect(keyedFaults("That group rose by [[quickWins.change]] from 8 October to 6 November.", byKey, options)[0]).toContain("during the earlier dates");
    expect(keyedFaults("That group is [[quickWins.change]] bigger than from 8 October to 6 November.", byKey, options)).toEqual([]);
  });

  test("a figure from the newest check is never given dates, where the writer is told so", () => {
    const dated = "From 8 November to 7 December, your score is [[health.score.now]] out of 100.";
    expect(keyedFaults(dated, byKey, { datelessIsNewest: true })[0]).toContain("newest check or audit");
    // The eye's facts may carry no dates on a menu period, so it isn't told the rule.
    expect(keyedFaults(dated, byKey)).toEqual([]);
  });

  test("people never become conversions, in any form; conversions themselves are said plainly", () => {
    for (const words of ["Fewer people became conversions.", "More visits become conversions.", "One visitor became a conversion.", "They are becoming fewer conversions."]) {
      expect(plainWordFaults(words)[0]).toContain("People don't become conversions");
    }
    expect(plainWordFaults("You had fewer conversions than the 30 days before.")).toEqual([]);
    expect(plainWordFaults("Conversions became more common on phones.")).toEqual([]);
  });

  test("the summary says organic visits and dead clicks in plain words; the pages that use those names may say them", () => {
    for (const words of ["You had fewer organic visits.", "Organic traffic fell.", "Organic Search led."]) {
      expect(plainWordFaults(words, { toolNames: true })[0]).toContain("visits from Google and other search engines");
      expect(plainWordFaults(words)).toEqual([]);
    }
    expect(plainWordFaults("Fix the dead clicks.", { toolNames: true })[0]).toContain("a click that did nothing");
    expect(plainWordFaults("Fix the dead clicks.")).toEqual([]);
    expect(plainWordFaults("Work on your page for \"organic tea\".", { toolNames: true })).toEqual([]);
  });

  test("no answer says enquiries or gives advice that fits any website; a tool's own names only where asked", () => {
    expect(plainWordFaults("This can bring more enquiries.")).toEqual(["says \"enquiries\". Say conversions."]);
    expect(plainWordFaults("Keep building helpful content.")[0]).toContain("Say which page or searches to work on");
    expect(plainWordFaults("Volatility was high.")).toEqual([]);
    expect(plainWordFaults("Volatility was high.", { toolNames: true })[0]).toContain("plain words");
  });
});
