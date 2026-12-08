import { v } from "convex/values";
import { MOST_FIGURES, startedOnValidator } from "./utils/startedOn";
import { keptCharts } from "./utils/assistantPageCharts";
import { issueUpload, requireOwnedUpload } from "./uploadReservations";
import { uploadMetadataArgs } from "./uploadSchema";
import type { Doc, Id } from "./_generated/dataModel";
import { paginationOptsValidator } from "convex/server";
import { internalMutation, internalQuery, type MutationCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import { redactPII } from "./utils/pii";
import { appError } from "./utils/appError";
import { getActiveCompanyId, getCurrentUser } from "./authz";
import { publicMutation, publicQuery, tenantMutation, tenantQuery } from "./tenantFunctions";
import {
  assertCanAccessThread,
  assertChatAttachmentIds,
  assertWidgetTurnSettingsAllowed,
  assertWithinMessageRateLimit,
  canAccessThread,
  getThreadMessageDimensions,
  isAnonymousWidgetThread,
  isThreadInCallersWorkspace,
  incrementChatQuota,
  isChatQuotaExceeded,
  loadPiiConfig,
  quotaRefusalMessage,
  reserveWidgetMessageSeat,
  resolveChatQuota,
  resolveTargetAgentId,
  validateChatAttachments,
} from "./chatService";
import { extractPhotoActionProposal } from "./photoActionService";
import { creditAssistantReply } from "./creditHooks";
import { CREDITS_RAN_OUT, creditsRanOut } from "./creditLedger";
import { writeModelSpend } from "./modelSpend";
import { HAKKEN_ASSISTANT } from "./utils/hakkenAssistant";
import { answerChartValidator } from "./utils/assistantCharts";
import { lookupValidator } from "./utils/assistantLookups";
import { hakkenTaskProposalValidator } from "./hakkenTaskSchema";

const USER_THREAD_MESSAGE_LIMIT = 500;
const AI_CONTEXT_MESSAGE_LIMIT = 40;
const THREAD_DELETE_MESSAGE_BATCH_SIZE = 100;

async function assertRunnableAgent(
  ctx: Pick<MutationCtx, "db">,
  agentId: Id<"agents">,
  companyId: Id<"companies"> | undefined,
) {
  const agent = await ctx.db.get(agentId);
  if (!agent || (agent.companyId !== undefined && agent.companyId !== companyId)) {
    throw appError("NOT_FOUND", "Agent not found.");
  }
  if (!agent.isActive) {
    throw appError("CONFLICT", "This agent is disabled and cannot answer conversations.");
  }
}

const safetyRefusalCategoryValidator = v.union(
  v.literal("hidden_instructions"),
  v.literal("permission_bypass"),
  v.literal("cross_tenant_access")
);

const safetyRefusalSourceValidator = v.union(v.literal("assistant"), v.literal("agent"));

/**
 * The sidebar's conversation list, a page at a time.
 *
 * This used to take the newest 100 in one call: conversation 101 silently
 * vanished from both the list and the search box, which only filtered what
 * was already loaded. Now the list pages, and a search term asks the
 * database over the full history instead.
 */
/**
 * The thread fields a conversation list actually renders.
 *
 * The list used to hand back whole thread documents: the company and agent
 * ids, the widget id, the URL the chat started from, and
 * `widgetAccessTokenHash` — the hash a widget session authenticates with.
 * The `by_user` index means a personal history does not in practice hold
 * token-bearing widget threads, so this was drift exposure rather than a live
 * leak, but nothing said so and nothing stopped the next column joining them.
 * The history sidebar reads four fields; those are the four that leave.
 */
const clientThreadValidator = v.object({
  _id: v.id("threads"),
  _creationTime: v.number(),
  title: v.optional(v.string()),
  updatedAt: v.number(),
});

export const getThreads = tenantQuery({
  args: {
    paginationOpts: paginationOptsValidator,
    searchTerm: v.optional(v.string()),
  },
  returns: v.object({
    page: v.array(clientThreadValidator),
    isDone: v.boolean(),
    continueCursor: v.string(),
    splitCursor: v.optional(v.union(v.string(), v.null())),
    pageStatus: v.optional(v.union(v.literal("SplitRecommended"), v.literal("SplitRequired"), v.null())),
  }),
  handler: async (ctx, args) => {
    const { userId } = ctx;
    const term = args.searchTerm?.trim();

    const results = term
      ? await ctx.db
          .query("threads")
          .withSearchIndex("search_title", (q) => q.search("title", term).eq("userId", userId))
          .paginate(args.paginationOpts)
      : await ctx.db
          .query("threads")
          .withIndex("by_user", (q) => q.eq("userId", userId))
          .order("desc") // newest first
          .paginate(args.paginationOpts);

    return {
      ...results,
      // Eval threads belong to the platform, not to the person who triggered
      // them. They are visible on the agent's eval screen, not in a
      // conversation list somebody scrolls looking for their own chats.
      // Filtered after paging, so a page can run slightly short — better a
      // short page than an eval transcript in a personal history.
      page: results.page
        .filter((thread) => thread.purpose !== "EVAL")
        .map((thread) => ({
          _id: thread._id,
          _creationTime: thread._creationTime,
          title: thread.title,
          updatedAt: thread.updatedAt,
        })),
    };
  },
});

/**
 * The message fields a chat client actually renders.
 *
 * The thread surfaces used to receive whole message documents, which carried
 * token counts, the model and provider that answered, and the runtime's own
 * evidence JSON out to every reader — including anonymous widget visitors. This
 * names what leaves instead, so a field added to the table later has to be added
 * here deliberately before any client can see it.
 */
const clientMessageValidator = v.object({
  _id: v.id("messages"),
  _creationTime: v.number(),
  threadId: v.id("threads"),
  role: v.union(v.literal("user"), v.literal("assistant")),
  content: v.string(),
  createdAt: v.number(),
  systemKey: v.optional(v.string()),
  photoActionProposal: v.optional(
    v.object({ title: v.string(), detail: v.string(), reasoning: v.string() })
  ),
  photoActionTaskId: v.optional(v.id("tasks")),
  isStreaming: v.optional(v.boolean()),
  streamStartedAt: v.optional(v.number()),
  streamUpdatedAt: v.optional(v.number()),
  imageAttachments: v.optional(v.array(v.object({ url: v.string() }))),
  /** What the Assistant looked up for the answer, each with its screen: the reader's own company's figures. */
  lookedUp: v.optional(v.array(lookupValidator)),
  /** A change the Assistant proposed, waiting for the reader's tap (hakken-tasks-plan.md, item 1.2). */
  taskProposal: v.optional(hakkenTaskProposalValidator),
  /** The chart drawn under the answer (hakken-tasks-plan.md, item 2.1). */
  chart: v.optional(answerChartValidator),
  /** The Editor put the answer right once it was on screen: a figure, or only its words (ask-hakken-one-team-plan-2026-12-08.md, A5). */
  correction: v.optional(v.union(v.literal("FIGURE"), v.literal("WORDS"))),
});

function toClientMessage(
  message: Doc<"messages">,
  imageAttachments?: Array<{ url: string }>
) {
  return {
    _id: message._id,
    _creationTime: message._creationTime,
    threadId: message.threadId,
    role: message.role,
    content: message.content,
    createdAt: message.createdAt,
    ...(message.systemKey !== undefined ? { systemKey: message.systemKey } : {}),
    ...(message.photoActionProposal !== undefined
      ? { photoActionProposal: message.photoActionProposal }
      : {}),
    ...(message.photoActionTaskId !== undefined
      ? { photoActionTaskId: message.photoActionTaskId }
      : {}),
    ...(message.isStreaming !== undefined ? { isStreaming: message.isStreaming } : {}),
    ...(message.streamStartedAt !== undefined
      ? { streamStartedAt: message.streamStartedAt }
      : {}),
    ...(message.streamUpdatedAt !== undefined
      ? { streamUpdatedAt: message.streamUpdatedAt }
      : {}),
    ...(imageAttachments && imageAttachments.length > 0 ? { imageAttachments } : {}),
    ...(message.lookedUp && message.lookedUp.length > 0 ? { lookedUp: message.lookedUp } : {}),
    ...(message.taskProposal ? { taskProposal: message.taskProposal } : {}),
    ...(message.chart ? { chart: message.chart } : {}),
    ...(message.correction ? { correction: message.correction } : {}),
  };
}

export const getMessages = publicQuery({
  reason: "Anonymous widget visitors read their own thread; gated on the hashed widget session token.",
  args: { threadId: v.id("threads"), widgetAccessToken: v.optional(v.string()) },
  returns: v.union(v.null(), v.array(clientMessageValidator)),
  handler: async (ctx, args) => {
    const current = await getCurrentUser(ctx);
    const thread = await ctx.db.get(args.threadId);
    if (!thread) return null;

    if (!(await canAccessThread(ctx, thread, current, args.widgetAccessToken))) return null;

    const messages = await ctx.db
      .query("messages")
      .withIndex("by_thread", (q) => q.eq("threadId", args.threadId))
      .order("asc") // chronological order for rendering UI
      .take(USER_THREAD_MESSAGE_LIMIT);

    // Image attachments become viewable here, and only images: a photo is
    // inline evidence and the thread is where it is looked at. Documents keep
    // their existing life as parsed knowledge, no URL exposed.
    return await Promise.all(
      messages.map(async (message) => {
        if (!message.attachments?.length) return toClientMessage(message);
        const images = await Promise.all(
          message.attachments.map(async (fileId) => {
            const metadata = await ctx.db.system.get(fileId);
            if (!metadata?.contentType?.startsWith("image/")) return null;
            const url = await ctx.storage.getUrl(fileId);
            return url ? { url } : null;
          })
        );
        const imageAttachments = images.filter((image): image is { url: string } => image !== null);
        return toClientMessage(message, imageAttachments);
      })
    );
  },
});

/**
 * Note which real phase the assistant run is in, for the pre-reply pill.
 *
 * Written by the run answering — the Assistant's (`agentRuntime.runAgentObjective`,
 * `hakkenAssistant.answerInternal`) — as it enters each phase and cleared when
 * the reply lands or fails, so the pill can only ever claim work that is
 * actually happening. Passing no stage clears it.
 */
export const setAssistantStage = internalMutation({
  args: {
    threadId: v.id("threads"),
    stage: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const thread = await ctx.db.get(args.threadId);
    if (!thread) return;
    await ctx.db.patch(args.threadId, {
      assistantStage: args.stage,
      assistantStageAt: args.stage === undefined ? undefined : Date.now(),
    });
  },
});

export const getAssistantStage = publicQuery({
  reason: "Anonymous widget visitors read their own thread's status pill; gated on the hashed widget session token, same as getMessages.",
  args: { threadId: v.id("threads"), widgetAccessToken: v.optional(v.string()) },
  returns: v.union(v.null(), v.object({ stage: v.optional(v.string()), stageAt: v.optional(v.number()) })),
  handler: async (ctx, args) => {
    const current = await getCurrentUser(ctx);
    const thread = await ctx.db.get(args.threadId);
    if (!thread) return null;

    if (!(await canAccessThread(ctx, thread, current, args.widgetAccessToken))) return null;

    return {
      stage: thread.assistantStage,
      stageAt: thread.assistantStageAt,
    };
  },
});

/**
 * Just enough of a thread to title the header bar.
 *
 * The bar used to repeat "Ask Hakken", which the highlighted sidebar item
 * already says. Naming the conversation costs one small read and tells the
 * reader something they do not already know.
 */
export const getThreadHeading = tenantQuery({
  args: { threadId: v.id("threads") },
  returns: v.union(v.null(), v.object({ title: v.optional(v.string()), updatedAt: v.number() })),
  handler: async (ctx, args) => {
    const thread = await ctx.db.get(args.threadId);
    if (!thread) return null;
    if (thread.userId !== ctx.userId) return null;

    return { title: thread.title, updatedAt: thread.updatedAt };
  },
});

/**
 * Which client the conversation answers for — shown to a super admin, who may
 * pick one (assistant-foundation-plan.md, item 8); null for everyone else,
 * who is always answered for their own company.
 */
export const getConversationClient = tenantQuery({
  args: { threadId: v.id("threads") },
  returns: v.union(v.null(), v.object({ name: v.union(v.string(), v.null()) })),
  handler: async (ctx, args) => {
    if (ctx.user.role !== "SUPER_ADMIN") return null;
    const thread = await ctx.db.get(args.threadId);
    if (!thread || thread.userId !== ctx.userId) return null;
    const company = thread.companyId ? await ctx.db.get(thread.companyId) : null;
    return { name: company?.name ?? null };
  },
});

export const getMessagesForAI = internalQuery({
  args: { threadId: v.id("threads") },
  handler: async (ctx, args) => {
    // Unchecked auth: This is completely secure because internalQuery can strictly ONLY be invoked by our own verified backend Actions, bypassing the dropped Edge auth context.
    const recentMessages = await ctx.db
      .query("messages")
      .withIndex("by_thread", (q) => q.eq("threadId", args.threadId))
      .order("desc")
      .take(AI_CONTEXT_MESSAGE_LIMIT);

    return recentMessages.reverse();
  },
});

export const getThreadInternal = internalQuery({
  args: { threadId: v.id("threads") },
  handler: async (ctx, args) => {
    return await ctx.db.get(args.threadId);
  },
});

export const generateChatUploadUrl = tenantMutation({
  args: uploadMetadataArgs,
  returns: v.string(),
  handler: async (ctx, args) => {
    return await issueUpload(ctx, { userId: ctx.userId, companyId: ctx.companyId }, "chat", args);
  },
});

export const createThread = tenantMutation({
  args: {
    agentId: v.optional(v.id("agents")),
    /**
     * The client a super admin picked in Ask Hakken (assistant-foundation-
     * plan.md, item 8), without changing who they are viewing as; `forPlatform`
     * for a conversation with no client. Absent, the company they are in.
     */
    forCompanyId: v.optional(v.id("companies")),
    forPlatform: v.optional(v.boolean()),
    /** The website chosen in "Answering for": one the conversation's company holds (keep-less-history-plan.md, 6.1). */
    forWebsiteId: v.optional(v.id("companyWebsites")),
    /** The page the conversation starts on, from the eye's panel: Ask Hakken is told it (sees-side-panel-plan-2026-10-31.md). */
    startedOn: v.optional(startedOnValidator),
  },
  returns: v.id("threads"),
  handler: async (ctx, args) => {
    const { userId, user } = ctx;

    const now = Date.now();
    if ((args.forCompanyId !== undefined || args.forPlatform) && user.role !== "SUPER_ADMIN") {
      throw appError("UNAUTHORIZED", "Only a super admin chooses which client a conversation is for.");
    }
    if (args.forCompanyId !== undefined && !(await ctx.db.get(args.forCompanyId))) {
      throw appError("NOT_FOUND", "That client does not exist.");
    }
    const activeCompanyId = args.forPlatform ? undefined : args.forCompanyId ?? getActiveCompanyId(user);
    if (args.agentId) await assertRunnableAgent(ctx, args.agentId, activeCompanyId);
    // Only a website the conversation's own company holds: never another company's.
    if (args.forWebsiteId !== undefined) {
      const hold = await ctx.db.get(args.forWebsiteId);
      if (!hold || activeCompanyId === undefined || hold.companyId !== activeCompanyId) {
        throw appError("NOT_FOUND", "That website is not one this company holds.");
      }
    }

    const threadId = await ctx.db.insert("threads", {
      userId,
      companyId: activeCompanyId,
      ...(args.forWebsiteId !== undefined ? { companyWebsiteId: args.forWebsiteId } : {}),
      ...(args.startedOn ? { startedOn: { ...args.startedOn, findings: args.startedOn.findings.slice(0, 12), said: args.startedOn.said.slice(0, 12), ...(args.startedOn.figures ? { figures: args.startedOn.figures.slice(0, MOST_FIGURES).map((line) => line.slice(0, 200)) } : {}), ...(args.startedOn.charts ? { charts: keptCharts(args.startedOn.charts) } : {}) } } : {}),
      agentId: args.agentId,
      title: "New Conversation",
      createdAt: now,
      updatedAt: now,
    });

    return threadId;
  },
});

export const sendMessage = publicMutation({
  reason: "Anonymous widget visitors post to their own thread; gated on the hashed widget session token.",
  args: {
    threadId: v.id("threads"),
    content: v.string(),
    modelId: v.optional(v.string()),
    thinkingLevel: v.optional(v.string()),
    dynamicAgentId: v.optional(v.union(v.id("agents"), v.null())),
    fileIds: v.optional(v.array(v.id("_storage"))),
    widgetAccessToken: v.optional(v.string()),
  },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    if (args.content.length > 10000) {
      throw appError("INVALID_INPUT", "Payload size limit exceeded: Message cannot exceed 10000 characters.");
    }

    // 🛡️ SECURITY: Run Auth and Thread verification BEFORE heavy file metadata lookups
    const current = await getCurrentUser(ctx);
    const thread = await ctx.db.get(args.threadId);
    if (!thread) {
      throw appError("NOT_FOUND", "Thread not found");
    }

    await assertCanAccessThread(ctx, thread, current, args.widgetAccessToken);
    assertWidgetTurnSettingsAllowed(thread, args);

    // Resolve and validate the execution target before storing a message,
    // consuming quota or looking up uploads. A disabled agent must be a hard
    // stop even when a caller bypasses the agent picker or reuses an old
    // thread that still names it.
    const targetAgentId = resolveTargetAgentId(thread.agentId, args.dynamicAgentId);
    if (isAnonymousWidgetThread(thread) && args.dynamicAgentId !== undefined && targetAgentId !== thread.agentId) {
      throw appError("UNAUTHORIZED", "Unauthorized: Widget conversations cannot switch agents");
    }
    if (targetAgentId) await assertRunnableAgent(ctx, targetAgentId, thread.companyId);
    assertChatAttachmentIds(args.fileIds);

    // Strict upload validation: images can be attached inline, documents can be ingested as thread knowledge.
    if (args.fileIds?.length && !thread.widgetId && !(current && isThreadInCallersWorkspace(current.user, thread))) {
      throw appError("UNAUTHORIZED", "Upload files in the conversation's workspace.");
    }
    for (const storageId of args.fileIds ?? []) {
      await requireOwnedUpload(ctx, storageId, thread.widgetId
        ? { threadId: thread._id, companyId: thread.companyId }
        : { userId: current?.userId, companyId: current ? getActiveCompanyId(current.user) : undefined },
      thread.widgetId ? ["widget"] : ["chat"]);
    }
    await validateChatAttachments(ctx, args.fileIds);

    // 🛡️ SECURITY: Rate Limiting (Prevent Denial of Wallet / Spam)
    // Max 10 user messages per minute per thread
    const rateLimitNow = Date.now();
    const recentMessages = await ctx.db
      .query("messages")
      .withIndex("by_thread_role_created", (q) =>
        q.eq("threadId", args.threadId).eq("role", "user")
      )
      .order("desc")
      .take(10);

    assertWithinMessageRateLimit(recentMessages, rateLimitNow);

    // And across every thread the widget has open: the per-thread limit alone
    // multiplies by the threads a script can mint (2026-09 audit). A refusal
    // here is answered like an exhausted quota below — the same apology, the
    // same soft block — rather than thrown, because a thrown mutation rolls
    // back the audit row that marks the crossing.
    let widgetBusy = false;
    if (isAnonymousWidgetThread(thread) && thread.widgetId) {
      const widget = await ctx.db.get(thread.widgetId);
      widgetBusy = !widget || !(await reserveWidgetMessageSeat(ctx, widget, rateLimitNow));
    }

    const user = current?.user ?? null;

    const quota = await resolveChatQuota(ctx, user, thread);

    const now = Date.now();

    // -- PII FIREWALL EXTRACTION --
    // Redaction runs before the quota gate on purpose: the refused message is
    // stored too, and refusal must not be the one path that writes an
    // unredacted email address into the transcript.
    const piiConfig = await loadPiiConfig(ctx);
    const safeContent = redactPII(args.content, piiConfig);

    // 3. Evaluate Limit
    if (isChatQuotaExceeded(quota) || widgetBusy) {
       const messageDimensions = getThreadMessageDimensions(thread);
       // Hakken Rejection Soft Block
       await ctx.db.insert("messages", {
          threadId: args.threadId,
          role: "user",
          content: safeContent,
          createdAt: now,
          ...messageDimensions,
       });
       await ctx.db.insert("messages", {
          threadId: args.threadId,
          role: "assistant",
          content: quotaRefusalMessage(thread),
          // Lets the widget render this in the visitor's language; the stored
          // English is the fallback for every other reader of the transcript.
          systemKey: "quotaRefusal",
          createdAt: now + 1,
          ...messageDimensions,
       });
       await ctx.db.patch(args.threadId, { updatedAt: now + 1 });
       return true;
    }

    // After the message limit, which answers first. A company on a plan with no credits left waits for its next pack (plans-and-credit-packs-plan-2026-12-02.md).
    // A public widget's conversation isn't charged, so it never stops here.
    if (!thread.widgetId && thread.companyId && (await creditsRanOut(ctx, thread.companyId, Date.now()))) {
      throw appError("CREDITS_RAN_OUT", CREDITS_RAN_OUT);
    }

    // 4. Increment appropriate tracker since limit passed
    await incrementChatQuota(ctx, quota);

    // 1. Insert User Message
    await ctx.db.insert("messages", {
      threadId: args.threadId,
      role: "user",
      content: safeContent,
      createdAt: now,
      attachments: args.fileIds,
      ...getThreadMessageDimensions(thread),
    });

    // 2. Update Thread timestamp
    await ctx.db.patch(args.threadId, { updatedAt: now });

    // Determine if we need to hot-swap the agent mid-conversation
    if (args.dynamicAgentId !== undefined && targetAgentId !== thread.agentId) {
        await ctx.db.patch(args.threadId, { agentId: targetAgentId });
    }

    // 3. Trigger the asynchronous AI orchestrator action to respond to this message
    if (targetAgentId) {
       await ctx.scheduler.runAfter(0, internal.agentRuntime.runAgentObjective, {
         threadId: args.threadId,
         agentId: targetAgentId,
         content: safeContent,
         fileIds: args.fileIds,
       });
    } else {
       // Everything else — Ask Hakken, and a website chat with no agent of its
       // own — is answered by the Assistant, the one brain every door answers
       // through (assistant-foundation-plan.md, item 5).
       await ctx.scheduler.runAfter(0, internal.hakkenAssistant.answerInternal, {
         threadId: args.threadId,
         content: safeContent,
         receivedAt: now,
         ...(args.modelId ? { modelId: args.modelId } : {}),
         ...(args.thinkingLevel ? { thinkingLevel: args.thinkingLevel } : {}),
         ...(args.fileIds ? { fileIds: args.fileIds } : {}),
       });
    }

    // 4. If this is exactly "New Conversation", asynchronously spawn a title generator
    if (thread.title === "New Conversation") {
      await ctx.scheduler.runAfter(0, internal.aiChat.generateThreadTitle, {
        threadId: args.threadId,
        content: safeContent,
      });
    }

    return true;
  },
});

