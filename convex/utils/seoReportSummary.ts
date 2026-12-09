import type { Fact } from "./insightFacts";
import { factsByKey, fillFacts } from "./insightFacts";
import { typedNumbers } from "./insightEditor";
import { CONVERSIONS_RULE, keyedFaults, plainWordFaults } from "./answerRules";
import { MOST_READING_AGE, readingAge, writingFaults } from "./writingRules";
import { searchConsoleDates, type NowBefore, type SeoReportBody } from "./seoReportShape";
import { AI_ENGINE_NAMES, type AiEngine } from "../seoAiEngines";

/** An assistant as people write it; the report keeps its key. */
const assistantName = (engine: string) => AI_ENGINE_NAMES[engine as AiEngine] ?? engine;

/**
 * The SEO Report's summary, written last by the Insights: SEO Report Agent from the gathered figures alone
 * (insights-seo-report-plan-2026-12-07.md, phase 6). Every figure it uses is named by a key and filled in from what the
 * report gathered, as the eye's words are, so a number in the summary is the number saved. The four boxes beside it
 * show the headline figures, so the summary says what they mean and never repeats them (R20). No database here.
 */

/**
 * Hakken's reading age (AGENTS.md): every paragraph is aimed at 12 or under, and a paragraph over it is sent back to
 * be mended. After the last try, a summary whose only fault is a paragraph between 12 and the checks' line of 14
 * (`MOST_READING_AGE`) is kept, as every other agent's words are, and the run log says which paragraph and its age.
 * The dates every paragraph must name ("7 November to 6 December") count as hard words to the measure: Ronins' website's
 * rerun of 7 December 2026 ended 0.5 to 2.6 over 12 on all three tries, with nothing else wrong.
 */
export const SUMMARY_READING_AGE = 12;
export const FEWEST_PARAGRAPHS = 4;
export const MOST_PARAGRAPHS = 7;
const MOST_PARAGRAPH_CHARS = 420;
/**
 * The most figures a paragraph may name (Anthony, 2026-12-08: "fix the rules"). Ronins' website's report of 8 December
 * 2026 put five and six in a paragraph and never said what they meant.
 */
export const MOST_FIGURES = 3;
/** The pages that rose and fell most, given by name so each step can say where to work. */
const PAGES_TO_NAME = 3;
/** A count under this is too few to call a lead or a win: "Organic Search still led with 2 conversions" (8 December 2026). */
const SMALL_COUNT = 5;
/**
 * The summary's job, as the Head of Strategy is told it when it writes for Ask Hakken (ask-hakken-one-team-plan-2026-12-08.md,
 * A3). Until 8 December 2026 this was the SEO Report Agent's own brief.
 */
export const SEO_REPORT_TASK = [
  "You are writing the executive summary of the month's SEO report, as the agency account director would, for a business owner.",
  "Start with what matters most to the business: more or fewer people finding the website, and more or fewer of them getting in touch or buying.",
  "Say why it happened where the figures show it: a Google core update, pages that rose or fell, searches won or lost, AI assistants naming the website more or less.",
  "Set the website against its tracked websites where the leaderboards show a change.",
  "Pick the few figures that matter and say what each means for the business. Never list figures.",
  "End with what to do next on the website itself, in plain words.",
  "Write for the business owner at a reading age of 12: short sentences and plain words.",
].join("\n");

