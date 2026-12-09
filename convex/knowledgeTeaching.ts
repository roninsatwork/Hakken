import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { internalMutation } from "./_generated/server";
import { superAdminQuery } from "./tenantFunctions";
import { eraseDocument, requeueKnowledgeDocument } from "./knowledge";
import { buildKnowledgeDocumentRecord } from "./knowledgeService";
import { knowledgeListKindValidator } from "./knowledgeListSchema";
import { KNOWLEDGE_LIST_MAX } from "./knowledgeList";

/**
 * Teaches the agents (topical-authority-cheap-plan-2026-12-08.md, "Agreed:
 * the Reading room knowledge is kept, learnt once"). A tick on a Knowledge
 * article's own page in Admin chooses whether it teaches Hakken's agents.
 *
 * Ticked and published, the article's words are filed on the global wiki's
 * shelf as a document with no company and no agent, the same as a text
 * pasted in AI → Knowledge (`knowledge.saveManualText`). The tick is the
 * approval (Anthony, 9 December 2026: "if we click the article to be added to
 * wiki we don't need a second step"), so it isn't marked for review: the wiki
 * learns from it once it's read. A document filed for review before that is
 * approved in place when it's next saved, or by `learnWaitingInternal`.
 * Edited once learnt, the document is read again through the road every
 * edited document takes (`requeueKnowledgeDocument`, then the ready hook's
 * `refreshSourceNote`). Edited while still waiting, or after it was turned
 * down, it is filed afresh with the new words. Unticked,
 * taken back to a draft or deleted, the document goes through the delete
 * every document takes (`eraseDocument`), which takes what it taught out of
 * the wiki.
 */

/** Where an article stands with the agents, for its page and the agent's page. */
export const TEACHING_STATES = ["NOT_PUBLISHED", "READING", "LEARNT", "FAILED"] as const;
export type TeachingState = (typeof TEACHING_STATES)[number];
export const teachingStateValidator = v.union(...TEACHING_STATES.map((state) => v.literal(state)));

/** The article as the wiki should hold it: its title and words, whether it is ticked, and whether readers can read it. */
export type TeachingSource = {
  title: string;
  text: string;
  teaches: boolean;
  readable: boolean;
  documentId?: Id<"knowledgeDocuments">;
};

/** Approved (or waved through by a stood-down Reviewer): the wiki may learn from it, and an edit is a refresh. */
function approved(document: Doc<"knowledgeDocuments">): boolean {
  return document.wikiReviewRequested === false;
}

async function reviewsOf(ctx: QueryCtx, documentId: Id<"knowledgeDocuments">) {
  // One review a document, by how `fileReviewInternal` files them; a few at most.
  return await ctx.db.query("wikiReviews").withIndex("by_document", (q) => q.eq("documentId", documentId)).take(10);
}

/** The document taken out whole, with any review still waiting on it, so the waiting list never shows one that has gone. */
async function forget(ctx: MutationCtx, document: Doc<"knowledgeDocuments">, actorId: Id<"users"> | undefined): Promise<void> {
  for (const review of await reviewsOf(ctx, document._id)) {
    if (review.status === "PENDING") await ctx.db.delete(review._id);
  }
  await eraseDocument(ctx, document, actorId);
}

/**
 * A document filed for review before the tick became the approval, approved
 * as AI → Knowledge → Waiting would: its waiting review is marked approved by
 * whoever filed it, and once read, the wiki learns from it.
 */
async function learnNow(ctx: MutationCtx, document: Doc<"knowledgeDocuments">): Promise<void> {
  const now = Date.now();
  for (const review of await reviewsOf(ctx, document._id)) {
    if (review.status === "PENDING") await ctx.db.patch(review._id, { status: "APPROVED", decidedAt: now, decidedBy: document.createdBy });
  }
  await ctx.db.patch(document._id, { wikiReviewRequested: false });
  // Still being read, the ready hook sends it to the Distiller now it isn't marked.
  if (document.status === "ready") await ctx.scheduler.runAfter(0, internal.wikiDistillActions.distilNewDocument, { documentId: document._id });
}

/** A document that was turned down in review: kept, never taught, so it is filed afresh. */
async function turnedDown(ctx: QueryCtx, documentId: Id<"knowledgeDocuments">): Promise<boolean> {
  return (await reviewsOf(ctx, documentId)).some((review) => review.status === "REJECTED");
}

/**
 * Brings the global wiki's copy of an article in step with it. Returns the
 * document now standing for the article, or undefined when there is none,
 * for the caller to keep on the article.
 */
export async function syncTeaching(
  ctx: MutationCtx,
  source: TeachingSource,
  actorId: Id<"users"> | undefined,
): Promise<Id<"knowledgeDocuments"> | undefined> {
  const document = source.documentId ? await ctx.db.get(source.documentId) : null;
  const title = source.title.trim();
  const text = source.text.trim();
  if (!source.teaches || !source.readable || !text) {
    if (document) await forget(ctx, document, actorId);
    return undefined;
  }

  if (document) {
    const failed = document.status === "failed";
    const same = document.title === title && (document.textContent ?? "") === text;
    if (!failed && same && approved(document)) return document._id;
    if (!failed && same && !(await turnedDown(ctx, document._id))) {
      await learnNow(ctx, document);
      return document._id;
    }
    if (!failed && approved(document) && !(await turnedDown(ctx, document._id))) {
      await ctx.db.patch(document._id, { title, textContent: text });
      await requeueKnowledgeDocument(ctx, { ...document, title, textContent: text });
      return document._id;
    }
    await forget(ctx, document, actorId);
  }

  const createdBy = actorId ?? document?.createdBy;
  // Filed only by a person: an internal tidy of the words never files one on its own.
  if (!createdBy) return undefined;
  const now = Date.now();
  const documentId = await ctx.db.insert("knowledgeDocuments", {
    ...buildKnowledgeDocumentRecord({
      title,
      textContent: text,
      status: "processing",
      format: "text/plain",
      createdBy,
      createdAt: now,
      lastQueuedAt: now,
    }),
    // The tick is the approval: once read, the wiki learns from it.
    wikiReviewRequested: false,
  });
  await ctx.scheduler.runAfter(0, internal.knowledgeActions.ingestDocument, { documentId });
  await ctx.db.insert("auditLogs", {
    actionType: "UPLOAD_DOCUMENT",
    actorId: createdBy,
    entityType: "knowledgeDocuments",
    entityId: documentId,
    timestamp: now,
    metadata: JSON.stringify({ title: title.slice(0, 120), format: "text/plain", scope: "global", from: "Knowledge article" }),
  });
  return documentId;
}

