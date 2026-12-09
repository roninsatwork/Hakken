import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";
import { memberValidator, teamMember } from "./insightsTeam";

/**
 * Who the Topical Authority specialist is and where its run is kept (topical-authority-agent-2026-12-06.md). The run
 * itself is `topicalAuthorityRun.ts`. What it knows comes from the global wiki (`topicalAuthorityRun.systemFor`); until
 * 8 December 2026 it read every Reading room article on the topic whole, on every call.
 */

const ROLE = "INSIGHTS_TOPICAL_AUTHORITY" as const;

/** The specialist, as the run uses it; null while it isn't made. */
export const specialistInternal = internalQuery({
  args: {},
  returns: v.union(v.null(), memberValidator),
  handler: async (ctx) => await teamMember(ctx, ROLE),
});

/** A run of the specialist's own for one group's What to do (`topicAdviceRun.adviseStep`), with its own spend limit; null while it isn't made or is switched off. */
export const startGroupRunInternal = internalMutation({
  args: { companyId: v.id("companies"), host: v.string(), group: v.string() },
  returns: v.union(v.null(), v.id("agentRuns")),
  handler: async (ctx, args) => {
    const agent = await ctx.db.query("agents").withIndex("by_system_key", (q) => q.eq("systemKey", ROLE)).first();
    if (!agent || agent.isActive === false) return null;
    const now = Date.now();
    return await ctx.db.insert("agentRuns", {
      agentId: agent._id,
      triggerType: "EVENT",
      objective: `Write what to do in ${args.group} for ${args.host} against its tracked websites, from this month's figures.`,
      title: `Topical Authority: What to do for ${args.host}, ${args.group}`,
      status: "RUNNING",
      companyId: args.companyId,
      startedAt: now,
      updatedAt: now,
    });
  },
});
