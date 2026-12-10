import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalMutation, internalQuery, type ActionCtx, type MutationCtx, type QueryCtx } from "./_generated/server";
import { KEYWORD_LIST_OPERATION_ID } from "./dataForSeoKeywordListOperations";
import { claimSchedule, holdPagesKey, outOfDate, requestSiteRebuild, siteRebuildKey } from "./siteRankings";
import { KEYWORD_COPY_FIELDS, keywordsCopyKey } from "./utils/keywordCopyLayout";
import { utf8Length } from "./seoPullAnswers";
import { stableStringify } from "./utils/lang";
import { decodeCopyRows, encodeCopyRows } from "./utils/copyColumns";

/**
 * Compact copies of the big Sites lists (docs/plans/active/
 * sites-table-pages-plan.md §5.2).
 *
 * A big list — every keyword a site ranks for, every link to it, its content
 * gap — can run to tens of thousands of rows, too many to read on every page
 * of a table, so until now the tables walked Convex's cursor pages and never
 * knew their total. A copy holds every row of the list with only what the
 * list is searched, filtered and sorted by, packed into a few records, so one
 * request reads the whole list, counts what matches and cuts out any page.
 *
 * **Written beside, switched in one step.** A new copy's parts are written
 * under a new build id, then the header is pointed at them in one mutation,
 * and only then are the old parts removed. A reader sees the old copy or the
 * new one, never half of either.
 *
 * **Rebuilt when its rows change, and checked.** Each list asks for its copy
 * to be rebuilt where its rows are written (the site rebuild after a filing,
 * a judged intent, a filed page of links, a rebuilt gap), through the same
 * ask-once-run-shortly requests the site rebuild uses, one build of a list at
 * a time. A nightly refresh rebuilds any copy out of date with its data —
 * changed after its last rebuild began, or that rebuild failed
 * (`refreshListCopies`) — so a missed request cannot leave a list stale for
 * long, and a copy missing or in an older layout is built the first time a
 * table asks for it.
 */

export type CopyKind = "keywords" | "pages" | "links" | "gap";

/**
 * Every kind of copy these tables hold: the Sites lists', and Your pages'.
 * Search Console's old kind (`gsc`) went on 2026-10-07, none being left
 * (keep-less-history-plan.md, 5.8): its lists are its ready-made periods.
 *
 * `yourPages` is a company's every page once, per hold (`holdPages.ts`, Your
 * pages in Sites): built by that rebuild, not by `buildListCopy`, so the
 * nightly refresh asks that rebuild for it.
 */
export type AnyCopyKind = CopyKind | "yourPages";

/** A part's budget, in bytes of JSON: under a document's 1 MiB with room to spare. */
const PART_BYTES = 700_000;

/** How long after a request its build runs: long enough for a burst of writes to ask once. */
const COPY_DELAY_MS = 20_000;

/** Parts removed per mutation: each can be most of a megabyte. */
export const PARTS_DROPPED_PER_STEP = 4;

export { keywordsCopyKey };
export const pagesCopyKey = keywordsCopyKey;
export const linksCopyKey = (websiteId: Id<"websites">) => `${websiteId}`;
export const gapCopyKey = (holdId: Id<"companyWebsites">) => `${holdId}`;

/** The request key a copy's build runs under. */
export const copyRequestKey = (kind: CopyKind, key: string) => `copy:${kind}:${key}`;

/** A copy as a reader gets it: the rows as tuples in `fields` order. */
export type ListCopy = {
  fields: string[];
  rows: unknown[][];
  cut: number | null;
  meta: Record<string, string | number | null>;
  builtAt: number;
  /** Whether every row is here: false when only the first parts were asked for and there are more. */
  whole: boolean;
};

/** What a copy kept with its most searched rows first says in its `meta.order`. */
export const MOST_SEARCHED_FIRST = "volume";

/**
 * Parts of other websites' lists one read may take in all: a part is up to 700,000 bytes, about 550,000 as it's kept,
 * and a query may read 16 MiB. Tracked websites keep up to 10,000 keywords each (2026-12-10), so 25 of them read whole
 * would be 32 MB.
 */
const OTHER_LISTS_PARTS = 22;

/** The parts each of so many websites' lists may have of one read; 0 when there are too many websites for even one each. */
export const partsEach = (websites: number): number => Math.floor(OTHER_LISTS_PARTS / Math.max(1, websites));

