"use node";

import type { ActionCtx } from "./_generated/server";
import { toolOfferedWith } from "./utils/assistantToolFeatures";
import type { AgentProviderAdapter, AgentToolDeclaration } from "./agentProviderTypes";
import { getAgentProviderAdapter } from "./agentProviderRegistry";
import { isToolVisibleToCompany } from "./mcpToolPolicy";
import type { Content, FunctionDeclaration, Tool } from "./utils/providerContentTypes";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";

import {
  buildProviderToolDeclaration,
  normalizeAiRuntimeError,
  type ToolAccessRole,
  type ToolSideEffectLevel,
} from "./aiToolExecutionService";
import { buildAgentSystemInstruction, shouldInjectPersonalNote } from "./aiPromptAssembly";
import { gatherInstructions } from "./assistantKnowledge";
import { HAKKEN_ASSISTANT, type AgentReasoningEffortLevel } from "./utils/hakkenAssistant";
import {
  finishAssistantReply,
  type ModelTurnStream,
} from "./modelTurnService";

import {
  isCheckpointStorable,
  trimConversationForCheckpoint,
} from "./agentRunContinuationService";
import {
  isModelCostMeasurable,
  resolveAgentObjectiveLimits,
  buildToolInteractionTurns,
} from "./agentRuntimeService";
import { getErrorMessage } from "./utils/lang";
import { appError } from "./utils/appError";
import { chatTeamSection, teamRoleFor } from "./utils/chatTeam";
import { briefFor } from "./utils/insightBriefs";
import {
  getToolConfirmationRequired,
  parseToolArguments,
  parseToolResult,
} from "./agentRuntimeTurnService";

/**
 * Everything around one objective run that is not the run itself.
 *
 * Setting a run up, settling a batch of parallel tool calls once every
 * approval in it has been answered, and closing a run out when it fails. All
 * three are called from `agentRuntime.ts` as well as from the loop, all three
 * are separable, and keeping them beside a nine-hundred-line loop function
 * only made that function harder to find. Registers no Convex functions.
 */

type RuntimeToolMetadata = {
    toolId: Id<"aiTools">;
    requiredRole: ToolAccessRole;
    handlerMapping: string;
    inputSchema?: string;
    sideEffectLevel: ToolSideEffectLevel;
    confirmationRequired: boolean;
    /**
     * Whether this tool lives on a server the workspace connected.
     *
     * Carried so the person asked to approve a call is told it leaves the
     * platform, and so autonomy cannot wave through a third party's write.
     */
    fromConnectedServer?: boolean;
};

type BatchSettlement = {
    settled: boolean;
    stepIndex: number;
    batchCalls: Array<{ name: string; argumentsJson: string; resultJson?: string; thoughtSignature?: string; callId?: string }>;
};

export async function settleBatchAndContinue(ctx: ActionCtx, args: {
    approvalId: Id<"agentRunApprovals">;
    runId: Id<"agentRuns">;
    settlement: BatchSettlement;
    status: "SUCCESS" | "FAILED";
    finalOutput: string;
    error?: string;
}) {
    if (!args.settlement.settled) return;

    // Put the whole turn into the conversation the model is having, then let the
    // loop carry on. Without this the agent asked permission, watched the tool
    // run, and never found out what it returned.
    const checkpoint = await ctx.runQuery(internal.agentRunCheckpoints.getCheckpointInternal, {
        runId: args.runId,
    });

    if (checkpoint?.status === "AWAITING_APPROVAL" && checkpoint.threadId) {
        let transcript: Content[] | undefined;
        try {
            const parsed = JSON.parse(checkpoint.transcriptJson) as unknown;
            if (Array.isArray(parsed) && parsed.length > 0) transcript = parsed as Content[];
        } catch {
            transcript = undefined;
        }

        if (transcript) {
            // One model turn declaring every call of that turn, one function turn
            // answering all of them, in the order the model asked. Built from the
            // tool call rows rather than from this one approval, because the calls
            // that ran without needing approval have been waiting on their rows
            // since the run parked.
            const batchTurns = buildToolInteractionTurns(args.settlement.batchCalls.map((call) => ({
                name: call.name,
                args: parseToolArguments(call.argumentsJson),
                responsePayload: parseToolResult(call.resultJson),
                thoughtSignature: call.thoughtSignature,
                callId: call.callId,
            })));
            transcript.push(...batchTurns as Content[]);

            const { serialized } = trimConversationForCheckpoint(transcript);
            if (isCheckpointStorable(serialized)) {
                const resumed = await ctx.runMutation(internal.agentRunApprovals.continueRunAfterApprovalInternal, {
                    approvalId: args.approvalId,
                    transcriptJson: serialized,
                    stepIndex: args.settlement.stepIndex,
                });
                if (resumed) return;
            }
        }
    }

    // No transcript to resume into — a triggered run with no chat thread, or a
    // conversation too large to have been checkpointed. Conclude the run and
    // report the outcome rather than leaving it open.
    const completion = await ctx.runMutation(internal.agentRunApprovals.completeApprovalResumeInternal, {
        approvalId: args.approvalId,
        status: args.status,
        finalOutput: args.finalOutput,
        error: args.error,
    });

    if (completion.threadId) {
        await ctx.runMutation(internal.chat.saveAssistantMessage, {
            threadId: completion.threadId,
            content: completion.finalOutput,
        });
    }
}

