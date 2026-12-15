"use node";

import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalAction, type ActionCtx } from "./_generated/server";
import { PAGE_SERIES_LISTS, type PageSeriesList } from "./googleAnalyticsSchema";
import { packList, type ListRow } from "./googleAnalyticsLists";
import { failed, openSession, type CollectTarget, type Session, type StepResult } from "./googleAnalyticsCollect";
import { fillOutcomeValidator, fillStops, type FillOutcome } from "./googleAnalyticsHistory";
import {
  CHANNEL_SERIES_LISTS,
  SERIES_LISTS,
  askPageChannels,
  askPages,
  groupTwins,
  onePart,
  trackedCatchUpSpans,
  trackedPageKey,
  writeBatches,
} from "./googleAnalyticsPageSeries";
import { addressesOf, decodeWith, refOf, type PageList } from "./holdPageRefs";

/**
 * The days of the pages tracked in Search Console, asked of Google a year and a half back (Anthony, 15 December 2026:
 * every chart with Compare with offers "the same dates last year", and "it will be every page but today its tracked
 * pages only"). A tracked page keeps its days as days for 550 (`TRACKED_PAGE_DAYS_KEPT`) once filled here, but the
 * days it rolled into weeks and months before are days again only once asked again. In Convex's Node runtime, as each
 * page's fill is (`googleAnalyticsSteps.ts`): what it writes, and what it would ask, live beside the page series
 * (`writeTrackedSpan`, `noteTrackedDays`, `trackedDaysPlan`).
 *
 * Built, never scheduled. Read what it would ask first:
 * `npx convex run googleAnalyticsPageSeries:trackedDaysPlan '{"connectionId": "…"}'`, then on Anthony's go:
 * `npx convex run googleAnalyticsTrackedDays:catchUpTrackedDays '{"connectionId": "…"}'`.
 */
export const catchUpTrackedDays = internalAction({
  args: { connectionId: v.id("googleAnalyticsConnections"), nightFrom: v.optional(v.number()) },
  returns: fillOutcomeValidator,
  handler: async (ctx, args): Promise<FillOutcome> => await catchUpTrackedDaysStep(ctx, args),
});

/**
 * A page's number groups written by one call of the catch-up's writer, at most, beside `CHARACTERS_PER_WRITE` for
 * what Google said: each group's records are read whole too, a record a device, and a tracked page's 550 days by
 * channel can be several hundred kilobytes, inside the 16 MB a call reads.
 */
const TRACKED_GROUPS_PER_WRITE = 5;

/** A tracked page's path as Google names it, for its filter: the address with no host, query or `#`. */
function pathOf(address: string): string {
  const path = address.replace(/^[a-z][a-z0-9+.-]*:\/\/[^/]*/i, "").split("#")[0].split("?")[0];
  return path.startsWith("/") ? path : `/${path}`;
}

/**
 * The paths Google is asked for: each form of the tracked pages the website's page list holds, and each tracked
 * address's own, with and without its closing slash, as Google's landing pages leave it off.
 */
function pathsOf(list: PageList, pages: readonly string[], keys: ReadonlySet<string>): string[] {
  const paths = new Set<string>();
  const add = (address: string) => {
    const path = pathOf(address);
    paths.add(path);
    if (path.length > 1) paths.add(path.endsWith("/") ? path.slice(0, -1) : `${path}/`);
  };
  for (const page of pages) add(page);
  list.addresses.forEach((address) => {
    if (address !== undefined && keys.has(trackedPageKey(address))) add(address);
  });
  return [...paths];
}

type FreshRecord = { list: PageSeriesList; page: string; device: string; rows: ListRow[] };

/**
 * One piece of the catch-up: its tracked pages' four lists asked of Google, months then days, filtered to their paths
 * (the assistants' visits for every landing page, as Google is asked only for the assistants' sources, then kept for
 * these pages alone); written again from the two years' first day to the day before the 92, every number the page is
 * kept under together (`writeTrackedSpan`); then each page noted filled.
 */
