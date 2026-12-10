import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { holdQuestions, holdSearches } from "./holdLists";
import { keyTopicsOf } from "./keyTopics";
import { holdProfileOf, saveBrandNames, saveBusinessProfile } from "./holdProfiles";
import { holdBrandNameValidator } from "./holdProfileSchema";
import { FAN_OUT_LIMITS, readFanOutLimits } from "./fanOutLimits";
import { lastCollectedAt } from "./seoCollectionDue";
import { mainConsoleCountry, saveCountries } from "./searchConsoleCountries";
import { findMySite, requireMySite } from "./siteAccess";
import { adminMutation, requireTenant, tenantQuery, type TenantMutationCtx, type TenantQueryCtx } from "./tenantFunctions";
import { SOURCES, connectionOf, sourceValidator, stateOf, stateValidator, switchSourceOn, type Source } from "./websiteSources";
import { holdOwnWebsite, requireHost, saveWebsiteSchedule } from "./websites";
import { addedSetupReadiness, beginCompanyRun, comparedWith } from "./autoSetupStart";
import { chargeCreditsNow, creditBalance, ensurePlanBatch, readCreditPrice } from "./creditLedger";
import { creditsForUnits } from "./creditKinds";
import { removeHoldCore } from "./holdRemoval";
import { pairTrackedCore } from "./websiteAttachments";
import { appError } from "./utils/appError";
import { LAST_COLLECTION_DAY, collectionDayOf, londonMonthOf, monthlyCollectionInterval } from "./utils/collectionDay";
import { getNextWorkflowScheduleRunAt } from "./workflowScheduleService";
import { MENU_FEATURES, type MenuFeature } from "./utils/coreModules";
import { menuFeaturesFor } from "./utils/featureSwitchReads";
import { isTrackedHold } from "./utils/websitePairing";
import { PAGES_READ } from "./pageClassifications";

/**
 * A company admin's own settings for each of their websites: Settings → Your websites, and a website's page
 * (docs/plans/active/clients-mix-build-plan-2026-12-05.md; Anthony picked the mix on 5 December 2026, then "Go"). The
 * same saves as Admin's, through the same cores (`saveBrandNames`, `saveBusinessProfile`, `saveCountries`,
 * `saveWebsiteSchedule`, `switchSourceOn`), each audited as from Settings. What stays the super admin's is left out:
 * removing a country or changing the main one (each deletes figures), where it's watched from, and switching rankings and
 * AI answers on or off.
 *
 * Everyone in a company sees Settings → Your websites (Anthony, 5 December 2026: "i want all users to be able to see
 * this"), so the reads let in any account (`tenantQuery`), and only the company's admin changes them (`adminMutation`).
 * Only the company's own websites are read or changed (`requireMySite`). A tracked website's settings stay with the website
 * it's compared with.
 */

type QueryCtx = TenantQueryCtx;
type MutationCtx = TenantMutationCtx;

/** Enough of a website's tracked searches or questions to count them: neither list holds more than 1,000. */
const LIST_COUNTED = 1_001;
/** Enough of a website's classifications to count them all: a website holds at most the most the limit offers. */
const CLASSIFICATIONS_COUNTED = Math.max(...FAN_OUT_LIMITS.classificationsPerSite.choices);
/** The most of a company's websites the list reads. */
const HOLDS_READ = 200;
const FROM = "SETTINGS";

/** Which menu section each source's figures are shown in: a source whose section is off for the company isn't offered. */
const SOURCE_SECTIONS: Record<Source, MenuFeature> = {
  SEARCH_CONSOLE: MENU_FEATURES.searchConsole,
  GOOGLE_ANALYTICS: MENU_FEATURES.googleAnalytics,
  BING: MENU_FEATURES.bingWebmaster,
  CLARITY: MENU_FEATURES.clarity,
};

/** One of the company's own websites, or refused: a tracked website's settings are its owner's. */
async function requireOwnSite(ctx: QueryCtx | MutationCtx, siteId: Id<"companyWebsites">) {
  const site = await requireMySite(ctx, siteId);
  if (isTrackedHold(site.hold)) throw appError("NOT_FOUND", "That website isn't one your company owns.");
  return site;
}

/** One of the company's own websites, or null: a page that reads it says so in place of failing. */
async function findOwnSite(ctx: QueryCtx, siteId: Id<"companyWebsites">) {
  const site = await findMySite(ctx, siteId);
  return site && !isTrackedHold(site.hold) ? site : null;
}

