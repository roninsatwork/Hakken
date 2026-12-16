"use node";

import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction } from "./_generated/server";
import { generateTextWithResolvedModel } from "./aiProviderRegistry";
import { within } from "./insightsAsk";
import { generationSpend, recordModelSpend } from "./modelSpend";
import { failureSummary } from "./roleRuns";
import { judgeWords, prepareSeesJudge } from "./seesJudge";
import { CHAT_TEAM_RULES } from "./utils/chatTeam";
import { chatAnswerFaults, chatSentences, faultCount, figuresIn, unreadNumbers } from "./utils/chatEditor";
import { CHART_MARK } from "./utils/assistantCharts";
import { HAKKEN_ASSISTANT } from "./utils/hakkenAssistant";
import { DECISION_JUDGE_NAME } from "./aiModelService";

/**
 * The Editor and Jev on a chat answer, once it has streamed in (ask-hakken-one-team-plan-2026-12-08.md, step 4; A2:
 * "stream in"). The answer is on screen already. The Editor checks every number it typed against what its tools read,
 * the page it started on and what was said before; Jev reads it for a guess stated as fact and a step that fits any
 * website. With a fault, the answer is written again once, told what was wrong, and the new words replace the old with a
 * line under them saying a figure was put right (A5). An answer that read no figures took the quick path (A1) and isn't
 * checked. Every step is a line on the answer's run, with what it cost.
 */

/** The longest a rewrite may take, and the most read figures it is shown. */
const REWRITE_LIMIT_MS = 90 * 1000;
const MOST_READ_CHARS = 60_000;

const REWRITE_RULES = [
  "You are the chat's Editor. An answer to the question below has gone onto the reader's screen, and it broke the rules said after it.",
  "Write the whole answer again, putting each fault right. Keep everything else as it was, in the same words, layout and order.",
  "Give every figure exactly as it appears in what was read. Leave out a figure you can't find there, rather than work one out.",
  `Keep the line ${CHART_MARK} where it is, if the answer has it.`,
  "Reply with only the new answer, in the same Markdown, and nothing about the change.",
].join("\n");

export const checkReply = internalAction({
  args: {
    runId: v.id("agentRuns"),
    messageId: v.id("messages"),
    /** Who on the team answered, by role, or absent for an answer on the quick path. */
    role: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const reply = await ctx.runQuery(internal.chatEditorReads.replyToCheck, { runId: args.runId, messageId: args.messageId });
    // Read nothing, so on the quick path (A1): nothing to check.
    if (!reply || reply.reads.length === 0) return null;
    const line = async (heading: string, detail: string, failed = false) => {
      await ctx.runMutation(internal.roleRuns.logRunLine, { runId: args.runId, ...(reply.companyId ? { companyId: reply.companyId } : {}), heading, detail: detail.slice(0, 900), failed });
    };
    try {
      const parsed = reply.reads.map((json) => {
        try {
          return JSON.parse(json) as unknown;
        } catch {
          return json;
        }
      });
      const figures = figuresIn([parsed, reply.startedOn ?? "", reply.earlier, reply.question]);
      const faults = chatAnswerFaults(reply.answer, figures);
      // Jev reads the words, as it reads the eye's: only once a decision model is set, and passing when unreachable.
      // A light pass for an answer that only reports: Jev reads an answer that gives advice (step 5).
      const { says, steps } = chatSentences(reply.answer);
      if (reply.companyId && steps.length > 0) {
        const judgeRun = { companyId: reply.companyId, runId: args.runId };
        const prepared = await prepareSeesJudge(ctx, judgeRun);
        if (prepared.model) {
          const why = await judgeWords(ctx, judgeRun, prepared, "", says, steps, []);
          if (why) faults.push(`${DECISION_JUDGE_NAME}: ${why}`);
        }
      }
      if (faults.length === 0) {
        await line("The Editor", `Checked every figure against ${reply.reads.length} read${reply.reads.length === 1 ? "" : "s"}. Nothing to put right.`);
        return null;
      }
      await line("The Editor", `Sent back once: ${faults.join(" ")}`, true);
      const model = await ctx.runQuery(internal.aiModels.resolveModelConfigForExecution, { ...(reply.companyId ? { companyId: reply.companyId } : {}), useCase: HAKKEN_ASSISTANT.modelUseCase });
      const read = JSON.stringify(parsed).slice(0, MOST_READ_CHARS);
      const response = await within(generateTextWithResolvedModel({
        model,
        systemInstruction: `${REWRITE_RULES}\n\n${CHAT_TEAM_RULES}`,
        contents: [{ type: "text", text: JSON.stringify({ question: reply.question, answer: reply.answer, faults, whatWasRead: read, ...(reply.startedOn ? { pageItStartedOn: reply.startedOn } : {}) }) }],
        temperature: 0.1,
      }), REWRITE_LIMIT_MS);
      await recordModelSpend(ctx, {
        ...(reply.agentId ? { agentId: reply.agentId } : {}),
        threadId: reply.threadId,
        ...(reply.userId ? { userId: reply.userId } : {}),
        ...(reply.companyId ? { companyId: reply.companyId } : {}),
        actionContext: "Chat: the Editor putting an answer right",
        ...generationSpend(model, response),
      });
      let rewritten = (response.text ?? "").trim();
      if (!rewritten) {
        await line("The Editor", "The rewrite came back empty, so the first answer stands.", true);
        return null;
      }
      if (reply.answer.includes(CHART_MARK) && !rewritten.includes(CHART_MARK)) rewritten = `${rewritten}\n\n${CHART_MARK}`;
      // The rewrite is checked too, and stands only if it is better: fewer numbers no read holds and plain-words
      // faults, or, sent back by Jev alone, none.
      const still = chatAnswerFaults(rewritten, figures);
      const wasOff = faultCount(reply.answer, figures);
      const isOff = faultCount(rewritten, figures);
      if (wasOff > 0 ? isOff >= wasOff : isOff > 0) {
        await line("The Editor", `The rewrite was no better, so the first answer stands: ${still.join(" ")}`, true);
        return null;
      }
      const changed = await ctx.runMutation(internal.chatEditorReads.putRight, { messageId: args.messageId, was: reply.answer, content: rewritten, correction: unreadNumbers(reply.answer, figures).length > 0 ? "FIGURE" : "WORDS" });
      await line("The Editor", changed ? `Put right on screen${still.length ? `, though ${still.join(" ")}` : "."}` : "The answer had changed meanwhile, so it was left as it was.");
      return null;
    } catch (error) {
      // The answer is on screen already: a check that couldn't run leaves it as it is, and says so on the run.
      await line("The Editor", `Couldn't check the answer: ${failureSummary(error)}`, true);
      return null;
    }
  },
});
