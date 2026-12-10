import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";

import { api, internal } from "./_generated/api";
import schema from "./schema";
import type { Id } from "./_generated/dataModel";
import { finishSeoCycle } from "./seoCollectionQueue";
import { nextCollectionDay } from "./seoCollectionDue";

/**
 * A tracked site's first collection, the day it's added (`seoFirstCollection.ts`; Anthony, 6 December 2026, "First
 * collection"): kyan.com, added on 6 December beside ronins.co.uk, waited for 2 January with nothing on any chart.
 */

const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
type Harness = ReturnType<typeof harness>;

const MONTHLY = JSON.stringify({ version: 2, kind: "recurring", cadence: "monthly", dayOfMonth: 2, timeLocal: "00:00", timezone: "Europe/London" });

/** What the monthly collection buys for a tracked site: its keyword totals and list, its link totals and linking websites. */
const COMPETITOR_OPERATIONS = 4;

async function seed(t: Harness, collecting = true) {
  return await t.run(async (ctx) => {
    const now = Date.now();
    const companyId = await ctx.db.insert("companies", { name: "Ronins Agency", createdAt: now });
    await ctx.db.insert("schedules", { name: "Collection", companyId, intervalStr: MONTHLY, isActive: collecting, createdAt: now } as never);
    const own = await ctx.db.insert("websites", { host: "ronins.co.uk", displayHost: "ronins.co.uk", firstSeenAt: now });
    const ownHold = await ctx.db.insert("companyWebsites", { companyId, websiteId: own, relationship: "OWNED", createdAt: now });
    const userId = await ctx.db.insert("users", { name: "Super", email: `su-${Math.random()}@test.com`, role: "SUPER_ADMIN", createdAt: now } as never);
    return { companyId, own, ownHold, userId };
  });
}

async function addKyan(t: Harness, seeded: Awaited<ReturnType<typeof seed>>) {
  const admin = t.withIdentity({ subject: seeded.userId });
  return await admin.mutation(api.websiteAttachments.addTrackedCompetitor, { companyWebsiteId: seeded.ownHold, url: "kyan.com" });
}

const holdOf = (t: Harness, id: Id<"companyWebsites">) => t.run(async (ctx) => await ctx.db.get(id));
const cycles = (t: Harness) => t.run(async (ctx) => await ctx.db.query("seoCollectionCycles").collect());
const pulls = (t: Harness) => t.run(async (ctx) => await ctx.db.query("seoDataPulls").collect());
const scheduledNames = (t: Harness) =>
  t.run(async (ctx) => (await ctx.db.system.query("_scheduled_functions").collect()).map((job) => job.name));