export const saveAssistantMessage = internalMutation({
  args: {
    threadId: v.id("threads"),
    content: v.string(),
    inputTokens: v.optional(v.number()),
    outputTokens: v.optional(v.number()),
    modelUsed: v.optional(v.string()),
    providerKey: v.optional(v.string()),
    providerModelId: v.optional(v.string()),
    companyMemoryEvidenceJson: v.optional(v.string()),
    companyRuntimeEvidenceJson: v.optional(v.string()),
    lookedUp: v.optional(v.array(lookupValidator)),
    taskProposal: v.optional(hakkenTaskProposalValidator),
    chart: v.optional(answerChartValidator),
    photoTurn: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const thread = await ctx.db.get(args.threadId);

    // Only a turn that actually carried a photo may yield an action proposal —
    // the gate that stops an injected block on an ordinary turn growing a chip.
    const extracted = args.photoTurn
      ? extractPhotoActionProposal(args.content)
      : { content: args.content, proposal: undefined };

    const messageId = await ctx.db.insert("messages", {
      threadId: args.threadId,
      role: "assistant",
      content: extracted.content,
      createdAt: Date.now(),
      inputTokens: args.inputTokens,
      outputTokens: args.outputTokens,
      modelUsed: args.modelUsed,
      providerKey: args.providerKey,
      providerModelId: args.providerModelId,
      companyMemoryEvidenceJson: args.companyMemoryEvidenceJson,
      companyRuntimeEvidenceJson: args.companyRuntimeEvidenceJson,
      ...(args.lookedUp && args.lookedUp.length > 0 ? { lookedUp: args.lookedUp } : {}),
      ...(args.taskProposal ? { taskProposal: args.taskProposal } : {}),
      ...(args.chart ? { chart: args.chart } : {}),
      ...(extracted.proposal ? { photoActionProposal: extracted.proposal } : {}),
      ...getThreadMessageDimensions(thread),
    });
    // One question answered, with what the reply cost us (usage-credits-plan.md).
    await creditAssistantReply(ctx, thread, messageId, args);
    return messageId;
  },
});

