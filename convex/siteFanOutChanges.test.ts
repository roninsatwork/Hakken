import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import { finishScheduled } from "@/src/test/finishScheduled";
import { useFixedDay } from "@/src/test/realTime";

/**
 * Clients make their own changes on Fan-out queries and Tracked questions
 * (docs/plans/active/clients-make-their-own-changes-plan-2026-12-05.md): the six pieces of new code the plan names.
 */
const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
type Harness = ReturnType<typeof harness>;
const DAY = "2026-09-26";
const VENTURE = "Which venture studio in London helps new founders build a product?";
const AGENCY = "Who are the best AI agencies in London for building AI tools?";

beforeEach(() => useFixedDay());
afterEach(() => vi.useRealTimers());

async function company(t: Harness) {
  return await t.run(async (ctx) => await ctx.db.insert("companies", { name: "Ronins", createdAt: Date.now() }));
}

async function person(t: Harness, companyId: Id<"companies">, role: "USER" | "READ_ONLY") {
  const userId = await t.run(async (ctx) =>
    await ctx.db.insert("users", { name: role, email: `${role}-${Math.random()}@test.com`, role, companyId, createdAt: Date.now() }));
  return t.withIdentity({ subject: userId });
}

/** ronins.co.uk, its two questions, and the answer each assistant's searches came from. */
async function website(t: Harness, companyId: Id<"companies">) {
  return await t.run(async (ctx) => {
    const websiteId = await ctx.db.insert("websites", { host: "ronins.co.uk", displayHost: "ronins.co.uk", firstSeenAt: Date.now() });
    const holdId = await ctx.db.insert("companyWebsites", { companyId, websiteId, relationship: "OWNED", createdAt: Date.now() });
    for (const prompt of [VENTURE, AGENCY]) {
      await ctx.db.insert("websiteQuestions", { websiteId, companyWebsiteId: holdId, prompt, engines: ["chatgpt"], isActive: true, createdAt: Date.now() });
    }
    const pullId = await ctx.db.insert("seoDataPulls", {
      operationId: "ai_citation_chatgpt", family: "AI Optimization", mode: "LIVE", websiteId, taskArgsJson: "{}",
      status: "READY", tag: `t-${Math.random()}`, attempts: 0, costUsd: 0, sandbox: false, submittedAt: Date.now(),
    } as never);
    return { websiteId, holdId, pullId };
  });
}

/** A search ChatGPT ran for a question, filed as a collection files it, then grouped as a collection's end groups it. */
async function ran(t: Harness, site: { holdId: Id<"companyWebsites">; pullId: Id<"seoDataPulls"> }, prompt: string, queries: string[]) {
  await t.run(async (ctx) => {
    for (const query of queries) {
      await ctx.db.insert("promptFanOutQueries", {
        prompt, engine: "chatgpt", query, queryText: query, timesSeen: 3, firstSeenAt: Date.now(), lastSeenAt: Date.now(), lastSeenDay: DAY, lastPullId: site.pullId,
      });
    }
  });
  await t.mutation(internal.fanOutAngles.rebuildHoldAngles, { holdId: site.holdId });
  await finishScheduled(t);
}

async function tracked(t: Harness, holdId: Id<"companyWebsites">, keyword: string) {
  return await t.run(async (ctx) =>
    (await ctx.db.query("websiteKeywords").withIndex("by_hold_keyword", (q) => q.eq("companyWebsiteId", holdId).eq("keyword", keyword)).first())?.isActive === true);
}

