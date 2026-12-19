import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import schema from "./schema";
import { finishScheduled } from "@/src/test/finishScheduled";
import { useFixedDay } from "@/src/test/realTime";
import { INSIGHTS_LEAD_ROLE } from "./utils/agentRoles";
import { OLD_PAGES_READ } from "./seesOldPages";

/**
 * The eye pressed on Insights → Freshness (sitemap-and-freshness-plan-2026-12-18.md, step 9): the old pages Google shows most
 * are read then and at no other time, kept for the month, charged to the press, and handed to the writer; what it quotes is
 * looked up on them. Firecrawl and the models are made up here.
 */
const { generate, decide, fetched } = vi.hoisted(() => ({ generate: vi.fn(), decide: vi.fn(), fetched: vi.fn() }));
vi.mock("./vertexDecisionsService", async (original) => ({ ...(await original<typeof import("./vertexDecisionsService")>()), askVertexDecisions: decide }));
vi.mock("./aiProviderRegistry", async (original) => ({ ...(await original<typeof import("./aiProviderRegistry")>()), generateTextWithResolvedModel: generate }));
vi.mock("./webScrapeActions", async (original) => ({ ...(await original<typeof import("./webScrapeActions")>()), fetchPage: fetched }));

const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
const OLD = ["/app-developers-london/", "/digital-marketing-agency/", "/hub/google-ad-grants/", "/fourth-page/"];
const DATA = {
  website: "acme-shop.test", dates: "1 to 17 December", datesBefore: "1 to 17 November", pagesWithADate: 142, oldPages: 91, changedLately: 14,
  google: { clicks: 95, impressions: 289_348, oldClicks: 4, oldImpressions: 28_799, oldClicksBefore: 13, oldLongTail: 0, oldLongTailBefore: 5, longTail: 5 },
  ages: [{ name: "1 to 2 years", pageCount: 75, clicks: 4, impressions: 26_139 }], sharedDates: null, noDate: null,
  oldPagesShownMost: OLD.map((name, at) => ({ name, lastChanged: "1 November 2025", monthsUnchanged: 13, impressions: 11_431 - at * 2_000, clicks: 0, clicksBefore: 0 })),
  oldPagesThatLostClicks: [],
};

beforeEach(() => {
  useFixedDay("2026-12-19");
  vi.stubEnv("FIRECRAWL_API_KEY", "test");
  generate.mockReset();
  decide.mockReset();
  fetched.mockReset().mockImplementation(async ({ url }: { url: string }) => (url.includes("digital-marketing")
    ? { status: "error", reason: "refused", httpStatus: 404 }
    : { status: "success", markdown: `${"Words about our work. ".repeat(60)}Our 2023 prices start at £15,000. ${url}`, metadata: { url, statusCode: 200 }, structuredData: [] }));
});
afterEach(() => vi.useRealTimers());

async function pressed(screen: string, steps: string[]) {
  const t = harness();
  const { siteId, userId } = await t.run(async (ctx) => {
    const companyId = await ctx.db.insert("companies", { name: "Acme", createdAt: 1 });
    const userId = await ctx.db.insert("users", { name: "User", email: "user@acme-shop.test", role: "USER", companyId, createdAt: 1 });
    const websiteId = await ctx.db.insert("websites", { host: "acme-shop.test", displayHost: "acme-shop.test", firstSeenAt: 1 });
    const siteId = await ctx.db.insert("companyWebsites", { companyId, websiteId, relationship: "OWNED", createdAt: 1 });
    for (const role of [INSIGHTS_LEAD_ROLE, "INSIGHTS_PAGE_DECISIONS", "INSIGHTS_SEO_REPORT", "INSIGHTS_EDITOR"]) {
      await ctx.db.insert("agents", { name: role, systemKey: role, modelId: "test", thinkingMode: false, isActive: true, createdAt: 1, updatedAt: 1 });
    }
    return { siteId, userId };
  });
  generate.mockResolvedValue({
    text: JSON.stringify({
      says: ["Clicks to pages over a year old fell to [[f1.now]], from [[f1.before]].", "[[f2.value]] of your pages haven't changed in a year.", "Long searches sent them [[f3.now]] clicks, from [[f3.before]].", "Google showed /app-developers-london/ [[f4.value]] times."],
      steps: steps.map((words) => ({ words, link: 0 })),
    }),
    inputTokens: 100, outputTokens: 40,
  });
  const user = t.withIdentity({ subject: userId });
  const press = async () => {
    const asked = await user.mutation(api.seesAsk.askSees, {
      siteId, screen, about: "Freshness", path: "/app/insights/site/freshness", period: "thisMonth", country: "", device: "", facts: [], shop: false, data: DATA,
      links: [{ label: "Open /app-developers-london/", href: "/app/insights/site/pages/page?key=%2Fapp-developers-london" }],
    });
    await finishScheduled(t);
    return await user.query(api.seesAsk.seesAnswer, { siteId, key: asked.key });
  };
  return { t, press };
}

