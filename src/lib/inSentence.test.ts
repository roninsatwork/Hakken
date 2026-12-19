import { describe, expect, it } from "vitest";
import { forOne, inSentence } from "./inSentence";

describe("a count's name in a sentence", () => {
  it("starts small, unless it's in capitals", () => {
    expect([inSentence("Visits"), inSentence("AI assistants")]).toEqual(["visits", "AI assistants"]);
  });

  it("is said for one of it", () => {
    expect(["clicks", "companies", "page views", "times added to basket", "questions asked", "Organic Search", "credit"].map((noun) => forOne(noun, "en")))
      .toEqual(["click", "company", "page view", "time added to basket", "question asked", "Organic Search", "credit"]);
    expect(["impressioni", "visite", "clic", "parole chiave"].map((noun) => forOne(noun, "it"))).toEqual(["impressione", "visita", "clic", "parola chiave"]);
  });
});