async function catchUpPiece(
  ctx: ActionCtx,
  session: Session,
  target: CollectTarget,
  connectionId: Id<"googleAnalyticsConnections">,
  newest: string,
  pages: readonly string[],
): Promise<{ ok: true; rows: number } | { ok: false; failure: Extract<StepResult, { ok: false }> }> {
  const holdId = target.companyWebsiteId;
  const spans = trackedCatchUpSpans(newest);
  const keys = new Set(pages.map(trackedPageKey));
  const paths = pathsOf(await addressesOf(ctx, holdId), pages, keys);
  const fresh = new Map<string, FreshRecord>();
  let rows = 0;
  // The page list as numbering left it: a page Google names that the website didn't hold is numbered as it's asked.
  const keep = async (records: ReadonlyArray<FreshRecord>) => {
    const list = await addressesOf(ctx, holdId);
    for (const record of records) {
      if (!keys.has(trackedPageKey(decodeWith(list, [record.page])[0]))) continue;
      const at = `${record.list}|${record.page}|${record.device}`;
      const into = fresh.get(at) ?? { list: record.list, page: record.page, device: record.device, rows: [] };
      for (const row of record.rows) into.rows.push(row);
      fresh.set(at, into);
      rows += record.rows.length;
    }
  };
  for (const span of [spans.months, spans.days]) {
    for (const list of SERIES_LISTS) {
      const asked = await askPages(ctx, session, target, list, span.lead, span, undefined, list === "page" ? { pagePath: paths } : { landingPage: paths });
      if (!asked.ok) return { ok: false, failure: failed(session, asked) };
      await keep(asked.records);
    }
    for (const list of CHANNEL_SERIES_LISTS) {
      const asked = await askPageChannels(ctx, session, target, list, span.lead, span, undefined, list === "landingChannel" ? { landingPage: paths } : {});
      if (!asked.ok) return { ok: false, failure: failed(session, asked) };
      await keep(asked.records);
    }
  }
  // Every number the tracked pages are kept under, each form of them, their records held under any of them.
  const list = await addressesOf(ctx, holdId);
  const known: string[] = [];
  list.addresses.forEach((address, number) => {
    if (address !== undefined && keys.has(trackedPageKey(address))) known.push(refOf(number));
  });
  const rolled = new Set<string>();
  for (const series of PAGE_SERIES_LISTS) {
    const records = [...fresh.values()].filter((record) => record.list === series);
    const refs = [...new Set([...known, ...records.map((record) => record.page)])];
    const groups = groupTwins(refs, decodeWith(list, refs)).map((group) => ({
      refs: group,
      records: records.filter((record) => group.includes(record.page)).map((record) => ({ page: record.page, device: record.device, part: onePart(packList("series", record.rows, target.events)) })),
    }));
    for (const batch of writeBatches(groups.map((group) => ({ ...group, part: group.records })), TRACKED_GROUPS_PER_WRITE)) {
      const written: { rolled: string[] } = await ctx.runMutation(internal.googleAnalyticsPageSeries.writeTrackedSpan, {
        connectionId, property: target.property!, newest, list: series, from: spans.from, to: spans.to, groups: batch.map(({ refs: group, records: parts }) => ({ refs: group, records: parts })),
      });
      for (const key of written.rolled) rolled.add(key);
    }
  }
  await ctx.runMutation(internal.googleAnalyticsPageSeries.noteTrackedDays, {
    connectionId, property: target.property!, pages: pages.filter((page) => !rolled.has(trackedPageKey(page))), from: spans.daysFrom,
  });
  return { ok: true, rows };
}

/** The catch-up's arguments: its connection, and when its first step began, so a wait for the hour ends within the day. */
type TrackedCatchUpArgs = { connectionId: Id<"googleAnalyticsConnections">; nightFrom?: number };

/**
 * A step of the tracked pages' catch-up (`googleAnalyticsTrackedDays.catchUpTrackedDays`), shaped as each page's fill
 * (`fillPageHistoryStep`): its pieces in turn, each its own pages, until its minutes are up, when it carries on in a
 * step of its own; the hour's budget spent (`KEPT_BACK`), it carries on after the hour, for a day at most
 * (`RUN_DAY_MS`). Each page is noted filled once its four lists are written, so a step carries on with the pages left.
 * Never scheduled: run by hand on Anthony's go, after `trackedDaysPlan` says what it asks.
 */
async function catchUpTrackedDaysStep(ctx: ActionCtx, args: TrackedCatchUpArgs): Promise<FillOutcome> {
  const nightFrom = args.nightFrom ?? Date.now();
  const again = async (atMs: number) => await ctx.scheduler.runAfter(Math.max(0, atMs), internal.googleAnalyticsTrackedDays.catchUpTrackedDays, { connectionId: args.connectionId, nightFrom });
  const plan = await ctx.runQuery(internal.googleAnalyticsPageSeries.trackedDaysPlan, { connectionId: args.connectionId });
  if (plan.problem !== null || plan.newest === null) return { ok: false, pieces: 0, rows: 0, requests: 0, problem: plan.problem ?? "No days are collected yet." };
  if (plan.pieces.length === 0) return { ok: true, pieces: 0, rows: 0, requests: 0 };
  const target = await ctx.runQuery(internal.googleAnalyticsCollect.collectTarget, { connectionId: args.connectionId });
  if (!target?.property) return { ok: false, pieces: 0, rows: 0, requests: 0, problem: "Google Analytics isn't connected." };
  const opened = await openSession(ctx, args.connectionId);
  if (!opened.ok) return { ok: false, pieces: 0, rows: 0, requests: 0, problem: opened.problem };
  let rows = 0;
  const step = fillStops(ctx, again, nightFrom, () => ({ pieces: plan.pieces.length, rows, requests: opened.session.requests }));
  for (const piece of plan.pieces) {
    if (step.timeUp()) return await step.handOn();
    const done = await catchUpPiece(ctx, opened.session, target, args.connectionId, plan.newest, piece);
    if (!done.ok) return await step.stopped(done.failure);
    rows += done.rows;
    await step.piece(`tracked pages to ${piece[piece.length - 1]}`, args);
  }
  return await step.done({ ok: true, pieces: plan.pieces.length, rows, requests: opened.session.requests });
}