/**
 * A stored tool call's arguments, as the provider expects them.
 *
 * Anything that is not a JSON object degrades to `{}` rather than failing the
 * resume: a call whose arguments cannot be read still has to be answered, or the
 * model is left with a request and no response.
 */

/**
 * Counters that must survive a handover between action segments.
 *
 * Every budget is enforced against the whole run, not against the segment that
 * happens to be executing, so these are carried in the checkpoint rather than
 * being recomputed. A run that resets its tool count on resumption would have no
 * effective tool limit at all.
 */
export type ObjectiveLoopState = {
  stepIndex: number;
  loopIndex: number;
  toolCallCount: number;
  inTokens: number;
  outTokens: number;
  /** The share of `inTokens` the provider served from cache, priced separately. */
  cachedInTokens: number;
  segmentCount: number;
  /**
   * How many leading turns form the prompt prefix that never changes for the
   * rest of the run. Zero disables caching for this run, which is what a trimmed
   * transcript falls back to.
   */
  stablePrefixTurns: number;
  /** Provider-side cache object holding that prefix, once one has been created. */
  promptCacheName?: string;
};

/**
 * Rebuild everything the objective loop needs that is derived from the database.
 *
 * Deliberately excludes the transcript. Retrieval, memory lookup and document
 * parsing are expensive and non-deterministic, and their results are already
 * baked into the stored conversation — so a continuation reloads the agent's
 * configuration but never redoes its research. Repeating it would pay for the
 * same embeddings twice and could ground the second half of a run in different
 * knowledge from the first.
 */
/**
 * Who a piece of work belongs to.
 *
 * The loop used to read this off the conversation, which quietly made a
 * conversation a precondition for running an agent at all — and that is the
 * reason scheduled and manually started runs went down a separate, cut-down
 * path that could not use tools. A run needs to know the company and the
 * person; it does not need somebody to have been typing.
 */
export type RunOwner = { companyId?: Id<"companies">; userId?: Id<"users"> };

async function buildTriggeredAgentInstruction(ctx: ActionCtx, args: {
  agent: { systemPrompt?: string | null };
  runtimeSkills: Parameters<typeof buildAgentSystemInstruction>[1];
  agentAlwaysMemories: Array<{ title: string; content: string }>;
  companyId?: Id<"companies">;
}) {
  const [companyAlwaysMemories, emailBranding] = await Promise.all([
    args.companyId
      ? ctx.runQuery(internal.companyMemories.getAlwaysMemoriesInternal, { companyId: args.companyId })
      : Promise.resolve([]),
    // The deployment's configured name: an agent with no prompt of its own
    // introduces itself as this platform's agent, not the shipped default's.
    ctx.runQuery(internal.settings.getEmailBranding, {}),
  ]);
  return buildAgentSystemInstruction(
    args.agent.systemPrompt,
    args.runtimeSkills,
    [
      ...companyAlwaysMemories.map((memory) => ({ title: memory.title, content: memory.content })),
      ...args.agentAlwaysMemories,
    ],
    emailBranding.platformName
  );
}

