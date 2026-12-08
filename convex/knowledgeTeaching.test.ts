import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import { useFixedDay } from "@/src/test/realTime";

// Nothing here may reach a model: a save schedules translation, embedding and the Reviewer, and on fake timers
// none of them runs. The mocks are the second lock on that door.
vi.mock("./aiProviderRegistry", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./aiProviderRegistry")>()),
  generateTextWithResolvedModel: vi.fn(),
}));
vi.mock("./vertexProviderService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./vertexProviderService")>()),
  createVertexGenAIClient: vi.fn(() => ({})),
  createVertexEmbeddingClient: vi.fn(() => ({})),
  embedVertexContentWithRetry: vi.fn(),
  generateVertexContentWithRetry: vi.fn(),
}));

/**
 * Teaches the agents (topical-authority-cheap-plan-2026-12-08.md, "Agreed: the
 * Reading room knowledge is kept, learnt once"): a ticked, published Knowledge
 * article is filed on the global wiki's shelf for review; an edit refreshes it
 * the way any edited document is; unticked or deleted, the wiki forgets it.
 */

function harness() {
  return convexTest(schema, import.meta.glob("./**/*.*s"));
}

async function people(t: ReturnType<typeof harness>) {
  const ids = await t.run(async (ctx) => {
    const companyId = await ctx.db.insert("companies", { name: "Korda", createdAt: Date.now() });
    const superAdminId = await ctx.db.insert("users", { email: "admin@hakken.example", role: "SUPER_ADMIN" });
    const adminId = await ctx.db.insert("users", { email: "admin@korda.example", role: "ADMIN", companyId });
    return { superAdminId, adminId };
  });
  return { superAdmin: t.withIdentity({ subject: ids.superAdminId }), admin: t.withIdentity({ subject: ids.adminId }) };
}

const OURS = { titleEn: "What topical authority is", bodyEn: "Cover a subject whole, page by page.", status: "PUBLISHED" as const };

const WEB = {
  url: "https://example.com/topical-authority",
  title: "Topical authority, explained",
  publication: "Example",
  author: "",
  publishedOn: "",
  updatedOn: "",
  description: "",
  status: "IN_KNOWLEDGE" as const,
  body: "Write about every part of the subject.",
};

/** Documents on the global shelf: no company, no agent, no conversation. */
const globalDocuments = (t: ReturnType<typeof harness>) =>
  t.run(async (ctx) => (await ctx.db.query("knowledgeDocuments").collect())
    .filter((document) => !document.companyId && !document.agentId && !document.threadId)
    .map((document) => ({ _id: document._id, title: document.title, textContent: document.textContent, status: document.status, wikiReviewRequested: document.wikiReviewRequested })));

/** What was booked to run, by name, for one document. */
const scheduledFor = (t: ReturnType<typeof harness>, documentId: Id<"knowledgeDocuments">) =>
  t.run(async (ctx) => (await ctx.db.system.query("_scheduled_functions").collect())
    .filter((job) => (job.args[0] as { documentId?: string } | undefined)?.documentId === documentId)
    .map((job) => job.name));

/** The document's ingestion lands, as `knowledgeActions.ingestDocument` would land it. */
const landIngestion = (t: ReturnType<typeof harness>, documentId: Id<"knowledgeDocuments">) =>
  t.mutation(internal.knowledge.saveChunksInternal, { documentId, chunks: [] });

/** The super admin approves the waiting review, as AI → Knowledge → Waiting does. */
async function approve(t: ReturnType<typeof harness>, superAdmin: ReturnType<ReturnType<typeof harness>["withIdentity"]>, documentId: Id<"knowledgeDocuments">) {
  await t.mutation(internal.wikiReviews.fileReviewInternal, { documentId, title: "Review", claimsJson: "[]" });
  const [review] = await superAdmin.query(api.wikiReviews.listPendingReviewsForGlobal, {});
  await superAdmin.mutation(api.wikiReviews.decideReviewForGlobal, { reviewId: review.reviewId, approve: true });
}