/** What the Head of Strategy's Instructions page shows as always added for the summary, read-only. */
export const SEO_REPORT_FIXED = [
  "Answer in JSON only: {\"paragraphs\": [\"…\", \"…\"]}.",
  `Write ${FEWEST_PARAGRAPHS} to ${MOST_PARAGRAPHS} short paragraphs, each one to three short sentences, for a business owner reading in two minutes.`,
  "Say what the month's figures mean and what to do next. The four boxes beside the summary show visits from Google and other search engines, conversions, Google clicks and AI answers, so never repeat those figures.",
  "Never type a number. Name a figure by its key in double square brackets, as [[pages.up]], and only a key you were given.",
  "Name the report's dates once, in the first sentence, as \"From 8 November to 7 December\". After that say \"these 30 days\" and \"the 30 days before\". Never name those dates again, and never write \"this month\", \"last month\" or \"the month before\".",
  "Name any other day as the facts name it, as 10 November, and only a day you were given.",
  "Write at a reading age of 12: short sentences and plain words. No dashes or colons joining two ideas, and no comma before the \"and\" that ends a list.",
  "Never send the reader to a page, a tab or a part of this report. Say what to do on the website itself.",
  "Say a change with \"than\", as \"fewer than the 30 days before\".",
  "A change key is how far a figure moved between the 30 days before and these. Write it with \"than\", as \"[[quickWins.change]] more than the 30 days before\". Never \"rose by [[quickWins.change]] in the 30 days before\", which says it rose during those days.",
  `Don't list figures. Use at most ${MOST_FIGURES} in a paragraph, and say what they mean for the business: more or fewer people finding the website, getting in touch or buying.`,
  "Never use a tool's own name for a figure, such as Volatility or Domain rank. Say what it means in plain words, as \"Google's results moved most on 10 November\".",
  "Say \"visits from Google and other search engines\", never \"organic visits\". Say \"a click that did nothing\", never \"a dead click\".",
  CONVERSIONS_RULE,
  "Never write a count of one after \"your\". Write \"your tracked page\", never \"your 1 tracked page\".",
  "A score says its scale, as \"[[volatility.highest]] out of 10\" or \"[[health.score.now]] out of 100\".",
  "A fact with no from and to is how things stand at the newest check or audit. Say it that way, as \"at the newest audit\", never with dates.",
  "Every step to take names where: a page from pagesThatLostMostClicks or pagesThatGainedMostClicks, one or two searches from searchesJustBelowTop in quotes, as \"web design london\", or the audit's problems. Name a page in words as people say it, as \"your London web design page\", never its address. Never give general advice such as \"keep building helpful content\".",
  "Never ask the reader to fix or check something whose figure is 0.",
  "A fact marked isSmall is under 5: too few to call a lead or a win. Say it plainly, or leave it out.",
  "Every sentence says what a figure shows or gives a step. Never add a sentence that only says something would help, as \"More clicks could help you pass the sites above you\".",
  "A fact marked isOne is one, so the word after it is single, as \"1 page\" or \"1 point\".",
  "Write a place as \"number\" and its key, as \"number [[leaderboards.trafficPlace]] for Google traffic\", never \"4 place\".",
  "Never name this software, a supplier or a tool other than Google's and Microsoft's own.",
].join("\n");

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "4 November", as the summary names a day. */
export function dayWords(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  return `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}`;
}

/** A Google core update in or just before the report's dates, as the summary reads it. */
export type SummaryUpdate = { title: string; startedOn: string; finishedOn: string | null; announced: boolean };

const percentChange = (figure: NowBefore) => (figure.before && figure.before > 0 ? Math.round(((figure.now - figure.before) / figure.before) * 1000) / 10 : null);
const direction = (figure: NowBefore | null) => (!figure || figure.before === null ? "not known" : figure.now > figure.before ? "up" : figure.now < figure.before ? "down" : "the same");

/** Search Console's Volatility inside its own dates. */
const volatilityInDates = (body: SeoReportBody) => {
  const sc = searchConsoleDates(body.dates);
  return body.volatility.filter((row) => row.day >= sc.from && row.day <= sc.to && row.score !== null);
};

/** The day Google's results moved most, which the summary may name. */
const busiestDay = (body: SeoReportBody) => {
  const inDates = volatilityInDates(body);
  return inDates.length ? inDates.reduce((best, row) => ((row.score ?? 0) > (best.score ?? 0) ? row : best)) : null;
};


/**
 * Every figure the summary may name, keyed. The boxes' own four are left out on purpose (R20): the summary is told
 * only which way each went.
 */