/**
 * Open a streamed assistant reply.
 *
 * Deliberately called on the *first* text fragment rather than when the run
 * starts. The chat surfaces infer "assistant is thinking" from the last message
 * being the user's, so inserting an empty row up front would replace the
 * thinking indicator with a blank bubble for however long the model takes to
 * produce its first token.
 */
export const startStreamingAssistantMessage = internalMutation({
  args: {
    threadId: v.id("threads"),
    content: v.string(),
    modelUsed: v.optional(v.string()),
    providerKey: v.optional(v.string()),
    providerModelId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const thread = await ctx.db.get(args.threadId);

    return await ctx.db.insert("messages", {
      threadId: args.threadId,
      role: "assistant",
      content: args.content,
      createdAt: Date.now(),
      isStreaming: true,
      streamUpdatedAt: Date.now(),
      streamStartedAt: Date.now(),
      modelUsed: args.modelUsed,
      providerKey: args.providerKey,
      providerModelId: args.providerModelId,
      ...getThreadMessageDimensions(thread),
    });
  },
});

/**
 * Replace the partial text of a streamed reply.
 *
 * Takes the whole accumulated answer rather than a delta so a retried or
 * out-of-order write cannot corrupt the text — the last write always wins with
 * the correct value.
 */
export const appendStreamingAssistantMessage = internalMutation({
  args: { messageId: v.id("messages"), content: v.string() },
  handler: async (ctx, args) => {
    const message = await ctx.db.get(args.messageId);
    // The row can legitimately be gone if the thread was deleted mid-run.
    if (!message || !message.isStreaming) return;

    await ctx.db.patch(args.messageId, {
      content: args.content,
      streamUpdatedAt: Date.now(),
    });
  },
});

