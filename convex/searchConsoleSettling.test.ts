import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import { internal } from "./_generated/api";
import schema from "./schema";
import { SETTLE_STALE_MS, settlingNow } from "./searchConsoleSettling";

/**
 * A website's settle: the searches a long period's memory guard let go, and a
 * settle that died. Rows written directly: what is held and what was built is
 * all the checks read. Whether a website is added up after its nightly fetch
 * is held by `searchConsole.test.ts`.
 */

const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));

const DAYS = ["2026-10-04", "2026-10-05", "2026-10-06"];

/** A connected website. */
async function setup() {
  const t = harness();
  const ids = await t.run(async (ctx) => {
    const companyId = await ctx.db.insert("companies", { name: "Acme", createdAt: Date.now() });
    const websiteId = await ctx.db.insert("websites", { host: "acme-shop.test", displayHost: "acme-shop.test", firstSeenAt: Date.now() });
    const holdId = await ctx.db.insert("companyWebsites", { companyId, websiteId, relationship: "OWNED", createdAt: Date.now() });
    const connectionId = await ctx.db.insert("searchConsoleConnections", {
      companyId, companyWebsiteId: holdId, websiteId, status: "CONNECTED", property: "sc-domain:acme-shop.test",
      newestDay: DAYS.at(-1), oldestDay: DAYS[0],
      createdAt: Date.now(), updatedAt: Date.now(),
    });
    return { holdId, connectionId };
  });
  return { t, ...ids };
}

describe("searches a long period's memory guard let go (`MOST_PAIRS_HELD`, 18 November 2026)", () => {
  test("each stage that let searches go is noted, the most shown, and taken off once that stage's build fits again", async () => {
    const { t, connectionId } = await setup();
    const note = (stage: string, searches: number) => t.mutation(internal.searchConsoleSettling.noteSearchesLetGo, { connectionId, stage, searches });
    const held = async () => (await t.run(async (ctx) => await ctx.db.get(connectionId)))?.searchesLetGo?.map((entry) => `${entry.stage} ${entry.searches}`) ?? null;
    // A build that fitted notes nothing.
    await note("web||YEAR", 0);
    expect(await held()).toBeNull();
    await note("web||YEAR", 9_000);
    await note("web||NINETY", 2_000);
    expect(await held()).toEqual(["web||YEAR 9000", "web||NINETY 2000"]);
    // The next 12 months' build let more go; then the 3 and 6 months' fitted.
    await note("web||YEAR", 11_000);
    await note("web||NINETY", 0);
    expect(await held()).toEqual(["web||YEAR 11000"]);
    await note("web||YEAR", 0);
    expect(await held()).toBeNull();
  });
});

describe("a settle that died", () => {
  test("is no longer taken as going once it is older than any chain takes, so it never blocks the next (2026-10-15)", () => {
    const now = Date.parse("2026-10-15T15:00:00Z");
    expect(settlingNow({ settling: { token: now - 60_000 } }, now)).toBe(true);
    expect(settlingNow({ settling: { token: now - SETTLE_STALE_MS - 1 } }, now)).toBe(false);
    expect(settlingNow({}, now)).toBe(false);
  });
});
