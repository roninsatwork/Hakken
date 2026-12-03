import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import type { MutationCtx } from "./_generated/server";
import schema from "./schema";
import { addToCreditRun, chargeCreditsNow, openCreditRun } from "./creditLedger";
import { scheduledChecks } from "./creditUsage";
import { creditDayOf } from "./creditKinds";

/**
 * What the Usage screens read (docs/plans/active/usage-credits-plan.md,
 * step 3): a month's summary, its statement and what is booked — each the
 * signed-in company's own, and never a real cost.
 */

const modules = import.meta.glob("./**/*.*s");
const asCtx = (ctx: unknown) => ctx as MutationCtx;
const DAY = 86_400_000;

async function seed(t: ReturnType<typeof convexTest>) {
  return await t.run(async (raw) => {
    const ctx = asCtx(raw);
    const now = Date.now();
    const acme = await ctx.db.insert("companies", { name: "Acme", createdAt: now });
    const rival = await ctx.db.insert("companies", { name: "Rival", createdAt: now });
    const anthony = await ctx.db.insert("users", { email: "anthony@example.com", name: "Anthony Basker", role: "ADMIN", companyId: acme });
    const outsider = await ctx.db.insert("users", { email: "rival@example.com", role: "ADMIN", companyId: rival });
    const own = await ctx.db.insert("websites", { host: "acme.com", displayHost: "acme.com", firstSeenAt: now });
    const competitor = await ctx.db.insert("websites", { host: "rival.com", displayHost: "rival.com", firstSeenAt: now });
    await ctx.db.insert("companyWebsites", { companyId: acme, websiteId: own, createdAt: now });
    await ctx.db.insert("companyWebsites", { companyId: acme, websiteId: competitor, relationship: "TRACKED", createdAt: now });

    // A rankings check on each website every day for three days, and a question asked.
    for (const daysAgo of [2, 1, 0]) {
      const at = now - daysAgo * DAY - 60_000;
      for (const websiteId of [own, competitor]) {
        await chargeCreditsNow(ctx, {
          companyId: acme, kind: "rankings", runKey: `cycle:${daysAgo}:${websiteId}`, how: "scheduled", websiteId, userId: anthony,
        }, 1000, { realCostUsd: 0.13 }, at);
      }
    }
    await chargeCreditsNow(ctx, { companyId: acme, kind: "assistant", runKey: "message:one", how: "byHand", userId: anthony }, 1, { realCostUsd: 0.02 }, now - 1000);
    return { anthony, outsider, own, competitor };
  });
}

/** What the first company's schedules will charge, as the Overview's forecast books it. */
async function bookedChecks(t: ReturnType<typeof convexTest>) {
  return await t.run(async (raw) => scheduledChecks(asCtx(raw), (await raw.db.query("companies").first())!._id, Date.now()));
}

