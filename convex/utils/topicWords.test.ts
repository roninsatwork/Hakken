import { describe, expect, test } from "vitest";

import { familyOf, isQuestion, mainWords, placeWords, sentenceCase, stem, wordShare } from "./topicWords";

/** A keyword's main words, as the rules sorting keywords into topics compare them. */

describe("a keyword's main words", () => {
  test("one word whatever its ending", () => {
    expect(stem("developers")).toBe(stem("developer"));
    expect(stem("development")).toBe(stem("develop"));
    expect(stem("agencies")).toBe("agency");
    expect(stem("business")).toBe("business");
  });

  test("small, kind and place words go, and short forms are the long", () => {
    const places = new Set(["leed"]);
    expect(mainWords("the best web design agency near me", places)).toEqual(["design", "web"]);
    expect(mainWords("website design company", places)).toEqual(mainWords("web design agency", places));
    expect(mainWords("e-commerce web developers leeds", places)).toEqual(mainWords("ecommerce web development", places));
    // A keyword of kind words only keeps them, so it is never empty.
    expect(mainWords("agency london", new Set(["london"]))).toEqual(["agency", "london"]);
  });

  test("a place word is found in the keywords, never in a list of towns", () => {
    const keywords = ["app developers", "app developers leeds", "web design", "web design leeds", "seo", "seo leeds", "design"];
    expect([...placeWords(keywords)]).toEqual(["leed"]);
    // "design" ends "web design", but sits inside too many others to be a place.
    expect(placeWords(keywords).has("design")).toBe(false);
  });

  test("a question is its own family", () => {
    expect(isQuestion("what is a web application")).toBe(true);
    expect(familyOf("what is a web application", new Set())).not.toBe(familyOf("web application", new Set()));
  });

  test("the share of words in common", () => {
    expect(wordShare(["app", "develop"], ["app", "develop"])).toBe(1);
    expect(wordShare(["app", "develop"], ["app", "design"])).toBeCloseTo(1 / 3);
    expect(wordShare([], ["app"])).toBe(0);
  });

  test("a name in sentence case with short forms in capitals", () => {
    expect(sentenceCase("ai development agency")).toBe("AI development agency");
    expect(sentenceCase("WEB design")).toBe("Web design");
    expect(sentenceCase("ios application development")).toBe("iOS application development");
    expect(sentenceCase("best saas agency")).toBe("Best SaaS agency");
  });
});
