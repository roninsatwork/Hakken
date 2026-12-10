import { v } from "convex/values";
import { internalQuery } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { creditDayOf, creditMonthNamed, creditMonthOf, type CreditKind, type CreditSection } from "./creditKinds";
import { creditSectionValidator } from "./creditSchema";
import { readUsageSummary, statementLines } from "./creditUsage";

/**
 * Ask Hakken's `read_usage` (docs/plans/active/usage-for-clients-plan-2026-11-23.md, "The eye and Ask Hakken"):
 * "Yes, include it" (Anthony, 2026-11-23). The month's credits by section, by website and by day, what's left, what's
 * booked, and the charges behind a section or a website, from the same reads the Usage pages use. Credits only: what
 * the work really cost never reaches it, as it never reaches the pages.
 */

/** Charges a section's or a website's answer lists at most: the newest. */
const CHARGES_LISTED = 25;
/** Lines read to find them, charges given back and runs still counted among them. */
const CHARGES_READ = 200;

/** What each section is, in plain words for the model, so it names them as the client's menu does. */
const SECTION_NAMES: Record<CreditSection, string> = {
  visibility: "Visibility",
  generativeSearch: "Generative Search",
  searchConsole: "Search Console",
  bingWebmaster: "Bing Webmaster",
  googleAnalytics: "Google Analytics",
  clarity: "Microsoft Clarity",
  insights: "Insights",
  dashboard: "Dashboard",
  assistant: "questions asked in this chat",
  mcp: "MCP: questions from ChatGPT and Claude",
  hakkenTasks: "tasks: alerts, weekly reports and find out why",
  keywordResearch: "Keyword research",
};

const KIND_NAMES: Record<CreditKind, string> = {
  rankings: "rankings checked",
  aiAnswers: "AI answers read",
  keywordResearch: "keyword research",
  siteAudit: "site audit",
  backlinks: "backlinks counted",
  assistant: "a question in this chat",
  taskAlerts: "a task alert",
  taskReports: "a weekly report",
  taskResearch: "find out why",
  sees: "a press of the eye",
  aiQuestions: "a question asked of AI assistants",
  questionChecks: "tracked AI searches checked",
  brandRadar: "Brand radar readings",
  chatApps: "an MCP question",
  autoClassify: "pages checked by Auto Classify",
  autoSetup: "websites added and set up",
  keyTopics: "times a website was read for its key topics",
};

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

export const usageForAssistantInternal = internalQuery({
  args: {
    companyId: v.id("companies"),
    month: v.optional(v.string()),
    section: v.optional(creditSectionValidator),
    website: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const thisMonth = creditMonthOf(now).month;
    const month = args.month && MONTH_PATTERN.test(args.month) && args.month <= thisMonth ? args.month : undefined;
    const summary = await readUsageSummary(ctx, args.companyId, month, now);
    const current = summary.today !== null;
    const used = summary.used + summary.counting;
    const host = args.website?.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "");
    const websiteRow = host ? summary.websites.find((row) => row.website?.host.toLowerCase().replace(/^www\./, "") === host) : undefined;

    const answer = {
      month: summary.month,
      used,
      ...(summary.counting > 0 ? { stillBeingCounted: summary.counting } : {}),
      monthBefore: { month: summary.previous.month, used: summary.previous.used },
      planCredits: summary.plan.granted,
      ...(current
        ? {
          leftNow: Math.max(0, summary.plan.left - summary.counting),
          unusedCreditsEnd: creditDayOf(summary.endsAt - 1),
          nextMonthCredits: summary.nextPlan,
        }
        : { endedUnused: Math.max(0, summary.plan.granted - summary.used) }),
      ...(summary.forecast
        ? {
          bookedToMonthEnd: summary.forecast.booked,
          usualPaceToMonthEnd: summary.forecast.pace,
          expectedLeftAtMonthEnd: summary.forecast.leftAtEnd,
          willRunOut: summary.forecast.leftAtEnd < 0,
        }
        : {}),
      ...(summary.owed > 0 ? { usedPastTheLastCredit: summary.owed } : {}),
      bySection: summary.sections.map((row) => ({
        section: row.section,
        name: SECTION_NAMES[row.section],
        credits: row.credits + row.counting,
        ...(row.pages > 0 ? { pagesTheEyeWasPressedOn: row.pages, presses: row.runs } : { runs: row.runs }),
      })),
      byWebsite: summary.websites.map((row) => ({
        website: row.website?.host ?? "not tied to a website",
        ...(row.website ? { relationship: row.website.relationship === "owned" ? "the company's own" : "a tracked website" } : {}),
        credits: row.credits + row.counting,
        monthBefore: row.previousCredits,
      })),
      busiestDays: summary.byDay
        .map((credits, index) => ({ day: `${summary.month}-${String(index + 1).padStart(2, "0")}`, credits }))
        .filter((day) => day.credits > 0)
        .sort((a, b) => b.credits - a.credits)
        .slice(0, 5),
      link: month ? `/app/usage?month=${summary.month}` : "/app/usage",
      ...(host && !websiteRow ? { websiteNotFound: `${args.website} used no credits in ${summary.month}, or isn't one of the company's websites.` } : {}),
    };

    if (!args.section && !websiteRow) return answer;
    const { startsAt, endsAt } = creditMonthNamed(summary.month);
    const websiteId = websiteRow?.website?.websiteId as Id<"websites"> | undefined;
    const section = args.section;
    const read = section
      ? ctx.db.query("creditCharges").withIndex("by_company_section_at", (q) => q.eq("companyId", args.companyId).eq("section", section).gte("at", startsAt).lt("at", endsAt))
      : ctx.db.query("creditCharges").withIndex("by_company_website_at", (q) => q.eq("companyId", args.companyId).eq("websiteId", websiteId).gte("at", startsAt).lt("at", endsAt));
    const rows = (await read.order("desc").take(CHARGES_READ))
      .filter((row) => row.entry === "charge" && (row.state === "charged" || row.state === "open") && (!websiteId || !section || row.websiteId === websiteId))
      .slice(0, CHARGES_LISTED);
    const lines = await statementLines(ctx, args.companyId, rows);
    const query = month ? `?month=${summary.month}&` : "?";
    return {
      ...answer,
      charges: lines.map((line) => ({
        when: new Date(line.at).toISOString().slice(0, 16).replace("T", " "),
        what: line.kind ? KIND_NAMES[line.kind] : "",
        ...(line.detail ? { about: line.detail.slice(0, 160) } : {}),
        ...(line.website ? { website: line.website.host } : {}),
        who: line.user ?? (line.how === "scheduled" ? "a schedule" : "automatic"),
        credits: line.out,
        ...(line.counting ? { stillBeingCounted: true } : {}),
      })),
      chargesLink: section ? `/app/usage/work${query}section=${section}` : `/app/usage/websites${query}website=${websiteId}`,
    };
  },
});
