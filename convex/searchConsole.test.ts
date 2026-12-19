import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import { firstDayKept, stepEnd, unpackNumbers, unpackedPart } from "./utils/searchConsolePacks";
import { firstMonthKept, pageMonthsWanted } from "./searchConsolePageMonths";
import { periodPartAsText } from "./searchConsolePeriodReads";
import { lineKeywordsInQuery } from "./searchConsoleKeywordBooks";
import { decodePages } from "./holdPageRefs";
import { decryptConnectorToken } from "./connectorTokenCrypto";
import { finishScheduled } from "@/src/test/finishScheduled";
import { listsDue, listsDueFrom, listsSettleAt, recentWindow } from "./searchConsoleRunDays";
import { newestWholeDay, shiftDay } from "./searchConsoleDays";
import { aboutMs, useFixedDay } from "@/src/test/realTime";
import { ALL_SCOPES, fakeGoogle, row, type Figures, type Google } from "@/src/test/searchConsoleFake";

/**
 * An owned website's Search Console, end to end with Google faked at the
 * network (docs/plans/active/search-console-plan.md §3–§4): connecting from
 * the site's page, the property chosen, sign-ins that cannot connect, the
 * Search Console Collector's runs (a new website's last 90 days, then the
 * newest days and the last four again), the days kept packed (plan §14.3),
 * rolled up into weeks and months, the ready-made periods, access taken back,
 * disconnecting, clearing what was collected, and a website the company no
 * longer holds. Nothing here reaches Google.
 *
 * Nothing starts collecting on its own (plan §12): connecting collects
 * nothing; each test that needs figures runs the Collector, as its schedule
 * does.
 */

const KEY = Buffer.from(new Uint8Array(32).fill(7)).toString("base64");
const NOW = Date.parse("2026-09-27T09:30:00Z");
const NEWEST = "2026-09-26";
const OLDEST = "2025-05-26";
/**
 * Four days on, once Google has finished NEWEST's lists: New and lost notes a day's searches and pages only then
 * (`listsSettled`, Anthony's "A", 17 December 2026), so a test of its register collects at this time.
 */
const FINISHED = NOW + 4 * 24 * 60 * 60 * 1000;

const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
type Harness = ReturnType<typeof harness>;


async function company(t: Harness, name: string) {
  return await t.run(async (ctx) => await ctx.db.insert("companies", { name, createdAt: Date.now() }));
}

async function person(t: Harness, companyId: Id<"companies">, role: "ADMIN" | "USER" | "SUPER_ADMIN") {
  const userId = await t.run(async (ctx) => await ctx.db.insert("users", {
    name: role, email: `${role}-${Math.random()}@acme-shop.test`, role, companyId, createdAt: Date.now(),
  }));
  return t.withIdentity({ subject: userId });
}

async function hold(t: Harness, companyId: Id<"companies">, host: string, relationship: "OWNED" | "TRACKED" = "OWNED") {
  return await t.run(async (ctx) => {
    const websiteId = await ctx.db.insert("websites", { host, displayHost: host, firstSeenAt: Date.now() });
    return await ctx.db.insert("companyWebsites", { companyId, websiteId, relationship, createdAt: Date.now() });
  });
}

async function setup() {
  const t = harness();
  const companyId = await company(t, "Acme");
  const siteId = await hold(t, companyId, "acme-shop.test");
  return { t, companyId, siteId, admin: await person(t, companyId, "ADMIN") };
}

type Caller = Awaited<ReturnType<typeof person>>;

/** Start connecting, and come back from Google with its code, as the browser would. */
async function signIn(t: Harness, admin: Caller, siteId: Id<"companyWebsites">, back = "code=auth-code") {
  const { authorizeUrl } = await admin.mutation(api.searchConsoleConnect.beginSearchConsoleConnect, { siteId });
  const state = new URL(authorizeUrl).searchParams.get("state")!;
  const response = await t.fetch(`/api/search-console/oauth/callback?state=${encodeURIComponent(state)}&${back}`);
  return { state, response };
}

const connectionOf = (t: Harness, siteId: Id<"companyWebsites">) =>
  t.run(async (ctx) => await ctx.db.query("searchConsoleConnections").withIndex("by_hold", (q) => q.eq("companyWebsiteId", siteId)).first());

const tokensOf = (t: Harness) => t.run(async (ctx) => await ctx.db.query("googleTokens").collect());

/** The Google account a website's Search Console reads with, through the shared sign-in (google-analytics-plan.md §4.6). */
const accountOfSite = (t: Harness, siteId: Id<"companyWebsites">) => t.run(async (ctx) => {
  const connection = await ctx.db.query("searchConsoleConnections").withIndex("by_hold", (q) => q.eq("companyWebsiteId", siteId)).first();
  return connection?.googleConnectionId ? (await ctx.db.get(connection.googleConnectionId))?.account ?? null : null;
});

/** A list kept for one day, as [key, clicks] — a search's own clicks added up from its pairs. */
const rowsOf = (t: Harness, siteId: Id<"companyWebsites">, list: "query" | "page" | "country" | "device" | "appearance", day: string, grain: "DAY" | "WEEK" | "MONTH" = "DAY") =>
  t.run(async (ctx) => {
    const records = await ctx.db
      .query("searchConsoleLists")
      .withIndex("by_hold_country_type_list_grain_start", (q) => q
        .eq("companyWebsiteId", siteId).eq("country", undefined).eq("searchType", "web").eq("list", list === "query" ? "pair" : list).eq("grain", grain).eq("start", day))
      .collect();
    const sums = new Map<string, number>();
    // A page list holds each address once, as a reference (`holdPageRefs.ts`): read back as the app does.
    for (const record of records) {
      // A line's keywords are places in its month's book (`searchConsoleKeywordBooks.ts`): read back as the app does.
      const keys = typeof record.keys === "string" ? await lineKeywordsInQuery(ctx, siteId, undefined, record.start, record.keys)
        : list === "page" ? await decodePages(ctx, siteId, record.keys) : record.keys;
      const clicks = unpackNumbers(record.clicks);
      keys.forEach((key, index) => sums.set(key, (sums.get(key) ?? 0) + clicks[index]));
    }
    return [...sums].sort();
  });

/** A Collector agent and a run of it, as its schedule starts one. */
async function collector(t: Harness) {
  const agentId = await t.run(async (ctx) => await ctx.db.insert("agents", {
    name: "Search Console: Collector Agent", modelId: "model-test", thinkingMode: false, isActive: true,
    systemKey: "SEARCH_CONSOLE_COLLECTOR", createdAt: Date.now(), updatedAt: Date.now(),
  }));
  const runId = await t.run(async (ctx) => await ctx.db.insert("agentRuns", {
    agentId, triggerType: "SCHEDULE", objective: "Collect", status: "QUEUED", startedAt: Date.now(), updatedAt: Date.now(),
  }));
  return { agentId, runId };
}

/** One Collector run, to its end: every connected website's own run, collected and settled. */
async function collect(t: Harness) {
  const { runId } = await collector(t);
  await t.action(internal.searchConsoleAgentRun.runSearchConsoleCollectorNow, { runId });
  await finishScheduled(t);
}

const held = (t: Harness) => t.run(async (ctx) => ({
  days: (await ctx.db.query("searchConsoleDays").collect()).length,
  lists: (await ctx.db.query("searchConsoleLists").collect()).length,
}));

const revokes = (google: Google) => google.calls.filter((call) => call.url === "https://oauth2.googleapis.com/revoke");