/** Settings → Your websites: the company's own websites, each with what's tracked for it. */
export const myWebsites = tenantQuery({
  args: {},
  returns: v.array(v.object({
    siteId: v.id("companyWebsites"),
    host: v.string(),
    /** Auto Setup is filling it in now. */
    settingUp: v.boolean(),
    tracked: v.number(),
    searches: v.number(),
    questions: v.number(),
  })),
  handler: async (ctx) => {
    const companyId = requireTenant(ctx);
    const holds = await ctx.db.query("companyWebsites").withIndex("by_company", (q) => q.eq("companyId", companyId)).take(HOLDS_READ);
    const setup = await ctx.db.query("autoSetupRuns").withIndex("by_company", (q) => q.eq("companyId", companyId)).first();
    const settingUp = new Set<Id<"companyWebsites">>(setup?.status === "WORKING" ? setup.ownLeft : []);
    const ownCount = holds.filter((hold) => !isTrackedHold(hold)).length;
    const rows = await Promise.all(holds.filter((hold) => !isTrackedHold(hold)).map(async (hold) => {
      const [website, searches, questions] = await Promise.all([
        ctx.db.get(hold.websiteId),
        // Paused ones too, as Tracked searches and Tracked questions count them: one website, one number.
        holdSearches(ctx, hold._id, LIST_COUNTED),
        holdQuestions(ctx, hold._id, LIST_COUNTED),
      ]);
      return {
        siteId: hold._id,
        host: website?.displayHost ?? website?.host ?? "",
        settingUp: settingUp.has(hold._id),
        // The tracked websites it's compared with, as Remove deletes them: an unpaired one counts for a company's only website.
        tracked: comparedWith(holds.filter(isTrackedHold), hold, ownCount).length,
        searches: searches.length,
        questions: questions.length,
      };
    }));
    return rows.sort((left, right) => left.host.localeCompare(right.host));
  },
});

/**
 * Settings → Your websites → Add a website (Anthony, 5 December 2026: "how can I add more than one website, this was the
 * brief too"): one of the company's own websites added, as Admin adds one (`holdOwnWebsite`), and Auto Setup started on it
 * alone ("adding a website only fills that website"). Setting it up is charged in credits. Refused plainly, with nothing
 * added, when the company hasn't the credits, when today's setup limit is reached for it or for everyone, and when the
 * website is the company's already.
 */
export const addMyWebsite = adminMutation({
  args: { url: v.string() },
  returns: v.object({ siteId: v.id("companyWebsites") }),
  handler: async (ctx, args) => {
    const companyId = requireTenant(ctx);
    const identity = requireHost(args.url);
    // From the company's own holds outward, never from the shared website to whoever holds it (websiteTenancyGuard.test.ts).
    const holds = await ctx.db.query("companyWebsites").withIndex("by_company", (q) => q.eq("companyId", companyId)).take(HOLDS_READ);
    let held: (typeof holds)[number] | undefined;
    for (const hold of holds) {
      if ((await ctx.db.get(hold.websiteId))?.host === identity.host) {
        held = hold;
        break;
      }
    }
    if (held) {
      throw appError("CONFLICT", isTrackedHold(held)
        ? `You track ${identity.displayHost} as a competitor. Stop tracking it on Tracked websites, then add it here.`
        : `${identity.displayHost} is already one of your websites.`);
    }
    // A website is added only when it can be set up, as the Add page says it will be. With Auto Setup switched off in
    // Admin it would be added empty and charged nothing, so it's refused plainly instead.
    const ready = await addedSetupReadiness(ctx, companyId);
    if (ready === "DAY_CAP") {
      throw appError("CONFLICT", "You've set up as many websites as you can today. Add this one tomorrow.");
    }
    if (ready === "AGENT_OFF") {
      throw appError("CONFLICT", "Websites can't be set up at the moment, so this one can't be added yet. Try again later.");
    }
    const now = Date.now();
    await ensurePlanBatch(ctx, companyId, now);
    const cost = creditsForUnits(await readCreditPrice(ctx, "autoSetup"), 1);
    const left = await creditBalance(ctx, companyId);
    if (cost > 0 && left < cost) {
      throw appError("CONFLICT", `Setting up a website costs ${cost} ${cost === 1 ? "credit" : "credits"}, and you have ${Math.max(0, left)}. Ask for a pack to get more.`);
    }
    // A tracked website set against no website is compared with the company's only one. A second would leave it compared
    // with neither, so it's set against the first before the second comes, and its lists stay as they were.
    const own = holds.filter((hold) => !isTrackedHold(hold));
    if (own.length === 1) {
      for (const rival of holds.filter((hold) => isTrackedHold(hold) && !hold.againstWebsiteId)) {
        await pairTrackedCore(ctx, rival, own[0]._id, ctx.userId, { keepSwitch: true, from: FROM });
      }
    }
    const siteId = await holdOwnWebsite(ctx, { companyId, url: args.url, actorId: ctx.userId, now, from: FROM });
    const outcome = await beginCompanyRun(ctx, companyId, ctx.userId, siteId);
    if (outcome === "STARTED" || outcome === "GOING") {
      const state = await ctx.db.query("autoSetupRuns").withIndex("by_company", (q) => q.eq("companyId", companyId)).first();
      await chargeCreditsNow(ctx, {
        companyId,
        kind: "autoSetup",
        runKey: `autoSetup:${siteId}`,
        how: "byHand",
        userId: ctx.userId,
        websiteId: (await ctx.db.get(siteId))?.websiteId,
        ...(state?.agentRunId ? { agentRunId: state.agentRunId } : {}),
      }, 1, {}, now);
    }
    return { siteId };
  },
});