/** An article of ours in step: ticked and published, it teaches. */
export async function syncOursTeaching(ctx: MutationCtx, article: Doc<"knowledgeArticles">, actorId: Id<"users"> | undefined): Promise<void> {
  const documentId = await syncTeaching(ctx, {
    title: article.titleEn,
    text: article.bodyEn,
    teaches: article.teachesAgents === true,
    readable: article.status === "PUBLISHED",
    documentId: article.teachingDocumentId,
  }, actorId);
  if (documentId !== article.teachingDocumentId) await ctx.db.patch(article._id, { teachingDocumentId: documentId });
}

/** A web article in step: ticked and read by Ask, it teaches. Its words live apart from it (`libraryArticleTexts`). */
export async function syncWebTeaching(ctx: MutationCtx, article: Doc<"libraryArticles">, body: string, actorId: Id<"users"> | undefined): Promise<void> {
  const documentId = await syncTeaching(ctx, {
    title: article.title,
    text: body,
    teaches: article.teachesAgents === true,
    readable: article.status === "IN_KNOWLEDGE",
    documentId: article.teachingDocumentId,
  }, actorId);
  if (documentId !== article.teachingDocumentId) await ctx.db.patch(article._id, { teachingDocumentId: documentId });
}

/** An article going for good: what it taught goes with it. */
export async function forgetTeaching(ctx: MutationCtx, documentId: Id<"knowledgeDocuments"> | undefined, actorId: Id<"users"> | undefined): Promise<void> {
  if (!documentId) return;
  await syncTeaching(ctx, { title: "", text: "", teaches: false, readable: false, documentId }, actorId);
}

/** Where a ticked article stands; null when it isn't ticked. */
export async function teachingStateOf(
  ctx: QueryCtx,
  article: { teachesAgents?: boolean; teachingDocumentId?: Id<"knowledgeDocuments"> },
  readable: boolean,
): Promise<TeachingState | null> {
  if (article.teachesAgents !== true) return null;
  if (!readable) return "NOT_PUBLISHED";
  const document = article.teachingDocumentId ? await ctx.db.get(article.teachingDocumentId) : null;
  if (!document || document.status === "failed") return "FAILED";
  return approved(document) && document.status === "ready" ? "LEARNT" : "READING";
}

const teachingRowValidator = v.object({
  kind: knowledgeListKindValidator,
  /** The article's own id: in `knowledgeArticles` for ours, `libraryArticles` for the web's. */
  articleId: v.string(),
  title: v.string(),
  fromName: v.string(),
  words: v.number(),
  state: teachingStateValidator,
});

/**
 * The articles that teach the agents, for every agent's page in Admin: one
 * tick teaches the whole app, so each agent lists the same ones. Read from
 * Knowledge's list rows, the ticked ones alone through their index.
 */
export const listTeachingArticles = superAdminQuery({
  args: {},
  returns: v.array(teachingRowValidator),
  handler: async (ctx) => {
    const rows = await ctx.db
      .query("knowledgeList")
      .withIndex("by_teaches_agents", (q) => q.eq("teachesAgents", true))
      .take(KNOWLEDGE_LIST_MAX);
    const shown = await Promise.all(rows.map(async (row) => {
      const article = row.knowledgeArticleId ? await ctx.db.get(row.knowledgeArticleId) : row.libraryArticleId ? await ctx.db.get(row.libraryArticleId) : null;
      if (!article) return null;
      const state = await teachingStateOf(ctx, article, row.status === "PUBLISHED");
      if (!state) return null;
      return {
        kind: row.kind,
        articleId: (row.knowledgeArticleId ?? row.libraryArticleId ?? "") as string,
        title: row.title,
        fromName: row.fromName,
        words: row.words,
        state,
      };
    }));
    return shown
      .filter((row): row is NonNullable<typeof row> => row !== null)
      .sort((left, right) => left.title.localeCompare(right.title, "en-GB"));
  },
});

/**
 * Approves every ticked article still waiting in review, filed before the tick
 * became the approval (9 December 2026). Run once; safe to run again.
 */
export const learnWaitingInternal = internalMutation({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    const rows = await ctx.db.query("knowledgeList").withIndex("by_teaches_agents", (q) => q.eq("teachesAgents", true)).take(KNOWLEDGE_LIST_MAX);
    let learnt = 0;
    for (const row of rows) {
      const article = row.knowledgeArticleId ? await ctx.db.get(row.knowledgeArticleId) : row.libraryArticleId ? await ctx.db.get(row.libraryArticleId) : null;
      const document = article?.teachingDocumentId ? await ctx.db.get(article.teachingDocumentId) : null;
      if (!document || document.status === "failed" || approved(document) || (await turnedDown(ctx, document._id))) continue;
      await learnNow(ctx, document);
      learnt += 1;
    }
    return learnt;
  },
});
