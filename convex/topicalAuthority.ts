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

/** A run of the specialist's own for one topic's advice; null while it isn't made or is switched off. */
export const startTopicRunInternal = internalMutation({
  /**
   * `briefs`: the run writes a topic's brief, when someone opens it. `part`: one part of the monthly topic build,
   * "GROUP" for a group's What to do (`topicAdviceRun.adviseStep`), each a run of its own with its own spend limit. The
   * other parts named a run of a build made before 9 December 2026, when topics had subtopics and advice of their own.
   */
  args: { companyId: v.id("companies"), host: v.string(), topic: v.string(), briefs: v.optional(v.boolean()), part: v.optional(v.union(v.literal("GROUP"), v.literal("MAP"), v.literal("ADVICE"), v.literal("PLAIN"))) },
  returns: v.union(v.null(), v.id("agentRuns")),
  handler: async (ctx, args) => {
    const agent = await ctx.db.query("agents").withIndex("by_system_key", (q) => q.eq("systemKey", ROLE)).first();
    if (!agent || agent.isActive === false) return null;
    const now = Date.now();
    return await ctx.db.insert("agentRuns", {
      agentId: agent._id,
      triggerType: "EVENT",
      objective: args.briefs
        ? `Write the brief for ${args.topic}'s page on ${args.host}, step by step.`
        : args.part === "GROUP"
          ? `Write what to do in ${args.topic} for ${args.host} against its tracked websites, from this month's figures.`
          : `Write what to do on ${args.topic} for ${args.host} against its tracked websites.`,
      title: `Topical Authority: ${args.briefs ? "page brief" : args.part === "GROUP" ? "What to do" : "advice"} for ${args.host}, ${args.topic}`,
      status: "RUNNING",
      companyId: args.companyId,
      startedAt: now,
      updatedAt: now,
    });
  },
});