export async function buildLoopExecutionContext(ctx: ActionCtx, args: {
  agentId: Id<"agents">;
  /** Present when the run came from a conversation. Absent for scheduled work. */
  threadId?: Id<"threads">;
  /** Required when there is no conversation to read the owner from. */
  owner?: RunOwner;
  /** The model the conversation chose (Ask Hakken's picker), or the one a resumed run started on. */
  requestedModelId?: string;
  /** The thinking the conversation chose; absent, the agent's own. */
  reasoningEffort?: AgentReasoningEffortLevel;
  /** A photo on a model that cannot see: the vision job's model answers instead (`hakkenAssistant.answerInternal`). */
  visionModel?: boolean;
}) {
  const agent = await ctx.runQuery(internal.agents.getAgentInternal, { id: args.agentId });
  if (!agent) throw appError("NOT_FOUND", "Agent not found.");
  if (!agent.isActive) throw appError("CONFLICT", "This agent is disabled and cannot run.");

  const thread = args.threadId
    ? await ctx.runQuery(internal.chat.getThreadInternal, { threadId: args.threadId })
    : null;
  if (args.threadId && !thread) throw appError("NOT_FOUND", "Thread context missing");

  const owner: RunOwner = thread
    ? { companyId: thread.companyId, userId: thread.userId }
    : args.owner ?? {};

  if (owner.companyId && !(await ctx.runQuery(internal.companies.getCompanyByIdInternal, { id: owner.companyId }))) {
    throw appError("NO_ACTIVE_COMPANY", "No active company");
  }

  if (agent.companyId !== undefined && agent.companyId !== owner.companyId) {
    throw appError("NOT_FOUND", "Agent not found.");
  }

  const runtimeSkills = await ctx.runQuery(internal.agentSkills.getRuntimeSkillsInternal, {
    agentId: args.agentId,
    companyId: owner.companyId,
  });

  // The assistant answers on the chat job's model, as typed Ask Hakken did;
  // every other agent on the agent job's, or its own.
  const isAssistant = agent.systemKey === HAKKEN_ASSISTANT.systemKey;
  const modelConfig = await ctx.runQuery(internal.aiModels.resolveModelConfigForExecution, args.visionModel
    ? { companyId: owner.companyId, useCase: "vision" }
    : {
        requestedModelId: args.requestedModelId ?? (agent.modelSelectionMode === "inherit" ? undefined : agent.modelId),
        companyId: owner.companyId,
        useCase: isAssistant ? HAKKEN_ASSISTANT.modelUseCase : "agent",
      });
  const agentTools = await ctx.runQuery(internal.agents.getAgentToolsInternal, { agentId: args.agentId });
  // A section switched off for the company isn't offered to the model (features-switches-plan-2026-11-21.md, FS9).
  const featuresOn = owner.companyId
    ? await ctx.runQuery(internal.featureSwitches.menuFeaturesForCompanyInternal, { companyId: owner.companyId })
    : null;
  const dynamicTools: FunctionDeclaration[] = [];
  const toolMetadataByName = new Map<string, RuntimeToolMetadata>();

  for (const junction of agentTools) {
    const toolDef = await ctx.runQuery(internal.aiTools.getToolInternal, { id: junction.toolId });
    if (toolDef?.isActive === false) continue;
    // Agents are global; tools are not always. A tool that arrived from a
    // company's own connected server is reached with that company's credential,
    // so a shared agent running for anyone else must not be offered it — even if
    // a binding exists. This is the boundary, and it is here rather than at the
    // binding screen because this is the last place before a model sees the tool.
    if (toolDef && !isToolVisibleToCompany(toolDef, owner.companyId)) continue;
    if (toolDef && featuresOn && !toolOfferedWith(toolDef.handlerMapping, featuresOn)) continue;
    const schemaStr = toolDef && "inputSchema" in toolDef && typeof toolDef.inputSchema === "string"
      ? toolDef.inputSchema
      : undefined;
    if (toolDef && schemaStr) {
      try {
        const declaration = buildProviderToolDeclaration({
          name: toolDef.name,
          description: toolDef.description,
          modelName: toolDef.modelName,
          handlerMapping: toolDef.handlerMapping,
          requiredRole: toolDef.requiredRole,
          inputSchema: schemaStr,
        });
        dynamicTools.push(declaration as FunctionDeclaration);
        const sideEffectLevel = (toolDef.sideEffectLevel || "READ") as ToolSideEffectLevel;
        toolMetadataByName.set(declaration.name, {
          toolId: toolDef._id,
          requiredRole: toolDef.requiredRole,
          handlerMapping: toolDef.handlerMapping,
          inputSchema: schemaStr,
          sideEffectLevel,
          confirmationRequired: getToolConfirmationRequired(
            sideEffectLevel,
            toolDef.confirmationRequired,
            agent.humanApprovalRequired,
            agent.autonomousToolExecution,
            Boolean(toolDef.mcpServerId),
          ),
          fromConnectedServer: Boolean(toolDef.mcpServerId),
        });
      } catch (error) {
        console.error("Failed to parse tool schema for:", toolDef.name, getErrorMessage(error, "Unknown Engine Exception"));
      }
    }
  }

  // The agent's own always-on memories. The company's come with the rest of
  // what the company's AI is told.
  const agentAlwaysMemories = (await ctx.runQuery(internal.agentMemories.getAlwaysMemoriesInternal, {
    agentId: args.agentId,
    companyId: owner.companyId,
  })).map((memory) => ({ title: memory.title, content: memory.content }));

  // Answering a conversation, the agent is one more door onto the same
  // assistant (assistant-foundation-plan.md, item 1): the platform's and the
  // company's prompts, the rules, the company's skills and memories and the
  // asker's own note, with the agent's own part inside them. Rebuilt the same
  // way on every segment, so a resumed run is told what it was told.
  const conversationInstructions = thread
    ? await gatherInstructions(ctx, {
        companyId: owner.companyId,
        surface: thread.widgetId ? "WIDGET" : "COMPANY_CHAT",
        ...(shouldInjectPersonalNote(thread) ? { noteFor: thread.userId } : {}),
        // The company's own people read the screens' style; a visitor on the website chat reads the company's own.
        presentation: thread.widgetId ? "WRITTEN" : "COMPANY_ANSWER",
        agent: { systemPrompt: agent.systemPrompt, skills: runtimeSkills, alwaysMemories: agentAlwaysMemories },
        ...(thread.companyWebsiteId ? { websiteHoldId: thread.companyWebsiteId } : {}),
        ...(thread.startedOn ? { startedOn: thread.startedOn } : {}),
      })
    : null;
  // Ask Hakken in the company's own chat answers a question about figures as the team's specialist for it, with
  // that specialist's brief (ask-hakken-one-team-plan-2026-12-08.md, step 4). A visitor's chat on the website, and
  // a question about using Hakken, keep today's quick path (A1).
  // The question is the conversation's newest from the person, so a resumed run keeps the same specialist.
  const question = isAssistant && thread && !thread.widgetId && args.threadId
    ? await ctx.runQuery(internal.chatEditorReads.latestQuestion, { threadId: args.threadId })
    : null;
  const specialist = question ? await chatSpecialistFor(ctx, question, thread?.startedOn?.path) : null;
  const systemInstruction = conversationInstructions
    ? (specialist
        ? `${conversationInstructions.systemInstruction}\n\n## Who is answering\n${chatTeamSection(specialist.name, briefFor(specialist.role, specialist.instructions))}`
        : conversationInstructions.systemInstruction)
    // Work nobody is waiting on in a conversation — a schedule, a workflow,
    // a webhook — is the agent's own instructions and memories, and the
    // company's always memories, which giving a company a memory has to reach.
    : await buildTriggeredAgentInstruction(ctx, {
        agent,
        runtimeSkills,
        agentAlwaysMemories,
        ...(owner.companyId ? { companyId: owner.companyId } : {}),
      });
  // Deterministic logic routing.
  const temperature = 0.1;

  // Neutral declarations: the adapter converts them to its provider's shape.
  // Kept separately from any provider config because a prompt cache must be
  // built from exactly the same declarations the request offers.
  const toolDeclarations: AgentToolDeclaration[] = dynamicTools.map((tool) => ({
    name: tool.name ?? "",
    description: tool.description ?? "",
    parametersJsonSchema: tool.parametersJsonSchema as Record<string, unknown> | undefined,
  }));
  const providerTools: Tool[] | undefined = dynamicTools.length > 0
    ? [{ functionDeclarations: dynamicTools }]
    : undefined;

  // Fails here, naming the model, rather than deep inside a provider call.
  const provider = getAgentProviderAdapter(modelConfig.providerKey);

  // One indexed lookup. This used to read the whole catalogue and build a Map
  // to find a single row, on every context build.
  // `?? undefined` because the rest of the runtime treats "no record" as
  // undefined; a query cannot return undefined, so it answers with null.
  const modelDoc = await ctx.runQuery(internal.aiModels.getModelByIdInternal, {
    modelId: modelConfig.modelId,
  }) ?? undefined;

  // Per-agent budget, clamped to the platform ceilings. When the model has no
  // pricing configured the cost ceiling can never fire, so the conservative
  // step/tool budget applies instead — those counts are then the only thing
  // bounding spend. See resolveAgentObjectiveLimits.
  const limits = resolveAgentObjectiveLimits(agent, {
    costMeasurable: isModelCostMeasurable(modelDoc),
  });

  return {
    agent, thread, owner, runtimeSkills, modelConfig, provider,
    systemInstruction, temperature, toolDeclarations, providerTools,
    toolMetadataByName, modelDoc, limits,
    /** The asker's note entries the instructions carry, for their usage stamps. */
    noteMemoryIds: (conversationInstructions?.userMemories ?? []).map((memory) => memory.memoryId),
    /** The company's always memories and skills the instructions carry, for the answer's evidence trail. */
    companyAlwaysMemories: conversationInstructions?.alwaysMemories ?? [],
    companySkillIds: (conversationInstructions?.companySkills ?? []).map((skill) => skill.skillId),
    reasoningEffort: args.reasoningEffort ?? agent.reasoningEffort,
    /** The Insights team's specialist answering, for Ask Hakken's questions about figures; null on the quick path. */
    specialist: specialist ? { role: specialist.role, name: specialist.name } : null,
  };
}

