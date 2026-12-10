import { describe, expect, test } from "vitest";

import { everywhereSentences, isArticle, mayBeUnsaid, missingEverywhere, missingFrom, pageChecksFormat, readPageChecks, sayAgainPrompt, sayOn, TRIED_CHECKS, unsaidSearch, withSaid, wordsOfPage } from "./topicPageChecks";

/** What a page should have, as yes or no checks: which are kept, and when one becomes advice. */

const one = (key: string, say = "Say what the work costs.", asks = "Does `text` say what any of the work costs?") => ({ key, asks, counts: "A price or a range of prices.", say });
const KEYS = ["says-the-price", "names-the-team", "says-the-steps", "says-how-long"];

describe("the checks the wiki teaches", () => {
  test("each that holds is kept, after the tried ones", () => {
    const { checks, faults } = readPageChecks({ checks: KEYS.map((key) => one(key)) });
    expect(checks?.map((each) => each.key)).toEqual([...TRIED_CHECKS.map((each) => each.key), ...KEYS]);
    expect(faults).toEqual([]);
  });

  test("one with a number, hard words, a used key, no question or a missing part is left out, and says why", () => {
    const bad = [one("a-number", "Add 3 prices."), one("hard", "Demonstrate organisational credibility utilising authoritative methodological documentation."), one("client-words"), one("no-question", undefined, "Check the price."), one("no-words", "")];
    const { checks, faults } = readPageChecks({ checks: [...KEYS.map((key) => one(key)), ...bad] });
    expect(checks).toHaveLength(TRIED_CHECKS.length + KEYS.length);
    expect(faults).toHaveLength(bad.length);
  });

  test("too few that hold, or no list, is no list", () => {
    expect(readPageChecks({ checks: [one("says-the-price")] }).checks).toBeNull();
    expect(readPageChecks(null).checks).toBeNull();
  });
});

