import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import schema from "./schema";
import { chargeCreditsNow, creditsLeftNow, creditsRanOut } from "./creditLedger";
import { useFixedDay } from "../src/test/realTime";
import { finishScheduled } from "../src/test/finishScheduled";

/**
 * Plans and credit packs (docs/plans/active/plans-and-credit-packs-plan-2026-12-02.md): a company on a plan gets its
 * monthly pack on the 1st and no plan credits, extra packs on top, work stopping when nothing is left, a client asking
 * for a pack, and what goes on each month's invoice. A company with no plan keeps the monthly allowance.
 */

const modules = import.meta.glob("./**/*.*s");
const asCtx = (ctx: unknown) => ctx as MutationCtx;

async function seed(t: ReturnType<typeof convexTest>) {
  await t.mutation(internal.creditLedger.sweepCreditLedger, {});
  return await t.run(async (raw) => {
    const ctx = asCtx(raw);
    const now = Date.now();
    const acme = await ctx.db.insert("companies", { name: "Acme", createdAt: now });
    const rival = await ctx.db.insert("companies", { name: "Rival", createdAt: now });
    const owner = await ctx.db.insert("users", { email: "owner@example.com", name: "Owner", role: "SUPER_ADMIN" });
    const client = await ctx.db.insert("users", { email: "client@example.com", name: "Client", role: "ADMIN", companyId: acme });
    const outsider = await ctx.db.insert("users", { email: "rival@example.com", role: "ADMIN", companyId: rival });
    const plan = await ctx.db.insert("plans", { name: "Standard", messageLimit: -1, priceGBP: 150, isActive: true, createdAt: now });
    const packs = await ctx.db.query("creditPacks").withIndex("by_order").collect();
    return { acme, rival, owner, client, outsider, plan, small: packs[0]._id, middle: packs[1]._id, large: packs[2]._id };
  });
}

async function batchesOf(t: ReturnType<typeof convexTest>, companyId: Id<"companies">) {
  return await t.run(async (ctx) => (await ctx.db.query("creditBatches").collect()).filter((batch) => batch.companyId === companyId));
}

