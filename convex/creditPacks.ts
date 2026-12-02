import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { isOversightRole } from "./authz";
import { companyBillingAccount } from "./billingPolicy";
import { creditDayOf, creditMonthNamed, creditMonthOf, DEFAULT_CREDIT_PACKS } from "./creditKinds";
import {
  addExtraPack,
  companyPackOf,
  creditsLeftNow,
  endPlanCredits,
  ensureCreditPacks,
  givePackThisMonth,
  readCreditPacks,
} from "./creditLedger";
import { creditPackAskValidator, creditSourceValidator } from "./creditSchema";
import { superAdminMutation, superAdminQuery, tenantMutation, tenantQuery } from "./tenantFunctions";
import { appError } from "./utils/appError";
import { adjustGlobalInventoryCompanyPlan } from "./utils/inventoryRollupService";

/**
 * Plans and credit packs (docs/plans/active/plans-and-credit-packs-plan-2026-12-02.md): the packs, each company's
 * plan and monthly pack, the extra packs added on top, what a client asks for, and what goes on each month's invoice,
 * sent by hand while Stripe is off. Credits themselves are only ever written by `creditLedger.ts`.
 */

type Reader = Pick<QueryCtx, "db">;

/** Pounds as a person types them: whole pounds or pence, never less than a penny or more than £100,000. */
function goodPounds(value: number): boolean {
  return Number.isFinite(value) && value >= 0.01 && value <= 100_000 && Math.round(value * 100) === value * 100;
}

const MAX_PACK_CREDITS = 1_000_000;
/** Companies, invoices or extra packs read whole: hundreds of companies, so a month is one read. */
const READ_LIMIT = 500;

async function audit(ctx: MutationCtx & { userId: Id<"users"> }, actionType: string, entityType: string, details: Record<string, unknown>) {
  await ctx.db.insert("auditLogs", {
    actorId: ctx.userId,
    actionType,
    entityType,
    timestamp: Date.now(),
    metadata: JSON.stringify(details),
  });
}

const packShape = v.object({ packId: v.id("creditPacks"), priceGBP: v.number(), credits: v.number(), active: v.boolean() });

function packOut(pack: Doc<"creditPacks">) {
  return { packId: pack._id, priceGBP: pack.priceGBP, credits: pack.credits, active: pack.active };
}

/** The packs to show: the saved ones, or the defaults until the hourly sweep or a save writes them. */
async function packsToShow(ctx: Reader) {
  const saved = await readCreditPacks(ctx);
  return { saved, defaults: saved.length === 0 ? [...DEFAULT_CREDIT_PACKS] : [] };
}

/** A month's credits used, from its rollups. */
async function usedIn(ctx: Reader, companyId: Id<"companies">, month: string): Promise<number> {
  const rows = await ctx.db.query("creditMonthRollups").withIndex("by_company_month", (q) => q.eq("companyId", companyId).eq("month", month)).take(500);
  return rows.reduce((sum, row) => sum + row.credits, 0);
}

/** The month before a `YYYY-MM` month. */
function monthBefore(month: string): string {
  return creditMonthOf(creditMonthNamed(month).startsAt - 1).month;
}

/** The 1st of the month after a moment, when the next monthly pack comes. */
function nextFirst(now: number): number {
  return creditMonthOf(now).endsAt;
}

const batchRowShape = v.object({
  batchId: v.id("creditBatches"),
  source: creditSourceValidator,
  /** `YYYY-MM` for a monthly pack; the day it was added for an extra. */
  month: v.union(v.string(), v.null()),
  day: v.string(),
  priceGBP: v.union(v.number(), v.null()),
  granted: v.number(),
  left: v.number(),
  endsAt: v.number(),
});

/** A company's packs and extra packs, newest first: the Plan and credits table and the client's Credits table. */
async function packBatches(ctx: Reader, companyId: Id<"companies">, now: number) {
  const batches = await ctx.db.query("creditBatches").withIndex("by_company_state_ends", (q) => q.eq("companyId", companyId)).order("desc").take(200);
  return batches
    .filter((batch) => batch.source === "pack" || batch.source === "extra")
    .sort((a, b) => b.startsAt - a.startsAt)
    .slice(0, 60)
    .map((batch) => ({
      batchId: batch._id,
      source: batch.source,
      month: batch.source === "pack" ? batch.month ?? null : null,
      day: creditDayOf(batch.startsAt),
      priceGBP: batch.priceGBP ?? null,
      granted: batch.granted,
      left: batch.state === "open" && batch.endsAt > now ? batch.left : 0,
      endsAt: batch.endsAt,
    }));
}

