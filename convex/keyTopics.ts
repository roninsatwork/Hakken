import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, internalQuery, type MutationCtx, type QueryCtx } from "./_generated/server";
import { ensureAutoSetup, findAutoSetup, addedSetupReadiness } from "./autoSetupStart";
import { chargeCreditsNow, creditBalance, ensurePlanBatch, readCreditPrice } from "./creditLedger";
import { creditsForUnits } from "./creditKinds";
import { holdProfileOf } from "./holdProfiles";
import { foundTopicValidator, sellingKindValidator } from "./keyTopicsSchema";
import { closeRoleRun } from "./roleRuns";
import { requireMySite } from "./siteAccess";
import { lastMapBuild, startMap } from "./topicalMaps";
import { moduleMutation, moduleQuery, type TenantMutationCtx, type TenantQueryCtx } from "./tenantFunctions";
import { insightsOn } from "./topicResults";
import { appError } from "./utils/appError";
import { MENU_FEATURES } from "./utils/coreModules";
import { bothCover, COVERS_LENGTH, MOST_KEY_TOPICS, sameName, tidyCovers, tidyName, TOPIC_NAME_LENGTH } from "./utils/keyTopics";
import { isTrackedHold } from "./utils/websitePairing";

/**
 * Settings → Your websites → a website → Key topics (Anthony, 10 December 2026: "Yes, build it"; the approved screens are
 * `docs/plans/assets/key-topics/`): the topics a website's owner wants people to find it for, which Topical Authority
 * sorts its keywords into.
 *
 * They come three ways. Hakken reads them from the website's own service and product pages (`keyTopicsRun.ts`), when the
 * website is added, when a person presses Add topics from your website and when the monthly topics are made for a
 * website with none. A person types one. Or a person changes or joins what's there. Everyone in the company sees them
 * and only its admin changes them, as the rest of Your websites.
 *
 * A change sorts the saved keywords again a few minutes after the last one (`topicKeySort.ts`), so nobody waits a month
 * or presses anything to see it.
 *
 * Only Insights uses them, so they close with it (docs/plans/active/key-topics-hidden-without-insights-plan-2026-12-19.md):
 * while it's switched off for a company the page is hidden, these functions refuse, and nothing is sorted or looked for.
 * What was saved is kept for when it's back on.
 */

type Reader = { db: QueryCtx["db"] };
type HoldId = Id<"companyWebsites">;
type TopicRow = Doc<"keyTopics">;
const FROM = "SETTINGS";

/** A reading still going after this has died: it's one page read and one answer, and takes under a minute. */
export const READ_STALLED_MS = 4 * 60 * 1000;
/** How long after the last change the keywords are sorted again, so a person changing several is sorted once. */
export const SORT_AFTER_MS = 3 * 60 * 1000;

/** A website's key topics, by name. */
export async function keyTopicsOf(ctx: Reader, companyWebsiteId: HoldId): Promise<TopicRow[]> {
  const rows = await ctx.db.query("keyTopics").withIndex("by_hold", (q) => q.eq("companyWebsiteId", companyWebsiteId)).take(MOST_KEY_TOPICS);
  return rows.sort((a, b) => a.name.localeCompare(b.name));
}

async function ownSite(ctx: TenantQueryCtx | TenantMutationCtx, siteId: HoldId) {
  const site = await requireMySite(ctx, siteId);
  if (isTrackedHold(site.hold)) throw appError("NOT_FOUND", "That website isn't one your company owns.");
  return site;
}

async function readOf(ctx: Reader, siteId: HoldId, kind: "FIND" | "SUGGEST") {
  return await ctx.db.query("keyTopicReads").withIndex("by_hold_kind", (q) => q.eq("companyWebsiteId", siteId).eq("kind", kind)).first();
}

const topicValidator = v.object({ _id: v.id("keyTopics"), name: v.string(), covers: v.string() });
const shown = (row: TopicRow) => ({ _id: row._id, name: row.name, covers: row.covers });

