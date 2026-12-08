import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import { collectionDayOf } from "./utils/collectionDay";
import { useFixedDay } from "@/src/test/realTime";

/**
 * A company admin's own settings for their websites, in Settings → Your websites
 * (docs/plans/active/clients-mix-build-plan-2026-12-05.md): the company's own websites only, saved through Admin's
 * cores, with what deletes figures left to the super admin.
 */
const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
type Harness = ReturnType<typeof harness>;

beforeEach(() => useFixedDay());
afterEach(() => vi.useRealTimers());

async function setUp(t: Harness) {
  return await t.run(async (ctx) => {
    const now = Date.now();
    const companyId = await ctx.db.insert("companies", { name: "Ronins", createdAt: now });
    const websiteId = await ctx.db.insert("websites", { host: "ronins.co.uk", displayHost: "ronins.co.uk", firstSeenAt: now });
    const siteId = await ctx.db.insert("companyWebsites", { companyId, websiteId, relationship: "OWNED", createdAt: now });
    const rivalWebsiteId = await ctx.db.insert("websites", { host: "studiograft.co.uk", displayHost: "studiograft.co.uk", firstSeenAt: now });
    const rivalId = await ctx.db.insert("companyWebsites", { companyId, websiteId: rivalWebsiteId, relationship: "TRACKED", againstWebsiteId: websiteId, createdAt: now });
    const otherCompanyId = await ctx.db.insert("companies", { name: "Other", createdAt: now });
    const otherSiteId = await ctx.db.insert("companyWebsites", { companyId: otherCompanyId, websiteId, relationship: "OWNED", createdAt: now });
    await ctx.db.insert("websiteKeywords", { websiteId, companyWebsiteId: siteId, keyword: "ai agency london", isActive: true, createdAt: now });
    await ctx.db.insert("websiteKeywords", { websiteId, companyWebsiteId: siteId, keyword: "web design surrey", isActive: false, createdAt: now });
    const adminId = await ctx.db.insert("users", { name: "Admin", email: "admin@ronins.test", role: "ADMIN", companyId, createdAt: now });
    const userId = await ctx.db.insert("users", { name: "User", email: "user@ronins.test", role: "USER", companyId, createdAt: now });
    return { companyId, websiteId, siteId, rivalId, otherSiteId, adminId, userId };
  });
}

