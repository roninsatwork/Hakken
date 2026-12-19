import { describe, expect, it } from "vitest";
import { moved } from "./shared";

describe("moved", () => {
  // 136 views over 94 visits against 170 over 160: the eye said "1 pages a visit, up 27.3%" (19 December 2026).
  it("keeps a rate's decimal, and works its change out before rounding", () => {
    const found = moved("whole", "Your whole website", "pagesAVisit", 136 / 94, 170 / 160, 1);
    expect(found.facts.map((fact) => [fact.key, fact.value, fact.unit])).toEqual([["now", 1.4, "score"], ["before", 1.1, "score"], ["change", 36.2, "percent"]]);
    expect(found.params).toMatchObject({ now: 1.4, before: 1.1, change: 36.2 });
  });

  it("says a share as a percentage and a count as a whole number", () => {
    expect(moved("whole", "Your whole website", "leftAtOncePercent", 54.26, 47.5, 1).facts.slice(0, 2)).toMatchObject([{ value: 54.3, unit: "percent" }, { value: 47.5, unit: "percent" }]);
    expect(moved("whole", "Your whole website", "visits", 94, 160, 1).facts.slice(0, 2)).toMatchObject([{ value: 94, unit: "count" }, { value: 160, unit: "count" }]);
  });
});