/** The Key topics page: the website's topics, and whether every one of them is still as Hakken read it. */
export const myKeyTopics = moduleQuery({
  module: MENU_FEATURES.insights,
  args: { siteId: v.id("companyWebsites") },
  returns: v.object({ topics: v.array(topicValidator), limit: v.number(), allFromWebsite: v.boolean(), /** What a press of either AI button uses. */ credits: v.number() }),
  handler: async (ctx, args) => {
    const site = await ownSite(ctx, args.siteId);
    const topics = await keyTopicsOf(ctx, site.hold._id);
    return { topics: topics.map(shown), limit: MOST_KEY_TOPICS, allFromWebsite: topics.length > 0 && topics.every((topic) => topic.from === "WEBSITE"), credits: creditsForUnits(await readCreditPrice(ctx, "keyTopics"), 1) };
  },
});

/** The last reading of the website for topics, or null where nobody has pressed for one. */
export const myFoundTopics = moduleQuery({
  module: MENU_FEATURES.insights,
  args: { siteId: v.id("companyWebsites") },
  returns: v.union(v.null(), v.object({ press: v.number(), status: v.union(v.literal("READING"), v.literal("DONE"), v.literal("FAILED")), sells: sellingKindValidator, hasTopics: v.boolean(), topics: v.array(foundTopicValidator) })),
  handler: async (ctx, args) => {
    const site = await ownSite(ctx, args.siteId);
    const read = await readOf(ctx, site.hold._id, "FIND");
    if (!read) return null;
    // A topic added since it was read, or joined to one that's there, isn't offered.
    const held = await keyTopicsOf(ctx, site.hold._id);
    const taken = held.flatMap((topic) => [topic.name, ...(topic.joined ?? [])]);
    return { press: read.press, status: read.status, sells: read.sells ?? "SERVICE", hasTopics: held.length > 0, topics: (read.topics ?? []).filter((topic) => !taken.some((name) => sameName(name, topic.name))) };
  },
});

/** What Suggest what it covers found, for the press that asked. */
export const mySuggestion = moduleQuery({
  module: MENU_FEATURES.insights,
  args: { siteId: v.id("companyWebsites"), press: v.number() },
  returns: v.union(v.null(), v.object({ status: v.union(v.literal("READING"), v.literal("DONE"), v.literal("FAILED")), name: v.string(), covers: v.string() })),
  handler: async (ctx, args) => {
    const site = await ownSite(ctx, args.siteId);
    const read = await readOf(ctx, site.hold._id, "SUGGEST");
    return read && read.press === args.press ? { status: read.status, name: read.name ?? "", covers: read.covers ?? "" } : null;
  },
});

// ── Saving ─────────────────────────────────────────────────────────────────

async function audit(ctx: TenantMutationCtx, hold: Doc<"companyWebsites">, actionType: string, metadata: Record<string, unknown>) {
  await ctx.db.insert("auditLogs", { actorId: ctx.userId, actionType, entityId: hold._id, entityType: "companyWebsites", companyId: hold.companyId, metadata: JSON.stringify({ ...metadata, from: FROM }), timestamp: Date.now() });
}

/** The saved keywords sorted again once the changes stop: each change puts it back, and only the last one runs it. */
async function sortSoon(ctx: MutationCtx, siteId: HoldId, now: number) {
  await ctx.db.patch(siteId, { keyTopicsChangedAt: now });
  await ctx.scheduler.runAfter(SORT_AFTER_MS, internal.keyTopics.sortIfSettled, { companyWebsiteId: siteId, changedAt: now });
}

function readTopic(name: string, covers: string) {
  const topic = { name: tidyName(name), covers: tidyCovers(covers) };
  if (!topic.name) throw appError("INVALID_INPUT", "Type a name for the topic.");
  if (name.trim().length > TOPIC_NAME_LENGTH) throw appError("INVALID_INPUT", `Keep the name to ${TOPIC_NAME_LENGTH} letters or fewer.`);
  if (covers.trim().length > COVERS_LENGTH) throw appError("INVALID_INPUT", `Keep what it covers to ${COVERS_LENGTH} letters or fewer.`);
  return topic;
}

const roomFor = (held: readonly TopicRow[], more: number) => {
  if (held.length + more > MOST_KEY_TOPICS) throw appError("CONFLICT", `A website can have up to ${MOST_KEY_TOPICS} topics. Remove or join one first.`);
};

