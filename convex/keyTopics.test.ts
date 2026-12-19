import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { finishDueNow, finishScheduled } from "@/src/test/finishScheduled";
import { useFixedDay } from "@/src/test/realTime";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { purgeHoldKeyTopics, READ_STALLED_MS } from "./keyTopics";
import schema from "./schema";
import { MOST_KEY_TOPICS } from "./utils/keyTopics";

/**
 * Settings → a website → Key topics: who may read and change them, the two AI buttons with a made-up model, what a press
 * costs, and the one sort after the last change.
 */

const { generate, fetchPage, sorted } = vi.hoisted(() => ({ generate: vi.fn(), fetchPage: vi.fn(), sorted: vi.fn() }));
vi.mock("./aiProviderRegistry", async (original) => ({ ...(await original<typeof import("./aiProviderRegistry")>()), generateTextWithResolvedModel: generate }));
vi.mock("./webScrapeActions", async (original) => ({ ...(await original<typeof import("./webScrapeActions")>()), fetchPage }));
// The sort itself is tested in topicKeySort.test.ts. Here, only that it's asked for once.
vi.mock("./topicKeySort", async (original) => {
  const { internalAction } = await import("./_generated/server");
  const { v } = await import("convex/values");
  return { ...(await original<typeof import("./topicKeySort")>()), sortAgain: internalAction({ args: { companyWebsiteId: v.id("companyWebsites") }, returns: v.null(), handler: async (_ctx, args) => { sorted(args.companyWebsiteId); return null; } }) };
});

const says = (answer: unknown) => generate.mockResolvedValue({ text: JSON.stringify(answer), inputTokens: 2000, outputTokens: 200 });
const shownPages = () => (JSON.parse(generate.mock.calls.at(-1)?.[0].contents[0].text) as { pages: string[] }).pages;

beforeEach(() => {
  useFixedDay("2026-12-10");
  generate.mockReset();
  sorted.mockReset();
  fetchPage.mockReset().mockResolvedValue({ status: "error", reason: "refused", httpStatus: 403, detail: "" });
});
afterEach(() => vi.useRealTimers());

async function setUp(spent = false) {
  const t = convexTest(schema, import.meta.glob("./**/*.*s"));
  const ids = await t.run(async (ctx) => {
    const now = Date.now();
    const companyId = await ctx.db.insert("companies", { name: "Plumbs", createdAt: now });
    const otherCompany = await ctx.db.insert("companies", { name: "Elsewhere", createdAt: now });
    const adminId = await ctx.db.insert("users", { name: "Admin", email: "admin@plumbs.example", role: "ADMIN", companyId, createdAt: now });
    const memberId = await ctx.db.insert("users", { name: "Member", email: "member@plumbs.example", role: "USER", companyId, createdAt: now });
    const strangerId = await ctx.db.insert("users", { name: "Stranger", email: "admin@elsewhere.example", role: "ADMIN", companyId: otherCompany, createdAt: now });
    const websiteId = await ctx.db.insert("websites", { host: "plumbs.example", displayHost: "plumbs.example", firstSeenAt: now });
    const siteId = await ctx.db.insert("companyWebsites", { companyId, websiteId, relationship: "OWNED", createdAt: now });
    for (const page of ["/boilers/", "/boiler-repair/", "/drains/", "/bathrooms/", "/wet-rooms/", "/radiators/"]) {
      await ctx.db.insert("holdPages", { companyWebsiteId: siteId, page, crawled: true, shown: false, clicks: 0, ranks: false, pageType: "SERVICE" });
    }
    // A company has its plan's credits each month. Here, this month's are spent.
    if (spent) await ctx.db.insert("creditBatches", { companyId, source: "plan", month: "2026-12", granted: 100, left: 0, startsAt: now - 1000, endsAt: now + 1_000_000_000, state: "open", createdAt: now });
    return { companyId, websiteId, siteId, adminId, memberId, strangerId };
  });
  return { t, ...ids, admin: t.withIdentity({ subject: ids.adminId }), member: t.withIdentity({ subject: ids.memberId }), stranger: t.withIdentity({ subject: ids.strangerId }) };
}
type Setup = Awaited<ReturnType<typeof setUp>>;

