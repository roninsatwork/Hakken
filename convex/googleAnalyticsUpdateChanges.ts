import { v, type Infer } from "convex/values";
import type { QueryCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { moduleQuery } from "./tenantFunctions";
import { MENU_FEATURES } from "./utils/coreModules";
import { requireMySite } from "./siteAccess";
import { checkedRange } from "./searchConsoleReads";
import { isPageRef } from "./holdPageRefs";
import { coverageOf } from "./googleAnalyticsCoverage";
import { keptCountry } from "./googleAnalyticsCountries";
import { displayOf } from "./googleAnalyticsChannelReads";
import { UNTAGGED, splitChannelKey, type ListRow } from "./googleAnalyticsLists";
import { twinGroups } from "./googleAnalyticsPageSeries";
import { addInto, blank, connectionOf, conversionsOf, countedOf, eventUnits } from "./googleAnalyticsRows";
import { listSpan, pageChannelSpan, pageSpan } from "./googleAnalyticsUpdateSpans";
import { changesIn } from "./updateChanges";
import { assistantOf } from "./utils/aiAssistants";
import { cameFromOf } from "./utils/campaignNames";
import { isPicked, picksValidator } from "./utils/picks";
import { updateChangeValidator, type Days, type Parts } from "./utils/updateChanges";

/**
 * Google Analytics' charts while a Google update ran, and on the days each is set against
 * (google-update-lengths-plan-2026-12-19.md): one read for every chart in the section, told what the chart's lines are. From
 * the days kept, or the totals saved before they went (`googleAnalyticsUpdateSpans.ts`). Nothing is asked of Google.
 *
 * Each line is a place in the chart's own order, and its parts carry it: "0:visits", "1:engaged". An event is named by its
 * place in `events`: its visits "0:e2v", its times "0:e2t" and Google's own count "0:e2c", each as the charts count them.
 */

/** Lines one chart draws at most, whatever it's ticked: Services' 50. */
const MOST_LINES = 50;
/** Pages one line adds up at most: a service's pages. */
const MOST_PAGES = 200;

const linesValidator = v.union(
  /** The whole website. */
  v.object({ of: v.literal("site") }),
  /** Channels as the screens name them. With `rest`, one line more: every other channel. */
  v.object({ of: v.literal("channels"), lines: v.array(v.string()), rest: v.boolean() }),
  /** A channel's own sources, or its assistants. */
  v.object({ of: v.literal("sources"), channel: v.string(), lines: v.array(v.string()), rest: v.boolean() }),
  v.object({ of: v.literal("campaigns"), cameFrom: picksValidator, campaign: v.optional(v.string()) }),
  /** One event's own times, counted or not: its times are "0:times". */
  v.object({ of: v.literal("event"), eventName: v.string() }),
  /** New visitors, then returning ones. */
  v.object({ of: v.literal("visitors") }),
  /** Pages by their numbers, each line's added up: one page, or a service's. Shown pages, or the pages visits started on. */
  v.object({ of: v.literal("pages"), list: v.union(v.literal("page"), v.literal("landing")), lines: v.array(v.array(v.string())) }),
  /** The same pages by the channel their visits came from: a part for each line and channel, "0.1:visits". */
  v.object({ of: v.literal("pageChannels"), lines: v.array(v.array(v.string())), channels: v.array(v.string()) }),
  /** The kinds of page visits started on, as the website classifies them. With `rest`, every other kind. */
  v.object({ of: v.literal("kinds"), lines: v.array(v.string()), rest: v.boolean() }),
  v.object({ of: v.literal("devices"), lines: v.array(v.string()) }),
  /** Home countries by their codes, the main one empty. */
  v.object({ of: v.literal("countries"), lines: v.array(v.string()) }),
);
export type AnalyticsUpdateLines = Infer<typeof linesValidator>;

type Scope = { connection: Doc<"googleAnalyticsConnections">; device: string; country: string; events: readonly string[] };

/** Each line's rows over a span, by the line's place; null when the span isn't held. */
async function linesOver(ctx: { db: QueryCtx["db"] }, { connection, device, country }: Scope, lines: AnalyticsUpdateLines, days: Days): Promise<Map<string, ListRow> | null> {
  const out = new Map<string, ListRow>();
  const add = (line: string, row: ListRow) => addInto(out.get(line) ?? out.set(line, blank(line)).get(line)!, row);
  /** One list's rows, each put on the line `nameOf` names, or on the line for the rest. */
  const byName = async (list: "channel" | "landingKind", names: readonly string[], rest: boolean, nameOf: (key: string) => string | null) => {
    const rows = await listSpan(ctx, connection, list, device, days, country);
    for (const row of rows ?? []) {
      const name = nameOf(row.key);
      const at = name === null ? -1 : names.indexOf(name);
      if (at >= 0) add(String(at), row);
      else if (rest && name !== null) add(String(names.length), row);
    }
    return rows !== null;
  };
  const whole = async (line: string, of: string, home: string) => {
    const rows = await listSpan(ctx, connection, "total", of, days, home);
    for (const row of rows ?? []) add(line, row);
    return rows !== null;
  };
  switch (lines.of) {
    case "site": return await whole("0", device, country) ? out : null;
    case "channels": return await byName("channel", lines.lines, lines.rest, displayOf) ? out : null;
    case "kinds": return await byName("landingKind", lines.lines, lines.rest, (key) => key) ? out : null;
    case "sources": return await byName("channel", lines.lines, lines.rest, (key) => {
      if (displayOf(key) !== lines.channel) return null;
      const { source } = splitChannelKey(key);
      // An AI assistant's visits come by several addresses, named once each, as the channel's own page names them.
      return lines.lines.includes(source) ? source : assistantOf(source) ?? source;
    }) ? out : null;
    case "campaigns": {
      const rows = await listSpan(ctx, connection, "campaign", device, days, country);
      for (const row of rows ?? []) {
        if (row.key === UNTAGGED || (lines.campaign !== undefined && row.key !== lines.campaign) || !isPicked(lines.cameFrom, cameFromOf(splitChannelKey(row.key).source))) continue;
        add("0", row);
      }
      return rows && out;
    }
    case "event": {
      const rows = await listSpan(ctx, connection, "event", device, days, country);
      const row = rows?.find((one) => one.key === lines.eventName);
      if (row) out.set("0", row);
      return rows && out;
    }
    case "visitors": {
      const rows = await listSpan(ctx, connection, "visitorType", device, days, country);
      for (const row of rows ?? []) if (row.key === "new" || row.key === "returning") add(row.key === "new" ? "0" : "1", row);
      return rows && out;
    }
    case "devices":
      for (const [at, one] of lines.lines.entries()) if (!(await whole(String(at), one, country))) return null;
      return out;
    case "countries":
      for (const [at, one] of lines.lines.entries()) if (!(await whole(String(at), device, one))) return null;
      return out;
    case "pages":
      for (const [at, refs] of lines.lines.slice(0, MOST_LINES).entries()) {
        for (const group of await twinGroups(ctx, connection.companyWebsiteId, refs.filter(isPageRef).slice(0, MOST_PAGES))) {
          const row = await pageSpan(ctx, connection, lines.list, group, device, days, country);
          if (!row) return null;
          add(String(at), row);
        }
      }
      return out;
    case "pageChannels":
      for (const [at, refs] of lines.lines.slice(0, MOST_LINES).entries()) {
        for (const group of await twinGroups(ctx, connection.companyWebsiteId, refs.filter(isPageRef).slice(0, MOST_PAGES))) {
          const channels = await pageChannelSpan(ctx, connection, group, days, country);
          if (!channels) return null;
          for (const [channel, row] of channels) {
            const place = lines.channels.indexOf(channel);
            if (place >= 0) add(`${at}.${place}`, row);
          }
        }
      }
      return out;
  }
}

/** What a chart's lines add up to over a span, as its parts. */
export async function analyticsSpan(ctx: { db: QueryCtx["db"] }, scope: Scope, lines: AnalyticsUpdateLines, days: Days): Promise<Parts | null> {
  const rows = await linesOver(ctx, scope, lines, days);
  if (!rows) return null;
  const counted = countedOf(scope.connection);
  const unitsOf = eventUnits(scope.connection);
  const parts: Parts = {};
  for (const [line, row] of rows) {
    const put = (name: string, value: number) => {
      if (value !== 0) parts[`${line}:${name}`] = value;
    };
    for (const name of ["visits", "engaged", "views", "length", "seconds"] as const) put(name, row[name]);
    put("bought", row.purchases);
    put("times", row.times ?? 0);
    put("conversions", conversionsOf(row, counted).conversions);
    scope.events.forEach((event, at) => {
      const units = unitsOf(row, event);
      put(`e${at}v`, units.visits);
      put(`e${at}t`, units.times);
      put(`e${at}c`, row.counts.get(event) ?? 0);
    });
  }
  return parts;
}

/** One chart's lines during each update in its dates, and before it. */
export const analyticsUpdates = moduleQuery({
  module: [MENU_FEATURES.searchConsole, MENU_FEATURES.googleAnalytics],
  args: {
    siteId: v.id("companyWebsites"),
    device: v.string(),
    country: v.optional(v.string()),
    from: v.string(),
    to: v.string(),
    lines: linesValidator,
    /** The events whose visits, times and counts the chart draws. */
    events: v.optional(v.array(v.string())),
  },
  returns: v.array(updateChangeValidator),
  handler: async (ctx, args) => {
    checkedRange(args.from, args.to);
    const site = await requireMySite(ctx, args.siteId);
    const connection = await connectionOf(ctx, site.hold._id);
    if (!connection) return [];
    const country = await keptCountry(ctx, site.hold, args.country);
    const scope: Scope = { connection, device: args.device, country, events: args.events ?? [] };
    return await changesIn(ctx, args, coverageOf(connection, country).newestDay, async (days) => await analyticsSpan(ctx, scope, args.lines, days));
  },
});