describe("a tracked site's first collection", () => {
  test("a site added beside one of the company's own is marked waiting and its collection booked", async () => {
    const t = harness();
    const seeded = await seed(t);
    const kyan = await addKyan(t, seeded);

    expect((await holdOf(t, kyan))?.firstCollection).toBe("WAITING");
    expect(await scheduledNames(t)).toContain("seoFirstCollection:openFirstCollection");
  });

  test("buys the new site's own figures and none of the company's", async () => {
    const t = harness();
    const seeded = await seed(t);
    const kyan = await addKyan(t, seeded);

    expect(await t.mutation(internal.seoFirstCollection.openFirstCollection, { companyId: seeded.companyId, tries: 0 })).toBe("OPENED");
    expect((await holdOf(t, kyan))?.firstCollection).toBeUndefined();
    const [opened] = await cycles(t);
    const kyanSite = (await holdOf(t, kyan))?.websiteId;
    expect(opened).toMatchObject({ trigger: "FIRST", firstFor: [kyanSite] });

    await t.mutation(internal.seoCollection.expandSeoCycle, { cycleId: opened._id });

    const bought = await pulls(t);
    expect(bought).toHaveLength(COMPETITOR_OPERATIONS);
    expect(new Set(bought.map((row) => row.websiteId))).toEqual(new Set([kyanSite]));
    // Sent now, not when the hourly check next finds it waiting.
    expect(await scheduledNames(t)).toContain("seoAgentRuns:sendIfWaiting");
  });

  test("waits while the company's collection is still sending, and tries again later", async () => {
    const t = harness();
    const seeded = await seed(t);
    const kyan = await addKyan(t, seeded);
    await t.run(async (ctx) => await ctx.db.insert("seoCollectionCycles", {
      companyId: seeded.companyId, trigger: "SCHEDULE", status: "EXPANDING", plannedCount: 0, reusedCount: 0, sentCount: 0, readyCount: 0, failedCount: 0, totalCostUsd: 0, startedAt: Date.now(),
    }));

    expect(await t.mutation(internal.seoFirstCollection.openFirstCollection, { companyId: seeded.companyId, tries: 0 })).toBe("WAITING");
    expect((await holdOf(t, kyan))?.firstCollection).toBe("WAITING");
    expect(await cycles(t)).toHaveLength(1);
    expect((await scheduledNames(t)).filter((name) => name === "seoFirstCollection:openFirstCollection")).toHaveLength(2);
  });

  test("buys nothing while the company's collection is switched off", async () => {
    const t = harness();
    const seeded = await seed(t, false);
    const kyan = await addKyan(t, seeded);

    expect(await t.mutation(internal.seoFirstCollection.openFirstCollection, { companyId: seeded.companyId, tries: 0 })).toBe("OFF");
    expect((await holdOf(t, kyan))?.firstCollection).toBeUndefined();
    expect(await cycles(t)).toHaveLength(0);
  });

  test("a site added before this came in is given one by hand", async () => {
    const t = harness();
    const seeded = await seed(t);
    const kyan = await t.run(async (ctx) => {
      const websiteId = await ctx.db.insert("websites", { host: "kyan.com", displayHost: "kyan.com", firstSeenAt: Date.now() });
      return await ctx.db.insert("companyWebsites", { companyId: seeded.companyId, websiteId, relationship: "TRACKED", againstWebsiteId: seeded.own, createdAt: Date.now() });
    });

    await t.mutation(internal.seoFirstCollection.askFirstCollectionNow, { holdIds: [kyan, seeded.ownHold] });

    // The company's own website isn't a tracked site, so only kyan.com waits.
    expect((await holdOf(t, kyan))?.firstCollection).toBe("WAITING");
    expect((await holdOf(t, seeded.ownHold))?.firstCollection).toBeUndefined();
  });

  test("its end starts no sitemaps, Search Console sums or topic sorting: those wait for the company's own day", async () => {
    const t = harness();
    const seeded = await seed(t);
    await addKyan(t, seeded);
    await t.mutation(internal.seoFirstCollection.openFirstCollection, { companyId: seeded.companyId, tries: 0 });
    const [opened] = await cycles(t);

    await t.run(async (ctx) => await finishSeoCycle(ctx, opened._id));

    const names = await scheduledNames(t);
    expect(names).not.toContain("sitemaps:readCycleSitemaps");
    expect(names).not.toContain("searchConsoleSettling:afterCompanyCollection");
    expect(names).not.toContain("topicMap:afterCompanyCollection");
    expect(names).toContain("websiteMoves:deriveCycleMoves");
  });

  test("a company's own monthly collection sorts its topics again at its end (switched on 10 December 2026)", async () => {
    const t = harness();
    const seeded = await seed(t);
    const cycleId = await t.run(async (ctx) => await ctx.db.insert("seoCollectionCycles", {
      companyId: seeded.companyId, trigger: "SCHEDULE", status: "COLLECTING", plannedCount: 0, reusedCount: 0, sentCount: 0, readyCount: 0, failedCount: 0, totalCostUsd: 0, startedAt: Date.now(),
    }));

    await t.run(async (ctx) => await finishSeoCycle(ctx, cycleId));

    const names = await scheduledNames(t);
    expect(names).toContain("searchConsoleSettling:afterCompanyCollection");
    expect(names).toContain("topicMap:afterCompanyCollection");
  });
});

