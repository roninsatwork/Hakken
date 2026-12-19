import { describe, expect, test } from "vitest";
import { byVisitorGroup } from "./googleAnalyticsVisitorReads";

describe("a list of visitors by the group each shows as", () => {
  test("Google's several words for not knowing are one Unknown, with their visits added up", () => {
    const groups = byVisitorGroup([
      { key: "new", visits: 900, engaged: 500 }, { key: "(not set)", visits: 40, engaged: 10 }, { key: "", visits: 5, engaged: 1 }, { key: "returning", visits: 300, engaged: 200 },
    ]);
    expect(groups.size).toBe(3);
    expect([...groups.values()].map((group) => [group.visits, group.engaged])).toEqual([[900, 500], [45, 11], [300, 200]]);
  });
});