export function summaryFacts(body: SeoReportBody): Fact[] {
  const facts: Fact[] = [];
  // Search Console's figures end on its newest day, a day or two before the report's (8 December 2026: the summary said
  // "103 Google clicks from 8 November to 7 December" of clicks from 7 November to 6 December). Each fact carries the
  // days its own source covers.
  const sc = searchConsoleDates(body.dates);
  const spanOf = (source: Fact["source"]) => (source === "searchConsole" ? sc : body.dates);
  const add = (key: string, value: number | null | undefined, unit: Fact["unit"], source: Fact["source"], label: string, span: "now" | "before" | "none" = "now") => {
    if (value === null || value === undefined || !Number.isFinite(value)) return;
    const dates = spanOf(source);
    facts.push({ key, value, unit, source, label, ...(span === "now" ? { from: dates.from, to: dates.to } : span === "before" ? { from: dates.beforeFrom, to: dates.beforeTo } : {}) });
  };
  const pair = (key: string, figure: NowBefore | null, unit: Fact["unit"], source: Fact["source"], label: string) => {
    if (!figure) return;
    add(`${key}.now`, figure.now, unit, source, label);
    add(`${key}.before`, figure.before, unit, source, label, "before");
    // A change is given as its size, with which way it went said in its words, so it's never written "-17.8%"; a
    // score moves in points, never a percent of itself; and no change is no fact, so nothing "rose by 0".
    const change = unit === "score" && figure.before !== null ? Math.round((figure.now - figure.before) * 10) / 10 : percentChange(figure);
    if (change !== null && change !== 0) {
      const way = change > 0 ? "rose" : "fell";
      // "how far it rose from 9 October" was written as a rise during those dates (8 December 2026), so the label says
      // what the change is measured against.
      add(`${key}.change`, Math.abs(change), unit === "score" ? "score" : "percent", source, `${label}, how far it ${way}${unit === "score" ? " in points" : ""} compared with the 30 days before`);
    }
  };

  // Volatility: the highest day in the dates, and the average.
  const inDates = volatilityInDates(body);
  const top = busiestDay(body);
  if (top) {
    // Said in plain words: "Search Console Volatility hit 4.3" reached the client (8 December 2026).
    add("volatility.highest", top.score, "score", "searchConsole", `How much Google's results moved on the day they moved most, ${dayWords(top.day)}, out of 10`, "none");
    add("volatility.average", Math.round((inDates.reduce((sum, row) => sum + (row.score ?? 0), 0) / inDates.length) * 10) / 10, "score", "searchConsole", "How much Google's results moved on an average day, out of 10");
  }

  // Leaderboards: the website's place on each, among it and its tracked websites.
  const you = body.leaderboards.find((row) => row.isYou);
  if (you) {
    const place = (pick: (row: SeoReportBody["leaderboards"][number]) => number | null) => {
      const mine = pick(you);
      if (mine === null) return null;
      return 1 + body.leaderboards.filter((row) => !row.isYou && (pick(row) ?? -Infinity) > mine).length;
    };
    // The websites tracked, not counting yours: "among 8 tracked websites" was written of 7 and yours (7 December 2026).
    add("leaderboards.tracked", body.leaderboards.filter((row) => !row.isYou).length, "count", "market", "Websites you track on the leaderboards, not counting yours", "none");
    add("leaderboards.domainRankPlace", place((row) => row.domainRank), "position", "market", "Your place on Domain rank, out of yours and the websites you track. 1 is the top", "none");
    add("leaderboards.trafficPlace", place((row) => row.traffic), "position", "market", "Your place on Google traffic, out of yours and the websites you track. 1 is the top", "none");
    add("leaderboards.top3Place", place((row) => row.top3), "position", "market", "Your place on keywords in Google's top 3, out of yours and the websites you track. 1 is the top", "none");
    add("leaderboards.aiOverviewPlace", place((row) => row.aiOverview), "position", "market", "Your place on AI Overview mentions, out of yours and the websites you track. 1 is the top", "none");
    add("leaderboards.top3", you.top3, "count", "market", "Your keywords in Google's top 3", "none");
  }

  add("pages.up", body.pagesMoved.up, "count", "searchConsole", "Pages with more Google clicks than the 30 days before");
  add("pages.down", body.pagesMoved.down, "count", "searchConsole", "Pages with fewer Google clicks than the 30 days before");
  if (body.pagesMoved.biggestRise) add("pages.biggestRise", body.pagesMoved.biggestRise.by, "count", "searchConsole", `More Google clicks for ${body.pagesMoved.biggestRise.page}, the page that rose most`);
  // New and lost couldn't be read for the report: its 0s are placeholders, never figures to write about (8 December 2026).
  if (!body.keywordsMoved.unavailable) {
    add("keywords.won", body.keywordsMoved.won, "count", "searchConsole", "Searches the website started showing for in Google");
    add("keywords.lost", body.keywordsMoved.lost, "count", "searchConsole", "Searches the website stopped showing for in Google");
  }
  pair("quickWins", body.quickWins.count, "count", "searchConsole", "Searches where the website is 4th to 15th in Google");
  // Conversions for every 100 visits, as Google Analytics' own pages say it: one visit can count more than once, so it is
  // never a percentage. As a percent it was written "0.9% conversions for every 100 visits" (8 December 2026). A score
  // with no "out of" in its words is written to one place and needs no scale.
  add("leads.rate", body.leads.rate, "score", "analytics", "Conversions for every 100 visits to the whole website, from every channel. One visit can count more than once, so it is not a percentage. Write it as \"[[leads.rate]] conversions for every 100 visits\"");
  if (body.leads.topChannel) add("leads.topChannel", body.leads.topChannel.conversions, "count", "analytics", `Conversions from ${body.leads.topChannel.name === "Organic Search" ? "Google and other search engines" : body.leads.topChannel.name}, the channel with most`);
  add("ai.questions", body.aiAnswers.questions, "count", "ai", "Questions on Tracked AI searches");
  if (body.aiAnswers.mostNamed) add("ai.mostNamed", body.aiAnswers.mostNamed.questions, "count", "ai", `Answers ${assistantName(body.aiAnswers.mostNamed.engine)} named the website in at the newest check, the assistant that named it most`, "none");
  // The health score is the newest audit's, set against the audit before it, never a figure for the report's dates:
  // "From 8 November to 7 December, the site audit health score is 96" (8 December 2026).
  const health = body.siteHealth.score;
  if (health) {
    add("health.score.now", health.now, "score", "crawl", "Site audit health score out of 100, at the newest audit", "none");
    add("health.score.before", health.before, "score", "crawl", "Site audit health score out of 100, at the audit before it", "none");
    const moved = health.before === null ? 0 : Math.round((health.now - health.before) * 10) / 10;
    if (moved !== 0) add("health.score.change", Math.abs(moved), "score", "crawl", `Site audit health score, how far it ${moved > 0 ? "rose" : "fell"} in points since the audit before`, "none");
  }
  add("health.problems", body.siteHealth.problems, "count", "crawl", "Problems found by the newest site audit", "none");
  add("health.notIndexed", body.siteHealth.notIndexed, "count", "crawl", "Pages Google hasn't indexed", "none");
  add("tracked.pages", body.trackedPages.pages, "count", "searchConsole", "Tracked pages", "none");
  pair("tracked.clicks", body.trackedPages.clicks, "count", "searchConsole", "Google clicks to the tracked pages");
  if (body.reading) {
    pair("reading.visits", body.reading.visits, "count", "analytics", "Visits Microsoft Clarity recorded");
    add("reading.scroll.now", body.reading.scroll.now, "percent", "analytics", "How far down the page people scrolled, on average, in Microsoft Clarity");
    add("reading.scroll.before", body.reading.scroll.before, "percent", "analytics", "How far down the page people scrolled, on average, in Microsoft Clarity", "before");
    pair("reading.broke", body.reading.broke, "count", "analytics", "Visits with a click that did nothing, an angry click or an error, in Microsoft Clarity");
  }
  return facts;
}