/** Topics saved for a website that aren't there yet, by name. How many were new. */
async function insertTopics(ctx: MutationCtx, hold: Doc<"companyWebsites">, topics: readonly { name: string; covers: string }[], from: "WEBSITE" | "PERSON", now: number): Promise<number> {
  const held = await keyTopicsOf(ctx, hold._id);
  const names = held.map((topic) => topic.name);
  let added = 0;
  for (const topic of topics) {
    if (names.some((name) => sameName(name, topic.name))) continue;
    if (names.length >= MOST_KEY_TOPICS) break;
    names.push(topic.name);
    await ctx.db.insert("keyTopics", { companyId: hold.companyId, companyWebsiteId: hold._id, name: topic.name, covers: topic.covers, from, updatedAt: now });
    added += 1;
  }
  return added;
}

export const addKeyTopic = moduleMutation({
  module: MENU_FEATURES.insights,
  guard: "admin",
  args: { siteId: v.id("companyWebsites"), name: v.string(), covers: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { hold } = await ownSite(ctx, args.siteId);
    const topic = readTopic(args.name, args.covers);
    const held = await keyTopicsOf(ctx, hold._id);
    if (held.some((row) => sameName(row.name, topic.name))) throw appError("CONFLICT", `${topic.name} is already one of your topics.`);
    roomFor(held, 1);
    const now = Date.now();
    await insertTopics(ctx, hold, [topic], "PERSON", now);
    await audit(ctx, hold, "ADD_KEY_TOPIC", topic);
    await sortSoon(ctx, hold._id, now);
    return null;
  },
});

