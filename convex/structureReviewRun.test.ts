import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import { finishScheduled } from "@/src/test/finishScheduled";
import { useFixedDay } from "@/src/test/realTime";
import { seed, seedLists, type LandingPacker } from "@/src/test/structureReviewSeed";
import { packList } from "./googleAnalyticsLists";
import { LANDING_KEY } from "./structureReviewReads";

const LANDING: LandingPacker = { key: LANDING_KEY, pack: (rows, events) => packList("landing", rows, events) };
import { nextPlace, partIds } from "./structureReviewRun";

/**
 * A site structure review made end to end (site-structure-review-plan-2026-11-26.md phases 2 and 3): Hakken's team
 * presses Make a review, the steps work out the facts and have the reviewer write each part, each section's pages and
 * the plan, and the review waits for approval. The client's users see it only once approved.
 */

const { generate } = vi.hoisted(() => ({ generate: vi.fn() }));
vi.mock("./aiProviderRegistry", async (original) => ({ ...(await original<typeof import("./aiProviderRegistry")>()), generateTextWithResolvedModel: generate }));

const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
type Harness = ReturnType<typeof harness>;

beforeEach(() => { useFixedDay("2026-11-26"); generate.mockReset(); });
afterEach(() => vi.useRealTimers());

/** What a well-behaved reviewer answers, read from the prompt it's given. */
function answerFor(system: string, prompt: string, breakRule = false): string {
  if (system.includes("{\"sections\"")) {
    const ids = prompt.split("The parts to write:")[1].split("\n").map((line) => /^([A-Za-z0-9_]+):/.exec(line)?.[1]).filter((id): id is string => Boolean(id));
    return JSON.stringify({ sections: ids.map((id) => ({ id, closed: "Your pages here do well on Google.", paragraphs: [breakRule ? "Google showed them 5000 times." : "Google showed your pages [[site.impressions]] times."] })) });
  }
  if (system.includes("{\"pages\"")) {
    const paths = [...prompt.matchAll(/^(\/[^:\s]*): “/gm)].map((match) => match[1]);
    return JSON.stringify({ pages: paths.map((path) => ({ path, label: "CHANGE", found: `This page got [[page.${path}.clicks]] clicks.`, do: ["Give it a keyword of its own."] })) });
  }
  const path = /^(\/[^\s“]*) “/m.exec(prompt.split("Each page reviewed")[1] ?? "")?.[1];
  return JSON.stringify({
    steps: [{ when: "FIRST", title: "Give each page its own keyword", sections: ["sharing"], issue: "Two pages share some keywords.", pages: path ? [path] : [], tasks: ["Pick one page for each keyword.", "Link the other page to it."] }],
    first: { says: ["One change would help most."], steps: [{ step: 1, words: "Give each page its own keyword." }] },
    tidy: ["Give every new page its own keyword.", "Link each new page from its Classification's page.", "Check Search Console each month."],
  });
}

async function people(t: Harness, holdId: Id<"companyWebsites">) {
  const ids = await t.run(async (ctx) => {
    const hold = (await ctx.db.get(holdId))!;
    await ctx.db.insert("aiModels", { modelId: "default-agent-model", displayName: "Default", isEnabled: true, isDefault: true, supportedUseCases: ["agent"], lastSyncedAt: 1 });
    const teamId = await ctx.db.insert("users", { email: "team@hakken.test", role: "SUPER_ADMIN", companyId: hold.companyId });
    const clientId = await ctx.db.insert("users", { email: "owner@shop.test", role: "ADMIN", companyId: hold.companyId });
    return { teamId, clientId };
  });
  return { team: t.withIdentity({ subject: ids.teamId }), client: t.withIdentity({ subject: ids.clientId }) };
}