/**
 * Close a streamed reply.
 *
 * Clearing `isStreaming` is what stops the caret, so every path out of a run —
 * success, budget stop, provider failure — must reach this. A reply left marked
 * as streaming is shown as stalled once it ages out; see `streamingService`.
 */
export const finishStreamingAssistantMessage = internalMutation({
  args: {
    messageId: v.id("messages"),
    content: v.string(),
    inputTokens: v.optional(v.number()),
    outputTokens: v.optional(v.number()),
    modelUsed: v.optional(v.string()),
    providerKey: v.optional(v.string()),
    providerModelId: v.optional(v.string()),
    companyMemoryEvidenceJson: v.optional(v.string()),
    companyRuntimeEvidenceJson: v.optional(v.string()),
    lookedUp: v.optional(v.array(lookupValidator)),
    taskProposal: v.optional(hakkenTaskProposalValidator),
    chart: v.optional(answerChartValidator),
    photoTurn: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const message = await ctx.db.get(args.messageId);
    if (!message) return;

    // Same gate as saveAssistantMessage: the streamed reader may glimpse the
    // raw block for a moment, but the closing write is authoritative and
    // stores it as structured data instead.
    const extracted = args.photoTurn
      ? extractPhotoActionProposal(args.content)
      : { content: args.content, proposal: undefined };

    await ctx.db.patch(args.messageId, {
      content: extracted.content,
      isStreaming: false,
      inputTokens: args.inputTokens,
      outputTokens: args.outputTokens,
      modelUsed: args.modelUsed,
      providerKey: args.providerKey,
      providerModelId: args.providerModelId,
      companyMemoryEvidenceJson: args.companyMemoryEvidenceJson,
      companyRuntimeEvidenceJson: args.companyRuntimeEvidenceJson,
      ...(args.lookedUp && args.lookedUp.length > 0 ? { lookedUp: args.lookedUp } : {}),
      ...(args.taskProposal ? { taskProposal: args.taskProposal } : {}),
      ...(args.chart ? { chart: args.chart } : {}),
      ...(extracted.proposal ? { photoActionProposal: extracted.proposal } : {}),
    });
    await creditAssistantReply(ctx, await ctx.db.get(message.threadId), args.messageId, args);
  },
});