const requestShape = v.object({
  requestId: v.id("creditPackRequests"),
  ask: creditPackAskValidator,
  priceGBP: v.number(),
  credits: v.number(),
  at: v.number(),
  by: v.string(),
});

async function openRequests(ctx: Reader, companyId: Id<"companies">) {
  const rows = await ctx.db.query("creditPackRequests").withIndex("by_company_state", (q) => q.eq("companyId", companyId).eq("state", "open")).take(10);
  const out = [];
  for (const row of rows) {
    const user = await ctx.db.get(row.userId);
    out.push({ requestId: row._id, ask: row.ask, priceGBP: row.priceGBP, credits: row.credits, at: row.at, by: user?.name?.trim() || user?.email || "" });
  }
  return out;
}

/** Close a company's open requests of one kind, as done or replaced by a newer one. */
async function closeRequests(ctx: MutationCtx, companyId: Id<"companies">, ask: "monthly" | "extra", state: "done" | "replaced", by: Id<"users">, now: number) {
  const rows = await ctx.db.query("creditPackRequests").withIndex("by_company_state", (q) => q.eq("companyId", companyId).eq("state", "open")).take(20);
  for (const row of rows) if (row.ask === ask) await ctx.db.patch(row._id, { state, doneAt: now, doneBy: by });
}

// ---------------------------------------------------------------- Admin → Settings → Credit packs

export const creditPacksAdmin = superAdminQuery({
  args: {},
  returns: v.object({
    packs: v.array(v.object({ packId: v.union(v.id("creditPacks"), v.null()), priceGBP: v.number(), credits: v.number(), companies: v.number() })),
  }),
  handler: async (ctx) => {
    const { saved, defaults } = await packsToShow(ctx);
    const onPack = await ctx.db.query("companyCreditPacks").take(READ_LIMIT);
    const count = (packId: Id<"creditPacks">) => onPack.filter((row) => row.packId === packId).length;
    return {
      packs: saved.length > 0
        ? saved.filter((pack) => pack.active).map((pack) => ({ packId: pack._id, priceGBP: pack.priceGBP, credits: pack.credits, companies: count(pack._id) }))
        : defaults.map((pack) => ({ packId: null, priceGBP: pack.priceGBP, credits: pack.credits, companies: 0 })),
    };
  },
});

/**
 * Save the packs, smallest first. A pack left out is switched off, never deleted: a company on it keeps it until it's
 * moved. A changed price counts from each company's next month. Audited.
 */
