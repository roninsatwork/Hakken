import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";
import type { Id } from "./_generated/dataModel";
import { setPoint } from "./positionHistory";
import { useFixedDay } from "@/src/test/realTime";

/**
 * A search's own page reads where the website and each of its tracked websites stood at every check, in one read
 * (Anthony picked Way 3 of the keyword page, 27 November 2026). Each website is read through the caller's own hold,
 * so another company's website is refused.
 */
const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
type Harness = ReturnType<typeof harness>;

const UK = 2826;

beforeEach(() => useFixedDay("2026-11-20"));
afterEach(() => vi.useRealTimers());

/** More Handles and one tracked website, each with "door handles" filed by its keyword list on 5 October and 15 November. */
async function seed(t: Harness) {
  return await t.run(async (ctx) => {
    const now = Date.now();
    const companyId = await ctx.db.insert("companies", { name: "Period House Group", createdAt: now });
    const otherCompanyId = await ctx.db.insert("companies", { name: "Someone else", createdAt: now });
    const ownId = await ctx.db.insert("websites", { host: "morehandles.co.uk", displayHost: "morehandles.co.uk", firstSeenAt: now });
    const rivalId = await ctx.db.insert("websites", { host: "handlestore.com", displayHost: "handlestore.com", firstSeenAt: now });
    const ownHold = await ctx.db.insert("companyWebsites", { companyId, websiteId: ownId, relationship: "OWNED", locationCode: UK, createdAt: now });
    const rivalHold = await ctx.db.insert("companyWebsites", { companyId, websiteId: rivalId, relationship: "TRACKED", locationCode: UK, createdAt: now });
    const otherHold = await ctx.db.insert("companyWebsites", { companyId: otherCompanyId, websiteId: rivalId, relationship: "OWNED", locationCode: UK, createdAt: now });
    for (const [websiteId, position] of [[ownId, 12], [rivalId, 2]] as const) {
      await ctx.db.insert("siteKeywordRanks", {
        websiteId, locationCode: UK, keyword: "door handles", band: "p11_20", page: "/door-handles", volume: 49_500, volumeKnown: true,
        intent: "BUYING", status: "SAME", change: 0, day: "2026-11-15", firstSeenDay: "2026-10-05", position,
      } as never);
      for (const day of ["2026-10-05", "2026-11-15"]) {
        await setPoint(ctx, { websiteId, keyword: "door handles", locationCode: UK, day }, { position, kind: "LIST" });
      }
    }
    const userId = await ctx.db.insert("users", { name: "Member", email: "member@test.com", role: "ADMIN" as const, companyId, createdAt: now });
    return { ownHold, rivalHold, otherHold, userId };
  });
}

const asMember = (t: Harness, userId: Id<"users">) => t.withIdentity({ subject: userId });

describe("where a website and its tracked websites stood on one search", () => {
  test("reads each website's checks in the dates, in one read", async () => {
    const t = harness();
    const s = await seed(t);
    const read = await asMember(t, s.userId).query(api.siteGoogle.searchPositionsAcross, {
      siteIds: [s.ownHold, s.rivalHold], keyword: "door handles", from: "2026-08-21", to: "2026-11-20", step: "day",
    });
    expect(read.map((line) => [line.siteId, line.points.map((point) => [point.lastDay, point.position])])).toEqual([
      [s.ownHold, [["2026-10-05", 12], ["2026-11-15", 12]]],
      [s.rivalHold, [["2026-10-05", 2], ["2026-11-15", 2]]],
    ]);
  });

  test("keeps to the dates chosen", async () => {
    const t = harness();
    const s = await seed(t);
    const read = await asMember(t, s.userId).query(api.siteGoogle.searchPositionsAcross, {
      siteIds: [s.ownHold, s.rivalHold], keyword: "door handles", from: "2026-10-01", to: "2026-10-31", step: "day",
    });
    expect(read.map((line) => line.points.map((point) => point.lastDay))).toEqual([["2026-10-05"], ["2026-10-05"]]);
  });

  test("refuses a website another company holds", async () => {
    const t = harness();
    const s = await seed(t);
    await expect(asMember(t, s.userId).query(api.siteGoogle.searchPositionsAcross, {
      siteIds: [s.ownHold, s.otherHold], keyword: "door handles", from: "2026-08-21", to: "2026-11-20", step: "day",
    })).rejects.toThrow();
  });
});