const names = async (setup: Setup) => (await setup.admin.query(api.keyTopics.myKeyTopics, { siteId: setup.siteId })).topics.map((topic) => topic.name);
const idOf = async (setup: Setup, name: string) => (await setup.admin.query(api.keyTopics.myKeyTopics, { siteId: setup.siteId })).topics.find((topic) => topic.name === name)?._id as Id<"keyTopics">;
const charges = (setup: Setup) => setup.t.run(async (ctx) => (await ctx.db.query("creditCharges").collect()).filter((charge) => charge.kind === "keyTopics"));

describe("who may read and change a website's key topics", () => {
  test("the company reads them, only its admin changes them, and another company does neither", async () => {
    const setup = await setUp();
    const { admin, member, stranger, siteId } = setup;
    await admin.mutation(api.keyTopics.addKeyTopic, { siteId, name: "Boilers", covers: "Repairs" });
    expect((await member.query(api.keyTopics.myKeyTopics, { siteId })).topics.map((topic) => topic.name)).toEqual(["Boilers"]);
    await expect(member.mutation(api.keyTopics.addKeyTopic, { siteId, name: "Drains", covers: "" })).rejects.toThrow();
    await expect(member.mutation(api.keyTopics.findMyTopics, { siteId })).rejects.toThrow();
    await expect(member.mutation(api.keyTopics.suggestWhatItCovers, { siteId, name: "Drains" })).rejects.toThrow();
    const topicId = await idOf(setup, "Boilers");
    await expect(member.mutation(api.keyTopics.saveKeyTopic, { siteId, topicId, name: "Boilers", covers: "New" })).rejects.toThrow();
    await expect(member.mutation(api.keyTopics.removeKeyTopic, { siteId, topicId })).rejects.toThrow();
    await expect(stranger.query(api.keyTopics.myKeyTopics, { siteId })).rejects.toThrow();
    await expect(stranger.mutation(api.keyTopics.removeKeyTopic, { siteId, topicId: await idOf(setup, "Boilers") })).rejects.toThrow();
    expect(await names(setup)).toEqual(["Boilers"]);
  });

  test("a topic of another website of the company's isn't reached through this one", async () => {
    const setup = await setUp();
    const topicId = await setup.t.run(async (ctx) => {
      const websiteId = await ctx.db.insert("websites", { host: "shop.example", displayHost: "shop.example", firstSeenAt: Date.now() });
      const companyWebsiteId = await ctx.db.insert("companyWebsites", { companyId: setup.companyId, websiteId, relationship: "OWNED", createdAt: Date.now() });
      return await ctx.db.insert("keyTopics", { companyId: setup.companyId, companyWebsiteId, name: "Taps", covers: "", from: "PERSON", updatedAt: Date.now() });
    });
    await expect(setup.admin.mutation(api.keyTopics.removeKeyTopic, { siteId: setup.siteId, topicId })).rejects.toThrow("isn't on your list");
  });
});

