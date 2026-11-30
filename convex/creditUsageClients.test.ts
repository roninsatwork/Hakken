import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { MutationCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import { chargeCreditsNow, refundCreditCharge } from "./creditLedger";

/**
 * Usage for clients (docs/plans/active/usage-for-clients-plan-2026-11-23.md, "The reads"): the month's credits by
 * section, each website beside the month before, one section's charges, one charge's own page, the fill for months
 * before sections were kept, and Ask Hakken's `read_usage`. Each the signed-in company's own, and never a real cost.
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

    // Last month: one rankings run on the competitor, so this month's table has its month before.
    await chargeCreditsNow(ctx, { companyId: acme, kind: "rankings", runKey: "cycle:old:rival", how: "scheduled", websiteId: competitor }, 1000, {}, now - 30 * DAY);
    // This month: two presses of the eye on two Search Console pages, a rankings run and a question.
    await chargeCreditsNow(ctx, { companyId: acme, kind: "sees", runKey: "sees:one", how: "byHand", userId: anthony, websiteId: own, screen: "searchConsole.ctrCurve" }, 1, {}, now - 2 * DAY);
    await chargeCreditsNow(ctx, { companyId: acme, kind: "sees", runKey: "sees:two", how: "byHand", userId: anthony, websiteId: own, screen: "searchConsole.performance" }, 1, {}, now - DAY);
    await chargeCreditsNow(ctx, { companyId: acme, kind: "rankings", runKey: "cycle:new:own", how: "scheduled", websiteId: own }, 1000, {}, now - DAY);
    await chargeCreditsNow(ctx, { companyId: acme, kind: "assistant", runKey: "message:one", how: "byHand", userId: anthony }, 1, {}, now - 1000);
    return { acme, anthony, outsider, own, competitor };
  });
}

describe("usage for clients", () => {
  // The 25th, midday: "30 days ago" is always last month and "two days ago" this one.
  beforeEach(() => {
    const now = new Date();
    vi.useFakeTimers({ toFake: ["Date"], shouldAdvanceTime: true });
    vi.setSystemTime(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 25, 12));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  test("the month by section, biggest first, with the eye's presses and pages; each website beside the month before", async () => {
    const t = convexTest(schema, modules);
    const { anthony, own, competitor } = await seed(t);
    const summary = await t.withIdentity({ subject: anthony }).query(api.creditUsage.usageSummary, {});
    if (!summary) throw new Error("expected a summary");
    const sections = new Map(summary.sections.map((row) => [row.section, row]));
    expect([...sections.keys()]).toEqual(["searchConsole", "visibility", "assistant"]);
    expect(sections.get("searchConsole")).toMatchObject({ runs: 2, pages: 2 });
    expect(sections.get("visibility")).toMatchObject({ credits: 4, runs: 1, pages: 0 });
    // The sections add up to the month.
    expect(summary.sections.reduce((sum, row) => sum + row.credits, 0)).toBe(summary.used);

    expect(summary.previous.used).toBe(4);
    expect(summary.nextPlan).toBe(10_000);
    const byWebsite = new Map(summary.websites.map((row) => [row.website?.websiteId ?? "none", row]));
    expect(byWebsite.get(own)).toMatchObject({ previousCredits: 0 });
    // The competitor used nothing this month: its row is left out, though last month's had credits.
    expect(byWebsite.has(competitor)).toBe(false);
    expect(JSON.stringify(summary)).not.toContain("realCost");
  });

  test("a section switched off for the company isn't listed; its credits stay in the month", async () => {
    const t = convexTest(schema, modules);
    const { acme, anthony } = await seed(t);
    await t.run(async (ctx) => {
      await ctx.db.insert("featureSwitches", { companyId: acme, featuresOff: ["searchConsole"], updatedAt: Date.now() });
    });
    const summary = await t.withIdentity({ subject: anthony }).query(api.creditUsage.usageSummary, {});
    expect(summary?.sections.map((row) => row.section)).toEqual(["visibility", "assistant"]);
    expect(summary?.used).toBeGreaterThan(summary?.sections.reduce((sum, row) => sum + row.credits, 0) ?? 0);
  });

  test("credits given back leave their section too, and the given-back line carries the section", async () => {
    const t = convexTest(schema, modules);
    const { acme, anthony } = await seed(t);
    const before = await t.withIdentity({ subject: anthony }).query(api.creditUsage.usageSummary, {});
    await t.run(async (raw) => {
      const ctx = asCtx(raw);
      const charge = await ctx.db.query("creditCharges").withIndex("by_run_key", (q) => q.eq("runKey", "cycle:new:own")).first();
      if (!charge) throw new Error("expected the rankings run");
      await refundCreditCharge(ctx, charge._id, Date.now());
      const back = await ctx.db.query("creditCharges").withIndex("by_run_key", (q) => q.eq("runKey", `refund:${charge._id}`)).first();
      expect(back?.section).toBe("visibility");
      expect(back?.companyId).toBe(acme);
    });
    const after = await t.withIdentity({ subject: anthony }).query(api.creditUsage.usageSummary, {});
    expect(before?.sections.some((row) => row.section === "visibility")).toBe(true);
    expect(after?.sections.some((row) => row.section === "visibility")).toBe(false);
  });

  test("By work reads one section's charges, each with the eye's page", async () => {
    const t = convexTest(schema, modules);
    const { anthony } = await seed(t);
    const page = await t.withIdentity({ subject: anthony }).query(api.creditUsage.usageStatement, {
      paginationOpts: { cursor: null, numItems: 20 }, section: "searchConsole", chargesOnly: true, order: "desc",
    });
    expect(page.page.map((line) => line.screen)).toEqual(["searchConsole.performance", "searchConsole.ctrCurve"]);
    expect(page.page.every((line) => line.section === "searchConsole" && line.kind === "sees")).toBe(true);
  });

  test("a charge's own page: the company's own line, and nothing for another company's or a wrong id", async () => {
    const t = convexTest(schema, modules);
    const { anthony, outsider } = await seed(t);
    const chargeId = await t.run(async (ctx) => (await ctx.db.query("creditCharges").withIndex("by_run_key", (q) => q.eq("runKey", "sees:one")).first())?._id);
    if (!chargeId) throw new Error("expected the press");
    const line = await t.withIdentity({ subject: anthony }).query(api.creditUsage.usageCharge, { chargeId });
    expect(line).toMatchObject({ kind: "sees", section: "searchConsole", screen: "searchConsole.ctrCurve", user: "Anthony Basker", how: "byHand" });
    expect(line?.from).toEqual([expect.objectContaining({ source: "plan" })]);
    expect(JSON.stringify(line)).not.toContain("realCost");
    expect(await t.withIdentity({ subject: outsider }).query(api.creditUsage.usageCharge, { chargeId })).toBeNull();
    expect(await t.withIdentity({ subject: anthony }).query(api.creditUsage.usageCharge, { chargeId: "not-an-id" })).toBeNull();
  });

  test("the fill works a month's section totals out again from its charges, as they were kept", async () => {
    const t = convexTest(schema, modules);
    const { acme } = await seed(t);
    const month = await t.run(async (ctx) => (await ctx.db.query("creditSectionMonths").collect()).find((row) => row.section === "searchConsole")?.month);
    if (!month) throw new Error("expected this month's row");
    const kept = await t.run(async (ctx) => (await ctx.db.query("creditSectionMonths").collect()).filter((row) => row.month === month).map(({ section, credits, runs, screens }) => ({ section, credits, runs, screens })));
    await t.run(async (ctx) => {
      for (const row of await ctx.db.query("creditSectionMonths").collect()) await ctx.db.delete(row._id);
    });
    const result = await t.mutation(internal.creditDetail.rebuildSectionMonth, { companyId: acme, month });
    expect(result.done).toBe(true);
    // Twice gives the same answer.
    await t.mutation(internal.creditDetail.rebuildSectionMonth, { companyId: acme, month });
    const rebuilt = await t.run(async (ctx) => (await ctx.db.query("creditSectionMonths").collect()).map(({ section, credits, runs, screens }) => ({ section, credits, runs, screens })));
    const bySection = <Row extends { section: string }>(rows: Row[]) => [...rows].sort((a, b) => a.section.localeCompare(b.section));
    expect(bySection(rebuilt)).toEqual(bySection(kept));
  });

  test("Ask Hakken's read_usage: the month by section and website, and a website's newest charges, in credits only", async () => {
    const t = convexTest(schema, modules);
    const { acme, own } = await seed(t);
    const answer = await t.query(internal.creditUsageAssistant.usageForAssistantInternal, { companyId: acme as Id<"companies"> });
    expect(answer.bySection.map((row) => row.section)).toEqual(["searchConsole", "visibility", "assistant"]);
    expect(answer.byWebsite.find((row) => row.website === "acme.com")).toMatchObject({ relationship: "the company's own" });
    expect(answer).toMatchObject({ planCredits: 10_000, willRunOut: false, link: "/app/usage" });
    expect("charges" in answer).toBe(false);

    const forWebsite = await t.query(internal.creditUsageAssistant.usageForAssistantInternal, { companyId: acme, website: "https://www.acme.com/" });
    if (!("charges" in forWebsite)) throw new Error("expected the website's charges");
    expect(forWebsite.charges.map((line) => line.what)).toEqual(["rankings checked", "a press of the eye", "a press of the eye"]);
    expect(forWebsite.chargesLink).toBe(`/app/usage/websites?website=${own}`);
    expect(JSON.stringify(forWebsite)).not.toMatch(/realCost|Usd/);

    const unknown = await t.query(internal.creditUsageAssistant.usageForAssistantInternal, { companyId: acme, website: "nowhere.com" });
    expect(unknown).toHaveProperty("websiteNotFound");
  });
});
