import { describe, expect, test, vi } from "vitest";

import type { Id } from "./_generated/dataModel";
import type { ActionCtx } from "./_generated/server";
import { heldToPoints, prepareReportJudge, scorePoints } from "./seoReportJudge";
import type { ReportPoint } from "./utils/seoReportPoints";
import { checkSummary } from "./utils/seoReportSummary";

/** Jev picking the summary's points and holding its words to them, through the Decisions engine (9 December 2026). */

const run = { companyId: "c1" as Id<"companies">, runId: "r1" as Id<"agentRuns"> };
const report = { host: "plumbs.example", does: "Plumbing in Leeds", month: "You had fewer Google clicks." };
const points: ReportPoint[] = [{ id: "p1", group: "pages", says: "Your home page got 5 clicks." }, { id: "p2", group: "ai", says: "AI assistants named you for 2 questions." }];
const ON = { "insights.report-point": "ACT", "insights.report-words": "ACT" };

function stubCtx(modes: Record<string, string>) {
  const runQuery = vi.fn(async (_ref: unknown, queryArgs: unknown) => {
    const keys = (queryArgs as { decisionKeys?: string[] })?.decisionKeys;
    if (keys) return Object.fromEntries(keys.map((key) => [key, modes[key] ?? "OFF"]));
    return { modelId: "m1", providerKey: "google-decisions", providerModelId: "judge-model", source: "default" };
  });
  return { runQuery, runMutation: vi.fn(async () => ({ runIds: [], costUsd: 0 })) } as unknown as ActionCtx;
}
const usage = { inputTokens: 300, outputTokens: 0 };
type Asked = { state: { point?: { says: string }; paragraph?: string } };

describe("scoring the points", () => {
  test("asks about each point on its own, with what the business does", async () => {
    const ctx = stubCtx(ON);
    const ask = vi.fn(async ({ state }: Asked) => ({ model: "jev", usage, answers: { "insights.report-point": { type: "score", score: state.point!.says.includes("home") ? 2.6 : 0.4, probabilities: [0, 0, 0.4, 0.6] } } }));
    const scores = await scorePoints(ctx, run, await prepareReportJudge(ctx, run), report, points, { ask: ask as never });
    expect(Object.fromEntries(scores)).toEqual({ p1: 2.6, p2: 0.4 });
    expect(ask).toHaveBeenCalledTimes(2);
    expect(ask.mock.calls[0][0].state).toMatchObject({ business: { website: "plumbs.example", does: "Plumbing in Leeds" }, point: { says: points[0].says } });
  });

  test("gives no scores when switched off, or when one point couldn't be scored", async () => {
    const off = stubCtx({});
    const ask = vi.fn();
    expect((await scorePoints(off, run, await prepareReportJudge(off, run), report, points, { ask: ask as never })).size).toBe(0);
    expect(ask).not.toHaveBeenCalled();

    const ctx = stubCtx(ON);
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const half = vi.fn(async ({ state }: Asked) => {
      if (state.point!.says.includes("home")) throw new Error("Jev is down");
      return { model: "jev", usage, answers: { "insights.report-point": { type: "score", score: 2, probabilities: [0, 0, 1, 0] } } };
    });
    expect((await scorePoints(ctx, run, await prepareReportJudge(ctx, run), report, points, { ask: half as never })).size).toBe(0);
    warn.mockRestore();
  });
});

test("a paragraph that adds to its points goes back, and one that doesn't stands", async () => {
  const ctx = stubCtx(ON);
  const checked = checkSummary({ paragraphs: [{ from: ["p1"], text: "Your home page got 5 clicks because it is slow." }, { from: ["p2"], text: "AI assistants named you for 2 questions." }] }, points);
  expect(checked.faults).toEqual([]);
  const ask = vi.fn(async ({ state }: Asked) => ({ model: "jev", usage, answers: { "insights.report-words": { type: "noul", noul: state.paragraph!.includes("because") ? 0.03 : 0.97 } } }));
  const held = await heldToPoints(ctx, run, await prepareReportJudge(ctx, run), checked, 0, { ask: ask as never });
  expect(held.paragraphs.map((paragraph) => paragraph.faults.length)).toEqual([1, 0]);
  expect(held.faults[0]).toContain("The paragraph from p1 adds to its points");
});