/**
 * Settings → Your websites → Remove (Anthony, 5 December 2026): one of the company's own websites taken off, with the
 * websites tracked against it ("we delete them"). Only this company's hold goes, through the core Admin's Remove uses
 * (`removeHoldCore`): the website itself stays, with what was collected for it, as another company may track it
 * ("it needs to stay if the site is tracked by someone else").
 */
export const removeMyWebsite = adminMutation({
  args: { siteId: v.id("companyWebsites") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const site = await requireOwnSite(ctx, args.siteId);
    const holds = await ctx.db.query("companyWebsites").withIndex("by_company", (q) => q.eq("companyId", site.hold.companyId)).take(HOLDS_READ);
    const own = holds.filter((hold) => !isTrackedHold(hold));
    for (const rival of comparedWith(holds.filter(isTrackedHold), site.hold, own.length)) {
      await removeHoldCore(ctx, rival, ctx.userId, FROM);
    }
    await removeHoldCore(ctx, site.hold, ctx.userId, FROM);
    return null;
  },
});

/** The name of one of the company's own websites, for its Classifications and Classify pages in Settings. */
export const mySite = tenantQuery({
  args: { siteId: v.id("companyWebsites") },
  returns: v.object({ host: v.string() }),
  handler: async (ctx, args) => {
    const site = await requireOwnSite(ctx, args.siteId);
    return { host: site.website.displayHost };
  },
});

const sourceRowValidator = v.object({
  source: sourceValidator,
  state: stateValidator,
  on: v.boolean(),
  lastCollectedAt: v.union(v.number(), v.null()),
});

/**
 * A website's page in Settings: its names, what the business does, its countries, its pages and its collection. Null for
 * a website that isn't one of the company's own, so the page says so in place of failing.
 */
export const mySiteSettings = tenantQuery({
  args: { siteId: v.id("companyWebsites") },
  returns: v.union(v.null(), v.object({
    host: v.string(),
    names: v.array(holdBrandNameValidator),
    sector: v.union(v.string(), v.null()),
    marketLabel: v.union(v.string(), v.null()),
    businessDescription: v.union(v.string(), v.null()),
    /** Google's codes (`gbr`), the main one first: with none saved, the country of the place it's watched from. */
    countries: v.array(v.string()),
    countryLimit: v.number(),
    keyTopics: v.number(),
    classifications: v.number(),
    pages: v.number(),
    /** The pages were counted up to the most read, so there may be more. */
    pagesCut: v.boolean(),
    collection: v.object({
      /** The day of the month it's collected on: its own, or the company's when it has none. */
      day: v.union(v.number(), v.null()),
      /** Collected on that day: the company's collection on, and the website's own switch on. */
      collecting: v.boolean(),
      nextRunAt: v.union(v.number(), v.null()),
      lastCollectedAt: v.union(v.number(), v.null()),
    }),
    /** The sources whose section the company has, in the page's order. */
    sources: v.array(sourceRowValidator),
  })),
  handler: async (ctx, args) => {
    const site = await findOwnSite(ctx, args.siteId);
    if (!site) return null;
    const hold = site.hold;
    const [profile, limits, classifications, pages, collected, sections] = await Promise.all([
      holdProfileOf(ctx, hold._id),
      readFanOutLimits(ctx, hold.companyId, hold._id),
      ctx.db.query("pageClassifications").withIndex("by_hold", (q) => q.eq("companyWebsiteId", hold._id)).take(CLASSIFICATIONS_COUNTED),
      ctx.db.query("holdPages").withIndex("by_hold_clicks", (q) => q.eq("companyWebsiteId", hold._id)).take(PAGES_READ),
      lastCollectedAt(ctx, hold.companyId, hold.websiteId),
      menuFeaturesFor(ctx, hold.companyId),
    ]);
    const sources = [];
    for (const source of SOURCES) {
      if (!sections.includes(SOURCE_SECTIONS[source])) continue;
      const connection = await connectionOf(ctx, source, hold._id);
      sources.push({
        source,
        state: stateOf(connection?.status),
        on: connection?.switchedOff !== true,
        lastCollectedAt: connection?.lastCollectedAt ?? null,
      });
    }
    const saved = hold.searchConsoleCountries ?? [];
    const collecting = site.schedule.active && hold.collectionEnabled !== false;
    return {
      host: site.website.displayHost,
      names: profile?.brandNames ?? [],
      sector: profile?.sector ?? null,
      marketLabel: profile?.marketLabel ?? null,
      businessDescription: profile?.businessDescription ?? null,
      countries: saved.length > 0 ? saved : [mainConsoleCountry(hold)],
      countryLimit: limits.consoleCountriesPerSite,
      keyTopics: (await keyTopicsOf(ctx, hold._id)).length,
      classifications: classifications.length,
      pages: pages.length,
      pagesCut: pages.length >= PAGES_READ,
      collection: {
        day: collectionDayOf(site.schedule.intervalStr),
        collecting,
        nextRunAt: collecting ? nextCollection(site.schedule.intervalStr, site.schedule.nextRunAt, collected) : null,
        lastCollectedAt: collected ?? null,
      },
      sources,
    };
  },
});