/** The days the summary may name: the report's dates, Search Console's own and each core update's. */
export function summaryDays(body: SeoReportBody, updates: readonly SummaryUpdate[]): Set<string> {
  const sc = searchConsoleDates(body.dates);
  const days = [body.dates.from, body.dates.to, body.dates.beforeFrom, body.dates.beforeTo, sc.from, sc.to, sc.beforeFrom, sc.beforeTo];
  for (const update of updates) days.push(update.startedOn, ...(update.finishedOn ? [update.finishedOn] : []));
  // The volatility fact names the day results moved most, so the summary may name it too.
  const top = busiestDay(body);
  if (top) days.push(top.day);
  return new Set(days.map(dayWords));
}

/**
 * The days that bound the report's 30 days and the 30 before, its own and Search Console's: named once, in the first
 * paragraph. A core update's day, or the day results moved most, may be named anywhere, even one that is also a bound.
 */
export function periodDays(body: SeoReportBody, updates: readonly SummaryUpdate[]): Set<string> {
  const sc = searchConsoleDates(body.dates);
  const events = new Set([...updates.flatMap((update) => [update.startedOn, ...(update.finishedOn ? [update.finishedOn] : [])]), ...(busiestDay(body) ? [busiestDay(body)!.day] : [])].map(dayWords));
  return new Set([body.dates.from, body.dates.to, body.dates.beforeFrom, body.dates.beforeTo, sc.from, sc.to, sc.beforeFrom, sc.beforeTo].map(dayWords).filter((day) => !events.has(day)));
}

