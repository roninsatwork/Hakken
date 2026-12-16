import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalMutation, type ActionCtx } from "./_generated/server";
import { moduleAction } from "./tenantFunctions";
import { MENU_FEATURES } from "./utils/coreModules";
import { getActiveCompanyId } from "./authz";
import { appError } from "./utils/appError";
import { askRealtime, openSession } from "./googleAnalyticsCollect";
import type { RealtimeAsk } from "./googleAnalyticsApi";
import { isUnknownValue } from "./utils/analyticsUnknown";
import { seenValidator } from "./utils/hakkenSees";
import { liveSees } from "./utils/sees/analyticsLive";
import { OPENING_PERIOD } from "./utils/calendarPeriods";
import { liveKindValidator, liveKinds, type LivePage } from "./utils/liveFigures";

/**
 * Live (docs/plans/active/google-analytics-plan.md GA34, §18.2 board 14,
 * §18.6.7): who is on the website right now and what they did in the last 30
 * minutes, from Google's live figures. The Live page asks once a minute, and
 * only while it is open and in front (`useLiveFigures`); this answers each ask
 * and **stores nothing** — no table, no log, no held list. Every country
 * counts, as in Google's own Realtime (Anthony, 2026-10-13: it said nobody
 * while Google's said 4, all abroad), split by country among the rest; one
 * device when chosen. Google keeps no website address live, so the figures are
 * the whole property's, and a page's address and Classification come from what
 * Hakken has saved under its title (`googleAnalyticsLivePages.ts`). Only the
 * caller's own website.
 */

/** The lists the table switches between. */
export const LIVE_LISTS = ["pages", "places", "devices", "events"] as const;

/** Minutes Google's live figures reach back. */
const MINUTES = 30;

const rowValidator = v.object({
  name: v.string(),
  people: v.number(),
  views: v.number(),
  times: v.number(),
  /** A page's saved address, found by its title; null with none saved. Pages only. */
  address: v.optional(v.union(v.string(), v.null())),
});
type LiveRow = typeof rowValidator.type;

/** Titles looked up for one answer: far past what a website has open in 30 minutes, and well under Convex's own limit on an array. */
const TITLES_LOOKED_UP = 1000;
/** Pages handed to the eye and Ask Hakken. The table has them all. */
const PAGES_HANDED_ON = 50;

const problemValidator = v.union(v.literal("NOT_CONNECTED"), v.literal("GOOGLE_BUSY"), v.literal("GOOGLE_REFUSED"));

const answerValidator = v.union(
  v.object({ ok: v.literal(false), problem: problemValidator }),
  v.object({
    ok: v.literal(true),
    askedAt: v.number(),
    /** People in the last 5 minutes: on the website now. */
    now: v.number(),
    /** People and page views in the last 30 minutes. */
    people: v.number(),
    views: v.number(),
    /** Conversions in the last 30 minutes, the newest by Google's name and how many minutes ago. */
    conversions: v.object({ count: v.number(), eventName: v.union(v.string(), v.null()), minutesAgo: v.union(v.number(), v.null()) }),
    /** People each minute, the oldest first and now last. */
    minutes: v.array(v.number()),
    places: v.array(rowValidator),
    /** People in the last 30 minutes by country, by Google's two-letter `countryId`. */
    countries: v.array(rowValidator),
    /** The list chosen; pages by title, as Google's live figures name them. */
    rows: v.array(rowValidator),
    /** The pages with the most views, whichever list is chosen, for the eye and Ask Hakken. */
    pages: v.array(rowValidator),
    /** The page with the most people, whichever list is chosen; null with no page named. */
    busiestPage: v.union(v.null(), rowValidator),
    /** Google's pages added up by the website's Classifications: the views in the last 30 minutes. */
    kinds: v.array(liveKindValidator),
    /** False while the website has no Classifications: there is nothing to add the views up by. */
    sorted: v.boolean(),
    seen: seenValidator,
  }),
);
/** Named, not worked out: an action that calls `internal` must say what it returns, or its type refers to itself. */
type LiveAnswer = typeof answerValidator.type;

const LIVE_WINDOW_MS = 60_000;
const LIVE_BUNDLES_PER_WINDOW = 4;
const LIVE_LEASE_MS = 120_000;

