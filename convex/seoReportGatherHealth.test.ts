import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import { internal } from "./_generated/api";
import schema from "./schema";

/**
 * The SEO Report's Google core updates (R19): only core updates, each one that ran in the report's dates or was
 * announced in them, read with its Reading room story on the screen.
 */
const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));

async function seed(t: ReturnType<typeof harness>) {
  return await t.run(async (ctx) => {
    const update = (titleEn: string, startedOn: string, more: { finishedOn?: string; comingIn?: string; expectedDays?: number } = {}) =>
      ctx.db.insert("googleUpdates", { titleEn, descriptionEn: `${titleEn}, as Google said it.`, startedOn, ...more, url: "https://status.search.google.com/", createdAt: 1, updatedAt: 1 });
    return {
      ran: await update("November 2026 core update", "2026-11-11", { finishedOn: "2026-11-25" }),
      ranInto: await update("October 2026 core update", "2026-10-20", { finishedOn: "2026-11-06" }),
      rolling: await update("Late core update", "2026-12-01"),
      endedBefore: await update("September 2026 core update", "2026-09-25", { finishedOn: "2026-10-09" }),
      spam: await update("November 2026 spam update", "2026-11-15", { finishedOn: "2026-11-18" }),
      announced: await update("Coming core update", "2026-11-20", { comingIn: "December 2026" }),
      after: await update("January 2027 core update", "2027-01-10"),
    };
  });
}

describe("the report's Google core updates", () => {
  test("are core updates that ran in the dates, ran into them or were announced in them, oldest first", async () => {
    const t = harness();
    const ids = await seed(t);
    const found = await t.query(internal.seoReportGatherHealth.coreUpdatesInternal, { from: "2026-11-04", to: "2026-12-03" });
    expect(found.map((update) => update.id)).toEqual([ids.ranInto, ids.ran, ids.announced, ids.rolling]);
  });

  test("come with their dates and state as they stand, for the report to keep", async () => {
    const t = harness();
    const ids = await seed(t);
    const found = await t.query(internal.seoReportGatherHealth.coreUpdatesInternal, { from: "2026-11-04", to: "2026-12-03" });
    expect(found.find((update) => update.id === ids.announced)).toEqual({ id: ids.announced, startedOn: "2026-11-20", finishedOn: null, expectedDays: 14, comingIn: "December 2026" });
    expect(found.find((update) => update.id === ids.ran)).toEqual({ id: ids.ran, startedOn: "2026-11-11", finishedOn: "2026-11-25", expectedDays: 14, comingIn: null });
  });

  test("are read for the summary with their days and whether they were only announced", async () => {
    const t = harness();
    const ids = await seed(t);
    expect(await t.query(internal.seoReportGatherHealth.updatesForSummary, { ids: [ids.ran, ids.announced, ids.rolling] })).toEqual([
      { title: "November 2026 core update", startedOn: "2026-11-11", finishedOn: "2026-11-25", announced: false },
      { title: "Coming core update", startedOn: "2026-11-20", finishedOn: null, announced: true },
      { title: "Late core update", startedOn: "2026-12-01", finishedOn: null, announced: false },
    ]);
  });
});
