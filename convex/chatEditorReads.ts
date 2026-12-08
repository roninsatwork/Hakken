import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";
import { memberValidator, teamMember } from "./insightsTeam";
import { INSIGHTS_ROLES } from "./utils/agentRoles";

/**
 * What the Editor reads to check a chat answer, and where it puts one right
 * (ask-hakken-one-team-plan-2026-12-08.md, steps 3 and 4; the action is `chatEditor.ts`).
 */

/** Most of a run's reads, and most of a conversation's earlier messages, read for their figures. */
const MOST_READS = 60;
const MOST_EARLIER = 20;

/**
 * An answer and everything its figures may come from: what the run's tools read (every read that worked), the page the
 * conversation started on, and the messages before it. Null when the answer is gone or still being written.
 */
export const replyToCheck = internalQuery({
  args: { runId: v.id("agentRuns"), messageId: v.id("messages") },
  returns: v.union(v.null(), v.object({
    answer: v.string(),
    question: v.string(),
    threadId: v.id("threads"),
    companyId: v.optional(v.id("companies")),
    userId: v.optional(v.id("users")),
    agentId: v.optional(v.id("agents")),
    reads: v.array(v.string()),
    startedOn: v.optional(v.string()),
    earlier: v.array(v.string()),
  })),
  handler: async (ctx, args) => {
    const message = await ctx.db.get(args.messageId);
    const run = await ctx.db.get(args.runId);
    if (!message || message.role !== "assistant" || message.isStreaming || !run) return null;
    const thread = await ctx.db.get(message.threadId);
    if (!thread || thread.companyId !== run.companyId) return null;
    const calls = await ctx.db.query("agentToolCalls").withIndex("by_run_started", (q) => q.eq("runId", args.runId)).take(200);
    const reads = calls
      .filter((call) => call.status === "SUCCESS" && call.sideEffectLevel === "READ" && call.resultJson)
      .slice(0, MOST_READS)
      .map((call) => call.resultJson as string);
    const earlier = (await ctx.db.query("messages").withIndex("by_thread", (q) => q.eq("threadId", message.threadId).lt("createdAt", message.createdAt)).order("desc").take(MOST_EARLIER))
      .map((row) => row.content);
    return {
      answer: message.content,
      question: run.objective,
      threadId: message.threadId,
      ...(run.companyId ? { companyId: run.companyId } : {}),
      ...(thread.userId ? { userId: thread.userId } : {}),
      ...(message.agentId ? { agentId: message.agentId } : run.agentId ? { agentId: run.agentId } : {}),
      reads,
      ...(thread.startedOn ? { startedOn: JSON.stringify(thread.startedOn) } : {}),
      earlier,
    };
  },
});

/**
 * An answer put right by the Editor (A2, A5): its words replaced, and the moment it was put right kept, so the line
 * under it says a figure was corrected. Never over an answer someone changed or that is being written again.
 */
export const putRight = internalMutation({
  args: { messageId: v.id("messages"), was: v.string(), content: v.string(), correction: v.union(v.literal("FIGURE"), v.literal("WORDS")) },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const message = await ctx.db.get(args.messageId);
    if (!message || message.isStreaming || message.content !== args.was) return false;
    await ctx.db.patch(args.messageId, { content: args.content, correctedAt: Date.now(), correction: args.correction });
    return true;
  },
});

/** Who on the team answered, by role, kept on the answer (step 5): "INSIGHTS_SEARCH". */
export const markAnsweredBy = internalMutation({
  args: { messageId: v.id("messages"), answeredBy: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    if (await ctx.db.get(args.messageId)) await ctx.db.patch(args.messageId, { answeredBy: args.answeredBy });
    return null;
  },
});

/** The Insights team's specialist for a chat question, as `teamRoleFor` named it: null while it isn't made. */
export const chatSpecialist = internalQuery({
  args: { role: v.string() },
  returns: v.union(v.null(), memberValidator),
  handler: async (ctx, args) => {
    const role = INSIGHTS_ROLES.find((known) => known === args.role);
    return role ? await teamMember(ctx, role) : null;
  },
});

/** The question a chat answer is for: the conversation's newest message from the person. Null with none. */
export const latestQuestion = internalQuery({
  args: { threadId: v.id("threads") },
  returns: v.union(v.null(), v.string()),
  handler: async (ctx, args) => {
    const recent = await ctx.db.query("messages").withIndex("by_thread", (q) => q.eq("threadId", args.threadId)).order("desc").take(MOST_EARLIER);
    return recent.find((message) => message.role === "user")?.content ?? null;
  },
});