beforeEach(() => {
  useFixedDay();
  vi.setSystemTime(NOW);
  vi.stubEnv("CONNECTOR_TOKEN_ENCRYPTION_KEY", KEY);
  vi.stubEnv("SEARCH_CONSOLE_GOOGLE_CLIENT_ID", "sc-client.apps.googleusercontent.com");
  vi.stubEnv("SEARCH_CONSOLE_GOOGLE_CLIENT_SECRET", "sc-secret");
  vi.stubEnv("SITE_URL", "http://localhost:3000");
  vi.stubEnv("CONVEX_SITE_URL", "https://dev-site.convex.site");
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("connecting a website's Search Console", () => {
  test("an admin is sent to Google's sign-in for read-only Search Console, choosing the account", async () => {
    const { t, siteId, admin } = await setup();
    const { authorizeUrl } = await admin.mutation(api.searchConsoleConnect.beginSearchConsoleConnect, { siteId });
    expect(authorizeUrl.startsWith("https://dev-site.convex.site/api/search-console/oauth/authorize?state=")).toBe(true);
    const state = new URL(authorizeUrl).searchParams.get("state")!;
    // Random beyond the site and the time: 48 hex characters.
    expect(state).toMatch(/:[0-9a-f]{48}$/);

    const response = await t.fetch(`/api/search-console/oauth/authorize?state=${encodeURIComponent(state)}`);
    expect(response.status).toBe(302);
    const google = new URL(response.headers.get("Location")!);
    expect(google.origin + google.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(google.searchParams.get("scope")).toBe(ALL_SCOPES);
    expect(google.searchParams.get("client_id")).toBe("sc-client.apps.googleusercontent.com");
    expect(google.searchParams.get("redirect_uri")).toMatch(/\/api\/search-console\/oauth\/callback$/);
    expect(google.searchParams.get("access_type")).toBe("offline");
    expect(google.searchParams.get("prompt")).toBe("select_account consent");
    // What the account granted before stays: adding Analytics never takes Search Console away.
    expect(google.searchParams.get("include_granted_scopes")).toBe("true");
    expect(google.searchParams.get("state")).toBe(state);
  });

  test("only the company's admins connect, only its own websites, only once it is set up", async () => {
    const { t, companyId, siteId, admin } = await setup();
    const user = await person(t, companyId, "USER");
    await expect(user.mutation(api.searchConsoleConnect.beginSearchConsoleConnect, { siteId })).rejects.toThrow();

    const otherAdmin = await person(t, await company(t, "Rival"), "ADMIN");
    await expect(otherAdmin.mutation(api.searchConsoleConnect.beginSearchConsoleConnect, { siteId }))
      .rejects.toThrow("not one your company holds");

    const watched = await hold(t, companyId, "rival-shop.test", "TRACKED");
    await expect(admin.mutation(api.searchConsoleConnect.beginSearchConsoleConnect, { siteId: watched }))
      .rejects.toThrow("only for your company's own websites");

    vi.stubEnv("SEARCH_CONSOLE_GOOGLE_CLIENT_SECRET", "");
    await expect(admin.mutation(api.searchConsoleConnect.beginSearchConsoleConnect, { siteId }))
      .rejects.toThrow("not set up");
    expect((await user.query(api.searchConsoleConnect.searchConsoleStatus, { siteId }))?.configured).toBe(false);
  });

  test("the one property that is the whole site connects at once: keys kept as ciphertext, the page told", async () => {
    const { t, siteId, admin } = await setup();
    fakeGoogle({
      properties: [
        { siteUrl: "sc-domain:acme-shop.test", permissionLevel: "siteOwner" },
        { siteUrl: "https://other.test/", permissionLevel: "siteOwner" },
      ],
    });
    const { response } = await signIn(t, admin, siteId);
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe(`http://localhost:3000/app/search-console/${siteId}/connection`);

    const connection = await connectionOf(t, siteId);
    expect(connection).toMatchObject({
      status: "CONNECTED",
      property: "sc-domain:acme-shop.test",
      permission: "siteOwner",
    });
    expect(await accountOfSite(t, siteId)).toBe("owner@acme-shop.test");
    expect(connection?.pendingState).toBeUndefined();

    const [token] = await tokensOf(t);
    expect(token.accessTokenCiphertext).not.toContain("ya29");
    expect(await decryptConnectorToken(token.accessTokenCiphertext)).toBe("ya29.first");
    expect(await decryptConnectorToken(token.refreshTokenCiphertext!)).toBe("1//refresh");

    const audit = await t.run(async (ctx) => await ctx.db.query("auditLogs").collect());
    expect(audit.map((entry) => entry.actionType)).toContain("SEARCH_CONSOLE_CONNECTED");
    expect(JSON.stringify(audit)).not.toContain("ya29");

    const status = (await admin.query(api.searchConsoleConnect.searchConsoleStatus, { siteId }))!;
    expect(status).toMatchObject({ configured: true, owned: true, canManage: true, historyFrom: OLDEST });
    expect(status.connection).toMatchObject({ status: "CONNECTED", property: "sc-domain:acme-shop.test", googleAccount: "owner@acme-shop.test" });
    expect(JSON.stringify(status)).not.toMatch(/ya29|refresh|search-console:/);
  });

  test("several properties wait for the admin, who can choose only one the account can read", async () => {
    const { t, siteId, admin } = await setup();
    fakeGoogle({
      properties: [
        { siteUrl: "https://acme-shop.test/blog/", permissionLevel: "siteOwner" },
        { siteUrl: "https://www.acme-shop.test/", permissionLevel: "siteFullUser" },
        { siteUrl: "sc-domain:acme-shop.test", permissionLevel: "siteUnverifiedUser" },
      ],
    });
    await signIn(t, admin, siteId);
    const status = (await admin.query(api.searchConsoleConnect.searchConsoleStatus, { siteId }))!;
    expect(status.connection?.status).toBe("CHOOSING");
    expect(status.connection?.choices.map((choice) => choice.property)).toEqual([
      "https://www.acme-shop.test/",
      "https://acme-shop.test/blog/",
    ]);

    await expect(admin.mutation(api.searchConsoleConnect.chooseSearchConsoleProperty, { siteId, property: "sc-domain:acme-shop.test" }))
      .rejects.toThrow("not one this account can read");
    await admin.mutation(api.searchConsoleConnect.chooseSearchConsoleProperty, { siteId, property: "https://www.acme-shop.test/" });
    const connected = await connectionOf(t, siteId);
    expect(connected).toMatchObject({ status: "CONNECTED", property: "https://www.acme-shop.test/" });
    expect(connected?.choices).toBeUndefined();
  });

  test.each([
    ["declined at Google", {}, "error=access_denied", "DECLINED", null, false],
    ["Search Console left unticked", { scope: "openid https://www.googleapis.com/auth/userinfo.email" }, "code=auth-code", "MISSING_SCOPE", "owner@acme-shop.test", true],
    ["no property for the site", { properties: [{ siteUrl: "https://other.test/", permissionLevel: "siteOwner" }] }, "code=auth-code", "NO_PROPERTY", "owner@acme-shop.test", true],
    ["a property the account is not verified for", { properties: [{ siteUrl: "sc-domain:acme-shop.test", permissionLevel: "siteUnverifiedUser" }] }, "code=auth-code", "UNVERIFIED", "owner@acme-shop.test", true],
  ] as const)("a sign-in %s keeps nothing of Google's and says why", async (_name, overrides, back, outcome, account, revoked) => {
    const { t, siteId, admin } = await setup();
    const google = fakeGoogle(overrides as Partial<Google>);
    const { state, response } = await signIn(t, admin, siteId, back);
    expect(response.headers.get("Location")).toBe(`http://localhost:3000/app/search-console/${siteId}/connection`);

    const status = (await admin.query(api.searchConsoleConnect.searchConsoleStatus, { siteId }))!;
    expect(status.connection).toMatchObject({ status: "CONNECTING", signingIn: false, attempt: { outcome, account } });
    expect(await tokensOf(t)).toEqual([]);
    // What Google granted and nobody holds is handed back.
    expect(revokes(google).length > 0).toBe(revoked);
    // The sign-in is over: its state cannot be used again.
    expect((await t.fetch(`/api/search-console/oauth/callback?state=${encodeURIComponent(state)}&code=again`)).status).toBe(400);
  });

  test("a sign-in expires after fifteen minutes, and a forged one is refused", async () => {
    const { t, siteId, admin } = await setup();
    fakeGoogle();
    expect((await t.fetch("/api/search-console/oauth/authorize?state=forged")).status).toBe(400);
    expect((await t.fetch("/api/search-console/oauth/callback?state=forged&code=abc")).status).toBe(400);

    const { authorizeUrl } = await admin.mutation(api.searchConsoleConnect.beginSearchConsoleConnect, { siteId });
    const state = new URL(authorizeUrl).searchParams.get("state")!;
    vi.setSystemTime(NOW + 16 * 60 * 1000);
    expect((await t.fetch(`/api/search-console/oauth/authorize?state=${encodeURIComponent(state)}`)).status).toBe(400);
    expect((await t.fetch(`/api/search-console/oauth/callback?state=${encodeURIComponent(state)}&code=abc`)).status).toBe(400);
  });

  test("the company reads it — a plain user without the buttons — and no other company can", async () => {
    const { t, companyId, siteId, admin } = await setup();
    fakeGoogle();
    await signIn(t, admin, siteId);
    const user = await person(t, companyId, "USER");
    const seen = (await user.query(api.searchConsoleConnect.searchConsoleStatus, { siteId }))!;
    expect(seen.canManage).toBe(false);
    expect(seen.connection?.status).toBe("CONNECTED");

    const otherAdmin = await person(t, await company(t, "Rival"), "ADMIN");
    expect(await otherAdmin.query(api.searchConsoleConnect.searchConsoleStatus, { siteId })).toBeNull();
    await expect(otherAdmin.mutation(api.searchConsoleConnect.disconnectSearchConsole, { siteId })).rejects.toThrow("not one your company holds");
  });
});

describe("collecting", () => {
  const property = "sc-domain:acme-shop.test";

  function figures(): Figures {
    return {
      [property]: {
        web: {
          [NEWEST]: {
            total: row("", 12, 400),
            query: [row("plumber leeds", 5), row("emergency plumber", 3)],
            page: [row("https://acme-shop.test/", 8)],
            country: [row("gbr", 11), row("irl", 1)],
            device: [row("MOBILE", 9), row("DESKTOP", 3)],
            searchAppearance: [row("REVIEW_SNIPPET", 2)],
          },
          "2026-09-25": { total: row("", 4, 150), query: [row("plumber leeds", 4)] },
          // Well back in the history.
          "2025-06-01": { total: row("", 2, 60), query: [row("boiler repair", 2)] },
        },
        // No searches in Discover: its totals and pages only.
        discover: { [NEWEST]: { total: row("", 1, 30), page: [row("https://acme-shop.test/news", 1)] } },
      },
    };
  }

  test("connecting starts the website's own collection at once: its last 90 days, then its days back to Google's line (SF1)", async () => {
    const { t, siteId, admin } = await setup();
    const google = fakeGoogle({ figures: figures() });
    const { agentId } = await collector(t);
    await signIn(t, admin, siteId);
    await finishScheduled(t);

    expect(await connectionOf(t, siteId)).toMatchObject({ status: "CONNECTED", property, newestDay: NEWEST });
    expect((await held(t)).days).toBeGreaterThan(0);
    // A run of the Collector for this website alone, as its nightly ones are, with no schedule's run behind it.
    const runs = await t.run(async (ctx) => await ctx.db.query("agentRuns").withIndex("by_agent_started", (q) => q.eq("agentId", agentId)).collect());
    const own = runs.find((run) => run.title === "Search Console: acme-shop.test");
    expect(own).toMatchObject({ status: "SUCCESS" });
    // Its last stage: the days before collection began, back to Google's line, as a line on the run (SF2).
    expect((await connectionOf(t, siteId))?.daysFrom).toBeDefined();
    const lines = await t.run(async (ctx) => await ctx.db.query("agentLogs").collect());
    expect(lines.some((line) => line.runId === own!._id && line.interactionType === "16 months, United Kingdom (GBR)")).toBe(true);
    expect(google.calls.some((call) => call.url.endsWith("/searchAnalytics/query"))).toBe(true);
  });

  test("without the Collector agent, or with it switched off, connecting collects nothing", async () => {
    const { t, siteId, admin } = await setup();
    const google = fakeGoogle({ figures: figures() });
    await signIn(t, admin, siteId);
    await finishScheduled(t);
    expect(await connectionOf(t, siteId)).toMatchObject({ status: "CONNECTED", property });
    expect(await held(t)).toEqual({ days: 0, lists: 0 });

    const { agentId } = await collector(t);
    await t.run(async (ctx) => await ctx.db.patch(agentId, { isActive: false }));
    await t.mutation(internal.searchConsoleFirstCollection.startFirstCollection, { connectionId: (await connectionOf(t, siteId))!._id });
    await finishScheduled(t);
    expect(await held(t)).toEqual({ days: 0, lists: 0 });
    expect(await t.run(async (ctx) => await ctx.db.query("searchConsoleRuns").collect())).toEqual([]);
    expect(google.calls.some((call) => call.url.endsWith("/searchAnalytics/query"))).toBe(false);
  });

  test("each kind is added up as a chain of jobs — the short periods, the 90 days, the twelve months — each with its own time (2026-10-15)", async () => {
    const { t, siteId, admin } = await setup();
    fakeGoogle({ figures: figures() });
    await collector(t);
    await signIn(t, admin, siteId);
    await finishScheduled(t);

    // A first collection's lists are a week old by definition: every kind's chain runs all three jobs.
    const jobs = await t.run(async (ctx) => await ctx.db.system.query("_scheduled_functions").collect());
    const settleJobs = jobs.filter((job) => job.name.includes("settlePart")).map((job) => (job.args[0] as { searchType: string; stage?: string }));
    const web = settleJobs.filter((job) => job.searchType === "web").map((job) => job.stage ?? "FIRST");
    expect(web).toEqual(["FIRST", "NINETY", "YEAR"]);
    const periods = await t.run(async (ctx) => await ctx.db.query("searchConsolePeriods").collect());
    expect(periods.some((row) => row.searchType === "web" && row.list === "page" && row.period === "last3Months")).toBe(true);
    expect(periods.some((row) => row.searchType === "web" && row.list === "page" && row.period === "lastWeek")).toBe(true);
    // The settle ended: nothing left half-way to stop the next one.
    expect((await connectionOf(t, siteId))?.settling).toBeUndefined();
  });

  test("a job past its time stops itself between pieces, and the settle still ends, keeping what was built before (2026-10-15)", async () => {
    const { t, siteId, admin } = await setup();
    fakeGoogle({ figures: figures() });
    await collector(t);
    await signIn(t, admin, siteId);
    await finishScheduled(t);
    const connection = (await connectionOf(t, siteId))!;
    const before = (await t.run(async (ctx) => await ctx.db.query("searchConsolePeriods").collect())).length;

    const token = await t.mutation(internal.searchConsoleSettling.startSettle, { connectionId: connection._id, parts: 1 });
    await t.action(internal.searchConsoleSettle.settlePart, {
      connectionId: connection._id, holdId: siteId, token, searchType: "web", newest: connection.newestDay!, oldest: connection.oldestDay!, long: true, stopAt: Date.now() - 1,
    });
    await finishScheduled(t);

    expect((await connectionOf(t, siteId))?.settling).toBeUndefined();
    expect((await t.run(async (ctx) => await ctx.db.query("searchConsolePeriods").collect())).length).toBe(before);
  });

  test("a long stage near its time pauses its pairs, and the next job carries them on to the same lists (SL4, 2026-10-16)", async () => {
    const { t, siteId, admin } = await setup();
    fakeGoogle({ figures: figures() });
    await collector(t);
    await signIn(t, admin, siteId);
    await finishScheduled(t);
    const connection = (await connectionOf(t, siteId))!;
    // This quarter's lists as one job built them, but for when.
    const ninety = async () => (await t.run(async (ctx) => await ctx.db.query("searchConsolePeriods").collect()))
      .filter((row) => row.period === "last3Months")
      .map(({ _id, _creationTime, builtAt, ...row }) => JSON.stringify(row))
      .sort();
    const whole = await ninety();
    expect(whole.length).toBeGreaterThan(0);

    // Built again, its job given no time: the pairs pause after their first weeks, saved, and a job of the same stage
    // carries them on from there.
    const token = await t.mutation(internal.searchConsoleSettling.startSettle, { connectionId: connection._id, parts: 1 });
    await t.action(internal.searchConsoleSettle.settlePart, {
      connectionId: connection._id, holdId: siteId, token, searchType: "web", newest: connection.newestDay!, oldest: connection.oldestDay!, onlyLong: true, stage: "NINETY", stopAt: Date.now(),
    });
    const handed = (await t.run(async (ctx) => await ctx.db.system.query("_scheduled_functions").collect()))
      .map((job) => job.args[0] as { stage?: string; carry?: { at: number; of: number } })
      .filter((args) => args.carry !== undefined);
    expect(handed).toHaveLength(1);
    expect(handed[0]).toMatchObject({ stage: "NINETY", carry: { at: 4 } });
    await finishScheduled(t);

    expect(await ninety()).toEqual(whole);
    expect((await connectionOf(t, siteId))?.settling).toBeUndefined();
    // The sums carried are let go once done.
    expect(await t.run(async (ctx) => await ctx.db.system.query("_storage").collect())).toEqual([]);
  });

  test("Google busy during the 16 months: the fill waits, three times at most, then the next run carries on from what came in (SF4)", async () => {
    const { t, siteId, admin } = await setup();
    // Google is busy for every ask before collection began; the collection's own 90 days come in.
    const google = fakeGoogle({ figures: figures(), busyWhen: (ask) => ask.startDate < "2026-06-01" });
    const { agentId } = await collector(t);
    await signIn(t, admin, siteId);
    await finishScheduled(t);

    const lines = async () => (await t.run(async (ctx) => await ctx.db.query("agentLogs").collect())).map((line) => line.interactionType);
    expect((await lines()).filter((line) => line === "16 months: waiting for Google")).toHaveLength(3);
    expect(await lines()).toContain("16 months: Google stayed busy");
    const first = (await t.run(async (ctx) => await ctx.db.query("agentRuns").withIndex("by_agent_started", (q) => q.eq("agentId", agentId)).collect()))
      .find((run) => run.title === "Search Console: acme-shop.test");
    expect(first?.status).toBe("SUCCESS");
    expect((await connectionOf(t, siteId))?.daysFrom).toBeUndefined();

    // Google answers again: the nightly run fills what is missing, and the days now begin at Google's line.
    google.busyWhen = undefined;
    await collect(t);
    expect((await connectionOf(t, siteId))?.daysFrom).toBeDefined();
    expect(await lines()).toContain("16 months, United Kingdom (GBR)");
  });

  test("a search Google showed two of the website's pages for counts once, as Google counts it, its pages from its pairs (fix 1)", async () => {
    // Google showed /plumbers/ and the home page in the same 60 searches for "plumber leeds": each page counts them, the
    // search once. Added up from its pairs it read 100 times shown and 8 clicks, at an average place of 3 (21 November 2026,
    // search-console-and-analytics-data-plan-2026-11-21.md).
    const { t, siteId, admin } = await setup();
    const search = (key: string, clicks: number, impressions: number, position: number) => ({ key, clicks, impressions, position });
    const onPage = (key: string, page: string, clicks: number, impressions: number, position: number) => ({ key, page, clicks, impressions, position });
    fakeGoogle({ figures: { [property]: { web: { [NEWEST]: {
      total: row("", 9, 200),
      query: [search("plumber leeds", 7, 60, 2.2), search("boiler repair", 1, 10, 9)],
      pair: [onPage("plumber leeds", "https://acme-shop.test/plumbers/", 5, 50, 2), onPage("plumber leeds", "https://acme-shop.test/", 3, 50, 4), onPage("boiler repair", "https://acme-shop.test/boilers/", 1, 10, 9)],
      page: [row("https://acme-shop.test/plumbers/", 5), row("https://acme-shop.test/", 3), row("https://acme-shop.test/boilers/", 1)],
      country: [row("gbr", 9)],
      device: [row("MOBILE", 9)],
    } } } } });
    await signIn(t, admin, siteId);
    await collect(t);
    const month = { siteId, searchType: "web" as const, from: "2026-09-01", to: NEWEST, period: "thisMonth" as const };
    type Listed = { key: string; clicks: number; impressions: number; position: number; count: number | null; top: string | null };
    const keywords = async () => (await admin.query(api.searchConsoleLists.searchConsoleListPage, { ...month, dimension: "query", sort: "impressions", direction: "desc", page: 1, rows: 25 }))
      .rows.map((one: Listed) => [one.key, one.clicks, one.impressions, Math.round(one.position * 10) / 10, one.count, one.top]);
    expect(await keywords()).toEqual([
      ["plumber leeds", 7, 60, 2.2, 2, "https://acme-shop.test/plumbers/"],
      ["boiler repair", 1, 10, 9, 1, "https://acme-shop.test/boilers/"],
    ]);

    // A website whose own search lines don't cover every day its pairs do — one being filled in — keeps its pairs' sums
    // whole until they do, so no period counts some days one way and some the other.
    await t.run(async (ctx) => {
      for (const record of await ctx.db.query("searchConsoleLists").collect()) if (record.list === "query") await ctx.db.delete(record._id);
    });
    const connection = await connectionOf(t, siteId);
    await t.action(internal.searchConsoleSettle.rebuildSitePeriods, { connectionId: connection!._id });
    await finishScheduled(t);
    expect(await keywords()).toEqual([
      ["plumber leeds", 8, 100, 3, 2, "https://acme-shop.test/plumbers/"],
      ["boiler repair", 1, 10, 9, 1, "https://acme-shop.test/boilers/"],
    ]);
  });

  test("a new website's first run brings its last 90 days, each day one record a list, then its days back to Google's line", async () => {
    const { t, siteId, admin } = await setup();
    fakeGoogle({ figures: figures() });
    await signIn(t, admin, siteId);
    await collect(t);

    const connection = await connectionOf(t, siteId);
    // Ninety days, Google's newest the last of them.
    expect(connection).toMatchObject({ newestDay: NEWEST, oldestDay: "2026-06-29" });
    expect(connection?.problem).toBeUndefined();

    const days = await t.run(async (ctx) => await ctx.db.query("searchConsoleDays").collect());
    // The 90 days collected, then the website's day totals before them, back to Google's sixteen-month line, fetched
    // once (insights-intelligence-plan.md phase 9): Google's day in June 2025 is a day before collection began.
    expect(days.map((entry) => `${entry.searchType} ${entry.day} ${entry.clicks}`).sort()).toEqual([
      "discover 2026-09-26 1",
      "web 2025-06-01 2",
      "web 2026-09-25 4",
      "web 2026-09-26 12",
    ]);
    // Collection still began where it began: New and lost and Volatility count from there.
    expect(connection?.oldestDay).toBe("2026-06-29");
    expect((await connectionOf(t, siteId))?.daysFrom).toBe("2025-05-26");
    // A search's clicks are Google's own for it, kept apart from its pairs (fix 1, 21 November 2026); the rest of the day's
    // total Google hides.
    expect(await rowsOf(t, siteId, "query", NEWEST)).toEqual([["emergency plumber", 3], ["plumber leeds", 5]]);
    expect(await rowsOf(t, siteId, "page", NEWEST)).toEqual([["https://acme-shop.test/", 8]]);
    expect(await rowsOf(t, siteId, "country", NEWEST)).toEqual([["gbr", 11], ["irl", 1]]);
    expect(await rowsOf(t, siteId, "device", NEWEST)).toEqual([["DESKTOP", 3], ["MOBILE", 9]]);
    expect(await rowsOf(t, siteId, "appearance", NEWEST)).toEqual([["REVIEW_SNIPPET", 2]]);
    expect(await rowsOf(t, siteId, "query", "2025-06-01")).toEqual([]);

    // One record a day for each list: never one per row.
    // Numbers are stored packed as text (`packNumbers`): read back as the app reads them.
    const lists = (await t.run(async (ctx) => await ctx.db.query("searchConsoleLists").collect())).map((record) => unpackedPart(record));
    expect(lists.filter((record) => record.start === NEWEST && record.searchType === "web").map((record) => record.list).sort())
      .toEqual(["appearance", "country", "device", "page", "pair", "query"]);
    expect(lists.every((record) => record.grain === "DAY" && record.part === 0)).toBe(true);
    const pair = lists.find((record) => record.list === "pair" && record.start === NEWEST)!;
    // Each page address kept once: the pair's lines point to it (`holdPageRefs.ts`).
    expect(pair.pages).toEqual(["~0", "~0"]);
    expect(await t.run(async (ctx) => await decodePages(ctx, siteId, pair.pages!))).toEqual(["https://acme-shop.test/", "https://acme-shop.test/"]);
    // Position kept as a sum weighted by impressions: 3.5 for each of 50 impressions.
    expect(pair.positionSums).toEqual([175, 105]);

    const runs = await t.run(async (ctx) => await ctx.db.query("searchConsoleRuns").collect());
    expect(runs[0]).toMatchObject({ kind: "DAILY", fromDay: "2026-09-20", toDay: NEWEST });
    expect(runs.at(-1)).toMatchObject({ fromDay: "2026-06-29" });
    expect(runs.every((run) => run.kind === "DAILY" && run.finishedAt !== undefined && run.error === undefined)).toBe(true);
  });

  test("when each search and page was first and last shown is kept, for web search, all countries (store less round two, F)", async () => {
    const { t, siteId, admin } = await setup();
    fakeGoogle({ figures: figures() });
    await signIn(t, admin, siteId);
    await collect(t);
    const register = () => t.run(async (ctx) => await ctx.db.query("searchConsoleSeen").withIndex("by_hold_country_type_kind_key", (q) => q.eq("companyWebsiteId", siteId).eq("country", undefined)).collect());
    // Collected the morning after: Google hasn't finished 25 and 26 September, so nothing is noted yet ("knop door" on
    // More Handles, new and then lost, was a search Google dropped once its day was finished).
    expect(await register()).toEqual([]);
    // Once it has, the next run fetches those days' lists again and notes them.
    vi.setSystemTime(FINISHED);
    await collect(t);
    const seen = await register();
    // Web results carry no kind of result, as every row held before the others were kept (drift fixes, 2026-10-03).
    // A page from the country's own search-and-page lines (2026-11-19): the home page with "plumber leeds" on 25 September too.
    expect(seen.map((entry) => `${entry.searchType ?? "web"} ${entry.kind} ${entry.key} ${entry.firstDay} ${entry.lastDay}`).sort()).toEqual([
      "web page https://acme-shop.test/ 2026-09-25 2026-09-26",
      "web query emergency plumber 2026-09-26 2026-09-26",
      "web query plumber leeds 2026-09-25 2026-09-26",
    ]);
    expect(seen.filter((entry) => entry.searchType === "web")).toEqual([]);
  });

  test("a page shown only in every country's page list never enters a home country's register (search-console-new-and-lost-audit-2026-11-19.md)", async () => {
    const { t, siteId, admin } = await setup();
    const page = (path: string) => `https://acme-shop.test${path}`;
    fakeGoogle({ figures: { [property]: { web: { [NEWEST]: {
      total: row("", 5, 300),
      pair: [{ key: "plumber leeds", page: page("/"), clicks: 5, impressions: 100, position: 3 }],
      // Shown abroad only: in the page list, which is every country's since 17 November 2026, and in no line of the country's.
      page: [row(page("/"), 5, 200), row(page("/abroad/"), 0, 100)],
    } } } } });
    await signIn(t, admin, siteId);
    vi.setSystemTime(FINISHED);
    await collect(t);
    const pages = await t.run(async (ctx) => await ctx.db.query("searchConsoleSeen").withIndex("by_hold_country_type_kind_key", (q) => q.eq("companyWebsiteId", siteId).eq("country", undefined).eq("searchType", undefined).eq("kind", "page")).collect());
    expect(pages.map((entry) => entry.key)).toEqual([page("/")]);
  });

  test("every search's lines are kept, clicked or not, deep or not, on one page or many (the keep rule went on 18 November 2026)", async () => {
    const { t, siteId, admin } = await setup();
    const page = (path: string) => `https://acme-shop.test${path}`;
    fakeGoogle({ figures: { "sc-domain:acme-shop.test": { web: { [NEWEST]: {
      total: row("", 5, 400),
      pair: [
        { key: "plumber leeds", page: page("/"), clicks: 5, impressions: 100, position: 30 },
        { key: "almost there", page: page("/"), clicks: 0, impressions: 100, position: 12 },
        { key: "two pages", page: page("/"), clicks: 0, impressions: 50, position: 40 },
        { key: "two pages", page: page("/boilers/"), clicks: 0, impressions: 50, position: 45 },
        { key: "deep and lonely", page: page("/"), clicks: 0, impressions: 100, position: 35 },
      ],
      page: [row(page("/"), 5, 350), row(page("/boilers/"), 0, 50)],
    } } } } });
    await signIn(t, admin, siteId);
    vi.setSystemTime(FINISHED);
    await collect(t);
    const kept = await t.run(async (ctx) => {
      const lines = (await ctx.db.query("searchConsoleLists").collect())
        .filter((record) => record.list === "pair" && record.searchType === "web" && record.start === NEWEST && record.country === undefined);
      // Each keyword held once in its month's book, the line its place (keep-less-history-plan.md, part 8.3).
      expect(lines.every((record) => typeof record.keys === "string")).toBe(true);
      return await Promise.all(lines.map(async (record) => await lineKeywordsInQuery(ctx, siteId, undefined, record.start, record.keys)));
    });
    // "deep and lonely" — no click, place 35, one page — was dropped by the keep rule from 5 October to 18 November 2026.
    expect(kept.flat().sort()).toEqual(["almost there", "deep and lonely", "plumber leeds", "two pages", "two pages"]);
    const seen = await t.run(async (ctx) => (await ctx.db.query("searchConsoleSeen").collect()).filter((entry) => entry.kind === "query").map((entry) => entry.key));
    expect(seen).toContain("deep and lonely");
  });

  test("the ready-made periods are built after each run: searches from the pairs, with their pages", async () => {
    const { t, siteId, admin } = await setup();
    // The charts' reach set to sixteen weeks for this website, so the weeks filled before collection are few to name;
    // every website's default is 52 (calendar-periods-plan.md, phase 8).
    await t.run(async (ctx) => {
      const hold = (await ctx.db.get(siteId))!;
      await ctx.db.insert("fanOutLimits", { companyId: hold.companyId, companyWebsiteId: siteId, consoleChartWeeks: 16, updatedAt: 1 });
    });
    fakeGoogle({ figures: figures() });
    await signIn(t, admin, siteId);
    await collect(t);
    const thirty = (await t.run(async (ctx) => await Promise.all((await ctx.db
      .query("searchConsolePeriods")
      .withIndex("by_hold_country_type_list_period", (q) => q.eq("companyWebsiteId", siteId).eq("country", undefined).eq("searchType", "web").eq("list", "query").eq("period", "thisMonth").eq("which", "NOW"))
      // Read back as text: a list holds places in its build's book (core-data-normalisation-plan.md §5.1).
      .collect()).map(async (part) => await periodPartAsText(ctx, part)))));
    expect(thirty).toHaveLength(1);
    expect(thirty[0]).toMatchObject({ from: "2026-09-01", to: NEWEST, keys: ["plumber leeds", "emergency plumber"], clicks: [9, 3], counts: [1, 1], tops: ["https://acme-shop.test/", "https://acme-shop.test/"] });
    // The same days last month are held, and had nothing: kept as held and empty, so the change reads as nothing gained.
    const before = await t.run(async (ctx) => await ctx.db
      .query("searchConsolePeriods")
      .withIndex("by_hold_country_type_list_period", (q) => q.eq("companyWebsiteId", siteId).eq("country", undefined).eq("searchType", "web").eq("list", "query").eq("period", "thisMonth").eq("which", "BEFORE"))
      .collect());
    // No rows: an empty list of places in the build's book, packed, is "" (core-data-normalisation-plan.md §5.1).
    expect(before.map((part) => part.keys.length)).toEqual([0]);
    // One search's pages and one page's searches keep no period before (store less round two, E).
    for (const list of ["pair", "pairByPage"] as const) {
      const pairsBefore = await t.run(async (ctx) => await ctx.db
        .query("searchConsolePeriods")
        .withIndex("by_hold_country_type_list_period", (q) => q.eq("companyWebsiteId", siteId).eq("country", undefined).eq("searchType", "web").eq("list", list).eq("period", "thisMonth").eq("which", "BEFORE"))
        .collect());
      expect(pairsBefore).toEqual([]);
    }
    // The last 12 months are asked of Google whole, back past the days collected (insights-intelligence-plan.md phase 9).
    const year = await t.run(async (ctx) => await ctx.db
      .query("searchConsolePeriods")
      .withIndex("by_hold_country_type_list_period", (q) => q.eq("companyWebsiteId", siteId).eq("country", undefined).eq("searchType", "web").eq("list", "page").eq("period", "last12Months").eq("which", "NOW"))
      .collect());
    expect(year).toEqual([expect.objectContaining({ from: "2025-09-27", to: NEWEST })]);
    // Its pages are the last 3 months' here: nothing older was shown.
    const listed = (from: string) => admin.query(api.searchConsoleLists.searchConsoleListPage, { siteId, searchType: "web", dimension: "page", from, to: NEWEST, page: 1, rows: 25 });
    const twelveMonths = await listed("2025-09-27");
    const ninety = await listed("2026-06-27");
    type Listed = { key: string; change: number | null };
    expect(twelveMonths.rows.map((one: Listed) => one.key)).toEqual(["https://acme-shop.test/"]);
    const withoutChange = (rows: Listed[]) => rows.map(({ change: _change, ...row }) => row);
    expect(withoutChange(twelveMonths.rows)).toEqual(withoutChange(ninety.rows));
    // The last 3 months have none either: Google sent no days at all for the 3 months before, so it has no figures
    // for them, and a span it has none for is never set against (`googleHasSpan`, search-console-pages-way-1-plan-
    // 2026-11-17.md: More Handles' Last 6 months looked up sevenfold against eight months Google never had).
    // The last 12 months have none: the 12 before are past Google's sixteen months.
    expect(ninety.rows.map((one: Listed) => one.change)).toEqual([null]);
    expect(twelveMonths.rows.map((one: Listed) => one.change)).toEqual([null]);
    // Google Images keeps no searches (store less round two, A): its keyword list says so; its pages still list.
    const images = (dimension: "query" | "page") => admin.query(api.searchConsoleLists.searchConsoleListPage, { siteId, searchType: "image", dimension, from: "2026-06-27", to: NEWEST, page: 1, rows: 25 });
    expect(await images("query")).toMatchObject({ noSearches: true, preparing: false, rows: [] });
    expect((await images("page")).noSearches).toBeUndefined();
    // Performance's dots and squares (search-console-performance-way-3-plan-2026-11-17.md): the keywords Google showed most,
    // named and in the Keywords screen's order by impressions, with that list's own brand split. Google Images keeps none.
    const month = { siteId, searchType: "web" as const, from: "2026-09-01", to: NEWEST, period: "thisMonth" as const };
    const top = await admin.query(api.searchConsoleTopKeywords.searchConsoleTopKeywords, month);
    const byShown = await admin.query(api.searchConsoleLists.searchConsoleListPage, { ...month, dimension: "query", sort: "impressions", direction: "desc", page: 1, rows: 25 });
    type Shown = { key: string; clicks: number; impressions: number };
    expect(top.rows.map((row) => [row.key, row.clicks, row.impressions])).toEqual(byShown.rows.map((row: Shown) => [row.key, row.clicks, row.impressions]));
    expect(top.rows.length).toBeGreaterThan(0);
    expect(top.brand).toEqual(byShown.summary?.brand ?? null);
    expect(await admin.query(api.searchConsoleTopKeywords.searchConsoleTopKeywords, { ...month, searchType: "image" })).toMatchObject({ noSearches: true, rows: [] });
    // The days, weeks and months the Position bands and Brand charts read: the website has no brand words yet, so every click is the rest's.
    const charted = await t.run(async (ctx) => await ctx.db
      .query("searchConsoleWeeks")
      .withIndex("by_hold_country_type_week", (q) => q.eq("companyWebsiteId", siteId).eq("country", undefined).eq("searchType", "web"))
      .collect());
    const shown = (grain: string) => charted.filter((row) => row.grain === grain && row.top3 + row.top10 + row.top20 + row.rest > 0);
    expect(shown("WEEK").map((week) => [week.week, week.top3, week.top10, week.brandClicks, week.otherClicks])).toEqual([["2026-09-21", 0, 2, 0, 12]]);
    // Each day of the 90 kept (Anthony, 16 December 2026: "lets make this 90 days as a rule please"), and the weeks and
    // months over them.
    expect(charted.filter((row) => row.grain === "DAY")).toHaveLength(90);
    // The SEO Report's weeks (7 December 2026): the searches 4th to 15th beside the top 3, and each page's clicks that week.
    // Its two searches sit 3.5th: past the top 3, short of 4th, as Insights' `isNear` counts.
    expect(shown("WEEK").map((week) => [week.week, week.top3, week.near])).toEqual([["2026-09-21", 0, 0]]);
    expect(await t.query(internal.searchConsoleReportWeeks.pageWeek, { companyWebsiteId: siteId, week: "2026-09-21", pages: ["https://acme-shop.test/"] }))
      .toMatchObject({ days: 6, rows: [{ page: "https://acme-shop.test/", clicks: 8 }] });
    expect(charted.filter((row) => row.grain === "MONTH").map((month) => [month.week, month.days])).toEqual([
      ["2026-06-01", 2], ["2026-07-01", 31], ["2026-08-01", 31], ["2026-09-01", 26],
    ]);
    expect(shown("MONTH").map((month) => [month.week, month.top10, month.otherClicks])).toEqual([["2026-09-01", 2, 12]]);
    // The charts' sixteen weeks reach back past collection: the weeks before it filled from Google once collection was whole (phase 9).
    expect(charted.filter((row) => row.grain === "WEEK" && row.week < "2026-06-29").map((week) => [week.week, week.days])).toEqual([
      ["2026-06-08", 7], ["2026-06-15", 7], ["2026-06-22", 7],
    ]);
    // Discover has no searches: no pairs or searches kept for it.
    const discover = await t.run(async (ctx) => await ctx.db
      .query("searchConsolePeriods")
      .withIndex("by_hold_country_type_list_period", (q) => q.eq("companyWebsiteId", siteId).eq("country", undefined).eq("searchType", "discover").eq("list", "query"))
      .collect());
    expect(discover).toEqual([]);
  });

  test("the 90 days are asked of Google a week at a time, and add up to what it shows (keep-less-history-plan.md, part 3)", async () => {
    const { t, siteId, admin } = await setup();
    const google = fakeGoogle({ figures: figures() });
    await signIn(t, admin, siteId);
    // A keyword book for a month no kept day is in, as one left from May would be (part 8.3).
    await t.mutation(internal.searchConsoleKeywordBooks.addToBook, { holdId: siteId, month: "2026-05", keywords: ["old keyword"] });
    await collect(t);
    const asks = google.calls
      .filter((call) => call.url.endsWith("/searchAnalytics/query"))
      .map((call) => JSON.parse(call.body) as { startDate: string; endDate: string; dimensions: string[] });
    // The searches and pages: never more than a week an ask, so Google's 50,000 rows do not cut them.
    const pairs = asks.filter((ask) => ask.dimensions.join("+") === "query+page" && ask.startDate !== ask.endDate);
    expect(pairs.length).toBeGreaterThan(0);
    expect(pairs.every((ask) => shiftDay(ask.startDate, 6) >= ask.endDate)).toBe(true);
    const ninety = (await t.run(async (ctx) => await Promise.all((await ctx.db
      .query("searchConsolePeriods")
      .withIndex("by_hold_country_type_list_period", (q) => q.eq("companyWebsiteId", siteId).eq("country", undefined).eq("searchType", "web").eq("list", "query").eq("period", "last3Months").eq("which", "NOW"))
      // Read back as text: a list holds places in its build's book (core-data-normalisation-plan.md §5.1).
      .collect()).map(async (part) => await periodPartAsText(ctx, part)))));
    expect(ninety).toEqual([expect.objectContaining({ from: "2026-06-27", to: NEWEST, keys: ["plumber leeds", "emergency plumber"], clicks: [9, 3] })]);
    // Its days are held 90 days, every one the first collection fetched.
    const days = await t.run(async (ctx) => (await ctx.db.query("searchConsoleLists").collect()).map((record) => record.start));
    expect(days.every((day) => day >= "2026-06-29")).toBe(true);
    // And a keyword book only for a month still kept (part 8.3): May's goes, with no line of its own.
    const months = await t.run(async (ctx) => [...new Set((await ctx.db.query("searchConsoleKeywordBooks").collect()).map((record) => record.month))].sort());
    expect(months).toEqual(["2026-09"]);
  });

  test("the pairs are kept in key order both ways, with Pages competing's, Rich results' and Fan-out's own lists (drift fixes, 2026-10-03)", async () => {
    const { t, siteId, admin } = await setup();
    fakeGoogle({ figures: figures() });
    await signIn(t, admin, siteId);
    await collect(t);
    const slot = async (list: "pair" | "pairByPage" | "competing" | "query" | "appearance", period: "14" | "28" | "thisMonth", which: "NOW" | "BEFORE" = "NOW") => (await t.run(async (ctx) => await Promise.all((await ctx.db
      .query("searchConsolePeriods")
      .withIndex("by_hold_country_type_list_period", (q) => q.eq("companyWebsiteId", siteId).eq("country", undefined).eq("searchType", "web").eq("list", list).eq("period", period).eq("which", which))
      // Read back as text: a list holds places in its build's book (core-data-normalisation-plan.md §5.1).
      .collect()).map(async (part) => await periodPartAsText(ctx, part)))));
    // One keyword's pages and one page's keywords are not kept (keep-less-history-plan.md, 5.1)…
    expect(await slot("pair", "thisMonth")).toEqual([]);
    expect(await slot("pairByPage", "thisMonth")).toEqual([]);
    // …but asked of Google when opened, each row's count across the website from the keyword and page lists kept.
    const within = async (kind: "query" | "page", key: string) => {
      const answer = await admin.action(api.searchConsoleLists.searchConsoleLiveList, {
        siteId, searchType: "web", dimension: kind === "query" ? "page" : "query", within: { kind, key }, from: "2026-09-01", to: NEWEST,
      });
      return answer.ok ? answer.rows.flat().map((one) => [one.key, one.count]) : answer.problem;
    };
    expect(await within("page", "https://acme-shop.test/")).toEqual([["plumber leeds", 1], ["emergency plumber", 1]]);
    expect(await within("query", "plumber leeds")).toEqual([["https://acme-shop.test/", 2]]);
    // Every keyword here was shown with one page: none competing, and the one page Google showed counted.
    expect(await slot("competing", "thisMonth")).toMatchObject([{ keys: [], shown: 1 }]);
    expect(await slot("competing", "thisMonth", "BEFORE")).toEqual([]);
    // Rich results' pages for each kind, counted on the period the screens list only: the one page shown with it.
    expect((await slot("appearance", "thisMonth"))[0].counts).toEqual([1]);
    expect((await slot("appearance", "thisMonth", "BEFORE"))[0]?.counts).toBeUndefined();
    // Fan-out's 14 and 28 days: web keywords, no period before.
    expect(await slot("query", "14")).toMatchObject([{ from: "2026-09-13", to: NEWEST, keys: ["plumber leeds", "emergency plumber"], clicks: [9, 3] }]);
    expect(await slot("query", "28")).toMatchObject([{ from: "2026-08-30", to: NEWEST }]);
    expect(await slot("query", "28", "BEFORE")).toEqual([]);
  });

  test("lists are added up after every nightly fetch, every period; the company's own collection and the weekly sweep only catch a night missed (2026-11-26)", async () => {
    const { t, companyId, siteId, admin } = await setup();
    const google = fakeGoogle({ figures: figures() });
    await signIn(t, admin, siteId);
    await collect(t);
    const builtAt = async (period: "lastWeek" | "last12Months") => (await t.run(async (ctx) => await ctx.db
      .query("searchConsolePeriods")
      .withIndex("by_hold_country_type_list_period", (q) => q.eq("companyWebsiteId", siteId).eq("country", undefined).eq("searchType", "web").eq("list", "page").eq("period", period).eq("which", "NOW").eq("part", 0))
      .first()))?.builtAt;
    // A first collection adds its lists up.
    const first = await builtAt("lastWeek");
    expect(first).toBeDefined();
    const firstYear = await builtAt("last12Months");
    expect(firstYear).toBeDefined();

    // The next night's fetch brings a new day and adds every period up with it, the twelve months too, a day old.
    vi.setSystemTime(NOW + 24 * 60 * 60 * 1000);
    google.figures[property].web["2026-09-27"] = { total: row("", 6, 200), query: [row("drain unblocking", 6)] };
    await collect(t);
    const second = await builtAt("lastWeek");
    const secondYear = await builtAt("last12Months");
    expect(second).toBeGreaterThan(first!);
    expect(secondYear).toBeGreaterThan(firstYear!);
    // Its run ends once its lists are in, and no screen opens behind (Anthony: "this catch up UX is terrible").
    const runs = await t.run(async (ctx) => await ctx.db.query("agentRuns").collect());
    expect(runs.at(-1)).toMatchObject({ status: "SUCCESS" });
    expect(runs.at(-1)?.finalOutput).not.toContain("added up weekly");
    const newest = "2026-09-27";
    expect(await admin.query(api.searchConsoleCatchUp.searchConsoleCatchUp, { siteId, from: "2026-09-01", to: newest, period: "thisMonth" })).toMatchObject({ behind: false });
    expect(await admin.query(api.searchConsoleCatchUp.searchConsoleCatchUp, { siteId, from: "2026-06-28", to: newest, period: "last3Months" })).toMatchObject({ behind: false });
    expect((await connectionOf(t, siteId))?.settling).toBeUndefined();

    // The weekly sweep finds nothing a week old, and the company's own collection nothing a night missed.
    expect(await t.action(internal.searchConsoleSettling.weeklyRebuilds, {})).toBe(0);
    const companyCollection = async () => {
      const cycleId = await t.run(async (ctx) => await ctx.db.insert("seoCollectionCycles", {
        companyId, trigger: "SCHEDULE", status: "DONE", plannedCount: 0, reusedCount: 0, sentCount: 0, readyCount: 0, failedCount: 0, totalCostUsd: 0, startedAt: Date.now(),
      } as never));
      return await t.mutation(internal.searchConsoleSettling.afterCompanyCollection, { cycleId });
    };
    expect(await companyCollection()).toBe(0);

    // A night whose add-up never ran: fetched after its lists were added up. The company's own collection adds up its
    // lists inside the days kept; the twelve months, asked of Google and not a week old, are left.
    vi.setSystemTime(NOW + 2 * 24 * 60 * 60 * 1000);
    await t.run(async (ctx) => {
      const connection = await ctx.db.query("searchConsoleConnections").first();
      await ctx.db.patch(connection!._id, { lastCollectedAt: Date.now() });
    });
    expect(await companyCollection()).toBe(1);
    await finishScheduled(t);
    const third = await builtAt("lastWeek");
    expect(third).toBeGreaterThan(second!);
    expect(await builtAt("last12Months")).toBe(secondYear);

    // A week on with no night adding it up, the sweep adds the website up whole.
    vi.setSystemTime(NOW + 9 * 24 * 60 * 60 * 1000);
    expect(await t.action(internal.searchConsoleSettling.weeklyRebuilds, {})).toBe(1);
    await finishScheduled(t);
    expect(await builtAt("last12Months")).toBeGreaterThan(secondYear!);
    // Every job counted and the settle closed.
    expect((await connectionOf(t, siteId))?.settling).toBeUndefined();
  });

  test("a screen whose lists are behind catches them up: the 30 days with the charts, or the 90 days and twelve months (cost review)", async () => {
    const { t, siteId, admin } = await setup();
    const google = fakeGoogle({ figures: figures() });
    await signIn(t, admin, siteId);
    await collect(t);
    // A day later Google has a new day, and a night whose add-up never ran left the lists where they were: each night
    // adds its lists up straight after its fetch (2026-11-26), so its newest day is written here, as that night left it.
    vi.setSystemTime(NOW + 24 * 60 * 60 * 1000);
    google.figures[property].web["2026-09-27"] = { total: row("", 6, 200), query: [row("drain unblocking", 6)] };
    const newest = "2026-09-27";
    await t.run(async (ctx) => {
      const connection = await ctx.db.query("searchConsoleConnections").first();
      await ctx.db.patch(connection!._id, { newestDay: newest });
    });
    // Monday 28 September: this month and the last 3 months to the newest day (sees-header-and-rolling-dates-plan.md).
    const dates = (period: "thisMonth" | "last3Months") => ({ siteId, from: period === "thisMonth" ? "2026-09-01" : "2026-06-28", to: newest, period });
    const slot = (period: "thisMonth" | "last3Months") => t.run(async (ctx) => await Promise.all((await ctx.db
      .query("searchConsolePeriods")
      .withIndex("by_hold_country_type_list_period", (q) => q.eq("companyWebsiteId", siteId).eq("country", undefined).eq("searchType", "web").eq("list", "query").eq("period", period).eq("which", "NOW"))
      .collect()).map(async (part) => await periodPartAsText(ctx, part))));

    // Last month is over: its list holds to 31 August, its own last day, so it is never behind however new Google's days
    // are, and nothing is added up again (search-console-pages-way-1-plan-2026-11-17.md: "Bringing them up to 15
    // November" showed on every open of More Handles' Last month).
    const lastMonth = { siteId, from: "2026-08-01", to: "2026-08-31", period: "lastMonth" as const };
    const august = await t.run(async (ctx) => await ctx.db
      .query("searchConsolePeriods")
      .withIndex("by_hold_country_type_list_period", (q) => q.eq("companyWebsiteId", siteId).eq("country", undefined).eq("searchType", "web").eq("list", "page").eq("period", "lastMonth").eq("which", "NOW"))
      .first());
    expect(august?.to).toBe("2026-08-31");
    expect(await admin.query(api.searchConsoleCatchUp.searchConsoleCatchUp, lastMonth)).toMatchObject({ behind: false });
    expect(await admin.mutation(api.searchConsoleCatchUp.requestSearchConsoleCatchUp, lastMonth)).toBe(false);

    // This month: behind, caught up once however many screens open.
    expect(await admin.query(api.searchConsoleCatchUp.searchConsoleCatchUp, dates("thisMonth"))).toMatchObject({ behind: true, heldTo: NEWEST, newest });
    expect(await admin.mutation(api.searchConsoleCatchUp.requestSearchConsoleCatchUp, dates("thisMonth"))).toBe(true);
    expect(await admin.mutation(api.searchConsoleCatchUp.requestSearchConsoleCatchUp, dates("thisMonth"))).toBe(false);
    await finishScheduled(t);
    expect(await admin.query(api.searchConsoleCatchUp.searchConsoleCatchUp, dates("thisMonth"))).toMatchObject({ behind: false });
    expect((await slot("thisMonth")).map((part) => part.to)).toEqual([newest]);
    // Only the lists inside the days kept: the last 3 months, asked of Google, are still behind, and caught up when a screen reads them.
    expect(await admin.query(api.searchConsoleCatchUp.searchConsoleCatchUp, dates("last3Months"))).toMatchObject({ behind: true, heldTo: NEWEST });
    vi.setSystemTime(NOW + 24 * 60 * 60 * 1000 + 3 * 60 * 1000);
    expect(await admin.mutation(api.searchConsoleCatchUp.requestSearchConsoleCatchUp, dates("last3Months"))).toBe(true);
    await finishScheduled(t);
    expect(await admin.query(api.searchConsoleCatchUp.searchConsoleCatchUp, dates("last3Months"))).toMatchObject({ behind: false });
    const ninety = await slot("last3Months");
    expect(ninety.map((part) => part.to)).toEqual([newest]);
    expect(ninety[0].keys).toContain("drain unblocking");
  });

  test("the next run brings the new day and the last four again, keeping only what Google still has", async () => {
    const { t, siteId, admin } = await setup();
    const google = fakeGoogle({ figures: figures() });
    await signIn(t, admin, siteId);
    await collect(t);

    // A day later: yesterday's figures settled, one search gone, and a new day.
    vi.setSystemTime(NOW + 24 * 60 * 60 * 1000);
    const web = google.figures[property].web;
    web[NEWEST] = { total: row("", 13, 420), query: [row("plumber leeds", 7)] };
    web["2026-09-27"] = { total: row("", 6, 200), query: [row("drain unblocking", 6)] };
    const before = google.calls.length;
    await collect(t);

    // Only the days whose totals Google changed are fetched again, list by list (store less round two, 3). A day's
    // asks are of that one day, in the run's last five; the lists added up after it ask for their weeks and periods.
    const listsAsked = google.calls.slice(before).flatMap((call) => {
      if (!call.url.includes("searchAnalytics")) return [];
      const ask = JSON.parse(call.body) as { startDate: string; endDate: string; dimensions: string[] };
      const aDay = ask.startDate === ask.endDate && ask.startDate >= "2026-09-23";
      return ask.dimensions[0] === "date" || !aDay ? [] : [ask.startDate];
    });
    expect([...new Set(listsAsked)].sort()).toEqual([NEWEST, "2026-09-27"]);
    expect(await rowsOf(t, siteId, "query", NEWEST)).toEqual([["plumber leeds", 7]]);
    expect(await rowsOf(t, siteId, "page", NEWEST)).toEqual([]);
    expect(await rowsOf(t, siteId, "query", "2026-09-27")).toEqual([["drain unblocking", 6]]);
    expect(await connectionOf(t, siteId)).toMatchObject({ newestDay: "2026-09-27", oldestDay: "2026-06-29" });
    const runs = await t.run(async (ctx) => await ctx.db.query("searchConsoleRuns").collect());
    expect(runs.at(-1)).toMatchObject({ kind: "DAILY", fromDay: "2026-09-23", toDay: "2026-09-27" });
  });

  test("a day's lists fetched before Google finished them are fetched again once it has, though its totals never changed (data audit, 16 December 2026)", async () => {
    // ronins.co.uk's searches for 22 to 26 November were fetched the next morning, about four fifths of each day, and
    // kept: Google's totals for those days were already final, so no night fetched them again.
    const { t, siteId, admin } = await setup();
    const google = fakeGoogle({ figures: figures() });
    await signIn(t, admin, siteId);
    await collect(t);
    const listsAt = (day: string) => t.run(async (ctx) => (await ctx.db
      .query("searchConsoleDays")
      .withIndex("by_hold_country_type_day", (q) => q.eq("companyWebsiteId", siteId).eq("country", undefined).eq("searchType", "web").eq("day", day))
      .unique())?.listsAt);
    // 25 September's lists came in at NOW, before Google finished them: three days after the day ends at UTC−8.
    expect(await listsAt("2026-09-25")).toEqual(aboutMs(NOW));
    expect(listsSettleAt("2026-09-25")).toBe(Date.parse("2026-09-29T08:00:00Z"));

    // Google finishes the day: a search it hadn't listed yet, the totals unchanged.
    google.figures[property].web["2026-09-25"] = { total: row("", 4, 150), query: [row("plumber leeds", 4), row("boiler repair", 0, 20)] };
    const askedFor25 = (from: number) => google.calls.slice(from).some((call) => {
      if (!call.url.endsWith("/searchAnalytics/query")) return false;
      const ask = JSON.parse(call.body) as { startDate: string; endDate: string; dimensions: string[] };
      return ask.startDate === "2026-09-25" && ask.endDate === "2026-09-25" && ask.dimensions[0] !== "date";
    });

    // The next night it hasn't finished yet: the day is passed over, as before.
    vi.setSystemTime(NOW + 24 * 60 * 60 * 1000);
    let before = google.calls.length;
    await collect(t);
    expect(askedFor25(before)).toBe(false);
    expect(await rowsOf(t, siteId, "query", "2026-09-25")).toEqual([["plumber leeds", 4]]);

    // The night after, it has: the day's lists are fetched again, and noted whole.
    vi.setSystemTime(NOW + 2 * 24 * 60 * 60 * 1000);
    before = google.calls.length;
    await collect(t);
    expect(askedFor25(before)).toBe(true);
    expect(await rowsOf(t, siteId, "query", "2026-09-25")).toEqual([["boiler repair", 0], ["plumber leeds", 4]]);
    expect(await listsAt("2026-09-25")).toEqual(aboutMs(NOW + 2 * 24 * 60 * 60 * 1000));

    // And never again.
    vi.setSystemTime(NOW + 3 * 24 * 60 * 60 * 1000);
    before = google.calls.length;
    await collect(t);
    expect(askedFor25(before)).toBe(false);
  });

  test("a day past the last four whose lists came in early is reached back to by the nightly run (data audit, 16 December 2026)", async () => {
    const { t, siteId, admin } = await setup();
    fakeGoogle({ figures: figures() });
    await signIn(t, admin, siteId);
    await collect(t);
    const later = Date.parse("2026-10-20T09:30:00Z");
    const dueFrom = () => t.run(async (ctx) => await listsDueFrom(ctx.db, siteId, undefined, "2026-10-19", later));
    // 25 and 26 September came in the morning after, before Google finished them: 25 September is the oldest.
    expect(await dueFrom()).toBe("2026-09-25");
    // Noted whole, it's left.
    await t.run(async (ctx) => {
      for (const day of await ctx.db.query("searchConsoleDays").collect()) await ctx.db.patch(day._id, { listsAt: later });
    });
    expect(await dueFrom()).toBeNull();
    expect(listsDue("2026-09-25", undefined, Date.parse("2026-09-29T07:59:00Z"))).toBe(false);
    expect(listsDue("2026-09-25", undefined, Date.parse("2026-09-29T08:00:00Z"))).toBe(true);
  });

  test("the days held before the nightly run noted it are noted from their lines: the earliest of their lists' fetches (data audit, 16 December 2026)", async () => {
    const { t, siteId, admin } = await setup();
    fakeGoogle({ figures: figures() });
    await signIn(t, admin, siteId);
    await collect(t);
    await t.run(async (ctx) => {
      for (const day of await ctx.db.query("searchConsoleDays").collect()) await ctx.db.patch(day._id, { listsAt: undefined });
      // The searches' own lines fetched again later, on their own (as on 21 November 2026): the day's pairs are still early.
      for (const line of await ctx.db.query("searchConsoleLists").collect()) {
        if (line.start === "2026-09-25" && line.list === "query") await ctx.db.patch(line._id, { fetchedAt: NOW + 5 * 24 * 60 * 60 * 1000 });
        if (line.start === NEWEST) await ctx.db.delete(line._id);
      }
    });

    expect(await t.action(internal.searchConsoleListsAt.noteEverywhere, {})).toMatchObject({ scopes: 1 });

    const noted = new Map(await t.run(async (ctx) => (await ctx.db.query("searchConsoleDays").collect())
      .filter((day) => day.searchType === "web").map((day) => [day.day, day.listsAt ?? null] as const)));
    expect(noted.get("2026-09-25")).toEqual(aboutMs(NOW));
    // A day with no lines is left: fetched as a day whose lines are missing.
    expect(noted.get(NEWEST)).toBeNull();
  });

  test("Connection reads where the lines begin, never the oldest day collected, which never moves (data audit, 16 December 2026)", async () => {
    // ronins.co.uk's Connection said each search and page went back to 8 Jul 2026, its oldest day; its lines began on 17 Sep.
    const { t, companyId, siteId, admin } = await setup();
    fakeGoogle({ figures: figures() });
    await signIn(t, admin, siteId);
    // No line held yet: nothing to say.
    expect(await admin.query(api.searchConsoleConnect.searchConsoleLinesFrom, { siteId })).toBeNull();
    await collect(t);
    await t.run(async (ctx) => {
      const connection = (await ctx.db.query("searchConsoleConnections").collect())[0];
      await ctx.db.patch(connection._id, { oldestDay: "2026-05-01" });
    });
    // Google showed the website nothing before its first lines, so they reach back to the 90 days kept.
    expect(await admin.query(api.searchConsoleConnect.searchConsoleLinesFrom, { siteId })).toBe(firstDayKept(NEWEST));
    expect(await (await person(t, companyId, "USER")).query(api.searchConsoleConnect.searchConsoleLinesFrom, { siteId })).toBe(firstDayKept(NEWEST));
    const otherAdmin = await person(t, await company(t, "Rival"), "ADMIN");
    expect(await otherAdmin.query(api.searchConsoleConnect.searchConsoleLinesFrom, { siteId })).toBeNull();
  });

  test("a website's kept records are read a page at a time, so a busy one never reads too much at once (2026-10-05)", async () => {
    // morehandles.co.uk's pairs, about six records a day of 220 KB, came to 19 MB in one fifteen-day read: its periods were never built.
    const { t, siteId } = await setup();
    await t.run(async (ctx) => {
      for (let day = 1; day <= 30; day += 1) {
        await ctx.db.insert("searchConsoleLists", {
          companyWebsiteId: siteId, searchType: "web", list: "page", grain: "DAY", start: `2026-09-${String(day).padStart(2, "0")}`, part: 0,
          keys: ["/a"], clicks: [day], impressions: [10], positionSums: [20], fetchedAt: 1,
        });
      }
    });
    const read = (cursor: string | null) => t.query(internal.searchConsoleRollups.keptBetween, {
      companyWebsiteId: siteId, searchType: "web", list: "page", grain: "DAY", from: "2026-09-01", to: "2026-09-30", cursor,
    });

    const pages = [];
    for (let cursor: string | null = null; ;) {
      const page = await read(cursor);
      pages.push(page.records.length);
      if (page.isDone) break;
      cursor = page.continueCursor;
    }

    expect(Math.max(...pages)).toBeLessThanOrEqual(12);
    expect(pages.reduce((sum, count) => sum + count, 0)).toBe(30);
  });

  test("a website held while days were kept 60 has its other 30 fetched by its next nightly run, by itself (16 December 2026)", async () => {
    const { t, siteId, admin } = await setup();
    const google = fakeGoogle({ figures: figures() });
    // Shown on 5 July too: inside the 90 days kept, past the 60 kept until 16 December 2026.
    google.figures[property].web["2026-07-05"] = { total: row("", 3, 90), query: [row("boiler repair", 3)], page: [row("https://acme-shop.test/boilers/", 3)], device: [row("MOBILE", 3)] };
    await signIn(t, admin, siteId);
    await collect(t);
    // Its lines before 29 July cleared, as the 60 days did.
    await t.run(async (ctx) => {
      for (const record of await ctx.db.query("searchConsoleLists").collect()) if (record.start < "2026-07-29") await ctx.db.delete(record._id);
    });
    // Until they are back, it is added up from the day after the last day Google showed it whose lines are gone.
    const line = () => t.query(internal.searchConsoleRollups.dayLineHeld, { companyWebsiteId: siteId, newest: NEWEST });
    expect(await line()).toBe("2026-07-06");

    // The next night fetches 5 July's lists again, and no other day's: its other days have their lines or were shown nothing.
    const asked = () => google.calls.filter((call) => call.url.endsWith("/searchAnalytics/query")).map((call) => JSON.parse(call.body) as { startDate: string; endDate: string; dimensions: string[] });
    const before = asked().length;
    vi.setSystemTime(NOW + 24 * 60 * 60 * 1000);
    await collect(t);
    const lists = asked().slice(before).filter((ask) => ask.startDate === ask.endDate && ask.dimensions.join() !== "date");
    expect(lists.some((ask) => ask.startDate === "2026-07-05" && ask.dimensions.join() === "page")).toBe(true);
    const daysListed = lists.filter((ask) => ["page", "device"].includes(ask.dimensions.join())).map((ask) => ask.startDate);
    expect(daysListed.every((day) => day === "2026-07-05" || day >= "2026-09-24")).toBe(true);
    expect(await rowsOf(t, siteId, "page", "2026-07-05")).toEqual([["https://acme-shop.test/boilers/", 3]]);
    expect(await line()).toBe("2026-06-29");

    // And the night after asks nothing of it again.
    const after = asked().length;
    vi.setSystemTime(NOW + 2 * 24 * 60 * 60 * 1000);
    await collect(t);
    expect(asked().slice(after).some((ask) => ask.startDate === "2026-07-05")).toBe(false);
  });

  test("every page's whole months are kept 16 months, asked of Google by the nightly build by itself (16 December 2026)", async () => {
    const { t, siteId, admin } = await setup();
    const google = fakeGoogle({ figures: figures() });
    const plumbers = "https://acme-shop.test/plumbers/";
    google.figures[property].web["2025-11-12"] = { total: row("", 4, 40), page: [row(plumbers, 4)] };
    google.figures[property].web["2025-11-20"] = { total: row("", 2, 30), page: [row(plumbers, 2, 30)] };
    google.figures[property].web["2026-08-03"] = { total: row("", 5, 50), page: [row(plumbers, 5)] };
    // A month older than the 16 kept, left from before: it goes.
    await t.run(async (ctx) => {
      await ctx.db.insert("searchConsolePageMonths", { companyWebsiteId: siteId, month: "2025-04-01", part: 0, pages: [], clicks: [], impressions: [], positionSums: [], builtAt: 1 });
    });
    await signIn(t, admin, siteId);
    await collect(t);

    const monthAsks = () => google.calls.filter((call) => call.url.endsWith("/searchAnalytics/query")).map((call) => JSON.parse(call.body) as { startDate: string; endDate: string; dimensions: string[] })
      .filter((ask) => ask.dimensions.join() === "page" && ask.startDate.endsWith("-01") && ask.endDate === stepEnd(ask.startDate, "month"));
    // The whole months Google holds on the newest day, 26 September 2026: June 2025, the first after its line, to August
    // 2026, the last whose days have settled. One ask each, every country.
    const held = await t.run(async (ctx) => [...new Set((await ctx.db.query("searchConsolePageMonths").collect()).map((record) => record.month))].sort());
    expect(held).toHaveLength(15);
    expect([held[0], held.at(-1)]).toEqual(["2025-06-01", "2026-08-01"]);
    expect([...new Set(monthAsks().map((ask) => ask.startDate))].sort()).toEqual(held);
    // Each month before the days kept is asked once: the later ones are Last month's own asks too.
    expect(monthAsks().filter((ask) => ask.startDate < "2026-06-01")).toHaveLength(12);
    // November 2025 against November 2026 needs no day of either: a page's month is its total.
    expect(await t.query(internal.searchConsolePageMonths.pageMonth, { companyWebsiteId: siteId, month: "2025-11-01", pages: [plumbers] }))
      .toEqual({ rows: [{ page: plumbers, clicks: 6, impressions: 70, position: 3.5 }] });
    // A month held with no page shown reads as held, with no rows; one not held reads as nothing.
    expect(await t.query(internal.searchConsolePageMonths.pageMonth, { companyWebsiteId: siteId, month: "2025-12-01", pages: [plumbers] })).toEqual({ rows: [] });
    expect(await t.query(internal.searchConsolePageMonths.pageMonth, { companyWebsiteId: siteId, month: "2026-09-01", pages: [plumbers] })).toBeNull();

    // The next night asks for none of them again.
    const before = monthAsks().length;
    vi.setSystemTime(NOW + 24 * 60 * 60 * 1000);
    await collect(t);
    expect(monthAsks().slice(before).filter((ask) => ask.startDate < "2026-06-01")).toEqual([]);
  });

  test("a page's months: the 16 kept, from Google's line, each once its days have settled", () => {
    // Newest 14 December 2026, Google's line 16 months back on about 13 August 2025: September 2025 is its first whole month.
    const now = Date.parse("2026-12-16T09:00:00Z");
    expect(firstMonthKept("2026-12-14")).toBe("2025-08-01");
    const months = pageMonthsWanted("2026-12-14", now);
    expect([months[0], months.at(-1), months.length]).toEqual(["2025-09-01", "2026-11-01", 15]);
    // November is asked once the newest day held is 4 December, as Google's last four days settle.
    expect(pageMonthsWanted("2026-12-03", now).at(-1)).toBe("2026-10-01");
    expect(pageMonthsWanted("2026-12-04", now).at(-1)).toBe("2026-11-01");
  });

  test("lines past the 90 days kept are cleared, every kind's, with the weeks and months rolled up before 2026-10-07", async () => {
    const { t, siteId } = await setup();
    const put = (searchType: "web" | "image", grain: "DAY" | "WEEK" | "MONTH", start: string) =>
      t.run(async (ctx) => await ctx.db.insert("searchConsoleLists", {
        companyWebsiteId: siteId, searchType, list: "device", grain, start, part: 0, keys: ["MOBILE"], clicks: [1], impressions: [10], positionSums: [20], fetchedAt: 1,
      }));
    // Newest Saturday 2026-09-26: the 90 days kept begin on 29 June (Anthony, 16 December 2026).
    for (const searchType of ["web", "image"] as const) {
      await put(searchType, "DAY", "2026-06-28");
      await put(searchType, "DAY", "2026-06-29");
      await put(searchType, "DAY", NEWEST);
      await put(searchType, "WEEK", "2026-06-01");
      await put(searchType, "MONTH", "2025-09-01");
    }

    for (const searchType of ["web", "image"] as const) {
      while (await t.mutation(internal.searchConsoleRollups.dropOldLines, { companyWebsiteId: siteId, newest: NEWEST, searchType })) { /* until none is left */ }
    }

    const kept = await t.run(async (ctx) => await ctx.db.query("searchConsoleLists").collect());
    expect(kept.map((record) => `${record.searchType} ${record.grain} ${record.start}`).sort()).toEqual([
      "image DAY 2026-06-29", `image DAY ${NEWEST}`, "web DAY 2026-06-29", `web DAY ${NEWEST}`,
    ]);
  });

  test("Google taking the access back asks for connecting again, and the figures stay", async () => {
    const { t, siteId, admin } = await setup();
    const google = fakeGoogle({ figures: figures() });
    await signIn(t, admin, siteId);
    await collect(t);

    // Two hours on the access token has expired, and Google refuses to renew it.
    vi.setSystemTime(NOW + 2 * 60 * 60 * 1000);
    google.refreshStatus = 400;
    await collect(t);

    expect(await connectionOf(t, siteId)).toMatchObject({ status: "NEEDS_RECONNECT", problem: "REVOKED" });
    expect(await tokensOf(t)).toEqual([]);
    expect(await rowsOf(t, siteId, "query", NEWEST)).toHaveLength(2);
    const status = (await admin.query(api.searchConsoleConnect.searchConsoleStatus, { siteId }))!;
    expect(status.connection).toMatchObject({ status: "NEEDS_RECONNECT", problem: "REVOKED", newestDay: NEWEST });
  });

  test("an account that lost the property asks for connecting again", async () => {
    const { t, siteId, admin } = await setup();
    const google = fakeGoogle({ figures: figures(), analyticsStatus: 403 });
    await signIn(t, admin, siteId);
    await collect(t);
    expect(await connectionOf(t, siteId)).toMatchObject({ status: "NEEDS_RECONNECT", problem: "NO_ACCESS" });
    expect(google.calls.some((call) => call.url.endsWith("/searchAnalytics/query"))).toBe(true);
  });

  test("another property after a disconnect: the old figures go, and the new property's are collected at once (SF1)", async () => {
    const { t, siteId, admin } = await setup();
    const google = fakeGoogle({
      figures: {
        ...figures(),
        "https://www.acme-shop.test/": { web: { [NEWEST]: { total: row("", 3, 90), query: [row("acme shop", 3)] } } },
      },
    });
    await signIn(t, admin, siteId);
    await collect(t);
    await admin.mutation(api.searchConsoleConnect.disconnectSearchConsole, { siteId });
    await finishScheduled(t);

    google.properties = [
      { siteUrl: "sc-domain:acme-shop.test", permissionLevel: "siteOwner" },
      { siteUrl: "https://www.acme-shop.test/", permissionLevel: "siteOwner" },
    ];
    await signIn(t, admin, siteId);
    expect((await connectionOf(t, siteId))?.status).toBe("CHOOSING");
    await admin.mutation(api.searchConsoleConnect.chooseSearchConsoleProperty, { siteId, property: "https://www.acme-shop.test/" });
    await finishScheduled(t);
    // The old property's figures are gone, and the new one's came in at once, without the schedule.
    expect((await connectionOf(t, siteId))?.clearing).toBeUndefined();
    expect(await rowsOf(t, siteId, "query", NEWEST)).toEqual([["acme shop", 3]]);
    expect(await connectionOf(t, siteId)).toMatchObject({ status: "CONNECTED", dataProperty: "https://www.acme-shop.test/", newestDay: NEWEST });
  });

  test("clearing what was collected keeps the connection, its tracked lists and runs, and nothing comes back by itself", async () => {
    const { t, siteId, admin } = await setup();
    const google = fakeGoogle({ figures: figures() });
    await signIn(t, admin, siteId);
    await collect(t);
    await admin.mutation(api.searchConsoleTracking.trackSearchConsoleItem, { siteId, kind: "query", key: "plumber leeds", track: true });
    expect((await held(t)).lists).toBeGreaterThan(0);
    const runs = (await t.run(async (ctx) => await ctx.db.query("searchConsoleRuns").collect())).length;
    const asked = google.calls.length;

    await t.mutation(internal.searchConsoleSync.clearCollected, { companyWebsiteId: siteId });
    await finishScheduled(t);

    expect(await held(t)).toEqual({ days: 0, lists: 0 });
    expect(await t.run(async (ctx) => (await ctx.db.query("searchConsolePeriods").collect()).length + (await ctx.db.query("searchConsoleSeen").collect()).length)).toBe(0);
    const connection = await connectionOf(t, siteId);
    expect(connection).toMatchObject({ status: "CONNECTED", property, dataProperty: property });
    expect(connection?.newestDay).toBeUndefined();
    expect(connection?.oldestDay).toBeUndefined();
    expect(connection?.lastCollectedAt).toBeUndefined();
    expect(connection?.clearing).toBeUndefined();
    // The sign-in stays and Google was not asked again; the run log and the tracked list stay.
    expect(await tokensOf(t)).toHaveLength(1);
    expect(google.calls.length).toBe(asked);
    expect(await t.run(async (ctx) => await ctx.db.query("searchConsoleRuns").collect())).toHaveLength(runs);
    expect(await t.run(async (ctx) => await ctx.db.query("searchConsoleTracked").collect())).toHaveLength(1);
    const status = (await admin.query(api.searchConsoleConnect.searchConsoleStatus, { siteId }))!;
    expect(status.connection).toMatchObject({ status: "CONNECTED", newestDay: null, lastCollectedAt: null });

    // The next run needs no new sign-in, and brings the 90 days again.
    await collect(t);
    expect(await rowsOf(t, siteId, "query", NEWEST)).toEqual([["emergency plumber", 3], ["plumber leeds", 5]]);
  });
});

describe("the Search Console Collector agent", () => {
  const SHOP = "sc-domain:acme-shop.test";
  const BLOG = "sc-domain:acme-blog.test";

  const runsOf = (t: Harness, agentId: Id<"agents">) =>
    t.run(async (ctx) => await ctx.db.query("agentRuns").withIndex("by_agent_started", (q) => q.eq("agentId", agentId)).collect());

  async function twoSites() {
    const { t, companyId, siteId, admin } = await setup();
    const blogId = await hold(t, companyId, "acme-blog.test");
    const google = fakeGoogle({
      properties: [{ siteUrl: SHOP, permissionLevel: "siteOwner" }, { siteUrl: BLOG, permissionLevel: "siteOwner" }],
      figures: {
        [SHOP]: { web: {
          [NEWEST]: { total: row("", 8, 300), query: [row("plumber leeds", 5), row("emergency plumber", 3)] },
          // Well back in the history: never fetched by the agent.
          "2025-06-01": { total: row("", 2, 60), query: [row("boiler repair", 2)] },
        } },
        [BLOG]: { web: { [NEWEST]: { total: row("", 2, 40), query: [row("how to fix a tap", 2)] } } },
      },
    });
    await signIn(t, admin, siteId);
    await signIn(t, admin, blogId);
    await finishScheduled(t);
    return { t, siteId, blogId, google };
  }

  test("each connected website gets a run of its own: its last 90 days to start, then its days back to Google's line, then settled", async () => {
    const { t, siteId, blogId } = await twoSites();
    const { agentId, runId } = await collector(t);

    await t.action(internal.searchConsoleAgentRun.runSearchConsoleCollectorNow, { runId });
    await finishScheduled(t);

    const runs = await runsOf(t, agentId);
    const started = runs.find((run) => run._id === runId)!;
    expect(started.status).toBe("SUCCESS");
    expect(started.finalOutput).toContain("each of the 2 websites");
    const own = runs.filter((run) => run._id !== runId);
    expect(own.map((run) => run.title).sort()).toEqual(["Search Console: acme-blog.test", "Search Console: acme-shop.test"]);
    expect(own.every((run) => run.status === "SUCCESS" && run.finalOutput?.includes("back to Google's sixteen months"))).toBe(true);
    const lines = await t.run(async (ctx) => await ctx.db.query("agentLogs").collect());
    expect(own.every((run) => lines.some((line) => line.runId === run._id && line.responseContent.includes("rows from")))).toBe(true);
    // Each website's run ends by adding up its periods, as one job per kind of result side by side (cost review 4).
    expect(own.every((run) => lines.some((line) => line.runId === run._id && line.interactionType === "Kept"))).toBe(true);
    expect(own.every((run) => lines.some((line) => line.runId === run._id && line.interactionType === "Added up" && line.responseContent.includes("90-day and 12-month")))).toBe(true);

    expect(await rowsOf(t, siteId, "query", NEWEST)).toEqual([["emergency plumber", 3], ["plumber leeds", 5]]);
    expect(await rowsOf(t, blogId, "query", NEWEST)).toEqual([["how to fix a tap", 2]]);
    expect(await rowsOf(t, siteId, "query", "2025-06-01")).toEqual([]);
    const collected = await t.run(async (ctx) => await ctx.db.query("searchConsoleRuns").collect());
    expect(collected.every((run) => run.kind === "DAILY")).toBe(true);
    expect(await connectionOf(t, siteId)).toMatchObject({ newestDay: NEWEST, oldestDay: "2026-06-29" });
  });

  test("a run started while another is still going stops, so nothing is collected twice", async () => {
    const { t } = await twoSites();
    const { agentId, runId } = await collector(t);
    await t.run(async (ctx) => await ctx.db.insert("agentRuns", {
      agentId, triggerType: "EVENT", objective: "Collect", title: "Search Console: acme-shop.test",
      status: "RUNNING", startedAt: Date.now() - 60_000, updatedAt: Date.now(),
    }));

    await t.action(internal.searchConsoleAgentRun.runSearchConsoleCollectorNow, { runId });
    await finishScheduled(t);

    expect((await runsOf(t, agentId)).find((run) => run._id === runId)?.finalOutput).toContain("still going");
    expect(await runsOf(t, agentId)).toHaveLength(2);
    expect(await held(t)).toEqual({ days: 0, lists: 0 });
  });

  test("a website's own run doesn't stop the nightly run: that website is left to it, the others collected (SF1)", async () => {
    const { t, siteId, blogId } = await twoSites();
    const { agentId, runId } = await collector(t);
    // The shop's first collection, started on connecting, still going: a run kept with its company.
    const companyId = (await t.run(async (ctx) => await ctx.db.get(siteId)))!.companyId;
    const going = await t.run(async (ctx) => await ctx.db.insert("agentRuns", {
      agentId, triggerType: "EVENT", objective: "Collect", title: "Search Console: acme-shop.test", companyId,
      status: "RUNNING", startedAt: Date.now() - 60_000, updatedAt: Date.now(),
    }));
    await t.run(async (ctx) => {
      const connection = await ctx.db.query("searchConsoleConnections").withIndex("by_hold", (q) => q.eq("companyWebsiteId", siteId)).first();
      await ctx.db.patch(connection!._id, { collecting: { runId: going, from: "2026-06-29", top: NEWEST } });
    });

    await t.action(internal.searchConsoleAgentRun.runSearchConsoleCollectorNow, { runId });
    await finishScheduled(t);

    const runs = await runsOf(t, agentId);
    expect(runs.find((run) => run._id === runId)).toMatchObject({ status: "SUCCESS" });
    expect(runs.filter((run) => run.title === "Search Console: acme-shop.test")).toHaveLength(1);
    expect(runs.find((run) => run.title === "Search Console: acme-blog.test")?.status).toBe("SUCCESS");
    expect((await connectionOf(t, blogId))?.newestDay).toBe(NEWEST);
    expect((await connectionOf(t, siteId))?.newestDay).toBeUndefined();
  });

  test("a website whose sign-in Google took back: its run fails saying what to do, the other still collects", async () => {
    const { t, siteId, blogId, google } = await twoSites();
    const { agentId, runId } = await collector(t);
    // Two hours on the access tokens have expired, and Google refuses to renew them.
    vi.setSystemTime(NOW + 2 * 60 * 60 * 1000);
    google.refreshStatus = 400;
    await t.run(async (ctx) => {
      const blog = (await ctx.db.query("searchConsoleConnections").withIndex("by_hold", (q) => q.eq("companyWebsiteId", blogId)).first())!;
      // The blog's token was renewed by someone else just now: still good.
      const token = (await ctx.db.query("googleTokens").withIndex("by_connection", (q) => q.eq("googleConnectionId", blog.googleConnectionId!)).first())!;
      await ctx.db.patch(token._id, { expiresAt: Date.now() + 60 * 60 * 1000 });
    });

    await t.action(internal.searchConsoleAgentRun.runSearchConsoleCollectorNow, { runId });
    await finishScheduled(t);

    const own = (await runsOf(t, agentId)).filter((run) => run._id !== runId);
    const shop = own.find((run) => run.title === "Search Console: acme-shop.test")!;
    expect(shop.status).toBe("FAILED");
    expect(shop.finalOutput).toContain("Connect it again");
    expect(own.find((run) => run.title === "Search Console: acme-blog.test")?.status).toBe("SUCCESS");
    expect(await connectionOf(t, siteId)).toMatchObject({ status: "NEEDS_RECONNECT" });
    expect(await rowsOf(t, blogId, "query", NEWEST)).toEqual([["how to fix a tap", 2]]);
  });

  test("with nothing connected, a run says so and starts nothing", async () => {
    const t = harness();
    const { agentId, runId } = await collector(t);
    await t.action(internal.searchConsoleAgentRun.runSearchConsoleCollectorNow, { runId });
    await finishScheduled(t);
    const runs = await runsOf(t, agentId);
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({ status: "SUCCESS", finalOutput: "No website is connected to Search Console, so there was nothing to collect." });
  });
});

describe("disconnecting", () => {
  test("keeps the figures and gives Google's access back — once no other site uses the account", async () => {
    const { t, companyId, siteId, admin } = await setup();
    const second = await hold(t, companyId, "acme-blog.test");
    const google = fakeGoogle({
      properties: [
        { siteUrl: "sc-domain:acme-shop.test", permissionLevel: "siteOwner" },
        { siteUrl: "sc-domain:acme-blog.test", permissionLevel: "siteOwner" },
      ],
      figures: { "sc-domain:acme-shop.test": { web: { [NEWEST]: { total: row("", 2, 20), query: [row("acme", 2)] } } } },
    });
    await signIn(t, admin, siteId);
    await signIn(t, admin, second);
    await collect(t);
    expect(await tokensOf(t)).toHaveLength(2);

    await admin.mutation(api.searchConsoleConnect.disconnectSearchConsole, { siteId });
    await finishScheduled(t);
    // The other site still uses the account's grant: kept at Google.
    expect(revokes(google)).toHaveLength(0);
    expect(await tokensOf(t)).toHaveLength(1);
    const status = (await admin.query(api.searchConsoleConnect.searchConsoleStatus, { siteId }))!;
    expect(status.connection?.status).toBe("DISCONNECTED");
    expect(status.connection?.disconnectedAt).toBeGreaterThan(0);
    expect(await rowsOf(t, siteId, "query", NEWEST)).toEqual([["acme", 2]]);
    const audit = await t.run(async (ctx) => await ctx.db.query("auditLogs").collect());
    expect(audit.map((entry) => entry.actionType)).toContain("SEARCH_CONSOLE_DISCONNECTED");

    await admin.mutation(api.searchConsoleConnect.disconnectSearchConsole, { siteId: second });
    await finishScheduled(t);
    expect(revokes(google)).toHaveLength(1);
    expect(new URLSearchParams(revokes(google)[0].body).get("token")).toBe("1//refresh");
    expect(await tokensOf(t)).toEqual([]);
  });

  test("a website the company no longer holds takes its Search Console with it", async () => {
    const { t, companyId, siteId, admin } = await setup();
    const google = fakeGoogle({
      figures: { "sc-domain:acme-shop.test": { web: { [NEWEST]: { total: row("", 2, 20), query: [row("acme", 2)] } } } },
    });
    await signIn(t, admin, siteId);
    await collect(t);
    expect((await held(t)).lists).toBeGreaterThan(0);

    const superAdmin = await person(t, companyId, "SUPER_ADMIN");
    await superAdmin.mutation(api.websites.removeCompanyWebsite, { id: siteId });
    await finishScheduled(t);

    const left = await t.run(async (ctx) => ({
      connections: await ctx.db.query("searchConsoleConnections").collect(),
      tokens: await ctx.db.query("googleTokens").collect(),
      google: await ctx.db.query("googleConnections").collect(),
      days: await ctx.db.query("searchConsoleDays").collect(),
      lists: await ctx.db.query("searchConsoleLists").collect(),
      periods: await ctx.db.query("searchConsolePeriods").collect(),
      seen: await ctx.db.query("searchConsoleSeen").collect(),
      runs: await ctx.db.query("searchConsoleRuns").collect(),
    }));
    expect(left).toEqual({ connections: [], tokens: [], google: [], days: [], lists: [], periods: [], seen: [], runs: [] });
    expect(revokes(google)).toHaveLength(1);
  });
});

describe("which days a run asks for", () => {
  test("nothing held: the last 90 days; held: the newest and the last four again; a first 90 days that stopped part-way: all of them again", () => {
    const now = Date.parse("2026-09-28T09:00:00Z");
    const top = newestWholeDay(now);
    const first = shiftDay(top, -89);
    expect(recentWindow(undefined, now)).toEqual({ from: first, top });
    expect(recentWindow(top, now, first)).toEqual({ from: shiftDay(top, -3), top });
    // The first run stopped with only its newest 20 days in.
    expect(recentWindow(top, now, shiftDay(top, -19))).toEqual({ from: first, top });
  });
});
