import { describe, expect, test } from "vitest";
import { serviceValidator } from "./insightStrategy";

describe("Strategy's call for each service", () => {
  test("is kept with who called it and why", () => {
    expect(Object.keys(serviceValidator.fields)).toEqual(expect.arrayContaining(["decidedBy", "decidedWeek", "why", "signature"]));
  });
});
