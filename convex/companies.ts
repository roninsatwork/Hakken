import { companyBillingAccount } from "./billingPolicy";
import { v } from "convex/values";
import { paginationOptsValidator } from "convex/server";
import { internalQuery, internalMutation } from "./_generated/server";
import { internal } from "./_generated/api";
import { effectiveModulesFor, superAdminMutation, superAdminQuery, tenantQuery } from "./tenantFunctions";
import {
  buildCompanyProfilePatch,
  buildCompanyRecord,
  buildCompanyPromptAuditMetadata,
  buildCreateCompanyAuditMetadata,
  buildDeleteCompanyAuditMetadata,
  buildUpdateCompanyAuditMetadata,
  shouldContinueCompanyPurge,
  withCompanyUserCount,
} from "./companyService";
import {
  adjustGlobalInventoryCompanyPlan,
  incrementGlobalInventoryTotals,
} from "./utils/inventoryRollupService";
import { normalizeEnabledModules } from "./utils/companyModules";
import { companyFeaturesOff, writeFeaturesOff } from "./utils/featureSwitchReads";
import { appError } from "./utils/appError";
import * as companyShapes from "./utils/companyShapes";
import { collectionTimetable } from "./seoScheduleService";
import { companyCollectionState } from "./seoCollectionDue";
import { rowShape } from "./utils/rowShape";
import { holdOwnWebsite } from "./websites";
import type { Doc } from "./_generated/dataModel";

const COMPANY_INVENTORY_USER_COUNT_LIMIT = 100;
const COMPANY_OPTIONS_DEFAULT_LIMIT = 100;
const COMPANY_OPTIONS_MAX_LIMIT = 200;

export const getCompanies = superAdminQuery({
  args: { mode: v.optional(v.literal("directoryOptions")) },
  returns: companyShapes.companyListShape,
  handler: async (ctx, args) => {
    const companies = await ctx.db.query("companies").order("desc").take(10000);

    if (args.mode === "directoryOptions") {
      return companies.map((company) => ({
        _id: company._id,
        name: company.name,
      }));
    }
    
    // Attach basic stats dynamically
    const enrichedCompanies = await Promise.all(
      companies.map(async (company) => {
        const users = await ctx.db
          .query("users")
          .withIndex("by_company", (q) => q.eq("companyId", company._id))
          .take(10000);
          
        return withCompanyUserCount(company, users.length);
      })
    );

    return enrichedCompanies;
  },
});

export const getPaginatedCompanies = superAdminQuery({
  args: {
    paginationOpts: paginationOptsValidator,
    searchTerm: v.optional(v.string()),
  },
  returns: companyShapes.companyPageShape,
  handler: async (ctx, args) => {
    const searchTerm = args.searchTerm?.trim();
    const companiesPage = searchTerm
      ? await ctx.db
        .query("companies")
        .withSearchIndex("search_name", (q) => q.search("name", searchTerm))
        .paginate(args.paginationOpts)
      : await ctx.db.query("companies").order("desc").paginate(args.paginationOpts);

    // Read once for the page: the Planner's and the Collector's own schedules
    // decide when every company's work is actually sent.
    const now = new Date();
    const timetable = await collectionTimetable(ctx);

    const page = await Promise.all(
      companiesPage.page.map(async (company) => {
        const users = await ctx.db
          .query("users")
          .withIndex("by_company", (q) => q.eq("companyId", company._id))
          .take(COMPANY_INVENTORY_USER_COUNT_LIMIT + 1);
        const { schedule, latest, next } = await companyCollectionState(ctx, company._id, timetable, now);

        return {
          ...withCompanyUserCount(company, Math.min(users.length, COMPANY_INVENTORY_USER_COUNT_LIMIT)),
          userCountIsCapped: users.length > COMPANY_INVENTORY_USER_COUNT_LIMIT,
          collection: {
            isActive: schedule?.isActive ?? false,
            intervalStr: schedule?.intervalStr ?? null,
            last: latest ? { startedAt: latest.startedAt, status: latest.status } : null,
            nextAt: next.at,
            nextWhy: next.at === null ? next.why : null,
          },
        };
      })
    );

    return {
      ...companiesPage,
      page,
    };
  },
});

