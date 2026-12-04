import { describe, expect, test } from "vitest";
import { competingGroupValidator } from "./insightCompeting";
import { decisionValidator } from "./insightDecisions";

describe("the standard every Insights judgement is kept to", () => {
  test("each judgement kept says who decided it, when, why and on what reading", () => {
    // A guard: a judgement saved without these can't say who decided it, nor keep last week's decision.
    for (const fields of [decisionValidator.fields, competingGroupValidator.fields]) {
      expect(Object.keys(fields)).toEqual(expect.arrayContaining(["decidedBy", "decidedWeek", "signature"]));
    }
    expect(Object.keys(decisionValidator.fields)).toContain("why");
  });
});