/** The topics left ticked on Add topics from your website, taken from what was read, never from the browser. */
export const addFoundTopics = moduleMutation({
  module: MENU_FEATURES.insights,
  guard: "admin",
  args: { siteId: v.id("companyWebsites"), press: v.number(), names: v.array(v.string()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { hold } = await ownSite(ctx, args.siteId);
    const read = await readOf(ctx, hold._id, "FIND");
    if (!read || read.press !== args.press || read.status !== "DONE") throw appError("CONFLICT", "Your website has been read again since. Look at the new list and add from that.");
    const topics = (read.topics ?? []).filter((topic) => args.names.includes(topic.name));
    roomFor(await keyTopicsOf(ctx, hold._id), topics.length);
    const now = Date.now();
    if (!(await insertTopics(ctx, hold, topics, "WEBSITE", now))) return null;
    await audit(ctx, hold, "ADD_KEY_TOPICS", { names: topics.map((topic) => topic.name) });
    await sortSoon(ctx, hold._id, now);
    return null;
  },
});

async function ownTopic(ctx: TenantMutationCtx, hold: Doc<"companyWebsites">, topicId: Id<"keyTopics">): Promise<TopicRow> {
  const topic = await ctx.db.get(topicId);
  if (!topic || topic.companyWebsiteId !== hold._id) throw appError("NOT_FOUND", "That topic isn't on your list any more.");
  return topic;
}

export const saveKeyTopic = moduleMutation({
  module: MENU_FEATURES.insights,
  guard: "admin",
  args: { siteId: v.id("companyWebsites"), topicId: v.id("keyTopics"), name: v.string(), covers: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { hold } = await ownSite(ctx, args.siteId);
    const before = await ownTopic(ctx, hold, args.topicId);
    const topic = readTopic(args.name, args.covers);
    if (topic.name === before.name && topic.covers === before.covers) return null;
    if ((await keyTopicsOf(ctx, hold._id)).some((row) => row._id !== before._id && sameName(row.name, topic.name))) throw appError("CONFLICT", `${topic.name} is already one of your topics.`);
    const now = Date.now();
    await ctx.db.patch(before._id, { ...topic, from: "PERSON", updatedAt: now });
    await audit(ctx, hold, "CHANGE_KEY_TOPIC", { before: { name: before.name, covers: before.covers }, after: topic });
    await sortSoon(ctx, hold._id, now);
    return null;
  },
});

/** One topic made part of another: what they cover becomes one list, and the other comes off. */
export const joinKeyTopics = moduleMutation({
  module: MENU_FEATURES.insights,
  guard: "admin",
  args: { siteId: v.id("companyWebsites"), topicId: v.id("keyTopics"), otherId: v.id("keyTopics") },
  returns: topicValidator,
  handler: async (ctx, args) => {
    const { hold } = await ownSite(ctx, args.siteId);
    const [topic, other] = [await ownTopic(ctx, hold, args.topicId), await ownTopic(ctx, hold, args.otherId)];
    if (topic._id === other._id) throw appError("INVALID_INPUT", "Choose a different topic to join to this one.");
    // With nothing written for the other, its name still says what's joined.
    const covers = bothCover(topic.covers, other.covers || other.name);
    if (covers.length > COVERS_LENGTH) throw appError("CONFLICT", `Together they cover more than ${COVERS_LENGTH} letters. Shorten what one of them covers, then join them.`);
    const now = Date.now();
    await ctx.db.patch(topic._id, { covers, from: "PERSON", joined: [...(topic.joined ?? []), other.name, ...(other.joined ?? [])], updatedAt: now });
    await ctx.db.delete(other._id);
    await audit(ctx, hold, "JOIN_KEY_TOPICS", { into: topic.name, joined: other.name });
    await sortSoon(ctx, hold._id, now);
    return { _id: topic._id, name: topic.name, covers };
  },
});

export const removeKeyTopic = moduleMutation({
  module: MENU_FEATURES.insights,
  guard: "admin",
  args: { siteId: v.id("companyWebsites"), topicId: v.id("keyTopics") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { hold } = await ownSite(ctx, args.siteId);
    const topic = await ownTopic(ctx, hold, args.topicId);
    await ctx.db.delete(topic._id);
    await audit(ctx, hold, "REMOVE_KEY_TOPIC", { name: topic.name, covers: topic.covers });
    await sortSoon(ctx, hold._id, Date.now());
    return null;
  },
});

/** Everything kept about a website's key topics, gone with the company's hold on it. */
export async function purgeHoldKeyTopics(ctx: { db: MutationCtx["db"] }, companyWebsiteId: HoldId): Promise<void> {
  for (const row of await ctx.db.query("keyTopics").withIndex("by_hold", (q) => q.eq("companyWebsiteId", companyWebsiteId)).take(MOST_KEY_TOPICS * 2)) await ctx.db.delete(row._id);
  for (const row of await ctx.db.query("keyTopicReads").withIndex("by_hold_kind", (q) => q.eq("companyWebsiteId", companyWebsiteId)).take(10)) await ctx.db.delete(row._id);
}

// ── The two AI buttons ─────────────────────────────────────────────────────

/**
 * A press of Add topics from your website, or Suggest what it covers: a run under the Auto Setup agent, whose job reading
 * a website's own pages is, with its model and spend limits. Charged in credits once it has an answer, and refused before
 * it starts when the company hasn't them.
 */
async function beginRead(ctx: TenantMutationCtx, siteId: HoldId, kind: "FIND" | "SUGGEST", name?: string): Promise<{ press: number }> {
  const site = await ownSite(ctx, siteId);
  const { hold } = site;
  const now = Date.now();
  const held = await readOf(ctx, hold._id, kind);
  if (held?.status === "READING" && now - held.startedAt < READ_STALLED_MS) {
    if (kind === "FIND") return { press: held.press };
    throw appError("CONFLICT", "Your website is being read for another topic. Try again in a minute.");
  }
  const ready = await addedSetupReadiness(ctx, hold.companyId);
  if (ready === "DAY_CAP") throw appError("CONFLICT", "Your website has been read as often as it can be today. Try again tomorrow, or type it yourself.");
  if (ready === "AGENT_OFF") throw appError("CONFLICT", "Your website can't be read at the moment. Type it yourself, or try again later.");
  await ensurePlanBatch(ctx, hold.companyId, now);
  const cost = creditsForUnits(await readCreditPrice(ctx, "keyTopics"), 1);
  const left = await creditBalance(ctx, hold.companyId);
  if (cost > 0 && left < cost) throw appError("CONFLICT", `This uses ${cost} ${cost === 1 ? "credit" : "credits"}, and you have ${Math.max(0, left)}. Ask for a pack to get more.`);
  const agentId = await ensureAutoSetup(ctx);
  const host = site.website.displayHost;
  const runId = await ctx.db.insert("agentRuns", {
    agentId,
    triggerType: "EVENT",
    objective: kind === "FIND" ? `Read ${host}'s own pages for the main things it sells.` : `Read ${host}'s own pages for what its topic ${name} covers.`,
    title: kind === "FIND" ? `Key topics: ${host}` : `Key topics: ${name}, ${host}`,
    status: "QUEUED",
    companyId: hold.companyId,
    startedAt: now,
    updatedAt: now,
  });
  const press = Math.max(now, (held?.press ?? 0) + 1);
  const row = { companyId: hold.companyId, companyWebsiteId: hold._id, kind, press, status: "READING" as const, ...(name ? { name } : {}), runId, pressedBy: ctx.userId, startedAt: now };
  if (held) await ctx.db.replace(held._id, row);
  else await ctx.db.insert("keyTopicReads", row);
  await ctx.scheduler.runAfter(0, internal.keyTopicsRun.readWebsite, { companyWebsiteId: hold._id, kind, press });
  await ctx.scheduler.runAfter(READ_STALLED_MS, internal.keyTopics.endRead, { companyWebsiteId: hold._id, kind, press, failed: "It stopped without an answer." });
  return { press };
}

export const findMyTopics = moduleMutation({
  module: MENU_FEATURES.insights,
  guard: "admin",
  args: { siteId: v.id("companyWebsites") },
  returns: v.object({ press: v.number() }),
  handler: async (ctx, args) => await beginRead(ctx, args.siteId, "FIND"),
});

export const suggestWhatItCovers = moduleMutation({
  module: MENU_FEATURES.insights,
  guard: "admin",
  args: { siteId: v.id("companyWebsites"), name: v.string() },
  returns: v.object({ press: v.number() }),
  handler: async (ctx, args) => await beginRead(ctx, args.siteId, "SUGGEST", readTopic(args.name, "").name),
});

/** A run for `keyTopicsRun.checkFinding`, under the Auto Setup agent so its cost is kept with the rest. Null for a website that isn't owned. */
export const startCheckInternal = internalMutation({
  args: { companyWebsiteId: v.id("companyWebsites") },
  returns: v.union(v.null(), v.id("agentRuns")),
  handler: async (ctx, args) => {
    const hold = await ctx.db.get(args.companyWebsiteId);
    const website = hold ? await ctx.db.get(hold.websiteId) : null;
    if (!hold || !website || isTrackedHold(hold)) return null;
    const now = Date.now();
    return await ctx.db.insert("agentRuns", {
      agentId: await ensureAutoSetup(ctx), triggerType: "EVENT", objective: `Read ${website.displayHost}'s own pages for its key topics, without its saved ones, to check what is found. Nothing is saved.`,
      title: `Key topics checked: ${website.displayHost}`, status: "RUNNING", companyId: hold.companyId, startedAt: now, updatedAt: now,
    });
  },
});

/** What a reading needs: the website, what it's about and the topics it has. Null where a newer press took over. */
export const readJobInternal = internalQuery({
  args: { companyWebsiteId: v.id("companyWebsites"), kind: v.union(v.literal("FIND"), v.literal("SUGGEST")), press: v.number() },
  returns: v.union(v.null(), v.object({ runId: v.id("agentRuns"), name: v.string() })),
  handler: async (ctx, args) => {
    const read = await readOf(ctx, args.companyWebsiteId, args.kind);
    return read && read.press === args.press && read.status === "READING" ? { runId: read.runId, name: read.name ?? "" } : null;
  },
});

export const siteForTopicsInternal = internalQuery({
  args: { companyWebsiteId: v.id("companyWebsites") },
  returns: v.union(v.null(), v.object({
    companyId: v.id("companies"), host: v.string(), does: v.string(), model: v.union(v.null(), v.string()),
    topics: v.array(v.object({ name: v.string(), covers: v.string(), joined: v.array(v.string()) })),
  })),
  handler: async (ctx, args) => {
    const hold = await ctx.db.get(args.companyWebsiteId);
    const website = hold ? await ctx.db.get(hold.websiteId) : null;
    if (!hold || !website || isTrackedHold(hold)) return null;
    const [profile, agent, topics] = [await holdProfileOf(ctx, hold._id), await findAutoSetup(ctx), await keyTopicsOf(ctx, hold._id)];
    return {
      companyId: hold.companyId, host: website.host, does: profile?.businessDescription ?? "",
      model: agent?.modelSelectionMode === "override" && agent.modelId ? agent.modelId : null,
      topics: topics.map((topic) => ({ name: topic.name, covers: topic.covers, joined: topic.joined ?? [] })),
    };
  },
});

/** A reading's answer, saved and charged once, or its failure, which costs the company nothing. A newer press is left alone. */
export const endRead = internalMutation({
  args: {
    companyWebsiteId: v.id("companyWebsites"), kind: v.union(v.literal("FIND"), v.literal("SUGGEST")), press: v.number(),
    failed: v.optional(v.string()), sells: v.optional(sellingKindValidator), topics: v.optional(v.array(foundTopicValidator)), covers: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const read = await readOf(ctx, args.companyWebsiteId, args.kind);
    const hold = await ctx.db.get(args.companyWebsiteId);
    if (!read || !hold || read.press !== args.press || read.status !== "READING") return null;
    const now = Date.now();
    if (args.failed) {
      await ctx.db.patch(read._id, { status: "FAILED" });
      await closeRoleRun(ctx, { runId: read.runId, status: "FAILED", summary: args.failed });
      return null;
    }
    await ctx.db.patch(read._id, { status: "DONE", ...(args.sells ? { sells: args.sells } : {}), ...(args.topics ? { topics: args.topics } : {}), ...(args.covers === undefined ? {} : { covers: args.covers }) });
    await chargeCreditsNow(ctx, { companyId: hold.companyId, kind: "keyTopics", runKey: `keyTopics:${read.runId}`, how: "byHand", userId: read.pressedBy, websiteId: hold.websiteId, agentRunId: read.runId }, 1, {}, now);
    const summary = args.kind === "FIND"
      ? args.topics?.length ? `Found ${args.topics.map((topic) => topic.name).join(", ")}.` : "Found nothing the website's topics don't cover already."
      : args.covers ? `${read.name} covers: ${args.covers}.` : `The website has no page that sells ${read.name}.`;
    await closeRoleRun(ctx, { runId: read.runId, status: "SUCCESS", summary });
    return null;
  },
});

/** Topics Hakken read by itself, saved only while the website has none: what a person wrote is never added to unasked. */
export const fillEmptyInternal = internalMutation({
  args: { companyWebsiteId: v.id("companyWebsites"), topics: v.array(foundTopicValidator) },
  returns: v.number(),
  handler: async (ctx, args) => {
    const hold = await ctx.db.get(args.companyWebsiteId);
    if (!hold || isTrackedHold(hold) || (await keyTopicsOf(ctx, hold._id)).length > 0) return 0;
    return await insertTopics(ctx, hold, args.topics, "WEBSITE", Date.now());
  },
});

/** The keywords sorted again, unless another change came after the one that asked: that one's own turn does it. */
export const sortIfSettled = internalMutation({
  args: { companyWebsiteId: v.id("companyWebsites"), changedAt: v.number() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const hold = await ctx.db.get(args.companyWebsiteId);
    if (!hold || hold.keyTopicsChangedAt !== args.changedAt) return null;
    // Switched off since the change, or changed by a super admin, who passes the switch: nobody would see it sorted.
    if (!(await insightsOn(ctx, hold.companyId))) return null;
    await ctx.scheduler.runAfter(0, internal.topicKeySort.sortAgain, { companyWebsiteId: args.companyWebsiteId });
    // A website with a topical map has it made again, asking only about the key topics added or changed
    // (topical-maps-build-plan-2026-12-10.md, "How a map is made"). One with none waits for its monthly build.
    if (await lastMapBuild(ctx, args.companyWebsiteId)) await startMap(ctx, args.companyWebsiteId, Date.now());
    return null;
  },
});