export const getCompanyOptions = superAdminQuery({
  args: {
    searchTerm: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  returns: companyShapes.companyOptionListShape,
  handler: async (ctx, args) => {
    const limit = Math.min(Math.max(Math.floor(args.limit ?? COMPANY_OPTIONS_DEFAULT_LIMIT), 1), COMPANY_OPTIONS_MAX_LIMIT);
    const searchTerm = args.searchTerm?.trim();

    const companies = searchTerm
      ? await ctx.db
        .query("companies")
        .withSearchIndex("search_name", (q) => q.search("name", searchTerm))
        .take(limit)
      : await ctx.db
        .query("companies")
        .withIndex("by_name")
        .take(limit);

    return companies.map((company) => ({
      _id: company._id,
      name: company.name,
    }));
  },
});

export const getCompanyById = superAdminQuery({
  args: { id: v.id("companies") },
  returns: v.union(rowShape.companies, v.null()),
  handler: async (ctx, args) => {
    return await ctx.db.get(args.id);
  },
});

/**
 * The optional modules switched on for the caller's own workspace.
 *
 * Every authenticated user may ask this — it is what the navigation is built
 * from, and it discloses nothing beyond the workspace the caller is already
 * in. A super admin impersonating a company sees that company's modules,
 * which is the point: impersonation exists so support can see what the
 * customer sees.
 *
 * The workspace name comes back with it because the section is labelled with
 * the workspace's own name rather than a hardcoded one.
 */
export const getMyWorkspaceModules = tenantQuery({
  args: {},
  returns: companyShapes.workspaceModulesShape,
  handler: async (ctx) => {
    if (!ctx.companyId) return { companyName: null, enabledModules: [] as string[] };

    const company = await ctx.db.get(ctx.companyId);
    if (!company) return { companyName: null, enabledModules: [] as string[] };

    return {
      companyName: company.name,
      // The effective set — the company's own list plus its plan's grants,
      // laundered of dropped keys. The sidebar, the section gates and the
      // server checks all read this one answer.
      enabledModules: await effectiveModulesFor(ctx, company),
    };
  },
});

/**
 * What a company's plan switches on, for the modules card.
 *
 * The card's checkboxes edit the company's own list — the override. Without
 * this beside them, unticking a box the plan covers reads as withholding, and
 * it withholds nothing: the plan still grants it. The card says so instead.
 */
export const getPlanGrantsForCompany = superAdminQuery({
  args: { id: v.id("companies") },
  returns: companyShapes.planGrantsShape,
  handler: async (ctx, args) => {
    const company = await ctx.db.get(args.id);
    if (!company?.planId) return null;

    const plan = await ctx.db.get(company.planId);
    if (!plan) return null;

    const granted = normalizeEnabledModules(plan.grantedModules);
    return granted.length === 0 ? null : { planName: plan.name, grantedModules: granted };
  },
});

export const getCompanyByIdInternal = internalQuery({
  args: { id: v.id("companies") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.id);
  },
});

export const createCompany = superAdminMutation({
  args: {
    name: v.string(),
    systemPrompt: v.optional(v.string()),
    enabledModules: v.optional(v.array(v.string())),
    /**
     * The company's own website, held as it is created: Add company asks for
     * it (docs/plans/active/add-company-page-plan.md, AC2). One mutation, so an
     * address that is not a website leaves no company behind.
     */
    websiteUrl: v.optional(v.string()),
  },
  returns: v.id("companies"),
  handler: async (ctx, args) => {
    const { userId: adminId } = ctx;

    const now = Date.now();
    const newCompanyId = await ctx.db.insert("companies", buildCompanyRecord({
      name: args.name,
      systemPrompt: args.systemPrompt,
      enabledModules: args.enabledModules,
    }, now));
    await incrementGlobalInventoryTotals(ctx, { companiesDelta: 1 });

    await ctx.db.insert("auditLogs", {
      actorId: adminId,
      actionType: "CREATE_COMPANY",
      entityId: newCompanyId,
      entityType: "companies",
      metadata: buildCreateCompanyAuditMetadata(args.name),
      timestamp: now
    });

    if (args.websiteUrl !== undefined) {
      await holdOwnWebsite(ctx, { companyId: newCompanyId, url: args.websiteUrl, actorId: adminId, now });
    }

    return newCompanyId;
  },
});

export const updateCompany = superAdminMutation({
  args: {
    id: v.id("companies"),
    name: v.string(),
    systemPrompt: v.optional(v.string()),
    enabledModules: v.optional(v.array(v.string())),
  },
  returns: v.id("companies"),
  handler: async (ctx, args) => {
    const { userId: adminId } = ctx;

    const previous = await ctx.db.get(args.id);
    const now = Date.now();
    // An omitted `enabledModules` leaves the current selection alone. Callers
    // that do not know about modules — older clients, other admin screens —
    // must not silently switch a workspace's section off.
    await ctx.db.patch(args.id, {
      name: args.name,
      systemPrompt: args.systemPrompt,
      ...(args.enabledModules !== undefined && {
        enabledModules: normalizeEnabledModules(args.enabledModules),
      }),
    });

    await ctx.db.insert("auditLogs", {
      actorId: adminId,
      actionType: "UPDATE_COMPANY",
      entityId: args.id,
      entityType: "companies",
      metadata: buildUpdateCompanyAuditMetadata({ previousName: previous?.name, newName: args.name }),
      timestamp: now
    });

    return args.id;
  },
});