export const saveAssistantSafetyRefusal = internalMutation({
  args: {
    threadId: v.id("threads"),
    content: v.string(),
    category: safetyRefusalCategoryValidator,
    /** "sure", "fairly sure" or "not sure" when a Decision found it; absent when a rule did. */
    certainty: v.optional(v.string()),
    source: safetyRefusalSourceValidator,
  },
  handler: async (ctx, args) => {
    const thread = await ctx.db.get(args.threadId);
    const now = Date.now();

    await ctx.db.insert("messages", {
      threadId: args.threadId,
      role: "assistant",
      content: args.content,
      createdAt: now,
      ...getThreadMessageDimensions(thread),
    });

    if (thread?.userId) {
      await ctx.db.insert("auditLogs", {
        actionType: "ASSISTANT_SAFETY_REFUSAL",
        actorId: thread.userId,
        entityType: "threads",
        entityId: args.threadId,
        companyId: thread.companyId,
        timestamp: now,
        metadata: JSON.stringify({
          category: args.category,
          source: args.source,
          ...(args.certainty ? { certainty: args.certainty } : {}),
        }),
      });
    }
  },
});

export const deleteThread = tenantMutation({
  args: {
    threadId: v.id("threads"),
  },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const { userId } = ctx;

    const thread = await ctx.db.get(args.threadId);
    if (!thread || thread.userId !== userId) {
      throw appError("UNAUTHORIZED", "Unauthorized");
    }

    // Cascade: Retrieve and eradicate all intelligence messages
    const messages = await ctx.db
      .query("messages")
      .withIndex("by_thread", (q) => q.eq("threadId", args.threadId))
      .take(THREAD_DELETE_MESSAGE_BATCH_SIZE);
      
    for (const msg of messages) {
      await ctx.db.delete(msg._id);
    }

    // 2. Eradicate thread root
    await ctx.db.delete(args.threadId);
    
    return true;
  },
});

