import { v } from "convex/values";
import { moduleQuery } from "./tenantFunctions";
import { MENU_FEATURES } from "./utils/coreModules";
import { requireMySite, type SiteReader } from "./siteAccess";
import { keptCountry } from "./googleAnalyticsCountries";
import { UNTAGGED, splitChannelKey, type ListRow } from "./googleAnalyticsLists";
import { analyticsPeriodValidator, type AnalyticsPeriod } from "./googleAnalyticsSchema";
import { connectionOf, conversionsOf, countedOf, readFor } from "./googleAnalyticsReads";
import { PURCHASE_EVENT } from "./utils/analyticsEvents";
import { chosenActions } from "./utils/campaignActions";
import { cameFromOf } from "./utils/campaignNames";
import { isPicked, picksValidator, type Picks } from "./utils/picks";
import type { Id } from "./_generated/dataModel";

/**
 * What people did after they arrived (docs/plans/active/campaigns-new-page-plan-2026-11-05.md, step 5): the busiest campaigns and how
 * many times people did each counted thing, from the saved list, so it holds for any dates. Times, not people: one visit can add to the
 * basket more than once. What was bought is the list's own figure, so a square and the table never say two numbers for one thing.
 * Nothing is asked of Google.
 */
export const CAMPAIGN_ACTION_ROWS = 10;

const actionsArgs = { siteId: v.id("companyWebsites"), period: analyticsPeriodValidator, device: v.string(), country: v.optional(v.string()), cameFrom: picksValidator };

export const analyticsCampaignActions = moduleQuery({
  module: MENU_FEATURES.googleAnalytics,
  args: actionsArgs,
  returns: v.object({
    live: v.boolean(),
    /** The things people did, the most counted first, in the order of each row's `times`. */
    events: v.array(v.string()),
    rows: v.array(v.object({
      key: v.string(), label: v.string(), cameFrom: v.string(), visits: v.number(), times: v.array(v.number()),
      /** The visits that did each thing, where Google's kept them: what a conversion rate is worked out from, as it can't pass 100%. */
      visitsDid: v.array(v.union(v.number(), v.null())),
    })),
  }),
  handler: async (ctx, args) => await readCampaignActions(ctx, args),
});

/** Its read, for the screen and Ask Hakken alike: the caller's own website only. */
export async function readCampaignActions(ctx: SiteReader, args: { siteId: Id<"companyWebsites">; period: AnalyticsPeriod; device: string; country?: string; cameFrom?: Picks; q?: string }) {
  const site = await requireMySite(ctx, args.siteId);
  const holdId = site.hold._id;
  const country = await keptCountry(ctx, site.hold, args.country);
  const connection = await connectionOf(ctx, holdId);
  const none = { live: false, events: [] as string[], rows: [] as Array<{ key: string; label: string; cameFrom: string; visits: number; times: number[]; visitsDid: Array<number | null> }> };
  if (!connection?.newestDay) return none;
  const counted = countedOf(connection).map((event) => event.eventName);
  const list = await readFor(ctx, holdId, "campaign", args.period, "NOW", args.device, undefined, country, { events: new Set(counted), units: true });
  if (list === "LIVE") return { ...none, live: true };
  if (!list) return none;
  const placeOf = (row: ListRow) => cameFromOf(splitChannelKey(row.key).source);
  const rows = list.rows.filter((row) => row.key !== UNTAGGED && isPicked(args.cameFrom, placeOf(row)));
  const timesOf = (row: ListRow, event: string) => (event === PURCHASE_EVENT ? row.purchases : row.counts.get(event) ?? 0);
  const events = chosenActions(rows.map((row) => new Map(counted.map((event) => [event, timesOf(row, event)]))));
  // Ask Hakken can look for a campaign past the page's ten. The columns stay the page's.
  const q = args.q?.trim().toLowerCase();
  const found = q ? rows.filter((row) => splitChannelKey(row.key).channel.toLowerCase().includes(q)) : rows;
  const busiest = [...found].sort((left, right) => right.visits - left.visits || left.key.localeCompare(right.key)).slice(0, CAMPAIGN_ACTION_ROWS);
  return {
    live: false,
    events,
    rows: busiest.map((row) => ({ key: row.key, label: splitChannelKey(row.key).channel, cameFrom: placeOf(row), visits: row.visits, times: events.map((event) => timesOf(row, event)), visitsDid: events.map((event) => (row.eventVisits && row.eventVisits.size > 0 ? row.eventVisits.get(event) ?? 0 : null)) })),
  };
}

const figureValidator = v.object({ now: v.number(), before: v.union(v.number(), v.null()) });

/**
 * One campaign's own page (Anthony, 18 December 2026: "yes" to a page for each campaign, opened from Campaigns' table): its figures now
 * and in the dates before, every counted thing people did after arriving, and all the campaigns' visits to say its share of them. It's
 * read from the same saved list as Campaigns' table, so the two never say two numbers for one thing. Nothing is asked of Google.
 */
