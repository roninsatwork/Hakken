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
import { readWebsiteHost } from "./websiteIdentity";
import { isTrackedHold } from "./utils/websitePairing";
import { competingForAssistant } from "./utils/insightCompeting";
import { summaryOf } from "./utils/insightCompetingAgent";
import { checkForAssistant } from "./utils/insightClock";
import { pageDecisionsForAssistant } from "./utils/insightPageAgent";
import { servicesForAssistant } from "./utils/insightStrategy";
import { boxesForAssistant } from "./utils/insightBoxes";
import { boxesOf } from "./insightBoxes";
import { generativeMentionsPath } from "./utils/generativeSearchPaths";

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
      rule: "This is the advice the screens give. Give it as written, with the way to its screen; add detail when asked, never different advice.",
      advice: advice.map((entry) => ({ screen: entry.screen, page: entry.path, worked_out: entry.day, says: entry.says, do_first: entry.steps.map((step) => step.words) })),
      ...(advice.length === 0 ? { none: "No screen of this website has been opened in the last fortnight, so there is no advice saved yet." } : {}),
    };
  },
});

/** Findings Ask Hakken reads at most: the week's, and the newest unresolved before it. */
const INSIGHT_FINDINGS_READ = 60;
/** Earlier weeks' findings read, and kept at most: the newest still open. */
const EARLIER_READ = 120;
const EARLIER_KEPT = 20;
/** Groups of competing pages Ask Hakken reads at most, the biggest first. */
const COMPETING_READ = 20;
/** Parts of Page decisions read: every part kept (`MOST_PARTS` in insightDecisions.ts). */
const PAGE_DECISION_PARTS = 16;

/**
 * Insights for Ask Hakken (docs/plans/active/insights-analyst-plan.md I14,
 * phase 16): the newest week's verdict and findings for one of the company's
 * own websites, each with its first step and how we'll know, worded exactly
 * as saved — so Ask Hakken gives the same advice as the screens and reports,
 * adds detail when asked and never contradicts them.
 */
export const insightsInternal = internalQuery({
  args: { ...companyArg, website: v.string() },
  handler: async (ctx, args) => {
    const found = await holdFor(ctx, args.companyId, args.website);
    if ("problem" in found) return { ok: false, problem: found.problem };
    const holdId = found.held.hold._id;
    const week = await ctx.db.query("insightWeeks").withIndex("by_hold_week", (q) => q.eq("companyWebsiteId", holdId)).order("desc").first();
    if (!week) return { ok: true, website: found.held.summary.host, none: "Insights hasn't read this website yet: its first week's findings come with the team's next run." };
    const findings = (await ctx.db.query("insightFindings").withIndex("by_hold_week", (q) => q.eq("companyWebsiteId", holdId).eq("week", week.week)).take(INSIGHT_FINDINGS_READ))
      .filter((finding) => finding.status === "PUBLISHED")
      .sort((a, b) => a.rank - b.rank);
    // Earlier weeks' findings still open — published, not yet checked — as the Findings screens still show them (phase 5).
    const earlier = (await ctx.db.query("insightFindings").withIndex("by_hold_week", (q) => q.eq("companyWebsiteId", holdId).lt("week", week.week)).order("desc").take(EARLIER_READ))
      .filter((finding) => finding.status === "PUBLISHED" && !finding.outcome)
      .slice(0, EARLIER_KEPT);
    const report = await ctx.db.query("insightReports").withIndex("by_hold_kind_period", (q) => q.eq("companyWebsiteId", holdId).eq("kind", "MONTHLY")).order("desc").first().catch(() => null);
    return {
      ok: true,
      website: found.held.summary.host,
      rule: "These are Insights' findings, as the team wrote and the Editor checked them. Give them as written, with the way to each; add detail when asked, never different advice, and never a figure that isn't here.",
      week: week.week,
      verdict: week.verdict,
      findings: findings.map((finding) => ({
        headline: finding.headline,
        story: finding.story,
        do_first: finding.action,
        how_we_will_know: finding.howWeKnow,
        check_on: finding.checkOn ?? null,
        how_it_is_checked: checkForAssistant(finding.clock, finding.progress, finding.checkOn),
        sure: finding.sure,
        link: `/app/insights/findings/${finding._id}`,
      })),
      earlierStillOpen: earlier.map((finding) => ({
        week: finding.week, headline: finding.headline, do_first: finding.action, check_on: finding.checkOn ?? null,
        how_it_is_checked: checkForAssistant(finding.clock, finding.progress, finding.checkOn),
        ...(finding.actedAt ? { acted_on: new Date(finding.actedAt).toISOString().slice(0, 10) } : {}),
        link: `/app/insights/findings/${finding._id}`,
      })),
      ...(report?.body ? { month: { title: report.title, headline: report.body.headline, link: `/app/insights/reports/${report._id}` } } : {}),
      // Every group of competing pages as the Keyword cannibalisation specialist decided it, not only the ones written up (12 Oct 2026).
      cannibalisation: competingForAssistant((await ctx.db.query("insightCompetingGroups").withIndex("by_hold_rank", (q) => q.eq("companyWebsiteId", holdId)).take(COMPETING_READ)).map((row) => ({ ...row.group, summary: summaryOf(row.group, row) }))),
      // What each screen's box says, as its specialist wrote it (insights-one-voice-plan.md phase 4).
      screens: boxesForAssistant(await boxesOf(ctx, holdId)),
      // Strategy's call for each service, as the week keeps it (insights-one-voice-plan.md phase 3).
      strategy: servicesForAssistant(week.summary?.services ?? []),
      // Every page's verdict to act on, as Page decisions keeps it (insights-one-voice-plan.md phase 2).
      pageDecisions: pageDecisionsForAssistant((await ctx.db.query("insightPageDecisions").withIndex("by_hold_part", (q) => q.eq("companyWebsiteId", holdId)).take(PAGE_DECISION_PARTS)).flatMap((row) => row.decisions)),
      links: { summary: "/app/insights/summary", thisWeek: "/app/insights/this-week", strategy: "/app/insights/strategy", pagePlan: "/app/insights/page-plan" },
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
        kind: entry.summary.relationship === "OWNED" ? "the company's own" : `a competitor of ${entry.summary.ofHost ?? "the company"}`,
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
        problem: `Search Console covers the company's own websites only: Google gives those figures to a website's owner, and ${found.held.summary.host} is a competitor. Its rankings, linking websites and AI answers can still be read: from its Sites overview and its AI answers.`,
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