describe("a press on Freshness", () => {
  const QUOTED = "Change “2023 prices start at £15,000” on /app-developers-london/ to today's.";

  test("reads the old pages Google shows most, hands their words to the writer, and keeps a step whose quote is on one", async () => {
    const { t, press } = await pressed("insights.freshness", [QUOTED, "Change “2019 prices” on /app-developers-london/."]);
    const answer = await press();
    expect(answer).toMatchObject({ status: "WRITTEN", role: "INSIGHTS_PAGE_DECISIONS" });
    // The quote on the page stands with its own numbers; the one that isn't there is gone.
    expect(answer?.steps.map((step: { words: string }) => step.words)).toEqual([QUOTED]);
    expect(fetched.mock.calls.map(([ask]) => ask.url)).toEqual(OLD.slice(0, OLD_PAGES_READ).map((path) => `https://acme-shop.test${path}`));
    const prompt = JSON.stringify(generate.mock.calls[0]);
    expect(prompt).toContain("pagesRead");
    expect(prompt).toContain("2023 prices start at £15,000");
    const held = await t.run(async (ctx) => ({
      reads: await ctx.db.query("topicPageReads").collect(),
      costs: (await ctx.db.query("agentTransactions").collect()).filter((row) => row.providerKey === "firecrawl"),
      logs: (await ctx.db.query("agentLogs").collect()).filter((log) => log.interactionType === "Read the old pages"),
    }));
    expect(held.reads.map((read) => [read.month, read.status])).toEqual([["2026-12", "READ"], ["2026-12", "FAILED"], ["2026-12", "READ"]]);
    expect(held.costs.map((row) => [row.costUsd, row.actionContext])).toEqual([[0.003, "Read 3 old pages of acme-shop.test"]]);
    expect(held.logs[0].responseContent).toBe("2 of 3 read: /app-developers-london/, /hub/google-ad-grants/. Not read: /digital-marketing-agency/. 3 bought.");
  });

  test("pages read this month already aren't read or paid for again, and a reader that fails leaves the figures' words", async () => {
    const { t, press } = await pressed("insights.freshness", [QUOTED]);
    await t.run(async (ctx) => {
      for (const path of OLD.slice(0, 3)) {
        await ctx.db.insert("topicPageReads", { url: `https://www.acme-shop.test${path}`, landedUrl: `https://www.acme-shop.test${path}`, host: "acme-shop.test", month: "2026-12", status: "READ", words: 9, headings: [], links: [], figures: 0, author: false, dates: [], updated: [], faq: false, text: "Our 2023 prices start at £15,000.", readAt: 1 });
      }
    });
    expect((await press())?.steps).toHaveLength(1);
    expect(fetched).not.toHaveBeenCalled();

    const broken = await pressed("insights.freshness", ["Look at /app-developers-london/ first."]);
    fetched.mockRejectedValue(new Error("no reader"));
    expect(await broken.press()).toMatchObject({ status: "WRITTEN", steps: [{ words: "Look at /app-developers-london/ first." }] });
  });

  test("no other page's press reads any", async () => {
    const { press } = await pressed("insights.centrality", []);
    await press();
    expect(fetched).not.toHaveBeenCalled();
    expect(internal.seesAskActions.writeSeesAnswer).toBeDefined();
  });
});
