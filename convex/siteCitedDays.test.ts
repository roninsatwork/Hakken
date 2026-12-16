import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { internal } from "./_generated/api";
import schema from "./schema";
import type { Id } from "./_generated/dataModel";
import { useFixedDay } from "@/src/test/realTime";
import { finishScheduled } from "@/src/test/finishScheduled";
import { answerPlace } from "./seoAiEngines";
import { citedBetween } from "./siteFigures";

// Generative Search keeps the day of each answer that cited a page (Anthony, 15 December 2026: "keep by day"), so a
// count for chosen dates, as Insights → Pages' list shows, adds up only those days.

const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
type Harness = ReturnType<typeof harness>;
const UK = 2826;
const QUESTION = "best ai agency in london";
const PAGE = "https://example.com/ai-agency/";
const OTHER_FORM = "https://www.example.com/ai-agency";
const place = answerPlace("chatgpt", UK);

beforeEach(() => useFixedDay("2026-10-01"));
afterEach(() => vi.useRealTimers());

async function setUp(t: Harness) {
  return await t.run(async (ctx) => {
    const companyId = await ctx.db.insert("companies", { name: "Example Agency", createdAt: Date.now() });
    const websiteId = await ctx.db.insert("websites", { host: "example.com", displayHost: "example.com", firstSeenAt: Date.now() });
    const holdId = await ctx.db.insert("companyWebsites", { companyId, websiteId, relationship: "OWNED", locationCode: UK, createdAt: Date.now() });
    await ctx.db.insert("websiteQuestions", { websiteId, companyWebsiteId: holdId, prompt: QUESTION, engines: ["chatgpt"], isActive: true, createdAt: 1 });
    return { websiteId, holdId };
  });
}

/** One answer as the collection files it, citing the links given, the same link twice if asked. */
async function answered(t: Harness, websiteId: Id<"websites">, day: string, links: string[]) {
  await t.run(async (ctx) => {
    const pullId = await ctx.db.insert("seoDataPulls", {
      operationId: "ai_llm_responses", family: "AI Optimization", mode: "LIVE", websiteId, taskArgsJson: "{}",
      status: "READY", tag: `t-${day}-${links.length}`, attempts: 0, costUsd: 0.01, sandbox: false, submittedAt: 1,
    } as never);
    for (const [at, url] of links.entries()) {
      await ctx.db.insert("aiCitations", {
        prompt: QUESTION, engine: "chatgpt", locationCode: place, day, pullId, kind: "SOURCE", mentionedWebsiteId: websiteId,
        mentionedText: "example.com", url, position: at + 1, createdAt: 1,
      });
    }
  });
}

const rowsOf = (t: Harness) => t.run(async (ctx) => (await ctx.db.query("siteCitedPages").collect())
  .map((row) => ({ url: row.url, times: row.times, days: row.days })));

