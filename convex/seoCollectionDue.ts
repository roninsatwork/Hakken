import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import {
  companyCollectionSchedule,
  isWebsiteDue,
  nextCollection,
  resolveWebsiteSchedule,
  type CollectionTimetable,
  type NextCollection,
  type ResolvedWebsiteSchedule,
} from "./seoScheduleService";
import { countingReads } from "./utils/countingReads";
import { isTrackedHold, pairedOwnedHold } from "./utils/websitePairing";
import { getNextWorkflowScheduleRunAt } from "./workflowScheduleService";
import { collectedThisMonth } from "./utils/collectionDay";
import { ukDay } from "./utils/calendarPeriods";

/**
 * Whether a website, or a whole company, is due a collection.
 *
 * One set of tests, asked in two places: each website's planning in a
 * collection (`seoCollection.websiteSteps`), and a Live Planner run before it
 * opens a company's collection at all (`seoAgentRuns.openCompanyCycle`). Kept
 * in one file so the two cannot drift apart: a company judged "nothing due"
 * here must be one whose planning would have planned nothing.
 */

/** The newest run's lines for a website read to see whether anything it asked came back. */
const LINES_READ_FOR_DUE = 50;

/**
 * When this company last collected this website: when its newest run to plan
 * it did, if anything that run asked came back or is still coming. Judged
 * from what was planned, a website whose whole collection failed — refused,
 * given up, or never sent — waited a whole period for the next (reliability
 * plan 3.6). A run whose every read request failed collected nothing.
 */
export async function lastCollectedAt(
  ctx: { db: QueryCtx["db"] },
  companyId: Id<"companies">,
  websiteId: Id<"websites">,
): Promise<number | undefined> {
  const recent = await ctx.db
    .query("seoCycleLines")
    .withIndex("by_company_website", (q) => q.eq("companyId", companyId).eq("websiteId", websiteId))
    .order("desc")
    .take(LINES_READ_FOR_DUE);
  const newest = recent[0];
  if (!newest) return undefined;
  for (const line of recent) {
    if (line.cycleId !== newest.cycleId) break;
    const pull = await ctx.db.get(line.pullId);
    if (pull && pull.status !== "FAILED") return newest.createdAt;
  }
  return undefined;
}

/**
 * The UK day a company's own website is next collected, as `isWebsiteDue` judges it: today while it's due and not yet
 * run, else its schedule's next day, never twice in a calendar month. Null while it isn't collected on a schedule. A
 * chart promising "it joins the next one on 2 January" reads it (Anthony, 6 December 2026: "fix and collect … across all
 * charts that mention tracked sites").
 */
export async function nextCollectionDay(ctx: { db: QueryCtx["db"] }, hold: Doc<"companyWebsites">, now: Date = new Date()): Promise<string | null> {
  const schedule = await companyCollectionSchedule(ctx, hold.companyId);
  const resolved = resolveWebsiteSchedule(schedule, hold, now);
  if (!resolved.active || !resolved.intervalStr) return null;
  const last = await lastCollectedAt(ctx, hold.companyId, hold.websiteId);
  if (isWebsiteDue(schedule, hold, last, now)) return ukDay(now.getTime());
  let at = getNextWorkflowScheduleRunAt({ intervalStr: resolved.intervalStr, now });
  // Once a calendar month: a day in a month already collected passes on to the next.
  for (let step = 0; at !== undefined && step < 3 && collectedThisMonth(last, new Date(at)); step += 1) {
    at = getNextWorkflowScheduleRunAt({ intervalStr: resolved.intervalStr, now: new Date(at + 1) });
  }
  return at === undefined ? null : ukDay(at);
}

/**
 * Whether this company collects this website on the website's own turn:
 * switched on, and not a tracked site reached through its pair. Its schedule
 * when it does.
 *
 * A tracked site paired with one of the company's own is reached as a target
 * of that site — which is what makes the two land on the same day — so
 * walking it on its own as well would plan it twice.
 *
 * A tracked site with no pair is collected on its own settings, like any
 * hold. It was skipped outright for a while, which meant a company could
 * choose to watch a site and have it never collected at all, with nothing on
 * screen to say so.
 */