describe("usage screens' reads", () => {
  // A month's figures read the days before today: kept mid-month, midday, so
  // "two days ago" is always this month (the way useMiddayUtc keeps a day whole).
  beforeEach(() => {
    const now = new Date();
    vi.useFakeTimers({ toFake: ["Date"], shouldAdvanceTime: true });
    vi.setSystemTime(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 15, 12));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  test("a month's summary: what is left, used, by kind and by website, owned and tracked", async () => {
    const t = convexTest(schema, modules);
    const { anthony, own, competitor } = await seed(t);
    const summary = await t.withIdentity({ subject: anthony }).query(api.creditUsage.usageSummary, {});
    if (!summary) throw new Error("expected a summary");
    // Six rankings runs at 4 credits, and one question at 2 (page-screen-redo-plan-2026-11-03.md, step 7).
    expect(summary.used).toBe(26);
    expect(summary.plan).toMatchObject({ granted: 10_000, left: 9974 });
    expect(summary.kinds).toEqual([{ kind: "rankings", credits: 24, runs: 6, people: 0, counting: 0 }, { kind: "assistant", credits: 2, runs: 1, people: 1, counting: 0 }]);
    const byWebsite = new Map(summary.websites.map((row) => [row.website?.websiteId ?? "none", row]));
    expect(byWebsite.get(own)).toMatchObject({ credits: 12, runs: 3, website: { host: "acme.com", relationship: "owned" } });
    expect(byWebsite.get(competitor)).toMatchObject({ credits: 12, website: { relationship: "tracked" } });
    expect(byWebsite.get("none")).toMatchObject({ credits: 2, website: null });
    // Scheduled once a day, so the screen says how often; a question is "when you ask".
    expect(summary.lines.find((line) => line.website?.websiteId === own)?.everyDays).toBe(1);
    expect(summary.lines.find((line) => line.kind === "assistant")?.everyDays).toBeNull();
    expect(summary.forecast).not.toBeNull();
    // Nothing a customer reads carries what the work cost us.
    expect(JSON.stringify(summary)).not.toContain("realCost");
  });

  test("the statement: every line in order with the balance after it, and who and what", async () => {
    const t = convexTest(schema, modules);
    const { anthony } = await seed(t);
    const asAnthony = t.withIdentity({ subject: anthony });
    const statement = await asAnthony.query(api.creditUsage.usageStatement, { paginationOpts: { cursor: null, numItems: 50 } });
    const lines = statement.page;
    expect(statement.isDone).toBe(true);
    expect(lines[0]).toMatchObject({ entry: "grant", in: 10_000, source: "plan" });
    expect(lines.slice(1).every((line) => line.entry === "charge")).toBe(true);
    expect(lines.at(-1)).toMatchObject({ kind: "assistant", out: 2, user: "Anthony Basker", how: "byHand" });
    expect(lines[1].from).toEqual([expect.objectContaining({ source: "plan" })]);
    expect(JSON.stringify(statement)).not.toContain("realCost");

    // The month's figures, without reading its lines: what it opened with, came in, went out and stands at.
    const totals = await asAnthony.query(api.creditUsage.usageStatementTotals, {});
    expect(totals).toMatchObject({ opening: 0, planIn: 10_000, otherIn: 0, used: 26, ended: 0, closing: 9974 });
    expect(totals?.people).toEqual([expect.objectContaining({ userId: anthony, name: "Anthony Basker" })]);
  });

  test("the statement reads a month a page at a time, past any number of lines, narrowed where asked", async () => {
    const t = convexTest(schema, modules);
    const { anthony, own } = await seed(t);
    const asAnthony = t.withIdentity({ subject: anthony });
    // Eight lines this month: the grant, six rankings runs and a question. Three pages of three.
    const seen: string[] = [];
    let cursor: string | null = null;
    for (let page = 0; page < 5; page += 1) {
      const result: { page: Array<{ id: string }>; isDone: boolean; continueCursor: string } = await asAnthony.query(api.creditUsage.usageStatement, { paginationOpts: { cursor, numItems: 3 } });
      seen.push(...result.page.map((line) => line.id));
      if (result.isDone) break;
      cursor = result.continueCursor;
    }
    expect(seen).toHaveLength(8);
    expect(new Set(seen).size).toBe(8);

    // Newest first, one kind, one website, one person, a search.
    const newest = await asAnthony.query(api.creditUsage.usageStatement, { paginationOpts: { cursor: null, numItems: 1 }, order: "desc" });
    expect(newest.page[0]).toMatchObject({ kind: "assistant" });
    const rankings = await asAnthony.query(api.creditUsage.usageStatement, { paginationOpts: { cursor: null, numItems: 20 }, kind: "rankings", chargesOnly: true });
    expect(rankings.page).toHaveLength(6);
    const onOwn = await asAnthony.query(api.creditUsage.usageStatement, { paginationOpts: { cursor: null, numItems: 20 }, website: own });
    expect(onOwn.page).toHaveLength(3);
    const notTied = await asAnthony.query(api.creditUsage.usageStatement, { paginationOpts: { cursor: null, numItems: 20 }, website: "none", chargesOnly: true });
    expect(notTied.page.map((line) => line.kind)).toEqual(["assistant"]);
    const byHim = await asAnthony.query(api.creditUsage.usageStatement, { paginationOpts: { cursor: null, numItems: 20 }, userId: anthony });
    expect(byHim.page).toHaveLength(7);
    const searched = await asAnthony.query(api.creditUsage.usageStatement, { paginationOpts: { cursor: null, numItems: 20 }, search: "rival.com" });
    expect(searched.page).toHaveLength(3);
    const byKindName = await asAnthony.query(api.creditUsage.usageStatement, { paginationOpts: { cursor: null, numItems: 20 }, search: "hakken", searchKinds: ["assistant"] });
    expect(byKindName.page.map((line) => line.kind)).toEqual(["assistant"]);
  });

  test("a collection under way shows as being counted: in the month, its kind and website, and as a line (finish-off-plan.md, item 4)", async () => {
    const t = convexTest(schema, modules);
    const { anthony, own } = await seed(t);
    await t.run(async (raw) => {
      const ctx = asCtx(raw);
      const companyId = (await ctx.db.get(anthony))!.companyId!;
      // A site audit under way: 340 pages counted so far, at 1 credit a 50 — 7 credits, not taken yet.
      const run = await openCreditRun(ctx, { companyId, kind: "siteAudit", runKey: "cycle:running", how: "scheduled", websiteId: own, userId: anthony }, Date.now() - 5_000);
      await addToCreditRun(ctx, run, { units: 340, lines: 1 });
    });
    const asAnthony = t.withIdentity({ subject: anthony });
    const summary = await asAnthony.query(api.creditUsage.usageSummary, {});
    expect(summary?.used).toBe(26);
    expect(summary?.counting).toBe(7);
    expect(summary?.kinds.find((row) => row.kind === "siteAudit")).toMatchObject({ credits: 0, runs: 0, counting: 7 });
    expect(summary?.websites.find((row) => row.website?.websiteId === own)).toMatchObject({ credits: 12, counting: 7 });
    // Not taken: the plan still holds them, and the forecast takes them off what will be left.
    expect(summary?.plan.left).toBe(9974);

    const statement = await asAnthony.query(api.creditUsage.usageStatement, { paginationOpts: { cursor: null, numItems: 50 }, order: "desc" });
    expect(statement.page.find((line) => line.counting)).toMatchObject({ kind: "siteAudit", out: 7, units: 340, balance: null });
    const totals = await asAnthony.query(api.creditUsage.usageStatementTotals, {});
    expect(totals).toMatchObject({ counting: 7, closing: 9974, used: 26 });
  });

  test("the booking: each scheduled check's next run and what it will use", async () => {
    const t = convexTest(schema, modules);
    const { own } = await seed(t);
    const checks = await bookedChecks(t);
    expect(checks).toHaveLength(2);
    const check = checks.find((row) => row.website?.websiteId === own);
    expect(check).toMatchObject({ kind: "rankings", everyDays: 1, each: 4, setUpBy: "Anthony Basker" });
    expect(check!.nextAt).toBeGreaterThan(Date.now());
  });

  test("the booking takes each check at its newest run, however long its history", async () => {
    // Read newest first and taken from the end, a check with more than two
    // turns of history was booked from its oldest run, and dropped as stopped.
    const t = convexTest(schema, modules);
    const { anthony, own } = await seed(t);
    await t.run(async (raw) => {
      for (const daysAgo of [5, 4, 3]) {
        await chargeCreditsNow(asCtx(raw), {
          companyId: (await raw.db.query("companies").first())!._id, kind: "rankings", runKey: `old:${daysAgo}`, how: "scheduled", websiteId: own, userId: anthony,
        }, 500, { realCostUsd: 0.07 }, Date.now() - daysAgo * DAY - 60_000);
      }
    });
    expect((await bookedChecks(t)).find((row) => row.website?.websiteId === own)).toMatchObject({ kind: "rankings", everyDays: 1, each: 4 });
  });

  test("the booking takes a competitor at what is still bought for it: never its audit, and of its links the totals and linking websites", async () => {
    // Finish-off plan, items 6, 6b and 15: a competitor's last run, bought
    // before 2026-10-05, had its crawl and every link list.
    const t = convexTest(schema, modules);
    const { anthony, competitor } = await seed(t);
    await t.run(async (raw) => {
      const ctx = asCtx(raw);
      const acme = (await ctx.db.query("companies").first())!._id;
      const startedAt = Date.now() - 2 * DAY;
      const cycleId = await ctx.db.insert("seoCollectionCycles", {
        companyId: acme, trigger: "SCHEDULE", status: "DONE", plannedCount: 4, reusedCount: 0, sentCount: 4, readyCount: 4, failedCount: 0,
        totalCostUsd: 0, startedAt,
      });
      for (const [operationId, family, args] of [
        ["backlinks_summary", "Backlinks", { target: "rival.com" }],
        ["referring_domains_list", "Backlinks", { target: "rival.com", limit: 1000 }],
        ["backlinks_all", "Backlinks", { target: "rival.com", limit: 1000, offset: 0 }],
        ["site_crawl", "On-Page", { target: "rival.com", max_crawl_pages: 1000 }],
      ] as const) {
        const pullId = await ctx.db.insert("seoDataPulls", {
          operationId, family, mode: "LIVE", websiteId: competitor, companyId: acme, cycleId, taskArgsJson: JSON.stringify(args),
          status: "READY", tag: `t-${operationId}`, attempts: 1, costUsd: 0.04, sandbox: false, submittedAt: startedAt, completedAt: startedAt,
        });
        await ctx.db.insert("seoCycleLines", { cycleId, companyId: acme, websiteId: competitor, operationId, pullId, reused: false, createdAt: startedAt + 1000 });
      }
      for (const [kind, units] of [["backlinks", 2001], ["siteAudit", 1000]] as const) {
        await chargeCreditsNow(ctx, {
          companyId: acme, kind, runKey: `cycle:${cycleId}:${competitor}:${kind}`, how: "scheduled", websiteId: competitor, userId: anthony, cycleId,
        }, units, { realCostUsd: 1 }, startedAt + 2 * 60 * 60_000);
      }
    });
    const ofCompetitor = (await bookedChecks(t)).filter((row) => row.website?.websiteId === competitor);
    expect(ofCompetitor.map((row) => row.kind).sort()).toEqual(["backlinks", "rankings"]);
    // 2,001 links' worth was 21 credits; the totals and linking websites, 1,001 of them, are 11.
    expect(ofCompetitor.find((row) => row.kind === "backlinks")).toMatchObject({ each: 11 });
  });

  test("another company sees none of it", async () => {
    const t = convexTest(schema, modules);
    const { outsider } = await seed(t);
    const asRival = t.withIdentity({ subject: outsider });
    const summary = await asRival.query(api.creditUsage.usageSummary, {});
    expect(summary?.used).toBe(0);
    expect(summary?.websites).toEqual([]);
    const statement = await asRival.query(api.creditUsage.usageStatement, { paginationOpts: { cursor: null, numItems: 50 } });
    expect(statement.page).toEqual([]);
    expect(await asRival.query(api.creditUsage.usageStatementTotals, {})).toMatchObject({ opening: 0, closing: 0, used: 0 });
    const today = creditDayOf(Date.now());
    expect(await asRival.query(api.creditUsage.usageDays, { from: `${today.slice(0, 7)}-01`, to: today })).toMatchObject({ days: [], counting: 0 });
  });

  // Usage → Overview's chart has its own dates (usage-chart-dates-plan-2026-12-02.md).
  test("the chart reads each day's credits from one day to another, the same as the month's", async () => {
    const t = convexTest(schema, modules);
    const { anthony } = await seed(t);
    const asAnthony = t.withIdentity({ subject: anthony });
    const today = creditDayOf(Date.now());
    const yesterday = creditDayOf(Date.now() - DAY);
    const twoDaysAgo = creditDayOf(Date.now() - 2 * DAY);
    const summary = await asAnthony.query(api.creditUsage.usageSummary, {});
    const month = await asAnthony.query(api.creditUsage.usageDays, { from: `${today.slice(0, 7)}-01`, to: today });
    expect(month?.days.map((row) => row.day)).toEqual([twoDaysAgo, yesterday, today]);
    expect(month?.days.reduce((sum, row) => sum + row.credits, 0)).toBe(summary?.used);
    expect(month).toMatchObject({ counting: 0, today });
    // Both days are kept, and nothing outside them is read.
    expect((await asAnthony.query(api.creditUsage.usageDays, { from: twoDaysAgo, to: yesterday }))?.days.map((row) => row.day)).toEqual([twoDaysAgo, yesterday]);
  });

  test("the chart adds what's still being counted only when its days hold today", async () => {
    const t = convexTest(schema, modules);
    const { anthony, own } = await seed(t);
    await t.run(async (raw) => {
      const ctx = asCtx(raw);
      const companyId = (await ctx.db.get(anthony))!.companyId!;
      // A site audit under way: 340 pages counted so far, at 1 credit a 50, so 7 credits, not taken yet.
      const run = await openCreditRun(ctx, { companyId, kind: "siteAudit", runKey: "cycle:running", how: "scheduled", websiteId: own, userId: anthony }, Date.now() - 5_000);
      await addToCreditRun(ctx, run, { units: 340, lines: 1 });
    });
    const asAnthony = t.withIdentity({ subject: anthony });
    const today = creditDayOf(Date.now());
    const yesterday = creditDayOf(Date.now() - DAY);
    expect((await asAnthony.query(api.creditUsage.usageDays, { from: yesterday, to: today }))?.counting).toBe(7);
    expect((await asAnthony.query(api.creditUsage.usageDays, { from: yesterday, to: yesterday }))?.counting).toBe(0);
  });

  test("the chart's days written wrongly, backwards or more than 400 of them are refused", async () => {
    const t = convexTest(schema, modules);
    const { anthony } = await seed(t);
    const asAnthony = t.withIdentity({ subject: anthony });
    await expect(asAnthony.query(api.creditUsage.usageDays, { from: "1 November", to: "2026-11-30" })).rejects.toThrow();
    await expect(asAnthony.query(api.creditUsage.usageDays, { from: "2026-11-30", to: "2026-11-01" })).rejects.toThrow();
    await expect(asAnthony.query(api.creditUsage.usageDays, { from: "2025-01-01", to: "2026-12-31" })).rejects.toThrow();
    // The last 12 months fit.
    await expect(asAnthony.query(api.creditUsage.usageDays, { from: "2025-12-03", to: "2026-12-02" })).resolves.toMatchObject({ counting: 0 });
  });

  test("a month written wrongly, or not yet begun, is refused", async () => {
    const t = convexTest(schema, modules);
    const { anthony } = await seed(t);
    const asAnthony = t.withIdentity({ subject: anthony });
    await expect(asAnthony.query(api.creditUsage.usageSummary, { month: "October" })).rejects.toThrow();
    await expect(asAnthony.query(api.creditUsage.usageStatement, { month: "2999-01", paginationOpts: { cursor: null, numItems: 10 } })).rejects.toThrow();
    await expect(asAnthony.query(api.creditUsage.usageStatementTotals, { month: "2999-01" })).rejects.toThrow();
  });
});