/**
 * Switch optional modules on or off for one workspace.
 *
 * Separate from `updateCompany` because the company overview screen has no
 * business resending the name, tagline and system prompt in order to tick a
 * checkbox — doing so makes a module change capable of overwriting a profile
 * edit made in another tab.
 *
 * Audited: switching a module on gives a workspace a section it could not
 * previously see, which is the kind of change someone should be able to trace.
 */
export const setCompanyModules = superAdminMutation({
  args: {
    id: v.id("companies"),
    enabledModules: v.array(v.string()),
    /**
     * The menu features switched off for this company alone
     * (features-switches-plan-2026-11-21.md). Left out, they stay as they are,
     * so a caller that only knows the old four changes nothing else.
     */
    featuresOff: v.optional(v.array(v.string())),
  },
  returns: v.array(v.string()),
  handler: async (ctx, args) => {
    const { userId: adminId } = ctx;

    const company = await ctx.db.get(args.id);
    if (!company) throw appError("NOT_FOUND", "Company not found");

    const previous = normalizeEnabledModules(company.enabledModules);
    const next = normalizeEnabledModules(args.enabledModules);
    const previousOff = await companyFeaturesOff(ctx, args.id);
    const nextOff = args.featuresOff === undefined ? previousOff : await writeFeaturesOff(ctx, args.id, args.featuresOff);

    await ctx.db.patch(args.id, { enabledModules: next });

    await ctx.db.insert("auditLogs", {
      actorId: adminId,
      actionType: "UPDATE_COMPANY_MODULES",
      entityId: args.id,
      entityType: "companies",
      companyId: args.id,
      metadata: JSON.stringify({
        previousModules: previous,
        newModules: next,
        previousFeaturesOff: previousOff,
        newFeaturesOff: nextOff,
      }),
      timestamp: Date.now(),
    });

    return next;
  },
});

export const deleteCompany = superAdminMutation({
  args: { id: v.id("companies") },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const { userId: adminId } = ctx;
    if (await companyBillingAccount(ctx, args.id)) {
      throw appError("CONFLICT", "This company has Stripe billing history. Reconcile and archive its billing before deleting it.");
    }

    const company = await ctx.db.get(args.id);
    const now = Date.now();
    const previousPlan = company?.planId ? await ctx.db.get(company.planId) : null;

    await ctx.scheduler.runAfter(0, internal.companies.purgeCompanyEntitiesInternal, { companyId: args.id });
    // Scheduled here rather than inside the purge above, which reschedules
    // itself while users and invites remain — a sweep started from there would
    // be started once per batch.
    // The company's websites and the competitors tracked against them go with
    // it; the `websites` rows do not. A host this company held may still be
    // watched by others, and even if not, its data was paid for.
    await ctx.scheduler.runAfter(0, internal.websitePurge.purgeCompanyWebsitesInternal, { companyId: args.id });

    // Its Auto Setup row, one a company, goes with it (auto-setup-plan.md); its runs stay in Agents' history.
    for (const row of await ctx.db.query("autoSetupRuns").withIndex("by_company", (q) => q.eq("companyId", args.id)).take(5)) {
      await ctx.db.delete(row._id);
    }
    // And its own Features switches (features-switches-plan-2026-11-21.md).
    await writeFeaturesOff(ctx, args.id, []);

    // Erase the company entity representation globally
    await ctx.db.delete(args.id);
    if (company) {
      await adjustGlobalInventoryCompanyPlan(ctx, { previousPlan, companiesDelta: -1 });
    }

    await ctx.db.insert("auditLogs", {
      actorId: adminId,
      actionType: "DELETE_COMPANY",
      entityId: args.id,
      entityType: "companies",
      metadata: buildDeleteCompanyAuditMetadata(company?.name),
      timestamp: now
    });

    return true;
  },
});