/** Reserve before opening a Google session, including direct calls that skip the page's timer. */
export const reserveLiveBundle = internalMutation({
  args: {
    connectionId: v.id("googleAnalyticsConnections"),
    companyId: v.id("companies"),
    siteId: v.id("companyWebsites"),
    leaseId: v.string(),
  },
  returns: v.union(v.literal("OK"), v.literal("GOOGLE_BUSY"), v.literal("NOT_CONNECTED")),
  handler: async (ctx, args) => {
    const connection = await ctx.db.get(args.connectionId);
    if (!connection || connection.companyId !== args.companyId ||
      connection.companyWebsiteId !== args.siteId || connection.status !== "CONNECTED" ||
      !connection.property || connection.clearing) return "NOT_CONNECTED" as const;

    const now = Date.now();
    if ((connection.realtimeActiveUntil ?? 0) > now) return "GOOGLE_BUSY" as const;
    const windowStartedAt = connection.realtimeWindowStartedAt ?? now;
    const freshWindow = now - windowStartedAt >= LIVE_WINDOW_MS;
    const used = freshWindow ? 0 : connection.realtimeCountInWindow ?? 0;
    if (used >= LIVE_BUNDLES_PER_WINDOW) return "GOOGLE_BUSY" as const;

    await ctx.db.patch(connection._id, {
      realtimeWindowStartedAt: freshWindow ? now : windowStartedAt,
      realtimeCountInWindow: used + 1,
      realtimeActiveLeaseId: args.leaseId,
      realtimeActiveUntil: now + LIVE_LEASE_MS,
    });
    return "OK" as const;
  },
});

export const releaseLiveBundle = internalMutation({
  args: { connectionId: v.id("googleAnalyticsConnections"), leaseId: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const connection = await ctx.db.get(args.connectionId);
    if (connection?.realtimeActiveLeaseId === args.leaseId) {
      await ctx.db.patch(connection._id, {
        realtimeActiveLeaseId: undefined,
        realtimeActiveUntil: undefined,
      });
    }
    return null;
  },
});

export const askGoogleAnalyticsRealtime = moduleAction({
  module: MENU_FEATURES.googleAnalytics,
  args: {
    siteId: v.id("companyWebsites"),
    device: v.string(),
    list: v.union(...LIVE_LISTS.map((list) => v.literal(list))),
  },
  returns: answerValidator,
  handler: async (ctx, args): Promise<LiveAnswer> => {
    const companyId = getActiveCompanyId(ctx.user);
    if (!companyId) throw appError("NOT_FOUND", "That website is not one your company holds.");
    return await askLiveFigures(ctx, companyId as Id<"companies">, args);
  },
});

/**
 * One minute's live figures for a company's own website: the Live page's ask,
 * and Ask Hakken's (google-analytics-plan.md §18.6.8). Nothing is kept.
 */