export const renameThread = tenantMutation({
  args: {
    threadId: v.id("threads"),
    title: v.string(),
  },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const { userId } = ctx;

    const thread = await ctx.db.get(args.threadId);
    if (!thread || thread.userId !== userId) {
      throw appError("UNAUTHORIZED", "Unauthorized");
    }

    await ctx.db.patch(args.threadId, {
      title: args.title.trim() === "" ? "Untitled Conversation" : args.title.trim(),
      updatedAt: Date.now(),
    });

    return true;
  },
});

export const renameThreadInternal = internalMutation({
  args: {
    threadId: v.id("threads"),
    title: v.string(),
  },
  handler: async (ctx, args) => {
    // Internal mutations bypass the Edge auth layer, so no user validation is required
    await ctx.db.patch(args.threadId, {
      title: args.title.trim() === "" ? "Untitled Conversation" : args.title.trim(),
      updatedAt: Date.now(),
    });

    return true;
  },
});

const VOICE_TURN_MAX_LENGTH = 4000;

/**
 * What was said, kept like any other conversation.
 *
 * The realtime model answers in audio directly, so nothing goes through
 * `sendMessage` — asking that to record the turn would start a second,
 * written reply to a question already answered aloud. This writes the pair
 * the session heard, so closing the overlay leaves a readable transcript in
 * the thread under the usual retention and audit rules.
 */