describe("with Insights switched off for the company", () => {
  const switchOff = (setup: Setup) => setup.t.run(async (ctx) => { await ctx.db.insert("featureSwitches", { companyId: setup.companyId, featuresOff: ["insights"], updatedAt: Date.now() }); });

  test("its admin can't read, change or pay for topics, and the saved ones are kept", async () => {
    const setup = await setUp();
    const { admin, siteId, t } = setup;
    await admin.mutation(api.keyTopics.addKeyTopic, { siteId, name: "Boilers", covers: "Repairs" });
    const topicId = await idOf(setup, "Boilers");
    await switchOff(setup);
    const off = "switched off for your workspace";
    await expect(admin.query(api.keyTopics.myKeyTopics, { siteId })).rejects.toThrow(off);
    await expect(admin.query(api.keyTopics.myFoundTopics, { siteId })).rejects.toThrow(off);
    await expect(admin.query(api.keyTopics.mySuggestion, { siteId, press: 1 })).rejects.toThrow(off);
    await expect(admin.mutation(api.keyTopics.addKeyTopic, { siteId, name: "Drains", covers: "" })).rejects.toThrow(off);
    await expect(admin.mutation(api.keyTopics.addFoundTopics, { siteId, press: 1, names: ["Drains"] })).rejects.toThrow(off);
    await expect(admin.mutation(api.keyTopics.saveKeyTopic, { siteId, topicId, name: "Boilers", covers: "New" })).rejects.toThrow(off);
    await expect(admin.mutation(api.keyTopics.joinKeyTopics, { siteId, topicId, otherId: topicId })).rejects.toThrow(off);
    await expect(admin.mutation(api.keyTopics.removeKeyTopic, { siteId, topicId })).rejects.toThrow(off);
    await expect(admin.mutation(api.keyTopics.findMyTopics, { siteId })).rejects.toThrow(off);
    await expect(admin.mutation(api.keyTopics.suggestWhatItCovers, { siteId, name: "Drains" })).rejects.toThrow(off);
    expect(generate).not.toHaveBeenCalled();
    expect(await charges(setup)).toEqual([]);
    expect(await t.run(async (ctx) => (await ctx.db.query("keyTopics").collect()).map((row) => row.name))).toEqual(["Boilers"]);
  });

  test("a change made just before it went off sorts nothing", async () => {
    const setup = await setUp();
    await setup.admin.mutation(api.keyTopics.addKeyTopic, { siteId: setup.siteId, name: "Boilers", covers: "" });
    await switchOff(setup);
    await finishScheduled(setup.t);
    expect(sorted).not.toHaveBeenCalled();
  });
});

describe("changing them", () => {
  test("a name is kept once, and there's a most a website can have", async () => {
    const setup = await setUp();
    const add = (name: string) => setup.admin.mutation(api.keyTopics.addKeyTopic, { siteId: setup.siteId, name, covers: "" });
    await add("Boilers");
    await expect(add(" boilers ")).rejects.toThrow("already one of your topics");
    await expect(add("  ")).rejects.toThrow("Type a name");
    for (let at = 1; at < MOST_KEY_TOPICS; at += 1) await add(`Topic ${at}`);
    await expect(add("One more")).rejects.toThrow(`up to ${MOST_KEY_TOPICS} topics`);
  });

  test("a joined topic comes off, its words go in, and it isn't offered again", async () => {
    const setup = await setUp();
    const { admin, siteId, t } = setup;
    says({ sells: "services", topics: [{ name: "Boilers", covers: "Repairs", pages: [1] }, { name: "Radiators", covers: "New radiators", pages: [2] }, { name: "Drains", covers: "Blocked drains", pages: [3] }] });
    await admin.mutation(api.keyTopics.findMyTopics, { siteId });
    await finishDueNow(t);
    const read = await admin.query(api.keyTopics.myFoundTopics, { siteId });
    await admin.mutation(api.keyTopics.addFoundTopics, { siteId, press: read!.press, names: ["Boilers", "Radiators"] });
    expect(await admin.query(api.keyTopics.myKeyTopics, { siteId })).toMatchObject({ allFromWebsite: true });
    await admin.mutation(api.keyTopics.joinKeyTopics, { siteId, topicId: await idOf(setup, "Boilers"), otherId: await idOf(setup, "Radiators") });
    const after = await admin.query(api.keyTopics.myKeyTopics, { siteId });
    expect(after.topics).toMatchObject([{ name: "Boilers", covers: "Repairs and new radiators" }]);
    // A person has changed one, so they no longer all came from the pages.
    expect(after.allFromWebsite).toBe(false);
    expect((await admin.query(api.keyTopics.myFoundTopics, { siteId }))?.topics.map((topic) => topic.name)).toEqual(["Drains"]);
  });

  test("three changes in a minute sort the keywords once, after the last", async () => {
    const setup = await setUp();
    for (const name of ["Boilers", "Drains", "Bathrooms"]) {
      await setup.admin.mutation(api.keyTopics.addKeyTopic, { siteId: setup.siteId, name, covers: "" });
      vi.setSystemTime(Date.now() + 20_000);
    }
    await finishScheduled(setup.t);
    expect(sorted.mock.calls).toEqual([[setup.siteId]]);
  });
});