export const updateCompanyPrompt = superAdminMutation({
  args: { id: v.id("companies"), systemPrompt: v.string() },
  returns: v.id("companies"),
  handler: async (ctx, args) => {
    const { userId } = ctx;

    const now = Date.now();
    await ctx.db.patch(args.id, { systemPrompt: args.systemPrompt });
    await ctx.db.insert("auditLogs", {
      actorId: userId,
      actionType: "UPDATE_COMPANY_PROMPT",
      companyId: args.id,
      entityId: args.id,
      entityType: "companies",
      metadata: buildCompanyPromptAuditMetadata(args.systemPrompt),
      timestamp: now,
    });

    return args.id;
  },
});

export const updateCompanyDescription = superAdminMutation({
  args: { id: v.id("companies"), description: v.string() },
  returns: v.id("companies"),
  handler: async (ctx, args) => {
    await ctx.db.patch(args.id, { description: args.description });
    return args.id;
  },
});

/**
 * Auto Setup's notes on the company's description and About, less any box
 * whose words have just changed (auto-setup-plan.md, AS5).
 */
export function companyNotesAfterChange(
  previous: Pick<Doc<"companies">, "description" | "overview" | "hakkenWrote"> | null,
  next: { description?: string; overview?: string },
): Doc<"companies">["hakkenWrote"] {
  const notes = { ...(previous?.hakkenWrote ?? {}) };
  if ("description" in next && (next.description ?? "") !== (previous?.description ?? "")) delete notes.description;
  if ("overview" in next && (next.overview ?? "") !== (previous?.overview ?? "")) delete notes.overview;
  return Object.keys(notes).length > 0 ? notes : undefined;
}

export const updateCompanyProfile = superAdminMutation({
  args: { 
    id: v.id("companies"), 
    name: v.string(), 
    description: v.optional(v.string()), 
    overview: v.optional(v.string()) 
  },
  returns: v.id("companies"),
  handler: async (ctx, args) => {
    const { userId: adminId } = ctx;

    const previous = await ctx.db.get(args.id);
    const now = Date.now();
    await ctx.db.patch(args.id, {
      ...buildCompanyProfilePatch({
        name: args.name,
        description: args.description,
        overview: args.overview,
      }),
      // A box a person changes is theirs: Auto Setup's note under it goes (auto-setup-plan.md, AS5).
      hakkenWrote: companyNotesAfterChange(previous, { description: args.description, overview: args.overview }),
    });

    await ctx.db.insert("auditLogs", {
      actorId: adminId,
      actionType: "UPDATE_COMPANY_PROFILE",
      entityId: args.id,
      entityType: "companies",
      metadata: buildUpdateCompanyAuditMetadata({ previousName: previous?.name, newName: args.name }),
      timestamp: now
    });

    return args.id;
  },
});

export const assignPlanToCompany = superAdminMutation({
  args: { id: v.id("companies"), planId: v.optional(v.id("plans")) },
  returns: v.id("companies"),
  handler: async (ctx, args) => {
    if (await companyBillingAccount(ctx, args.id)) {
      throw appError("CONFLICT", "Stripe manages this company plan. Manual plan assignment is unavailable.");
    }
    const company = await ctx.db.get(args.id);
    if (!company) throw appError("NOT_FOUND", "Company not found");

    const previousPlan = company.planId ? await ctx.db.get(company.planId) : null;
    const nextPlan = args.planId ? await ctx.db.get(args.planId) : null;
    if (args.planId && !nextPlan) throw appError("NOT_FOUND", "Plan not found");

    await ctx.db.patch(args.id, { planId: args.planId });
    await adjustGlobalInventoryCompanyPlan(ctx, { previousPlan, nextPlan });
    return args.id;
  },
});

export const purgeCompanyEntitiesInternal = internalMutation({
  args: { companyId: v.id("companies") },
  handler: async (ctx, args) => {
    const users = await ctx.db
      .query("users")
      .withIndex("by_company", (q) => q.eq("companyId", args.companyId))
      .take(100);
      
    for (const user of users) {
       await ctx.scheduler.runAfter(0, internal.users.purgeUserEntitiesInternal, { userId: user._id });
       await ctx.db.delete(user._id);
       await incrementGlobalInventoryTotals(ctx, { usersDelta: -1 });
    }

    const invites = await ctx.db
      .query("invitations")
      .withIndex("by_company_status", (q) => q.eq("companyId", args.companyId))
      .take(100);
      
    for (const invite of invites) {
      await ctx.db.delete(invite._id);
    }

    if (shouldContinueCompanyPurge({ userBatchSize: users.length, inviteBatchSize: invites.length })) {
       await ctx.scheduler.runAfter(0, internal.companies.purgeCompanyEntitiesInternal, { companyId: args.companyId });
    }
  }
});
