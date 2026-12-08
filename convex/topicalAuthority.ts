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
   * `briefs`: the run writes each page's brief from a finished advice run. `part`: one part of the monthly topic build
   * (`topicMapRun.mapStep`, `topicAdviceRun`), the map or the advice from it, each a run of its own with its own spend limit.
   */
  args: { companyId: v.id("companies"), host: v.string(), topic: v.string(), briefs: v.optional(v.boolean()), part: v.optional(v.union(v.literal("MAP"), v.literal("ADVICE"), v.literal("PLAIN"))) },
  returns: v.union(v.null(), v.id("agentRuns")),
  handler: async (ctx, args) => {
    const agent = await ctx.db.query("agents").withIndex("by_system_key", (q) => q.eq("systemKey", ROLE)).first();
    if (!agent || agent.isActive === false) return null;
    const now = Date.now();
    return await ctx.db.insert("agentRuns", {
      agentId: agent._id,
      triggerType: "EVENT",
      objective: args.briefs
        ? `Write the brief for each page of ${args.topic} on ${args.host}, step by step, from its advice.`
        : args.part === "MAP"
          ? `Map ${args.topic} for ${args.host} into subtopics and pages, for this month's Topics.`
          : args.part === "ADVICE"
            ? `Write what to do on ${args.topic} for ${args.host} against its tracked websites, from this month's map.`
            : args.part === "PLAIN"
              ? `Write the lines of ${args.topic}'s advice and briefs for ${args.host} that read above age 12 again, in plainer words.`
              : `Map ${args.topic} for ${args.host} into subtopics and pages, and write what to do against its tracked websites.`,
      title: `Topical Authority: ${args.briefs ? "page briefs" : args.part === "MAP" ? "map" : args.part === "ADVICE" ? "advice" : args.part === "PLAIN" ? "plainer words" : args.topic} for ${args.host}${args.briefs || args.part ? `, ${args.topic}` : ""}`,
      status: "RUNNING",
      companyId: args.companyId,
      startedAt: now,
      updatedAt: now,
    });
  },
});