describe("Add topics from your website", () => {
  test("it reads the website's own pages, is charged once, and adds nothing until it's pressed", async () => {
    const setup = await setUp();
    const { admin, siteId, t } = setup;
    says({ sells: "services", topics: [{ name: "Boilers", covers: "Boiler repairs", pages: [1] }, { name: "Made up", covers: "Nothing", pages: [40] }] });
    await admin.mutation(api.keyTopics.findMyTopics, { siteId });
    // Pressed again while it reads: the same reading.
    await admin.mutation(api.keyTopics.findMyTopics, { siteId });
    await finishDueNow(t);
    expect(generate).toHaveBeenCalledTimes(1);
    expect(shownPages()).toHaveLength(6);
    expect(fetchPage).not.toHaveBeenCalled();
    const read = await admin.query(api.keyTopics.myFoundTopics, { siteId });
    expect(read).toMatchObject({ status: "DONE", topics: [{ name: "Boilers", covers: "Boiler repairs" }] });
    expect(await names(setup)).toEqual([]);
    expect(await charges(setup)).toMatchObject([{ state: "charged", creditsOut: 2 }]);
    await expect(admin.mutation(api.keyTopics.addFoundTopics, { siteId, press: read!.press - 1, names: ["Boilers"] })).rejects.toThrow("read again since");
    await admin.mutation(api.keyTopics.addFoundTopics, { siteId, press: read!.press, names: ["Boilers", "Not found"] });
    expect(await names(setup)).toEqual(["Boilers"]);
  });

  test("a website just added is read from its own menu", async () => {
    const setup = await setUp();
    await setup.t.run(async (ctx) => { for (const row of await ctx.db.query("holdPages").collect()) await ctx.db.delete(row._id); });
    fetchPage.mockResolvedValue({ status: "success", url: "https://plumbs.example/", markdown: "", links: ["https://plumbs.example/boilers/", "https://plumbs.example/drains/", "https://elsewhere.example/x/"], metadata: {} });
    says({ sells: "services", topics: [{ name: "Drains", covers: "Blocked drains", pages: [2] }] });
    await setup.admin.mutation(api.keyTopics.findMyTopics, { siteId: setup.siteId });
    await finishDueNow(setup.t);
    expect(shownPages().join(" ")).toContain("/drains");
    expect(shownPages().join(" ")).not.toContain("elsewhere");
    expect((await setup.admin.query(api.keyTopics.myFoundTopics, { siteId: setup.siteId }))?.topics).toHaveLength(1);
  });

  test("a reading that fails, can't be read or stops costs nothing and says so", async () => {
    const setup = await setUp();
    const { admin, siteId, t } = setup;
    generate.mockRejectedValue(new Error("The model is down"));
    await admin.mutation(api.keyTopics.findMyTopics, { siteId });
    await finishDueNow(t);
    expect(await admin.query(api.keyTopics.myFoundTopics, { siteId })).toMatchObject({ status: "FAILED", topics: [] });
    generate.mockResolvedValue({ text: "Sorry, no.", inputTokens: 1, outputTokens: 1 });
    await admin.mutation(api.keyTopics.findMyTopics, { siteId });
    await finishDueNow(t);
    expect(await admin.query(api.keyTopics.myFoundTopics, { siteId })).toMatchObject({ status: "FAILED" });
    // One that stops without a word is ended by its watch, and a later answer to it is ignored.
    const { press } = await admin.mutation(api.keyTopics.findMyTopics, { siteId });
    const [watch] = await t.run(async (ctx) => (await ctx.db.system.query("_scheduled_functions").collect()).filter((job) => job.state.kind === "pending" && job.name === "keyTopics:endRead" && (job.args[0] as { press: number }).press === press));
    expect(watch.scheduledTime - press).toBeLessThanOrEqual(READ_STALLED_MS + 1000);
    await t.mutation(internal.keyTopics.endRead, watch.args[0] as never);
    await t.mutation(internal.keyTopics.endRead, { companyWebsiteId: siteId, kind: "FIND", press, sells: "SERVICE", topics: [{ name: "Late", covers: "Too late" }] });
    expect(await admin.query(api.keyTopics.myFoundTopics, { siteId })).toMatchObject({ status: "FAILED", topics: [] });
    expect(await charges(setup)).toEqual([]);
  });

  test("without the credits for it, nothing is read", async () => {
    const setup = await setUp(true);
    await expect(setup.admin.mutation(api.keyTopics.findMyTopics, { siteId: setup.siteId })).rejects.toThrow("This uses 2 credits");
    expect(generate).not.toHaveBeenCalled();
  });
});