/** The prompt: the facts, which way each box went, the core updates and the dates. */
export function summaryPrompt(body: SeoReportBody, host: string, facts: readonly Fact[], updates: readonly SummaryUpdate[], searchesJustBelowTop: readonly string[] = []): string {
  const { from, to, beforeFrom, beforeTo } = body.dates;
  const sc = searchConsoleDates(body.dates);
  const boxes = {
    visitsFromGoogleAndOtherSearchEngines: direction(body.summary.organicVisits),
    conversions: direction(body.summary.conversions),
    googleClicks: direction(body.summary.clicks),
    namedInAiAnswers: direction(body.summary.namedInAi),
  };
  const notConnected = Object.entries(body.connected).filter(([, on]) => !on).map(([source]) => source);
  // The pages that moved most, so each step names where to work (8 December 2026: "Keep building helpful content").
  const pagesWay = (way: "up" | "down") => body.pagesMoved.lines.filter((line) => line.way === way).slice(0, PAGES_TO_NAME).map((line) => line.page);
  return JSON.stringify({
    task: `Write the executive summary of ${host}'s SEO Report for ${dayWords(from)} to ${dayWords(to)}, set against the 30 days before, ${dayWords(beforeFrom)} to ${dayWords(beforeTo)}. Name those dates once, in the first sentence.`,
    // Search Console's 30 days end a day or two earlier, as Google runs behind. They are said as "these 30 days" all the
    // same: "from 7 November to 6 December" beside "from 8 November to 7 December" read as a mistake (8 December 2026).
    ...(sc.to !== to ? { searchConsoleDays: `Google runs behind, so Search Console's 30 days end on ${dayWords(sc.to)}. Still call them "these 30 days" and "the 30 days before", and never name their dates.` } : {}),
    theBoxesBesideYou: { said: "Which way each box went. Never give their figures.", ...boxes },
    googleCoreUpdates: updates.map((update) => ({
      title: update.title,
      ...(update.announced ? { announcedOn: dayWords(update.startedOn) } : { startedOn: dayWords(update.startedOn), finishedOn: update.finishedOn ? dayWords(update.finishedOn) : "still rolling out" }),
    })),
    ...(notConnected.length ? { notConnected } : {}),
    ...(pagesWay("down").length ? { pagesThatLostMostClicks: pagesWay("down") } : {}),
    ...(pagesWay("up").length ? { pagesThatGainedMostClicks: pagesWay("up") } : {}),
    ...(searchesJustBelowTop.length ? { searchesJustBelowTop } : {}),
    ...(body.keywordsMoved.unavailable ? { notKnown: ["Searches won and lost in Google: never say how many."] } : {}),
    // The model never sees a figure, so a count or a score of one is marked: "1 page" and "1 point", never "1 points".
    // Each fact says which 30 days it is, never its dates, which are named once (8 December 2026).
    facts: facts.map((fact) => ({
      key: fact.key,
      what: fact.label,
      // The day results moved most is that day's, never the newest check's: "4.3 out of 10 at the newest check" (8 December 2026).
      when: fact.key === "volatility.highest" ? "on the day it names" : !fact.from ? "at the newest check" : fact.key.endsWith(".before") ? "the 30 days before" : "these 30 days",
      ...((fact.unit === "count" || fact.unit === "score") && fact.value === 1 ? { isOne: true } : {}),
      ...(fact.unit === "count" && fact.value > 1 && fact.value < SMALL_COUNT ? { isSmall: true } : {}),
    })),
  }, null, 1);
}

const FIGURE_KEY = /\[\[([^\]]+)\]\]/g;

