import { describe, expect, test } from "vitest";
import { evenTicks } from "./evenTicks";

const days = (count: number) => Array.from({ length: count }, (_, at) => `${at + 1} Dec`);

describe("evenTicks", () => {
  test("shows every day when there is room, the last one included", () => {
    expect(evenTicks(days(17), 1500)).toEqual(days(17));
  });

  test("keeps the gaps even and the last day when there isn't room", () => {
    const shown = evenTicks(days(31), 640);
    expect(shown.at(-1)).toBe("31 Dec");
    const gaps = shown.slice(1).map((day, at) => parseInt(day) - parseInt(shown[at]));
    expect(new Set(gaps).size).toBe(1);
    expect(shown.length).toBeLessThanOrEqual(10);
  });

  test("shows nothing for no days", () => {
    expect(evenTicks([], 800)).toEqual([]);
  });
});
