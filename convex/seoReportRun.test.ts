import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { useFixedDay } from "@/src/test/realTime";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import { ask } from "./insightsAsk";
import { heldToPoints, scorePoints } from "./seoReportJudge";
import { startAgentRun } from "./agentRunStartService";
import { finishDueNow } from "../src/test/finishScheduled";
import { aboutMs } from "@/src/test/realTime";
import { STAGGER_MS } from "./seoReports";
import { assembleBody, EMPTY_ANALYTICS, EMPTY_SEARCH, reportDates, reportWeeks, SEO_REPORT_ROLE } from "./utils/seoReportShape";

/**
 * The SEO Report's summary step (Anthony, 9 December 2026): Hakken makes the points, Jev picks them and Ask Hakken's Head of
 * Strategy writes up only those. What breaks the rules is asked for again, and what never passes is shown in the points'
 * own sentences. The model's and Jev's answers are stubbed here; the checks they meet are the real ones.
 */
vi.mock("./topicResults", async (importOriginal) => ({ ...(await importOriginal<typeof import("./topicResults")>()), insightsOn: async () => true }));
vi.mock("./insightsAsk", async (importOriginal) => ({ ...(await importOriginal<typeof import("./insightsAsk")>()), ask: vi.fn() }));
// Jev, stubbed: it scores nothing and passes the words unless a test says otherwise.
vi.mock("./seoReportJudge", () => ({ prepareReportJudge: vi.fn(async () => ({ modes: {} })), scorePoints: vi.fn(), heldToPoints: vi.fn() }));

const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
const writer = vi.mocked(ask);
const scored = vi.mocked(scorePoints);
const held = vi.mocked(heldToPoints);

beforeEach(() => {
  // The rows carry fixed days (a report run on 4 December 2026), so the clock starts on a fixed day too.
  useFixedDay("2026-12-07");
  writer.mockReset();
  scored.mockReset();
  scored.mockResolvedValue(new Map());
  held.mockReset();
  held.mockImplementation(async (_ctx, _run, _prepared, checked) => checked);
});
afterEach(() => {
  vi.useRealTimers();
});

const OPENING = "This report is for 4 November to 3 December.";
const WON = "In these 30 days, Google started showing you for 30 searches. It stopped showing you for 9.";
/** The report below makes two points from its searches; without Jev the first is taken. */
const GOOD = { paragraphs: [{ from: ["opening"], text: OPENING }, { from: ["p1"], text: "Google started showing you for 30 searches and stopped for 9." }] };

// A failed report's next try is booked an hour on (`seoReports.closeFailed`): these tests run only what is due now, so a
// summary step is judged alone and its try isn't run.

/** A report for ronins.co.uk with its parts gathered and its summary still to come. */
async function gathered(t: ReturnType<typeof harness>) {
  return await t.run(async (ctx) => {
    const now = Date.now();
    const companyId = await ctx.db.insert("companies", { name: "Ronins", createdAt: now });
    const websiteId = await ctx.db.insert("websites", { host: "ronins.co.uk", displayHost: "ronins.co.uk", firstSeenAt: now });
    const heldId = await ctx.db.insert("companyWebsites", { companyId, websiteId, relationship: "OWNED", locationCode: 2826, createdAt: now });
    const agentId = await ctx.db.insert("agents", { name: "Insights: SEO Report Agent", systemKey: SEO_REPORT_ROLE, modelId: "model-test", thinkingMode: false, isActive: true, createdAt: now, updatedAt: now });
    await ctx.db.insert("agents", { name: "Insights: Head of Strategy", systemKey: "INSIGHTS_HEAD_OF_STRATEGY", modelId: "model-head", thinkingMode: false, isActive: true, createdAt: now, updatedAt: now });
    const runId = await ctx.db.insert("agentRuns", { agentId, triggerType: "EVENT", objective: "Write the report", title: "SEO Report: ronins.co.uk", status: "RUNNING", companyId, startedAt: now, updatedAt: now });
    const workflowExecutionId = await ctx.db.insert("workflowExecutions", { agentId, agentRunId: runId, triggerType: "EVENT", status: "RUNNING", startedAt: now });
    const dates = reportDates("2026-12-04");
    const body = assembleBody(
      { companyId, companyWebsiteId: heldId, websiteId, host: "ronins.co.uk", dates, weeks: reportWeeks(dates.to) },
      { connected: true, ...EMPTY_SEARCH, pagesMoved: { up: 12, down: 5, biggestRise: null, weeks: [], lines: [] }, keywordsMoved: { won: 30, lost: 9, steps: [] }, quickWins: { count: { now: 64, before: 50 }, weeks: [] } },
      { connected: true, ...EMPTY_ANALYTICS },
      { aiSearches: false, namedInAi: null, leaderboards: [], aiAnswers: { questions: 0, named: { now: 0, before: null }, mostNamed: null, checks: [] }, rows: [] },
      { clarity: false, siteHealth: { score: null, problems: 0, notIndexed: 0, audits: [] }, reading: null, coreUpdates: [], rows: [] },
    );
    const reportId = await ctx.db.insert("reports", { companyId, companyWebsiteId: heldId, kind: "SEO", status: "GATHERING", runDay: "2026-12-04", month: "2026-12", runId, body, createdAt: now });
    return { reportId, runId, workflowExecutionId: workflowExecutionId as Id<"workflowExecutions"> };
  });
}

