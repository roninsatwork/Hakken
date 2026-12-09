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
import type { AuditProblem } from "./utils/seoReportSummary";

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
/** The summary's writer and its second reader, told apart by what each is asked. The reader finds nothing unless a test says. */
const writer = vi.fn<typeof ask>();
const reader = vi.fn<typeof ask>();
const jev = vi.mocked(judgeWords);

beforeEach(() => {
  // The rows carry fixed days (a report run on 4 December 2026), so the clock starts on a fixed day too.
  useFixedDay("2026-12-07");
  asked.mockReset();
  writer.mockReset();
  reader.mockReset();
  reader.mockResolvedValue({ faults: [] });
  asked.mockImplementation(async (...args) => await (args[3].startsWith("the second read") ? reader : writer)(...args));
  jev.mockReset();
  jev.mockResolvedValue(null);
});
afterEach(() => {
  vi.useRealTimers();
});

const GOOD = [
  "From 4 November to 3 December, [[pages.up]] pages got more clicks. Just [[pages.down]] got fewer.",
  "You now show for [[keywords.won]] you didn't before. You lost [[keywords.lost]].",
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
    writer.mockResolvedValueOnce({ paragraphs: GOOD });
    await t.action(internal.seoReportRun.summaryStep, ids);
    const prompt = writer.mock.calls[0].find((arg) => typeof arg === "string" && arg.startsWith("{") && arg.includes("searchesJustBelowTop")) as string;
    expect((JSON.parse(prompt) as { searchesJustBelowTop: string[] }).searchesJustBelowTop).toEqual(["web design london", "ai agency", "seo agency"]);
  });

  test("tells the writer the newest audit's worst problems by name, the most serious first", async () => {
    const t = harness();
    const ids = await gathered(t);
    await t.run(async (ctx) => {
      for (const [at, problem, pages] of [[0, "no_image_alt", 90], [1, "no_favicon", 200], [2, "duplicate_title", 40], [3, "broken_links", 4], [4, "is_4xx_code", 9]] as const) {
        await ctx.db.insert("reportRows", { reportId: ids.reportId, at, row: { part: "problems", problem, pages, before: null } });
      }
    });
    writer.mockResolvedValueOnce({ paragraphs: GOOD });
    await t.action(internal.seoReportRun.summaryStep, ids);
    const named = (JSON.parse(writer.mock.calls[0][5]) as { worstProblemsAtTheNewestAudit: AuditProblem[] }).worstProblemsAtTheNewestAudit;
    expect(named[0].means).toContain("link to pages that don't work");
    expect(named.map((one) => one.problem)).toEqual(["Broken links", "Images with no description (alt)", "Duplicate titles"]);
  });

  test("fills each figure in from the gathered report and only then marks it written", async () => {
    const t = harness();
    const ids = await gathered(t);
    writer.mockResolvedValueOnce({ paragraphs: GOOD });
    await t.action(internal.seoReportRun.summaryStep, ids);
    await finishDueNow(t);
    const state = await stateOf(t, ids.reportId, ids.runId);
    expect(state.status).toBe("WRITTEN");
    expect(state.paragraphs?.[0]).toBe("From 4 November to 3 December, 12 pages got more clicks. Just 5 pages got fewer.");
    expect(state.paragraphs?.[2]).toContain("64 searches");
    expect(state.run).toBe("SUCCESS");
    expect(writer).toHaveBeenCalledTimes(1);
    // Ask Hakken's Head of Strategy wrote it, told the summary's job, and Jev read it.
    expect(writer.mock.calls[0][2]).toMatchObject({ role: "INSIGHTS_HEAD_OF_STRATEGY", requestedModelId: "model-head" });
    expect(writer.mock.calls[0][4]).toContain("You are writing the executive summary of the month's SEO report");
    expect(jev).toHaveBeenCalledTimes(1);
    // The last paragraph says what to do next, so Jev reads it as steps.
    expect(jev.mock.calls[0][5]).toEqual(["Look at your pages with the most visits first.", "Make each one answer the search it shows for."]);
  });

  test("sends a summary Jev questions back, and keeps it after three tries rather than write no report", async () => {
    const t = harness();
    const ids = await gathered(t);
    writer.mockResolvedValue({ paragraphs: GOOD });
    jev.mockResolvedValueOnce("A step would fit any website: \"Look at your pages with the most visits first.\"").mockResolvedValueOnce(null);
    await t.action(internal.seoReportRun.summaryStep, ids);
    await finishDueNow(t);
    expect(writer).toHaveBeenCalledTimes(2);
    expect(writer.mock.calls[1][5]).toContain("Jev: A step would fit any website");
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

  const wrong = (sentence: number) => ({ faults: [{ sentence, kind: "untrue", why: "The figure counts something else.", instead: "You lost 9 searches." }] });

  test("sends a sentence the second reader calls untrue back, with what is wrong and what it could say", async () => {
    const t = harness();
    const ids = await gathered(t);
    writer.mockResolvedValue({ paragraphs: GOOD });
    reader.mockResolvedValueOnce(wrong(4));
    await t.action(internal.seoReportRun.summaryStep, ids);
    await finishDueNow(t);
    expect(writer).toHaveBeenCalledTimes(2);
    expect(writer.mock.calls[1][5]).toContain("Paragraph 2 says \"You lost 9 searches.\", which is untrue. The figure counts something else.");
    // The reader is a fresh ask with rules of its own, shown the words as the client would see them.
    expect(reader.mock.calls[0][4]).toContain("You are the second reader");
    expect(reader.mock.calls[0][5]).toContain("You now show for 30 searches you didn't before.");
    expect((await stateOf(t, ids.reportId, ids.runId)).status).toBe("WRITTEN");
  });

  test("never shows a sentence still called untrue after three tries, and writes no report when the first one is", async () => {
    const t = harness();
    const ids = await gathered(t);
    writer.mockResolvedValue({ paragraphs: GOOD });
    reader.mockResolvedValue(wrong(4));
    await t.action(internal.seoReportRun.summaryStep, ids);
    await finishDueNow(t);
    const state = await stateOf(t, ids.reportId, ids.runId);
    expect(state.status).toBe("WRITTEN");
    expect(state.paragraphs?.join(" ")).not.toContain("You lost");

    const again = harness();
    const second = await gathered(again);
    reader.mockResolvedValue(wrong(1));
    await again.action(internal.seoReportRun.summaryStep, second);
    await finishDueNow(again);
    const stopped = await stateOf(again, second.reportId, second.runId);
    expect(stopped.status).toBe("FAILED");
    expect(stopped.problem).toContain("still said something untrue after 3 tries");
  });

  test("keeps the try with no untrue sentence over a later one with fewer faults", async () => {
    const t = harness();
    const ids = await gathered(t);
    const plainer = [...GOOD.slice(0, 3), "Look at your busiest pages first. Make each one answer its search."];
    writer.mockResolvedValueOnce({ paragraphs: GOOD }).mockResolvedValue({ paragraphs: plainer });
    reader.mockResolvedValueOnce({ faults: [{ sentence: 5, kind: "unclear", why: "", instead: "" }, { sentence: 6, kind: "useless", why: "", instead: "" }] }).mockResolvedValue(wrong(7));
    await t.action(internal.seoReportRun.summaryStep, ids);
    await finishDueNow(t);
    expect((await stateOf(t, ids.reportId, ids.runId)).paragraphs?.[3]).toBe(GOOD[3]);
  });

  test("stands on the rules and Jev when the second reader can't be asked, and the run log says so", async () => {
    const t = harness();
    const ids = await gathered(t);
    writer.mockResolvedValue({ paragraphs: GOOD });
    reader.mockRejectedValue(new Error("The model is busy"));
    await t.action(internal.seoReportRun.summaryStep, ids);
    await finishDueNow(t);
    expect(writer).toHaveBeenCalledTimes(1);
    expect((await stateOf(t, ids.reportId, ids.runId)).status).toBe("WRITTEN");
    const said = await t.run(async (ctx) => (await ctx.db.query("agentRunSteps").collect()).filter((step) => step.runId === ids.runId).map((step) => `${step.input ?? ""} ${step.output ?? ""}`));
    expect(said.some((line) => line.includes("Not read a second time"))).toBe(true);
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

  test("asks again with what broke the rules, and takes the answer that passes", async () => {
    const t = harness();
    const ids = await gathered(t);
    writer.mockResolvedValueOnce({ paragraphs: [...GOOD.slice(0, 3), "You got 64 near misses this time."] }).mockResolvedValueOnce({ paragraphs: GOOD });
    await t.action(internal.seoReportRun.summaryStep, ids);
    await finishDueNow(t);
    expect(writer).toHaveBeenCalledTimes(2);
    expect(writer.mock.calls[1][5]).toContain("types 64");
    // The try that went wrong is sent back to be mended, never begun again.
    expect(writer.mock.calls[1][5]).toContain("You got 64 near misses this time.");
    expect(writer.mock.calls[1][5]).toContain("Keep every other paragraph word for word.");
    expect((await stateOf(t, ids.reportId, ids.runId)).status).toBe("WRITTEN");
  });

  test("never writes a report whose summary broke the rules three times", async () => {
    const t = harness();
    const ids = await gathered(t);
    writer.mockResolvedValue({ paragraphs: ["Too few."] });
    await t.action(internal.seoReportRun.summaryStep, ids);
    await finishDueNow(t);
    expect(writer).toHaveBeenCalledTimes(3);
    const state = await stateOf(t, ids.reportId, ids.runId);
    expect(state.status).toBe("FAILED");
    expect(state.problem).toContain("broke the rules 3 times");
    expect(state.paragraphs).toEqual([]);
    expect(state.run).toBe("FAILED");
  });

  test("keeps a summary whose only fault after three tries is a paragraph between age 12 and 14, and says so", async () => {
    const t = harness();
    const ids = await gathered(t);
    const overTwelve = "From 4 November to 3 December, fewer customers visited the website directly from Google.";
    writer.mockResolvedValue({ paragraphs: [overTwelve, ...GOOD.slice(1)] });
    await t.action(internal.seoReportRun.summaryStep, ids);
    await finishDueNow(t);
    expect(writer).toHaveBeenCalledTimes(3);
    const state = await stateOf(t, ids.reportId, ids.runId);
    expect(state.status).toBe("WRITTEN");
    expect(state.paragraphs?.[0]).toBe(overTwelve);
    const said = await t.run(async (ctx) => (await ctx.db.query("agentRunSteps").collect()).filter((step) => step.runId === ids.runId).map((step) => `${step.input ?? ""} ${step.output ?? ""}`));
    expect(said.some((line) => line.includes("Summary kept over age 12") && /Paragraph 1 reads at age 1[23]\.\d/.test(line))).toBe(true);
  });

  test("never keeps a paragraph over the checks' line of 14", async () => {
    const t = harness();
    const ids = await gathered(t);
    writer.mockResolvedValue({ paragraphs: ["From 4 November to 3 December, returning visitors decreased considerably.", ...GOOD.slice(1)] });
    await t.action(internal.seoReportRun.summaryStep, ids);
    await finishDueNow(t);
    const state = await stateOf(t, ids.reportId, ids.runId);
    expect(state.status).toBe("FAILED");
    expect(state.problem).toContain("Paragraph 1 reads at age 15.8");
  });

  test("says the model couldn't be asked, never that it broke the rules, when no answer came", async () => {
    const t = harness();
    const ids = await gathered(t);
    writer.mockRejectedValue(new Error("An API Key must be set"));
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
    expect(writer).not.toHaveBeenCalled();
    expect(await stateOf(t, ids.reportId, ids.runId)).toMatchObject({ status: "GATHERING", run: "FAILED" });
  });
});
