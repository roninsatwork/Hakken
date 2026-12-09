import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { useFixedDay } from "@/src/test/realTime";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import { ask } from "./insightsAsk";
import { judgeWords } from "./seesJudge";
import { startAgentRun } from "./agentRunStartService";
import { finishDueNow } from "../src/test/finishScheduled";
import { aboutMs } from "@/src/test/realTime";
import { STAGGER_MS } from "./seoReports";
import { assembleBody, EMPTY_ANALYTICS, EMPTY_SEARCH, reportDates, reportWeeks, SEO_REPORT_ROLE } from "./utils/seoReportShape";

/**
 * The SEO Report's summary step (insights-seo-report-plan-2026-12-07.md, phase 6): Ask Hakken's Head of Strategy writes
 * it from the gathered figures alone (ask-hakken-one-team-plan-2026-12-08.md, A3), a summary that breaks the rules or
 * that Jev questions is asked for again, and a report is written only once one passes. The model's and Jev's answers are
 * stubbed here; the Editor's checks they meet are the real ones.
 */
vi.mock("./topicResults", async (importOriginal) => ({ ...(await importOriginal<typeof import("./topicResults")>()), insightsOn: async () => true }));
vi.mock("./insightsAsk", async (importOriginal) => ({ ...(await importOriginal<typeof import("./insightsAsk")>()), ask: vi.fn() }));
// Jev, stubbed: it passes the words unless a test says otherwise.
vi.mock("./seesJudge", async (importOriginal) => ({ ...(await importOriginal<typeof import("./seesJudge")>()), prepareSeesJudge: vi.fn(async () => ({ modes: {} })), judgeWords: vi.fn(async () => null) }));

const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
const asked = vi.mocked(ask);
const jev = vi.mocked(judgeWords);

beforeEach(() => {
  // The rows carry fixed days (a report run on 4 December 2026), so the clock starts on a fixed day too.
  useFixedDay("2026-12-07");
  asked.mockReset();
  jev.mockReset();
  jev.mockResolvedValue(null);
});
afterEach(() => {
  vi.useRealTimers();
});

const GOOD = [
  "From 4 November to 3 December, [[pages.up]] pages got more clicks. Just [[pages.down]] got fewer.",
  "You now show for [[keywords.won]] new searches. You lost [[keywords.lost]].",
  "You are close to the top of Google for [[quickWins.now]] searches. These are the best ones to work on next.",
  "Look at your pages with the most visits first. Make each one answer the search it shows for.",
];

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

