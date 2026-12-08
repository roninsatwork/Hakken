import { describe, expect, test } from "vitest";

import { decisionFor, doubtState, outcomeOf, ruleOutcome, type JudgedAnswer } from "./topicDoubts";
import type { Doubt } from "./topicRules";

/** What Jev's answer about a doubtful keyword means, and what the rules decide without it. */

const between: Doubt = { kind: "TOPIC", ask: "heating help", volume: 80, keywords: ["heating help"], topics: ["boilers", "radiators"] };
const orphan: Doubt = { kind: "ORPHAN", ask: "type g plug", volume: 40, keywords: ["type g plug"], topics: ["type-g-plug"] };
const business: Doubt = { kind: "BUSINESS", ask: "game companies uk", volume: 900, keywords: ["game companies uk", "game studios"], topics: ["game-companies-uk"] };
const check: Doubt = { kind: "CHECK", ask: "app land", volume: 12100, keywords: ["app land"], topics: ["web-application"] };
const sure = (choice: string): JudgedAnswer => ({ acted: true, choice, source: "TYPESAFE" });

describe("a doubtful keyword's answer", () => {
  test("two topics are asked as which of the two, anything else as what the search is", () => {
    expect(decisionFor(between)).toBe("insights.keyword-topic");
    expect(decisionFor(orphan)).toBe("seo.keyword-intent");
    expect(decisionFor(business)).toBe("seo.keyword-intent");
  });

  test("without Jev the rules decide: the pages' topic, or left out rather than guessed", () => {
    expect(ruleOutcome(between)).toEqual({ topicKey: "boilers", byJev: false });
    expect(ruleOutcome(orphan)).toEqual({ leftOut: "UNRELATED", byJev: false });
    expect(outcomeOf(business, null)).toEqual({ leftOut: "UNRELATED", byJev: false });
  });

  test("Jev's sure answer decides", () => {
    expect(outcomeOf(between, sure("topic-b"))).toEqual({ topicKey: "radiators", byJev: true });
    expect(outcomeOf(orphan, sure("branded"))).toEqual({ leftOut: "BRAND", byJev: true });
    expect(outcomeOf(business, sure("irrelevant"))).toEqual({ leftOut: "UNRELATED", byJev: true });
    expect(outcomeOf(business, sure("buying"))).toEqual({ topicKey: "game-companies-uk", byJev: true });
    expect(outcomeOf(orphan, sure("researching"))).toEqual({ topicKey: "type-g-plug", byJev: true });
  });

  test("an answer it isn't sure of, or a way out, leaves the rules' answer", () => {
    expect(outcomeOf(between, { acted: false, choice: "topic-b", source: "TYPESAFE" })).toEqual(ruleOutcome(between));
    expect(outcomeOf(between, sure("other"))).toEqual(ruleOutcome(between));
    expect(outcomeOf(orphan, sure("other"))).toEqual(ruleOutcome(orphan));
    expect(outcomeOf(orphan, { acted: true, choice: "branded", source: "RULES", fallbackReason: "MODE_OFF" })).toEqual(ruleOutcome(orphan));
  });

  test("Jev reads the business and the search, and two topics as topic-a and topic-b", () => {
    const business = { address: "plumbs.example", does: "Plumbing in Leeds" };
    const topics = new Map([["boilers", { name: "Boiler repair", searches: ["boiler repair", "a", "b", "c", "d", "e"] }]]);
    expect(doubtState(orphan, business, topics)).toEqual({ business, search: { text: "type g plug" } });
    expect(doubtState(between, business, topics)).toEqual({
      business,
      search: { text: "heating help", searchedAMonth: 80 },
      topics: { "topic-a": { name: "Boiler repair", searches: ["boiler repair", "a", "b", "c", "d"] }, "topic-b": { name: "", searches: [] } },
    });
  });

  test("a keyword the rules placed is taken out only when Jev is sure it's a brand or nothing to do with the business", () => {
    expect(decisionFor(check)).toBe("seo.keyword-intent");
    expect(ruleOutcome(check)).toEqual({ topicKey: "web-application", byJev: false });
    expect(outcomeOf(check, sure("irrelevant"))).toEqual({ leftOut: "UNRELATED", byJev: true });
    expect(outcomeOf(check, sure("branded"))).toEqual({ leftOut: "BRAND", byJev: true });
    for (const choice of ["buying", "researching", "other"]) expect(outcomeOf(check, sure(choice))).toEqual(ruleOutcome(check));
    expect(outcomeOf(check, { acted: false, choice: "irrelevant", source: "TYPESAFE" })).toEqual(ruleOutcome(check));
    expect(outcomeOf(check, null)).toEqual(ruleOutcome(check));
  });
});
