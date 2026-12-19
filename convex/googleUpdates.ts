import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { internalMutation } from "./_generated/server";
import { superAdminMutation, superAdminQuery, tenantQuery } from "./tenantFunctions";
import { appError } from "./utils/appError";
import { auditContentChange, checkedDay, checkedText, checkedUrl, dayStart } from "./utils/contentAdmin";
import { readerFields, removeTranslations, requestTranslation, sourceFields, translationProgress, translationProgressValidator } from "./contentTranslation";

/**
 * Google updates, entered by hand in Admin → Content (docs/plans/active/
 * knowledge-news-and-digest-plan.md, D6): written in English, translated by
 * the Translator, each shows in News at once — as an item kept in step with it
 * — and, from phase 10, as a marker on every Sites chart that runs over dates.
 */

/** Updates read at once: Google announces a handful a year. */
export const MAX_GOOGLE_UPDATES = 200;
const MAX_TITLE = 160;
const MAX_DESCRIPTION = 1_000;
const MAX_MEANING = 600;
/** How long an update may take when nobody said: Google's usual "up to two weeks" (R8). */
export const DEFAULT_EXPECTED_DAYS = 14;
/** The longest an update may be expected to take, in days. Google's longest have run about a month. */
const MAX_EXPECTED_DAYS = 60;
/** The Google updates beside News's lead story (R5). */
export const LATEST_UPDATES_SHOWN = 3;

/**
 * What a reader needs to draw an update's rollout: when it started, finished,
 * and should finish by. `comingIn` is not null while Google has only announced
 * it: the month it named, or "" for none. It has no rollout to draw then.
 */
export const updateFactsValidator = v.object({
  startedOn: v.string(),
  finishedOn: v.union(v.string(), v.null()),
  expectedDays: v.number(),
  comingIn: v.union(v.string(), v.null()),
});

export function updateFacts(row: Doc<"googleUpdates">) {
  return { startedOn: row.startedOn, finishedOn: row.finishedOn ?? null, expectedDays: row.expectedDays ?? DEFAULT_EXPECTED_DAYS, comingIn: row.comingIn ?? null };
}

/** Whether Google has only announced the update: its `startedOn` is the announcement's day, not a start. */
export const isComing = (row: { comingIn?: string }) => row.comingIn !== undefined;

const adminValidator = v.object({
  _id: v.id("googleUpdates"),
  titleEn: v.string(),
  descriptionEn: v.string(),
  startedOn: v.string(),
  finishedOn: v.union(v.string(), v.null()),
  expectedDays: v.number(),
  meaningEn: v.string(),
  url: v.string(),
  /** Not null while Google has only announced it: the month it named, or "" for none. */
  comingIn: v.union(v.string(), v.null()),
  updatedAt: v.number(),
  translations: translationProgressValidator,
});

/** An update as a reader sees it, in their language. */
const readerValidator = v.object({
  _id: v.id("googleUpdates"),
  title: v.string(),
  description: v.string(),
  startedOn: v.string(),
  finishedOn: v.union(v.string(), v.null()),
  url: v.string(),
});

const updateInput = {
  titleEn: v.string(),
  descriptionEn: v.string(),
  startedOn: v.string(),
  /** Empty while it is still rolling out. */
  finishedOn: v.string(),
  /** Up to how many days Google said it may take; 14 when left out (R8). */
  expectedDays: v.optional(v.number()),
  /** "What it means for you"; may be left empty. */
  meaningEn: v.optional(v.string()),
  url: v.string(),
};

type UpdateInput = {
  titleEn: string;
  descriptionEn: string;
  startedOn: string;
  finishedOn: string;
  expectedDays?: number;
  meaningEn?: string;
  url: string;
  /** Only from Google's own page (`fileFeedUpdate`): announced, not yet released. */
  comingIn?: string;
};

async function adminRow(ctx: QueryCtx, row: Doc<"googleUpdates">) {
  return {
    _id: row._id,
    titleEn: row.titleEn,
    descriptionEn: row.descriptionEn,
    startedOn: row.startedOn,
    finishedOn: row.finishedOn ?? null,
    expectedDays: row.expectedDays ?? DEFAULT_EXPECTED_DAYS,
    meaningEn: row.meaningEn ?? "",
    url: row.url,
    comingIn: row.comingIn ?? null,
    updatedAt: row.updatedAt,
    translations: await translationProgress(ctx, "googleUpdates", row._id, sourceFields("googleUpdates", row)),
  };
}

