import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { moduleMutation, type TenantMutationCtx } from "./tenantFunctions";
import { MENU_FEATURES } from "./utils/coreModules";
import { requireMySite } from "./siteAccess";
import { holdQuestion, holdSearch } from "./holdLists";
import { choicesOf, leaveList, listedAlready, queueFirstChecks, tickIfRoom, writeChoice } from "./promptFanOut";
import { readSearchPhrase } from "./websiteCanonical";
import { requireAsker } from "./generativeAsk";
import { FAN_OUT_REFUSAL } from "./siteFanOutTracking";
import { angleOf } from "./utils/fanOutAngle";
import { isTrackedHold } from "./utils/websitePairing";
import { appError } from "./utils/appError";

/**
 * A client's own changes to Fan-out queries (docs/plans/active/clients-make-their-own-changes-plan-2026-12-05.md;
 * Anthony, 4 December 2026: "i dont want them to be reliant on super admin to do all this"): add a search, change it,
 * delete it and undo the delete, on Generative Search's own page, where only a super admin could in Admin
 * (`promptFanOut.ts`). The same rules as admin's, through the same helpers, with two differences the plan asked for: a
 * delete or a change takes off every way the search is worded, for good (`topic`), and people who can only read are
 * refused. Only on the company's own website, under a question it tracks. The Track tick is `siteFanOutTracking.ts`.
 */

type Ctx = TenantMutationCtx & { userId: Id<"users"> };
type Wording = { query: string; text: string };

/** The company's own website and one question it tracks, or refused. */
async function requireOwnQuestion(ctx: Ctx, siteId: Id<"companyWebsites">, prompt: string) {
  requireAsker(ctx, FAN_OUT_REFUSAL);
  const site = await requireMySite(ctx, siteId);
  const hold = site.hold;
  if (isTrackedHold(hold)) throw appError("INVALID_INPUT", "Only your own websites' searches can be changed.");
  const question = await holdQuestion(ctx, hold._id, prompt);
  if (!question) throw appError("NOT_FOUND", "That question isn't tracked for this website.");
  return { hold, question };
}

/**
 * Every way one search is worded under a question: its topic's wordings, as the last rebuild grouped them
 * (`fanOutAngles.ts`), and the search itself, which may be the company's own that no assistant ran.
 */
async function topicWordings(ctx: Ctx, hold: Doc<"companyWebsites">, prompt: string, search: Wording): Promise<Wording[]> {
  const angle = await ctx.db
    .query("fanOutAngles")
    .withIndex("by_hold_prompt_angle", (q) => q.eq("holdId", hold._id).eq("prompt", prompt).eq("angle", angleOf(search.query)))
    .first();
  const found = new Map<string, Wording>([[search.query, search]]);
  for (const wording of angle?.wordings ?? []) {
    if (!found.has(wording.query)) found.set(wording.query, { query: wording.query, text: wording.queryText });
  }
  return [...found.values()];
}

/** Whether any of the wordings is checked on Google every run. */
async function anyTracked(ctx: Ctx, hold: Doc<"companyWebsites">, wordings: readonly Wording[]): Promise<boolean> {
  for (const wording of wordings) {
    if ((await holdSearch(ctx, hold._id, wording.query))?.isActive === true) return true;
  }
  return false;
}

/** Off the question's list for good, with every way of wording it, and no longer checked unless another question lists it. */
async function takeOff(ctx: Ctx, hold: Doc<"companyWebsites">, prompt: string, wordings: readonly Wording[]) {
  for (const wording of wordings) {
    await writeChoice(ctx, hold, prompt, wording.query, { queryText: wording.text, removed: true, topic: true });
  }
  // Written first, so each wording's check is judged with all of them off.
  for (const wording of wordings) await leaveList(ctx, hold, wording.query, ctx.userId);
}

async function audit(ctx: Ctx, hold: Doc<"companyWebsites">, actionType: string, details: Record<string, unknown>) {
  await ctx.db.insert("auditLogs", {
    actorId: ctx.userId,
    actionType,
    entityId: hold._id,
    entityType: "companyWebsites",
    metadata: JSON.stringify({ ...details, companyId: hold.companyId, from: "SITES" }),
    timestamp: Date.now(),
  });
}

const searchArgs = { siteId: v.id("companyWebsites"), prompt: v.string() };

/**
 * Add a search: the company's own, under one of its questions, and tracked straight away unless the website tracks the
 * most it can, when it waits for its one first check. Says whether it was tracked, so the page can say why not.
 */
export const addSiteFanOutQuery = moduleMutation({
  module: MENU_FEATURES.generativeSearch,
  args: { ...searchArgs, queryText: v.string() },
  returns: v.object({ ticked: v.boolean() }),
  handler: async (ctx, args) => {
    const { hold, question } = await requireOwnQuestion(ctx, args.siteId, args.prompt);
    const { keyword, text } = readSearchPhrase(args.queryText);
    if (await listedAlready(ctx, hold, question.prompt, keyword)) {
      throw appError("INVALID_INPUT", "That search is already on this question's list.");
    }
    await writeChoice(ctx, hold, question.prompt, keyword, { queryText: text, own: true, removed: false, topic: false });
    const ticked = await tickIfRoom(ctx, hold, text, ctx.userId);
    if (!ticked) await queueFirstChecks(ctx, hold, [keyword]);
    await audit(ctx, hold, "ADD_FAN_OUT_QUERY", { prompt: question.prompt, query: keyword, ticked });
    return { ticked };
  },
});

