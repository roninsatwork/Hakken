import { internalQuery } from "./_generated/server";
import { v } from "convex/values";
import { paginationOptsValidator } from "convex/server";
import type { Doc, Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { requireSuperAdmin } from "./authz";
import {
    createTimelineMap,
    daysOfGroups,
    buildModelCostContext,
    computeCostFromMap,
    formatAnalyticsDateGroup,
    getAggregationType,
    resolveDateRange,
    resolveTimestampRange,
  mergeSnapshotModelMetrics  } from "./analyticsService";
import { getGlobalInventoryRollup, getPlanDistributionFromRollup } from "./utils/inventoryRollupService";
import * as analyticsShapes from "./utils/analyticsShapes";
import { adminQuery, superAdminQuery } from "./tenantFunctions";
import { appError } from "./utils/appError";
import { callsOf, decisionAgentId, decisionCallInteraction, decisionRunsBetween } from "./decisionLedger";
import { MODEL_CATALOG_LIMIT } from "./aiModelService";
import { assertAnalyticsUserAccess, requireAnalyticsCompanyAccess } from "./utils/analyticsAccess";
import { createCoverage } from "./utils/readCoverage";

/** The row cap every analytics scan shares. Read one past it, because the extra row is the only evidence there was more. */
const ANALYTICS_SCAN = 10000;
/** The days before today a month's active users are counted over: thirty days with today. */
const MONTH_DAYS = 29;

type SystemAgentId = "system_assistant";
type AnalyticsInteraction = {
    userId?: Id<"users">;
    widgetId?: Id<"widgets">;
    companyId?: Id<"companies">;
    agentId?: Id<"agents"> | SystemAgentId;
    inputTokens: number;
    outputTokens: number;
    modelUsed: string;
    providerKey?: string;
    providerModelId?: string;
    createdAt: number;
};
type CompanyLeaderboardEntry = { id: string; name: string; logo: string; cost: number; messages: number };
type ProviderDistributionEntry = { providerKey: string; cost: number; calls: number };
const SYSTEM_AGENT_ID: SystemAgentId = "system_assistant";

function formatSnapshotDate(date: Date) {
    return date.toISOString().slice(0, 10);
}

export async function requireAnalyticsSuperAdmin(ctx: QueryCtx, unauthenticatedMessage = "Unauthorized") {
    return await requireSuperAdmin(ctx, "Unauthorized", unauthenticatedMessage);
}

export const getGlobalAICosts = superAdminQuery({
  args: {
    timeframe: v.union(v.literal("today"), v.literal("yesterday"), v.literal("7d"), v.literal("14d"), v.literal("30d"), v.literal("60d"), v.literal("90d"), v.literal("180d"), v.literal("365d"), v.literal("ytd"), v.literal("custom")),
    customStart: v.optional(v.number()),
    customEnd: v.optional(v.number())
  },
  returns: analyticsShapes.globalAiCostsShape,
  handler: async (ctx, args) => {
    const coverage = createCoverage();
    const aiModelsFetch = await ctx.db.query("aiModels").take(MODEL_CATALOG_LIMIT);
    const { modelMap, defaultModelId } = buildModelCostContext(aiModelsFetch);

    // 1. Establish Temporal Boundaries
    const { start: startDate, end: endDate } = resolveTimestampRange(args);

    // Filter target threads natively against timeframe parameters
    const messages = coverage.cap("messages", ANALYTICS_SCAN, await ctx.db
      .query("messages")
      .withIndex("by_role_created", q => q.eq("role", "assistant").gte("createdAt", startDate))
      .filter(q => q.lte(q.field("createdAt"), endDate))
      .take(ANALYTICS_SCAN + 1));

    // Execution Variables
    let periodInputTokens = 0;
    let periodOutputTokens = 0;
    let periodCostUSD = 0;
    let periodProcessed = 0;
    const periodUniqueThreads = new Set<string>();
    const periodUniqueUsers = new Set<string>();
    
    // Aggregation Logic (Daily vs Weekly vs Monthly)
    const aggregationType = getAggregationType(startDate, endDate);
    const timelineMap = createTimelineMap(
      new Date(startDate),
      new Date(endDate),
      aggregationType,
      () => ({ costUsd: 0 }),
      { includeWeekYear: true }
    );


    messages.forEach(msg => {
       const inputs = msg.inputTokens || 0;
       const outputs = msg.outputTokens || 0;
       const model = msg.modelUsed || defaultModelId; 

       const msgCost = computeCostFromMap(model, inputs, outputs, modelMap);

       // Core Execution Additions
       periodProcessed++;
       periodInputTokens += inputs;
       periodOutputTokens += outputs;
       periodCostUSD += msgCost;
       
       periodUniqueThreads.add(msg.threadId);
       if (msg.userId) periodUniqueUsers.add(msg.userId);

       // Time-Based Timeline Grouping
       const dateString = formatAnalyticsDateGroup(new Date(msg.createdAt), aggregationType, { includeWeekYear: true });

       if (!timelineMap[dateString]) timelineMap[dateString] = { costUsd: 0 };
       timelineMap[dateString].costUsd += msgCost;
    });

    const avgCostPerUser = periodUniqueUsers.size > 0 ? (periodCostUSD / periodUniqueUsers.size) : 0;
    const avgCostPerThread = periodUniqueThreads.size > 0 ? (periodCostUSD / periodUniqueThreads.size) : 0;

    // Convert map to array
    const timeline = Object.keys(timelineMap).map(date => ({
       date,
       costUsd: Number(timelineMap[date].costUsd.toFixed(6))
    }));

    return {
       coverage: coverage.result(),
       periodInputTokens,
       periodOutputTokens,
       periodTokens: periodInputTokens + periodOutputTokens,
       periodCostUSD: Number(periodCostUSD.toFixed(6)),
       avgCostPerUser: Number(avgCostPerUser.toFixed(6)),
       avgCostPerThread: Number(avgCostPerThread.toFixed(6)),
       periodProcessed,
       aggregationType,
       timeline
    };
  }
});

export const getPlatformOverview = superAdminQuery({
  args: {},
  returns: analyticsShapes.platformOverviewShape,
  handler: async (ctx) => {
    const coverage = createCoverage();
    const aiModelsFetch = await ctx.db.query("aiModels").take(MODEL_CATALOG_LIMIT);
    const { modelMap, defaultModelId } = buildModelCostContext(aiModelsFetch);
    // 1. Core Authorization Check

    const now = Date.now();
    const thirtyDaysAgo = now - (30 * 24 * 60 * 60 * 1000);
    const sevenDaysAgo = now - (7 * 24 * 60 * 60 * 1000);

    const recentMessages = coverage.cap("recentMessages", ANALYTICS_SCAN, await ctx.db
      .query("messages")
      .withIndex("by_role_created", q => q.eq("role", "assistant").gte("createdAt", thirtyDaysAgo))
      .take(ANALYTICS_SCAN + 1));

    let total30DCostUSD = 0;
    const activeWeeklyUsers = new Set<string>();
    const periodUniqueThreads = new Set<string>();
    const userLeaderboardMap = new Map<string, { userId: string; name: string; email: string; image: string; costUsd: number; messageCount: number }>();
    const userCache = new Map<Id<"users">, Doc<"users"> | null>();
    const loadUser = async (userId: Id<"users">) => {
      if (!userCache.has(userId)) userCache.set(userId, await ctx.db.get(userId));
      return userCache.get(userId) ?? null;
    };

    for (const msg of recentMessages) {
      const inputs = msg.inputTokens || 0;
      const outputs = msg.outputTokens || 0;
      const model = msg.modelUsed || defaultModelId;
      const msgCost = computeCostFromMap(model, inputs, outputs, modelMap);

      total30DCostUSD += msgCost;
      periodUniqueThreads.add(msg.threadId);

      if (msg.userId) {
        if (msg.createdAt >= sevenDaysAgo) activeWeeklyUsers.add(msg.userId);

        let leader = userLeaderboardMap.get(msg.userId);
        if (!leader) {
          const u = await loadUser(msg.userId);
          leader = {
            userId: msg.userId,
            name: u?.name || "Unknown",
            email: u?.email || "",
            image: u?.image || "https://api.dicebear.com/7.x/notionists/svg",
            costUsd: 0,
            messageCount: 0
          };
          userLeaderboardMap.set(msg.userId, leader);
        }
        leader.costUsd += msgCost;
        leader.messageCount += 1;
      }
    }

    const costPerActiveUserUsd = userLeaderboardMap.size > 0 ? (total30DCostUSD / userLeaderboardMap.size) : 0;
    const avgInteractionDepth = periodUniqueThreads.size > 0 ? (recentMessages.length / periodUniqueThreads.size) : 1.0;

    const topUsers = Array.from(userLeaderboardMap.values()).sort((a,b) => b.costUsd - a.costUsd);

    return {
       coverage: coverage.result(),
       totalUsers: userLeaderboardMap.size,
       wauCount: activeWeeklyUsers.size,
       totalThreads: periodUniqueThreads.size,
       avgInteractionDepth: Number(avgInteractionDepth.toFixed(1)),
       total30DCostUSD: Number(total30DCostUSD.toFixed(5)),
       costPerActiveUserUsd: Number(costPerActiveUserUsd.toFixed(5)),
       topUsers
    };
  }
});

export const getUserCostOverview = adminQuery({
  args: { userId: v.id("users") },
  returns: analyticsShapes.userCostOverviewShape,
  handler: async (ctx, args) => {
    const coverage = createCoverage();
    const aiModelsFetch = await ctx.db.query("aiModels").take(MODEL_CATALOG_LIMIT);
    const { modelMap, defaultModelId } = buildModelCostContext(aiModelsFetch);
    // 1. Authorization Check
    const admin = ctx.user;
    const targetUser = await ctx.db.get(args.userId);
    if (!targetUser) throw appError("NOT_FOUND", "User not found");
    assertAnalyticsUserAccess(admin, targetUser);

    const now = new Date();
    const todayStartTs = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).getTime();
    const todayDate = formatSnapshotDate(new Date(todayStartTs));

    const snapshots = coverage.cap("snapshots", ANALYTICS_SCAN, await ctx.db
      .query("analyticsDailySnapshots")
      .withIndex("by_user_date", (q) => q.eq("userId", args.userId))
      .filter((q) => q.lt(q.field("date"), todayDate))
      .take(ANALYTICS_SCAN + 1));

    let totalCostUsd = 0;
    let totalTokens = 0;
    let totalInputTokens = 0;
    let totalOutputTokens = 0;

    snapshots.filter((snapshot) => admin.role === "SUPER_ADMIN" || snapshot.companyId === admin.companyId).forEach((snapshot) => {
      totalCostUsd += snapshot.metrics.costUsd;
      totalInputTokens += snapshot.metrics.totalInputTokens;
      totalOutputTokens += snapshot.metrics.totalOutputTokens;
      totalTokens += snapshot.metrics.totalInputTokens + snapshot.metrics.totalOutputTokens;
    });

    const liveAssistantMessages = coverage.cap("liveAssistantMessages", ANALYTICS_SCAN, await ctx.db
      .query("messages")
      .withIndex("by_user_role_created", (q) => q.eq("userId", args.userId).eq("role", "assistant").gte("createdAt", todayStartTs))
      .take(ANALYTICS_SCAN + 1));

    liveAssistantMessages.filter((message) => admin.role === "SUPER_ADMIN" || message.companyId === admin.companyId).forEach((message) => {
      const inputs = message.inputTokens || 0;
      const outputs = message.outputTokens || 0;
      const model = message.modelUsed || defaultModelId;
      const msgCostUsd = computeCostFromMap(model, inputs, outputs, modelMap);

      totalCostUsd += msgCostUsd;
      totalInputTokens += inputs;
      totalOutputTokens += outputs;
      totalTokens += inputs + outputs;
    });

    return {
      coverage: coverage.result(),
      totalCostUsd: Number(totalCostUsd.toFixed(6)),
      totalTokens,
      totalInputTokens,
      totalOutputTokens,
      threads: []
    };
  }
});