describe("Teaches the agents", () => {
  beforeEach(() => {
    useFixedDay();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  test("ticked and published, an article of ours is filed on the global wiki's shelf for review first", async () => {
    const t = harness();
    const { superAdmin } = await people(t);

    const articleId = await superAdmin.mutation(api.knowledgeArticles.createArticle, { ...OURS, teachesAgents: true });
    const [document] = await globalDocuments(t);
    expect(document).toMatchObject({ title: OURS.titleEn, textContent: OURS.bodyEn, status: "processing", wikiReviewRequested: true });
    expect(await scheduledFor(t, document._id)).toEqual(["knowledgeActions:ingestDocument"]);
    expect(await superAdmin.query(api.knowledgeArticles.getArticle, { articleId })).toMatchObject({ teachesAgents: true, teaching: "READING" });

    // Once read, the Reviewer prepares what it claims for a person. The Distiller waits for the approval.
    await landIngestion(t, document._id);
    const booked = await scheduledFor(t, document._id);
    expect(booked).toContain("wikiReviewActions:prepareReview");
    expect(booked).not.toContain("wikiDistillActions:distilNewDocument");

    await t.mutation(internal.wikiReviews.fileReviewInternal, { documentId: document._id, title: OURS.titleEn, claimsJson: "[]" });
    expect(await superAdmin.query(api.knowledgeArticles.getArticle, { articleId })).toMatchObject({ teaching: "WAITING" });
  });

  test("a draft teaches nothing until it is published, and an unticked article never does", async () => {
    const t = harness();
    const { superAdmin } = await people(t);

    const articleId = await superAdmin.mutation(api.knowledgeArticles.createArticle, { ...OURS, status: "DRAFT", teachesAgents: true });
    expect(await globalDocuments(t)).toEqual([]);
    expect(await superAdmin.query(api.knowledgeArticles.getArticle, { articleId })).toMatchObject({ teaching: "NOT_PUBLISHED" });

    await superAdmin.mutation(api.knowledgeArticles.updateArticle, { articleId, ...OURS });
    expect(await globalDocuments(t)).toHaveLength(1);

    await superAdmin.mutation(api.knowledgeArticles.createArticle, { ...OURS, titleEn: "Another" });
    expect(await globalDocuments(t)).toHaveLength(1);
  });

  test("edited once approved, the same document is read again through the refresh every edited document takes", async () => {
    const t = harness();
    const { superAdmin } = await people(t);
    const articleId = await superAdmin.mutation(api.knowledgeArticles.createArticle, { ...OURS, teachesAgents: true });
    const [document] = await globalDocuments(t);
    await landIngestion(t, document._id);
    await approve(t, superAdmin, document._id);
    // The Distiller's claim, as its run would stamp it.
    await t.run(async (ctx) => ctx.db.patch(document._id, { wikiDistilledAt: Date.now() }));
    expect(await superAdmin.query(api.knowledgeArticles.getArticle, { articleId })).toMatchObject({ teaching: "LEARNT" });

    // Saved with the tick left out, it stays ticked.
    await superAdmin.mutation(api.knowledgeArticles.updateArticle, { articleId, ...OURS, bodyEn: "Cover a subject whole." });
    const [after] = await globalDocuments(t);
    expect(after).toMatchObject({ _id: document._id, textContent: "Cover a subject whole.", status: "processing", wikiReviewRequested: false });

    await landIngestion(t, document._id);
    expect(await scheduledFor(t, document._id)).toContain("wikiDistillActions:refreshSourceNote");
  });

  test("edited before it is approved, it is filed again so the review shows the new words", async () => {
    const t = harness();
    const { superAdmin } = await people(t);
    const articleId = await superAdmin.mutation(api.knowledgeArticles.createArticle, { ...OURS, teachesAgents: true });
    const [first] = await globalDocuments(t);
    await landIngestion(t, first._id);
    await t.mutation(internal.wikiReviews.fileReviewInternal, { documentId: first._id, title: OURS.titleEn, claimsJson: "[]" });

    await superAdmin.mutation(api.knowledgeArticles.updateArticle, { articleId, ...OURS, bodyEn: "New words." });
    const documents = await globalDocuments(t);
    expect(documents).toHaveLength(1);
    expect(documents[0]._id).not.toBe(first._id);
    expect(documents[0]).toMatchObject({ textContent: "New words.", wikiReviewRequested: true });
    // The old review leaves the waiting list with its document.
    expect(await superAdmin.query(api.wikiReviews.listPendingReviewsForGlobal, {})).toEqual([]);

    // Saved again unchanged, nothing is filed twice.
    await superAdmin.mutation(api.knowledgeArticles.updateArticle, { articleId, ...OURS, bodyEn: "New words." });
    expect((await globalDocuments(t)).map((document) => document._id)).toEqual([documents[0]._id]);
  });

  test("turned down in review, it says so, and a change files it for review again", async () => {
    const t = harness();
    const { superAdmin } = await people(t);
    const articleId = await superAdmin.mutation(api.knowledgeArticles.createArticle, { ...OURS, teachesAgents: true });
    const [first] = await globalDocuments(t);
    await landIngestion(t, first._id);
    await t.mutation(internal.wikiReviews.fileReviewInternal, { documentId: first._id, title: OURS.titleEn, claimsJson: "[]" });
    const [review] = await superAdmin.query(api.wikiReviews.listPendingReviewsForGlobal, {});
    await superAdmin.mutation(api.wikiReviews.decideReviewForGlobal, { reviewId: review.reviewId, approve: false });
    expect(await superAdmin.query(api.knowledgeArticles.getArticle, { articleId })).toMatchObject({ teaching: "TURNED_DOWN" });

    await superAdmin.mutation(api.knowledgeArticles.updateArticle, { articleId, ...OURS, bodyEn: "Better words." });
    const [again] = await globalDocuments(t);
    expect(again._id).not.toBe(first._id);
    expect(again).toMatchObject({ textContent: "Better words.", wikiReviewRequested: true });
  });

  test("unticked, taken back to a draft or deleted, the wiki forgets it through the delete every document takes", async () => {
    const t = harness();
    const { superAdmin } = await people(t);
    const articleId = await superAdmin.mutation(api.knowledgeArticles.createArticle, { ...OURS, teachesAgents: true });

    await superAdmin.mutation(api.knowledgeArticles.updateArticle, { articleId, ...OURS, teachesAgents: false });
    expect(await globalDocuments(t)).toEqual([]);
    expect(await superAdmin.query(api.knowledgeArticles.getArticle, { articleId })).toMatchObject({ teachesAgents: false, teaching: null });
    const trail = await t.run(async (ctx) => (await ctx.db.query("auditLogs").collect()).map((row) => row.actionType));
    expect(trail).toContain("DELETE_DOCUMENT");

    await superAdmin.mutation(api.knowledgeArticles.updateArticle, { articleId, ...OURS, teachesAgents: true });
    expect(await globalDocuments(t)).toHaveLength(1);
    await superAdmin.mutation(api.knowledgeArticles.updateArticle, { articleId, ...OURS, status: "DRAFT" });
    expect(await globalDocuments(t)).toEqual([]);

    await superAdmin.mutation(api.knowledgeArticles.updateArticle, { articleId, ...OURS });
    expect(await globalDocuments(t)).toHaveLength(1);
    await superAdmin.mutation(api.knowledgeArticles.deleteArticle, { articleId });
    expect(await globalDocuments(t)).toEqual([]);
  });

  test("a web article teaches the same way, keeps its tick through a save, and is forgotten when deleted", async () => {
    const t = harness();
    const { superAdmin } = await people(t);
    const articleId = await superAdmin.mutation(api.libraryArticles.createArticle, { ...WEB, teachesAgents: true });
    const [document] = await globalDocuments(t);
    expect(document).toMatchObject({ title: WEB.title, textContent: WEB.body, wikiReviewRequested: true });

    await superAdmin.mutation(api.libraryArticles.updateArticle, { articleId, ...WEB, description: "Changed details only." });
    expect(await superAdmin.query(api.libraryArticles.getArticle, { articleId })).toMatchObject({ teachesAgents: true, teaching: "READING" });
    expect((await globalDocuments(t)).map((row) => row._id)).toEqual([document._id]);

    await superAdmin.mutation(api.libraryArticles.updateArticle, { articleId, ...WEB, status: "DRAFT" });
    expect(await globalDocuments(t)).toEqual([]);
    await superAdmin.mutation(api.libraryArticles.updateArticle, { articleId, ...WEB });
    expect(await globalDocuments(t)).toHaveLength(1);

    await superAdmin.mutation(api.libraryArticles.deleteArticle, { articleId });
    expect(await globalDocuments(t)).toEqual([]);
  });

  test("only a super admin ticks it or sees which articles teach", async () => {
    const t = harness();
    const { superAdmin, admin } = await people(t);
    const articleId = await superAdmin.mutation(api.knowledgeArticles.createArticle, { ...OURS });

    await expect(admin.mutation(api.knowledgeArticles.updateArticle, { articleId, ...OURS, teachesAgents: true })).rejects.toThrow();
    await expect(admin.mutation(api.knowledgeArticles.createArticle, { ...OURS, teachesAgents: true })).rejects.toThrow();
    await expect(admin.query(api.knowledgeTeaching.listTeachingArticles, {})).rejects.toThrow();
    expect(await globalDocuments(t)).toEqual([]);
  });

  test("Knowledge's list shows those that teach, those that don't, or both", async () => {
    const t = harness();
    const { superAdmin } = await people(t);
    await superAdmin.mutation(api.knowledgeArticles.createArticle, { ...OURS, teachesAgents: true });
    await superAdmin.mutation(api.knowledgeArticles.createArticle, { ...OURS, titleEn: "Why rankings move" });
    await superAdmin.mutation(api.libraryArticles.createArticle, { ...WEB, teachesAgents: true });

    const titles = async (teaches?: Array<"YES" | "NO">) =>
      (await superAdmin.query(api.knowledgeList.listKnowledgeForAdmin, { ...(teaches ? { teaches } : {}), sort: "title", direction: "asc", page: 1, rows: 15 })).page.rows.map((row) => row.title);
    expect(await titles()).toEqual(["Topical authority, explained", "What topical authority is", "Why rankings move"]);
    expect(await titles(["YES", "NO"])).toEqual(["Topical authority, explained", "What topical authority is", "Why rankings move"]);
    expect(await titles(["YES"])).toEqual(["Topical authority, explained", "What topical authority is"]);
    expect(await titles(["NO"])).toEqual(["Why rankings move"]);
    expect(await titles([])).toEqual([]);
  });

  test("every agent's page lists the articles that teach, each with where it stands", async () => {
    const t = harness();
    const { superAdmin } = await people(t);
    const ours = await superAdmin.mutation(api.knowledgeArticles.createArticle, { ...OURS, teachesAgents: true });
    await superAdmin.mutation(api.knowledgeArticles.createArticle, { ...OURS, titleEn: "Why rankings move" });
    const web = await superAdmin.mutation(api.libraryArticles.createArticle, { ...WEB, status: "DRAFT", teachesAgents: true });

    expect(await superAdmin.query(api.knowledgeTeaching.listTeachingArticles, {})).toEqual([
      { kind: "WEB", articleId: web, title: WEB.title, fromName: "Example", words: 7, state: "NOT_PUBLISHED" },
      { kind: "OURS", articleId: ours, title: OURS.titleEn, fromName: "", words: 7, state: "READING" },
    ]);
  });
});
