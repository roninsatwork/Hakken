import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import schema from "./schema";
import { settledEntry } from "./searchConsoleRegisterSettle";
import { listsSettleAt, listsSettled, newestFinishedDay } from "./searchConsoleRunDays";
import { useFixedDay } from "@/src/test/realTime";

/**
 * New and lost notes a day's searches and pages only once Google has finished the day (Anthony's "A", 17 December 2026),
 * and the register is set once by the days it has finished (`searchConsoleRegisterSettle.ts`).
 */

const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
const DAY_MS = 24 * 60 * 60 * 1000;

beforeEach(() => useFixedDay("2026-12-17"));
afterEach(() => vi.useRealTimers());

describe("a day Google has finished", () => {
  test("is three days after it ends at Google's midnight, eight in the morning UK time in December", () => {
    expect(new Date(listsSettleAt("2026-12-13")).toISOString()).toBe("2026-12-17T08:00:00.000Z");
    expect(listsSettled("2026-12-13", Date.parse("2026-12-17T07:59:00Z"))).toBe(false);
    expect(listsSettled("2026-12-13", Date.parse("2026-12-17T08:00:00Z"))).toBe(true);
  });

  test("the newest one held is the newest day whose lists came in once it was finished", async () => {
    const t = harness();
    const siteId = await t.run(async (ctx) => {
      const companyId = await ctx.db.insert("companies", { name: "More Handles", createdAt: 1 });
      const websiteId = await ctx.db.insert("websites", { host: "morehandles.co.uk", displayHost: "morehandles.co.uk", firstSeenAt: 1 });
      return await ctx.db.insert("companyWebsites", { companyId, websiteId, relationship: "OWNED", createdAt: 1 });
    });
    const day = (date: string, listsAt?: number) => t.run(async (ctx) => {
      await ctx.db.insert("searchConsoleDays", {
        companyWebsiteId: siteId, searchType: "web", day: date, clicks: 1, impressions: 10, ctr: 0.1, position: 4, fetchedAt: 1,
        ...(listsAt === undefined ? {} : { listsAt }),
      });
    });
    // Nothing timed: a website not collected since lists were timed keeps its newest day.
    await day("2026-12-11");
    expect(await t.run(async (ctx) => await newestFinishedDay(ctx.db, siteId, undefined, "2026-12-15"))).toBe("2026-12-15");
    // 12 December fetched once finished, 13 to 15 December the morning after each.
    await day("2026-12-12", listsSettleAt("2026-12-12") + DAY_MS);
    for (const date of ["2026-12-13", "2026-12-14", "2026-12-15"]) await day(date, Date.parse(`${date}T00:00:00Z`) + 2 * DAY_MS);
    expect(await t.run(async (ctx) => await newestFinishedDay(ctx.db, siteId, undefined, "2026-12-15"))).toBe("2026-12-12");
  });
});

describe("the register set by the days Google has finished", () => {
  const line = "2026-09-17";

  test("a search first shown inside the lines takes its first and last finished days, or goes when none has it", () => {
    // "knop door" on More Handles: noted from 1 December's first lists, and in no finished day's.
    expect(settledEntry({ key: "knop door", firstDay: "2026-12-01", lastDay: "2026-12-01" }, undefined, line)).toEqual({ key: "knop door", drop: true });
    // Last shown on a day still settling: back to its last finished day, and noted again once that day is finished.
    expect(settledEntry({ key: "door handles", firstDay: "2026-10-02", lastDay: "2026-12-15" }, { first: "2026-10-02", last: "2026-12-12" }, line))
      .toEqual({ key: "door handles", first: "2026-10-02", last: "2026-12-12" });
    expect(settledEntry({ key: "door knobs", firstDay: "2026-10-02", lastDay: "2026-12-12" }, { first: "2026-10-02", last: "2026-12-12" }, line)).toBeNull();
  });

  test("a search first shown before the lines keeps its first day, and takes its last only from them", () => {
    expect(settledEntry({ key: "fire strips", firstDay: "2026-07-14", lastDay: "2026-12-14" }, { first: "2026-09-20", last: "2026-12-10" }, line))
      .toEqual({ key: "fire strips", first: "2026-07-14", last: "2026-12-10" });
    // Not in the lines at all: its last day was before them, and they can't say which, so it stays.
    expect(settledEntry({ key: "brass hooks", firstDay: "2026-07-14", lastDay: "2026-09-30" }, undefined, line)).toBeNull();
  });
});
