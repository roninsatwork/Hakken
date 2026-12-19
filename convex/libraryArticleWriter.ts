"use node";

import { v, type Infer } from "convex/values";
import { internal } from "./_generated/api";
import type { ActionCtx } from "./_generated/server";
import { internalAction } from "./_generated/server";
import { generateTextWithResolvedModel } from "./aiProviderRegistry";
import { superAdminAction } from "./tenantFunctions";
import { ARTICLE_SUMMARY_INSTRUCTIONS, writeArticleSummary } from "./utils/articleSummary";
import { countWords, keptArticleLines, numberedLines } from "./utils/libraryPage";

/**
 * What readers see of a Helpful content article (docs/plans/active/insights-
 * helpful-content-plan.md, IH2): Hakken's own summary, its TL;DR, written by a
 * model from the article's words, never a copy of them. What it means for the
 * reader is written for their own website when they press the eye on the
 * article's page, never here (advice-in-ask-hakken-2026-12-12.md, question 5). The admin's editor asks for it once
 * a page is read, and again on Write again; nothing is stored here, the admin
 * saves it. And, since readers see the whole article (helpful-content-whole-
 * article-2026-12-06.md), which lines of a page Firecrawl read are the
 * article itself. On Node, because the model's provider signs in only there.
 *
 * The model is the News Collector agent's (`writerModelInternal`), and each
 * call's cost goes on that agent, as its News summaries' do. The summary is
 * held to Hakken's house style, a reading age of 12 among it, and goes back to
 * the writer when it breaks a rule (`utils/articleSummary.ts`, 17 December 2026).
 */

/** The article's opening the model reads: enough for any article to be summed up, with a ceiling on cost. */
const WORDS_READ = 30_000;
/** The agent whose model and cost ledger the writer shares. */
const COLLECTOR_ROLE = "NEWS_COLLECTOR";

const writtenValidator = v.union(
  v.object({ status: v.literal("written"), summary: v.string() }),
  /** No words to write from, or the model gave nothing usable. */
  v.object({ status: v.literal("failed"), why: v.union(v.literal("no_words"), v.literal("model")) }),
);
type Written = Infer<typeof writtenValidator>;

/** One call to the News Collector's model, its cost on that agent (IH2); the reply's words. */
async function askWriterModel(ctx: ActionCtx, instructions: string, prompt: string, actionContext: string): Promise<string> {
  const { requestedModelId } = await ctx.runQuery(internal.libraryArticles.writerModelInternal, {});
  const model = await ctx.runQuery(internal.aiModels.resolveModelConfigForExecution, {
    ...(requestedModelId ? { requestedModelId } : {}),
    useCase: "agent",
  });
  const response = await generateTextWithResolvedModel({ model, systemInstruction: instructions, contents: [{ type: "text", text: prompt }] });
  await ctx.runMutation(internal.wikiStaff.recordStaffModelCallInternal, {
    systemKey: COLLECTOR_ROLE,
    actionContext,
    modelId: model.modelId,
    ...(model.providerKey ? { providerKey: model.providerKey } : {}),
    ...(model.providerModelId ? { providerModelId: model.providerModelId } : {}),
    inputTokens: response?.inputTokens ?? 0,
    outputTokens: response?.outputTokens ?? 0,
    promptContent: prompt.slice(0, 2000),
    responseContent: response?.text ?? "",
  });
  return response?.text ?? "";
}

/** The summary in the house style, each ask's cost on the News Collector; a send-back is named as one in its ledger. */
async function write(ctx: ActionCtx, article: { title: string; publication: string; body: string }): Promise<Written> {
  const body = article.body.trim();
  if (!body) return { status: "failed", why: "no_words" };
  const context = `Writing what readers see of "${article.title.slice(0, 80)}" (Helpful content)`;
  const written = await writeArticleSummary(
    async (prompt, again) => await askWriterModel(ctx, ARTICLE_SUMMARY_INSTRUCTIONS, prompt, again ? `${context}, asked again` : context),
    { title: article.title, publication: article.publication, words: body.slice(0, WORDS_READ) },
  );
  return written.status === "written" ? written : { status: "failed", why: "model" };
}

const KEEP_INSTRUCTIONS = [
  "You are given a web page as numbered lines: an article from another website, with whatever was around it when it was read.",
  "Find the article's own text. Start at the first line after its title, author line and dates: its opening picture, key points or first paragraph.",
  "End at the last line of its own words, before any author box, sharing buttons, comments, related posts, sign-up forms or footer.",
  "Between those two, list in \"drop\" every line that is not the author's own article: embedded posts from X, YouTube or other sites with their names, handles, dates, buttons and replies; adverts; sign-up and newsletter boxes; share, follow and comment buttons; \"Filed under\" tags; author boxes; a table of contents; picture captions.",
  "Keep the author's own headings, paragraphs, lists, tables, questions and answers, and references.",
  'Reply with only a JSON object: "first" and "last", the numbers of the first and last lines to keep, and "drop", a list of line numbers or [from, to] pairs to leave out between them. Nothing else.',
].join(" ");