const stateOf = async (t: ReturnType<typeof harness>, reportId: Id<"reports">, runId: Id<"agentRuns">) =>
  await t.run(async (ctx) => {
    const report = await ctx.db.get(reportId);
    const run = await ctx.db.get(runId);
    return { status: report?.status, paragraphs: report?.body?.summary.paragraphs, problem: report?.problem, run: run?.status };
  });

const logOf = async (t: ReturnType<typeof harness>, runId: Id<"agentRuns">) =>
  await t.run(async (ctx) => (await ctx.db.query("agentRunSteps").collect()).filter((step) => step.runId === runId).map((step) => `${step.input ?? ""} ${step.output ?? ""}`).join("\n"));

describe("writing the summary", () => {
  test("gives the writer the opening and the points picked, and shows what it wrote", async () => {
    const t = harness();
    const ids = await gathered(t);
    writer.mockResolvedValueOnce(GOOD);
    await t.action(internal.seoReportRun.summaryStep, ids);
    await finishDueNow(t);
    const state = await stateOf(t, ids.reportId, ids.runId);
    expect(state).toMatchObject({ status: "WRITTEN", run: "SUCCESS", paragraphs: GOOD.paragraphs.map((one) => one.text) });
    expect(writer).toHaveBeenCalledTimes(1);
    expect(writer.mock.calls[0][2]).toMatchObject({ role: "INSIGHTS_HEAD_OF_STRATEGY", requestedModelId: "model-head" });
    expect(JSON.parse(writer.mock.calls[0][5])).toEqual({ website: "ronins.co.uk", writeUp: [{ id: "opening", says: OPENING }, { id: "p1", says: WON }] });
  });

  test("takes the points Jev scores highest, made from the report's own tables, and logs every score", async () => {
    const t = harness();
    const ids = await gathered(t);
    await t.run(async (ctx) => {
      const rows = [{ part: "quickWins", keyword: "web design london", position: 6, shown: 400, clicks: 1 }, { part: "problems", problem: "is_4xx_code", pages: 9, before: null }, { part: "problems", problem: "broken_links", pages: 4, before: null }, { part: "problems", problem: "no_favicon", pages: 200, before: null }] as const;
      for (const [at, row] of rows.entries()) await ctx.db.insert("reportRows", { reportId: ids.reportId, at, row });
    });
    scored.mockImplementation(async (_ctx, _run, _prepared, _report, points) => new Map(points.map((point) => [point.id, /web design|link to pages/.test(point.says) ? 2.8 : 0.5])));
    writer.mockResolvedValue({ paragraphs: [] });
    await t.action(internal.seoReportRun.summaryStep, ids);
    await finishDueNow(t);
    const made = scored.mock.calls[0][4].map((point) => point.says).join("\n");
    expect(made).toContain("link to pages that don't work");
    expect(made).not.toMatch(/can't be found|small icon/);
    const shown = (await stateOf(t, ids.reportId, ids.runId)).paragraphs?.join("\n") ?? "";
    expect(shown).toContain("\"web design london\"");
    expect(shown).not.toContain("started showing you");
    expect(await logOf(t, ids.runId)).toContain(`Out 0.5: ${WON}`);
  });

  test("asks again with what broke the rules, and takes the answer that passes", async () => {
    const t = harness();
    const ids = await gathered(t);
    const bad = "Google started showing you for 64 searches.";
    writer.mockResolvedValueOnce({ paragraphs: [GOOD.paragraphs[0], { from: ["p1"], text: bad }] }).mockResolvedValueOnce(GOOD);
    await t.action(internal.seoReportRun.summaryStep, ids);
    await finishDueNow(t);
    expect(writer).toHaveBeenCalledTimes(2);
    // The try that went wrong is sent back to be mended, never begun again.
    expect(writer.mock.calls[1][5]).toContain("has 64, which its points don't");
    expect(writer.mock.calls[1][5]).toContain(bad);
    expect((await stateOf(t, ids.reportId, ids.runId)).paragraphs?.[1]).toBe(GOOD.paragraphs[1].text);
  });

  test("shows the points' own sentences for what still breaks the rules after three tries", async () => {
    const t = harness();
    const ids = await gathered(t);
    writer.mockResolvedValue({ paragraphs: [GOOD.paragraphs[0], { from: ["p1"], text: "You won 64 searches." }] });
    await t.action(internal.seoReportRun.summaryStep, ids);
    await finishDueNow(t);
    expect(writer).toHaveBeenCalledTimes(3);
    expect(await stateOf(t, ids.reportId, ids.runId)).toMatchObject({ status: "WRITTEN", paragraphs: [OPENING, WON] });
    expect(await logOf(t, ids.runId)).toContain("these are shown as they were given: p1");
  });

  test("shows a paragraph Jev says adds to its points in their own sentences", async () => {
    const t = harness();
    const ids = await gathered(t);
    writer.mockResolvedValue(GOOD);
    held.mockImplementation(async (_ctx, _run, _prepared, checked) => ({ ...checked, faults: ["p1 adds"], paragraphs: checked.paragraphs.map((one, at) => (at === 1 ? { ...one, faults: ["adds"] } : one)) }));
    await t.action(internal.seoReportRun.summaryStep, ids);
    await finishDueNow(t);
    expect((await stateOf(t, ids.reportId, ids.runId)).paragraphs).toEqual([OPENING, WON]);
  });

  test("still writes the report when the model can't be asked, and the run log says why", async () => {
    const t = harness();
    const ids = await gathered(t);
    writer.mockRejectedValue(new Error("The model is busy"));
    await t.action(internal.seoReportRun.summaryStep, ids);
    await finishDueNow(t);
    expect(await stateOf(t, ids.reportId, ids.runId)).toMatchObject({ status: "WRITTEN", paragraphs: [OPENING, WON] });
    expect(await logOf(t, ids.runId)).toContain("not written");
  });

  test("writes no summary while Ask Hakken's Head of Strategy is switched off", async () => {
    const t = harness();
    const ids = await gathered(t);
    await t.run(async (ctx) => {
      const head = (await ctx.db.query("agents").withIndex("by_system_key", (q) => q.eq("systemKey", "INSIGHTS_HEAD_OF_STRATEGY")).first())!;
      await ctx.db.patch(head._id, { isActive: false });
    });
    await t.action(internal.seoReportRun.summaryStep, ids);
    await finishDueNow(t);
    expect(writer).not.toHaveBeenCalled();
    expect((await stateOf(t, ids.reportId, ids.runId)).problem).toContain("Head of Strategy is switched off");
  });
});

describe("the agent's run", () => {
  test("Run or its schedule starts the reports, not the ending the retired Insights agents get", async () => {
    const t = harness();
    const { runId, workflowExecutionId } = await gathered(t);
    const started = await t.run(async (ctx) => {
      const agent = (await ctx.db.query("agents").withIndex("by_system_key", (q) => q.eq("systemKey", SEO_REPORT_ROLE)).first())!;
      return await startAgentRun(ctx, { agent, runId, workflowExecutionId, objective: "Write the month's reports", triggerType: "SCHEDULE" });
    });
    expect(started).toBe("INSIGHTS_JOB");
    const names = await t.run(async (ctx) => (await ctx.db.system.query("_scheduled_functions").collect()).map((job) => job.name));
    expect(names).toContain("seoReportRun:runSeoReportsNow");
    expect(names).not.toContain("insightsRetired:closeRetiredRun");
  });

  test("gives each owned website due its report a run of its own, a little apart, and never one already being written", async () => {
    const t = harness();
    const ids = await gathered(t);
    const { second, parentId } = await t.run(async (ctx) => {
      const now = Date.now();
      const report = (await ctx.db.get(ids.reportId))!;
      const websiteId = await ctx.db.insert("websites", { host: "ronins.shop", displayHost: "ronins.shop", firstSeenAt: now });
      const second = await ctx.db.insert("companyWebsites", { companyId: report.companyId, websiteId, relationship: "OWNED", locationCode: 2826, createdAt: now });
      const agent = (await ctx.db.query("agents").first())!;
      const parentId = await ctx.db.insert("agentRuns", { agentId: agent._id, triggerType: "SCHEDULE", objective: "Write the month's reports", status: "QUEUED", startedAt: now, updatedAt: now });
      // The first website's report is being gathered for this month already.
      await ctx.db.patch(ids.reportId, { month: new Date(now).toISOString().slice(0, 7) });
      return { second, parentId };
    });
    await t.action(internal.seoReportRun.runSeoReportsNow, { runId: parentId });
    const state = await t.run(async (ctx) => ({
      reports: (await ctx.db.query("reports").collect()).filter((report) => report.companyWebsiteId === second).map((report) => report.status),
      parent: (await ctx.db.get(parentId))?.status,
      steps: (await ctx.db.system.query("_scheduled_functions").collect()).filter((job) => job.name === "seoReportRun:gatherStep").length,
    }));
    expect(state).toEqual({ reports: ["GATHERING"], parent: "SUCCESS", steps: 1 });
  });

  test("reads every company a page at a time, booking each website due a little after the one before, across pages", async () => {
    const t = harness();
    const ids = await gathered(t);
    const { parentId, middle, last } = await t.run(async (ctx) => {
      const now = Date.now();
      const owned = async (name: string) => {
        const companyId = await ctx.db.insert("companies", { name, createdAt: now });
        const websiteId = await ctx.db.insert("websites", { host: `${name}.co.uk`, displayHost: `${name}.co.uk`, firstSeenAt: now });
        return await ctx.db.insert("companyWebsites", { companyId, websiteId, relationship: "OWNED", locationCode: 2826, createdAt: now });
      };
      for (let at = 0; at < 25; at += 1) await ctx.db.insert("companies", { name: `Filler ${at}`, createdAt: now });
      const middle = await owned("middle");
      for (let at = 0; at < 25; at += 1) await ctx.db.insert("companies", { name: `Filler ${25 + at}`, createdAt: now });
      const last = await owned("last");
      const agent = (await ctx.db.query("agents").first())!;
      const parentId = await ctx.db.insert("agentRuns", { agentId: agent._id, triggerType: "SCHEDULE", objective: "Write the month's reports", status: "QUEUED", startedAt: now, updatedAt: now });
      // ronins.co.uk's report is being gathered for this month already.
      await ctx.db.patch(ids.reportId, { month: new Date(now).toISOString().slice(0, 7) });
      return { parentId, middle, last };
    });
    // Booked from an hour on, so only the run's own pages are due now.
    const firstAt = Date.now() + 60 * 60 * 1000;
    await t.action(internal.seoReportRun.runSeoReportsNow, { runId: parentId, firstAt });
    await finishDueNow(t);
    const state = await t.run(async (ctx) => ({
      reports: (await ctx.db.query("reports").collect()).filter((report) => report.companyWebsiteId === middle || report.companyWebsiteId === last).map((report) => [report.companyWebsiteId, report.status]),
      parent: await ctx.db.get(parentId),
      steps: (await ctx.db.system.query("_scheduled_functions").collect()).filter((job) => job.name === "seoReportRun:gatherStep").map((job) => job.scheduledTime).sort(),
    }));
    expect(state.reports).toEqual([[middle, "GATHERING"], [last, "GATHERING"]]);
    expect(state.parent?.status).toBe("SUCCESS");
    expect(state.parent?.finalOutput).toContain("Read 53 companies. 2 websites were due");
    expect(state.steps).toHaveLength(2);
    expect(state.steps[0] - firstAt).toEqual(aboutMs(0));
    expect(state.steps[1] - firstAt).toEqual(aboutMs(STAGGER_MS));
  });

  test("a step whose run was closed meanwhile does nothing, and never opens its run again", async () => {
    const t = harness();
    const ids = await gathered(t);
    await t.run(async (ctx) => await ctx.db.patch(ids.runId, { status: "FAILED" }));
    await t.action(internal.seoReportRun.gatherStep, ids);
    await t.action(internal.seoReportRun.summaryStep, ids);
    expect(writer).not.toHaveBeenCalled();
    expect(await stateOf(t, ids.reportId, ids.runId)).toMatchObject({ status: "GATHERING", run: "FAILED" });
  });
});