export const getUserCostThreads = adminQuery({
  args: {
    userId: v.id("users"),
    paginationOpts: paginationOptsValidator,
  },
  returns: analyticsShapes.userCostThreadsShape,
  handler: async (ctx, args) => {
    const coverage = createCoverage();
    const aiModelsFetch = await ctx.db.query("aiModels").take(MODEL_CATALOG_LIMIT);
    const { modelMap, defaultModelId } = buildModelCostContext(aiModelsFetch);
    const admin = ctx.user;
    const targetUser = await ctx.db.get(args.userId);
    if (!targetUser) throw appError("NOT_FOUND", "User not found");
    assertAnalyticsUserAccess(admin, targetUser);

    const threadQuery = ctx.db
      .query("threads")
      .withIndex("by_user", (q) => q.eq("userId", args.userId))
      .order("desc");
    const threads = await (admin.role === "SUPER_ADMIN" ? threadQuery : threadQuery.filter((q) => q.eq(q.field("companyId"), admin.companyId)))
      .paginate(args.paginationOpts);

    const enrichedThreads = await Promise.all(
      threads.page.map(async (thread) => {
        const messages = coverage.cap("messages", ANALYTICS_SCAN, await ctx.db
          .query("messages")
          .withIndex("by_thread", (q) => q.eq("threadId", thread._id))
          .take(ANALYTICS_SCAN + 1));
          
        let threadCostUSD = 0;
        let threadTokens = 0;
        const messageCount = messages.length;

        messages.filter(m => m.role === "assistant").forEach(msg => {
          const inputs = msg.inputTokens || 0;
          const outputs = msg.outputTokens || 0;
          const model = msg.modelUsed || defaultModelId;

          const msgCost = computeCostFromMap(model, inputs, outputs, modelMap);

          threadCostUSD += msgCost;
          threadTokens += (inputs + outputs);
        });

        return {
          coverage: coverage.result(),
          threadId: thread._id,
          title: thread.title || "Untitled Conversation",
          createdAt: thread.createdAt,
          messageCount,
          threadTokens,
          costUsd: threadCostUSD
        };
      })
    );

    return {
      coverage: coverage.result(),
      ...threads,
      page: enrichedThreads
    };
  }
});