/**
 * An update in the reader's language: the Translator's words once ready, the
 * English until then. `meaning` is empty when none was written.
 */
export async function updateInLanguage(ctx: QueryCtx, row: Doc<"googleUpdates">, language: string) {
  const english = sourceFields("googleUpdates", row) ?? { title: row.titleEn, description: row.descriptionEn };
  const words = await readerFields(ctx, "googleUpdates", row._id, english, language);
  return { title: words.title, description: words.description, meaning: words.meaning ?? "" };
}

/** The update as it will be stored: a real start, a finish not before it, Google's own link. */
export function checkedUpdate(input: UpdateInput) {
  const startedOn = checkedDay(input.startedOn, "The day it started");
  const finishedOn = input.finishedOn.trim() ? checkedDay(input.finishedOn, "The day it finished") : undefined;
  if (finishedOn && finishedOn < startedOn) throw appError("INVALID_INPUT", "It cannot finish before it started.");
  const expectedDays = input.expectedDays ?? DEFAULT_EXPECTED_DAYS;
  if (!Number.isInteger(expectedDays) || expectedDays < 1 || expectedDays > MAX_EXPECTED_DAYS) {
    throw appError("INVALID_INPUT", `How long it may take is a whole number of days, from 1 to ${MAX_EXPECTED_DAYS}.`);
  }
  const meaningEn = checkedText(input.meaningEn ?? "", "What it means for you", MAX_MEANING, { optional: true });
  const comingIn = input.comingIn;
  if (comingIn !== undefined && comingIn !== "" && !/^\d{4}-(0[1-9]|1[0-2])$/.test(comingIn)) throw appError("INVALID_INPUT", "The month it is coming in is YYYY-MM.");
  if (comingIn !== undefined && finishedOn) throw appError("INVALID_INPUT", "An update that has not started cannot have finished.");
  return {
    titleEn: checkedText(input.titleEn, "A title", MAX_TITLE),
    descriptionEn: checkedText(input.descriptionEn, "A description", MAX_DESCRIPTION),
    startedOn,
    finishedOn,
    expectedDays,
    meaningEn: meaningEn || undefined,
    url: checkedUrl(input.url, "Google's link"),
    comingIn,
  };
}

/** Brings the update's News item in line with it: the description is the item's summary. */
async function syncNewsItem(ctx: MutationCtx, update: Doc<"googleUpdates">): Promise<void> {
  const fields = {
    kind: "GOOGLE_UPDATE" as const,
    googleUpdateId: update._id,
    sourceName: "Google",
    titleEn: update.titleEn,
    summaryEn: update.descriptionEn,
    meaningEn: update.meaningEn ?? "",
    url: update.url,
    publishedAt: dayStart(update.startedOn),
    externalKey: `google-update:${update._id}`,
  };
  const existing = await ctx.db
    .query("newsItems")
    .withIndex("by_google_update", (q) => q.eq("googleUpdateId", update._id))
    .first();
  if (existing) await ctx.db.patch(existing._id, fields);
  else await ctx.db.insert("newsItems", { ...fields, createdAt: Date.now() });
}

/** Every Google update, the latest to start first: Admin → Content → Google updates. */
export const listGoogleUpdates = superAdminQuery({
  args: {},
  returns: v.array(adminValidator),
  handler: async (ctx) => {
    const rows = await ctx.db.query("googleUpdates").withIndex("by_started").order("desc").take(MAX_GOOGLE_UPDATES);
    return await Promise.all(rows.map((row) => adminRow(ctx, row)));
  },
});

/** One update for its editing page; null when it has gone. */
export const getGoogleUpdate = superAdminQuery({
  args: { updateId: v.id("googleUpdates") },
  returns: v.union(v.null(), adminValidator),
  handler: async (ctx, args) => {
    const row = await ctx.db.get(args.updateId);
    return row ? await adminRow(ctx, row) : null;
  },
});

/** The released updates that started between two days, earliest first. */
async function updatesStarting(ctx: QueryCtx, days: { from?: string; to: string }): Promise<Doc<"googleUpdates">[]> {
  return await ctx.db
    .query("googleUpdates")
    .withIndex("by_started", (q) => q.gte("startedOn", days.from ?? "").lte("startedOn", days.to))
    .filter((q) => q.eq(q.field("comingIn"), undefined))
    .take(MAX_GOOGLE_UPDATES);
}