describe("Suggest what it covers", () => {
  test("it answers the press that asked, and saves nothing to the topic", async () => {
    const setup = await setUp();
    const { admin, siteId, t } = setup;
    says({ covers: "Blocked drains and new drains.", pages: [3] });
    const { press } = await admin.mutation(api.keyTopics.suggestWhatItCovers, { siteId, name: "Drains" });
    expect(await admin.query(api.keyTopics.mySuggestion, { siteId, press })).toMatchObject({ status: "READING" });
    await finishDueNow(t);
    expect(await admin.query(api.keyTopics.mySuggestion, { siteId, press })).toEqual({ status: "DONE", name: "Drains", covers: "Blocked drains and new drains" });
    expect(await admin.query(api.keyTopics.mySuggestion, { siteId, press: press + 1 })).toBeNull();
    expect(await names(setup)).toEqual([]);
  });
});

describe("checking what is found alone", () => {
  test("the saved topics aren't shown to the model, and nothing is saved or charged", async () => {
    const setup = await setUp();
    await setup.t.mutation(internal.keyTopics.fillEmptyInternal, { companyWebsiteId: setup.siteId, topics: [{ name: "Saved one", covers: "Kept from the model" }] });
    says({ sells: "services", topics: [{ name: "Saved one", covers: "Found again", pages: [1] }] });
    expect(await setup.t.action(internal.keyTopicsRun.checkFinding, { companyWebsiteId: setup.siteId })).toEqual({ topics: [{ name: "Saved one", covers: "Found again" }], pages: 6 });
    expect(JSON.stringify(generate.mock.calls[0])).not.toContain("Kept from the model");
    expect((await setup.admin.query(api.keyTopics.myKeyTopics, { siteId: setup.siteId })).topics).toMatchObject([{ name: "Saved one", covers: "Kept from the model" }]);
    expect(await charges(setup)).toEqual([]);
  });
});

describe("topics read without a press", () => {
  test("are saved only while the website has none, and go with the website", async () => {
    const setup = await setUp();
    const fill = (name: string) => setup.t.mutation(internal.keyTopics.fillEmptyInternal, { companyWebsiteId: setup.siteId, topics: [{ name, covers: "" }] });
    expect(await fill("Boilers")).toBe(1);
    expect(await fill("Drains")).toBe(0);
    expect(await names(setup)).toEqual(["Boilers"]);
    await finishScheduled(setup.t);
    expect(sorted).not.toHaveBeenCalled();
    await setup.t.run(async (ctx) => await purgeHoldKeyTopics(ctx, setup.siteId));
    expect(await names(setup)).toEqual([]);
  });
});
