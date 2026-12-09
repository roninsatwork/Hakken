import { v } from "convex/values";
import { stripLegacySharedLearningNotes } from "./utils/agentPromptScope";
import { internalMutation, internalQuery, type MutationCtx, type QueryCtx } from "./_generated/server";
import { INSIGHTS_LEAD_ROLE, INSIGHTS_ROLES, type InsightsRole } from "./utils/agentRoles";
import { EARLIER_DESCRIPTIONS, LEAD_LIMIT_USD, SEO_REPORT_LIMIT_USD, TEAM_AGENTS, TOPICAL_LIMIT_USD } from "./utils/insightTeam";
import { superAdminQuery } from "./tenantFunctions";
import { EARLIER_BRIEFS, EARLIER_JOBS, INSIGHT_BRIEFS, fixedRulesFor } from "./utils/insightBriefs";

/**
 * The Insights team's agents (docs/plans/active/insights-analyst-plan.md §6). The section itself was taken out on
 * 4 December 2026, to be started again (insights-removal-2026-12-04.md), with its weekly run, its findings and its
 * reports. The agents stay: their specialists write the words of What Hakken sees on every page (`seesAskActions.ts`).
 */

/** A role's agent: its model, its instructions, its limit. */
export const memberValidator = v.object({
  role: v.string(),
  agentId: v.id("agents"),
  name: v.string(),
  isActive: v.boolean(),
  requestedModelId: v.optional(v.string()),
  instructions: v.string(),
  maxCostUsd: v.optional(v.number()),
  mode: v.union(v.literal("TEST"), v.literal("LIVE")),
});

/** The team's agents, as the eye's writers use them: each role's model, its instructions and its limit. */
export const teamSetup = internalQuery({
  args: {},
  returns: v.object({ members: v.array(memberValidator) }),
  handler: async (ctx) => {
    const members: Array<typeof memberValidator.type> = [];
    for (const role of INSIGHTS_ROLES) {
      const member = await teamMember(ctx, role);
      if (member) members.push(member);
    }
    return { members };
  },
});

/** One role's agent, as the team's writers use it: its model, its instructions and its limit; null while it isn't made. */
export async function teamMember(ctx: Pick<QueryCtx, "db">, role: InsightsRole): Promise<typeof memberValidator.type | null> {
  const agent = await ctx.db.query("agents").withIndex("by_system_key", (q) => q.eq("systemKey", role)).first();
  if (!agent) return null;
  return {
    role,
    agentId: agent._id,
    name: agent.name,
    isActive: agent.isActive,
    ...(agent.modelSelectionMode === "inherit" ? {} : { requestedModelId: agent.modelId }),
    instructions: stripLegacySharedLearningNotes(agent.systemPrompt) ?? "",
    ...(agent.maxCostUsd !== undefined ? { maxCostUsd: agent.maxCostUsd } : {}),
    mode: agent.plannerMode ?? "TEST",
  };
}

/**
 * The team's agents, made once: each role missing an agent gets one. Idempotent: never changes an agent an
 * administrator has set. The Head of Strategy's schedule isn't made any more, as the weekly run went with the
 * section (insights-removal-2026-12-04.md).
 */
export const ensureTeamInternal = internalMutation({
  args: {},
  returns: v.array(v.string()),
  handler: async (ctx) => await ensureTeam(ctx),
});