/** The released updates running on any day between two, earliest first: each chart's grey, and the change during it. */
export async function updatesRunning(ctx: QueryCtx, days: { from: string; to: string }): Promise<Doc<"googleUpdates">[]> {
  return (await updatesStarting(ctx, { to: days.to })).filter((row) => row.finishedOn === undefined || row.finishedOn >= days.from);
}

/**
 * The updates that started between two days, inclusive, earliest first, in the
 * reader's language: what a Sites chart over those dates marks (phase 10).
 * Every signed-in user's, as News is. One Google has only announced has not
 * started, so no chart marks it. With `running`, also those already running on
 * the first day, for a chart that draws how long each ran.
 */
export const listGoogleUpdatesBetween = tenantQuery({
  args: { from: v.string(), to: v.string(), language: v.string(), running: v.optional(v.boolean()) },
  returns: v.array(readerValidator),
  handler: async (ctx, args) => {
    const rows = args.running ? await updatesRunning(ctx, args) : await updatesStarting(ctx, args);
    return await Promise.all(rows.map(async (row) => {
      const { title, description } = await updateInLanguage(ctx, row, args.language);
      return { _id: row._id, title, description, startedOn: row.startedOn, finishedOn: row.finishedOn ?? null, url: row.url };
    }));
  },
});

/**
 * The latest updates to start, newest first, in the reader's language, each
 * with its rollout and the News item that opens it: beside News's lead story
 * (R5), where "All Google updates" leads to the rest.
 */
export const listLatestGoogleUpdates = tenantQuery({
  args: { language: v.string() },
  returns: v.array(v.object({ _id: v.id("googleUpdates"), title: v.string(), itemId: v.union(v.id("newsItems"), v.null()), ...updateFactsValidator.fields })),
  handler: async (ctx, args) => {
    const rows = await ctx.db.query("googleUpdates").withIndex("by_started").order("desc").take(LATEST_UPDATES_SHOWN);
    return await Promise.all(rows.map(async (row) => {
      const item = await ctx.db.query("newsItems").withIndex("by_google_update", (q) => q.eq("googleUpdateId", row._id)).first();
      const { title } = await updateInLanguage(ctx, row, args.language);
      return { _id: row._id, title, itemId: item?._id ?? null, ...updateFacts(row) };
    }));
  },
});

export const createGoogleUpdate = superAdminMutation({
  args: updateInput,
  returns: v.id("googleUpdates"),
  handler: async (ctx, args) => {
    const now = Date.now();
    const checked = checkedUpdate(args);
    const updateId = await ctx.db.insert("googleUpdates", { ...checked, createdAt: now, updatedAt: now });
    const update = await ctx.db.get(updateId);
    if (update) await syncNewsItem(ctx, update);
    await requestTranslation(ctx, "googleUpdates", updateId);
    await auditContentChange(ctx, "CREATE_GOOGLE_UPDATE", "googleUpdates", updateId, { title: checked.titleEn, startedOn: checked.startedOn });
    return updateId;
  },
});

export const updateGoogleUpdate = superAdminMutation({
  args: { updateId: v.id("googleUpdates"), ...updateInput },
  returns: v.null(),
  handler: async (ctx, { updateId, ...input }) => {
    const existing = await ctx.db.get(updateId);
    if (!existing) throw appError("NOT_FOUND", "That Google update is no longer here.");
    // Whether Google has released it is Google's to say (`fileFeedUpdate`): an edit by hand keeps it.
    const checked = checkedUpdate({ ...input, comingIn: existing.comingIn });
    // `replace` rather than `patch`, so clearing the finish day really clears it.
    await ctx.db.replace(updateId, { ...checked, createdAt: existing.createdAt, updatedAt: Date.now() });
    const update = await ctx.db.get(updateId);
    if (update) await syncNewsItem(ctx, update);
    await requestTranslation(ctx, "googleUpdates", updateId);
    await auditContentChange(ctx, "UPDATE_GOOGLE_UPDATE", "googleUpdates", updateId, { title: checked.titleEn, startedOn: checked.startedOn });
    return null;
  },
});