// ----------------------------------------------------
// FULL RESOLUTION REAL-TIME TELEMETRY ENGINE
// ----------------------------------------------------

export const getCompanyMetrics = adminQuery({
  args: { 
    companyId: v.id("companies"), 
    timeframe: v.union(v.literal("today"), v.literal("yesterday"), v.literal("7d"), v.literal("14d"), v.literal("30d"), v.literal("60d"), v.literal("90d"), v.literal("180d"), v.literal("365d"), v.literal("ytd"), v.literal("custom")),
    customStart: v.optional(v.number()),
    customEnd: v.optional(v.number())
  },
  returns: analyticsShapes.companyMetricsShape,
  handler: async (ctx, args) => {
    const coverage = createCoverage();
    const aiModelsFetch = await ctx.db.query("aiModels").take(MODEL_CATALOG_LIMIT);
    const { modelMap, defaultModelId } = buildModelCostContext(aiModelsFetch);
    await requireAnalyticsCompanyAccess(ctx, args.companyId);

    const { now, start: startDate, end: endDate } = resolveDateRange(args);
    const aggregationType = getAggregationType(startDate.getTime(), endDate.getTime());

    let totalMessages = 0;
    let totalTokens = 0;
    let totalInputTokens = 0;
    let totalOutputTokens = 0;
    let totalCostUsd = 0;
    const timelineMap = createTimelineMap(
      startDate,
      endDate,
      aggregationType,
      () => ({ cost: 0, messages: 0, internalMessages: 0, externalMessages: 0, inputTokens: 0, outputTokens: 0 })
    );

    const modelDistribution: Record<string, { name: string; cost: number; calls: number }> = {};
    const providerDistribution: Record<string, ProviderDistributionEntry> = {};

    const companyObj = await ctx.db.get(args.companyId);
    let mrr = 0;
    if (companyObj?.planId) {
       const planObj = await ctx.db.get(companyObj.planId);
       if (planObj && planObj.isActive) mrr = planObj.priceGBP || 0;
    }

    const agentLeaderboard: Record<string, { id: string; name: string; avatar: string; cost: number; interactions: number }> = {};
    agentLeaderboard["system_assistant"] = { id: "system_assistant", name: "Platform Assistant (Web)", avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=system_assistant", cost: 0, interactions: 0 };

    const companyUsers = coverage.cap("companyUsers", ANALYTICS_SCAN, await ctx.db.query("users").withIndex("by_company", (q) => q.eq("companyId", args.companyId)).take(ANALYTICS_SCAN + 1));
    const companyUserMap = new Map(companyUsers.map((u) => [u._id, u]));

    const startTimeStamp = startDate.getTime();
    const todayStartTs = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).getTime();
    const realStartTimeStamp = Math.max(startTimeStamp, todayStartTs);
    const endTimeStamp = endDate.getTime();

    // Bound Message and Tx retrieval natively to temporal bounds and indexes
    const companyScopedMessages = coverage.cap("companyScopedMessages", ANALYTICS_SCAN, await ctx.db.query("messages")
      .withIndex("by_company_role_created", q => q.eq("companyId", args.companyId).eq("role", "assistant").gte("createdAt", realStartTimeStamp))
      .filter(q => q.lte(q.field("createdAt"), endTimeStamp))
      .take(ANALYTICS_SCAN + 1));

    const periodRawMessages = companyScopedMessages;

    const periodAgentTxs = coverage.cap("periodAgentTxs", ANALYTICS_SCAN, await ctx.db.query("agentTransactions")
       .withIndex("by_company_created", q => q.eq("companyId", args.companyId).gte("createdAt", realStartTimeStamp))
       .filter(q => q.lte(q.field("createdAt"), endTimeStamp))
       .take(ANALYTICS_SCAN + 1));
    // Decisions' calls travel on their own rows, not on cost rows (`decisionLedger.ts`).
    const periodDecisionRuns = coverage.cap("periodDecisionRuns", ANALYTICS_SCAN, await decisionRunsBetween(ctx, {
       companyId: args.companyId, from: realStartTimeStamp, to: endTimeStamp, most: ANALYTICS_SCAN + 1,
    }));
    const decisionAgent = await decisionAgentId(ctx);
       
    const knowledgeDocs = coverage.cap("knowledgeDocs", ANALYTICS_SCAN, await ctx.db.query("knowledgeDocuments").withIndex("by_company", q => q.eq("companyId", args.companyId)).take(ANALYTICS_SCAN + 1));

    const userLeaderboard: Record<string, { id: string; name: string; image: string; email: string; cost: number; messages: number }> = {};
    for (const u of companyUsers) {
       userLeaderboard[u._id] = {
           id: u._id,
           name: u.name || "Unknown",
           image: u.image || "https://api.dicebear.com/7.x/notionists/svg",
           email: u.email || "",
           cost: 0,
           messages: 0
       };
    }
    const activePeriodUsers = new Set<string>();
    
    userLeaderboard["WIDGET_USER_GROUP"] = {
        id: "WIDGET_USER_GROUP",
        name: "Widget User",
        image: "https://api.dicebear.com/7.x/shapes/svg?seed=WidgetUser",
        email: "anonymous@widget",
        cost: 0,
        messages: 0
    };
    
    const unifiedInteractions: AnalyticsInteraction[] = [
       ...periodRawMessages.map((m) => ({
          userId: m.userId,
          widgetId: m.widgetId,
          companyId: m.companyId ?? args.companyId,
          agentId: m.agentId ?? SYSTEM_AGENT_ID,
          inputTokens: m.inputTokens || 0,
          outputTokens: m.outputTokens || 0,
          modelUsed: m.modelUsed || defaultModelId,
          providerKey: m.providerKey,
          providerModelId: m.providerModelId,
          createdAt: m.createdAt
       })),
       ...periodAgentTxs.map((t) => ({
          userId: t.userId,
          widgetId: undefined, // Txs don't have thread visibility easily, but they follow raw messages
          companyId: args.companyId,
          agentId: t.agentId,
          inputTokens: t.inputTokens || 0,
          outputTokens: t.outputTokens || 0,
          modelUsed: t.modelUsed || defaultModelId,
          providerKey: t.providerKey,
          providerModelId: t.providerModelId,
          createdAt: t.createdAt
       })),
       ...callsOf(periodDecisionRuns).map((call) => decisionCallInteraction(call, decisionAgent)),
    ];


    const snapshotStartTs = startDate.getTime();
    const snapshotStartDate = formatSnapshotDate(startDate);
    const todayDate = formatSnapshotDate(new Date(todayStartTs));
    const snapshots = coverage.cap("snapshots", ANALYTICS_SCAN, await ctx.db.query("analyticsDailySnapshots")
        .withIndex("by_company_date", q => q.eq("companyId", args.companyId).gte("date", snapshotStartDate))
        .filter(q => q.lt(q.field("date"), todayDate))
        .take(ANALYTICS_SCAN + 1));
        
    const validSnapshots = snapshots.filter(s => {
        const t = new Date(s.date).getTime();
        return t >= snapshotStartTs && t < todayStartTs;
    });

    validSnapshots.forEach(s => {
        totalMessages += s.metrics.totalMessages;
        totalTokens += (s.metrics.totalInputTokens + s.metrics.totalOutputTokens);
        totalInputTokens += s.metrics.totalInputTokens;
        totalOutputTokens += s.metrics.totalOutputTokens;
        totalCostUsd += s.metrics.costUsd;
        
        const dateGroup = formatAnalyticsDateGroup(new Date(s.date), aggregationType);

        if (!timelineMap[dateGroup]) timelineMap[dateGroup] = { cost: 0, messages: 0, internalMessages: 0, externalMessages: 0, inputTokens: 0, outputTokens: 0 };
        timelineMap[dateGroup].cost += s.metrics.costUsd;
        timelineMap[dateGroup].messages += s.metrics.totalMessages;
        timelineMap[dateGroup].internalMessages += s.metrics.totalMessages; 
        timelineMap[dateGroup].inputTokens += s.metrics.totalInputTokens;
        timelineMap[dateGroup].outputTokens += s.metrics.totalOutputTokens;

        if (s.leaderboards?.topAgents) {
            s.leaderboards.topAgents.forEach(a => {
                if (!agentLeaderboard[a.id]) {
                    agentLeaderboard[a.id] = {
                        id: a.id,
                        name: a.name,
                        avatar: a.avatar,
                        cost: 0,
                        interactions: 0
                    };
                }
                agentLeaderboard[a.id].cost += a.cost;
                agentLeaderboard[a.id].interactions += a.interactions;
            });
        }
        if (s.leaderboards?.topUsers) {
            s.leaderboards.topUsers.forEach((u) => {
                if (!userLeaderboard[u.id]) {
                    userLeaderboard[u.id] = {
                        id: u.id,
                        name: u.name || "Unknown",
                        image: u.image || "https://api.dicebear.com/7.x/notionists/svg",
                        email: u.email || "",
                        cost: 0,
                        messages: 0
                    };
                }
                userLeaderboard[u.id].cost += u.cost;
                userLeaderboard[u.id].messages += u.messages;
            });
        }
        // Models and providers together. Merging one and skipping the other
        // is what left the Provider Usage panel empty on every timeframe
        // longer than today.
        mergeSnapshotModelMetrics(s.modelMetrics, modelMap, modelDistribution, providerDistribution);
        if (s.uniqueUserIds) s.uniqueUserIds.forEach(id => activePeriodUsers.add(id));
    });


    for (const msg of unifiedInteractions) {
       const inputs = msg.inputTokens || 0;
       const outputs = msg.outputTokens || 0;
       const model = msg.modelUsed || msg.providerModelId || defaultModelId;
       const modelConfig = modelMap.get(model);
       const providerKey = msg.providerKey ?? modelConfig?.providerKey ?? "unknown";
       const msgCost = computeCostFromMap(model, inputs, outputs, modelMap);

       totalMessages += 1;
       totalTokens += (inputs + outputs);
       totalInputTokens += inputs;
       totalOutputTokens += outputs;
       totalCostUsd += msgCost;

       const dateGroup = formatAnalyticsDateGroup(new Date(msg.createdAt), aggregationType);

       if (!timelineMap[dateGroup]) timelineMap[dateGroup] = { cost: 0, messages: 0, internalMessages: 0, externalMessages: 0, inputTokens: 0, outputTokens: 0 };
       timelineMap[dateGroup].cost += msgCost;
       timelineMap[dateGroup].messages += 1;
       
       if (msg.widgetId) {
          timelineMap[dateGroup].externalMessages += 1;
       } else {
          timelineMap[dateGroup].internalMessages += 1;
       }
       
       timelineMap[dateGroup].inputTokens += inputs;
       timelineMap[dateGroup].outputTokens += outputs;

       if (!modelDistribution[model]) {
          modelDistribution[model] = { name: modelConfig?.friendlyName || modelConfig?.displayName || model, cost: 0, calls: 0 };
       }
       modelDistribution[model].cost += msgCost;
       modelDistribution[model].calls += 1;

       if (!providerDistribution[providerKey]) {
          providerDistribution[providerKey] = { providerKey, cost: 0, calls: 0 };
       }
       providerDistribution[providerKey].cost += msgCost;
       providerDistribution[providerKey].calls += 1;

       if (msg.userId) {
          activePeriodUsers.add(msg.userId);
          
          const isWidgetThread = !!msg.widgetId;
          const isRegistered = companyUserMap.has(msg.userId);
          const targetLeaderId = (isRegistered && !isWidgetThread) ? msg.userId : "WIDGET_USER_GROUP";
          
          if (!userLeaderboard[targetLeaderId]) {
             const userObj = companyUserMap.get(targetLeaderId as Id<"users">);
             userLeaderboard[targetLeaderId] = {
                id: targetLeaderId,
                name: userObj?.name || "Unknown",
                image: userObj?.image || "https://api.dicebear.com/7.x/notionists/svg",
                email: userObj?.email || "",
                cost: 0,
                messages: 0
             };
          }
          userLeaderboard[targetLeaderId].cost += msgCost;
          userLeaderboard[targetLeaderId].messages += 1;
       }

       if (msg.agentId) {
          if (!agentLeaderboard[msg.agentId]) {
             if (msg.agentId === "system_assistant") {
                agentLeaderboard[msg.agentId] = {
                   id: "system_assistant",
                   name: "Platform Assistant (Web)",
                   avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=system_assistant",
                   cost: 0,
                   interactions: 0
                };
             } else {
                 const agentObj = await ctx.db.get(msg.agentId);
                 agentLeaderboard[msg.agentId] = {
                    id: msg.agentId,
                    name: agentObj?.name || "Unknown Agent",
                    avatar: agentObj?.avatar || `https://api.dicebear.com/7.x/shapes/svg?seed=${msg.agentId}`,
                    cost: 0,
                    interactions: 0
                 };
             }
          }
          agentLeaderboard[msg.agentId].cost += msgCost;
          agentLeaderboard[msg.agentId].interactions += 1;
       }
    }

    const groups = daysOfGroups(startDate, endDate, aggregationType);
    const timeline = Object.keys(timelineMap).map(k => ({
       date: k,
       ...(groups.get(k) ?? {}),
       cost: Number(timelineMap[k].cost.toFixed(4)),
       messages: timelineMap[k].messages,
       internalMessages: timelineMap[k].internalMessages,
       externalMessages: timelineMap[k].externalMessages,
       inputTokens: timelineMap[k].inputTokens,
       outputTokens: timelineMap[k].outputTokens
    }));

    const topUsers = Object.values(userLeaderboard)
       .sort((a,b) => b.cost - a.cost)
       .slice(0, 10);

    const topAgents = Object.values(agentLeaderboard)
       .sort((a,b) => b.interactions - a.interactions)
       .slice(0, 10);

    const costPerActiveUser = activePeriodUsers.size > 0 ? (totalCostUsd / activePeriodUsers.size) : 0;
    const avgCostPerMessage = totalMessages > 0 ? (totalCostUsd / totalMessages) : 0;

    return {
       coverage: coverage.result(),
       timeline,
       aggregates: {
          activeUsers: activePeriodUsers.size,
          totalMessages,
          totalTokens,
          totalInputTokens,
          totalOutputTokens,
          totalCostUsd: Number(totalCostUsd.toFixed(4)),
          costPerActiveUser: Number(costPerActiveUser.toFixed(4)),
          avgCostPerMessage: Number(avgCostPerMessage.toFixed(4)),
          aggregationType,
          mrr: Number(mrr.toFixed(2)),
          knowledgeDocuments: knowledgeDocs.length,
          mau: 0
       },
       topUsers,
       topAgents,
       topCompanies: [] as CompanyLeaderboardEntry[],
       modelDistribution: Object.values(modelDistribution).sort((a,b) => b.cost - a.cost),
       providerDistribution: Object.values(providerDistribution).sort((a,b) => b.cost - a.cost),
    };
  }
});