export const saveCreditPacks = superAdminMutation({
  args: { packs: v.array(v.object({ packId: v.union(v.id("creditPacks"), v.null()), priceGBP: v.number(), credits: v.number() })) },
  returns: v.null(),
  handler: async (ctx, args) => {
    if (args.packs.length === 0) throw appError("INVALID_INPUT", "Keep at least one pack.");
    if (args.packs.length > 10) throw appError("INVALID_INPUT", "Ten packs at most.");
    for (const pack of args.packs) {
      if (!goodPounds(pack.priceGBP)) throw appError("INVALID_INPUT", "A pack's price is in pounds, from 1p to £100,000.");
      if (!Number.isInteger(pack.credits) || pack.credits < 1 || pack.credits > MAX_PACK_CREDITS) throw appError("INVALID_INPUT", "A pack holds from 1 to 1,000,000 credits.");
    }
    const now = Date.now();
    const existing = await ensureCreditPacks(ctx, now);
    const kept = new Set<string>();
    const changes: Array<Record<string, unknown>> = [];
    for (const [order, pack] of args.packs.entries()) {
      const row = pack.packId ? existing.find((one) => one._id === pack.packId) : undefined;
      if (pack.packId && !row) throw appError("NOT_FOUND", "That pack has gone. Open the page again.");
      if (row) {
        kept.add(row._id);
        if (row.priceGBP !== pack.priceGBP || row.credits !== pack.credits || row.order !== order || !row.active) {
          changes.push({ packId: row._id, from: { priceGBP: row.priceGBP, credits: row.credits }, to: { priceGBP: pack.priceGBP, credits: pack.credits } });
          await ctx.db.patch(row._id, { priceGBP: pack.priceGBP, credits: pack.credits, order, active: true, updatedAt: now, updatedBy: ctx.userId });
        }
      } else {
        const packId = await ctx.db.insert("creditPacks", { priceGBP: pack.priceGBP, credits: pack.credits, order, active: true, updatedAt: now, updatedBy: ctx.userId });
        kept.add(packId);
        changes.push({ packId, added: { priceGBP: pack.priceGBP, credits: pack.credits } });
      }
    }
    for (const row of existing) {
      if (!kept.has(row._id) && row.active) {
        await ctx.db.patch(row._id, { active: false, order: 100 + row.order, updatedAt: now, updatedBy: ctx.userId });
        changes.push({ packId: row._id, switchedOff: true });
      }
    }
    if (changes.length > 0) await audit(ctx, "CREDIT_PACKS_CHANGED", "creditPacks", { changes });
    return null;
  },
});

// ---------------------------------------------------------------- A company's Plan and credits

export const companyPlanAndCredits = superAdminQuery({
  args: { companyId: v.id("companies") },
  returns: v.union(v.null(), v.object({
    companyName: v.string(),
    planId: v.union(v.id("plans"), v.null()),
    plans: v.array(v.object({ planId: v.id("plans"), name: v.string(), priceGBP: v.number() })),
    packId: v.union(v.id("creditPacks"), v.null()),
    packs: v.array(packShape),
    /** Stripe manages its plan, so it can't be picked here. */
    stripeManaged: v.boolean(),
    leftNow: v.number(),
    lastMonth: v.object({ month: v.string(), used: v.number() }),
    monthBefore: v.object({ month: v.string(), used: v.number() }),
    monthlyPack: v.union(v.null(), v.object({ priceGBP: v.number(), credits: v.number() })),
    /** When the soonest credits still held end, and how many: the Left now box's line. */
    soonest: v.union(v.null(), v.object({ left: v.number(), endsAt: v.number() })),
    requests: v.array(requestShape),
    batches: v.array(batchRowShape),
  })),
  handler: async (ctx, args) => {
    const company = await ctx.db.get(args.companyId);
    if (!company) return null;
    const now = Date.now();
    const thisMonth = creditMonthOf(now).month;
    const last = monthBefore(thisMonth);
    const before = monthBefore(last);
    const [plans, { saved }, pack, leftNow, usedLast, usedBefore, requests, batches, billing] = await Promise.all([
      ctx.db.query("plans").withIndex("by_active", (q) => q.eq("isActive", true)).take(100),
      packsToShow(ctx),
      companyPackOf(ctx, company._id),
      creditsLeftNow(ctx, company._id, now),
      usedIn(ctx, company._id, last),
      usedIn(ctx, company._id, before),
      openRequests(ctx, company._id),
      packBatches(ctx, company._id, now),
      companyBillingAccount(ctx, company._id),
    ]);
    const held = batches.filter((batch) => batch.left > 0).sort((a, b) => a.endsAt - b.endsAt);
    const current = company.planId ? await ctx.db.get(company.planId) : null;
    const planChoices = plans.map((plan) => ({ planId: plan._id, name: plan.name, priceGBP: plan.priceGBP }));
    if (current && !planChoices.some((plan) => plan.planId === current._id)) planChoices.push({ planId: current._id, name: current.name, priceGBP: current.priceGBP });
    const packChoices = saved.filter((one) => one.active || one._id === pack?._id).map(packOut);
    return {
      companyName: company.name,
      planId: company.planId ?? null,
      plans: planChoices,
      packId: pack?._id ?? null,
      packs: packChoices,
      stripeManaged: billing !== null,
      leftNow,
      lastMonth: { month: last, used: usedLast },
      monthBefore: { month: before, used: usedBefore },
      monthlyPack: pack ? { priceGBP: pack.priceGBP, credits: pack.credits } : null,
      soonest: held[0] ? { left: held[0].left, endsAt: held[0].endsAt } : null,
      requests,
      batches,
    };
  },
});

