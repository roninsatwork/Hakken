import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import { api, internal } from "./_generated/api";
import { detachCompanySchedules } from "./scheduler";
import schema from "./schema";
import { monthlyCollectionInterval } from "./utils/collectionDay";

// Error text standardised to "Unauthorized" when these moved to the shared
// superAdmin builders. No client depends on the old wording, and a uniform
// message avoids hinting at which subsystem rejected the caller.
describe("Scheduler Authorization", () => {
  test("standard users cannot manage schedules but super admins can create one", async () => {
    const t = convexTest(schema, import.meta.glob("./**/*.*s"));

    const { userId, superAdminId, workflowId } = await t.run(async (ctx) => {
      const userId = await ctx.db.insert("users", {
        email: "user@example.com",
        role: "USER",
      });
      const superAdminId = await ctx.db.insert("users", {
        email: "super@example.com",
        role: "SUPER_ADMIN",
      });
      const workflowId = await ctx.db.insert("workflows", {
        name: "Scheduled Workflow",
        isActive: true,
        triggerType: "MANUAL",
        createdBy: superAdminId,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });

      return { userId, superAdminId, workflowId };
    });

    const userClient = t.withIdentity({ subject: userId });
    const superAdminClient = t.withIdentity({ subject: superAdminId });

    await expect(userClient.query(api.scheduler.getSchedules)).rejects.toThrow("Unauthorized");

    await expect(
      userClient.mutation(api.scheduler.createSchedule, {
        name: "Rogue Schedule",
        workflowId,
        intervalStr: "daily",
        isActive: true,
      })
    ).rejects.toThrow("Unauthorized");

    const scheduleId = await superAdminClient.mutation(api.scheduler.createSchedule, {
      name: "Daily Workflow",
      workflowId,
      intervalStr: "daily",
      isActive: true,
    });
    const schedule = await t.run(async (ctx) => await ctx.db.get(scheduleId));

    expect(schedule?.createdBy).toBe(superAdminId);
    expect(schedule?.workflowId).toBe(workflowId);
    expect(schedule?.nextRunAt).toEqual(expect.any(Number));
  });

  test("super admins can update, toggle, delete, manually run, and inspect schedules and executions", async () => {
    const t = convexTest(schema, import.meta.glob("./**/*.*s"));

    const { superAdminId, workflowId, agentId, agentWithNoJobId } = await t.run(async (ctx) => {
      const superAdminId = await ctx.db.insert("users", {
        name: "Super Admin",
        email: "super@example.com",
        role: "SUPER_ADMIN",
        createdAt: Date.now(),
      });
      const workflowId = await ctx.db.insert("workflows", {
        name: "Scheduled Workflow",
        isActive: true,
        triggerType: "MANUAL",
        createdBy: superAdminId,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
      const agentId = await ctx.db.insert("agents", {
        name: "Scheduled Agent",
        modelId: "safe-model",
        thinkingMode: false,
        isActive: true,
        // What it should do. An agent without one cannot be started by the
        // button at all, which is the case asserted further down.
        standingObjective: "Collect new listings and file them.",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
      const agentWithNoJobId = await ctx.db.insert("agents", {
        name: "Agent With No Job",
        modelId: "safe-model",
        thinkingMode: false,
        isActive: true,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });

      return { superAdminId, workflowId, agentId, agentWithNoJobId };
    });

    const superAdminClient = t.withIdentity({ subject: superAdminId });

    await expect(
      superAdminClient.mutation(api.scheduler.createSchedule, {
        name: "Missing Target",
        intervalStr: "daily",
        isActive: true,
      })
    ).rejects.toThrow("Must select a target payload");

    const workflowScheduleId = await superAdminClient.mutation(api.scheduler.createSchedule, {
      name: "Daily Workflow",
      workflowId,
      intervalStr: "daily",
      isActive: true,
    });
    const agentScheduleId = await superAdminClient.mutation(api.scheduler.createSchedule, {
      name: "Weekly Agent",
      agentId,
      intervalStr: "weekly",
      isActive: false,
    });

    const schedules = await superAdminClient.query(api.scheduler.getSchedules, {});
    expect(schedules.map((schedule) => schedule.targetName)).toEqual(["Scheduled Agent", "Scheduled Workflow"]);
    expect(await superAdminClient.query(api.scheduler.getSchedule, { scheduleId: workflowScheduleId })).toMatchObject({
      name: "Daily Workflow",
      workflowId,
      nextRunAt: expect.any(Number),
    });

    await expect(
      superAdminClient.mutation(api.scheduler.updateSchedule, {
        scheduleId: workflowScheduleId,
        name: "Updated Agent Schedule",
        agentId,
        intervalStr: "monthly",
        isActive: false,
      })
    ).resolves.toBe(true);
    await expect(
      superAdminClient.mutation(api.scheduler.updateSchedule, {
        scheduleId: workflowScheduleId,
        name: "Missing Target",
        intervalStr: "monthly",
        isActive: false,
      })
    ).rejects.toThrow("Must select a target payload");
    await expect(superAdminClient.mutation(api.scheduler.toggleSchedule, { scheduleId: workflowScheduleId, isActive: true })).resolves.toBe(
      true
    );
    expect(await superAdminClient.query(api.scheduler.getSchedule, { scheduleId: workflowScheduleId })).toMatchObject({
      isActive: true,
      nextRunAt: expect.any(Number),
    });

    await expect(superAdminClient.mutation(api.scheduler.manualRunSchedule, {})).rejects.toThrow(
      "Cannot run: no target specified."
    );

    // A super admin has no company of their own, so a run started while
    // impersonating one used to carry no workspace at all — and every
    // tenant-scoped tool in it then failed with "this run has none", from a
    // screen that was plainly inside a workspace at the time.
    const impersonatedCompanyId = await t.run(async (ctx) => {
      const companyId = await ctx.db.insert("companies", {
        name: "Impersonated Co",
        createdAt: Date.now(),
      });
      await ctx.db.patch(superAdminId, { impersonatingCompanyId: companyId });
      return companyId;
    });

    const impersonatedExecutionId = await superAdminClient.mutation(
      api.scheduler.manualRunSchedule,
      { agentId }
    );
    const impersonatedRun = await t.run(async (ctx) => {
      const execution = await ctx.db.get(impersonatedExecutionId);
      return execution?.agentRunId ? await ctx.db.get(execution.agentRunId) : null;
    });
    expect(impersonatedRun).toMatchObject({ companyId: impersonatedCompanyId });

    // The run record and the dispatch were written separately and only one of
    // them was fixed first, so the run carried the workspace while the engine
    // it handed off to did not. Both are asserted.
    const dispatched = await t.run(async (ctx) => {
      const scheduled = await ctx.db.system.query("_scheduled_functions").collect();
      return scheduled.find((entry) => entry.name.includes("runTriggeredAgentObjective"));
    });
    expect(dispatched?.args?.[0]).toMatchObject({ companyId: impersonatedCompanyId });

    await t.run(async (ctx) => {
      await ctx.db.patch(superAdminId, { impersonatingCompanyId: undefined });
    });

    // Run runs. An agent with no job line of its own is started on what it
    // says it is for, rather than refused — the refusal is what put a "what
    // should it do?" form in front of the button (Anthony, 2026-08-20).
    // It used to be sent its own database id as the instruction.
    const noJobExecutionId = await superAdminClient.mutation(api.scheduler.manualRunSchedule, {
      agentId: agentWithNoJobId,
    });
    expect(noJobExecutionId).toBeTruthy();
    const executionId = await superAdminClient.mutation(api.scheduler.manualRunSchedule, { workflowId });
    const agentExecutionId = await superAdminClient.mutation(api.scheduler.manualRunSchedule, { agentId });
    await t.mutation(internal.scheduler.completeSimulation, { executionId, success: false });

    const executions = await superAdminClient.query(api.scheduler.getWorkflowExecutions, {
      paginationOpts: { numItems: 20, cursor: null },
    });
    const execution = await superAdminClient.query(api.scheduler.getWorkflowExecution, { executionId });
    const agentExecution = await superAdminClient.query(api.scheduler.getWorkflowExecution, { executionId: agentExecutionId });
    const agentRun = await t.run(async (ctx) => {
      if (!agentExecution?.agentRunId) return null;
      return await ctx.db.get(agentExecution.agentRunId);
    });

    expect(executions.page.some((entry) => entry._id === executionId)).toBe(true);
    expect(executions.page.some((entry) => entry._id === agentExecutionId)).toBe(true);
    expect(execution).toMatchObject({
      _id: executionId,
      status: "FAILED",
      workflowName: "Scheduled Workflow",
      startedByName: "Super Admin",
    });
    expect(agentExecution).toMatchObject({
      _id: agentExecutionId,
      agentId,
      agentRunId: expect.any(String),
      status: "RUNNING",
      startedByName: "Super Admin",
    });
    expect(agentRun).toMatchObject({
      agentId,
      triggerType: "MANUAL",
      status: "QUEUED",
      userId: superAdminId,
      objective: "Collect new listings and file them.",
    });
    expect(execution?.state).toBe(JSON.stringify({ note: "Autonomous backend heartbeat succeeded." }));
    expect(execution?.steps).toEqual([]);

    await expect(superAdminClient.mutation(api.scheduler.deleteSchedule, { scheduleId: agentScheduleId })).resolves.toBe(true);
    expect(await superAdminClient.query(api.scheduler.getSchedule, { scheduleId: agentScheduleId })).toBeNull();
  });

  test("due agent schedules create linked durable agent runs", async () => {
    const t = convexTest(schema, import.meta.glob("./**/*.*s"));

    const { scheduleId, agentId, superAdminId } = await t.run(async (ctx) => {
      const superAdminId = await ctx.db.insert("users", {
        name: "Super Admin",
        email: "super@example.com",
        role: "SUPER_ADMIN",
        createdAt: Date.now(),
      });
      const agentId = await ctx.db.insert("agents", {
        name: "Scheduled Agent",
        modelId: "safe-model",
        thinkingMode: false,
        isActive: true,
        standingObjective: "Collect the listings from the saved search and file them.",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
      const scheduleId = await ctx.db.insert("schedules", {
        name: "Daily Agent",
        agentId,
        intervalStr: "daily",
        isActive: true,
        nextRunAt: Date.now() - 1000,
        createdAt: Date.now() - 2000,
        createdBy: superAdminId,
      });

      return { scheduleId, agentId, superAdminId };
    });

    await t.mutation(internal.workflowEngine.scheduleDispatcher, {});

    const state = await t.run(async (ctx) => {
      const schedule = await ctx.db.get(scheduleId);
      const runs = (await ctx.db.query("agentRuns").collect()).filter((run) => run.scheduleId === scheduleId);
      const executions = await ctx.db.query("workflowExecutions").withIndex("by_startedAt").collect();

      return { schedule, runs, executions };
    });

    expect(state.schedule).toMatchObject({
      lastRunTs: expect.any(Number),
      nextRunAt: expect.any(Number),
    });
    expect(state.runs).toHaveLength(1);
    expect(state.runs[0]).toMatchObject({
      agentId,
      scheduleId,
      triggerType: "SCHEDULE",
      status: "QUEUED",
      userId: superAdminId,
      // The agent's standing job, not the schedule's name. The name is a
      // label; sending it as the objective woke the agent with nothing to do.
      objective: "Collect the listings from the saved search and file them.",
      title: "Daily Agent",
    });
    expect(state.executions.some((execution) => execution.agentRunId === state.runs[0]._id)).toBe(true);
  });

  test("a scheduled agent with no standing job is still started, on what it is for", async () => {
    const t = convexTest(schema, import.meta.glob("./**/*.*s"));

    const { scheduleId } = await t.run(async (ctx) => {
      const superAdminId = await ctx.db.insert("users", {
        name: "Super Admin",
        email: "super@example.com",
        role: "SUPER_ADMIN",
        createdAt: Date.now(),
      });
      const agentId = await ctx.db.insert("agents", {
        name: "Jobless Agent",
        description: "Watches the mailbox and files what arrives.",
        modelId: "safe-model",
        thinkingMode: false,
        isActive: true,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
      const scheduleId = await ctx.db.insert("schedules", {
        name: "Nightly",
        agentId,
        intervalStr: "daily",
        isActive: true,
        nextRunAt: Date.now() - 1000,
        createdAt: Date.now() - 2000,
        createdBy: superAdminId,
      });
      return { scheduleId };
    });

    await t.mutation(internal.workflowEngine.scheduleDispatcher, {});

    const { schedule, runs } = await t.run(async (ctx) => ({
      schedule: await ctx.db.get(scheduleId),
      runs: (await ctx.db.query("agentRuns").collect()).filter((run) => run.scheduleId === scheduleId),
    }));

    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({
      status: "QUEUED",
      // What it is for, never the schedule's name — that is a label.
      objective: "Watches the mailbox and files what arrives.",
      title: "Nightly",
    });
    expect(schedule?.nextRunAt).toBeGreaterThan(Date.now());
  });

  test("schedule and execution admin lists stay bounded and newest first", async () => {
    const t = convexTest(schema, import.meta.glob("./**/*.*s"));

    const { superAdminId, workflowId } = await t.run(async (ctx) => {
      const superAdminId = await ctx.db.insert("users", {
        name: "Super Admin",
        email: "super@example.com",
        role: "SUPER_ADMIN",
        createdAt: Date.now(),
      });
      const workflowId = await ctx.db.insert("workflows", {
        name: "High Volume Workflow",
        isActive: true,
        triggerType: "MANUAL",
        createdBy: superAdminId,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });

      for (let i = 0; i < 120; i += 1) {
        await ctx.db.insert("schedules", {
          name: `Schedule ${i}`,
          workflowId,
          intervalStr: "daily",
          isActive: true,
          createdAt: i,
          createdBy: superAdminId,
        });
      }

      for (let i = 0; i < 75; i += 1) {
        await ctx.db.insert("workflowExecutions", {
          workflowId,
          triggerType: "MANUAL",
          status: "SUCCESS",
          startedAt: i,
          completedAt: i + 1,
          startedBy: superAdminId,
        });
      }

      return { superAdminId, workflowId };
    });

    const superAdminClient = t.withIdentity({ subject: superAdminId });

    const schedules = await superAdminClient.query(api.scheduler.getSchedules, {});
    expect(schedules).toHaveLength(100);
    expect(schedules[0]).toMatchObject({ name: "Schedule 119", workflowName: "High Volume Workflow" });
    expect(schedules.at(-1)).toMatchObject({ name: "Schedule 20" });

    // Paginated now, because the executions screen needs to page rather than be
    // handed a fixed slice of the newest fifty.
    const executions = await superAdminClient.query(api.scheduler.getWorkflowExecutions, {
      paginationOpts: { numItems: 50, cursor: null },
    });
    expect(executions.page).toHaveLength(50);
    expect(executions.isDone).toBe(false);
    expect(executions.page[0]).toMatchObject({
      workflowId,
      workflowName: "High Volume Workflow",
      startedByName: "Super Admin",
      startedAt: 74,
    });
    expect(executions.page.at(-1)).toMatchObject({ startedAt: 25 });

    const nextPage = await superAdminClient.query(api.scheduler.getWorkflowExecutions, {
      paginationOpts: { numItems: 50, cursor: executions.continueCursor },
    });
    expect(nextPage.page.length).toBeGreaterThan(0);
  });

  test("dispatcher reads due active schedules and advances nextRunAt", async () => {
    const t = convexTest(schema, import.meta.glob("./**/*.*s"));

    const { dueScheduleId, futureScheduleId, dueAgentScheduleId } = await t.run(async (ctx) => {
      const superAdminId = await ctx.db.insert("users", {
        name: "Super Admin",
        email: "super@example.com",
        role: "SUPER_ADMIN",
        createdAt: Date.now(),
      });
      const dueWorkflowId = await ctx.db.insert("workflows", {
        name: "Due Workflow",
        isActive: true,
        triggerType: "SCHEDULE",
        nodes: JSON.stringify([{ id: "start", type: "triggerNode" }]),
        createdBy: superAdminId,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
      const futureWorkflowId = await ctx.db.insert("workflows", {
        name: "Future Workflow",
        isActive: true,
        triggerType: "SCHEDULE",
        nodes: JSON.stringify([{ id: "start", type: "triggerNode" }]),
        createdBy: superAdminId,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
      const dueAgentId = await ctx.db.insert("agents", {
        name: "Due Agent",
        modelId: "safe-model",
        thinkingMode: false,
        isActive: true,
        standingObjective: "Check the mailbox and file anything new.",
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });

      const dueScheduleId = await ctx.db.insert("schedules", {
        name: "Due",
        workflowId: dueWorkflowId,
        intervalStr: "hourly",
        isActive: true,
        nextRunAt: Date.now() - 1_000,
        createdAt: 1,
        createdBy: superAdminId,
      });
      const futureScheduleId = await ctx.db.insert("schedules", {
        name: "Future",
        workflowId: futureWorkflowId,
        intervalStr: "hourly",
        isActive: true,
        nextRunAt: Date.now() + 60 * 60 * 1000,
        createdAt: 2,
        createdBy: superAdminId,
      });
      const dueAgentScheduleId = await ctx.db.insert("schedules", {
        name: "Due Agent",
        agentId: dueAgentId,
        intervalStr: "hourly",
        isActive: true,
        nextRunAt: Date.now() - 1_000,
        createdAt: 3,
        createdBy: superAdminId,
      });

      return { dueScheduleId, futureScheduleId, dueAgentScheduleId };
    });

    await t.mutation(internal.workflowEngine.scheduleDispatcher, {});

    const { dueSchedule, futureSchedule, dueAgentSchedule, executions } = await t.run(async (ctx) => ({
      dueSchedule: await ctx.db.get(dueScheduleId),
      futureSchedule: await ctx.db.get(futureScheduleId),
      dueAgentSchedule: await ctx.db.get(dueAgentScheduleId),
      executions: await ctx.db.query("workflowExecutions").collect(),
    }));

    expect(executions).toHaveLength(2);
    expect(executions.some((execution) => execution.agentId)).toBe(true);
    expect(dueSchedule?.lastRunTs).toEqual(expect.any(Number));
    expect(dueSchedule?.nextRunAt).toBeGreaterThan(Date.now());
    expect(dueAgentSchedule?.lastRunTs).toEqual(expect.any(Number));
    expect(dueAgentSchedule?.nextRunAt).toBeGreaterThan(Date.now());
    expect(futureSchedule?.lastRunTs).toBeUndefined();
  });
  test("a workflow halted on an approval is findable and counted", async () => {
    // Every workflowExecutionSteps index was prefixed by executionId, so "all
    // steps awaiting approval" was not an answerable question — which is part of
    // why a halted workflow was invisible to every screen and every health signal.
    const t = convexTest(schema, import.meta.glob("./**/*.*s"));

    const { superAdminId, haltedExecutionId } = await t.run(async (ctx) => {
      const superAdminId = await ctx.db.insert("users", {
        email: "halted-list@test.com",
        role: "SUPER_ADMIN",
        name: "Super Admin",
      });
      const workflowId = await ctx.db.insert("workflows", {
        name: "Halted Workflow",
        isActive: true,
        triggerType: "MANUAL",
        nodes: JSON.stringify([{ id: "approval", type: "approvalNode" }]),
        edges: JSON.stringify([]),
        createdBy: superAdminId,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });

      const seedExecution = async (status: "RUNNING" | "SUCCESS", halted: boolean) => {
        const executionId = await ctx.db.insert("workflowExecutions", {
          workflowId,
          status,
          triggerType: "MANUAL",
          startedAt: Date.now(),
          startedBy: superAdminId,
        });
        await ctx.db.insert("workflowExecutionSteps", {
          executionId,
          nodeId: "approval",
          input: "{}",
          status: halted ? "PENDING_APPROVAL" : "SUCCESS",
          startedAt: Date.now(),
        });
        return executionId;
      };

      const haltedExecutionId = await seedExecution("RUNNING", true);
      // A second halted step on the same execution: the badge counts workflows
      // needing attention, not steps.
      await ctx.db.insert("workflowExecutionSteps", {
        executionId: haltedExecutionId,
        nodeId: "approval-two",
        input: "{}",
        status: "PENDING_APPROVAL",
        startedAt: Date.now(),
      });
      await seedExecution("SUCCESS", false);

      return { superAdminId, haltedExecutionId };
    });

    const client = t.withIdentity({ subject: superAdminId });

    expect(await client.query(api.scheduler.getPendingWorkflowApprovalCount, {}))
      .toEqual({ count: 1, atLimit: false });

    const executions = await client.query(api.scheduler.getWorkflowExecutions, {
      paginationOpts: { numItems: 20, cursor: null },
    });
    const halted = executions.page.find((entry) => entry._id === haltedExecutionId);
    const finished = executions.page.find((entry) => entry._id !== haltedExecutionId);

    // The row says it needs acting on rather than merely reading.
    expect(halted?.awaitingApprovalNodeId).toBe("approval");
    expect(finished?.awaitingApprovalNodeId).toBeUndefined();
  });
});

/**
 * A company's Collection schedule is a setting the DataForSEO Planner reads,
 * not an alarm. Two agents, two agent schedules (Anthony, 2026-09-25): until
 * then each company's row named the Collector and the dispatcher woke it per
 * company, which sent a queue nothing had filled.
 */
describe("a company's Collection schedule", () => {
  const MONTHLY = JSON.stringify({
    version: 2, kind: "recurring", cadence: "monthly", dayOfMonth: 1, timeLocal: "02:10", timezone: "Europe/Madrid",
  });
  const DAILY = JSON.stringify({ version: 2, kind: "recurring", cadence: "daily", timeLocal: "01:00", timezone: "Europe/Madrid" });

  async function setup() {
    const t = convexTest(schema, import.meta.glob("./**/*.*s"));
    const ids = await t.run(async (ctx) => {
      const superAdminId = await ctx.db.insert("users", {
        name: "Super Admin", email: "super@example.com", role: "SUPER_ADMIN", createdAt: Date.now(),
      });
      const collectorId = await ctx.db.insert("agents", {
        name: "DataForSEO Agent Collector", modelId: "safe-model", thinkingMode: false, isActive: true,
        systemKey: "DATAFORSEO_COLLECTOR", createdAt: Date.now(), updatedAt: Date.now(),
      });
      const companyId = await ctx.db.insert("companies", { name: "Korda", createdAt: Date.now() });
      return { superAdminId, collectorId, companyId };
    });
    return { t, ...ids, admin: t.withIdentity({ subject: ids.superAdminId }) };
  }

  test("is saved with no agent and no next run, and is not listed among the schedules", async () => {
    const { t, admin, companyId } = await setup();

    const scheduleId = await admin.mutation(api.scheduler.saveCompanySchedule, {
      companyId, name: "SEO data — Korda", intervalStr: MONTHLY, isActive: true,
    });

    const saved = await t.run(async (ctx) => await ctx.db.get(scheduleId));
    expect(saved).toMatchObject({ companyId, intervalStr: MONTHLY, isActive: true });
    expect(saved?.agentId).toBeUndefined();
    expect(saved?.nextRunAt).toBeUndefined();
    // Its own screen still finds it; the Schedules list does not.
    expect(await admin.query(api.scheduler.getCompanySchedule, { companyId })).toMatchObject({ _id: scheduleId });
    expect(await admin.query(api.scheduler.getSchedules, {})).toEqual([]);
  });

  test("saving one left over from the Collector takes the Collector off and keeps what was chosen", async () => {
    const { t, admin, companyId, collectorId, superAdminId } = await setup();
    const scheduleId = await t.run(async (ctx) => await ctx.db.insert("schedules", {
      name: "SEO data — Korda", agentId: collectorId, companyId, intervalStr: DAILY, isActive: true,
      nextRunAt: Date.now() + 60_000, createdAt: Date.now(), createdBy: superAdminId,
    }));

    await expect(admin.mutation(api.scheduler.saveCompanySchedule, {
      companyId, name: "ignored for an existing row", intervalStr: MONTHLY, isActive: false,
    })).resolves.toBe(scheduleId);

    const saved = await t.run(async (ctx) => await ctx.db.get(scheduleId));
    expect(saved).toMatchObject({ name: "SEO data — Korda", companyId, intervalStr: MONTHLY, isActive: false });
    expect(saved?.agentId).toBeUndefined();
    expect(saved?.nextRunAt).toBeUndefined();
    expect(await t.run(async (ctx) => await ctx.db.query("schedules").collect())).toHaveLength(1);
  });

  test("refuses anything but once a month, on a day from 1 to 28", async () => {
    // Monthly only since 2026-11-30 (monthly-collection-plan-2026-11-30.md).
    const { admin, companyId } = await setup();
    const save = (intervalStr: string) => admin.mutation(api.scheduler.saveCompanySchedule, {
      companyId, name: "SEO data — Korda", intervalStr, isActive: true,
    });

    for (const intervalStr of [
      JSON.stringify({ version: 2, kind: "recurring", cadence: "hourly", everyHours: 1, startTimeLocal: "00:00", timezone: "UTC" }),
      JSON.stringify({ version: 2, kind: "recurring", cadence: "weekly", dayOfWeek: 1, timeLocal: "02:00", timezone: "UTC" }),
      JSON.stringify({ version: 2, kind: "recurring", cadence: "monthly", dayOfMonth: 30, timeLocal: "00:00", timezone: "Europe/London" }),
    ]) {
      await expect(save(intervalStr)).rejects.toThrow("once a month, on a day from 1 to 28");
    }
  });

  test("saving the switch alone keeps the day, and a new row starts on the 1st", async () => {
    const { t, admin, companyId } = await setup();
    const rowId = await admin.mutation(api.scheduler.saveCompanySchedule, { companyId, name: "SEO data — Korda", isActive: false });
    expect(await t.run(async (ctx) => await ctx.db.get(rowId))).toMatchObject({ isActive: false, intervalStr: monthlyCollectionInterval(1) });

    await admin.mutation(api.scheduler.saveCompanySchedule, { companyId, name: "SEO data — Korda", intervalStr: monthlyCollectionInterval(14), isActive: true });
    await admin.mutation(api.scheduler.saveCompanySchedule, { companyId, name: "SEO data — Korda", isActive: false });
    expect(await t.run(async (ctx) => await ctx.db.get(rowId))).toMatchObject({ isActive: false, intervalStr: monthlyCollectionInterval(14) });
  });

  test("wakes nothing, even one left over naming the Collector, while an agent's own schedule beside it runs", async () => {
    const { t, companyId, collectorId, superAdminId } = await setup();
    const { companyRowId, collectorScheduleId } = await t.run(async (ctx) => ({
      companyRowId: await ctx.db.insert("schedules", {
        name: "SEO data — Korda", agentId: collectorId, companyId, intervalStr: DAILY, isActive: true,
        nextRunAt: Date.now() - 60_000, createdAt: Date.now() - 120_000, createdBy: superAdminId,
      }),
      collectorScheduleId: await ctx.db.insert("schedules", {
        name: "Collector — daily", agentId: collectorId, intervalStr: DAILY, isActive: true,
        nextRunAt: Date.now() - 60_000, createdAt: Date.now() - 120_000, createdBy: superAdminId,
      }),
    }));

    await t.mutation(internal.workflowEngine.scheduleDispatcher, {});

    const runs = await t.run(async (ctx) => await ctx.db.query("agentRuns").collect());
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({ agentId: collectorId, scheduleId: collectorScheduleId, triggerType: "SCHEDULE" });
    const companyRow = await t.run(async (ctx) => await ctx.db.get(companyRowId));
    expect(companyRow?.lastRunTs).toBeUndefined();
  });

  test("the one-off tidy-up takes the Collector off companies' rows and nothing else", async () => {
    const { t, companyId, collectorId, superAdminId } = await setup();
    const { companyRowId, collectorScheduleId } = await t.run(async (ctx) => ({
      companyRowId: await ctx.db.insert("schedules", {
        name: "SEO data — Korda", agentId: collectorId, companyId, intervalStr: MONTHLY, isActive: true,
        lastRunTs: Date.now() - 86_400_000, nextRunAt: Date.now() + 60_000, createdAt: Date.now(), createdBy: superAdminId,
      }),
      collectorScheduleId: await ctx.db.insert("schedules", {
        name: "Collector — daily", agentId: collectorId, intervalStr: DAILY, isActive: true,
        nextRunAt: Date.now() + 60_000, createdAt: Date.now(), createdBy: superAdminId,
      }),
    }));

    const first = await t.run(async (ctx) => await detachCompanySchedules(ctx, null, 100));
    const again = await t.run(async (ctx) => await detachCompanySchedules(ctx, null, 100));

    expect(first).toMatchObject({ isDone: true, processed: 2, updated: 1 });
    expect(again).toMatchObject({ isDone: true, updated: 0 });
    const companyRow = await t.run(async (ctx) => await ctx.db.get(companyRowId));
    expect(companyRow).toMatchObject({ companyId, intervalStr: MONTHLY, isActive: true, lastRunTs: expect.any(Number) });
    expect(companyRow?.agentId).toBeUndefined();
    expect(companyRow?.nextRunAt).toBeUndefined();
    expect(await t.run(async (ctx) => await ctx.db.get(collectorScheduleId)))
      .toMatchObject({ agentId: collectorId, nextRunAt: expect.any(Number) });
  });
});
