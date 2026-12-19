import { purgeHoldLocal } from "./localSweep";
import { v } from "convex/values";
import { deletePullAnswers } from "./seoPullAnswers";

import { internalMutation, type MutationCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import { purgeHoldDataLimits } from "./companyDataLimits";
import { purgeCompanyFanOutLimits, purgeHoldFanOutLimits } from "./fanOutLimits";
import { purgeHoldClassifications } from "./pageClassifications";
import { purgeHoldProfile } from "./holdProfiles";
import { purgeHoldKeyTopics } from "./keyTopics";
import { purgeHoldMaps } from "./topicalMaps";
import { citedPageOf, recountCitedPages, type CitedPage } from "./siteRankings";
import { purgeHoldMoves } from "./websiteMoves";
import type { Id } from "./_generated/dataModel";
import { dropCopies } from "./siteListCopies";
import { deleteAnswerText } from "./siteAnswers";
import { purgeHoldListAi } from "./siteListAi";
import { clearWebsitePositions, removeChecksOfSearch } from "./positionHistory";
import { removeReferringDomainsBefore } from "./siteReferringDomainParts";
import { removeGroupPartsBefore } from "./siteLinkGroupParts";
import { deleteSerpPage } from "./siteSerp";

/**
 * Rows removed per pass, so one purge is one bounded transaction and chains
 * itself for the rest. The same number the rest of the websites code uses.
 */
/** Packed link records — linking websites, anchors, servers — removed a pass. */
const DOMAIN_PARTS_PURGED = 20;
const ENTRY_PURGE_BATCH = 100;

/**
 * Removing a company's holdings, in bounded passes.
 *
 * Split out of `websites.ts` when that file crossed the thousand-line ceiling
 * the module-size guard sets. These are the natural piece to move: they are
 * the retention path rather than the read-and-write path, they are called only
 * by the purge job, and — the constraint that decided it — none of them reads
 * the shared `websites` table, so the tenancy guard's list of two files that
 * may still stands untouched.
 */

export const purgeWebsiteHoldingsInternal = internalMutation({
  args: { websiteId: v.id("websites") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const owners = await ctx.db
      .query("companyWebsites")
      .withIndex("by_website", (q) => q.eq("websiteId", args.websiteId))
      .take(ENTRY_PURGE_BATCH);

    let holdsLeft = false;
    for (const owner of owners) {
      // What discovery found for this company's hold goes with the hold,
      // dated history included. A hold is only deleted once both are clear,
      // so a large list is finished on the next pass rather than orphaned.
      // And its list's AI figures (`siteListAi.ts`).
      const cleared = (await purgeHoldDiscoveries(ctx, owner._id)) && (await purgeHoldListAi(ctx, owner._id, ENTRY_PURGE_BATCH));
      if (!cleared) {
        holdsLeft = true;
        continue;
      }
      await purgeHoldMoves(ctx, owner._id);
      await purgeHoldDataLimits(ctx, owner._id);
      await purgeHoldFanOutLimits(ctx, owner._id);
      await purgeHoldClassifications(ctx, owner._id);
      await purgeHoldProfile(ctx, owner._id);
      await purgeHoldKeyTopics(ctx, owner._id);
      await purgeHoldMaps(ctx, owner._id);
      // Its Local offices and rivals, finds and menu numbers (`localSweep.ts`); the businesses themselves are the platform's.
      await purgeHoldLocal(ctx, owner._id);
      // Its Search Console connection and figures, the company's alone, and the angles of its questions' searches.
      await ctx.scheduler.runAfter(0, internal.googleConnection.forgetHold, { companyWebsiteId: owner._id });
      await ctx.scheduler.runAfter(0, internal.fanOutAngles.purgeHoldAngles, { holdId: owner._id });
      await ctx.scheduler.runAfter(0, internal.holdPages.purgeHoldPages, { holdId: owner._id });
      // A competitor's counts stay in the rows of the list it was watched
      // against, read by nobody once it is out of the group; that list's next
      // recount drops them.
      await ctx.db.delete(owner._id);
    }

    /*
      Anything watched *against* the deleted host loses its pairing, not its
      place on the list.

      The site it was being compared with is gone, so the pairing is meaningless
      and would dangle at a website id that resolves to nothing. The attachment
      itself is still something this company chose and pays for, so clearing the
      pairing is the honest half-measure: it then follows the company schedule,
      exactly as an unpaired tracked site does.
    */
    const paired = await ctx.db
      .query("companyWebsites")
      .withIndex("by_against", (q) => q.eq("againstWebsiteId", args.websiteId))
      .take(ENTRY_PURGE_BATCH);
    for (const row of paired) {
      await ctx.db.patch(row._id, { againstWebsiteId: undefined });
    }

    if (holdsLeft
      || owners.length === ENTRY_PURGE_BATCH
      || paired.length === ENTRY_PURGE_BATCH) {
      await ctx.scheduler.runAfter(0, internal.websitePurge.purgeWebsiteHoldingsInternal, {
        websiteId: args.websiteId,
      });
    }
    return null;
  },
});

/**
 * A hold's discovered competitors and the content gap
 * worked out from its rivals; true once none are left.
 */
async function purgeHoldDiscoveries(ctx: MutationCtx, companyWebsiteId: Id<"companyWebsites">): Promise<boolean> {
  const found = await ctx.db
    .query("discoveredCompetitors")
    .withIndex("by_company_website", (q) => q.eq("companyWebsiteId", companyWebsiteId))
    .take(ENTRY_PURGE_BATCH);
  for (const row of found) await ctx.db.delete(row._id);
  const copyLeft = await dropCopies(ctx, "gap", `${companyWebsiteId}`);
  return found.length < ENTRY_PURGE_BATCH && !copyLeft;
}

/**
 * Everything collected about the host, cleared when the host goes.
 *
 * Anthony, 2026-09-23: deleting a website should take all the data we store
 * for it. It used to take the record, its lists and everyone's holds, and
 * leave its rankings, metrics, summaries, AI mentions and DataForSEO answers
 * behind, pointing at a website that no longer existed. A stored answer can be
 * several rows of most of a megabyte, so pulls go a few at a time and stop
 * when a pass has read enough answers; everything else in batches.
 */
export const purgeWebsiteCollectedDataInternal = internalMutation({
  args: { websiteId: v.id("websites") },
  returns: v.null(),
  handler: async (ctx, args) => {
    let more = false;

    const pulls = await ctx.db
      .query("seoDataPulls")
      .withIndex("by_website_submitted", (q) => q.eq("websiteId", args.websiteId))
      .take(PULL_PURGE_BATCH);
    let answerRows = 0;
    for (const pull of pulls) {
      if (answerRows >= ANSWER_ROWS_PER_PASS) {
        more = true;
        break;
      }
      const lines = await ctx.db
        .query("seoCycleLines")
        .withIndex("by_pull", (q) => q.eq("pullId", pull._id))
        .take(ENTRY_PURGE_BATCH);
      for (const line of lines) await ctx.db.delete(line._id);
      if (lines.length === ENTRY_PURGE_BATCH) {
        more = true;
        continue;
      }
      // The AI answer screen's row for it, or the answer stays listed after
      // the call behind it has gone. One per call; a handful at most.
      const answers = await ctx.db
        .query("aiAnswers")
        .withIndex("by_pull", (q) => q.eq("pullId", pull._id))
        .take(ENTRY_PURGE_BATCH);
      for (const answer of answers) await ctx.db.delete(answer._id);
      // Its words and its results page, kept for the Sites screens.
      for (const row of await ctx.db.query("aiAnswerTexts").withIndex("by_pull", (q) => q.eq("pullId", pull._id)).take(ENTRY_PURGE_BATCH)) {
        await deleteAnswerText(ctx, row._id);
      }
      for (const row of await ctx.db.query("siteSerpPages").withIndex("by_pull", (q) => q.eq("pullId", pull._id)).take(ENTRY_PURGE_BATCH)) {
        await deleteSerpPage(ctx, row);
      }
      // Its stored answer, kept apart from it since 2026-09-25.
      answerRows += await deletePullAnswers(ctx, pull._id);
      await ctx.db.delete(pull._id);
    }
    if (pulls.length === PULL_PURGE_BATCH) more = true;

    const byWebsite = async (rows: Array<{ _id: Id<"seoWebsiteMetrics"> | Id<"websiteSearchStats"> | Id<"websiteQuestionStats"> | Id<"aiCitations"> | Id<"siteKeywordRanks"> | Id<"sitePageRanks"> | Id<"siteSections"> | Id<"siteDaySummaries"> | Id<"siteCitedPages"> | Id<"sitePageTypes"> | Id<"siteBacklinks"> | Id<"sitePaidKeywords"> | Id<"siteCrawls"> | Id<"siteListAiDays"> | Id<"siteKeywordFeatures"> | Id<"siteCrawlPages"> | Id<"siteCrawlLinks"> | Id<"siteCrawlPageHistory"> | Id<"siteLinkRuns"> | Id<"sitePageLinks"> | Id<"sitePageLinkers"> }>) => {
      for (const row of rows) await ctx.db.delete(row._id);
      if (rows.length === ENTRY_PURGE_BATCH) more = true;
    };
    if ((await clearWebsitePositions(ctx, args.websiteId, ENTRY_PURGE_BATCH)) === ENTRY_PURGE_BATCH) more = true;
    await byWebsite(await ctx.db.query("seoWebsiteMetrics")
      .withIndex("by_website_day", (q) => q.eq("websiteId", args.websiteId)).take(ENTRY_PURGE_BATCH));
    await byWebsite(await ctx.db.query("websiteSearchStats")
      .withIndex("by_website_place", (q) => q.eq("websiteId", args.websiteId)).take(ENTRY_PURGE_BATCH));
    await byWebsite(await ctx.db.query("websiteQuestionStats")
      .withIndex("by_website_place", (q) => q.eq("websiteId", args.websiteId)).take(ENTRY_PURGE_BATCH));
    // Its mentions in AI answers, wherever they were asked — and its name
    // taken out of those answers' lists of who they named, so nothing is left
    // pointing at a website that no longer exists.
    const mentions = await ctx.db.query("aiCitations")
      .withIndex("by_website_day", (q) => q.eq("mentionedWebsiteId", args.websiteId)).take(ENTRY_PURGE_BATCH);
    for (const mention of mentions) {
      if (mention.kind !== "BRAND") continue;
      const answer = await ctx.db.query("aiAnswers").withIndex("by_pull", (q) => q.eq("pullId", mention.pullId)).first();
      if (!answer) continue;
      const without = (ids: Id<"websites">[]) => ids.filter((id) => id !== args.websiteId);
      await ctx.db.patch(answer._id, {
        named: without(answer.named),
        recommended: without(answer.recommended),
        warnedAgainst: without(answer.warnedAgainst),
      });
    }
    await byWebsite(mentions);
    // What the Sites screens worked out from all of the above.
    await byWebsite(await ctx.db.query("siteKeywordRanks")
      .withIndex("by_site_keyword", (q) => q.eq("websiteId", args.websiteId)).take(ENTRY_PURGE_BATCH));
    await byWebsite(await ctx.db.query("sitePageRanks")
      .withIndex("by_site_page", (q) => q.eq("websiteId", args.websiteId)).take(ENTRY_PURGE_BATCH));
    await byWebsite(await ctx.db.query("siteSections")
      .withIndex("by_site_section", (q) => q.eq("websiteId", args.websiteId)).take(ENTRY_PURGE_BATCH));
    await byWebsite(await ctx.db.query("siteDaySummaries")
      .withIndex("by_site_day", (q) => q.eq("websiteId", args.websiteId)).take(ENTRY_PURGE_BATCH));
    await byWebsite(await ctx.db.query("siteCitedPages")
      .withIndex("by_site_url", (q) => q.eq("websiteId", args.websiteId)).take(ENTRY_PURGE_BATCH));
    // Every company's AI lines about it, and the lines of others that named it.
    await byWebsite(await ctx.db.query("siteListAiDays")
      .withIndex("by_asker_day", (q) => q.eq("askerWebsiteId", args.websiteId)).take(ENTRY_PURGE_BATCH));
    await byWebsite(await ctx.db.query("siteListAiDays")
      .withIndex("by_site", (q) => q.eq("websiteId", args.websiteId)).take(ENTRY_PURGE_BATCH));
    await byWebsite(await ctx.db.query("siteCrawlPages")
      .withIndex("by_site", (q) => q.eq("websiteId", args.websiteId)).take(ENTRY_PURGE_BATCH));
    await byWebsite(await ctx.db.query("siteCrawlLinks")
      .withIndex("by_site", (q) => q.eq("websiteId", args.websiteId)).take(ENTRY_PURGE_BATCH));
    await byWebsite(await ctx.db.query("siteCrawlPageHistory")
      .withIndex("by_site", (q) => q.eq("websiteId", args.websiteId)).take(ENTRY_PURGE_BATCH));
    // Which page links to which, and how easy each is to get to (`sitePageLinks.ts`).
    await byWebsite(await ctx.db.query("siteLinkRuns")
      .withIndex("by_website", (q) => q.eq("websiteId", args.websiteId)).take(ENTRY_PURGE_BATCH));
    await byWebsite(await ctx.db.query("sitePageLinks")
      .withIndex("by_site_built_page", (q) => q.eq("websiteId", args.websiteId)).take(ENTRY_PURGE_BATCH));
    await byWebsite(await ctx.db.query("sitePageLinkers")
      .withIndex("by_site_built_page", (q) => q.eq("websiteId", args.websiteId)).take(ENTRY_PURGE_BATCH));
    await byWebsite(await ctx.db.query("siteKeywordFeatures")
      .withIndex("by_site_day", (q) => q.eq("websiteId", args.websiteId)).take(ENTRY_PURGE_BATCH));
    await byWebsite(await ctx.db.query("sitePageTypes")
      .withIndex("by_site_page", (q) => q.eq("websiteId", args.websiteId)).take(ENTRY_PURGE_BATCH));
    // Its links, linking websites, anchors, servers and link history (Phase 4).
    await byWebsite(await ctx.db.query("siteBacklinks")
      .withIndex("by_site_pass_rank", (q) => q.eq("websiteId", args.websiteId)).take(ENTRY_PURGE_BATCH));
    // Packed a check's list a record (`siteReferringDomainParts.ts`): a few at a time, each tens of kilobytes.
    if (!(await removeReferringDomainsBefore(ctx, args.websiteId, null, DOMAIN_PARTS_PURGED))) more = true;
    for (const table of ["siteAnchorParts", "siteReferringIpParts"] as const) {
      if (!(await removeGroupPartsBefore(ctx, table, args.websiteId, null, DOMAIN_PARTS_PURGED))) more = true;
    }
    for (const record of await ctx.db.query("siteLinkWeeks").withIndex("by_website", (q) => q.eq("websiteId", args.websiteId)).take(5)) {
      await ctx.db.delete(record._id);
    }
    await byWebsite(await ctx.db.query("sitePaidKeywords")
      .withIndex("by_site_traffic", (q) => q.eq("websiteId", args.websiteId)).take(ENTRY_PURGE_BATCH));
    await byWebsite(await ctx.db.query("siteCrawls")
      .withIndex("by_site_day", (q) => q.eq("websiteId", args.websiteId)).take(ENTRY_PURGE_BATCH));
    // The compact copies the Sites tables count from (`siteListCopies.ts`).
    for (const [kind, prefix] of [["keywords", `${args.websiteId}:`], ["pages", `${args.websiteId}:`], ["links", `${args.websiteId}`]] as const) {
      if (await dropCopies(ctx, kind, prefix)) more = true;
    }
    // Its sitemap and the pages it listed, read for Your pages.
    const sitemapParts = await ctx.db.query("siteSitemapParts")
      .withIndex("by_website_read", (q) => q.eq("websiteId", args.websiteId)).take(DOMAIN_PARTS_PURGED);
    for (const part of sitemapParts) await ctx.db.delete(part._id);
    if (sitemapParts.length === DOMAIN_PARTS_PURGED) more = true;
    for (const row of await ctx.db.query("siteSitemaps").withIndex("by_website", (q) => q.eq("websiteId", args.websiteId)).take(5)) {
      await ctx.db.delete(row._id);
    }
    // Visibility's readings of it (discovery-local-reputation-ai-plan.md): Brand radar, its mentions, its rivals' shared links.
    for (const table of ["brandRadarMonths", "brandRadarQuestionParts"] as const) {
      for (const row of await ctx.db.query(table).withIndex("by_website_place", (q) => q.eq("websiteId", args.websiteId)).take(10)) await ctx.db.delete(row._id);
    }
    for (const table of ["webMentionParts", "linkGapPairs"] as const) {
      for (const row of await ctx.db.query(table).withIndex("by_website", (q) => q.eq("websiteId", args.websiteId)).take(50)) await ctx.db.delete(row._id);
    }

    if (more) {
      await ctx.scheduler.runAfter(0, internal.websitePurge.purgeWebsiteCollectedDataInternal, {
        websiteId: args.websiteId,
      });
    }
    return null;
  },
});

/** DataForSEO calls removed per pass. */
const PULL_PURGE_BATCH = 8;

/**
 * Answer rows a pass reads to delete before it takes no more calls. Each is
 * up to 900 KB and an answer up to four of them (`seoPullAnswers.ts`), so a
 * pass stops by eleven — well inside the sixteen megabytes a function may read.
 */
const ANSWER_ROWS_PER_PASS = 8;

/**
 * The host's own lists, cleared when the host goes.
 *
 * Replaces the per-company-website competitor purge. These hang off the
 * website rather than off anybody's hold on it, so they are the website's to
 * take with it, and nothing scoped to a company needs clearing separately.
 */
export const purgeWebsiteListsInternal = internalMutation({
  args: { websiteId: v.id("websites") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const questions = await ctx.db
      .query("websiteQuestions")
      .withIndex("by_website", (q) => q.eq("websiteId", args.websiteId))
      .take(ENTRY_PURGE_BATCH);
    for (const row of questions) {
      // A question no other website asks takes its answers with it. Every
      // company's rows count, and this website's own — one per company that
      // asks it — are not another asker.
      const otherAsker = await ctx.db
        .query("websiteQuestions")
        .withIndex("by_prompt", (q) => q.eq("prompt", row.prompt))
        .filter((q) => q.neq(q.field("websiteId"), args.websiteId))
        .first();
      if (!otherAsker) {
        await ctx.scheduler.runAfter(0, internal.websitePurge.purgeQuestionAnswersInternal, { prompt: row.prompt });
      }
      await ctx.db.delete(row._id);
    }

    const keywords = await ctx.db
      .query("websiteKeywords")
      .withIndex("by_website", (q) => q.eq("websiteId", args.websiteId))
      .take(ENTRY_PURGE_BATCH);
    for (const row of keywords) {
      // A search no other website tracks takes its results pages with it,
      // counted the same way.
      const otherTracker = await ctx.db
        .query("websiteKeywords")
        .withIndex("by_keyword", (q) => q.eq("keyword", row.keyword))
        .filter((q) => q.neq(q.field("websiteId"), args.websiteId))
        .first();
      if (!otherTracker) {
        await ctx.scheduler.runAfter(0, internal.websitePurge.purgeSearchResultsInternal, { keyword: row.keyword });
      }
      await ctx.db.delete(row._id);
    }

    if (questions.length === ENTRY_PURGE_BATCH
      || keywords.length === ENTRY_PURGE_BATCH) {
      await ctx.scheduler.runAfter(0, internal.websitePurge.purgeWebsiteListsInternal, {
        websiteId: args.websiteId,
      });
    }
    return null;
  },
});

/**
 * The shared purchases a deleted website leaves behind: the answers to its
 * questions and the Google results pages for its searches.
 *
 * They are bought once for every website asking the same question or tracking
 * the same search, so they are saved without a website, and the purges by
 * website never reach them. Anthony, 2026-09-24: "delete everything about the
 * website". So a question no other website asks goes with every answer to it,
 * and a search no other website tracks goes with every results page — each
 * purchase with everything it filed. One another website still asks or tracks
 * stays: those answers are that website's too, and deleting them would wipe
 * another client's history. Checked again on every pass, so a question asked
 * afresh in the meantime keeps what is left.
 */
export const purgeQuestionAnswersInternal = internalMutation({
  args: { prompt: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const asked = await ctx.db
      .query("websiteQuestions")
      .withIndex("by_prompt", (q) => q.eq("prompt", args.prompt))
      .first();
    if (asked) return null;

    let more = false;
    const cited: CitedPage[] = [];
    const answers = await ctx.db
      .query("aiAnswers")
      .withIndex("by_question", (q) => q.eq("prompt", args.prompt))
      .take(SHARED_PURCHASES_BATCH);
    for (const answer of answers) {
      if (await purgePurchase(ctx, answer.pullId, cited)) more = true;
    }
    if (answers.length === SHARED_PURCHASES_BATCH) more = true;

    // What was filed for the question beside its answers: the words of an
    // answer that named nobody, and the searches the engines ran.
    const texts = await ctx.db
      .query("aiAnswerTexts")
      .withIndex("by_prompt_day", (q) => q.eq("prompt", args.prompt))
      .take(ENTRY_PURGE_BATCH);
    for (const row of texts) await deleteAnswerText(ctx, row._id);
    const searches = await ctx.db
      .query("promptFanOutQueries")
      .withIndex("by_prompt", (q) => q.eq("prompt", args.prompt))
      .take(ENTRY_PURGE_BATCH);
    for (const row of searches) await ctx.db.delete(row._id);
    const searchDays = await ctx.db
      .query("promptFanOutDays")
      .withIndex("by_prompt_day", (q) => q.eq("prompt", args.prompt))
      .take(ENTRY_PURGE_BATCH);
    for (const row of searchDays) await ctx.db.delete(row._id);
    if (texts.length === ENTRY_PURGE_BATCH || searches.length === ENTRY_PURGE_BATCH || searchDays.length === ENTRY_PURGE_BATCH) {
      more = true;
    }

    // Pages those answers cited, counted again without them.
    await recountCitedPages(ctx, cited);
    if (more) {
      await ctx.scheduler.runAfter(0, internal.websitePurge.purgeQuestionAnswersInternal, { prompt: args.prompt });
    }
    return null;
  },
});

/**
 * The Google results pages for a search no website tracks any more, and the
 * purchases behind them: each page's checks taken off every website's line
 * first, `linesAfter` where the last pass stopped.
 */
export const purgeSearchResultsInternal = internalMutation({
  args: {
    keyword: v.string(),
    linesAfter: v.optional(v.object({ pageId: v.id("siteSerpPages"), websiteId: v.id("websites") })),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const tracked = await ctx.db
      .query("websiteKeywords")
      .withIndex("by_keyword", (q) => q.eq("keyword", args.keyword))
      .first();
    if (tracked) return null;

    let more = false;
    const pages = await ctx.db
      .query("siteSerpPages")
      .withIndex("by_keyword_place_day", (q) => q.eq("keyword", args.keyword))
      .take(SHARED_PURCHASES_BATCH);
    for (const page of pages) {
      const lines = await removeChecksOfSearch(ctx, { keyword: args.keyword, locationCode: page.locationCode, day: page.day }, {
        after: args.linesAfter?.pageId === page._id ? args.linesAfter.websiteId : null,
        take: SEARCH_LINES_BATCH,
      });
      if (lines.after !== null) {
        await ctx.scheduler.runAfter(0, internal.websitePurge.purgeSearchResultsInternal, {
          keyword: args.keyword, linesAfter: { pageId: page._id, websiteId: lines.after },
        });
        return null;
      }
      if (await purgePurchase(ctx, page.pullId, [])) more = true;
    }
    if (pages.length === SHARED_PURCHASES_BATCH || more) {
      await ctx.scheduler.runAfter(0, internal.websitePurge.purgeSearchResultsInternal, { keyword: args.keyword });
    }
    return null;
  },
});

/**
 * One shared purchase and everything it filed, the rows it is found by last:
 * true when it needs another pass. The pages its answer cited are added to
 * `cited`, to be counted again once it has gone.
 */
async function purgePurchase(
  ctx: MutationCtx,
  pullId: Id<"seoDataPulls">,
  cited: CitedPage[],
): Promise<boolean> {
  const citations = await ctx.db.query("aiCitations").withIndex("by_pull", (q) => q.eq("pullId", pullId)).take(ENTRY_PURGE_BATCH);
  for (const row of citations) {
    const page = citedPageOf(row);
    if (page) cited.push(page);
    await ctx.db.delete(row._id);
  }
  const texts = await ctx.db.query("aiAnswerTexts").withIndex("by_pull", (q) => q.eq("pullId", pullId)).take(ENTRY_PURGE_BATCH);
  for (const row of texts) await deleteAnswerText(ctx, row._id);
  const searchDays = await ctx.db.query("promptFanOutDays").withIndex("by_pull_query", (q) => q.eq("pullId", pullId)).take(ENTRY_PURGE_BATCH);
  for (const row of searchDays) await ctx.db.delete(row._id);
  const lines = await ctx.db.query("seoCycleLines").withIndex("by_pull", (q) => q.eq("pullId", pullId)).take(ENTRY_PURGE_BATCH);
  for (const row of lines) await ctx.db.delete(row._id);
  if ([citations, texts, searchDays, lines].some((rows) => rows.length === ENTRY_PURGE_BATCH)) return true;

  // Last, the rows the purchase is found by, and the purchase itself.
  for (const row of await ctx.db.query("aiAnswers").withIndex("by_pull", (q) => q.eq("pullId", pullId)).take(ENTRY_PURGE_BATCH)) {
    await ctx.db.delete(row._id);
  }
  for (const row of await ctx.db.query("siteSerpPages").withIndex("by_pull", (q) => q.eq("pullId", pullId)).take(ENTRY_PURGE_BATCH)) {
    await deleteSerpPage(ctx, row);
  }
  if (await ctx.db.get(pullId)) await ctx.db.delete(pullId);
  return false;
}

/** Shared purchases taken per pass: each carries its citations, words and searches. */
const SHARED_PURCHASES_BATCH = 10;

/** Websites' lines a search's check is taken off per pass: a month's record each. */
const SEARCH_LINES_BATCH = 400;

/** A removed hold's list rows and AI lines deleted per pass. */
const HOLD_LIST_BATCH = 500;

/**
 * A company's own searches, questions and AI lines for a website it no longer
 * holds (docs/plans/active/private-tracking-lists-plan.md, V9), a batch at a
 * time until none is left. What was collected — positions, pages, answers —
 * stays with the website: it is not this company's to take.
 */
export const purgeHoldListsInternal = internalMutation({
  args: { companyWebsiteId: v.id("companyWebsites") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const questions = await ctx.db
      .query("websiteQuestions")
      .withIndex("by_hold", (q) => q.eq("companyWebsiteId", args.companyWebsiteId))
      .take(HOLD_LIST_BATCH);
    for (const row of questions) await ctx.db.delete(row._id);
    const searches = await ctx.db
      .query("websiteKeywords")
      .withIndex("by_hold", (q) => q.eq("companyWebsiteId", args.companyWebsiteId))
      .take(HOLD_LIST_BATCH);
    for (const row of searches) await ctx.db.delete(row._id);
    const lines = await ctx.db
      .query("siteListAiDays")
      .withIndex("by_hold_day", (q) => q.eq("companyWebsiteId", args.companyWebsiteId))
      .take(HOLD_LIST_BATCH);
    for (const row of lines) await ctx.db.delete(row._id);
    const summariesCleared = await purgeHoldListAi(ctx, args.companyWebsiteId, HOLD_LIST_BATCH);

    if (questions.length === HOLD_LIST_BATCH || searches.length === HOLD_LIST_BATCH || lines.length === HOLD_LIST_BATCH || !summariesCleared) {
      await ctx.scheduler.runAfter(0, internal.websitePurge.purgeHoldListsInternal, args);
    }
    return null;
  },
});

/**
 * A deleted company's holds, with each hold's own searches, questions and AI
 * lines (docs/plans/active/private-tracking-lists-plan.md, V9), and what it
 * called each website (its profiles). The hosts and everything collected about
 * them survive it.
 */
export const purgeCompanyWebsitesInternal = internalMutation({
  args: { companyId: v.id("companies") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const owned = await ctx.db
      .query("companyWebsites")
      .withIndex("by_company", (q) => q.eq("companyId", args.companyId))
      .take(ENTRY_PURGE_BATCH);
    for (const row of owned) {
      await purgeHoldMoves(ctx, row._id);
      await purgeHoldDataLimits(ctx, row._id);
      await purgeHoldFanOutLimits(ctx, row._id);
      await purgeHoldClassifications(ctx, row._id);
      await purgeHoldProfile(ctx, row._id);
      await purgeHoldKeyTopics(ctx, row._id);
      await purgeHoldMaps(ctx, row._id);
      // Its own searches, questions and AI lines go with it (V9), and its Search Console.
      await ctx.scheduler.runAfter(0, internal.websitePurge.purgeHoldListsInternal, { companyWebsiteId: row._id });
      await ctx.scheduler.runAfter(0, internal.googleConnection.forgetHold, { companyWebsiteId: row._id });
      await ctx.scheduler.runAfter(0, internal.fanOutAngles.purgeHoldAngles, { holdId: row._id });
      await ctx.scheduler.runAfter(0, internal.holdPages.purgeHoldPages, { holdId: row._id });
      await ctx.db.delete(row._id);
    }
    // How much it collected per website goes with it, and its fan-out limits.
    for (const row of await ctx.db.query("companyDataLimits").withIndex("by_company", (q) => q.eq("companyId", args.companyId)).take(5)) {
      await ctx.db.delete(row._id);
    }
    await purgeCompanyFanOutLimits(ctx, args.companyId);

    if (owned.length === ENTRY_PURGE_BATCH) {
      await ctx.scheduler.runAfter(0, internal.websitePurge.purgeCompanyWebsitesInternal, {
        companyId: args.companyId,
      });
    }
    return null;
  },
});