describe("writing the summary", () => {
  test("tells the writer the searches just below Google's top spots, the most shown first", async () => {
    const t = harness();
    const ids = await gathered(t);
    await t.run(async (ctx) => {
      for (const [at, keyword, shown] of [[0, "seo agency", 90], [1, "web design london", 400], [2, "ai agency", 250], [3, "app developers", 40]] as const) {
        await ctx.db.insert("reportRows", { reportId: ids.reportId, at, row: { part: "quickWins", keyword, position: 6, shown, clicks: 1 } });
      }
    });
    asked.mockResolvedValueOnce({ paragraphs: GOOD });
    await t.action(internal.seoReportRun.summaryStep, ids);
    const prompt = asked.mock.calls[0].find((arg) => typeof arg === "string" && arg.startsWith("{") && arg.includes("searchesJustBelowTop")) as string;
    expect((JSON.parse(prompt) as { searchesJustBelowTop: string[] }).searchesJustBelowTop).toEqual(["web design london", "ai agency", "seo agency"]);
  });

  test("fills each figure in from the gathered report and only then marks it written", async () => {
    const t = harness();
    const ids = await gathered(t);
    asked.mockResolvedValueOnce({ paragraphs: GOOD });
    await t.action(internal.seoReportRun.summaryStep, ids);
    await finishDueNow(t);
    const state = await stateOf(t, ids.reportId, ids.runId);
    expect(state.status).toBe("WRITTEN");
    expect(state.paragraphs?.[0]).toBe("From 4 November to 3 December, 12 pages got more clicks. Just 5 got fewer.");
    expect(state.paragraphs?.[2]).toContain("64 searches");
    expect(state.run).toBe("SUCCESS");
    expect(asked).toHaveBeenCalledTimes(1);
    // Ask Hakken's Head of Strategy wrote it, told the summary's job, and Jev read it.
    expect(asked.mock.calls[0][2]).toMatchObject({ role: "INSIGHTS_HEAD_OF_STRATEGY", requestedModelId: "model-head" });
    expect(asked.mock.calls[0][4]).toContain("You are writing the executive summary of the month's SEO report");
    expect(jev).toHaveBeenCalledTimes(1);
    // The last paragraph says what to do next, so Jev reads it as steps.
    expect(jev.mock.calls[0][5]).toEqual(["Look at your pages with the most visits first.", "Make each one answer the search it shows for."]);
  });

  test("sends a summary Jev questions back, and keeps it after three tries rather than write no report", async () => {
    const t = harness();
    const ids = await gathered(t);
    asked.mockResolvedValue({ paragraphs: GOOD });
    jev.mockResolvedValueOnce("A step would fit any website: \"Look at your pages with the most visits first.\"").mockResolvedValueOnce(null);
    await t.action(internal.seoReportRun.summaryStep, ids);
    await finishDueNow(t);
    expect(asked).toHaveBeenCalledTimes(2);
    expect(asked.mock.calls[1][5]).toContain("Jev: A step would fit any website");
    expect((await stateOf(t, ids.reportId, ids.runId)).status).toBe("WRITTEN");

    const again = harness();
    const second = await gathered(again);
    jev.mockResolvedValue("A step would fit any website.");
    await again.action(internal.seoReportRun.summaryStep, second);
    await finishDueNow(again);
    expect((await stateOf(again, second.reportId, second.runId)).status).toBe("WRITTEN");
    const said = await again.run(async (ctx) => (await ctx.db.query("agentRunSteps").collect()).filter((step) => step.runId === second.runId).map((step) => `${step.input ?? ""} ${step.output ?? ""}`));
    expect(said.some((line) => line.includes("Kept after 3 tries, though: Jev:"))).toBe(true);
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
    expect(asked).not.toHaveBeenCalled();
    expect((await stateOf(t, ids.reportId, ids.runId)).problem).toContain("Head of Strategy is switched off");
  });

  test("asks again with what broke the rules, and takes the answer that passes", async () => {
    const t = harness();
    const ids = await gathered(t);
    asked.mockResolvedValueOnce({ paragraphs: [...GOOD.slice(0, 3), "You got 64 near misses this time."] }).mockResolvedValueOnce({ paragraphs: GOOD });
    await t.action(internal.seoReportRun.summaryStep, ids);
    await finishDueNow(t);
    expect(asked).toHaveBeenCalledTimes(2);
    expect(asked.mock.calls[1][5]).toContain("types 64");
    // The try that went wrong is sent back to be mended, never begun again.
    expect(asked.mock.calls[1][5]).toContain("You got 64 near misses this time.");
    expect(asked.mock.calls[1][5]).toContain("Keep every other paragraph word for word.");
    expect((await stateOf(t, ids.reportId, ids.runId)).status).toBe("WRITTEN");
  });

  test("never writes a report whose summary broke the rules three times", async () => {
    const t = harness();
    const ids = await gathered(t);
    asked.mockResolvedValue({ paragraphs: ["Too few."] });
    await t.action(internal.seoReportRun.summaryStep, ids);
    await finishDueNow(t);
    expect(asked).toHaveBeenCalledTimes(3);
    const state = await stateOf(t, ids.reportId, ids.runId);
    expect(state.status).toBe("FAILED");
    expect(state.problem).toContain("broke the rules 3 times");
    expect(state.paragraphs).toEqual([]);
    expect(state.run).toBe("FAILED");
  });

  test("keeps a summary whose only fault after three tries is a paragraph between age 12 and 14, and says so", async () => {
    const t = harness();
    const ids = await gathered(t);
    // 13.5 by the measure: the dates count as hard words.
    const overTwelve = "From 4 November to 3 December, fewer people found the website from Google.";
    asked.mockResolvedValue({ paragraphs: [overTwelve, ...GOOD.slice(1)] });
    await t.action(internal.seoReportRun.summaryStep, ids);
    await finishDueNow(t);
    expect(asked).toHaveBeenCalledTimes(3);
    const state = await stateOf(t, ids.reportId, ids.runId);
    expect(state.status).toBe("WRITTEN");
    expect(state.paragraphs?.[0]).toBe(overTwelve);
    const said = await t.run(async (ctx) => (await ctx.db.query("agentRunSteps").collect()).filter((step) => step.runId === ids.runId).map((step) => `${step.input ?? ""} ${step.output ?? ""}`));
    expect(said.some((line) => line.includes("Summary kept over age 12") && line.includes("Paragraph 1 reads at age 13.6"))).toBe(true);
  });

  test("never keeps a paragraph over the checks' line of 14", async () => {
    const t = harness();
    const ids = await gathered(t);
    asked.mockResolvedValue({ paragraphs: ["From 4 November to 3 December, returning visitors decreased considerably.", ...GOOD.slice(1)] });
    await t.action(internal.seoReportRun.summaryStep, ids);
    await finishDueNow(t);
    const state = await stateOf(t, ids.reportId, ids.runId);
    expect(state.status).toBe("FAILED");
    expect(state.problem).toContain("Paragraph 1 reads at age 20.5");
  });

  test("says the model couldn't be asked, never that it broke the rules, when no answer came", async () => {
    const t = harness();
    const ids = await gathered(t);
    asked.mockRejectedValue(new Error("An API Key must be set"));
    await t.action(internal.seoReportRun.summaryStep, ids);
    await finishDueNow(t);
    const state = await stateOf(t, ids.reportId, ids.runId);
    expect(state.status).toBe("FAILED");
    expect(state.problem).toContain("the model couldn't be asked");
    expect(state.problem).not.toContain("broke the rules");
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
    expect(asked).not.toHaveBeenCalled();
    expect(await stateOf(t, ids.reportId, ids.runId)).toMatchObject({ status: "GATHERING", run: "FAILED" });
  });
});