describe("cited pages kept by day", () => {
  test("a recount keeps the day of each answer, once an answer even when it lists the page twice", async () => {
    const t = harness();
    const { websiteId } = await setUp(t);
    await answered(t, websiteId, "2026-08-15", [PAGE]);
    await answered(t, websiteId, "2026-09-20", [PAGE, PAGE]);
    await t.mutation(internal.siteRankings.recountCitedPage, { websiteId, url: PAGE, prompt: QUESTION, engine: "chatgpt", locationCode: place });
    // Generative Search's own count is left as it was: every link.
    expect(await rowsOf(t)).toEqual([{ url: PAGE, times: 3, days: ["2026-08-15", "2026-09-20"] }]);
  });

  test("the catch-up gives a row recounted before days were kept its days, and leaves a row that has them", async () => {
    const t = harness();
    const { websiteId } = await setUp(t);
    await answered(t, websiteId, "2026-09-10", [PAGE]);
    await answered(t, websiteId, "2026-09-12", [OTHER_FORM]);
    await t.run(async (ctx) => {
      const base = { websiteId, page: "/ai-agency", prompt: QUESTION, engine: "chatgpt" as const, locationCode: place, times: 1, updatedAt: 1 };
      await ctx.db.insert("siteCitedPages", { ...base, url: PAGE, firstDay: "2026-09-10", lastDay: "2026-09-10" });
      await ctx.db.insert("siteCitedPages", { ...base, url: OTHER_FORM, firstDay: "2026-09-12", lastDay: "2026-09-12", days: ["2026-09-12"] });
    });
    expect(await t.mutation(internal.siteBackfill.fillCitedDays, {})).toEqual({ recounted: 1, isDone: true });
    await finishScheduled(t);
    expect(await rowsOf(t)).toEqual([
      { url: PAGE, times: 1, days: ["2026-09-10"] },
      { url: OTHER_FORM, times: 1, days: ["2026-09-12"] },
    ]);
  });

  test("a count for some dates adds up only their days, and an answer citing two forms of a page counts once", async () => {
    const t = harness();
    const { websiteId, holdId } = await setUp(t);
    await t.run(async (ctx) => {
      const base = { websiteId, prompt: QUESTION, engine: "chatgpt" as const, locationCode: place, updatedAt: 1 };
      // The same answer on 20 September listed both forms; another on 5 September only the first; one in August.
      await ctx.db.insert("siteCitedPages", { ...base, url: PAGE, page: "/ai-agency/", times: 3, firstDay: "2026-08-15", lastDay: "2026-09-20", days: ["2026-08-15", "2026-09-05", "2026-09-20"] });
      await ctx.db.insert("siteCitedPages", { ...base, url: OTHER_FORM, page: "/ai-agency", times: 1, firstDay: "2026-09-20", lastDay: "2026-09-20", days: ["2026-09-20"] });
      // A row recounted before days were kept counts nothing until the catch-up reaches it.
      await ctx.db.insert("siteCitedPages", { ...base, url: "https://example.com/about/", page: "/about/", times: 4, firstDay: "2026-09-01", lastDay: "2026-09-30" });
    });
    const key = (page: string) => page.replace(/\/$/, "") || "/";
    const september = await t.run(async (ctx) => Object.fromEntries(await citedBetween(ctx, websiteId, holdId, UK, 100, { from: "2026-09-01", to: "2026-09-30" }, key)));
    expect(september).toEqual({ "/ai-agency": { answers: 2, questions: 1 } });
    const summer = await t.run(async (ctx) => Object.fromEntries(await citedBetween(ctx, websiteId, holdId, UK, 100, { from: "2026-06-01", to: "2026-08-31" }, key)));
    expect(summer).toEqual({ "/ai-agency": { answers: 1, questions: 1 } });
  });

  test("a question counts once however many assistants answered it and on however many days", async () => {
    const t = harness();
    const { websiteId, holdId } = await setUp(t);
    const OTHER_QUESTION = "who builds ai agents in london";
    await t.run(async (ctx) => {
      // Two assistants answer the first question; a second question is asked of one (Anthony, 16 December 2026).
      const asked = (await ctx.db.query("websiteQuestions").collect())[0]!;
      await ctx.db.patch(asked._id, { engines: ["chatgpt", "perplexity"] });
      await ctx.db.insert("websiteQuestions", { websiteId, companyWebsiteId: holdId, prompt: OTHER_QUESTION, engines: ["chatgpt"], isActive: true, createdAt: 2 });
      const row = (prompt: string, engine: "chatgpt" | "perplexity", days: string[]) => ctx.db.insert("siteCitedPages", {
        websiteId, prompt, engine, locationCode: place, updatedAt: 1, url: PAGE, page: "/ai-agency/", times: days.length, firstDay: days[0]!, lastDay: days.at(-1)!, days,
      });
      await row(QUESTION, "chatgpt", ["2026-09-02", "2026-09-27"]);
      await row(QUESTION, "perplexity", ["2026-09-02", "2026-09-27"]);
      await row(OTHER_QUESTION, "chatgpt", ["2026-09-27"]);
    });
    const key = (page: string) => page.replace(/\/$/, "") || "/";
    const september = await t.run(async (ctx) => Object.fromEntries(await citedBetween(ctx, websiteId, holdId, UK, 100, { from: "2026-09-01", to: "2026-09-30" }, key)));
    // Five answers cited the page, to two questions: the first counts once, not four times.
    expect(september).toEqual({ "/ai-agency": { answers: 5, questions: 2 } });
  });
});