export const analyticsCampaignPage = moduleQuery({
  module: MENU_FEATURES.googleAnalytics,
  args: { siteId: v.id("companyWebsites"), period: analyticsPeriodValidator, device: v.string(), country: v.optional(v.string()), campaign: v.string() },
  returns: v.union(v.null(), v.object({
    /** This device's list is still being built, so these are every device's figures, as on Campaigns. */
    live: v.boolean(),
    preparing: v.boolean(),
    label: v.string(),
    cameFrom: v.string(),
    from: v.union(v.string(), v.null()),
    to: v.union(v.string(), v.null()),
    spanBefore: v.union(v.null(), v.object({ from: v.union(v.string(), v.null()), to: v.union(v.string(), v.null()) })),
    /** Null when the campaign had no visits in these dates or the dates before. */
    figures: v.union(v.null(), v.object({ visits: figureValidator, engaged: figureValidator, bought: figureValidator, conversions: figureValidator })),
    /** Every campaign's visits added up: what its share is of. */
    allVisits: v.number(),
    /** The counted things people did, the most done first: the times, and the visits that did each where Google's kept them. */
    did: v.array(v.object({ event: v.string(), times: v.number(), timesBefore: v.union(v.number(), v.null()), visits: v.union(v.number(), v.null()) })),
  })),
  handler: async (ctx, args) => await readCampaignPage(ctx, args),
});

/** Its read, for the screen and a chat app's question alike: the caller's own website only. Never money. */
export async function readCampaignPage(ctx: SiteReader, args: { siteId: Id<"companyWebsites">; period: AnalyticsPeriod; device: string; country?: string; campaign: string }) {
  const site = await requireMySite(ctx, args.siteId);
  const holdId = site.hold._id;
  const { channel: label, source } = splitChannelKey(args.campaign);
  if (!label || args.campaign === UNTAGGED) return null;
  const country = await keptCountry(ctx, site.hold, args.country);
  const connection = await connectionOf(ctx, holdId);
  const about = { label, cameFrom: cameFromOf(source) };
  const empty = { ...about, live: false, preparing: true, from: null, to: null, spanBefore: null, figures: null, allVisits: 0, did: [] };
  if (!connection?.newestDay) return empty;
  const counted = countedOf(connection);
  const only = { events: new Set(counted.map((event) => event.eventName)), units: true };
  const read = (which: "NOW" | "BEFORE", device: string) => readFor(ctx, holdId, "campaign", args.period, which, device, undefined, country, only);
  const asked = await read("NOW", args.device);
  const live = asked === "LIVE";
  const device = live ? "" : args.device;
  const now = live ? await read("NOW", "") : asked;
  if (!now || now === "LIVE") return { ...empty, live };
  const earlier = await read("BEFORE", device);
  const before = earlier === "LIVE" ? null : earlier;
  const row = now.rows.find((one) => one.key === args.campaign) ?? null;
  const was = before?.rows.find((one) => one.key === args.campaign) ?? null;
  const figure = (of: (one: ListRow) => number) => ({ now: row ? of(row) : 0, before: before ? (was ? of(was) : 0) : null });
  const timesOf = (one: ListRow, event: string) => (event === PURCHASE_EVENT ? one.purchases : one.counts.get(event) ?? 0);
  // One thing counted twice, as a sale sent under two names is, has one bar. Judged over every campaign, as Campaigns' squares are.
  const names = counted.map((event) => event.eventName);
  const done = chosenActions(now.rows.filter((one) => one.key !== UNTAGGED).map((one) => new Map(names.map((event) => [event, timesOf(one, event)]))), names.length);
  return {
    ...about,
    live,
    preparing: false,
    from: now.from,
    to: now.to,
    spanBefore: before ? { from: before.from, to: before.to } : null,
    figures: row || was ? {
      visits: figure((one) => one.visits),
      engaged: figure((one) => one.engaged),
      bought: figure((one) => one.purchases),
      conversions: figure((one) => conversionsOf(one, counted).conversions),
    } : null,
    allVisits: now.rows.reduce((sum, one) => sum + (one.key === UNTAGGED ? 0 : one.visits), 0),
    did: [...done, ...names.filter((event) => !done.includes(event) && !now.rows.some((one) => one.key !== UNTAGGED && timesOf(one, event) > 0))]
      .map((event) => ({
        event,
        ...((times) => ({ times: times.now, timesBefore: times.before }))(figure((one) => timesOf(one, event))),
        visits: row?.eventVisits && row.eventVisits.size > 0 ? row.eventVisits.get(event) ?? 0 : null,
      }))
      .filter((one) => one.times > 0 || (one.timesBefore ?? 0) > 0)
      .sort((left, right) => right.times - left.times || (right.timesBefore ?? 0) - (left.timesBefore ?? 0) || left.event.localeCompare(right.event)),
  };
}