/**
 * When a website is next collected: a website is collected once a calendar month at most (`isWebsiteDue`), so a day
 * moved later in a month it was already collected in comes round next month.
 */
function nextCollection(intervalStr: string | null, nextRunAt: number | null, lastAt: number | undefined): number | null {
  if (nextRunAt === null || lastAt === undefined || !intervalStr || londonMonthOf(nextRunAt) !== londonMonthOf(lastAt)) return nextRunAt;
  return getNextWorkflowScheduleRunAt({ intervalStr, now: new Date(nextRunAt + 1) }) ?? null;
}

export const setMyNames = adminMutation({
  args: {
    siteId: v.id("companyWebsites"),
    names: v.array(v.object({
      name: v.string(),
      isPrimary: v.optional(v.boolean()),
      kind: v.optional(v.union(v.literal("NAME"), v.literal("MISSPELLING"))),
    })),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const site = await requireOwnSite(ctx, args.siteId);
    await saveBrandNames(ctx, site.hold, args.names, ctx.userId, FROM);
    return null;
  },
});

export const setMyBusiness = adminMutation({
  args: { siteId: v.id("companyWebsites"), sector: v.string(), marketLabel: v.string(), description: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const site = await requireOwnSite(ctx, args.siteId);
    await saveBusinessProfile(ctx, site.hold, { sector: args.sector, marketLabel: args.marketLabel, description: args.description }, ctx.userId, FROM);
    return null;
  },
});

/**
 * Countries added to a website's list, after the ones it has. Taking one off, or changing the main one, deletes its
 * figures, so that stays the super admin's. A website with none saved uses its place's country: a first add keeps that
 * one first, so the main country stays the same and nothing is deleted.
 */
export const addMyCountries = adminMutation({
  args: { siteId: v.id("companyWebsites"), countries: v.array(v.string()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const site = await requireOwnSite(ctx, args.siteId);
    const hold = site.hold;
    const saved = hold.searchConsoleCountries ?? [];
    const list = saved.length > 0 ? [...saved] : [mainConsoleCountry(hold)];
    for (const raw of args.countries) {
      const code = raw.trim().toLowerCase();
      if (!list.includes(code)) list.push(code);
    }
    if (list.length === saved.length) return null;
    await saveCountries(ctx, hold, list, ctx.userId, (limit) => `You can keep up to ${limit} ${limit === 1 ? "country" : "countries"} for this website.`, FROM);
    return null;
  },
});

/** The day of the month a website is collected on. Its own switch and its place stay as they are. */
export const setMyCollectionDay = adminMutation({
  args: { siteId: v.id("companyWebsites"), day: v.number() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const site = await requireOwnSite(ctx, args.siteId);
    if (!Number.isInteger(args.day) || args.day < 1 || args.day > LAST_COLLECTION_DAY) {
      throw appError("INVALID_INPUT", `Choose a day from 1 to ${LAST_COLLECTION_DAY}.`);
    }
    await saveWebsiteSchedule(ctx, site.hold, { refreshIntervalStr: monthlyCollectionInterval(args.day) }, ctx.userId, FROM);
    return null;
  },
});

/** One source switched on or off for a website, while its section is on for the company. Off keeps every figure. */
export const setMySourceOn = adminMutation({
  args: { siteId: v.id("companyWebsites"), source: sourceValidator, on: v.boolean() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const site = await requireOwnSite(ctx, args.siteId);
    if (!(await menuFeaturesFor(ctx, site.hold.companyId)).includes(SOURCE_SECTIONS[args.source])) {
      throw appError("NOT_FOUND", "That source isn't switched on for your company.");
    }
    await switchSourceOn(ctx, site.hold, args.source, args.on, ctx.userId, FROM);
    return null;
  },
});