/**
 * Put a company on a plan and pick its monthly pack. A company moving onto a plan loses the platform's monthly credits
 * it still holds, as the plan no longer comes with credits; one with no pack yet this month is given it now, and
 * otherwise a new pack starts on the 1st. Audited.
 */
export const saveCompanyPlanAndPack = superAdminMutation({
  args: { companyId: v.id("companies"), planId: v.union(v.id("plans"), v.null()), packId: v.union(v.id("creditPacks"), v.null()) },
  returns: v.object({ packGivenNow: v.boolean() }),
  handler: async (ctx, args) => {
    const company = await ctx.db.get(args.companyId);
    if (!company) throw appError("NOT_FOUND", "Company not found");
    const now = Date.now();
    const plan = args.planId ? await ctx.db.get(args.planId) : null;
    if (args.planId && !plan) throw appError("NOT_FOUND", "Plan not found");
    const pack = args.packId ? await ctx.db.get(args.packId) : null;
    if (args.packId && !pack) throw appError("NOT_FOUND", "That pack has gone. Open the page again.");
    if (pack && !args.planId) throw appError("INVALID_INPUT", "Pick a plan first. A pack comes with a plan.");

    const planChanged = (company.planId ?? null) !== args.planId;
    if (planChanged) {
      if (await companyBillingAccount(ctx, company._id)) throw appError("CONFLICT", "Stripe manages this company's plan. It can't be changed here.");
      const previousPlan = company.planId ? await ctx.db.get(company.planId) : null;
      await ctx.db.patch(company._id, { planId: args.planId ?? undefined });
      await adjustGlobalInventoryCompanyPlan(ctx, { previousPlan, nextPlan: plan });
      if (!company.planId && args.planId) await endPlanCredits(ctx, company._id, now);
    }
    const row = await ctx.db.query("companyCreditPacks").withIndex("by_company", (q) => q.eq("companyId", company._id)).first();
    const packChanged = (row?.packId ?? null) !== args.packId;
    if (row) {
      if (packChanged) await ctx.db.patch(row._id, { packId: args.packId ?? undefined, updatedAt: now, updatedBy: ctx.userId });
    } else if (args.packId) {
      await ctx.db.insert("companyCreditPacks", { companyId: company._id, packId: args.packId, updatedAt: now, updatedBy: ctx.userId });
    }
    const packGivenNow = args.planId ? await givePackThisMonth(ctx, company._id, now) : false;
    if (packChanged) await closeRequests(ctx, company._id, "monthly", "done", ctx.userId, now);
    if (planChanged || packChanged) {
      await audit(ctx, "COMPANY_PLAN_CHANGED", "companies", {
        companyId: company._id,
        plan: { from: company.planId ?? null, to: args.planId },
        pack: { from: row?.packId ?? null, to: args.packId },
        packGivenNow,
      });
    }
    return { packGivenNow };
  },
});

/** An extra pack, on top of the monthly one, for a company on a plan. It goes on the next month's invoice. Audited. */
export const addCompanyExtraPack = superAdminMutation({
  args: { companyId: v.id("companies"), packId: v.id("creditPacks") },
  returns: v.id("creditBatches"),
  handler: async (ctx, args) => {
    const company = await ctx.db.get(args.companyId);
    if (!company) throw appError("NOT_FOUND", "Company not found");
    if (!company.planId) throw appError("INVALID_INPUT", "Put the company on a plan first.");
    const pack = await ctx.db.get(args.packId);
    if (!pack) throw appError("NOT_FOUND", "That pack has gone. Open the page again.");
    const now = Date.now();
    const batchId = await addExtraPack(ctx, company._id, pack, ctx.userId, now);
    await closeRequests(ctx, company._id, "extra", "done", ctx.userId, now);
    await audit(ctx, "CREDIT_EXTRA_PACK_ADDED", "creditBatches", { companyId: company._id, batchId, priceGBP: pack.priceGBP, credits: pack.credits });
    return batchId;
  },
});