export async function collectedOnItsOwn(
  ctx: MutationCtx,
  schedule: Doc<"schedules"> | null,
  companyWebsite: Doc<"companyWebsites">,
  now: Date,
): Promise<ResolvedWebsiteSchedule | null> {
  if (isTrackedHold(companyWebsite) && await pairedOwnedHold(ctx, companyWebsite)) return null;
  const resolved = resolveWebsiteSchedule(schedule, companyWebsite, now);
  return resolved.active ? resolved : null;
}

/** Whether a website's cadence says it is due, judged from when this company last collected it. */
export async function dueByCadence(
  ctx: MutationCtx,
  companyId: Id<"companies">,
  schedule: Doc<"schedules"> | null,
  companyWebsite: Doc<"companyWebsites">,
  now: Date,
): Promise<boolean> {
  const collectedAt = await lastCollectedAt(ctx, companyId, companyWebsite.websiteId);
  return collectedAt === undefined || isWebsiteDue(schedule, companyWebsite, collectedAt, now);
}

/** Websites, and reads, the due check below makes at most before it stops judging and says "due". */
const DUE_CHECK_HOLDS = 100;
const DUE_CHECK_READ_BUDGET = 2_000;

/**
 * Whether a Live Planner run has anything to collect for this company now: a
 * website it collects whose cadence says it is due — the same two tests each
 * website's own planning makes (`websiteSteps`).
 *
 * Asked before a collection is opened, so a company with nothing due gets no
 * collection at all. Without it every Planner run opened one for every
 * company collecting, due or not, and most came back empty.
 *
 * A company too large to judge inside what one check reads counts as due, and
 * its collection's own planning skips what is not: an empty collection at
 * worst, never a missed one.
 */
export async function companyHasWorkDue(
  txn: MutationCtx,
  companyId: Id<"companies">,
  now: Date,
): Promise<boolean> {
  const { ctx, reads } = countingReads(txn);
  const schedule = await companyCollectionSchedule(ctx, companyId);
  const holds = await ctx.db
    .query("companyWebsites")
    .withIndex("by_company", (q) => q.eq("companyId", companyId))
    .take(DUE_CHECK_HOLDS + 1);
  for (const hold of holds.slice(0, DUE_CHECK_HOLDS)) {
    if (reads() >= DUE_CHECK_READ_BUDGET) return true;
    if (!await collectedOnItsOwn(ctx, schedule, hold, now)) continue;
    if (await dueByCadence(ctx, companyId, schedule, hold, now)) return true;
  }
  return holds.length > DUE_CHECK_HOLDS;
}

/** A company's websites read for its next collection; past this many, the rest are left out of the soonest. */
const NEXT_HOLDS_READ = 50;

/**
 * A company's collection as the admin screens show it: its schedule, its
 * newest collection, and when its work is next sent (`nextCollection`): the
 * soonest of its websites', each on its own day
 * (monthly-collection-plan-2026-11-30.md). A website it reaches through its
 * pair is left out: it comes with that website.
 */
export async function companyCollectionState(
  ctx: { db: QueryCtx["db"] },
  companyId: Id<"companies">,
  timetable: CollectionTimetable,
  now: Date,
): Promise<{ schedule: Doc<"schedules"> | null; latest: Doc<"seoCollectionCycles"> | null; next: NextCollection }> {
  const schedule = await companyCollectionSchedule(ctx, companyId);
  const latest = await ctx.db
    .query("seoCollectionCycles")
    .withIndex("by_company_started", (q) => q.eq("companyId", companyId))
    .order("desc")
    .first();
  if (!schedule?.isActive) return { schedule, latest, next: { at: null, why: "OFF" } };

  const holds = await ctx.db
    .query("companyWebsites")
    .withIndex("by_company", (q) => q.eq("companyId", companyId))
    .take(NEXT_HOLDS_READ);
  let next: NextCollection = { at: null, why: "NOT_SCHEDULED" };
  for (const hold of holds) {
    if (isTrackedHold(hold) && await pairedOwnedHold(ctx, hold)) continue;
    const resolved = resolveWebsiteSchedule(schedule, hold, now);
    if (!resolved.active || !resolved.intervalStr) continue;
    const collectedAt = await lastCollectedAt(ctx, companyId, hold.websiteId);
    const its = nextCollection(timetable, { intervalStr: resolved.intervalStr, isActive: true }, collectedAt, now);
    if (its.at !== null && (next.at === null || its.at < next.at)) next = its;
  }
  return { schedule, latest, next };
}