/**
 * The copy of one list, or null when there is none yet — or one written in a
 * layout this code does not read, which is as good as none: `fields` is the
 * layout the reader expects, so a copy from before a column was added is
 * rebuilt rather than misread. `most` reads only its first parts, the most
 * searched rows, from a copy kept in that order.
 */
export async function readListCopy(ctx: { db: QueryCtx["db"] }, kind: AnyCopyKind, key: string, fields: readonly string[], most?: number): Promise<ListCopy | null> {
  const header = await ctx.db
    .query("siteListCopies")
    .withIndex("by_kind_key", (q) => q.eq("kind", kind).eq("key", key))
    .unique();
  if (!header || header.fields.join("\u0000") !== fields.join("\u0000")) return null;
  const wanted = most !== undefined && header.meta.order === MOST_SEARCHED_FIRST ? Math.min(Math.max(1, most), header.parts) : header.parts;
  const parts = await ctx.db
    .query("siteListCopyParts")
    .withIndex("by_build", (q) => q.eq("kind", kind).eq("key", key).eq("buildId", header.buildId))
    .take(wanted);
  const rows = parts.flatMap((part) => decodeCopyRows(part.data));
  const whole = wanted === header.parts;
  if (parts.length !== wanted || (whole && rows.length !== header.rows)) return null;
  return { fields: header.fields, rows, cut: header.cut, meta: header.meta, builtAt: header.builtAt, whole };
}

/**
 * Split rows into parts under the part budget, as rows of JSON would measure
 * them, and keep each as columns (`utils/copyColumns.ts`) — smaller still, so
 * inside its budget. Rows not all as long as the copy's fields stay rows.
 */
function partsOf(rows: readonly unknown[][], width: number): string[] {
  const chunks: unknown[][][] = [];
  let current: unknown[][] = [];
  let bytes = 2;
  for (const row of rows) {
    const size = utf8Length(JSON.stringify(row)) + 1;
    if (current.length > 0 && bytes + size > PART_BYTES) {
      chunks.push(current);
      current = [];
      bytes = 2;
    }
    current.push(row);
    bytes += size;
  }
  chunks.push(current);
  return chunks.map((chunk) => (chunk.every((row) => row.length === width) ? encodeCopyRows(chunk, width) : JSON.stringify(chunk)));
}

