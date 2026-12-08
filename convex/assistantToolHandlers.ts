import type { FunctionArgs } from "convex/server";
import { internal } from "./_generated/api";
import type { ToolHandlerExecutionInput } from "./aiToolExecutionService";
import { ANALYTICS_SCREENS, LIST_ORDER_NAMES, analyticsPartsOf, type AllPagesOrder, type CampaignOrder, type ChannelOrder, type FunnelOrder, type ServiceOrder } from "./utils/analyticsScreens";
import { PAGE_MOVES, type PageMove } from "./utils/pageMoves";
import { BING_SCREENS } from "./utils/bingScreens";
import { SEARCH_CONSOLE_SCREENS } from "./utils/searchConsoleAskScreens";
import { VISIBILITY_SCREENS } from "./utils/visibilityAskScreens";
import { OPENING_PERIOD, isCalendarPeriod, type CalendarPeriod } from "./utils/calendarPeriods";
import { CREDIT_SECTIONS, type CreditSection } from "./creditKinds";
import { RESEARCH_SCREENS } from "./utils/sees/eyeData/keywordResearch";

/**
 * The Assistant's company-figure reads, as tool handlers
 * (docs/plans/active/assistant-foundation-plan.md, item 7), registered with
 * the rest in `aiToolExecutionService.ts`'s allowlist. Their own file only to
 * keep that one a size one can hold in mind.
 */

/** What the company-figure tools say in a conversation that belongs to no company. */
const NO_COMPANY_FIGURES = {
  ok: false,
  problem: "This conversation belongs to no company, so there are no company figures to read.",
};

/**
 * Search Console and Bing are read over the screens' calendar periods. A conversation set up before they came may
 * still ask in days: the nearest period stands in — last week, the last 2 weeks, last month, or the last 3, 6 or 12 months.
 */
function periodArg(args: Record<string, unknown>): CalendarPeriod {
  const period = optionalStringArg(args, "period");
  if (period && isCalendarPeriod(period)) return period;
  const days = numberArg(args, "days");
  if (days === undefined) return OPENING_PERIOD;
  return days <= 7 ? "lastWeek" : days <= 14 ? "last2Weeks" : days <= 31 ? "lastMonth" : days <= 92 ? "last3Months" : days <= 184 ? "last6Months" : "last12Months";
}


function stringArg(args: Record<string, unknown>, key: string) {
  const value = args[key];
  return typeof value === "string" ? value.trim() : "";
}

function optionalStringArg(args: Record<string, unknown>, key: string) {
  const value = args[key];
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined;
}