const DAY_MENTION = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?(?:\\s+(?:to|and|until)\\s+(\\d{1,2})(?:st|nd|rd|th)?)?\\s+(${MONTHS.join("|")})\\b`, "gi");

/** The days a paragraph names that the report doesn't hold, and the paragraph with its days taken out. */
function daysNamed(text: string, allowed: ReadonlySet<string>): { unknown: string[]; bare: string } {
  const unknown: string[] = [];
  const bare = text.replace(DAY_MENTION, (_whole, first: string, second: string | undefined, month: string) => {
    const name = MONTHS.find((known) => known.toLowerCase() === month.toLowerCase()) ?? month;
    for (const day of [first, ...(second ? [second] : [])]) {
      const said = `${Number(day)} ${name}`;
      if (!allowed.has(said)) unknown.push(said);
    }
    return name;
  });
  return { unknown, bare };
}

/** A step's opening word: the summary's sentences that say what to do, which Jev reads for advice that fits any website. */
const DOING = /^(?:next,?\s+)?(?:fix|update|improve|build|keep|focus|add|write|target|move|work|check|make|create|review|look|use|start|stop|grow|win|bring|aim|try|give|link|speed|cut|turn|put)\b/i;

/**
 * The summary's sentences as Jev reads them: what to do (a sentence that starts by saying it, and every sentence of the
 * last paragraph, which says what to do next) as steps, the rest as what the figures show.
 */
export function summarySentences(paragraphs: readonly string[]): { says: string[]; steps: string[] } {
  const says: string[] = [];
  const steps: string[] = [];
  for (const [at, paragraph] of paragraphs.entries()) {
    for (const sentence of paragraph.split(/(?<=[.!?])\s+/).map((part) => part.trim()).filter(Boolean)) {
      (at === paragraphs.length - 1 || DOING.test(sentence) ? steps : says).push(sentence);
    }
  }
  return { says, steps };
}

/** What else a summary is checked against: the days named once, and the searches its steps may name. */
export type SummaryCheckOptions = { periodDays?: ReadonlySet<string>; searches?: readonly string[] };

/** A month named without its name, which the report's 30 days aren't. */
const MONTH_WORDS = /\b(?:this|last|next) month\b|\bthe month before\b|\bprevious month\b/i;
/** A sentence that only says something would help: "More Google clicks could help you pass the sites above you". */
const WOULD_HELP = /\b(?:will|would|could|can|should|may|might) help\b/i;
/** The searches just below the top, spoken of without naming one. */
const UNNAMED_SEARCHES = /\bsearches (?:just )?below\b|\bjust below google'?s top\b|\bnear the top of google\b/i;

/** The summary, its figures filled in, and what broke the rules. A summary with any fault is asked for again. */
/**
 * A checked summary. `faults` is every rule broken, sent back on the next try; `overAim` is those of them that are
 * only a paragraph between age 12 and 14, which the last try may keep (SUMMARY_READING_AGE).
 */
export type CheckedSummary = { paragraphs: string[] | null; keyed: string[]; faults: string[]; overAim: string[] };

/** Whether a summary may be written: it has paragraphs, and nothing broken but a paragraph a little over age 12. */
export const keepable = (checked: CheckedSummary): boolean => checked.paragraphs !== null && checked.faults.every((fault) => checked.overAim.includes(fault));

/** The sentence of a written paragraph that reads hardest, as the model wrote it (keys and all), to name in a fault. */
function hardestSentence(keyed: string, byKey: ReturnType<typeof factsByKey>): string | null {
  let hardest: { sentence: string; age: number } | null = null;
  for (const sentence of keyed.split(/(?<=[.!?])\s+/).map((part) => part.trim()).filter(Boolean)) {
    const age = readingAge(fillFacts(sentence, byKey).text);
    if (age !== null && (hardest === null || age > hardest.age)) hardest = { sentence, age };
  }
  return hardest?.sentence ?? null;
}

/**
 * The summary as the model wrote it, its keys filled, with every rule it broke in words the model is sent back.
 * `keyed` is the answer as written, keys and all, so a try that went wrong is sent back to be mended, never begun
 * again: the second try of Ronins' website's first rerun missed by one paragraph at age 12.3, and the third, written
 * from nothing, missed by more (7 December 2026).
 */
export function checkSummary(answer: unknown, facts: readonly Fact[], allowedDays: ReadonlySet<string>, options: SummaryCheckOptions = {}): CheckedSummary {
  const raw = answer && typeof answer === "object" && Array.isArray((answer as { paragraphs?: unknown }).paragraphs) ? (answer as { paragraphs: unknown[] }).paragraphs : null;
  if (!raw) return { paragraphs: null, keyed: [], faults: ["The answer had no paragraphs list."], overAim: [] };
  const texts = raw.filter((line): line is string => typeof line === "string" && line.trim().length > 0).map((line) => line.trim());
  const faults: string[] = [];
  const overAim: string[] = [];
  if (texts.length < FEWEST_PARAGRAPHS || texts.length > MOST_PARAGRAPHS) faults.push(`Write ${FEWEST_PARAGRAPHS} to ${MOST_PARAGRAPHS} paragraphs, not ${texts.length}.`);
  const byKey = factsByKey(facts);
  // The days the earlier dates start on, as the summary names them: a change said "from" one of them reads as a change
  // during those dates.
  const earlierStarts = [...new Set(facts.filter((fact) => fact.key.endsWith(".before") && fact.from).map((fact) => dayWords(fact.from as string)))];
  const paragraphs: string[] = [];
  for (const [at, text] of texts.entries()) {
    const where = `Paragraph ${at + 1}`;
    if (text.length > MOST_PARAGRAPH_CHARS) faults.push(`${where} is too long. Keep each to three short sentences.`);
    const days = daysNamed(text, allowedDays);
    if (days.unknown.length) faults.push(`${where} names days the report doesn't hold: ${days.unknown.join(", ")}.`);
    // Every day the paragraph names: daysNamed lists those a set doesn't hold, and an empty set holds none.
    const bounds = options.periodDays;
    if (at > 0 && bounds && daysNamed(text, new Set()).unknown.some((day) => bounds.has(day))) faults.push(`${where} names the report's dates again. Name them once, in the first sentence, then say "these 30 days" or "the 30 days before".`);
    for (const sentence of text.split(/(?<=[.!?])\s+/)) {
      const month = sentence.match(MONTH_WORDS);
      if (month) faults.push(`${where} says "${month[0]}". Say "these 30 days" or "the 30 days before".`);
      if (WOULD_HELP.test(sentence)) faults.push(`${where} says "${sentence.trim()}", which only says something would help. Cut it, or say what the figures show.`);
      if (options.searches?.length && UNNAMED_SEARCHES.test(sentence) && !/["“]/.test(sentence)) faults.push(`${where} says "${sentence.trim()}" without saying which searches. Name one or two from searchesJustBelowTop in quotes.`);
    }
    const typed = typedNumbers(days.bare);
    if (typed.length) faults.push(`${where} types ${typed.join(", ")}. Name each figure by its key.`);
    const filled = fillFacts(text, byKey);
    if (filled.missing.length) faults.push(`${where} names figures that weren't given: ${filled.missing.join(", ")}.`);
    const named = new Set([...text.matchAll(FIGURE_KEY)].map((match) => match[1]));
    if (named.size > MOST_FIGURES) faults.push(`${where} names ${named.size} figures. Keep the ${MOST_FIGURES} that matter most and say what they mean for the business.`);
    // The rules every Ask Hakken answer keeps (`answerRules.ts`), with a tool's own names for a figure as well: the
    // summary is read by a business owner on no section's page.
    for (const fault of [...plainWordFaults(filled.text, { toolNames: true }), ...keyedFaults(text, byKey, { earlierStarts, datelessIsNewest: true })]) faults.push(`${where} ${fault}`);
    // The writing rules' own reading age stops at 14; the summary is held to 12 just below, so only that one is said.
    for (const fault of writingFaults(filled.text)) if (fault.rule !== "reading-age") faults.push(`${where}: ${fault.fix}`);
    const age = readingAge(filled.text);
    if (age !== null && age > SUMMARY_READING_AGE) {
      const hardest = hardestSentence(text, byKey);
      const fault = `${where} reads at age ${(Math.ceil(age * 10) / 10).toFixed(1)}. ${hardest ? `Its hardest sentence is "${hardest}". Split it or use plainer words` : "Use shorter sentences and plainer words"}, for age ${SUMMARY_READING_AGE}.`;
      faults.push(fault);
      if (age <= MOST_READING_AGE) overAim.push(fault);
    }
    paragraphs.push(filled.text);
  }
  return { paragraphs, keyed: texts, faults, overAim };
}