export const recordVoiceTurn = tenantMutation({
  args: {
    threadId: v.id("threads"),
    userText: v.string(),
    assistantText: v.string(),
    modelUsed: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args): Promise<null> => {
    const thread = await ctx.db.get(args.threadId);
    if (!thread) throw appError("NOT_FOUND", "Thread not found");
    const current = await getCurrentUser(ctx);
    await assertCanAccessThread(ctx, thread, current, undefined);

    const userText = args.userText.trim().slice(0, VOICE_TURN_MAX_LENGTH);
    const assistantText = args.assistantText.trim().slice(0, VOICE_TURN_MAX_LENGTH);
    if (!userText && !assistantText) return null;

    const now = Date.now();
    const dimensions = {
      ...(thread.companyId ? { companyId: thread.companyId } : {}),
      ...(thread.userId ? { userId: thread.userId } : {}),
    };

    if (userText) {
      await ctx.db.insert("messages", {
        threadId: args.threadId,
        role: "user",
        content: userText,
        createdAt: now,
        ...dimensions,
      });
    }
    if (assistantText) {
      await ctx.db.insert("messages", {
        threadId: args.threadId,
        role: "assistant",
        content: assistantText,
        createdAt: now + 1,
        ...(args.modelUsed ? { modelUsed: args.modelUsed } : {}),
        providerKey: "openai",
        ...dimensions,
      });
    }

    await ctx.db.patch(args.threadId, { updatedAt: now });
    return null;
  },
});