// ---------------------------------------------------------------- Admin → Settings → Invoices

const invoiceRowShape = v.object({
  companyId: v.id("companies"),
  companyName: v.string(),
  planName: v.union(v.string(), v.null()),
  planGBP: v.number(),
  packGBP: v.number(),
  extraGBP: v.number(),
  extras: v.number(),
  totalGBP: v.number(),
  sent: v.boolean(),
});

/**
 * What goes on each company's invoice for a month: its plan and pack as they stood on the month's first day, and the
 * extra packs added the month before.
 */
export const invoicesForMonth = superAdminQuery({
  args: { month: v.optional(v.string()) },
  returns: v.object({ month: v.string(), months: v.array(v.string()), rows: v.array(invoiceRowShape) }),
  handler: async (ctx, args) => {
    const now = Date.now();
    const thisMonth = creditMonthOf(now).month;
    const month = args.month && /^\d{4}-\d{2}$/.test(args.month) ? args.month : thisMonth;
    const before = creditMonthNamed(monthBefore(month));
    const [invoices, extras] = await Promise.all([
      ctx.db.query("companyInvoices").withIndex("by_month", (q) => q.eq("month", month)).take(READ_LIMIT),
      ctx.db.query("creditBatches").withIndex("by_source_starts", (q) => q.eq("source", "extra").gte("startsAt", before.startsAt).lt("startsAt", before.endsAt)).take(READ_LIMIT),
    ]);
    type Row = { companyId: Id<"companies">; planName: string | null; planGBP: number; packGBP: number; extraGBP: number; extras: number; sent: boolean };
    const rows = new Map<string, Row>();
    for (const invoice of invoices) {
      rows.set(invoice.companyId, { companyId: invoice.companyId, planName: invoice.planName ?? null, planGBP: invoice.planGBP, packGBP: invoice.packGBP, extraGBP: 0, extras: 0, sent: invoice.sentAt !== undefined });
    }
    for (const extra of extras) {
      const row = rows.get(extra.companyId) ?? rows.set(extra.companyId, { companyId: extra.companyId, planName: null, planGBP: 0, packGBP: 0, extraGBP: 0, extras: 0, sent: false }).get(extra.companyId)!;
      row.extraGBP += extra.priceGBP ?? 0;
      row.extras += 1;
    }
    const out = [];
    for (const row of rows.values()) {
      const company = await ctx.db.get(row.companyId);
      out.push({ ...row, companyName: company?.name ?? "", totalGBP: Math.round((row.planGBP + row.packGBP + row.extraGBP) * 100) / 100 });
    }
    // The months there are invoices for, newest first, this month always among them.
    const months: string[] = [];
    for (let at = creditMonthNamed(thisMonth).startsAt, n = 0; n < 12; n += 1) {
      const named = creditMonthOf(at).month;
      months.push(named);
      at = creditMonthNamed(named).startsAt - 1;
    }
    return { month, months, rows: out.sort((a, b) => b.totalGBP - a.totalGBP || a.companyName.localeCompare(b.companyName)) };
  },
});

/** Tick or untick a company's invoice for a month as sent. */
export const setInvoiceSent = superAdminMutation({
  args: { companyId: v.id("companies"), month: v.string(), sent: v.boolean() },
  returns: v.null(),
  handler: async (ctx, args) => {
    if (!/^\d{4}-\d{2}$/.test(args.month)) throw appError("INVALID_INPUT", "That isn't a month.");
    const now = Date.now();
    const row = await ctx.db.query("companyInvoices").withIndex("by_company_month", (q) => q.eq("companyId", args.companyId).eq("month", args.month)).first();
    const sent = args.sent ? { sentAt: now, sentBy: ctx.userId } : { sentAt: undefined, sentBy: undefined };
    if (row) await ctx.db.patch(row._id, { ...sent, updatedAt: now });
    else await ctx.db.insert("companyInvoices", { companyId: args.companyId, month: args.month, planGBP: 0, packGBP: 0, packCredits: 0, ...sent, updatedAt: now });
    return null;
  },
});

// ---------------------------------------------------------------- The client's own credits