/** The team's agents made where missing, and their jobs and briefs filled where blank. */
export async function ensureTeam(ctx: MutationCtx): Promise<string[]> {
  const now = Date.now();
  const made: string[] = [];
  for (const role of INSIGHTS_ROLES) {
    const existing = await ctx.db.query("agents").withIndex("by_system_key", (q) => q.eq("systemKey", role)).first();
    if (existing) {
      // Its Instructions page filled with Hakken's own job and brief where blank, so they can be read and refined (12 Oct 2026);
      // never over what an administrator wrote.
      const fill = {
        ...((!existing.systemPrompt?.trim() || EARLIER_BRIEFS[role]?.includes(existing.systemPrompt)) && INSIGHT_BRIEFS[role].brief && existing.systemPrompt !== INSIGHT_BRIEFS[role].brief ? { systemPrompt: INSIGHT_BRIEFS[role].brief } : {}),
        ...((!existing.standingObjective?.trim() || EARLIER_JOBS[role]?.includes(existing.standingObjective)) && existing.standingObjective !== INSIGHT_BRIEFS[role].job ? { standingObjective: INSIGHT_BRIEFS[role].job } : {}),
        // A description Hakken wrote and has since reworded, never one an administrator wrote.
        ...(existing.description && EARLIER_DESCRIPTIONS[role]?.includes(existing.description) ? { description: TEAM_AGENTS[role].description } : {}),
      };
      if (Object.keys(fill).length > 0) {
        await ctx.db.patch(existing._id, { ...fill, updatedAt: now });
        made.push(`${existing.name}: its job and brief filled in`);
      }
      continue;
    }
    // A specialist joining a team already running takes the Conversion specialist's model, as an administrator set it:
    // the eye's writers run on the strongest model (what-hakken-sees-guide.md), and a new one should not start weaker.
    // The Topical Authority specialist sets strategy, so it takes the Head of Strategy's (Anthony, 2026-11-21: "hydrogen
    // is the cheaper work horse and neon is the thinker").
    const peerRole = role === "INSIGHTS_TOPICAL_AUTHORITY" ? INSIGHTS_LEAD_ROLE : "INSIGHTS_CONVERSION";
    const peer = role !== peerRole ? await ctx.db.query("agents").withIndex("by_system_key", (q) => q.eq("systemKey", peerRole)).first() : null;
    const model = peer && peer.modelSelectionMode !== "inherit" ? { modelId: peer.modelId, ...(peer.modelSelectionMode ? { modelSelectionMode: peer.modelSelectionMode } : {}) } : { modelId: "agent (resolved at run time)", modelSelectionMode: "inherit" as const };
    await ctx.db.insert("agents", {
      name: TEAM_AGENTS[role].name,
      description: TEAM_AGENTS[role].description,
      ...(INSIGHT_BRIEFS[role].brief ? { systemPrompt: INSIGHT_BRIEFS[role].brief } : {}),
      standingObjective: INSIGHT_BRIEFS[role].job,
      systemKey: role,
      ...model,
      thinkingMode: false,
      isActive: true,
      isGlobal: true,
      ...(role === INSIGHTS_LEAD_ROLE ? { maxCostUsd: LEAD_LIMIT_USD, plannerMode: "TEST" as const } : {}),
      ...(role === "INSIGHTS_TOPICAL_AUTHORITY" ? { maxCostUsd: TOPICAL_LIMIT_USD } : {}),
      ...(role === "INSIGHTS_SEO_REPORT" ? { maxCostUsd: SEO_REPORT_LIMIT_USD } : {}),
      createdAt: now,
      updatedAt: now,
    });
    made.push(TEAM_AGENTS[role].name);
  }
  return made;
}

/** The week a run belongs to: its Monday, UTC. */
export function weekOf(now: number): string {
  const date = new Date(now);
  const day = (date.getUTCDay() + 6) % 7;
  date.setUTCDate(date.getUTCDate() - day);
  return date.toISOString().slice(0, 10);
}

export type TeamMember = typeof memberValidator.type;

/**
 * What Hakken always adds to an Insights agent's brief, for its Instructions
 * page to show read-only (12 Oct 2026): the ground rules that keep every
 * figure true and the shape of each answer the run reads. Null for any other
 * agent.
 */
export const insightFixedRules = superAdminQuery({
  args: { agentId: v.id("agents") },
  returns: v.union(v.null(), v.array(v.object({ part: v.string(), text: v.string() }))),
  handler: async (ctx, args) => {
    const agent = await ctx.db.get(args.agentId);
    const role = INSIGHTS_ROLES.find((known) => known === agent?.systemKey);
    return role ? fixedRulesFor(role) : null;
  },
});