export const getGlobalInventoryMetrics = superAdminQuery({
  args: {},
  returns: analyticsShapes.globalInventoryMetricsShape,
  handler: async (ctx) => {

    const rollup = await getGlobalInventoryRollup(ctx);

    return {
      aggregates: {
        mrr: rollup?.mrr ?? 0,
      },
      planDistribution: getPlanDistributionFromRollup(rollup),
      systemIntegrity: {
        totalProvisionedUsers: rollup?.totalProvisionedUsers ?? 0,
        totalProvisionedCompanies: rollup?.totalProvisionedCompanies ?? 0,
      }
    };
  }
});

export const getGlobalAnalytics = superAdminQuery({
  args: { 
    timeframe: v.union(v.literal("today"), v.literal("yesterday"), v.literal("7d"), v.literal("14d"), v.literal("30d"), v.literal("60d"), v.literal("90d"), v.literal("180d"), v.literal("365d"), v.literal("ytd"), v.literal("custom")),
    customStart: v.optional(v.number()),
    customEnd: v.optional(v.number())
  },
  returns: analyticsShapes.globalAnalyticsShape,
  handler: async (ctx, args) => {
    const coverage = createCoverage();
    const aiModelsFetch = await ctx.db.query("aiModels").take(MODEL_CATALOG_LIMIT);
    const { modelMap, defaultModelId } = buildModelCostContext(aiModelsFetch);

    const { now, start: startDate, end: endDate } = resolveDateRange(args);
    const aggregationType = getAggregationType(startDate.getTime(), endDate.getTime());

    const userMap = new Map<Id<"users">, Doc<"users"> | null>();
    const companyMap = new Map<Id<"companies">, Doc<"companies"> | null>();
    const agentMap = new Map<Id<"agents">, Doc<"agents"> | null>();
    const loadUser = async (userId: Id<"users">) => {
       if (!userMap.has(userId)) userMap.set(userId, await ctx.db.get(userId));
       return userMap.get(userId) ?? null;
    };
    const loadCompany = async (companyId: Id<"companies">) => {
       if (!companyMap.has(companyId)) companyMap.set(companyId, await ctx.db.get(companyId));
       return companyMap.get(companyId) ?? null;
    };
    const loadAgent = async (agentId: Id<"agents">) => {
       if (!agentMap.has(agentId)) agentMap.set(agentId, await ctx.db.get(agentId));
       return agentMap.get(agentId) ?? null;
    };

    let totalMessages = 0;
    let totalTokens = 0;
    let totalInputTokens = 0;
    let totalOutputTokens = 0;
    let totalCostUsd = 0;
    const timelineMap = createTimelineMap(
      startDate,
      endDate,
      aggregationType,
      () => ({ cost: 0, messages: 0, inputTokens: 0, outputTokens: 0 })
    );

    const modelDistribution: Record<string, { name: string; cost: number; calls: number }> = {};
    const providerDistribution: Record<string, ProviderDistributionEntry> = {};
    const companyLeaderboard: Record<string, { id: string; name: string; logo: string; cost: number; messages: number }> = {};

    const agentLeaderboard: Record<string, { id: string; name: string; avatar: string; cost: number; interactions: number }> = {};
    agentLeaderboard["system_assistant"] = { id: "system_assistant", name: "Platform Assistant (Web)", avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=system_assistant", cost: 0, interactions: 0 };
    
    const startTimeStamp = startDate.getTime();
    const todayStartTs = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).getTime();
    const realStartTimeStamp = Math.max(startTimeStamp, todayStartTs);
    const endTimeStamp = endDate.getTime();
    
    const periodRawMessages = coverage.cap("periodRawMessages", ANALYTICS_SCAN, await ctx.db.query("messages")
      .withIndex("by_role_created", q => q.eq("role", "assistant").gte("createdAt", realStartTimeStamp))
      .filter(q => q.lte(q.field("createdAt"), endTimeStamp))
      .take(ANALYTICS_SCAN + 1));
      
    const periodAgentTxs = coverage.cap("periodAgentTxs", ANALYTICS_SCAN, await ctx.db.query("agentTransactions")
      .withIndex("by_createdAt", q => q.gte("createdAt", realStartTimeStamp))
      .filter((q) => q.lte(q.field("createdAt"), endTimeStamp))
      .take(ANALYTICS_SCAN + 1));
    // Decisions' calls travel on their own rows, not on cost rows (`decisionLedger.ts`).
    const periodDecisionRuns = coverage.cap("periodDecisionRuns", ANALYTICS_SCAN, await decisionRunsBetween(ctx, {
      from: realStartTimeStamp, to: endTimeStamp, most: ANALYTICS_SCAN + 1,
    }));
    const decisionAgent = await decisionAgentId(ctx);
      
    // The month's users from the nightly totals' lists of each day's users, and
    // today's from today's own rows — not every row of thirty days, read on
    // every open (core-data-normalisation-plan.md §7.2, N9).
    const monthStartDate = formatSnapshotDate(new Date(todayStartTs - 29 * 24 * 60 * 60 * 1000));
    const monthSnapshots = coverage.cap("monthSnapshots", MONTH_DAYS, await ctx.db.query("analyticsDailySnapshots")
      .withIndex("by_type_date", q => q.eq("type", "global").gte("date", monthStartDate).lt("date", formatSnapshotDate(new Date(todayStartTs))))
      .take(MONTH_DAYS + 1));
    const mauSet = new Set<string>(monthSnapshots.flatMap((snapshot) => snapshot.uniqueUserIds ?? []));
    const todayMessages = coverage.cap("todayMessages", ANALYTICS_SCAN, await ctx.db.query("messages")
      .withIndex("by_role_created", q => q.eq("role", "assistant").gte("createdAt", todayStartTs))
      .take(ANALYTICS_SCAN + 1));
    for (const msg of todayMessages) {
       if (msg.userId) mauSet.add(msg.userId);
    }
    const todayTxs = coverage.cap("todayTxs", ANALYTICS_SCAN, await ctx.db.query("agentTransactions")
       .withIndex("by_createdAt", q => q.gte("createdAt", todayStartTs))
       .take(ANALYTICS_SCAN + 1));
    for (const tx of todayTxs) {
       if (tx.userId) mauSet.add(tx.userId);
    }

    const userLeaderboard: Record<string, { id: string; name: string; image: string; companyName: string; email: string; cost: number; messages: number }> = {};
    const activePeriodUsers = new Set<string>();
    
    userLeaderboard["WIDGET_USER_GROUP"] = {
        id: "WIDGET_USER_GROUP",
        name: "Widget User",
        image: "https://api.dicebear.com/7.x/shapes/svg?seed=WidgetUser",
        companyName: "External Web Traffic",
        email: "anonymous@widget",
        cost: 0,
        messages: 0
    };
    
    const unifiedInteractions: AnalyticsInteraction[] = [
       ...periodRawMessages.map((m) => ({
          userId: m.userId,
          widgetId: m.widgetId,
          companyId: m.companyId,
          agentId: m.agentId ?? SYSTEM_AGENT_ID,
          inputTokens: m.inputTokens || 0,
          outputTokens: m.outputTokens || 0,
          modelUsed: m.modelUsed || defaultModelId,
          providerKey: m.providerKey,
          providerModelId: m.providerModelId,
          createdAt: m.createdAt
       })),
       ...periodAgentTxs.map((t) => ({
          userId: t.userId,
          widgetId: undefined,
          companyId: t.companyId,
          agentId: t.agentId,
          inputTokens: t.inputTokens || 0,
          outputTokens: t.outputTokens || 0,
          modelUsed: t.modelUsed || defaultModelId,
          providerKey: t.providerKey,
          providerModelId: t.providerModelId,
          createdAt: t.createdAt
       })),
       ...callsOf(periodDecisionRuns).map((call) => decisionCallInteraction(call, decisionAgent)),
    ];


    const snapshotStartTs = startDate.getTime();
    const snapshotStartDate = formatSnapshotDate(startDate);
    const todayDate = formatSnapshotDate(new Date(todayStartTs));
    const snapshots = coverage.cap("snapshots", ANALYTICS_SCAN, await ctx.db.query("analyticsDailySnapshots")
        .withIndex("by_type_date", q => q.eq("type", "global").gte("date", snapshotStartDate))
        .filter(q => q.lt(q.field("date"), todayDate))
        .take(ANALYTICS_SCAN + 1));
        
    const validSnapshots = snapshots.filter(s => {
        const t = new Date(s.date).getTime();
        return t >= snapshotStartTs && t < todayStartTs;
    });

    validSnapshots.forEach(s => {
        totalMessages += s.metrics.totalMessages;
        totalTokens += (s.metrics.totalInputTokens + s.metrics.totalOutputTokens);
        totalInputTokens += s.metrics.totalInputTokens;
        totalOutputTokens += s.metrics.totalOutputTokens;
        totalCostUsd += s.metrics.costUsd;
        
        const dateGroup = formatAnalyticsDateGroup(new Date(s.date), aggregationType);

        if (!timelineMap[dateGroup]) timelineMap[dateGroup] = { cost: 0, messages: 0, inputTokens: 0, outputTokens: 0 };
        timelineMap[dateGroup].cost += s.metrics.costUsd;
        timelineMap[dateGroup].messages += s.metrics.totalMessages;
        timelineMap[dateGroup].inputTokens += s.metrics.totalInputTokens;
        timelineMap[dateGroup].outputTokens += s.metrics.totalOutputTokens;

        if (s.leaderboards?.topAgents) {
            s.leaderboards.topAgents.forEach(a => {
                if (!agentLeaderboard[a.id]) {
                    agentLeaderboard[a.id] = {
                        id: a.id,
                        name: a.name,
                        avatar: a.avatar,
                        cost: 0,
                        interactions: 0
                    };
                }
                agentLeaderboard[a.id].cost += a.cost;
                agentLeaderboard[a.id].interactions += a.interactions;
            });
        }
        if (s.leaderboards?.topUsers) {
            s.leaderboards.topUsers.forEach((u) => {
                if (!userLeaderboard[u.id]) {
                    userLeaderboard[u.id] = {
                        id: u.id,
                        name: u.name,
                        image: u.image,
                        email: u.email || "",
                        companyName: u.companyName || "Independent",
                        cost: 0,
                        messages: 0
                    };
                }
                userLeaderboard[u.id].cost += u.cost;
                userLeaderboard[u.id].messages += u.messages;
            });
        }
        // Models and providers together. Merging one and skipping the other
        // is what left the Provider Usage panel empty on every timeframe
        // longer than today.
        mergeSnapshotModelMetrics(s.modelMetrics, modelMap, modelDistribution, providerDistribution);
        if (s.uniqueUserIds) s.uniqueUserIds.forEach(id => activePeriodUsers.add(id));
    });

    const companySnaps = coverage.cap("companySnaps", ANALYTICS_SCAN, await ctx.db.query("analyticsDailySnapshots")
        .withIndex("by_type_date", q => q.eq("type", "company").gte("date", snapshotStartDate))
        .filter(q => q.lt(q.field("date"), todayDate))
        .take(ANALYTICS_SCAN + 1));
    companySnaps.filter(s => {
        const t = new Date(s.date).getTime();
        return t >= snapshotStartTs && t < todayStartTs;
    }).forEach(s => {
        if (s.companyId) {
            if (!companyLeaderboard[s.companyId]) {
                companyLeaderboard[s.companyId] = { id: s.companyId, name: "Unknown Company", logo: "", cost: 0, messages: 0 };
            }
            companyLeaderboard[s.companyId].cost += s.metrics.costUsd;
            companyLeaderboard[s.companyId].messages += s.metrics.totalMessages;
        }
    });


    for (const msg of unifiedInteractions) {
       const inputs = msg.inputTokens || 0;
       const outputs = msg.outputTokens || 0;
       const model = msg.modelUsed || msg.providerModelId || defaultModelId;
       const modelObj = modelMap.get(model);
       const providerKey = msg.providerKey ?? modelObj?.providerKey ?? "unknown";
       const msgCost = computeCostFromMap(model, inputs, outputs, modelMap);

       totalMessages += 1;
       totalTokens += (inputs + outputs);
       totalInputTokens += inputs;
       totalOutputTokens += outputs;
       totalCostUsd += msgCost;

       const dateGroup = formatAnalyticsDateGroup(new Date(msg.createdAt), aggregationType);

       if (!timelineMap[dateGroup]) timelineMap[dateGroup] = { cost: 0, messages: 0, inputTokens: 0, outputTokens: 0 };
       timelineMap[dateGroup].cost += msgCost;
       timelineMap[dateGroup].messages += 1;
       timelineMap[dateGroup].inputTokens += inputs;
       timelineMap[dateGroup].outputTokens += outputs;

       if (modelObj) {
           if (!modelDistribution[model]) {
              modelDistribution[model] = { name: modelObj.friendlyName || modelObj.displayName || model, cost: 0, calls: 0 };
           }
           modelDistribution[model].cost += msgCost;
           modelDistribution[model].calls += 1;
       }

       if (!providerDistribution[providerKey]) {
          providerDistribution[providerKey] = { providerKey, cost: 0, calls: 0 };
       }
       providerDistribution[providerKey].cost += msgCost;
       providerDistribution[providerKey].calls += 1;

       if (msg.userId) {
          activePeriodUsers.add(msg.userId);
          const userObj = await loadUser(msg.userId);
          
          const isWidgetThread = !!msg.widgetId;
          const isRegistered = !!userObj;
          const targetLeaderId = (isRegistered && !isWidgetThread) ? msg.userId : "WIDGET_USER_GROUP";
          
          if (!userLeaderboard[targetLeaderId]) {
             const companyId = msg.companyId ?? userObj?.companyId;
             const compObj = companyId ? await loadCompany(companyId) : null;
             userLeaderboard[targetLeaderId] = {
                id: targetLeaderId,
                name: userObj?.name || "Unknown",
                image: userObj?.image || "https://api.dicebear.com/7.x/notionists/svg",
                email: userObj?.email || "",
                companyName: compObj?.name || "Independent",
                cost: 0,
                messages: 0
             };
          }
          userLeaderboard[targetLeaderId].cost += msgCost;
          userLeaderboard[targetLeaderId].messages += 1;
       }

       const activeCompanyId = msg.companyId || (msg.userId ? (await loadUser(msg.userId))?.companyId : undefined);
       if (activeCompanyId) {
          if (!companyLeaderboard[activeCompanyId]) {
             const compObj = await loadCompany(activeCompanyId);
             companyLeaderboard[activeCompanyId] = {
                id: activeCompanyId,
                name: compObj?.name || "Unknown Company",
                logo: compObj?.logo || "",
                cost: 0,
                messages: 0
             };
          }
          companyLeaderboard[activeCompanyId].cost += msgCost;
          companyLeaderboard[activeCompanyId].messages += 1;
       }

       if (msg.agentId) {
          if (!agentLeaderboard[msg.agentId]) {
             if (msg.agentId === "system_assistant") {
                agentLeaderboard[msg.agentId] = {
                   id: "system_assistant",
                   name: "Platform Assistant (Web)",
                   avatar: "https://api.dicebear.com/7.x/bottts/svg?seed=system_assistant",
                   cost: 0,
                   interactions: 0
                };
             } else {
                 const agentObj = await loadAgent(msg.agentId);
                 agentLeaderboard[msg.agentId] = {
                    id: msg.agentId,
                    name: agentObj?.name || "Unknown Agent",
                    avatar: agentObj?.avatar || `https://api.dicebear.com/7.x/shapes/svg?seed=${msg.agentId}`,
                    cost: 0,
                    interactions: 0
                 };
             }
          }
          agentLeaderboard[msg.agentId].cost += msgCost;
          agentLeaderboard[msg.agentId].interactions += 1;
       }
    }

    const groups = daysOfGroups(startDate, endDate, aggregationType);
    const timeline = Object.keys(timelineMap).map(k => ({
       date: k,
       ...(groups.get(k) ?? {}),
       cost: Number(timelineMap[k].cost.toFixed(4)),
       messages: timelineMap[k].messages,
       inputTokens: timelineMap[k].inputTokens,
       outputTokens: timelineMap[k].outputTokens
    }));

    for (const company of Object.values(companyLeaderboard)) {
       if (company.name === "Unknown Company") {
          const companyObj = await loadCompany(company.id as Id<"companies">);
          company.name = companyObj?.name || "Unknown Company";
          company.logo = companyObj?.logo || "";
       }
    }

    const topCompanies = Object.values(companyLeaderboard)
       .sort((a,b) => b.cost - a.cost)
       .slice(0, 10);
       
    const topUsers = Object.values(userLeaderboard)
       .sort((a,b) => b.cost - a.cost)
       .slice(0, 10);

    const topAgents = Object.values(agentLeaderboard)
       .sort((a,b) => b.cost - a.cost)
       .slice(0, 10);

    const costPerActiveUser = activePeriodUsers.size > 0 ? (totalCostUsd / activePeriodUsers.size) : 0;
    const avgCostPerMessage = totalMessages > 0 ? (totalCostUsd / totalMessages) : 0;
    const modelBreakdown = Object.values(modelDistribution).sort((a,b) => b.cost - a.cost);
    const providerBreakdown = Object.values(providerDistribution).sort((a,b) => b.cost - a.cost);

    return {
       coverage: coverage.result(),
       timeline,
       aggregates: {
          activeUsers: activePeriodUsers.size,
          mau: mauSet.size,
          totalMessages,
          totalTokens,
          totalInputTokens,
          totalOutputTokens,
          totalCostUsd: Number(totalCostUsd.toFixed(4)),
          costPerActiveUser: Number(costPerActiveUser.toFixed(4)),
          avgCostPerMessage: Number(avgCostPerMessage.toFixed(4)),
          aggregationType
       },
       topCompanies,
       topUsers,
       topAgents,
       modelDistribution: modelBreakdown,
       providerDistribution: providerBreakdown,
       planDistribution: [],
       systemIntegrity: undefined
    };
  }
});


export const debugTime = internalQuery({
  args: {},
  handler: async (ctx) => {
    const rawAgentTxs = await ctx.db.query("agentTransactions").order("desc").take(5);
    return rawAgentTxs.map(t => ({ id: t._id, userId: t.userId, tokens: t.inputTokens }));
  }
});


export const debugDb = internalQuery({
  args: {},
  handler: async (ctx) => {
    const plans = await ctx.db.query("plans").take(20);
    const companies = await ctx.db.query("companies").take(20);
    return { plans, companies };
  }
});