/** Usage → Credits: the company's monthly pack, the packs it can ask for, and each pack's credits. */
export const myCredits = tenantQuery({
  args: {},
  returns: v.union(v.null(), v.object({
    onPlan: v.boolean(),
    monthlyPack: v.union(v.null(), packShape),
    packs: v.array(packShape),
    leftNow: v.number(),
    nextPackAt: v.number(),
    requests: v.array(requestShape),
    batches: v.array(batchRowShape),
  })),
  handler: async (ctx) => {
    const companyId = ctx.companyId;
    if (!companyId) return null;
    const company = await ctx.db.get(companyId);
    if (!company) return null;
    const now = Date.now();
    const [{ saved }, pack, leftNow, requests, batches] = await Promise.all([
      packsToShow(ctx),
      companyPackOf(ctx, companyId),
      creditsLeftNow(ctx, companyId, now),
      openRequests(ctx, companyId),
      packBatches(ctx, companyId, now),
    ]);
    return {
      onPlan: Boolean(company.planId),
      monthlyPack: pack ? packOut(pack) : null,
      packs: saved.filter((one) => one.active).map(packOut),
      leftNow,
      nextPackAt: nextFirst(now),
      requests,
      batches,
    };
  },
});

/**
 * A client asks for a different monthly pack, from the next 1st, or for an extra pack. A newer ask of the same kind
 * replaces an older one still open. Every super admin is told in the bell.
 */
export const askForPack = tenantMutation({
  args: { ask: creditPackAskValidator, packId: v.id("creditPacks") },
  returns: v.id("creditPackRequests"),
  handler: async (ctx, args) => {
    const companyId = ctx.companyId;
    if (!companyId) throw appError("NO_ACTIVE_COMPANY", "No active company");
    if (isOversightRole(ctx.user.role)) throw appError("UNAUTHORIZED", "Your account can read Usage, not ask for credits.");
    const company = await ctx.db.get(companyId);
    if (!company?.planId) throw appError("INVALID_INPUT", "Credit packs come with a plan. Ask us to set one up.");
    const pack = await ctx.db.get(args.packId);
    if (!pack || !pack.active) throw appError("NOT_FOUND", "That pack has gone. Open the page again.");
    const now = Date.now();
    await closeRequests(ctx, companyId, args.ask, "replaced", ctx.userId, now);
    const requestId = await ctx.db.insert("creditPackRequests", {
      companyId, userId: ctx.userId, ask: args.ask, packId: pack._id, priceGBP: pack.priceGBP, credits: pack.credits, state: "open", at: now,
    });
    const what = args.ask === "monthly" ? `the £${pack.priceGBP} monthly pack` : `an extra £${pack.priceGBP} pack`;
    const admins = await ctx.db.query("users").withIndex("by_role_lastLogin", (q) => q.eq("role", "SUPER_ADMIN")).take(50);
    for (const admin of admins) {
      await ctx.scheduler.runAfter(0, internal.notifications.notifyUserInternal, {
        userId: admin._id,
        kind: "CREDIT_PACK_ASKED",
        title: `${company.name} asked for ${what}`,
        href: `/admin/companies/${companyId}/plan`,
      });
    }
    return requestId;
  },
});

/** Settings → Billing while Stripe is off: the plan, the pack and when the next invoice comes. */
export const myBilling = tenantQuery({
  args: {},
  returns: v.union(v.null(), v.object({
    planName: v.union(v.string(), v.null()),
    planGBP: v.number(),
    monthlyPack: v.union(v.null(), v.object({ priceGBP: v.number(), credits: v.number() })),
    nextInvoiceAt: v.number(),
  })),
  handler: async (ctx) => {
    const companyId = ctx.companyId;
    if (!companyId) return null;
    const company = await ctx.db.get(companyId);
    if (!company) return null;
    const plan = company.planId ? await ctx.db.get(company.planId) : null;
    const pack = plan ? await companyPackOf(ctx, companyId) : null;
    return {
      planName: plan?.name ?? null,
      planGBP: plan?.priceGBP ?? 0,
      monthlyPack: pack ? { priceGBP: pack.priceGBP, credits: pack.credits } : null,
      nextInvoiceAt: nextFirst(Date.now()),
    };
  },
});