function numberArg(args: Record<string, unknown>, key: string) {
  const value = args[key];
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

export const ASSISTANT_FIGURE_HANDLERS: Record<string, (input: ToolHandlerExecutionInput) => Promise<unknown>> = {
  /**
   * The company's own figures (docs/plans/active/assistant-foundation-plan.md,
   * item 7): its websites, a website's overview, its Search Console figures,
   * its AI answers, its open tasks. Each reads through the function its screen
   * reads through (`assistantReads.ts`), for the conversation's company — the
   * run's, never one the model names — and a conversation with no company has
   * no company figures, which the answer says rather than failing.
   */
  "assistant.websites": async (input) => {
    if (!input.companyId) return NO_COMPANY_FIGURES;
    return await input.ctx.runQuery(internal.assistantReads.websitesInternal, { companyId: input.companyId });
  },
  "assistant.site.overview": async (input) => {
    if (!input.companyId) return NO_COMPANY_FIGURES;
    // One Visibility screen, read through its own reads (ask-hakken-every-chart-page-plan-2026-11-03.md, section 10),
    // where the model names one; the website's headline figures, as before, where it names none.
    const screen = optionalStringArg(input.args, "screen");
    if (screen) {
      if (!(VISIBILITY_SCREENS as readonly string[]).includes(screen)) return { ok: false, problem: `screen must be one of: ${VISIBILITY_SCREENS.join(", ")}.` };
      const rival = optionalStringArg(input.args, "rival");
      return await input.ctx.runQuery(internal.assistantVisibilityReads.visibilityScreenInternal, {
        companyId: input.companyId,
        website: stringArg(input.args, "website"),
        screen: screen as (typeof VISIBILITY_SCREENS)[number],
        period: periodArg(input.args),
        ...(rival ? { rival } : {}),
      });
    }
    return await input.ctx.runQuery(internal.assistantReads.siteOverviewInternal, {
      companyId: input.companyId,
      website: stringArg(input.args, "website"),
    });
  },
  "assistant.searchConsole": async (input) => {
    if (!input.companyId) return NO_COMPANY_FIGURES;
    // One Search Console screen, read through its own read (ask-hakken-every-chart-page-plan-2026-11-03.md, section 6),
    // where the model names one; the website's totals, as before, where it names none.
    const screen = optionalStringArg(input.args, "screen");
    if (screen) {
      if (!(SEARCH_CONSOLE_SCREENS as readonly string[]).includes(screen)) return { ok: false, problem: `screen must be one of: ${SEARCH_CONSOLE_SCREENS.join(", ")}.` };
      const key = optionalStringArg(input.args, "key");
      const search = optionalStringArg(input.args, "search");
      return await input.ctx.runQuery(internal.assistantSearchConsoleReads.searchConsoleScreenInternal, {
        companyId: input.companyId,
        website: stringArg(input.args, "website"),
        screen: screen as (typeof SEARCH_CONSOLE_SCREENS)[number],
        period: periodArg(input.args),
        ...(key ? { key } : {}),
        ...(search ? { search } : {}),
      });
    }
    const page = optionalStringArg(input.args, "page");
    return await input.ctx.runQuery(internal.assistantReads.searchConsoleInternal, {
      companyId: input.companyId,
      website: stringArg(input.args, "website"),
      period: periodArg(input.args),
      ...(page ? { page } : {}),
    });
  },
  "assistant.ai.mentions": async (input) => {
    if (!input.companyId) return NO_COMPANY_FIGURES;
    const question = optionalStringArg(input.args, "question");
    return await input.ctx.runQuery(internal.assistantReads.aiMentionsInternal, {
      companyId: input.companyId,
      website: stringArg(input.args, "website"),
      ...(question ? { question } : {}),
    });
  },
  /** Generative Search's Buyer questions, through the pages' own reads (generative-search-buyer-questions-plan-2026-12-04.md, B6). */
  "assistant.buyerQuestions": async (input) => {
    if (!input.companyId) return NO_COMPANY_FIGURES;
    const question = optionalStringArg(input.args, "question");
    return await input.ctx.runQuery(internal.assistantReads.buyerQuestionsInternal, {
      companyId: input.companyId,
      website: stringArg(input.args, "website"),
      ...(question ? { question } : {}),
    });
  },
  "assistant.advice.read": async (input) => {
    if (!input.companyId) return NO_COMPANY_FIGURES;
    return await input.ctx.runQuery(internal.assistantReads.adviceInternal, {
      companyId: input.companyId,
      website: stringArg(input.args, "website"),
    });
  },
  /**
   * Every Google Analytics screen of the company's own websites, and Live
   * (docs/plans/active/google-analytics-plan.md §18.6.8): read through the
   * screens' own reads (`assistantAnalyticsReads.ts`).
   */
  "assistant.googleAnalytics": async (input) => {
    if (!input.companyId) return NO_COMPANY_FIGURES;
    const screen = stringArg(input.args, "screen");
    if (!(ANALYTICS_SCREENS as readonly string[]).includes(screen)) {
      return { ok: false, problem: `screen must be one of: ${ANALYTICS_SCREENS.join(", ")}.` };
    }
    const device = optionalStringArg(input.args, "device");
    const list = optionalStringArg(input.args, "list");
    const country = optionalStringArg(input.args, "country");
    const key = optionalStringArg(input.args, "key");
    const search = optionalStringArg(input.args, "search");
    const order = optionalStringArg(input.args, "order");
    const classification = optionalStringArg(input.args, "classification");
    const move = optionalStringArg(input.args, "move");
    const cameFrom = optionalStringArg(input.args, "cameFrom");
    const asked: FunctionArgs<typeof internal.assistantAnalyticsReads.googleAnalyticsInternal> = {
      companyId: input.companyId,
      website: stringArg(input.args, "website"),
      screen: screen as (typeof ANALYTICS_SCREENS)[number],
      period: periodArg(input.args),
      ...(device === "desktop" || device === "mobile" || device === "tablet" ? { device } : {}),
      ...(country ? { country: country.toLowerCase() } : {}),
      ...(key ? { key } : {}),
      ...(search ? { search } : {}),
      ...((LIST_ORDER_NAMES as readonly string[]).includes(order ?? "") ? { order: order as AllPagesOrder | FunnelOrder | CampaignOrder | ChannelOrder | ServiceOrder } : {}),
      ...(classification ? { classification } : {}),
      ...((PAGE_MOVES as readonly string[]).includes(move ?? "") ? { move: move as PageMove } : {}),
      ...(input.args.everyPage === true ? { everyPage: true } : {}),
      ...(cameFrom ? { cameFrom } : {}),
      ...(list === "visitorType" || list === "browser" || list === "system" || list === "age" || list === "gender" || list === "interest" ? { list } : {}),
    };
    const answer = await input.ctx.runQuery(internal.assistantAnalyticsReads.googleAnalyticsInternal, asked);
    // Overview's page panels, and a page's boxes and story, are reads of their own, as on the screen
    // (`analyticsPartsOf`); a page's are asked by the page the first read found, so they never look for it again.
    const parts = analyticsPartsOf(screen);
    if (parts.length === 0 || !answer.ok) return answer;
    const found = "pageKey" in answer && typeof answer.pageKey === "string" ? { key: answer.pageKey } : {};
    const more = await Promise.all(parts.map((part) => input.ctx.runQuery(internal.assistantAnalyticsReads.googleAnalyticsInternal, { ...asked, ...found, part })));
    return Object.assign({}, answer, ...more) as typeof answer;
  },
  /** Every Bing Webmaster screen (bing-webmaster-plan.md BW13), through the screens' own reads (`assistantBingReads.ts`). */
  "assistant.bingWebmaster": async (input) => {
    if (!input.companyId) return NO_COMPANY_FIGURES;
    const screen = stringArg(input.args, "screen");
    if (!(BING_SCREENS as readonly string[]).includes(screen)) {
      return { ok: false, problem: `screen must be one of: ${BING_SCREENS.join(", ")}.` };
    }
    const search = optionalStringArg(input.args, "search");
    return await input.ctx.runQuery(internal.assistantBingReads.bingWebmasterInternal, {
      companyId: input.companyId,
      website: stringArg(input.args, "website"),
      screen: screen as (typeof BING_SCREENS)[number],
      period: periodArg(input.args),
      ...(search ? { search } : {}),
    });
  },
  "assistant.googleAnalytics.live": async (input) => {
    if (!input.companyId) return NO_COMPANY_FIGURES;
    const device = optionalStringArg(input.args, "device");
    const list = optionalStringArg(input.args, "list");
    return await input.ctx.runAction(internal.assistantAnalyticsReads.googleAnalyticsLiveInternal, {
      companyId: input.companyId,
      website: stringArg(input.args, "website"),
      ...(device === "desktop" || device === "mobile" || device === "tablet" ? { device } : {}),
      ...(list === "pages" || list === "places" || list === "devices" || list === "events" ? { list } : {}),
    });
  },
  "assistant.tasks.open": async (input) => {
    if (!input.companyId) return NO_COMPANY_FIGURES;
    return await input.ctx.runQuery(internal.assistantReads.openTasksInternal, { companyId: input.companyId });
  },
  /**
   * Keyword research's seven pages, through the pages' own reads (keyword-research-ask-hakken-plan-2026-12-03.md): only
   * what is saved, never a lookup bought, never money.
   */
  "assistant.keywordResearch": async (input) => {
    if (!input.companyId) return NO_COMPANY_FIGURES;
    const screen = stringArg(input.args, "screen");
    if (!(RESEARCH_SCREENS as readonly string[]).includes(screen)) return { ok: false, problem: `screen must be one of: ${RESEARCH_SCREENS.join(", ")}.` };
    const key = optionalStringArg(input.args, "key");
    const website = optionalStringArg(input.args, "website");
    const competitor = optionalStringArg(input.args, "competitor");
    return await input.ctx.runQuery(internal.assistantKeywordResearchReads.keywordResearchScreenInternal, {
      companyId: input.companyId,
      screen: screen as (typeof RESEARCH_SCREENS)[number],
      ...(key ? { key } : {}),
      ...(website ? { website } : {}),
      ...(competitor ? { competitor } : {}),
    });
  },
  /** The company's credits, as its Usage pages show them (usage-for-clients-plan-2026-11-23.md). */
  "assistant.usage.read": async (input) => {
    if (!input.companyId) return NO_COMPANY_FIGURES;
    const section = optionalStringArg(input.args, "section");
    const month = optionalStringArg(input.args, "month");
    const website = optionalStringArg(input.args, "website");
    return await input.ctx.runQuery(internal.creditUsageAssistant.usageForAssistantInternal, {
      companyId: input.companyId,
      ...(month ? { month } : {}),
      ...(section && (CREDIT_SECTIONS as readonly string[]).includes(section) ? { section: section as CreditSection } : {}),
      ...(website ? { website } : {}),
    });
  },
};