describe("the topic check after a collection", () => {
  test("is built for a website the collection checked, never one collected on another day", async () => {
    const t = harness();
    const seeded = await seed(t);
    const ids = await t.run(async (ctx) => {
      const now = Date.now();
      // A second website of the company's own, collected on its own day: not in this collection.
      const other = await ctx.db.insert("websites", { host: "roninsdigital.com", displayHost: "roninsdigital.com", firstSeenAt: now });
      const otherHold = await ctx.db.insert("companyWebsites", { companyId: seeded.companyId, websiteId: other, relationship: "OWNED", createdAt: now });
      const cycleId = await ctx.db.insert("seoCollectionCycles", {
        companyId: seeded.companyId, trigger: "SCHEDULE", status: "DONE", plannedCount: 1, reusedCount: 0, sentCount: 1, readyCount: 1, failedCount: 0, totalCostUsd: 0.1, startedAt: now,
      });
      const pullId = await ctx.db.insert("seoDataPulls", { operationId: "ranked_keywords", family: "DataForSEO Labs", mode: "LIVE", taskArgsJson: "{}", status: "READY", tag: "r", attempts: 0, costUsd: 0.1, sandbox: false, submittedAt: now });
      await ctx.db.insert("seoCycleLines", { cycleId, companyId: seeded.companyId, websiteId: seeded.own, operationId: "ranked_keywords", pullId, reused: false, createdAt: now + 1 });
      return { cycleId, otherHold };
    });

    await t.mutation(internal.topicMap.afterCompanyCollection, { cycleId: ids.cycleId });
    const builds = await t.run(async (ctx) => (await ctx.db.system.query("_scheduled_functions").collect())
      .filter((job) => job.name === "topicMapRun:buildTopicMap")
      .map((job) => (job.args[0] as { companyWebsiteId: string }).companyWebsiteId));
    expect(builds).toEqual([seeded.ownHold]);
  });
});

describe("the day a tracked website joins the next check", () => {
  const collectedOn = (t: Harness, seeded: Awaited<ReturnType<typeof seed>>, at: number) => t.run(async (ctx) => {
    const cycleId = await ctx.db.insert("seoCollectionCycles", {
      companyId: seeded.companyId, trigger: "SCHEDULE", status: "DONE", plannedCount: 1, reusedCount: 0, sentCount: 1, readyCount: 1, failedCount: 0, totalCostUsd: 0.1, startedAt: at,
    });
    const pullId = await ctx.db.insert("seoDataPulls", { operationId: "ranked_keywords", family: "DataForSEO Labs", mode: "LIVE", taskArgsJson: "{}", status: "READY", tag: "r", attempts: 0, costUsd: 0.1, sandbox: false, submittedAt: at });
    await ctx.db.insert("seoCycleLines", { cycleId, companyId: seeded.companyId, websiteId: seeded.own, operationId: "ranked_keywords", pullId, reused: false, createdAt: at });
  });
  const dayOn = (t: Harness, seeded: Awaited<ReturnType<typeof seed>>, now: string) => t.run(async (ctx) =>
    await nextCollectionDay(ctx, (await ctx.db.get(seeded.ownHold))!, new Date(now)));

  test("is next month's collection day once this month's has run", async () => {
    const t = harness();
    const seeded = await seed(t);
    await collectedOn(t, seeded, Date.parse("2026-12-02T01:00:00Z"));
    expect(await dayOn(t, seeded, "2026-12-06T12:00:00Z")).toBe("2027-01-02");
  });

  test("is today while today's collection hasn't run", async () => {
    const t = harness();
    const seeded = await seed(t);
    await collectedOn(t, seeded, Date.parse("2026-11-02T01:00:00Z"));
    expect(await dayOn(t, seeded, "2026-12-02T12:00:00Z")).toBe("2026-12-02");
  });

  test("passes over a day moved later in a month already collected", async () => {
    const t = harness();
    const seeded = await seed(t);
    await t.run(async (ctx) => {
      const schedule = await ctx.db.query("schedules").first();
      await ctx.db.patch(schedule!._id, { intervalStr: MONTHLY.replace('"dayOfMonth":2', '"dayOfMonth":20') });
    });
    await collectedOn(t, seeded, Date.parse("2026-12-02T01:00:00Z"));
    expect(await dayOn(t, seeded, "2026-12-06T12:00:00Z")).toBe("2027-01-20");
  });

  test("is none while the company's collection is off", async () => {
    const t = harness();
    const seeded = await seed(t, false);
    expect(await dayOn(t, seeded, "2026-12-06T12:00:00Z")).toBeNull();
  });
});
