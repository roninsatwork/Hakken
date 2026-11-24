import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { ToolHandlerExecutionInput } from "./aiToolExecutionService";
import { shiftDay } from "./searchConsoleDays";
import { reportCount, reportTitle, weekdayOf } from "./utils/hakkenReports";
import { answerTitle, engineName, engineOf, rankingTitle, type AiEngine } from "./utils/hakkenWatches";
import { TRIAL_DAYS, pathOf, settledDay, taskTitle, trialOf, usualOf, type TaskCondition, type TaskMeasure } from "./utils/hakkenTaskRules";
import { DEFAULT_TASK_TIME_ZONE, dayIn, taskTimeOfDay } from "./utils/hakkenTaskTiming";
import { analyticsChartFor, analyticsGroupsChartFor } from "./assistantChartHandlers";
import { sourceOfLook, type GroupChartBy, type GroupChartKind, type GroupMeasure, type GroupSource } from "./utils/assistantGroupCharts";
import { CHART_MARK } from "./utils/assistantCharts";
import { chartReportTitle } from "./utils/hakkenChartReport";
import { generativeMentionsPath } from "./utils/generativeSearchPaths";

/**
 * The Assistant's Hakken task tools (docs/plans/active/hakken-tasks-plan.md,
 * item 1.2), registered with the rest in `aiToolExecutionService.ts`. None of
 * them changes anything: a new alert, and pausing, resuming or deleting one,
 * are proposed — written onto the reply with two buttons — and happen only
 * when the person taps yes (`hakkenTasks.answerProposal`). So they are reads,
 * a member's to make for their own tasks, and every one is the run's owner's:
 * the person in the conversation, never one the model names.
 */

const NO_COMPANY = { ok: false, problem: "This conversation belongs to no company, so there's nothing to keep an eye on here." };
const NO_PERSON = { ok: false, problem: "Tasks are set up by a signed-in person, in their own conversation." };

const OPS = new Set(["below", "above", "dropBy", "riseBy"]);
const CHANGES: Record<string, "PAUSE" | "RESUME" | "DELETE"> = { pause: "PAUSE", resume: "RESUME", delete: "DELETE" };