describe("a client's own changes to Fan-out queries", () => {
  test("a search the client adds shows on the page, tracked straight away, and its own page names its question", async () => {
    const t = harness();
    const ronins = await company(t);
    const site = await website(t, ronins);
    const client = await person(t, ronins, "USER");

    const added = await client.mutation(api.siteFanOutChanges.addSiteFanOutQuery, { siteId: site.holdId, prompt: VENTURE, queryText: "Venture studio for first-time founders" });
    expect(added).toEqual({ ticked: true });

    const page = await client.query(api.siteAngles.listAngles, { siteId: site.holdId });
    expect(page.added.map((row) => [row.queryText, row.prompt, row.tracked])).toEqual([["Venture studio for first-time founders", VENTURE, true]]);
    expect(page.tracking?.count).toBe(1);

    const own = await client.query(api.siteAngles.keywordAngle, { siteId: site.holdId, keyword: "venture studio for first-time founders" });
    expect(own).toMatchObject({ own: true, questions: [VENTURE], engines: [], answers: [] });
  });

  test("a delete takes off every way of wording the search, for good, and an undo brings them all back", async () => {
    const t = harness();
    const ronins = await company(t);
    const site = await website(t, ronins);
    const client = await person(t, ronins, "USER");
    await ran(t, site, VENTURE, ["venture studio london", "london venture studio", "what is a venture studio"]);
    const row = (await client.query(api.siteAngles.listAngles, { siteId: site.holdId })).rows.find((each) => each.otherWordings.length > 0);
    expect(row?.otherWordings.length).toBe(1);
    await client.mutation(api.siteFanOutTracking.trackSiteFanOutQuery, { siteId: site.holdId, prompt: VENTURE, queries: [row!.query], track: true });

    const removed = await client.mutation(api.siteFanOutChanges.removeSiteFanOutQuery, { siteId: site.holdId, prompt: VENTURE, query: row!.query });
    expect(removed).toEqual({ wasTicked: true });
    // Gone at once, before any rebuild, and no longer checked on Google.
    const searches = async () => (await client.query(api.siteAngles.listAngles, { siteId: site.holdId })).rows.map((each) => each.query).sort();
    expect(await searches()).toEqual(["what is a venture studio"]);
    expect(await tracked(t, site.holdId, row!.query)).toBe(false);

    // Run again by the assistant, in a third wording of the same topic: it stays off.
    await ran(t, site, VENTURE, ["venture studios in london"]);
    expect(await searches()).toEqual(["what is a venture studio"]);

    const back = await client.mutation(api.siteFanOutChanges.restoreSiteFanOutQuery, { siteId: site.holdId, prompt: VENTURE, query: row!.query, ticked: true });
    expect(back).toEqual({ ticked: true });
    await finishScheduled(t);
    // The topic comes back whole, the wording the assistant ran while it was off too.
    const restored = (await client.query(api.siteAngles.listAngles, { siteId: site.holdId })).rows.find((each) => each.key === row!.key);
    expect(restored?.tracked).toBe(true);
    expect(restored?.otherWordings.length).toBe(2);
  });

  test("a change takes the old search off for good and tracks the new words if the old were tracked", async () => {
    const t = harness();
    const ronins = await company(t);
    const site = await website(t, ronins);
    const client = await person(t, ronins, "USER");
    await ran(t, site, AGENCY, ["best ai agencies london", "london best ai agencies"]);
    const row = (await client.query(api.siteAngles.listAngles, { siteId: site.holdId })).rows[0];
    await client.mutation(api.siteFanOutTracking.trackSiteFanOutQuery, { siteId: site.holdId, prompt: AGENCY, queries: [row.query], track: true });

    const changed = await client.mutation(api.siteFanOutChanges.changeSiteFanOutQuery, { siteId: site.holdId, prompt: AGENCY, from: row.query, queryText: "AI product studio UK" });
    expect(changed).toEqual({ ticked: true });

    await ran(t, site, AGENCY, ["best ai agencies in london"]);
    const page = await client.query(api.siteAngles.listAngles, { siteId: site.holdId });
    expect(page.rows).toEqual([]);
    expect(page.added.map((each) => [each.queryText, each.tracked])).toEqual([["AI product studio UK", true]]);
    expect(await tracked(t, site.holdId, row.query)).toBe(false);
  });

  test("people who can only read can't add, change, delete, undo or track a search", async () => {
    const t = harness();
    const ronins = await company(t);
    const site = await website(t, ronins);
    const reader = await person(t, ronins, "READ_ONLY");
    await ran(t, site, VENTURE, ["venture studio london"]);
    const args = { siteId: site.holdId, prompt: VENTURE };
    const refused = /not change its searches/;

    await expect(reader.mutation(api.siteFanOutChanges.addSiteFanOutQuery, { ...args, queryText: "venture studio uk" })).rejects.toThrow(refused);
    await expect(reader.mutation(api.siteFanOutChanges.changeSiteFanOutQuery, { ...args, from: "venture studio london", queryText: "venture studio uk" })).rejects.toThrow(refused);
    await expect(reader.mutation(api.siteFanOutChanges.removeSiteFanOutQuery, { ...args, query: "venture studio london" })).rejects.toThrow(refused);
    await expect(reader.mutation(api.siteFanOutChanges.restoreSiteFanOutQuery, { ...args, query: "venture studio london", ticked: false })).rejects.toThrow(refused);
    await expect(reader.mutation(api.siteFanOutTracking.trackSiteFanOutQuery, { ...args, queries: ["venture studio london"], track: true })).rejects.toThrow(refused);
    expect(await tracked(t, site.holdId, "venture studio london")).toBe(false);
  });
});

