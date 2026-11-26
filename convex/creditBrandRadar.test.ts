import { describe, expect, test } from "vitest";
import { creditKindOfLine, creditUnitsOfAnswer, creditUnitsOfRequest, creditUnitsUpFront, DEFAULT_CREDIT_PRICES, sectionOfWork } from "./creditKinds";

/**
 * A month of Brand radar for one website is a reading, priced on its own (brand-radar-generative-search-plan-
 * 2026-11-26.md; Anthony, 26 November 2026, "yeah do that"): 30 credits, as a reading costs up to 30 cents, where it
 * was charged as one AI answer at 1 credit. A reading is one, however many questions its request asks for.
 */
describe("a Brand radar reading", () => {
  test("is its own price, in Generative Search", () => {
    expect(DEFAULT_CREDIT_PRICES.brandRadar).toEqual({ credits: 30, per: 1 });
    expect(sectionOfWork("brandRadar")).toBe("generativeSearch");
    expect(creditKindOfLine({ creditKind: "brandRadar" }, "AI Optimization")).toBe("brandRadar");
    // The AI assistants' answers, fan-out queries and ChatGPT's mentions keep AI answers' price.
    expect(creditKindOfLine({}, "AI Optimization")).toBe("aiAnswers");
  });

  test("counts one reading, whatever number of questions it asks for", () => {
    const asked = JSON.stringify({ target: "nec.ac.uk", limit: 200 });
    expect([creditUnitsOfRequest("brandRadar", asked), creditUnitsUpFront("brandRadar", asked), creditUnitsOfAnswer("brandRadar", asked, 185)]).toEqual([1, 1, 1]);
  });
});