/** The model's line numbers, or null when the reply isn't a JSON object. */
function lineNumbers(reply: string): { first: unknown; last: unknown; drop: unknown } | null {
  const start = reply.indexOf("{");
  const end = reply.lastIndexOf("}");
  if (start < 0 || end < start) return null;
  try {
    const parsed = JSON.parse(reply.slice(start, end + 1)) as Record<string, unknown>;
    return { first: parsed.first, last: parsed.last, drop: parsed.drop };
  } catch {
    return null;
  }
}

/**
 * Only the article, from a page as Firecrawl read it (Anthony, 2026-12-06:
 * "we need good clean articles only displayed"): the lines the model names,
 * without the embedded posts and boxes inside it, or the page whole when it
 * can't say — no model set up, a reply that isn't lines of the page, or too
 * few words between them.
 */
async function keepArticle(ctx: ActionCtx, article: { title: string; body: string }): Promise<string> {
  const body = article.body.trim();
  if (!body) return body;
  try {
    const reply = await askWriterModel(ctx, KEEP_INSTRUCTIONS, JSON.stringify({ title: article.title, lines: numberedLines(body) }),
      `Keeping only the article "${article.title.slice(0, 80)}" (Helpful content)`);
    const lines = lineNumbers(reply);
    return (lines && keptArticleLines(body, lines.first, lines.last, lines.drop)) ?? body;
  } catch {
    return body;
  }
}

/** For "Read the page" and a News story kept in Knowledge, both outside Node: the article alone, and its words counted again. */
export const keepArticleInternal = internalAction({
  args: { title: v.string(), body: v.string() },
  returns: v.object({ body: v.string(), words: v.number() }),
  handler: async (ctx, args) => {
    const body = await keepArticle(ctx, args);
    return { body, words: countWords(body) };
  },
});

/**
 * The articles saved before readers saw them whole (2026-12-06), each kept
 * to the article alone. Only what Firecrawl read: words the admin pasted by
 * hand are theirs. What readers see above it is not written again. Run by hand.
 */
export const keepSavedArticlesInternal = internalAction({
  args: { limit: v.optional(v.number()) },
  returns: v.object({ kept: v.number(), unchanged: v.number() }),
  handler: async (ctx, args) => {
    const saved = await ctx.runQuery(internal.libraryArticles.readTextsInternal, { limit: args.limit ?? 50 });
    let kept = 0;
    let unchanged = 0;
    for (const article of saved) {
      const body = await keepArticle(ctx, article);
      if (body !== article.body.trim() && (await ctx.runMutation(internal.libraryArticles.saveKeptTextInternal, { articleId: article.articleId, body }))) kept += 1;
      else unchanged += 1;
    }
    return { kept, unchanged };
  },
});

/** For the admin's editor: once a page is read, and on Write again. Nothing is stored until the article is saved. */
export const writeForReaders = superAdminAction({
  args: { title: v.string(), publication: v.string(), body: v.string() },
  returns: writtenValidator,
  handler: async (ctx, args): Promise<Written> => await write(ctx, args),
});

/**
 * The saved summaries that break the house style (17 December 2026: all 8 shown on dev, at age 17.7 to 23.5), each
 * written again and kept once it passes. The old one stays when the writer fails or an admin changed it meanwhile.
 * Run by hand, and only on Anthony's go: each ask costs a model call.
 */
export const rewriteSavedSummariesInternal = internalAction({
  args: { limit: v.optional(v.number()) },
  returns: v.object({ rewritten: v.number(), failed: v.number(), changedMeanwhile: v.number() }),
  handler: async (ctx, args) => {
    const saved = await ctx.runQuery(internal.libraryArticles.summariesToRewriteInternal, { limit: args.limit ?? 20 });
    let rewritten = 0;
    let failed = 0;
    let changedMeanwhile = 0;
    for (const article of saved) {
      const result = await write(ctx, article);
      if (result.status !== "written") failed += 1;
      else if (await ctx.runMutation(internal.libraryArticles.replaceReaderWordsInternal, { articleId: article.articleId, was: article.summaryEn, summaryEn: result.summary })) rewritten += 1;
      else changedMeanwhile += 1;
    }
    return { rewritten, failed, changedMeanwhile };
  },
});

/** Catches up published articles that have no summary yet — the one already on dev when this arrived. Run by hand. */
export const writeMissingInternal = internalAction({
  args: { limit: v.optional(v.number()) },
  returns: v.object({ written: v.number(), failed: v.number() }),
  handler: async (ctx, args) => {
    const missing = await ctx.runQuery(internal.libraryArticles.missingReaderWordsInternal, { limit: args.limit ?? 20 });
    let written = 0;
    let failed = 0;
    for (const article of missing) {
      const result = await write(ctx, article);
      if (result.status === "written"
        && (await ctx.runMutation(internal.libraryArticles.saveReaderWordsInternal, { articleId: article.articleId, summaryEn: result.summary }))) {
        written += 1;
      } else {
        failed += 1;
      }
    }
    return { written, failed };
  },
});