describe("Settings → Your websites", () => {
  test("lists the company's own websites, each with what's tracked for it", async () => {
    const t = harness();
    const s = await setUp(t);
    const admin = t.withIdentity({ subject: s.adminId });
    expect(await admin.query(api.websiteSettings.myWebsites, {})).toEqual([
      // The paused search counts too, as Tracked searches counts it.
      { siteId: s.siteId, host: "ronins.co.uk", settingUp: false, tracked: 1, searches: 2, questions: 0 },
    ]);
    // Everyone in the company sees it, a member who isn't its admin too.
    expect(await t.withIdentity({ subject: s.userId }).query(api.websiteSettings.myWebsites, {})).toHaveLength(1);
  });

  test("a website's page is the company's own website's, never a tracked one's or another company's", async () => {
    const t = harness();
    const s = await setUp(t);
    const admin = t.withIdentity({ subject: s.adminId });
    const page = await admin.query(api.websiteSettings.mySiteSettings, { siteId: s.siteId });
    expect(page).toMatchObject({ host: "ronins.co.uk", names: [], countries: ["gbr"], countryLimit: 3, classifications: 0, pages: 0 });
    // Neither is read: the page says the website isn't one the company owns, in place of failing.
    expect(await admin.query(api.websiteSettings.mySiteSettings, { siteId: s.rivalId })).toBeNull();
    expect(await admin.query(api.websiteSettings.mySiteSettings, { siteId: s.otherSiteId })).toBeNull();
    await expect(admin.mutation(api.websiteSettings.setMyBusiness, { siteId: s.otherSiteId, sector: "Agency", marketLabel: "UK", description: "" })).rejects.toThrow();
  });

  test("names and what the business does save through Admin's checks, audited as from Settings", async () => {
    const t = harness();
    const s = await setUp(t);
    const admin = t.withIdentity({ subject: s.adminId });
    await admin.mutation(api.websiteSettings.setMyNames, { siteId: s.siteId, names: [{ name: "Ronins", isPrimary: true }, { name: "Ronnins", kind: "MISSPELLING" }] });
    await admin.mutation(api.websiteSettings.setMyBusiness, { siteId: s.siteId, sector: "Digital agency", marketLabel: "London, United Kingdom", description: "Web design and AI products." });
    expect(await admin.query(api.websiteSettings.mySiteSettings, { siteId: s.siteId })).toMatchObject({
      names: [{ name: "Ronins", isPrimary: true }, { name: "Ronnins", kind: "MISSPELLING" }],
      sector: "Digital agency",
      marketLabel: "London, United Kingdom",
      businessDescription: "Web design and AI products.",
    });
    await expect(admin.mutation(api.websiteSettings.setMyNames, { siteId: s.siteId, names: Array.from({ length: 6 }, (_, index) => ({ name: `Ronins ${index}` })) }))
      .rejects.toThrow(/at most 5 names/);
    const audits = await t.run(async (ctx) => (await ctx.db.query("auditLogs").collect()).map((row) => [row.actionType, JSON.parse(row.metadata ?? "{}").from]));
    expect(audits).toEqual([["SET_HOLD_BRAND_NAMES", "SETTINGS"], ["SET_HOLD_BUSINESS_PROFILE", "SETTINGS"]]);
  });

  test("a first country keeps the main one first, so nothing is deleted, and the limit is refused plainly", async () => {
    const t = harness();
    const s = await setUp(t);
    const admin = t.withIdentity({ subject: s.adminId });
    await admin.mutation(api.websiteSettings.addMyCountries, { siteId: s.siteId, countries: ["irl"] });
    expect((await admin.query(api.websiteSettings.mySiteSettings, { siteId: s.siteId }))!.countries).toEqual(["gbr", "irl"]);
    await admin.mutation(api.websiteSettings.addMyCountries, { siteId: s.siteId, countries: ["usa", "irl"] });
    expect(await t.run(async (ctx) => (await ctx.db.get(s.siteId))?.searchConsoleCountries)).toEqual(["gbr", "irl", "usa"]);
    await expect(admin.mutation(api.websiteSettings.addMyCountries, { siteId: s.siteId, countries: ["fra"] })).rejects.toThrow(/up to 3 countries/);
    // Nothing was taken off, so nothing is cleared.
    const cleared = await t.run(async (ctx) => (await ctx.db.system.query("_scheduled_functions").collect()).filter((job) => job.name.includes("clearCountry")));
    expect(cleared).toEqual([]);
  });

  test("the collection day is the website's own, and leaves its switch alone", async () => {
    const t = harness();
    const s = await setUp(t);
    const admin = t.withIdentity({ subject: s.adminId });
    await t.run(async (ctx) => { await ctx.db.patch(s.siteId, { collectionEnabled: false }); });
    await admin.mutation(api.websiteSettings.setMyCollectionDay, { siteId: s.siteId, day: 14 });
    const hold = await t.run(async (ctx) => await ctx.db.get(s.siteId));
    expect(collectionDayOf(hold?.refreshIntervalStr)).toBe(14);
    expect(hold?.collectionEnabled).toBe(false);
    await expect(admin.mutation(api.websiteSettings.setMyCollectionDay, { siteId: s.siteId, day: 29 })).rejects.toThrow(/from 1 to 28/);
  });

  test("a source is switched only while connected and its section is on, and off keeps the connection", async () => {
    const t = harness();
    const s = await setUp(t);
    const admin = t.withIdentity({ subject: s.adminId });
    await t.run(async (ctx) => {
      await ctx.db.insert("searchConsoleConnections", { companyWebsiteId: s.siteId, companyId: s.companyId, websiteId: s.websiteId, status: "CONNECTED", createdAt: Date.now(), updatedAt: Date.now() } as never);
    });
    await admin.mutation(api.websiteSettings.setMySourceOn, { siteId: s.siteId, source: "SEARCH_CONSOLE", on: false });
    const sources = (await admin.query(api.websiteSettings.mySiteSettings, { siteId: s.siteId }))!.sources;
    expect(sources.find((row) => row.source === "SEARCH_CONSOLE")).toMatchObject({ state: "CONNECTED", on: false });
    await expect(admin.mutation(api.websiteSettings.setMySourceOn, { siteId: s.siteId, source: "BING", on: false })).rejects.toThrow(/not connected/);

    // Bing Webmaster switched off for the company in Features: it isn't offered, and can't be switched.
    await t.run(async (ctx) => { await ctx.db.insert("featureSwitches", { companyId: s.companyId, featuresOff: ["bingWebmaster"], updatedAt: Date.now() } as never); });
    expect((await admin.query(api.websiteSettings.mySiteSettings, { siteId: s.siteId }))!.sources.map((row) => row.source)).toEqual(["SEARCH_CONSOLE", "GOOGLE_ANALYTICS", "CLARITY"]);
    await expect(admin.mutation(api.websiteSettings.setMySourceOn, { siteId: s.siteId, source: "BING", on: true })).rejects.toThrow(/isn't switched on for your company/);
  });

  test("only the company's admin changes them, though everyone in it reads them", async () => {
    const t = harness();
    const s = await setUp(t);
    const member = t.withIdentity({ subject: s.userId });
    expect(await member.query(api.websiteSettings.mySiteSettings, { siteId: s.siteId })).toMatchObject({ host: "ronins.co.uk" });
    await expect(member.mutation(api.websiteSettings.setMyCollectionDay, { siteId: s.siteId, day: 3 })).rejects.toThrow();
    await expect(member.mutation(api.websiteSettings.addMyCountries, { siteId: s.siteId, countries: ["irl"] })).rejects.toThrow();
    const otherAdmin = await t.run(async (ctx) => {
      const other = (await ctx.db.get(s.otherSiteId))!.companyId;
      return await ctx.db.insert("users", { name: "Other", email: "other@other.test", role: "ADMIN", companyId: other, createdAt: Date.now() });
    });
    await expect(t.withIdentity({ subject: otherAdmin }).mutation(api.websiteSettings.setMyCollectionDay, { siteId: s.siteId, day: 3 })).rejects.toThrow();
    // Another company's people read nothing of it.
    expect(await t.withIdentity({ subject: otherAdmin }).query(api.websiteSettings.mySiteSettings, { siteId: s.siteId })).toBeNull();
    await expect(t.withIdentity({ subject: otherAdmin }).query(api.pageClassifications.pageClassificationList, { companyWebsiteId: s.siteId })).rejects.toThrow();
  });
});

/**
 * Settings → Your websites → Add a website and Remove (Anthony, 5 December 2026: "how can I add more than one website,
 * this was the brief too"). Adding fills only the new website ("adding a website only fills that website") and charges
 * for setting it up. Removing deletes the websites tracked against it ("we delete them") and only this company's hold
 * ("it needs to stay if the site is tracked by someone else").
 */
describe("Settings → Your websites: adding and removing a website", () => {
  const charges = (t: Harness) => t.run(async (ctx) => (await ctx.db.query("creditCharges").collect()).filter((charge) => charge.kind === "autoSetup"));

  test("adds a website, sets up only it, and charges for setting it up", async () => {
    const t = harness();
    const s = await setUp(t);
    const admin = t.withIdentity({ subject: s.adminId });
    const { siteId } = await admin.mutation(api.websiteSettings.addMyWebsite, { url: "https://www.newshop.co.uk/shop" });

    const { hold, host, run, audit } = await t.run(async (ctx) => {
      const added = await ctx.db.get(siteId);
      const website = added ? await ctx.db.get(added.websiteId) : null;
      return {
        hold: added,
        host: website?.host,
        run: await ctx.db.query("autoSetupRuns").withIndex("by_company", (q) => q.eq("companyId", s.companyId)).first(),
        audit: (await ctx.db.query("auditLogs").collect()).find((row) => row.actionType === "ADD_COMPANY_WEBSITE"),
      };
    });
    expect(hold).toMatchObject({ companyId: s.companyId, relationship: "OWNED" });
    expect(host).toBe("newshop.co.uk");
    // Only the new website is filled: not ronins.co.uk, the company's description or its tracked websites' names.
    expect(run).toMatchObject({ status: "WORKING", websitesOnly: true, ownLeft: [siteId], rivalsLeft: [] });
    expect(JSON.parse(audit?.metadata ?? "{}")).toMatchObject({ host: "newshop.co.uk", from: "SETTINGS" });
    expect((await charges(t)).map((charge) => ({ creditsOut: charge.creditsOut, units: charge.units, userId: charge.userId }))).toEqual([{ creditsOut: 20, units: 1, userId: s.adminId }]);
    expect((await admin.query(api.websiteSettings.myWebsites, {})).map((row) => [row.host, row.settingUp])).toEqual([["newshop.co.uk", true], ["ronins.co.uk", false]]);
  });

  test("refuses plainly, adding nothing, a website the company has, one it tracks, or one it can't pay to set up", async () => {
    const t = harness();
    const s = await setUp(t);
    const admin = t.withIdentity({ subject: s.adminId });
    await expect(admin.mutation(api.websiteSettings.addMyWebsite, { url: "ronins.co.uk" })).rejects.toThrow("ronins.co.uk is already one of your websites.");
    await expect(admin.mutation(api.websiteSettings.addMyWebsite, { url: "https://studiograft.co.uk" }))
      .rejects.toThrow("You track studiograft.co.uk as a competitor. Stop tracking it on Tracked websites, then add it here.");
    // Only the company's admin adds one.
    await expect(t.withIdentity({ subject: s.userId }).mutation(api.websiteSettings.addMyWebsite, { url: "newshop.co.uk" })).rejects.toThrow();
    await t.run(async (ctx) => {
      await ctx.db.insert("creditSettings", { key: "platform", planCredits: 0, creditCoversUsd: 0.05, updatedAt: Date.now() } as never);
    });
    await expect(admin.mutation(api.websiteSettings.addMyWebsite, { url: "newshop.co.uk" }))
      .rejects.toThrow("Setting up a website costs 20 credits, and you have 0. Ask for a pack to get more.");
    expect(await admin.query(api.websiteSettings.myWebsites, {})).toHaveLength(1);
    expect(await charges(t)).toEqual([]);
  });

  test("refuses once the company has used its share of the day's setting up", async () => {
    const t = harness();
    const s = await setUp(t);
    await t.run(async (ctx) => {
      const agentId: Id<"agents"> = await ctx.runMutation(internal.autoSetupStart.ensureAutoSetupInternal, {});
      // $2 spent setting up this company's websites today: a fifth of the $10 a day every company shares.
      await ctx.db.insert("agentRuns", { agentId, companyId: s.companyId, triggerType: "EVENT", objective: "Auto Setup", status: "SUCCESS", startedAt: Date.now(), updatedAt: Date.now(), costUsd: 2 } as never);
    });
    await expect(t.withIdentity({ subject: s.adminId }).mutation(api.websiteSettings.addMyWebsite, { url: "newshop.co.uk" }))
      .rejects.toThrow("You've set up as many websites as you can today. Add this one tomorrow.");
    expect(await t.withIdentity({ subject: s.adminId }).query(api.websiteSettings.myWebsites, {})).toHaveLength(1);
  });

  test("refuses while Auto Setup is switched off, as the website couldn't be set up", async () => {
    const t = harness();
    const s = await setUp(t);
    await t.run(async (ctx) => {
      const agentId: Id<"agents"> = await ctx.runMutation(internal.autoSetupStart.ensureAutoSetupInternal, {});
      await ctx.db.patch(agentId, { isActive: false });
    });
    await expect(t.withIdentity({ subject: s.adminId }).mutation(api.websiteSettings.addMyWebsite, { url: "newshop.co.uk" }))
      .rejects.toThrow("Websites can't be set up at the moment, so this one can't be added yet. Try again later.");
    expect(await t.withIdentity({ subject: s.adminId }).query(api.websiteSettings.myWebsites, {})).toHaveLength(1);
    expect(await charges(t)).toEqual([]);
  });

  test("sets a tracked website compared with no website against the first, before a second one comes", async () => {
    const t = harness();
    const s = await setUp(t);
    const unpairedId = await t.run(async (ctx) => {
      const websiteId = await ctx.db.insert("websites", { host: "pixelhaus.co.uk", displayHost: "pixelhaus.co.uk", firstSeenAt: Date.now() });
      return await ctx.db.insert("companyWebsites", { companyId: s.companyId, websiteId, relationship: "TRACKED", collectionEnabled: false, createdAt: Date.now() });
    });
    const admin = t.withIdentity({ subject: s.adminId });
    // With one website, it counts for ronins.co.uk.
    expect((await admin.query(api.websiteSettings.myWebsites, {}))[0]?.tracked).toBe(2);
    await admin.mutation(api.websiteSettings.addMyWebsite, { url: "newshop.co.uk" });
    // It stays ronins.co.uk's once there are two, and stays switched off.
    expect(await t.run(async (ctx) => await ctx.db.get(unpairedId))).toMatchObject({ againstWebsiteId: s.websiteId, collectionEnabled: false });
    expect((await admin.query(api.websiteSettings.myWebsites, {})).map((row) => [row.host, row.tracked])).toEqual([["newshop.co.uk", 0], ["ronins.co.uk", 2]]);
  });

  test("removes the website and the websites tracked against it, for this company alone", async () => {
    const t = harness();
    const s = await setUp(t);
    const admin = t.withIdentity({ subject: s.adminId });
    // Someone who isn't the company's admin can't, and another company's website can't be.
    await expect(t.withIdentity({ subject: s.userId }).mutation(api.websiteSettings.removeMyWebsite, { siteId: s.siteId })).rejects.toThrow();
    await expect(admin.mutation(api.websiteSettings.removeMyWebsite, { siteId: s.otherSiteId })).rejects.toThrow();
    await expect(admin.mutation(api.websiteSettings.removeMyWebsite, { siteId: s.rivalId })).rejects.toThrow();

    await admin.mutation(api.websiteSettings.removeMyWebsite, { siteId: s.siteId });
    const left = await t.run(async (ctx) => ({
      mine: await ctx.db.get(s.siteId),
      rival: await ctx.db.get(s.rivalId),
      other: await ctx.db.get(s.otherSiteId),
      website: await ctx.db.get(s.websiteId),
      removed: (await ctx.db.query("auditLogs").collect()).filter((row) => row.actionType === "REMOVE_COMPANY_WEBSITE").map((row) => JSON.parse(row.metadata ?? "{}")),
    }));
    expect(left.mine).toBeNull();
    expect(left.rival).toBeNull();
    // The website stays, and so does another company's hold on it.
    expect(left.website).not.toBeNull();
    expect(left.other).not.toBeNull();
    expect(left.removed).toEqual([{ host: "studiograft.co.uk", from: "SETTINGS" }, { host: "ronins.co.uk", from: "SETTINGS" }]);
    expect(await admin.query(api.websiteSettings.myWebsites, {})).toEqual([]);
  });
});