/** A copy's fingerprint: its layout, cut, facts and every part, hashed (SHA-256). */
async function copyHash(fields: readonly string[], cut: number | null, meta: Record<string, string | number | null>, parts: readonly string[]): Promise<string> {
  const text = [JSON.stringify(fields), JSON.stringify(cut), stableStringify(meta), ...parts].join("\u0000");
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** The fingerprint of the copy a list holds now, or null for none or one written before copies kept one. */
export const heldCopyHash = internalQuery({
  args: { kind: v.string(), key: v.string() },
  returns: v.union(v.string(), v.null()),
  handler: async (ctx, args) => {
    const header = await ctx.db
      .query("siteListCopies")
      .withIndex("by_kind_key", (q) => q.eq("kind", args.kind).eq("key", args.key))
      .unique();
    return header?.hash ?? null;
  },
});

/**
 * Write a list's copy beside its last one, then switch to it and drop the
 * last one — unless the list is as its copy holds it already, when nothing is
 * written: an open table reading the copy is not woken to read it again
 * (docs/plans/active/dataforseo-cost-plan.md, A3).
 */
export async function writeListCopy(
  ctx: ActionCtx,
  copy: { kind: AnyCopyKind; key: string; fields: readonly string[]; rows: readonly unknown[][]; cut?: number | null; meta?: Record<string, string | number | null> },
): Promise<void> {
  const parts = partsOf(copy.rows, copy.fields.length);
  const hash = await copyHash(copy.fields, copy.cut ?? null, copy.meta ?? {}, parts);
  if ((await ctx.runQuery(internal.siteListCopies.heldCopyHash, { kind: copy.kind, key: copy.key })) === hash) return;
  const buildId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  for (const [part, data] of parts.entries()) {
    await ctx.runMutation(internal.siteListCopies.writeCopyPart, { kind: copy.kind, key: copy.key, buildId, part, data });
  }
  await ctx.runMutation(internal.siteListCopies.switchCopy, {
    kind: copy.kind,
    key: copy.key,
    buildId,
    fields: [...copy.fields],
    rows: copy.rows.length,
    parts: parts.length,
    cut: copy.cut ?? null,
    meta: copy.meta ?? {},
    hash,
  });
  for (;;) {
    const left: number = await ctx.runMutation(internal.siteListCopies.dropOldParts, { kind: copy.kind, key: copy.key, keepBuildId: buildId });
    if (left === 0) return;
  }
}

/** The Sites lists' kinds: what the Sites builders and requests deal in. */
const siteKindValidator = v.union(v.literal("keywords"), v.literal("pages"), v.literal("links"), v.literal("gap"));

/** Every kind a copy is written under: the Sites lists', and Your pages'. */
const kindValidator = v.union(v.literal("keywords"), v.literal("pages"), v.literal("links"), v.literal("gap"), v.literal("yourPages"));

export const writeCopyPart = internalMutation({
  args: { kind: kindValidator, key: v.string(), buildId: v.string(), part: v.number(), data: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    await ctx.db.insert("siteListCopyParts", args);
    return null;
  },
});

/** Point the list at its new copy, in one step. */
export const switchCopy = internalMutation({
  args: {
    kind: kindValidator,
    key: v.string(),
    buildId: v.string(),
    fields: v.array(v.string()),
    rows: v.number(),
    parts: v.number(),
    cut: v.union(v.number(), v.null()),
    meta: v.record(v.string(), v.union(v.string(), v.number(), v.null())),
    hash: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const header = await ctx.db
      .query("siteListCopies")
      .withIndex("by_kind_key", (q) => q.eq("kind", args.kind).eq("key", args.key))
      .unique();
    const fields = { ...args, builtAt: Date.now() };
    if (header) await ctx.db.replace(header._id, fields);
    else await ctx.db.insert("siteListCopies", fields);
    return null;
  },
});

/**
 * Remove parts no longer pointed at — the last copy's, or those of a build
 * that died before it switched — a few at a time; answers how many it removed.
 *
 * Every part but the kept build's is stale: builds of one list never overlap
 * (`beginRebuild` gives each its turn), so no other build can be mid-write.
 * They are looked for on both sides of the kept id in the index rather than
 * trusting ids to sort by time, which two builds in one millisecond break.
 */
export const dropOldParts = internalMutation({
  args: { kind: kindValidator, key: v.string(), keepBuildId: v.string() },
  returns: v.number(),
  handler: async (ctx, args) => {
    const before = await ctx.db
      .query("siteListCopyParts")
      .withIndex("by_build", (q) => q.eq("kind", args.kind).eq("key", args.key).lt("buildId", args.keepBuildId))
      .take(PARTS_DROPPED_PER_STEP);
    const parts = before.length > 0
      ? before
      : await ctx.db
        .query("siteListCopyParts")
        .withIndex("by_build", (q) => q.eq("kind", args.kind).eq("key", args.key).gt("buildId", args.keepBuildId))
        .take(PARTS_DROPPED_PER_STEP);
    for (const part of parts) await ctx.db.delete(part._id);
    return parts.length;
  },
});

/**
 * Ask for a list's copy to be rebuilt, once, shortly. The keyword copy is
 * built by the site rebuild, which reads every keyword already, so asking for
 * it asks for that.
 */
export async function requestListCopy(ctx: MutationCtx, kind: CopyKind, key: string): Promise<void> {
  if (kind === "keywords") {
    const [websiteId, place] = key.split(":");
    await requestSiteRebuild(ctx, websiteId as Id<"websites">, Number(place));
    return;
  }
  if (!(await claimSchedule(ctx, copyRequestKey(kind, key)))) return;
  await ctx.scheduler.runAfter(COPY_DELAY_MS, internal.siteListCopyBuilders.buildListCopy, { kind, key });
}

/**
 * Ask for several copies at once, from code that writes their rows but sits
 * below this module — a judged intent (`patchKeywordIntent`) schedules this
 * rather than importing it.
 */
export const requestCopies = internalMutation({
  args: { requests: v.array(v.object({ kind: siteKindValidator, key: v.string() })) },
  returns: v.null(),
  handler: async (ctx, args) => {
    for (const request of args.requests) await requestListCopy(ctx, request.kind, request.key);
    return null;
  },
});

/**
 * A list page still out after this long is stuck, and no longer holds its
 * list back (`siteSummaries.latestKeywordCheck`) — the one thing in a list's
 * copy the calendar alone changes, so the nightly refresh looks for it
 * (`listPagesSettledSince`).
 */
export const LIST_PAGE_STUCK_MS = 14 * 24 * 60 * 60 * 1000;

/** A site's list pages read to find one that settled since its rebuild: a list is up to ten pages a day, from each place. */
const LIST_PULLS_SETTLED_READ = 100;

/**
 * Whether a keyword-list page of the site that was out when a rebuild began
 * (`since`) has stopped being out with no filing to ask for a rebuild: it
 * ended after `since` — failed, most often — or has been out past
 * `LIST_PAGE_STUCK_MS` since then. Either moves the site's latest keyword
 * check (`latestKeywordCheck`), and so its keyword copy, while nothing about
 * its keywords is written; a page gone stuck does it with the calendar
 * alone. The nightly refresh rebuilds such a site (dataforseo-cost-plan.md, A1).
 */
export async function listPagesSettledSince(
  ctx: { db: QueryCtx["db"] },
  websiteId: Id<"websites">,
  since: number,
  now: number,
): Promise<boolean> {
  // Only a page sent before the rebuild began, and not stuck by then, was out for it.
  const pulls = await ctx.db
    .query("seoDataPulls")
    .withIndex("by_website_operation_submitted", (q) => q.eq("websiteId", websiteId).eq("operationId", KEYWORD_LIST_OPERATION_ID)
      .gt("submittedAt", since - LIST_PAGE_STUCK_MS).lte("submittedAt", since))
    .order("desc")
    .take(LIST_PULLS_SETTLED_READ);
  return pulls.some((pull) => (pull.status === "READY" || pull.status === "FAILED"
    ? pull.completedAt !== undefined && pull.completedAt > since
    : now - pull.submittedAt > LIST_PAGE_STUCK_MS));
}

/** The request row a rebuild key keeps: when its data last changed, and when its last finished rebuild began. */
async function requestRow(ctx: MutationCtx, key: string) {
  return await ctx.db
    .query("siteSummaryRequests")
    .withIndex("by_key", (q) => q.eq("key", key))
    .unique();
}

/**
 * The nightly refresh (03:30): every copy out of date with its data is asked
 * for again — its data changed after its last rebuild began, or that rebuild
 * failed, or none ever finished — so a request that was missed, or a build
 * that failed, is put right by the next night. A copy whose data has not
 * changed is left alone: until 2026-10-05 every copy was rebuilt every
 * second night whatever (docs/plans/active/dataforseo-cost-plan.md, A1).
 *
 * Each copy is judged by the rebuild that writes it: a site's keywords by its
 * site rebuild, which also writes its pages, sections, day figures and gaps;
 * a content gap by its gap rebuild, then its copy's own build; Your pages by
 * its hold's rebuild. The one value the calendar alone changes is a site's
 * latest keyword check, when a list page stays out past a fortnight — or ends
 * with no filing to ask — so a site with such a page is rebuilt too
 * (`listPagesSettledSince`). Nothing else a copy holds — no "new this week",
 * no age from today — moves without its rows being written.
 */
export const refreshListCopies = internalMutation({
  args: { cursor: v.union(v.string(), v.null()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const page = await ctx.db.query("siteListCopies").paginate({ cursor: args.cursor, numItems: 50 });
    const now = Date.now();
    for (const copy of page.page) {
      if (copy.kind === "yourPages") {
        // A hold's every page once: asked of its own rebuild.
        const holdId = ctx.db.normalizeId("companyWebsites", copy.key);
        if (holdId && outOfDate(await requestRow(ctx, holdPagesKey(holdId)))) {
          await ctx.scheduler.runAfter(0, internal.holdPages.requestRebuild, { holdId });
        }
        continue;
      }
      if (copy.kind === "keywords") {
        const [id, place] = copy.key.split(":");
        const websiteId = ctx.db.normalizeId("websites", id);
        if (!websiteId) continue;
        const site = await requestRow(ctx, siteRebuildKey(websiteId, Number(place)));
        // A copy in an older layout is as good as none to its readers: built again that night.
        const oldLayout = copy.fields.join("\u0000") !== KEYWORD_COPY_FIELDS.join("\u0000");
        if (oldLayout || outOfDate(site) || await listPagesSettledSince(ctx, websiteId, site!.builtFrom!, now)) {
          await requestSiteRebuild(ctx, websiteId, Number(place));
        }
        continue;
      }
      // Content gap is worked out when read (`siteContentGap.ts`): an old gap
      // copy is cleared by `2026-10-06-drop-stored-gaps`, never rebuilt.
      if (copy.kind === "gap") continue;
      if (outOfDate(await requestRow(ctx, copyRequestKey(copy.kind as CopyKind, copy.key)))) {
        await requestListCopy(ctx, copy.kind as CopyKind, copy.key);
      }
    }
    if (!page.isDone) await ctx.scheduler.runAfter(0, internal.siteListCopies.refreshListCopies, { cursor: page.continueCursor });
    return null;
  },
});

/**
 * Every copy asked to be built again, once, when how copies are kept changed
 * (`2026-10-08-copies-as-columns`, `utils/copyColumns.ts`): a copy kept as
 * rows reads as it did, but only a build keeps it as columns. Through the
 * same requests the nightly refresh makes; a build changes nothing on screen.
 */
export async function rebuildEveryCopy(ctx: MutationCtx, cursor: string | null, batchSize: number) {
  const page = await ctx.db.query("siteListCopies").paginate({ cursor, numItems: Math.min(batchSize, 50) });
  let updated = 0;
  for (const copy of page.page) {
    if (copy.kind === "gap") continue;
    if (copy.kind === "yourPages") {
      const holdId = ctx.db.normalizeId("companyWebsites", copy.key);
      if (holdId) await ctx.scheduler.runAfter(0, internal.holdPages.requestRebuild, { holdId });
    } else if (copy.kind === "keywords") {
      const [id, place] = copy.key.split(":");
      const websiteId = ctx.db.normalizeId("websites", id);
      if (!websiteId) continue;
      await requestSiteRebuild(ctx, websiteId, Number(place));
    } else {
      await requestListCopy(ctx, copy.kind as CopyKind, copy.key);
    }
    updated += 1;
  }
  return { cursor: page.isDone ? null : page.continueCursor, isDone: page.isDone, processed: page.page.length, updated };
}

/**
 * Remove the copies whose key begins with this — a website's, or a hold's,
 * being deleted (`websitePurge.ts`): the headers first, so no table reads a
 * copy half gone, then the parts a few at a time. Answers whether any remain,
 * for the purge to come back for them.
 */
export async function dropCopies(ctx: MutationCtx, kind: AnyCopyKind, keyPrefix: string): Promise<boolean> {
  const end = `${keyPrefix}￿`;
  const headers = await ctx.db
    .query("siteListCopies")
    .withIndex("by_kind_key", (q) => q.eq("kind", kind).gte("key", keyPrefix).lt("key", end))
    .take(20);
  for (const header of headers) await ctx.db.delete(header._id);
  const parts = await ctx.db
    .query("siteListCopyParts")
    .withIndex("by_build", (q) => q.eq("kind", kind).gte("key", keyPrefix).lt("key", end))
    .take(PARTS_DROPPED_PER_STEP);
  for (const part of parts) await ctx.db.delete(part._id);
  return headers.length === 20 || parts.length === PARTS_DROPPED_PER_STEP;
}

/**
 * Whether a copy's list still has an owner: its website, or for a content gap
 * its company's hold. A build asked for before a website was deleted can run
 * after it; finding nobody, it removes the copy rather than writing one.
 */
export const copyOwnerExists = internalQuery({
  args: { kind: siteKindValidator, key: v.string() },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const id = args.key.split(":")[0];
    if (args.kind === "gap") {
      const holdId = ctx.db.normalizeId("companyWebsites", id);
      return Boolean(holdId && (await ctx.db.get(holdId)));
    }
    const websiteId = ctx.db.normalizeId("websites", id);
    return Boolean(websiteId && (await ctx.db.get(websiteId)));
  },
});

/** One step of removing a list's copy whose owner is gone: answers whether more remains. */
export const dropCopyStep = internalMutation({
  args: { kind: siteKindValidator, key: v.string() },
  returns: v.boolean(),
  handler: async (ctx, args) => await dropCopies(ctx, args.kind, args.key),
});

/** Remove a list's copy whose owner is gone, a step at a time. */
export async function dropCopyOf(ctx: ActionCtx, kind: CopyKind, key: string): Promise<void> {
  while (await ctx.runMutation(internal.siteListCopies.dropCopyStep, { kind, key })) {
    // Each step removes a few parts; the next takes the rest.
  }
}
