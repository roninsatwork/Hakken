import { v } from "convex/values";
import { latestAdvice } from "./hakkenAdvice";
import type { Doc, Id } from "./_generated/dataModel";
import { internalQuery, type QueryCtx } from "./_generated/server";
import { companyHolds, type SiteReader } from "./siteAccess";
import { readMySite } from "./sites";
import { readMentions } from "./siteAi";
import { readPerformance } from "./searchConsoleReads";
import { readList } from "./searchConsoleLists";
import { calendarPeriodValidator, periodSpan, ukDay } from "./utils/calendarPeriods";
import { readWebsiteHost } from "./utils/websiteIdentity";
import { isTrackedHold } from "./utils/websitePairing";
import { generativeBuyerQuestionPath, generativeBuyerQuestionsPath, generativeMentionsPath } from "./utils/generativeSearchPaths";
import { readBuyerQuestion, readBuyerQuestions } from "./generativeBuyer";
import { AI_ENGINE_NAMES } from "./seoAiEngines";

/**
 * The company's own figures, as the Assistant reads them
 * (docs/plans/active/assistant-foundation-plan.md, item 7).
 *
 * Each read here calls the very function its screen calls — the Sites
 * overview's, Performance's, Pages', Mentions' — so a figure in an answer is
 * the figure on the screen, and each answer carries the screen's address so
 * anyone can check it. The company is the conversation's, passed in by the
 * tool runtime and never anything the model wrote; the website is found among
 * that company's own holds by its address, and one the company does not hold
 * answers as missing, exactly as an address typed into the screens does.
 */

const companyArg = { companyId: v.id("companies") };


/**
 * A website as written — `https://www.Example.co.uk/page`, `example.co.uk` —
 * reduced to the bare host it is stored under, the way Websites reads one
 * (`readWebsiteHost`), or by stripping the scheme, `www.` and the path where
 * that reader declines the form.
 */