export const deleteGoogleUpdate = superAdminMutation({
  args: { updateId: v.id("googleUpdates") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const existing = await ctx.db.get(args.updateId);
    if (!existing) return null;
    await removeNewsItem(ctx, args.updateId);
    await removeTranslations(ctx, "googleUpdates", args.updateId);
    await ctx.db.delete(args.updateId);
    await auditContentChange(ctx, "DELETE_GOOGLE_UPDATE", "googleUpdates", args.updateId, { title: existing.titleEn });
    return null;
  },
});

async function removeNewsItem(ctx: MutationCtx, updateId: Id<"googleUpdates">): Promise<void> {
  const items = await ctx.db
    .query("newsItems")
    .withIndex("by_google_update", (q) => q.eq("googleUpdateId", updateId))
    .take(10);
  for (const item of items) await ctx.db.delete(item._id);
}

/**
 * One of Google's ranking updates from its Search Status page, filed as an
 * update entered by hand would be (search-console-volatility-plan.md, V14;
 * `googleUpdatesFeed.ts`): found by its link, added when new, brought up to
 * date when Google says more (it finished), left alone when nothing changed.
 * One Google only announced is found by its link alone, as its start moves to
 * the day Google releases it. One filed on the day Google posted about it is
 * moved to the day Google's words say it came out (`postedOn`), never one
 * whose start a person has changed. Its News item kept in step, its words sent to
 * the Translator.
 */
export const fileFeedUpdate = internalMutation({
  args: { ...updateInput, comingIn: v.optional(v.string()), postedOn: v.optional(v.string()) },
  returns: v.union(v.literal("ADDED"), v.literal("CHANGED"), v.literal("SAME")),
  handler: async (ctx, args) => {
    const checked = checkedUpdate(args);
    const held = await heldFeedUpdate(ctx, checked.url, [checked.startedOn, ...(args.postedOn ? [args.postedOn] : [])]);
    const now = Date.now();
    if (!held) {
      const updateId = await ctx.db.insert("googleUpdates", { ...checked, createdAt: now, updatedAt: now });
      const update = await ctx.db.get(updateId);
      if (update) await syncNewsItem(ctx, update);
      await requestTranslation(ctx, "googleUpdates", updateId);
      return "ADDED";
    }
    // What a person wrote stays theirs: only Google's own facts are brought up to date — its finish, its title, its words,
    // and, for one it had only announced, whether it is out and the day it started.
    const facts = {
      titleEn: checked.titleEn,
      descriptionEn: checked.descriptionEn,
      finishedOn: checked.finishedOn,
      expectedDays: checked.expectedDays,
      comingIn: checked.comingIn,
      startedOn: isComing(held) || held.startedOn === args.postedOn ? checked.startedOn : held.startedOn,
    };
    const same = held.titleEn === facts.titleEn && held.descriptionEn === facts.descriptionEn && (held.finishedOn ?? undefined) === facts.finishedOn
      && (held.expectedDays ?? DEFAULT_EXPECTED_DAYS) === facts.expectedDays && held.comingIn === facts.comingIn && held.startedOn === facts.startedOn;
    if (same) return "SAME";
    const { _id: _held, _creationTime: _made, ...kept } = held;
    // `replace`, so a release clears `comingIn` rather than leaving it.
    await ctx.db.replace(held._id, { ...kept, ...facts, updatedAt: now });
    const update = await ctx.db.get(held._id);
    if (update) await syncNewsItem(ctx, update);
    if (held.titleEn !== facts.titleEn || held.descriptionEn !== facts.descriptionEn) await requestTranslation(ctx, "googleUpdates", held._id);
    return "CHANGED";
  },
});

/** The update Google's page filed before at this link: on the same start, on the day Google posted about it, or one still only announced, whose start moves when it is released. */
async function heldFeedUpdate(ctx: MutationCtx, url: string, startDays: string[]): Promise<Doc<"googleUpdates"> | null> {
  for (const day of startDays) {
    const sameDay = await ctx.db.query("googleUpdates").withIndex("by_started", (q) => q.eq("startedOn", day)).take(MAX_GOOGLE_UPDATES);
    const found = sameDay.find((row) => row.url === url);
    if (found) return found;
  }
  const coming = await ctx.db.query("googleUpdates").filter((q) => q.neq(q.field("comingIn"), undefined)).take(MAX_GOOGLE_UPDATES);
  return coming.find((row) => row.url === url) ?? null;
}