describe("plans and credit packs", () => {
  // Wednesday 2 December 2026, midday, the day the packs were agreed.
  beforeEach(() => useFixedDay("2026-12-02"));
  afterEach(() => vi.useRealTimers());

  test("the three packs are written the first time the hourly sweep runs: 5p a credit", async () => {
    const t = convexTest(schema, modules);
    await seed(t);
    const packs = await t.run(async (ctx) => await ctx.db.query("creditPacks").withIndex("by_order").collect());
    expect(packs.map((pack) => [pack.priceGBP, pack.credits])).toEqual([[25, 500], [50, 1000], [100, 2000]]);
  });

  test("a company put on a plan mid-month: its allowance ends, its pack comes now and lasts 12 months, and goes on the month's invoice", async () => {
    const t = convexTest(schema, modules);
    const { acme, owner, plan, middle } = await seed(t);
    // Before the plan, the company spends from the platform's monthly allowance.
    await t.run(async (ctx) => {
      await chargeCreditsNow(asCtx(ctx), { companyId: acme, kind: "assistant", runKey: "message:before", how: "byHand" }, 1, {}, Date.now());
    });
    expect((await batchesOf(t, acme)).map((batch) => batch.source)).toEqual(["plan"]);

    const result = await t.withIdentity({ subject: owner }).mutation(api.creditPacks.saveCompanyPlanAndPack, { companyId: acme, planId: plan, packId: middle });
    expect(result).toEqual({ packGivenNow: true });
    const batches = await batchesOf(t, acme);
    const allowance = batches.find((batch) => batch.source === "plan");
    const pack = batches.find((batch) => batch.source === "pack");
    expect(allowance).toMatchObject({ state: "ended", left: 0 });
    expect(pack).toMatchObject({ month: "2026-12", granted: 1000, left: 1000, priceGBP: 50, state: "open" });
    expect(new Date(pack!.endsAt).toISOString()).toBe("2027-12-02T00:00:00.000Z");
    expect(await t.run(async (ctx) => await creditsLeftNow(ctx, acme, Date.now()))).toBe(1000);

    const invoices = await t.withIdentity({ subject: owner }).query(api.creditPacks.invoicesForMonth, { month: "2026-12" });
    expect(invoices.rows).toEqual([expect.objectContaining({ companyName: "Acme", planGBP: 150, packGBP: 50, extraGBP: 0, totalGBP: 200, sent: false })]);
  });

  test("a new pack picked after the month's pack came starts on the 1st; the sweep adds it then, with no plan credits", async () => {
    const t = convexTest(schema, modules);
    const { acme, owner, plan, small, large } = await seed(t);
    await t.withIdentity({ subject: owner }).mutation(api.creditPacks.saveCompanyPlanAndPack, { companyId: acme, planId: plan, packId: small });
    const changed = await t.withIdentity({ subject: owner }).mutation(api.creditPacks.saveCompanyPlanAndPack, { companyId: acme, planId: plan, packId: large });
    expect(changed).toEqual({ packGivenNow: false });
    expect((await batchesOf(t, acme)).filter((batch) => batch.source === "pack").map((batch) => batch.granted)).toEqual([500]);

    vi.setSystemTime(Date.parse("2027-01-01T01:00:00Z"));
    await t.mutation(internal.creditLedger.sweepCreditLedger, {});
    const january = (await batchesOf(t, acme)).filter((batch) => batch.month === "2027-01");
    expect(january.map((batch) => [batch.source, batch.granted])).toEqual([["pack", 2000]]);
    // A second sweep the same month adds nothing more.
    await t.mutation(internal.creditLedger.sweepCreditLedger, {});
    expect((await batchesOf(t, acme)).filter((batch) => batch.month === "2027-01")).toHaveLength(1);
  });

  test("a company with no plan keeps the monthly allowance and is never stopped", async () => {
    const t = convexTest(schema, modules);
    const { rival } = await seed(t);
    await t.run(async (ctx) => {
      await chargeCreditsNow(asCtx(ctx), { companyId: rival, kind: "rankings", runKey: "cycle:one", how: "scheduled" }, 1000, {}, Date.now());
    });
    const batches = await batchesOf(t, rival);
    expect(batches.map((batch) => [batch.source, batch.granted])).toEqual([["plan", 10_000]]);
    expect(await t.run(async (ctx) => await creditsRanOut(ctx, rival, Date.now()))).toBe(false);
  });

  test("work stops when a company on a plan runs out; what ran over comes out of the next pack", async () => {
    const t = convexTest(schema, modules);
    const { acme, owner, plan, small } = await seed(t);
    await t.withIdentity({ subject: owner }).mutation(api.creditPacks.saveCompanyPlanAndPack, { companyId: acme, planId: plan, packId: small });
    expect(await t.run(async (ctx) => await creditsRanOut(ctx, acme, Date.now()))).toBe(false);
    // 600 credits of rankings against a 500 pack: 100 ran over.
    await t.run(async (ctx) => {
      await chargeCreditsNow(asCtx(ctx), { companyId: acme, kind: "rankings", runKey: "cycle:big", how: "scheduled" }, 150_000, {}, Date.now());
    });
    expect(await t.run(async (ctx) => await creditsLeftNow(ctx, acme, Date.now()))).toBe(-100);
    expect(await t.run(async (ctx) => await creditsRanOut(ctx, acme, Date.now()))).toBe(true);

    vi.setSystemTime(Date.parse("2027-01-01T01:00:00Z"));
    await t.mutation(internal.creditLedger.sweepCreditLedger, {});
    expect(await t.run(async (ctx) => await creditsLeftNow(ctx, acme, Date.now()))).toBe(400);
    expect(await t.run(async (ctx) => await creditsRanOut(ctx, acme, Date.now()))).toBe(false);
  });

  test("an extra pack comes at once, lasts 12 months and goes on next month's invoice", async () => {
    const t = convexTest(schema, modules);
    const { acme, owner, plan, small, middle } = await seed(t);
    await t.withIdentity({ subject: owner }).mutation(api.creditPacks.saveCompanyPlanAndPack, { companyId: acme, planId: plan, packId: small });
    await t.withIdentity({ subject: owner }).mutation(api.creditPacks.addCompanyExtraPack, { companyId: acme, packId: middle });
    const extra = (await batchesOf(t, acme)).find((batch) => batch.source === "extra");
    expect(extra).toMatchObject({ granted: 1000, priceGBP: 50, addedBy: owner });
    expect(await t.run(async (ctx) => await creditsLeftNow(ctx, acme, Date.now()))).toBe(1500);

    const december = await t.withIdentity({ subject: owner }).query(api.creditPacks.invoicesForMonth, { month: "2026-12" });
    expect(december.rows[0]).toMatchObject({ extraGBP: 0, totalGBP: 175 });
    const january = await t.withIdentity({ subject: owner }).query(api.creditPacks.invoicesForMonth, { month: "2027-01" });
    expect(january.rows[0]).toMatchObject({ companyName: "Acme", extraGBP: 50, extras: 1 });

    await t.withIdentity({ subject: owner }).mutation(api.creditPacks.setInvoiceSent, { companyId: acme, month: "2026-12", sent: true });
    const sent = await t.withIdentity({ subject: owner }).query(api.creditPacks.invoicesForMonth, { month: "2026-12" });
    expect(sent.rows[0].sent).toBe(true);
  });

  test("a company with no plan can't be given an extra pack, or a pack without a plan", async () => {
    const t = convexTest(schema, modules);
    const { acme, owner, small } = await seed(t);
    await expect(t.withIdentity({ subject: owner }).mutation(api.creditPacks.addCompanyExtraPack, { companyId: acme, packId: small })).rejects.toThrow(/plan first/);
    await expect(t.withIdentity({ subject: owner }).mutation(api.creditPacks.saveCompanyPlanAndPack, { companyId: acme, planId: null, packId: small })).rejects.toThrow(/plan first/);
  });

  test("a client asks for a pack: every super admin is told, a newer ask replaces an older one, and the company's tab shows it until it's done", async () => {
    const t = convexTest(schema, modules);
    const { acme, owner, client, plan, small, middle, large } = await seed(t);
    await t.withIdentity({ subject: owner }).mutation(api.creditPacks.saveCompanyPlanAndPack, { companyId: acme, planId: plan, packId: small });
    await t.withIdentity({ subject: client }).mutation(api.creditPacks.askForPack, { ask: "monthly", packId: middle });
    await t.withIdentity({ subject: client }).mutation(api.creditPacks.askForPack, { ask: "monthly", packId: large });
    await finishScheduled(t);
    const bell = await t.run(async (ctx) => await ctx.db.query("notifications").collect());
    expect(bell.map((row) => [row.userId, row.title, row.href])).toEqual([
      [owner, "Acme asked for the £50 monthly pack", `/admin/companies/${acme}/plan`],
      [owner, "Acme asked for the £100 monthly pack", `/admin/companies/${acme}/plan`],
    ]);
    const tab = await t.withIdentity({ subject: owner }).query(api.creditPacks.companyPlanAndCredits, { companyId: acme });
    expect(tab?.requests.map((row) => [row.ask, row.priceGBP, row.by])).toEqual([["monthly", 100, "Client"]]);

    await t.withIdentity({ subject: owner }).mutation(api.creditPacks.saveCompanyPlanAndPack, { companyId: acme, planId: plan, packId: large });
    const after = await t.withIdentity({ subject: owner }).query(api.creditPacks.companyPlanAndCredits, { companyId: acme });
    expect(after?.requests).toEqual([]);
  });

  test("a client sees only their own company's credits, and a client can't run the super admin's side", async () => {
    const t = convexTest(schema, modules);
    const { acme, owner, client, outsider, plan, small } = await seed(t);
    await t.withIdentity({ subject: owner }).mutation(api.creditPacks.saveCompanyPlanAndPack, { companyId: acme, planId: plan, packId: small });
    const mine = await t.withIdentity({ subject: client }).query(api.creditPacks.myCredits, {});
    expect(mine).toMatchObject({ onPlan: true, monthlyPack: { priceGBP: 25, credits: 500 }, leftNow: 500 });
    expect(mine?.batches).toHaveLength(1);
    const theirs = await t.withIdentity({ subject: outsider }).query(api.creditPacks.myCredits, {});
    expect(theirs).toMatchObject({ onPlan: false, monthlyPack: null, batches: [] });
    const billing = await t.withIdentity({ subject: client }).query(api.creditPacks.myBilling, {});
    expect(billing).toMatchObject({ planName: "Standard", planGBP: 150, monthlyPack: { priceGBP: 25, credits: 500 } });

    await expect(t.withIdentity({ subject: client }).query(api.creditPacks.companyPlanAndCredits, { companyId: acme })).rejects.toThrow();
    await expect(t.withIdentity({ subject: client }).mutation(api.creditPacks.addCompanyExtraPack, { companyId: acme, packId: small })).rejects.toThrow();
    await expect(t.withIdentity({ subject: client }).mutation(api.creditPacks.saveCreditPacks, { packs: [{ packId: null, priceGBP: 1, credits: 1 }] })).rejects.toThrow();
  });

  test("saving the packs changes them; a pack left out is switched off, never deleted, and the change is audited", async () => {
    const t = convexTest(schema, modules);
    const { owner, small, middle } = await seed(t);
    await t.withIdentity({ subject: owner }).mutation(api.creditPacks.saveCreditPacks, {
      packs: [{ packId: small, priceGBP: 30, credits: 600 }, { packId: middle, priceGBP: 50, credits: 1000 }],
    });
    const listed = await t.withIdentity({ subject: owner }).query(api.creditPacks.creditPacksAdmin, {});
    expect(listed.packs.map((pack) => [pack.priceGBP, pack.credits])).toEqual([[30, 600], [50, 1000]]);
    const all = await t.run(async (ctx) => await ctx.db.query("creditPacks").collect());
    expect(all).toHaveLength(3);
    const audits = await t.run(async (ctx) => await ctx.db.query("auditLogs").collect());
    expect(audits.map((row) => row.actionType)).toContain("CREDIT_PACKS_CHANGED");
    await expect(t.withIdentity({ subject: owner }).mutation(api.creditPacks.saveCreditPacks, { packs: [{ packId: null, priceGBP: 0, credits: 10 }] })).rejects.toThrow(/pounds/);
  });
});
