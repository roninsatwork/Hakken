import { describe, expect, test } from "vitest";
import { placedApart } from "./googleAnalyticsVisitorShare";

/** Rows as Google gives them: the visits it knew, and the rest in one unknown row where the list has one. */
const span = (visits: number, known: number, unknown = 0) => ({ visits, rows: [{ key: "Travel/Travel Buffs", visits: known }, ...(unknown ? [{ key: "unknown", visits: unknown }] : [])] });

describe("ages, genders and interests set against the dates before (18 December 2026)", () => {
  test("a shop's interests after Google stopped sending them on 4 December aren't compared; its ages are", () => {
    // 1 to 10 December beside 1 to 10 November: 2,543 visits with an interest in 10,996, against 12,176 in 9,074.
    expect(placedApart(span(10_996, 2_543), span(9_074, 12_176))).toBe("now");
    // The week after had none at all.
    expect(placedApart(span(4_825, 0), span(4_382, 2_950))).toBe("now");
    // The same dates by age: 2,452 known of 10,996, against 2,055 of 9,074.
    expect(placedApart(span(10_996, 2_452, 8_544), span(9_074, 2_055, 7_061))).toBeNull();
  });

  test("the dates before can be the thin ones: January beside a December with three days of interests", () => {
    expect(placedApart(span(30_000, 36_000), span(28_000, 2_543))).toBe("before");
  });

  test("an ordinary move is compared, however big, and so are dates with nobody known in either", () => {
    // November beside October, as both websites had them.
    expect(placedApart(span(29_960, 36_187), span(35_739, 37_621))).toBeNull();
    expect(placedApart(span(9_945, 11_177), span(11_098, 8_701))).toBeNull();
    // Half the visits, with as large a share known: the website fell, not what Google knew.
    expect(placedApart(span(5_000, 5_500), span(10_000, 11_000))).toBeNull();
    expect(placedApart(span(288, 0, 240), span(245, 0, 188))).toBeNull();
    // Nobody came in the dates before: nothing Google left out.
    expect(placedApart(span(40, 12), span(0, 0))).toBeNull();
  });
});