function text(args: Record<string, unknown>, key: string): string | undefined {
  const value = args[key];
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function number(args: Record<string, unknown>, key: string): number | undefined {
  const value = args[key];
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

/** The rule from the model's words, or what is missing from it. */
function ruleOf(args: Record<string, unknown>): { measure: TaskMeasure; condition: TaskCondition } | { problem: string } {
  const measure = (text(args, "measure") ?? "visitors") as TaskMeasure;
  if (measure !== "visitors" && measure !== "impressions") return { problem: "Alerts can watch visitors from Google or how often the page shows up in Google (impressions)." };
  const op = text(args, "when");
  if (!op || !OPS.has(op)) return { problem: "Say when to tell them: below or above a number, or dropBy or riseBy a percentage of its usual day." };
  const value = number(args, "value");
  if (value === undefined || value <= 0) return { problem: "Say the number or percentage the alert is about." };
  if (op === "dropBy" && value > 100) return { problem: "A drop can be at most 100%." };
  const days = Math.min(14, Math.max(1, Math.round(number(args, "days") ?? 1)));
  return { measure, condition: { op: op as TaskCondition["op"], value, days } };
}

/**
 * The day a chart goes, from the model's words: once on today, tomorrow or a date, or every week on a weekday.
 * Today and tomorrow are the default time zone's (the person's own is known only on their yes).
 */
function chartDay(day: string | undefined, every: "once" | "week", weekday: unknown): { sendOn?: string; weekday: number } | { problem: string } {
  if (every === "week") return { weekday: weekdayOf(weekday ?? day) };
  const today = dayIn(Date.now(), DEFAULT_TASK_TIME_ZONE);
  const said = (day ?? "tomorrow").toLowerCase();
  const sendOn = said === "today" ? today : said === "tomorrow" ? shiftDay(today, 1) : /^\d{4}-\d{2}-\d{2}$/.test(said) ? said : null;
  if (!sendOn) return { problem: "Say the day it goes: today, tomorrow or a date as YYYY-MM-DD; or every: week with a weekday." };
  if (sendOn < today) return { problem: `${sendOn} has passed; today is ${today}.` };
  if (sendOn > shiftDay(today, 366)) return { problem: "A chart can be set up to a year ahead." };
  const noon = new Date(`${sendOn}T12:00:00Z`).getUTCDay();
  return { sendOn, weekday: noon === 0 ? 7 : noon };
}

/** How a new task tells its owner: the bell, email unless they turned it off, and Telegram once they have linked it (item 6.1). */
async function channelsOf(ctx: ToolHandlerExecutionInput["ctx"], userId: Id<"users">) {
  const telegram = await ctx.runQuery(internal.telegram.userLinkInternal, { userId });
  // By email only while they get Hakken tasks emails (outbox-and-preferences-plan.md, B2).
  const email = await ctx.runQuery(internal.readerPreferences.isEmailOnInternal, { userId, communication: "HAKKEN_TASKS" });
  return { bell: true, email, telegram: telegram !== null };
}

/** What each kind of task work costs, for the offer to say before the yes (Credit prices). */
async function pricesOf(ctx: ToolHandlerExecutionInput["ctx"]) {
  return await ctx.runQuery(internal.hakkenTaskCredits.taskPricesInternal, {});
}

export const ASSISTANT_TASK_HANDLERS: Record<string, (input: ToolHandlerExecutionInput) => Promise<unknown>> = {
  /**
   * A new alert, written out for a yes: its website or page, its rule, its
   * time, and — tried on the last four settled weeks before it starts — its
   * usual day and how often it would have told them.
   */
  "assistant.tasks.propose": async (input) => {
    if (!input.companyId) return NO_COMPANY;
    if (!input.userId) return NO_PERSON;
    const website = text(input.args, "website");
    if (!website) return { ok: false, problem: "Say which of the company's websites the alert is for." };
    const rule = ruleOf(input.args);
    if ("problem" in rule) return { ok: false, problem: rule.problem };
    const page = text(input.args, "page");

    const resolved = await input.ctx.runQuery(internal.hakkenTaskFigures.resolveTargetInternal, {
      companyId: input.companyId, website, ...(page ? { page } : {}),
    });
    if (!resolved.ok) return { ok: false, problem: resolved.problem };
    const to = settledDay(Date.now(), resolved.newestDay);
    const from = shiftDay(to, -(TRIAL_DAYS - 1));
    // Tried on every country's page figures, as the Watcher judges the alert (`targetDaysInternal`).
    const read = await input.ctx.runAction(internal.hakkenTaskFigures.targetDaysInternal, {
      companyId: input.companyId, target: resolved.target, from, to, countries: "EVERY",
    });
    if (!read.ok) return { ok: false, problem: read.problem };

    const days = read.days.map((day) => ({ day: day.day, value: rule.measure === "visitors" ? day.clicks : day.impressions }));
    const usual = usualOf(days.map((day) => day.value));
    const trial = trialOf(days, rule.condition, usual);
    const title = taskTitle({ website: resolved.target.website, ...(resolved.target.page ? { page: resolved.target.page } : {}), measure: rule.measure, condition: rule.condition });
    return {
      ok: true,
      website: resolved.target.website,
      from,
      to,
      link: `/app/search-console/${resolved.target.companyWebsiteId}${resolved.target.page ? "/pages" : ""}`,
      usualDay: usual,
      wouldHaveToldThem: `${trial.tells} of the last ${trial.of} days`,
      note:
        "The task is written out under your reply with two buttons, “Yes, start watching” and “Not now”; nothing starts until they tap yes. In one or two warm sentences, say what you found (its usual day, how often it would have told them) and that they just need to say yes. Don't repeat the task's lines.",
      proposal: {
        action: "CREATE",
        status: "PENDING",
        title,
        measure: rule.measure,
        target: resolved.target,
        condition: rule.condition,
        ...(usual !== null ? { usual } : {}),
        timeOfDay: taskTimeOfDay(text(input.args, "time")),
        channels: await channelsOf(input.ctx, input.userId),
        price: (await pricesOf(input.ctx)).taskAlerts,
        trial,
      },
    };
  },

  /**
   * A weekly report, written out for a yes (item 4.1): the pages of one of the
   * company's websites that lost, or gained, the most visitors, every week on
   * its day at its owner's time — with what it would hold this week.
   */
  "assistant.tasks.proposeReport": async (input) => {
    if (!input.companyId) return NO_COMPANY;
    if (!input.userId) return NO_PERSON;
    const website = text(input.args, "website");
    if (!website) return { ok: false, problem: "Say which of the company's websites the report is for." };
    if ((text(input.args, "measure") ?? "visitors") !== "visitors") {
      return { ok: false, problem: "Reports compare visitors from Google for now; impressions are coming. Offer the visitors report instead." };
    }
    const direction: "lost" | "gained" = text(input.args, "direction") === "gained" ? "gained" : "lost";
    const report = { look: "pagesChange" as const, direction, count: reportCount(input.args.count), every: "week" as const, weekday: weekdayOf(input.args.weekday) };

    const resolved = await input.ctx.runQuery(internal.hakkenTaskFigures.resolveTargetInternal, { companyId: input.companyId, website });
    if (!resolved.ok) return { ok: false, problem: resolved.problem };
    const now = await input.ctx.runQuery(internal.hakkenStatReporter.reportPreviewInternal, {
      companyWebsiteId: resolved.target.companyWebsiteId, direction, count: report.count,
    });
    const link = `/app/search-console/${resolved.target.companyWebsiteId}/pages`;
    return {
      ok: true,
      website: resolved.target.website,
      ...(now ? { from: now.from, to: now.to, thisWeek: now.pages.map((page) => ({ page: pathOf(page.page), visitors: page.now, change: page.change })) } : {}),
      link,
      note:
        "The report is written out under your reply with two buttons, “Yes, send it” and “Not now”; nothing is sent until they tap yes. In one or two warm sentences, say what this week's would show and that they just need to say yes. Don't repeat the report's lines.",
      proposal: {
        action: "CREATE",
        status: "PENDING",
        title: reportTitle(report, "visitors"),
        measure: "visitors",
        target: resolved.target,
        report,
        timeOfDay: taskTimeOfDay(text(input.args, "time")),
        channels: await channelsOf(input.ctx, input.userId),
        price: (await pricesOf(input.ctx)).taskReports,
      },
    };
  },

  /**
   * A chart sent at a time, written out for a yes (sees-side-panel-plan-2026-10-31.md, phase 5; Anthony: "send me a
   * chart at 10am tomorrow with my new conversion rates … this is handle tasks"): Google Analytics' visits,
   * conversions or the share of visits that converted, once on a day or every week, with the chart as it would be
   * today drawn under the offer. Its day is worked out in the default time zone; the yes keeps the person's own.
   */
  "assistant.tasks.proposeChartReport": async (input) => {
    if (!input.companyId) return NO_COMPANY;
    if (!input.userId) return NO_PERSON;
    const every: "once" | "week" = text(input.args, "every") === "week" ? "week" : "once";
    const when = chartDay(text(input.args, "day"), every, input.args.weekday);
    if ("problem" in when) return { ok: false, problem: when.problem };
    const period = text(input.args, "period") ?? (every === "week" ? "lastWeek" : "lastMonth");
    const kind = text(input.args, "kind");
    // A chart of groups — bars, stacked bars, a pie, a scatter or a grid (ask-hakken-every-chart-plan-2026-10-31.md) —
    // or a line a day.
    type Found = Awaited<ReturnType<typeof analyticsChartFor>> & { ok: true };
    type Offered = Pick<Found, "siteId" | "host" | "period" | "event" | "chart" | "answer"> & { measure: GroupMeasure; kind?: GroupChartKind; by?: GroupChartBy; source?: Exclude<GroupSource, "analytics"> };
    let found: Offered;
    // Bing, Clarity and Visibility are charts of groups whatever kind is said.
    if ((kind && kind !== "line") || ["bing", "clarity", "visibility"].includes(text(input.args, "lookup") ?? "")) {
      const groups = await analyticsGroupsChartFor({ ...input, args: { ...input.args, period } });
      if (!groups.ok) return { ok: false, problem: groups.problem };
      const source = sourceOfLook(groups.chart.look);
      found = {
        ...groups, measure: groups.chart.measure, ...(groups.chart.event ? { event: groups.chart.event } : {}), kind: groups.chart.kind, by: groups.chart.by,
        ...(source !== "analytics" ? { source } : {}),
      };
    } else {
      const line = await analyticsChartFor({ ...input, args: { ...input.args, period } });
      if (!line.ok) return { ok: false, problem: line.problem };
      found = line;
    }
    const report = {
      look: "analyticsChart" as const,
      measure: found.measure,
      ...(found.event ? { event: found.event } : {}),
      period: found.period,
      every,
      weekday: when.weekday,
      ...(when.sendOn ? { sendOn: when.sendOn } : {}),
      ...(found.kind && found.by ? { kind: found.kind, by: found.by } : {}),
      ...(found.source ? { source: found.source } : {}),
    };
    const { chart, answer } = found;
    return {
      ...answer,
      note:
        `The chart is written out under your reply for a yes, with two buttons, “Yes, send it” and “Not now”; nothing is sent until they tap yes. When it is sent it covers ${found.period} as of that day, so its figures will be newer than today's. Above it is the chart as it would look today: write ${CHART_MARK} on a line of its own where it belongs. In one or two warm sentences, say what today's shows and that they just need to say yes. Don't repeat the offer's lines.`,
      chart,
      proposal: {
        action: "CREATE",
        status: "PENDING",
        title: chartReportTitle(report),
        target: { companyWebsiteId: found.siteId, website: found.host },
        report,
        timeOfDay: taskTimeOfDay(text(input.args, "time")),
        channels: await channelsOf(input.ctx, input.userId),
        price: (await pricesOf(input.ctx)).taskReports,
      },
    };
  },

  /**
   * An alert on an AI engine's answers to one of the company's tracked
   * questions, written out for a yes (item 4.3), with how its newest answer
   * treated them. Tracked questions only: asking a new one would spend.
   */
  "assistant.tasks.proposeAnswerAlert": async (input) => {
    if (!input.companyId) return NO_COMPANY;
    if (!input.userId) return NO_PERSON;
    const website = text(input.args, "website");
    const question = text(input.args, "question");
    if (!website || !question) return { ok: false, problem: "Say which of the company's websites, and which of its tracked questions." };
    const found = await input.ctx.runQuery(internal.hakkenWatchFigures.trackedQuestionInternal, { companyId: input.companyId, website, question });
    if (!found.ok) return { ok: false, problem: found.problem };
    const engine = engineOf(text(input.args, "engine"));
    // A tracked question is asked only of its engines; a new one is asked of this engine alone.
    if (!found.adds && found.engines && !found.engines.includes(engine)) {
      return { ok: false, problem: `${engineName(engine)} isn't asked “${found.text}”. It's asked of: ${found.engines.map((each) => engineName(each as AiEngine)).join(", ")}.` };
    }
    const said = text(input.args, "watch");
    const watch = said === "notNamed" || said === "warnedAgainst" ? said : "notRecommended";
    const answer = { prompt: found.text, engine, watch } as const;
    const now = await input.ctx.runQuery(internal.hakkenWatchFigures.answerNowInternal, {
      companyId: input.companyId, companyWebsiteId: found.target.companyWebsiteId, prompt: found.text, engine,
    });
    return {
      ok: true,
      website: found.target.website,
      ...(found.adds ? { notTrackedYet: `It isn't tracked yet: the yes adds it, and each time it's asked costs about ${found.adds.credits} credit${found.adds.credits === 1 ? "" : "s"}.` } : {}),
      ...(now ? { newestAnswer: { day: now.day, treatedThem: now.stance } } : { newestAnswer: "not answered yet" }),
      link: generativeMentionsPath(found.target.companyWebsiteId),
      note: "The alert is written out under your reply with “Yes, start watching” and “Not now”; nothing starts until they tap yes. In one warm sentence, say how its newest answer treated them (or that it isn't tracked yet and what that costs) and that they just need to say yes.",
      proposal: {
        action: "CREATE", status: "PENDING", title: answerTitle(answer), target: found.target, answer, ...(found.adds ? { adds: found.adds } : {}),
        timeOfDay: taskTimeOfDay(text(input.args, "time")), channels: await channelsOf(input.ctx, input.userId), price: (await pricesOf(input.ctx)).taskAlerts,
      },
    };
  },

  /** An alert on one of the company's tracked Google searches, written out for a yes (item 4.3). Tracked searches only. */
  "assistant.tasks.proposeRankingAlert": async (input) => {
    if (!input.companyId) return NO_COMPANY;
    if (!input.userId) return NO_PERSON;
    const website = text(input.args, "website");
    const search = text(input.args, "search");
    if (!website || !search) return { ok: false, problem: "Say which of the company's websites, and which of its tracked Google searches." };
    const found = await input.ctx.runQuery(internal.hakkenWatchFigures.trackedSearchInternal, { companyId: input.companyId, website, search });
    if (!found.ok) return { ok: false, problem: found.problem };
    const position = Math.min(100, Math.max(1, Math.round(number(input.args, "position") ?? 3)));
    const ranking = { keyword: found.text, op: text(input.args, "when") === "intoTop" ? "intoTop" : "outOfTop", position } as const;
    const now = await input.ctx.runQuery(internal.hakkenWatchFigures.rankingNowInternal, { companyWebsiteId: found.target.companyWebsiteId, keyword: found.text });
    return {
      ok: true,
      website: found.target.website,
      ...(found.adds ? { notTrackedYet: `It isn't tracked yet: the yes adds it, and each check costs about ${found.adds.credits} credit${found.adds.credits === 1 ? "" : "s"}.` } : {}),
      ...(now ? { newestCheck: { day: now.day, position: now.position ?? "not in Google's results" } } : { newestCheck: "not checked yet" }),
      link: `/app/sites/${found.target.companyWebsiteId}/keywords`,
      note: "The alert is written out under your reply with “Yes, start watching” and “Not now”; nothing starts until they tap yes. In one warm sentence, say where it stands now (or that it isn't tracked yet and what that costs) and that they just need to say yes.",
      proposal: {
        action: "CREATE", status: "PENDING", title: rankingTitle(ranking, found.target.website), target: found.target, ranking, ...(found.adds ? { adds: found.adds } : {}),
        timeOfDay: taskTimeOfDay(text(input.args, "time")), channels: await channelsOf(input.ctx, input.userId), price: (await pricesOf(input.ctx)).taskAlerts,
      },
    };
  },

  /**
   * "Find out why", written out for a yes (item 4.2): what to find out, on
   * which of the company's websites or pages. It costs model time, so it asks
   * first; on a yes the Research Agent looks in the background and writes up
   * what it found in this conversation.
   */
  "assistant.tasks.proposeResearch": async (input) => {
    if (!input.companyId) return NO_COMPANY;
    if (!input.userId) return NO_PERSON;
    const question = text(input.args, "question");
    if (!question) return { ok: false, problem: "Say what to find out, in their words: why the page dropped, why the website lost visitors." };
    const website = text(input.args, "website");
    const page = text(input.args, "page");
    if (website) {
      const found = await input.ctx.runQuery(internal.assistantReads.websitesInternal, { companyId: input.companyId });
      const host = website.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, "").toLowerCase();
      if (!found.websites.some((entry: { website: string }) => entry.website.toLowerCase() === host)) {
        return { ok: false, problem: `${website} isn't one of this company's websites. Its websites are: ${found.websites.map((entry: { website: string }) => entry.website).join(", ") || "none yet"}.` };
      }
    }
    return {
      ok: true,
      note:
        "The offer is written out under your reply with “Yes, find out” and “Not now”: nothing is looked into until they tap yes, and then it takes a few minutes and lands here. In one warm sentence, say you can look into it and they just need to say yes. Don't start looking yourself.",
      proposal: {
        action: "RESEARCH",
        status: "PENDING",
        title: question.slice(0, 300),
        research: { question: question.slice(0, 500), ...(website ? { website } : {}), ...(page ? { page } : {}) },
        price: (await pricesOf(input.ctx)).taskResearch,
      },
    };
  },

  /** The person's own tasks, with each one's id for a change. */
  "assistant.tasks.list": async (input) => {
    if (!input.companyId) return NO_COMPANY;
    if (!input.userId) return NO_PERSON;
    const tasks = await input.ctx.runQuery(internal.hakkenTasks.listForOwnerInternal, { userId: input.userId, companyId: input.companyId });
    return {
      ok: true,
      tasks: tasks.map((task) => ({ taskId: task.taskId, title: task.title, state: task.state === "ON" ? "on" : task.state === "PAUSED" ? "paused" : "paused: needs them to look at it", time: task.timeOfDay })),
      link: "/app/hakken-tasks",
    };
  },

  /** Pausing, resuming or deleting one of the person's own, written out for a yes. */
  "assistant.tasks.change": async (input) => {
    if (!input.companyId) return NO_COMPANY;
    if (!input.userId) return NO_PERSON;
    const action = CHANGES[text(input.args, "change") ?? ""];
    if (!action) return { ok: false, problem: "Say whether to pause, resume or delete the task." };
    const taskId = text(input.args, "taskId");
    const task = taskId
      ? await input.ctx.runQuery(internal.hakkenTasks.ownTaskInternal, { userId: input.userId, companyId: input.companyId, taskId })
      : null;
    if (!task) return { ok: false, problem: "That isn't one of their tasks. List their tasks first and use its taskId." };
    return {
      ok: true,
      note: "The change is written out under your reply with two buttons; nothing changes until they tap yes. Say so in one short sentence.",
      proposal: { action, status: "PENDING", title: task.title, taskId: task.taskId },
    };
  },
};