/**
 * Change a search's words: the old comes off the question's list for good, with every way of wording it, and the new
 * words take its place as the company's own, tracked if the old was, room allowing.
 */
export const changeSiteFanOutQuery = moduleMutation({
  module: MENU_FEATURES.generativeSearch,
  args: { ...searchArgs, from: v.string(), queryText: v.string() },
  returns: v.object({ ticked: v.boolean() }),
  handler: async (ctx, args) => {
    const { hold, question } = await requireOwnQuestion(ctx, args.siteId, args.prompt);
    const before = readSearchPhrase(args.from);
    const after = readSearchPhrase(args.queryText);
    if (!(await listedAlready(ctx, hold, question.prompt, before.keyword))) {
      throw appError("NOT_FOUND", "That search isn't on this question's list.");
    }
    const wasTicked = (await holdSearch(ctx, hold._id, before.keyword))?.isActive === true;
    if (after.keyword === before.keyword) {
      // The same search in other capitals or spacing: only the company's own words can be kept as written.
      await writeChoice(ctx, hold, question.prompt, before.keyword, { queryText: after.text });
      return { ticked: wasTicked };
    }
    const wordings = (await topicWordings(ctx, hold, question.prompt, { query: before.keyword, text: before.text }))
      .filter((wording) => wording.query !== after.keyword);
    if (await listedAlready(ctx, hold, question.prompt, after.keyword) && !wordings.some((wording) => wording.query === after.keyword)) {
      throw appError("INVALID_INPUT", "That search is already on this question's list.");
    }
    const tracked = wasTicked || await anyTracked(ctx, hold, wordings);
    await writeChoice(ctx, hold, question.prompt, after.keyword, { queryText: after.text, own: true, removed: false, topic: false });
    // The old words first, so their place under the limit is free for the new.
    await takeOff(ctx, hold, question.prompt, wordings);
    const ticked = tracked && await tickIfRoom(ctx, hold, after.text, ctx.userId);
    if (!ticked) await queueFirstChecks(ctx, hold, [after.keyword]);
    await audit(ctx, hold, "EDIT_FAN_OUT_QUERY", { prompt: question.prompt, from: before.keyword, to: after.keyword, wordings: wordings.map((wording) => wording.query), ticked });
    return { ticked };
  },
});

/**
 * Delete a search: off the question's list for good, with every way of wording it, whatever the assistants run later,
 * and no longer checked on Google unless another question lists it. Says whether it was tracked, so an undo can track it
 * again.
 */
export const removeSiteFanOutQuery = moduleMutation({
  module: MENU_FEATURES.generativeSearch,
  args: { ...searchArgs, query: v.string() },
  returns: v.object({ wasTicked: v.boolean() }),
  handler: async (ctx, args) => {
    const { hold, question } = await requireOwnQuestion(ctx, args.siteId, args.prompt);
    const { keyword, text } = readSearchPhrase(args.query);
    if (!(await listedAlready(ctx, hold, question.prompt, keyword))) {
      throw appError("NOT_FOUND", "That search isn't on this question's list.");
    }
    const wordings = await topicWordings(ctx, hold, question.prompt, { query: keyword, text });
    const wasTicked = await anyTracked(ctx, hold, wordings);
    await takeOff(ctx, hold, question.prompt, wordings);
    await audit(ctx, hold, "REMOVE_FAN_OUT_QUERY", { prompt: question.prompt, query: keyword, wordings: wordings.map((wording) => wording.query), wasTicked });
    return { wasTicked };
  },
});

/**
 * Undo a delete, straight after it: every wording the delete took off comes back, the search tracked again if it was,
 * room allowing, else given its first check. The topic is grouped again at once, as admin's undo does.
 */
export const restoreSiteFanOutQuery = moduleMutation({
  module: MENU_FEATURES.generativeSearch,
  args: { ...searchArgs, query: v.string(), ticked: v.boolean() },
  returns: v.object({ ticked: v.boolean() }),
  handler: async (ctx, args) => {
    const { hold, question } = await requireOwnQuestion(ctx, args.siteId, args.prompt);
    const { keyword, text } = readSearchPhrase(args.query);
    const angle = angleOf(keyword);
    const choices = await choicesOf(ctx, hold._id, question.prompt);
    // What the delete took off: the search, and every wording of its topic taken off whole.
    const back = choices.filter((choice) => choice.removed && (choice.query === keyword || (choice.topic === true && angleOf(choice.query) === angle)));
    for (const choice of back) await writeChoice(ctx, hold, question.prompt, choice.query, { queryText: choice.queryText, removed: false, topic: false });
    const ticked = args.ticked && await tickIfRoom(ctx, hold, back.find((choice) => choice.query === keyword)?.queryText ?? text, ctx.userId);
    const waiting = back.map((choice) => choice.query).filter((query) => !ticked || query !== keyword);
    await queueFirstChecks(ctx, hold, waiting);
    await ctx.scheduler.runAfter(0, internal.fanOutAngles.rebuildHoldAngles, { holdId: hold._id });
    await audit(ctx, hold, "RESTORE_FAN_OUT_QUERY", { prompt: question.prompt, query: keyword, wordings: back.map((choice) => choice.query), ticked });
    return { ticked };
  },
});