/** The specialist for a chat question, while it is made and switched on; null for the quick path. */
async function chatSpecialistFor(ctx: ActionCtx, question: string, startedOnPath: string | undefined) {
  const role = teamRoleFor(question, startedOnPath);
  if (!role) return null;
  const member = await ctx.runQuery(internal.chatEditorReads.chatSpecialist, { role });
  return member?.isActive ? { ...member, role } : null;
}

export type LoopExecutionContext = Awaited<ReturnType<typeof buildLoopExecutionContext>>;

/**
 * Close out a run that failed with an unhandled exception.
 *
 * Shared by the initial action and every continuation, because a run can die in
 * any segment and the reader must get the same treatment wherever it happened.
 */
export async function finalizeObjectiveFailure(ctx: ActionCtx, args: {
  runId: Id<"agentRuns"> | undefined;
  /** Absent for work nobody is watching, which has no message to close. */
  threadId?: Id<"threads">;
  agentId: Id<"agents">;
  objective: string;
  companyId?: Id<"companies">;
  stream: ModelTurnStream;
  promptCache?: { name?: string };
  provider?: AgentProviderAdapter;
  error: unknown;
}) {
  console.error("Agent Engine Error:", args.error);
  const errorMessage = normalizeAiRuntimeError(args.error, "Agent execution failed.").error;

  // The run is over, so the prefix it cached is storage nobody will read. The
  // cache carries a TTL, so a failure to release it expires rather than leaks.
  if (args.promptCache?.name && args.provider) {
    const name = args.promptCache.name;
    args.promptCache.name = undefined;
    await args.provider.releasePromptCache?.(name);
  }

  await ctx.runMutation(internal.agentLogs.insertAgentLogInternal, {
    agentId: args.agentId,
    threadId: args.threadId,
    interactionType: "ERROR",
    promptContent: args.objective,
    responseContent: errorMessage,
    companyId: args.companyId,
    runId: args.runId,
    outcome: "FAILED",
  });

  if (args.runId) {
    // What it spent before failing, charged once: a failed run once wrote no
    // cost row at all.
    await ctx.runMutation(internal.modelSpend.chargeEndedRunInternal, {
      runId: args.runId,
      status: "FAILED",
      actionContext: "Agent run, failed",
    });
    await ctx.runMutation(internal.agentRuns.updateRunStatusInternal, {
      runId: args.runId,
      status: "FAILED",
      error: errorMessage,
    });
    // The run is over, so its saved position is no longer something to resume
    // from. Left behind, the sweeper would keep finding it.
    await ctx.runMutation(internal.agentRunCheckpoints.clearCheckpointInternal, { runId: args.runId });
  }

  const failureMessage = "Agent Execution Offline: Encountered an unhandled exception in the function calling runtime.";

  // If text was already streaming, close that row instead of adding a second
  // message: the reader would otherwise be left with a half-written answer
  // marked as still typing, plus an error underneath it. The shared delivery
  // makes that choice, and writes nothing for work nobody is watching.
  // The partial answer stays — the reader already saw it — with the notice
  // under it, as typed Ask Hakken always did; a run that never streamed gets
  // the notice alone.
  await finishAssistantReply(ctx, {
    threadId: args.threadId,
    stream: args.stream,
    content: args.stream.messageId !== undefined && args.stream.text.trim()
      ? `${args.stream.text}\n\n${failureMessage}`
      : failureMessage,
  });
}

/**
 * The bounded objective loop: model turn, tool calls, repeat until an answer or
 * a budget stops it.
 *
 * Extracted from the action that used to own it so a continuation can enter the
 * same loop mid-run. Everything that varies between a fresh start and a
 * resumption arrives in `state` and `conversationHistory`; the loop itself does
 * not know or care which it is.
 */