describe("what's missing from a page", () => {
  const [words, work] = TRIED_CHECKS as [typeof TRIED_CHECKS[number], typeof TRIED_CHECKS[number]];

  test("only what theirs plainly has and ours plainly hasn't", () => {
    expect(missingFrom(TRIED_CHECKS, { [words.key]: 0.04, [work.key]: 0.97 }, { [words.key]: 0.98, [work.key]: 0.98 })).toEqual([words]);
    expect(missingFrom(TRIED_CHECKS, { [words.key]: 0.04, [work.key]: 0.04 }, { [words.key]: 0.6, [work.key]: 0.95 })).toEqual([work]);
  });

  test("an unsure answer, or none, is never called missing", () => {
    expect(missingFrom(TRIED_CHECKS, { [words.key]: 0.3 }, { [words.key]: 0.98, [work.key]: 0.98 })).toEqual([]);
  });

  test("with no page to compare, nothing is called missing", () => {
    expect(missingFrom(TRIED_CHECKS, { [words.key]: 0.04, [work.key]: 0.04 }, null)).toEqual([]);
  });

  test("a search is unsaid only where a word of it is missing and Jev isn't sure the page offers it", () => {
    const ours = { text: "We build websites for shops.", title: "Websites | Native and Hybrid" };
    const of = (value: number) => () => value;
    expect(unsaidSearch(["php websites"], of(0.8), ours, "We build in PHP.")).toEqual({ search: "php websites", word: "php", inTitle: false });
    expect(unsaidSearch(["php websites"], of(0.95), ours, "We build in PHP.")).toBeNull();
    expect(unsaidSearch(["php websites"], of(0.8), ours, "We build in Java.")).toBeNull();
    expect(unsaidSearch(["hybrid websites"], of(0.1), ours, null)).toEqual({ search: "hybrid websites", word: "hybrid", inTitle: true });
    expect(unsaidSearch(["websites shops"], of(0.1), ours, null)).toBeNull();
    // Nobody offers a price: a search asking for one is never a thing to say you offer.
    expect(unsaidSearch(["charges for websites", "websites cost"], of(0.1), { ...ours, text: `${ours.text} for` }, null)).toBeNull();
    expect(mayBeUnsaid("websites cost", "We make websites.")).toBe(false);
    // Nobody offers "websites guildford".
    expect(unsaidSearch(["websites guildford"], of(0.1), ours, "We work in Guildford.")).toBeNull();
  });

  test("a word joined to the one beside it is said: \"letter box\" on a page of letterboxes, and the other way round", () => {
    const low = () => 0.1;
    expect(unsaidSearch(["antique brass letter box"], low, { text: "Antique brass letterboxes for doors.", title: "Letter Box" }, null)).toBeNull();
    expect(unsaidSearch(["brass letterbox"], low, { text: "A brass letter box.", title: "" }, null)).toBeNull();
    expect(mayBeUnsaid("brass letter box", "Brass letterboxes.")).toBe(false);
    // A word only inside another isn't said: "app" isn't in "apply".
    expect(unsaidSearch(["shop app"], low, { text: "Apply to our shop.", title: "" }, null)).toMatchObject({ word: "app" });
  });

  test("a step that names its page doesn't say \"on this page\" as well", () => {
    expect(sayOn("/screws.html", { ...words, say: "Name the finishes used in the products on this page." })).toBe("On /screws.html, name the finishes used in the products.");
  });

  test("what most pages lack and three tracked pages have is said once, with the two plainest examples", () => {
    const lacks = { [words.key]: 0.1, [work.key]: 0.1 };
    const theirs = [["a.example/x", 0.95], ["b.example/y", 0.99], ["c.example/z", 0.91]].map(([page, value]) => ({ page: String(page), said: { [words.key]: Number(value), [work.key]: page === "a.example/x" ? 0.95 : 0.1 } }));
    const [only, ...rest] = missingEverywhere(TRIED_CHECKS, [lacks, lacks, { [words.key]: 0.9, [work.key]: 0.1 }], theirs);
    expect(rest).toEqual([]);
    expect(only && everywhereSentences(only)).toEqual(["On each page that sells your work, add a few words from a client about working with you.", "We read 3 of your pages and didn't find this on most of them.", "See how it's done on b.example/y and a.example/x."]);
    expect(missingEverywhere(TRIED_CHECKS, [lacks, lacks, lacks], theirs)[0]?.none).toBe(true);
    // Two pages are too few to speak of them all.
    expect(missingEverywhere(TRIED_CHECKS, [lacks, lacks], theirs)).toEqual([]);
    expect(only && everywhereSentences(only, true)[0]).toBe("On each page that shows a range of products, add a few words from a client about working with you.");
    expect(missingEverywhere(TRIED_CHECKS, [lacks, { [words.key]: 0.9 }, { [words.key]: 0.9 }], theirs)).toEqual([]);
  });

  test("an article is told by its address", () => {
    expect(isArticle("/blog/responsive-web-design/")).toBe(true);
    expect(isArticle("/brand-design/")).toBe(false);
  });
});

test("a line at fault is asked for again on its own, and put back in its place", () => {
  const answer = { checks: [...KEYS.map((key) => one(key)), one("says-the-area", "Say you work in 12 towns.")] };
  const first = readPageChecks(answer);
  expect(first.lines).toEqual([{ key: "says-the-area", say: "Say you work in 12 towns.", why: "it gives a number or a code" }]);
  expect(sayAgainPrompt(first.lines)).not.toContain("says-the-price");
  const mended = readPageChecks(withSaid(answer, { lines: { "says-the-area": "Say where you work." } }));
  expect(mended.lines).toEqual([]);
  expect(mended.checks?.at(-1)).toMatchObject({ key: "says-the-area", say: "Say where you work." });
  expect(withSaid(answer, "nonsense")).toBe(answer);
});

test("a shop has its own checks, with none about work for a client", () => {
  expect(readPageChecks({ checks: KEYS.map((key) => one(key)) }, "SHOP").checks?.map((check) => check.key)).toEqual(KEYS);
  expect(pageChecksFormat("SHOP")).toContain("online shop");
  expect(pageChecksFormat("SHOP")).not.toContain("client");
});

test("a page's words keep a link's words and drop pictures and addresses", () => {
  expect(wordsOfPage("![logo](https://a.example/l.png)\n\n\n\nSee [our work](https://a.example/work/) here.\n")).toBe("See our work here.");
});