function bareHost(website: string): string {
  const read = readWebsiteHost(website);
  if (read.ok) return read.host;
  return website.trim().toLowerCase().replace(/^[a-z]+:\/\//, "").replace(/^www\./, "").split(/[/?#]/)[0].replace(/\.$/, "");
}

/** What a model's website looks like once read: one of the company's own holds, or why there is none. */
export async function holdFor(ctx: Pick<QueryCtx, "db">, companyId: Id<"companies">, website: string) {
  const host = bareHost(website);
  const holds = await companyHolds(ctx, companyId);
  const held = holds.find((entry) => entry.website.host === host);
  if (!held) {
    return {
      problem: `${host || website} is not one of this company's websites. Its websites are: ${holds.map((entry) => entry.summary.host).join(", ") || "none yet"}.`,
    } as const;
  }
  return { held } as const;
}

const reader = (ctx: Pick<QueryCtx, "db">, companyId: Id<"companies">): SiteReader => ({ db: ctx.db, companyId });

/**
 * What Hakken sees on a website's screens (search-console-volatility-plan.md
 * §8, HS7): each screen's newest saved advice, in the screen's own words, and
 * the way to the screen. What the Assistant says of how a website is doing
 * starts here, so it says what the screens say (HS4).
 */
export const adviceInternal = internalQuery({
  args: { ...companyArg, website: v.string(), language: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const found = await holdFor(ctx, args.companyId, args.website);
    if ("problem" in found) return { ok: false, problem: found.problem };
    const advice = await latestAdvice(ctx, found.held.hold._id, args.language ?? "en");
    return {
      ok: true,
      website: found.held.summary.host,
      rule: "This is the advice the screens give. Give it as written, with the way to its screen; add detail when asked, never different advice. Each starts with the dates its figures are for: say them with any figure you repeat. For other dates, read the screen instead.",
      advice: advice.map((entry) => ({ screen: entry.screen, page: entry.path, worked_out: entry.day, says: entry.says, do_first: entry.steps.map((step) => step.words) })),
      ...(advice.length === 0 ? { none: "No screen of this website has been opened in the last fortnight, so there is no advice saved yet." } : {}),
    };
  },
});

/** The company's websites — its own, and the competitors each is measured against. */
export const websitesInternal = internalQuery({
  args: companyArg,
  handler: async (ctx, args) => {
    const holds = await companyHolds(ctx, args.companyId);
    return {
      websites: holds.map((entry) => ({
        website: entry.summary.host,
        kind: entry.summary.relationship === "OWNED" ? "the company's own" : `a tracked website beside ${entry.summary.ofHost ?? "the company"}`,
        link: `/app/sites/${entry.summary.siteId}`,
      })),
    };
  },
});

/** A website's headline figures, from the Sites overview's own read. */
export const siteOverviewInternal = internalQuery({
  args: { ...companyArg, website: v.string() },
  handler: async (ctx, args) => {
    const found = await holdFor(ctx, args.companyId, args.website);
    if ("problem" in found) return { ok: false, problem: found.problem };
    const site = await readMySite(reader(ctx, args.companyId), found.held.hold._id);
    if (!site) return { ok: false, problem: "That website is not one this company holds." };
    return {
      ok: true,
      website: site.host,
      checkedOn: site.latestDay,
      searchesRankedFor: site.counts.keywords,
      pagesRanking: site.counts.pages,
      inGooglesTopThree: site.counts.top3,
      linkingWebsites: site.counts.referringDomains,
      searchesGainedSinceLastCheck: site.counts.rankedUp,
      searchesLostSinceLastCheck: site.counts.rankedDown,
      aiAnswersNamingIt: site.counts.aiNamed,
      aiAnswersAsked: site.counts.aiAsked,
      link: `/app/sites/${site.siteId}`,
    };
  },
});

/**
 * A website's Search Console figures over one of the screens' calendar periods
 * (docs/plans/active/calendar-periods-plan.md), set against what the screens
 * set it against — the whole website from Performance's read, or one page
 * from the Pages list's.
 */
export const searchConsoleInternal = internalQuery({
  args: {
    ...companyArg,
    website: v.string(),
    period: calendarPeriodValidator,
    page: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const found = await holdFor(ctx, args.companyId, args.website);
    if ("problem" in found) return { ok: false, problem: found.problem };
    const hold = found.held.hold;
    // Google gives a website's Search Console figures to its owner only, so a
    // competitor has none — said as that, not as "not connected", which
    // would read as something broken.
    if (isTrackedHold(hold)) {
      return {
        ok: false,
        problem: `Search Console covers the company's own websites only: Google gives those figures to a website's owner, and ${found.held.summary.host} is a tracked website. Its rankings, linking websites and AI answers can still be read: from its Sites overview and its AI answers.`,
      };
    }
    const connection = await ctx.db
      .query("searchConsoleConnections")
      .withIndex("by_hold", (q) => q.eq("companyWebsiteId", hold._id))
      .first();
    if (!connection?.newestDay) {
      return { ok: false, problem: `${found.held.summary.host} has no Search Console figures yet: it is not connected, or its first collection has not finished.` };
    }
    const span = periodSpan(args.period, ukDay(), connection.newestDay);
    if (!span) {
      return { ok: false, problem: `Search Console hasn't sent any of this period's days yet for ${found.held.summary.host}; its newest is ${connection.newestDay}. Ask about the period before.` };
    }
    const { from, to } = span;
    const period = args.period;
    const link = `/app/search-console/${hold._id}${args.page ? "/pages" : ""}`;

    if (args.page) {
      // The country's own pages, as Search Console's Pages shows them since 18 November 2026 (`inCountry`).
      const list = await readList(ctx, hold._id, { searchType: "web", dimension: "page", from, to, period, q: args.page, inCountry: true });
      const rows = list.rows.slice(0, 5).map((row) => ({
        page: row.key,
        clicks: row.clicks,
        impressions: row.impressions,
        clickThroughRate: row.ctr,
        averagePosition: row.position,
        clicksTheDaysBefore: row.previousClicks,
      }));
      return {
        ok: true,
        website: found.held.summary.host,
        from,
        to,
        pagesMatching: rows,
        note: list.preparing ? "Search Console's figures are still being added up for these days."
          : list.live ? "The home country's pages for these dates aren't added up yet: open the Pages screen to see them." : undefined,
        link,
      };
    }

    const performance = await readPerformance(reader(ctx, args.companyId), { siteId: hold._id, searchType: "web", from, to, period });
    return {
      ok: true,
      website: found.held.summary.host,
      from,
      to,
      totals: performance.totals,
      theDaysBefore: performance.previous,
      byDay: performance.days,
      link,
    };
  },
});

/** How each AI engine treats a website on each tracked question, from the Mentions screen's read. */
export const aiMentionsInternal = internalQuery({
  args: { ...companyArg, website: v.string(), question: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const found = await holdFor(ctx, args.companyId, args.website);
    if ("problem" in found) return { ok: false, problem: found.problem };
    const rows = await readMentions(reader(ctx, args.companyId), found.held.hold._id);
    const wanted = args.question?.trim().toLowerCase();
    const matching = wanted ? rows.filter((row) => row.prompt.toLowerCase().includes(wanted)) : rows;
    return {
      ok: true,
      website: found.held.summary.host,
      questionsTracked: new Set(rows.map((row) => row.prompt)).size,
      answers: matching.slice(0, 40).map((row) => ({
        question: row.prompt,
        engine: row.engine,
        latest: row.lastStance,
        timesAsked: row.asked,
        timesNamed: row.named,
        timesRecommended: row.recommended,
        timesWarnedAgainst: row.warnedAgainst,
        lastAsked: row.lastAskedDay,
      })),
      link: generativeMentionsPath(found.held.hold._id),
    };
  },
});

/**
 * Generative Search's Buyer questions, as the page and a question's page read them
 * (generative-search-buyer-questions-plan-2026-12-04.md, B6): the questions the website's customers would ask an AI
 * assistant, asked at every check, what each was written from, its searches a month and the assistants that answered and
 * named the website in their newest answers. With a question's words, that question's page: the day of its newest answers,
 * and the website's position and page in Google for the search it was written from. Never what anything costs.
 */
export const buyerQuestionsInternal = internalQuery({
  args: { ...companyArg, website: v.string(), question: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const found = await holdFor(ctx, args.companyId, args.website);
    if ("problem" in found) return { ok: false, problem: found.problem };
    const siteId = found.held.hold._id;
    const site = reader(ctx, args.companyId);
    const list = await readBuyerQuestions(site, siteId);
    const named = (engines: readonly string[]) => engines.map((engine) => (AI_ENGINE_NAMES as Record<string, string>)[engine] ?? engine);
    const writtenFrom = (row: { kind: string; from: string }) => (row.kind === "NAME" ? "the business's name" : row.kind === "GUIDE" ? `an article: ${row.from}` : `the keyword ${row.from}`);
    const base = {
      ok: true,
      website: found.held.summary.host,
      written: list.writtenAt ? ukDay(list.writtenAt) : null,
      assistantsAsked: named(list.engines),
      rule: "Buyer questions are asked at every check, beside the questions the company tracks, and don't count towards the questions it can track. Named you is read from each assistant's newest answer.",
    };
    const wanted = args.question?.trim().toLowerCase();
    if (wanted) {
      const match = list.rows.find((row) => row.prompt.toLowerCase() === wanted) ?? list.rows.find((row) => row.prompt.toLowerCase().includes(wanted));
      if (!match) return { ...base, ok: false, problem: `No buyer question of ${found.held.summary.host} has those words.`, link: generativeBuyerQuestionsPath(siteId) };
      const one = await readBuyerQuestion(site, siteId, match.prompt);
      if (!one) return { ...base, ok: false, problem: "That buyer question could not be read.", link: generativeBuyerQuestionsPath(siteId) };
      return {
        ...base,
        question: one.prompt,
        writtenFrom: writtenFrom(one),
        searchesAMonth: one.volume,
        newestAnswers: one.askedDay,
        answeredBy: named(one.answeredBy),
        namedYouBy: named(one.namedBy),
        // Each assistant's newest answer: whether it named you, and the competitors it named instead or beside you.
        byAssistant: one.byAssistant.filter((row) => row.pullId !== null).map((row) => ({
          assistant: AI_ENGINE_NAMES[row.engine],
          day: row.day,
          namedYou: row.namedYou,
          competitorsNamed: row.rivals.flatMap((websiteId) => {
            const entry = one.websites.find((website) => website.websiteId === websiteId && !website.isYou);
            return entry ? [entry.name ?? entry.host] : [];
          }),
        })),
        positionInGoogle: one.position,
        pageInGoogle: one.page?.address ?? null,
        link: generativeBuyerQuestionPath(siteId, one.prompt),
      };
    }
    const answered = list.rows.filter((row) => row.answeredBy.length > 0);
    return {
      ...base,
      questions: list.rows.length,
      withAnswers: answered.length,
      namedYou: answered.filter((row) => row.namedBy.length > 0).length,
      buyerQuestions: list.rows.map((row) => ({
        question: row.prompt,
        writtenFrom: writtenFrom(row),
        searchesAMonth: row.volume,
        answeredBy: named(row.answeredBy),
        namedYouBy: named(row.namedBy),
      })),
      link: generativeBuyerQuestionsPath(siteId),
    };
  },
});

/** The company's open tasks, as the Tasks screen lists them. */
export const openTasksInternal = internalQuery({
  args: companyArg,
  handler: async (ctx, args) => {
    const open = await ctx.db
      .query("tasks")
      .withIndex("by_company_status", (q) => q.eq("companyId", args.companyId).eq("status", "OPEN"))
      .order("asc")
      .take(25);
    const people = new Map<Id<"users">, Doc<"users"> | null>();
    for (const task of open) {
      if (task.assigneeUserId && !people.has(task.assigneeUserId)) people.set(task.assigneeUserId, await ctx.db.get(task.assigneeUserId));
    }
    return {
      tasks: open.map((task) => ({
        title: task.title,
        ...(task.detail ? { detail: task.detail.slice(0, 300) } : {}),
        assignedTo: task.assigneeUserId ? people.get(task.assigneeUserId)?.name ?? "someone in the company" : "nobody yet",
        ...(task.dueAt ? { due: new Date(task.dueAt).toISOString().slice(0, 10) } : {}),
      })),
      link: "/app/tasks",
    };
  },
});