describe("a client's own changes to Tracked questions", () => {
  test("pause, ask again and change the words, while people who can only read can't", async () => {
    const t = harness();
    const ronins = await company(t);
    const site = await website(t, ronins);
    const client = await person(t, ronins, "USER");
    const reader = await person(t, ronins, "READ_ONLY");
    const status = async () => (await client.query(api.generativeAsk.trackedQuestions, { siteId: site.holdId })).rows
      .map((row) => [row.prompt, row.isActive]).sort();

    await client.mutation(api.generativeAsk.pauseTrackedQuestion, { siteId: site.holdId, prompt: AGENCY, paused: true });
    expect(await status()).toEqual([[VENTURE, true], [AGENCY, false]]);
    await client.mutation(api.generativeAsk.pauseTrackedQuestion, { siteId: site.holdId, prompt: AGENCY, paused: false });
    expect(await status()).toEqual([[VENTURE, true], [AGENCY, true]]);

    const words = "Which AI agency in London builds tools for small firms?";
    await client.mutation(api.generativeAsk.changeTrackedQuestion, { siteId: site.holdId, prompt: AGENCY, to: words });
    expect(await status()).toEqual([[words, true], [VENTURE, true]]);

    await expect(reader.mutation(api.generativeAsk.pauseTrackedQuestion, { siteId: site.holdId, prompt: VENTURE, paused: true })).rejects.toThrow(/not ask or track/);
    await expect(reader.mutation(api.generativeAsk.changeTrackedQuestion, { siteId: site.holdId, prompt: VENTURE, to: words })).rejects.toThrow(/not ask or track/);
  });

  test("stop tracking stops the Google check of its searches, unless another question tracked has them", async () => {
    const t = harness();
    const ronins = await company(t);
    const site = await website(t, ronins);
    const client = await person(t, ronins, "USER");
    await ran(t, site, VENTURE, ["venture studio london", "startup product development agency"]);
    await ran(t, site, AGENCY, ["startup product development agency"]);
    for (const query of ["venture studio london", "startup product development agency"]) {
      await client.mutation(api.siteFanOutTracking.trackSiteFanOutQuery, { siteId: site.holdId, prompt: VENTURE, queries: [query], track: true });
    }

    await client.mutation(api.generativeAsk.stopTracking, { siteId: site.holdId, prompt: VENTURE });
    await finishScheduled(t);

    expect(await tracked(t, site.holdId, "venture studio london")).toBe(false);
    // The agency question still lists it, so it's still checked.
    expect(await tracked(t, site.holdId, "startup product development agency")).toBe(true);
  });

  test("a search typed in on Tracked keywords stays checked when its question goes", async () => {
    const t = harness();
    const ronins = await company(t);
    const site = await website(t, ronins);
    const client = await person(t, ronins, "USER");
    await ran(t, site, VENTURE, ["venture studio london"]);
    await t.run(async (ctx) => {
      await ctx.db.insert("websiteKeywords", { websiteId: site.websiteId, companyWebsiteId: site.holdId, keyword: "venture studio london", isActive: true, createdAt: Date.now() } as never);
    });

    await client.mutation(api.generativeAsk.stopTracking, { siteId: site.holdId, prompt: VENTURE });
    await finishScheduled(t);
    expect(await tracked(t, site.holdId, "venture studio london")).toBe(true);
  });
});