/** One spoken reply is far below this; anything past it is not a real count. */
const VOICE_REPLY_MAX_TOKENS = 1_000_000;

/**
 * What one spoken reply cost, as OpenAI's own `response.done` reported it to
 * the browser — the only place a direct OpenAI voice session's usage arrives.
 * Charged to the Assistant, whose voice it is (`modelSpend.ts`).
 */
export const recordVoiceUsage = tenantMutation({
  args: {
    threadId: v.id("threads"),
    modelUsed: v.string(),
    inputTokens: v.number(),
    outputTokens: v.number(),
    cachedInputTokens: v.optional(v.number()),
  },
  returns: v.null(),
  handler: async (ctx, args): Promise<null> => {
    const thread = await ctx.db.get(args.threadId);
    if (!thread) throw appError("NOT_FOUND", "Thread not found");
    const current = await getCurrentUser(ctx);
    await assertCanAccessThread(ctx, thread, current, undefined);
    const count = (value: number | undefined) =>
      typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.min(Math.round(value), VOICE_REPLY_MAX_TOKENS) : 0;
    const inputTokens = count(args.inputTokens);
    const outputTokens = count(args.outputTokens);
    if (inputTokens === 0 && outputTokens === 0) return null;
    await writeModelSpend(ctx, {
      systemKey: HAKKEN_ASSISTANT.systemKey,
      threadId: args.threadId,
      ...(thread.userId ? { userId: thread.userId } : {}),
      ...(thread.companyId ? { companyId: thread.companyId } : {}),
      actionContext: "A live voice reply",
      modelId: args.modelUsed.slice(0, 200),
      providerKey: "openai",
      providerModelId: args.modelUsed.slice(0, 200),
      inputTokens,
      outputTokens,
      cachedInputTokens: Math.min(count(args.cachedInputTokens), inputTokens),
    });
    return null;
  },
});

/**
 * What kind of files a message carries, read from storage's own metadata.
 * The model router asks this before spending anything: a photo must reach a
 * model that can see, and the stored content type is the truth about that.
 */
export const getAttachmentContentTypesInternal = internalQuery({
  args: { fileIds: v.array(v.id("_storage")) },
  handler: async (ctx, args): Promise<Array<string | null>> => {
    const metadata = await Promise.all(args.fileIds.map((fileId) => ctx.db.system.get(fileId)));
    return metadata.map((entry) => entry?.contentType ?? null);
  },
});

/**
 * A plain sentence from the platform itself — used when a message cannot be
 * processed at all (an image on a deployment with no vision-capable model)
 * and silence would read as the assistant ignoring the user.
 */
export const saveAssistantNoticeInternal = internalMutation({
  args: { threadId: v.id("threads"), content: v.string() },
  handler: async (ctx, args): Promise<void> => {
    const thread = await ctx.db.get(args.threadId);
    await ctx.db.insert("messages", {
      threadId: args.threadId,
      role: "assistant",
      content: args.content,
      createdAt: Date.now(),
      ...getThreadMessageDimensions(thread),
    });
    await ctx.db.patch(args.threadId, { updatedAt: Date.now() });
  },
});