export async function askLiveFigures(
  ctx: ActionCtx,
  companyId: Id<"companies">,
  args: { siteId: Id<"companyWebsites">; device: string; list: (typeof LIVE_LISTS)[number] },
): Promise<LiveAnswer> {
  const found = await ctx.runQuery(internal.googleAnalyticsLive.liveTarget, { companyId, siteId: args.siteId, period: OPENING_PERIOD });
  if (!found) return { ok: false as const, problem: "NOT_CONNECTED" as const };
  const leaseId = crypto.randomUUID();
  const reserved = await ctx.runMutation(internal.googleAnalyticsRealtime.reserveLiveBundle, {
    connectionId: found.connectionId, companyId, siteId: args.siteId, leaseId,
  });
  if (reserved !== "OK") return { ok: false as const, problem: reserved };
  try {
  const opened = await openSession(ctx, found.connectionId);
  if (!opened.ok) return { ok: false as const, problem: opened.problem === "GOOGLE_BUSY" ? "GOOGLE_BUSY" as const : "NOT_CONNECTED" as const };
  // Every country: no home country here, unlike every other screen.
  const base = args.device ? { device: args.device } : {};
  const chosen: RealtimeAsk | null = args.list === "devices" ? { ...base, dimensions: ["deviceCategory"], metrics: ["activeUsers"] }
    // Times only: Google refuses people split by event in its live figures, and that failed the whole minute (2026-11-06).
    : args.list === "events" ? { ...base, dimensions: ["eventName"], metrics: ["eventCount"] } : null;
  const asks: Record<string, RealtimeAsk> = {
    now: { ...base, dimensions: [], metrics: ["activeUsers"], minutes: { from: 4, to: 0 } },
    last: { ...base, dimensions: [], metrics: ["activeUsers", "screenPageViews"] },
    minutes: { ...base, dimensions: ["minutesAgo"], metrics: ["activeUsers"] },
    places: { ...base, dimensions: ["city"], metrics: ["activeUsers"] },
    countries: { ...base, dimensions: ["countryId"], metrics: ["activeUsers"] },
    pages: { ...base, dimensions: ["unifiedScreenName"], metrics: ["activeUsers", "screenPageViews"] },
    ...(chosen ? { chosen } : {}),
    ...(found.counted.length > 0 ? { conversions: { ...base, dimensions: ["eventName", "minutesAgo"], metrics: ["eventCount"], eventNames: found.counted } } : {}),
  };
  // Asked side by side: one minute's figures together.
  const answered = await Promise.all(Object.entries(asks).map(async ([key, live]) => [key, await askRealtime(opened.session, found.target.property!, live)] as const));
  const rowsOf: Record<string, Array<{ keys: string[]; values: number[] }>> = {};
  for (const [key, answer] of answered) {
    if (!answer.ok) return { ok: false as const, problem: answer.reason === "BUSY" || answer.reason === "UNREACHABLE" ? "GOOGLE_BUSY" as const : "GOOGLE_REFUSED" as const };
    rowsOf[key] = answer.rows;
  }
  const total = (key: string, at = 0) => rowsOf[key]?.[0]?.values[at] ?? 0;
  const listed = (key: string, people: number | null, views: number | null, times: number | null): LiveRow[] => (rowsOf[key] ?? [])
    .map((row) => ({ name: row.keys[0] ?? "", people: people === null ? 0 : row.values[people] ?? 0, views: views === null ? 0 : row.values[views] ?? 0, times: times === null ? 0 : row.values[times] ?? 0 }))
    .sort((left, right) => right.people - left.people || right.views - left.views || right.times - left.times);
  const minutes = Array.from({ length: MINUTES }, () => 0);
  for (const row of rowsOf.minutes ?? []) {
    const ago = Number(row.keys[0]);
    if (Number.isInteger(ago) && ago >= 0 && ago < MINUTES) minutes[MINUTES - 1 - ago] += row.values[0] ?? 0;
  }
  // The newest conversion: the fewest minutes ago.
  let count = 0;
  let newest: { eventName: string; minutesAgo: number } | null = null;
  for (const row of rowsOf.conversions ?? []) {
    const times = row.values[0] ?? 0;
    if (times <= 0) continue;
    count += times;
    const ago = Number(row.keys[1]);
    if (!newest || ago < newest.minutesAgo) newest = { eventName: row.keys[0] ?? "", minutesAgo: ago };
  }
  const asked = listed("pages", 0, 1, null);
  const saved: { sorted: boolean; pages: LivePage[] } = await ctx.runQuery(internal.googleAnalyticsLivePages.livePagesOf, {
    holdId: found.target.companyWebsiteId,
    titles: asked.slice(0, TITLES_LOOKED_UP).map((row) => row.name),
  });
  const addressOf = new Map(saved.pages.map((page) => [page.title, page.address]));
  const pages = asked.map((row) => ({ ...row, address: addressOf.get(row.name) ?? null }));
  const places = listed("places", 0, null, null);
  const countries = listed("countries", 0, null, null);
  const rows = args.list === "pages" ? pages : args.list === "places" ? places : args.list === "events" ? listed("chosen", null, null, 0) : listed("chosen", 0, null, null);
  const now = total("now");
  const people = total("last");
  return {
    ok: true as const,
    askedAt: Date.now(),
    now,
    people,
    views: total("last", 1),
    conversions: { count, eventName: newest?.eventName ?? null, minutesAgo: newest?.minutesAgo ?? null },
    minutes,
    places,
    countries,
    rows,
    pages: [...pages].sort((left, right) => right.views - left.views).slice(0, PAGES_HANDED_ON),
    busiestPage: pages.find((row) => !isUnknownValue(row.name)) ?? null,
    kinds: liveKinds(pages, saved.pages),
    sorted: saved.sorted,
    seen: liveSees({ now, people, topPage: pages[0] ? { title: pages[0].name, address: pages[0].address, people: pages[0].people } : null, conversion: newest }),
  };
  } finally {
    await ctx.runMutation(internal.googleAnalyticsRealtime.releaseLiveBundle, {
      connectionId: found.connectionId, leaseId,
    });
  }
}