describe("making a site structure review", () => {
  test("works out the facts, writes every part and page and the plan, then waits for approval", async () => {
    const t = harness();
    const { holdId } = await seed(t);
    await seedLists(t, holdId, LANDING);
    const { team, client } = await people(t, holdId);
    let first = true;
    generate.mockImplementation(async ({ systemInstruction, contents }: { systemInstruction: string; contents: Array<{ text: string }> }) => {
      // The first answer types a number, so the reviewer is asked again with the fault.
      const text = answerFor(systemInstruction, contents[0].text, first);
      first = false;
      return { text, inputTokens: 100, outputTokens: 50 };
    });

    await expect(client.mutation(api.structureReviews.makeStructureReview, { siteId: holdId })).rejects.toThrow("Only a super admin");
    const reviewId = await team.mutation(api.structureReviews.makeStructureReview, { siteId: holdId });
    // Pressed again while it's made: the same review.
    expect(await team.mutation(api.structureReviews.makeStructureReview, { siteId: holdId })).toBe(reviewId);
    await finishScheduled(t);
    // Every ask thinks at Low: at Medium, thinking was most of the first real review's cost (26 November 2026).
    expect(new Set(generate.mock.calls.map(([request]) => (request as { thinkingLevel?: string }).thinkingLevel))).toEqual(new Set(["LOW"]));

    const seen = await team.query(api.structureReviews.structureReview, { siteId: holdId });
    expect(seen.team).toBe(true);
    expect(seen.making).toBeNull();
    expect(seen.shown?.review.status).toBe("WAITING");
    expect(seen.shown?.sections.map((section) => section.id)).toEqual(expect.arrayContaining(["stands", "sharing", "blog"]));
    expect(seen.shown?.sections[0].paragraphs[0]).toMatch(/^Google showed your pages [\d,]+ times\.$/);
    expect(seen.shown?.pages.length).toBe(seen.shown?.facts.sections.reduce((sum, section) => sum + section.reviewed.length, 0));
    expect(seen.shown?.pages[0].found).toMatch(/^This page got [\d,]+ clicks\.$/);
    expect(seen.shown?.plan?.steps[0]).toMatchObject({ at: 1, when: "FIRST", title: "Give each page its own keyword" });

    // The client sees nothing until the team approves it.
    expect((await client.query(api.structureReviews.structureReview, { siteId: holdId })).shown).toBeNull();
    await expect(client.mutation(api.structureReviews.approveStructureReview, { siteId: holdId, reviewId })).rejects.toThrow("Only a super admin");
    await team.mutation(api.structureReviews.approveStructureReview, { siteId: holdId, reviewId });
    const approved = await client.query(api.structureReviews.structureReview, { siteId: holdId });
    expect(approved).toMatchObject({ team: false, making: null, failed: null });
    expect(approved.shown?.review.status).toBe("APPROVED");

    // The run is the reviewer's, closed, with every call it made recorded.
    const run = await t.run(async (ctx) => await ctx.db.get((await ctx.db.get(reviewId))!.runId));
    expect(run?.status).toBe("SUCCESS");
  });

  test("asks again for an answer cut off part way, and still finishes the review", async () => {
    const t = harness();
    const { holdId } = await seed(t);
    await seedLists(t, holdId, LANDING);
    const { team } = await people(t, holdId);
    let calls = 0;
    generate.mockImplementation(async ({ systemInstruction, contents }: { systemInstruction: string; contents: Array<{ text: string }> }) => {
      calls += 1;
      // The first More Handles review stopped on an answer that ended 66 letters in.
      if (calls === 1) return { text: "{ \"sections\": [ { \"id\": \"stan", inputTokens: 100, outputTokens: 10 };
      return { text: answerFor(systemInstruction, contents[0].text), inputTokens: 100, outputTokens: 50 };
    });
    await team.mutation(api.structureReviews.makeStructureReview, { siteId: holdId });
    await finishScheduled(t);
    const seen = await team.query(api.structureReviews.structureReview, { siteId: holdId });
    expect(seen.failed).toBeNull();
    expect(seen.shown?.review.status).toBe("WAITING");
    expect(seen.shown?.sections.map((section) => section.id)).toEqual(expect.arrayContaining(["stands", "sharing"]));
  });

  test("starts a review that stopped at its plan again from the plan, keeping the pages it wrote", async () => {
    const t = harness();
    const { holdId } = await seed(t);
    await seedLists(t, holdId, LANDING);
    const { team } = await people(t, holdId);
    let planOk = false;
    generate.mockImplementation(async ({ systemInstruction, contents }: { systemInstruction: string; contents: Array<{ text: string }> }) => {
      const isPlan = !systemInstruction.includes("{\"sections\"") && !systemInstruction.includes("{\"pages\"");
      // Every plan step types a number until the review is started again.
      const text = isPlan && !planOk ? JSON.stringify({ steps: [{ when: "FIRST", title: "Fix 2 pages", sections: [], issue: "Two pages.", pages: [], tasks: ["Do 3 things."] }], first: { says: [], steps: [] }, tidy: [] }) : answerFor(systemInstruction, contents[0].text);
      return { text, inputTokens: 100, outputTokens: 50 };
    });
    const reviewId = await team.mutation(api.structureReviews.makeStructureReview, { siteId: holdId });
    await finishScheduled(t);
    const failed = await team.query(api.structureReviews.structureReview, { siteId: holdId });
    expect(failed.failed?.failedWhy).toBe("PLAN");
    const calls = generate.mock.calls.length;
    planOk = true;
    await t.mutation(internal.structureReviews.resumeStructureReviewInternal, { reviewId, place: "PLAN" });
    await finishScheduled(t);
    const seen = await team.query(api.structureReviews.structureReview, { siteId: holdId });
    expect(seen.shown?.review.status).toBe("WAITING");
    expect(seen.shown?.plan?.steps[0].title).toBe("Give each page its own keyword");
    expect(seen.shown?.pages.length).toBeGreaterThan(0);
    // Only the plan was asked again: one call, its parts and pages kept.
    expect(generate.mock.calls.length).toBe(calls + 1);
  });

  test("says why when Search Console isn't connected", async () => {
    const t = harness();
    const { holdId } = await seed(t);
    const { team } = await people(t, holdId);
    await t.run(async (ctx) => {
      const link = await ctx.db.query("searchConsoleConnections").withIndex("by_hold", (q) => q.eq("companyWebsiteId", holdId)).first();
      await ctx.db.patch(link!._id, { status: "DISCONNECTED" });
    });
    await team.mutation(api.structureReviews.makeStructureReview, { siteId: holdId });
    await finishScheduled(t);
    const seen = await team.query(api.structureReviews.structureReview, { siteId: holdId });
    expect(seen.shown).toBeNull();
    expect(seen.failed?.failedWhy).toBe("NO_SEARCH_CONSOLE");
    expect(generate).not.toHaveBeenCalled();
  });

  test("a stranger's company can't read or make another website's review", async () => {
    const t = harness();
    const { holdId } = await seed(t);
    const strangerId = await t.run(async (ctx) => {
      const otherId = await ctx.db.insert("companies", { name: "Rival", createdAt: 1 });
      return await ctx.db.insert("users", { email: "someone@rival.test", role: "ADMIN", companyId: otherId });
    });
    const stranger = t.withIdentity({ subject: strangerId });
    await expect(stranger.query(api.structureReviews.structureReview, { siteId: holdId })).rejects.toThrow();
  });
});

describe("the order of a review's steps", () => {
  test("goes from the facts to the parts, each section's pages, the plan and done", async () => {
    const t = harness();
    const { holdId } = await seed(t);
    await seedLists(t, holdId, LANDING);
    const result = await t.action(async (ctx) => (await import("./structureReviewFacts")).readFacts(ctx, holdId));
    if ("missing" in result) throw new Error(result.missing);
    const places: string[] = [];
    for (let place = "FACTS"; place !== "DONE"; place = nextPlace(place, result.facts)) places.push(place);
    const writing = Math.ceil(partIds(result.facts).length / 6);
    expect(writing).toBe(2);
    expect(places).toEqual(["FACTS", ...Array.from({ length: writing }, (_, at) => `SECTIONS:${at}`), ...result.facts.sections.map((_, at) => `PAGES:${at}`), "PLAN"]);
  });
});
