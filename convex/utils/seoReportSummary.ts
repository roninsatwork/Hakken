import type { Fact } from "./insightFacts";
import { formatFact } from "./insightFacts";
import { typedNumbers } from "./insightEditor";
import { CONVERSIONS_RULE, conversionsFault } from "./answerRules";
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
 * It is measured by `summaryAge`, which leaves out the long words the writer can't change.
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
/**
 * The summary's job, as the Head of Strategy is told it when it writes for Ask Hakken (ask-hakken-one-team-plan-2026-12-08.md,
 * A3). Until 8 December 2026 this was the SEO Report Agent's own brief.
 */
export const SEO_REPORT_TASK = [
  "You are writing the executive summary of the month's SEO report, as the agency account director would, for a business owner.",
  "Start with what matters most to the business: more or fewer people finding the website, and more or fewer of them getting in touch or buying.",
  "Then say what moved: a Google core update, pages that rose or fell, searches won or lost, AI assistants naming the website more or less, and its place among the websites it tracks.",
  "Pick the few figures that matter and say what each means for the business. End with what to do next on the website itself.",
].join("\n");

/**
 * What the Head of Strategy's Instructions page shows as always added for the summary, read-only. It had grown to 24
 * rules, most of them one phrase banned after one bad line, and the next draft found another way to say it (Anthony,
 * 9 December 2026: "why are you banning phraes thats not good"). What a figure counts now comes with the figure
 * (`reads`), and whether a sentence is true and of use is the second reader's job (`READER_RULES`).
 */
export const SEO_REPORT_FIXED = [
  `Answer in JSON only: {"paragraphs": ["…", "…"]}. Write ${FEWEST_PARAGRAPHS} to ${MOST_PARAGRAPHS} short paragraphs, each one to three short sentences.`,
  "Write a figure as its key alone, as [[pages.up]]. The key is swapped for the words in its \"reads\", so \"[[pages.up]] got more Google clicks\" becomes \"28 pages got more Google clicks\". Build the sentence so it reads well with those words in it. Never type a number yourself.",
  `Use at most ${MOST_FIGURES} figures in a paragraph. "what" says exactly what a figure counts and "when" says which days it is for: never say it counts less, more or something else.`,
  "The four boxes beside the summary show their own figures. Say which way each went, never its figure.",
  "Name the report's dates once, in the first sentence, as \"From 8 November to 7 December\". After that say \"these 30 days\" and \"the 30 days before\". Name any other day only as you were given it.",
  "Write at a reading age of 12: short sentences and the everyday words the facts use, never a trade word. No dashes or colons joining two ideas, and no comma before the \"and\" that ends a list.",
  CONVERSIONS_RULE,
  "Say only what the figures show, and that something rose, fell or stayed the same only when you were given both times. Two things that happened in the same days are not cause and effect. A count under 5 is too small to call a win, a loss or a lead.",
  "Every step names where to work: a page you were given, one or two searches from searchesJustBelowTop in quotes, or one of worstProblemsAtTheNewestAudit said as its \"means\" explains it, as something the newest audit found. Name a page as people say it, as \"your London web design page\", never its address. Never send the reader to a part of this report.",
  "Never name this software or a supplier. You may name Google, Microsoft and AI assistants, and a figure about one assistant says which.",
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
 * A figure the summary may name, with the words it is swapped for: "96 out of 100", "37 pages", "7.3% more than the 30
 * days before". What it counts comes with it, so a sentence can't leave off a score's scale, write "1 pages" or say a
 * change happened during the earlier days.
 */
export type SummaryFact = Fact & { reads: string };

const counted = (value: number, one: string, many: string) => `${formatFact({ value, unit: "count" })} ${value === 1 ? one : many}`;

/**
 * Every figure the summary may name, keyed. The boxes' own four are left out on purpose (R20): the summary is told
 * only which way each went. So is the conversion rate, which the report holds for these 30 days alone: with nothing to
 * set it against it was written "Conversions fell too, to 1.3 conversions for every 100 visits" (9 December 2026).
 */
export function summaryFacts(body: SeoReportBody): SummaryFact[] {
  const facts: SummaryFact[] = [];
  // Search Console's figures end on its newest day, a day or two before the report's (8 December 2026: the summary said
  // "103 Google clicks from 8 November to 7 December" of clicks from 7 November to 6 December). Each fact carries the
  // days its own source covers.
  const sc = searchConsoleDates(body.dates);
  const spanOf = (source: Fact["source"]) => (source === "searchConsole" ? sc : body.dates);
  const add = (key: string, value: number | null | undefined, unit: Fact["unit"], source: Fact["source"], label: string, reads: (value: number) => string, span: "now" | "before" | "none" = "now") => {
    if (value === null || value === undefined || !Number.isFinite(value)) return;
    const dates = spanOf(source);
    facts.push({ key, value, unit, source, label, reads: reads(value), ...(span === "now" ? { from: dates.from, to: dates.to } : span === "before" ? { from: dates.beforeFrom, to: dates.beforeTo } : {}) });
  };
  const pair = (key: string, figure: NowBefore | null, source: Fact["source"], label: string, one: string, many: string) => {
    if (!figure) return;
    const reads = (value: number) => counted(value, one, many);
    add(`${key}.now`, figure.now, "count", source, label, reads);
    add(`${key}.before`, figure.before, "count", source, label, reads, "before");
    // A change is given as its size and which way it went, so it's never written "-17.8%", and no change is no fact, so
    // nothing "rose by 0".
    const change = percentChange(figure);
    if (change !== null && change !== 0) add(`${key}.change`, Math.abs(change), "percent", source, `How far this moved: ${label}`, (value) => `${formatFact({ value, unit: "percent" })} ${change > 0 ? "more" : "fewer"} than the 30 days before`);
  };
  const outOf = (most: number) => (value: number) => `${formatFact({ value, unit: "score" })} out of ${most}`;

  // Volatility: the highest day in the dates, and the average.
  const inDates = volatilityInDates(body);
  const top = busiestDay(body);
  if (top) {
    // Volatility, in plain words. It is how far the website's own places moved (`searchConsoleVolatility.ts`), so it was
    // wrong as "Google's results moved most on 10 November" (9 December 2026).
    add("volatility.highest", top.score, "score", "searchConsole", `How much your places on Google moved on the day they moved most, ${dayWords(top.day)}. 0 is not at all`, outOf(10), "none");
    add("volatility.average", Math.round((inDates.reduce((sum, row) => sum + (row.score ?? 0), 0) / inDates.length) * 10) / 10, "score", "searchConsole", "How much your places on Google moved on an average day. 0 is not at all", outOf(10));
  }

  // Leaderboards: the website's place on each, among it and its tracked websites.
  const you = body.leaderboards.find((row) => row.isYou);
  const searches = (value: number) => counted(value, "search", "searches");
  const pages = (value: number) => counted(value, "page", "pages");
  if (you) {
    const asPlace = (value: number) => `number ${formatFact({ value, unit: "position" })}`;
    const place = (pick: (row: SeoReportBody["leaderboards"][number]) => number | null) => {
      const mine = pick(you);
      if (mine === null) return null;
      return 1 + body.leaderboards.filter((row) => !row.isYou && (pick(row) ?? -Infinity) > mine).length;
    };
    // The websites tracked, not counting yours: "among 8 tracked websites" was written of 7 and yours (7 December 2026).
    add("leaderboards.tracked", body.leaderboards.filter((row) => !row.isYou).length, "count", "market", "Websites you track, not counting yours", (value) => counted(value, "tracked website", "tracked websites"), "none");
    add("leaderboards.domainRankPlace", place((row) => row.domainRank), "position", "market", "Your place for strength in Google's eyes, among your website and the websites you track. 1 is the top", asPlace, "none");
    add("leaderboards.trafficPlace", place((row) => row.traffic), "position", "market", "Your place for visits from Google, as estimated, among your website and the websites you track. 1 is the top", asPlace, "none");
    add("leaderboards.top3Place", place((row) => row.top3), "position", "market", "Your place for how many searches you are in Google's top three for, among your website and the websites you track. 1 is the top", asPlace, "none");
    add("leaderboards.aiOverviewPlace", place((row) => row.aiOverview), "position", "market", "Your place for how many searches have an AI answer at the top of Google that links to you, among your website and the websites you track. 1 is the top", asPlace, "none");
    add("leaderboards.top3", you.top3, "count", "market", "Searches you are in Google's top three for", searches, "none");
  }

  add("pages.up", body.pagesMoved.up, "count", "searchConsole", "Pages with more Google clicks than the 30 days before", pages);
  add("pages.down", body.pagesMoved.down, "count", "searchConsole", "Pages with fewer Google clicks than the 30 days before", pages);
  if (body.pagesMoved.biggestRise) add("pages.biggestRise", body.pagesMoved.biggestRise.by, "count", "searchConsole", `How many more Google clicks than the 30 days before ${body.pagesMoved.biggestRise.page} got, the page that rose most`, (value) => counted(value, "more Google click", "more Google clicks"));
  // New and lost couldn't be read for the report: its 0s are placeholders, never figures to write about (8 December 2026).
  if (!body.keywordsMoved.unavailable) {
    add("keywords.won", body.keywordsMoved.won, "count", "searchConsole", "Searches the website started showing for in Google", searches);
    add("keywords.lost", body.keywordsMoved.lost, "count", "searchConsole", "Searches the website stopped showing for in Google", searches);
  }
  pair("quickWins", body.quickWins.count, "searchConsole", "Searches where the website is 4th to 15th in Google, just below the top three", "search", "searches");
  if (body.leads.topChannel) add("leads.topChannel", body.leads.topChannel.conversions, "count", "analytics", `Conversions from ${body.leads.topChannel.name === "Organic Search" ? "Google and other search engines" : body.leads.topChannel.name}, which brought more than any other way people came`, (value) => counted(value, "conversion", "conversions"));
  if (body.aiAnswers.questions) add("ai.questions", body.aiAnswers.questions, "count", "ai", "Questions asked of AI assistants for you, to see whether they name you", (value) => counted(value, "question", "questions"));
  if (body.aiAnswers.mostNamed) add("ai.mostNamed", body.aiAnswers.mostNamed.questions, "count", "ai", `Answers ${assistantName(body.aiAnswers.mostNamed.engine)} named the website in at the newest check, the assistant that named it most`, (value) => counted(value, "answer", "answers"), "none");
  // The health score is the newest audit's, set against the audit before it, never a figure for the report's dates:
  // "From 8 November to 7 December, the site audit health score is 96" (8 December 2026).
  const health = body.siteHealth.score;
  if (health) {
    add("health.score.now", health.now, "score", "crawl", "Website health score, at the newest audit", outOf(100), "none");
    // The move alone, never the earlier score beside it: "stayed at 69 out of 100, the same as 69 out of 100" (9 December 2026).
    const moved = health.before === null ? null : Math.round((health.now - health.before) * 10) / 10;
    if (moved !== null) add("health.score.change", Math.abs(moved), "score", "crawl", "How far the website health score moved since the audit before", (value) => (value === 0 ? "the same as the audit before" : `${formatFact({ value, unit: "score" })} ${value === 1 ? "point" : "points"} ${moved > 0 ? "higher" : "lower"} than the audit before`), "none");
  }
  // Each check the audit failed counts once, however many pages failed it.
  add("health.problems", body.siteHealth.problems, "count", "crawl", "Kinds of problem the newest audit found on the website, each on one page or more", (value) => counted(value, "kind of problem", "kinds of problem"), "none");
  add("health.notIndexed", body.siteHealth.notIndexed, "count", "crawl", "Pages Google has left out of its results", pages, "none");
  // None tracked means nothing to say: "0 Google clicks" to them isn't news.
  if (body.trackedPages.pages > 0) {
    add("tracked.pages", body.trackedPages.pages, "count", "searchConsole", "Pages you track", (value) => counted(value, "tracked page", "tracked pages"), "none");
    pair("tracked.clicks", body.trackedPages.clicks, "searchConsole", "Google clicks to the pages you track", "Google click", "Google clicks");
  }
  if (body.reading) {
    pair("reading.visits", body.reading.visits, "analytics", "Visits Microsoft Clarity recorded", "recorded visit", "recorded visits");
    const ofPage = (value: number) => `${formatFact({ value, unit: "percent" })} of the page`;
    add("reading.scroll.now", body.reading.scroll.now, "percent", "analytics", "How far down a page people scrolled, on average, in Microsoft Clarity", ofPage);
    add("reading.scroll.before", body.reading.scroll.before, "percent", "analytics", "How far down a page people scrolled, on average, in Microsoft Clarity", ofPage, "before");
    // Clarity's script errors and nothing else (`overviewOf`). Until 9 December 2026 the writer was told it also counted
    // clicks that did nothing and angry clicks, so every line about them was wrong.
    pair("reading.broke", body.reading.broke, "analytics", "Visits where a page had an error, in Microsoft Clarity", "visit where a page broke", "visits where a page broke");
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

/** Which days a figure is for. The day results moved most is that day's, never the newest check's (8 December 2026). */
const whenOf = (fact: Fact) => (fact.key === "volatility.highest" ? "on the day it names" : !fact.from ? "at the newest check" : fact.key.endsWith(".before") ? "the 30 days before" : "these 30 days");

/** The pages that moved most, so each step names where to work (8 December 2026: "Keep building helpful content"). */
const pagesWay = (body: SeoReportBody, way: "up" | "down") => body.pagesMoved.lines.filter((line) => line.way === way).slice(0, PAGES_TO_NAME).map((line) => line.page);

/** The pages the summary is given by address, whose names it may write. */
export const pagesNamed = (body: SeoReportBody): string[] => [...new Set([...pagesWay(body, "up"), ...pagesWay(body, "down"), ...(body.pagesMoved.biggestRise ? [body.pagesMoved.biggestRise.page] : [])])];

/** A problem the newest audit found: its name on the audit's screen, and that screen's plain words for what it means. */
export type AuditProblem = { problem: string; means: string };

/** The prompt: the facts, which way each box went, the core updates and the dates. */
export function summaryPrompt(body: SeoReportBody, host: string, facts: readonly SummaryFact[], updates: readonly SummaryUpdate[], searchesJustBelowTop: readonly string[] = [], auditProblems: readonly AuditProblem[] = []): string {
  const { from, to, beforeFrom, beforeTo } = body.dates;
  const sc = searchConsoleDates(body.dates);
  const boxes = {
    visitsFromGoogleAndOtherSearchEngines: `${direction(body.summary.organicVisits)}, against the 30 days before`,
    conversions: `${direction(body.summary.conversions)}, against the 30 days before`,
    googleClicks: `${direction(body.summary.clicks)}, against the 30 days before`,
    // Two checks, never two spans of days: "AI assistants named your website more often in these 30 days" was neither.
    answersFromAiAssistantsThatNameYou: `${direction(body.summary.namedInAi)} at the newest check, against the check before it`,
  };
  const notConnected = Object.entries(body.connected).filter(([, on]) => !on).map(([source]) => source);
  const [down, up] = [pagesWay(body, "down"), pagesWay(body, "up")];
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
    ...(down.length ? { pagesThatLostMostClicks: down } : {}),
    ...(up.length ? { pagesThatGainedMostClicks: up } : {}),
    ...(searchesJustBelowTop.length ? { searchesJustBelowTop } : {}),
    ...(auditProblems.length ? { worstProblemsAtTheNewestAudit: auditProblems } : {}),
    ...(body.keywordsMoved.unavailable ? { notKnown: ["Searches won and lost in Google: never say how many."] } : {}),
    // Each fact says which 30 days it is, never its dates, which are named once (8 December 2026).
    facts: facts.map((fact) => ({ key: fact.key, reads: fact.reads, what: fact.label, when: whenOf(fact) })),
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
    for (const sentence of sentencesOf(paragraph)) {
      (at === paragraphs.length - 1 || DOING.test(sentence) ? steps : says).push(sentence);
    }
  }
  return { says, steps };
}

/** What else a summary is checked against: the days named once, and the pages it was given, whose names it may write. */
export type SummaryCheckOptions = { periodDays?: ReadonlySet<string>; pages?: readonly string[] };

const sentencesOf = (text: string) => text.split(/(?<=[.!?])\s+/).map((part) => part.trim()).filter(Boolean);

/** Words compared for `fillSummary`: "Pages," and "page" are the same one. */
const bareWord = (word: string) => word.toLowerCase().replace(/[^\w%]/g, "").replace(/s$/, "");

/**
 * The summary's words with each key swapped for its figure's own words. A writer who adds some of them as well is
 * mended, not sent back: "[[pages.up]] pages" reads "28 pages", "number [[place]]" reads "number 4", and "your
 * [[tracked.pages]]" of one reads "your tracked page".
 */
export function fillSummary(text: string, facts: ReadonlyMap<string, SummaryFact>): { text: string; missing: string[] } {
  const missing: string[] = [];
  let filled = "";
  let rest = text;
  for (let match = /\[\[([^\]]+)\]\]/.exec(rest); match; match = /\[\[([^\]]+)\]\]/.exec(rest)) {
    filled += rest.slice(0, match.index);
    rest = rest.slice(match.index + match[0].length);
    const fact = facts.get(match[1].trim());
    if (!fact) {
      missing.push(match[1].trim());
      filled += match[1];
      continue;
    }
    let words = fact.reads.split(" ");
    if (fact.value === 1 && words[0] === "1" && /\byour\s+$/i.test(filled)) words = words.slice(1);
    if (bareWord(filled.trimEnd().split(/\s+/).at(-1) ?? "") === bareWord(words[0])) words = words.slice(1);
    // The longest run of words that ends the figure's and starts what follows, said once.
    const after = rest.trimStart().split(/\s+/).slice(0, words.length);
    for (let length = after.length; length > 0; length -= 1) {
      if (!words.slice(-length).every((word, at) => bareWord(word) === bareWord(after[at]) && (at === length - 1 || !/[.,!?]$/.test(after[at])))) continue;
      const said = new RegExp(`^\\s*(?:\\S+\\s+){${length - 1}}[\\w%'’-]+`).exec(rest);
      if (said) rest = rest.slice(said[0].length);
      break;
    }
    filled += words.join(" ");
  }
  return { text: filled + rest, missing };
}

/** The words of the addresses given, which a page's name is made from: "your London web design page". */
const pageWords = (pages: readonly string[]) => new Set(pages.flatMap((page) => page.toLowerCase().replace(/^https?:\/\/[^/]+/, "").split(/[^a-z0-9]+/)).filter(Boolean));

/**
 * The reading age of a paragraph, less the long words its writer can't change: a search in quotes, a month, "conversions"
 * (the platform's word) and a page's own name each count as one short word. With them in, 125 paragraphs of Ronins'
 * website's first 55 drafts went back, plain as they were, and good lines were cut short until they were wrong
 * (Anthony, 9 December 2026: "are the rules too tightt").
 */
export function summaryAge(text: string, pages: readonly string[] = []): number | null {
  const names = pageWords(pages);
  const plain = text
    .replace(/"[^"]+"|“[^”]+”/g, "this")
    .replace(new RegExp(`\\b(?:${MONTHS.join("|")})\\b`, "g"), "May")
    .replace(/\bconversion(s?)\b/gi, "sale$1")
    .replace(/((?:[\w'’-]+\s+){1,8})(pages?)\b/gi, (_whole, before: string, page: string) => {
      const words = before.trim().split(/\s+/);
      while (words.length && names.has(words.at(-1)!.toLowerCase())) words.pop();
      return [...words, page].join(" ");
    });
  return readingAge(plain);
}

/**
 * A checked summary. `faults` is every rule broken, sent back on the next try; `overAim` is those of them that are
 * only a paragraph between age 12 and 14, or what Jev or the second reader said, which the last try may keep. `read` is
 * what the second reader found; a sentence it calls untrue is never shown (`withoutWrong`).
 */
export type CheckedSummary = { paragraphs: string[] | null; keyed: string[]; faults: string[]; overAim: string[]; read?: ReaderFault[] };

/** Whether a summary may be written: it has paragraphs, and nothing broken but a paragraph a little over age 12. */
export const keepable = (checked: CheckedSummary): boolean => checked.paragraphs !== null && checked.faults.every((fault) => checked.overAim.includes(fault));

/** The sentence of a written paragraph that reads hardest, as the model wrote it (keys and all), to name in a fault. */
function hardestSentence(keyed: string, byKey: ReadonlyMap<string, SummaryFact>, pages: readonly string[]): string | null {
  let hardest: { sentence: string; age: number } | null = null;
  for (const sentence of sentencesOf(keyed)) {
    const age = summaryAge(fillSummary(sentence, byKey).text, pages);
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
export function checkSummary(answer: unknown, facts: readonly SummaryFact[], allowedDays: ReadonlySet<string>, options: SummaryCheckOptions = {}): CheckedSummary {
  const raw = answer && typeof answer === "object" && Array.isArray((answer as { paragraphs?: unknown }).paragraphs) ? (answer as { paragraphs: unknown[] }).paragraphs : null;
  if (!raw) return { paragraphs: null, keyed: [], faults: ["The answer had no paragraphs list."], overAim: [] };
  const texts = raw.filter((line): line is string => typeof line === "string" && line.trim().length > 0).map((line) => line.trim());
  const faults: string[] = [];
  const overAim: string[] = [];
  if (texts.length < FEWEST_PARAGRAPHS || texts.length > MOST_PARAGRAPHS) faults.push(`Write ${FEWEST_PARAGRAPHS} to ${MOST_PARAGRAPHS} paragraphs, not ${texts.length}.`);
  const byKey = new Map(facts.map((fact) => [fact.key, fact]));
  const paragraphs: string[] = [];
  for (const [at, text] of texts.entries()) {
    const where = `Paragraph ${at + 1}`;
    if (text.length > MOST_PARAGRAPH_CHARS) faults.push(`${where} is too long. Keep each to three short sentences.`);
    const days = daysNamed(text, allowedDays);
    if (days.unknown.length) faults.push(`${where} names days the report doesn't hold: ${days.unknown.join(", ")}.`);
    // Every day the paragraph names: daysNamed lists those a set doesn't hold, and an empty set holds none.
    const bounds = options.periodDays;
    if (at > 0 && bounds && daysNamed(text, new Set()).unknown.some((day) => bounds.has(day))) faults.push(`${where} names the report's dates again. Name them once, in the first sentence, then say "these 30 days" or "the 30 days before".`);
    const typed = typedNumbers(days.bare);
    if (typed.length) faults.push(`${where} types ${typed.join(", ")}. Name each figure by its key.`);
    const filled = fillSummary(text, byKey);
    if (filled.missing.length) faults.push(`${where} names figures that weren't given: ${filled.missing.join(", ")}.`);
    const named = new Set([...text.matchAll(FIGURE_KEY)].map((match) => match[1]));
    if (named.size > MOST_FIGURES) faults.push(`${where} names ${named.size} figures. Keep the ${MOST_FIGURES} that matter most and say what they mean for the business.`);
    const conversions = conversionsFault(filled.text);
    if (conversions) faults.push(`${where} ${conversions}`);
    // The writing rules' own reading age stops at 14; the summary is held to 12 just below, so only that one is said.
    for (const fault of writingFaults(filled.text)) if (fault.rule !== "reading-age") faults.push(`${where}: ${fault.fix}`);
    const age = summaryAge(filled.text, options.pages);
    if (age !== null && age > SUMMARY_READING_AGE) {
      const hardest = hardestSentence(text, byKey, options.pages ?? []);
      const fault = `${where} reads at age ${(Math.ceil(age * 10) / 10).toFixed(1)}. ${hardest ? `Its hardest sentence is "${hardest}". Split it or use plainer words` : "Use shorter sentences and plainer words"}, for age ${SUMMARY_READING_AGE}.`;
      faults.push(fault);
      if (age <= MOST_READING_AGE) overAim.push(fault);
    }
    paragraphs.push(filled.text);
  }
  return { paragraphs, keyed: texts, faults, overAim };
}

/**
 * The second reader (Anthony, 9 December 2026): a fresh ask that didn't write the summary reads each sentence against what
 * its figures count, in place of a rule for every bad phrase seen before. "5 visits hit a click that did nothing" broke no
 * rule, and was wrong.
 */
export const READER_RULES = [
  "You are the second reader of a report's summary, just before a business owner sees it. You didn't write it. You are given everything its writer was given, and the summary as numbered sentences with the figures each one uses.",
  "Check each sentence on its own against what you were given. Report it only for one of these:",
  "- \"untrue\": it says something you weren't given, or that differs from it. A figure said to count something narrower, wider or other than its \"what\", or said for other days than its \"when\". Something said to rise, fall or stay as it was when you weren't given what it was before. Two different figures run together as if they were one. A reason stated as fact when you were given only that two things happened.",
  "- \"unclear\": a business owner who knows nothing about search or websites wouldn't know what it means, or it isn't how a person would say it.",
  "- \"useless\": it tells them nothing they could use, or it is a step that names no page, search or problem to work on.",
  "Most sentences are right, and an empty list is a good answer. Never report a sentence for its style, its length, its order or what it leaves out. A plain sentence that is true is fine. A page named in words stands for its address. A conversion is each time someone gets in touch or buys: people make conversions, and are never conversions themselves. The report's own words are fine: conversions, Google clicks, tracked websites, AI assistants, core update, website health score, audit.",
  "Answer in JSON only: {\"faults\": [{\"sentence\": 3, \"kind\": \"untrue\", \"why\": \"one short sentence\", \"instead\": \"the sentence put right, in plain words\"}]}, or {\"faults\": []}.",
].join("\n");

const READER_KINDS = ["untrue", "unclear", "useless"] as const;
/** What the second reader found: the sentence as shown, and where it is. */
export type ReaderFault = { paragraph: number; sentence: string; kind: (typeof READER_KINDS)[number]; why: string; instead: string };

/** Each sentence the reader is shown, in order. */
const numbered = (paragraphs: readonly string[]) => paragraphs.flatMap((paragraph, at) => sentencesOf(paragraph).map((sentence) => ({ paragraph: at, sentence })));

/** What the second reader is asked: what the writer was given, then each sentence with the figures it uses. */
export function readerPrompt(writerPrompt: string, checked: CheckedSummary, facts: readonly SummaryFact[]): string {
  const byKey = new Map(facts.map((fact) => [fact.key, fact]));
  const { task, searchConsoleDays: _behind, ...given } = JSON.parse(writerPrompt) as Record<string, unknown>;
  const keyed = numbered(checked.keyed);
  return JSON.stringify({
    // Its dates, without Search Console's own last day: told that, the reader called the report's dates wrong.
    whatTheWriterWasAsked: task,
    datesAreRight: "The report's dates, \"these 30 days\" and \"the 30 days before\" are right for every figure marked so, and for the boxes.",
    given,
    sentences: numbered(checked.paragraphs ?? []).map((one, at) => ({
      sentence: at + 1,
      says: one.sentence,
      figures: [...(keyed[at]?.sentence ?? "").matchAll(FIGURE_KEY)].flatMap((match) => byKey.get(match[1].trim()) ?? []).map((fact) => ({ reads: fact.reads, what: fact.label, when: whenOf(fact) })),
    })),
  }, null, 1);
}

/** The reader's answer, held to the sentences it was shown; null when it isn't one. */
export function readerFaults(answer: unknown, paragraphs: readonly string[]): ReaderFault[] | null {
  const list = answer && typeof answer === "object" ? (answer as { faults?: unknown }).faults : null;
  if (!Array.isArray(list)) return null;
  const shown = numbered(paragraphs);
  return list.flatMap((entry: unknown) => {
    const fault = (entry ?? {}) as { sentence?: unknown; kind?: unknown; why?: unknown; instead?: unknown };
    const at = typeof fault.sentence === "number" ? shown[fault.sentence - 1] : undefined;
    const kind = READER_KINDS.find((known) => known === fault.kind);
    return at && kind ? [{ ...at, kind, why: typeof fault.why === "string" ? fault.why : "", instead: typeof fault.instead === "string" ? fault.instead : "" }] : [];
  });
}

/** A reader's fault as the writer is sent it back. */
export const readerSays = (fault: ReaderFault) => `Paragraph ${fault.paragraph + 1} says "${fault.sentence}", which is ${fault.kind}. ${fault.why}${fault.instead ? ` It could say: "${fault.instead}"` : ""}`;

/** A sentence that only makes sense after the one before it. */
const POINTS_BACK = /^(?:they|it|this|that|these are|those)\b/i;

/**
 * The summary less each sentence the reader still calls untrue after the last try, and a sentence that points back to one.
 * Null when that can't be done: the first sentence, which names the dates, or too few paragraphs left. A report waits for
 * its next try rather than say something untrue.
 */
export function withoutWrong(checked: CheckedSummary): string[] | null {
  const wrong = (checked.read ?? []).filter((fault) => fault.kind === "untrue");
  if (!checked.paragraphs || wrong.length === 0) return checked.paragraphs;
  const kept = checked.paragraphs.map((paragraph, at) => {
    const bad = new Set(wrong.filter((fault) => fault.paragraph === at).map((fault) => fault.sentence));
    let left = false;
    return sentencesOf(paragraph).filter((sentence) => {
      left = bad.has(sentence) || (left && POINTS_BACK.test(sentence));
      return !left;
    });
  });
  if (kept[0][0] !== sentencesOf(checked.paragraphs[0])[0]) return null;
  const paragraphs = kept.filter((sentences) => sentences.length > 0).map((sentences) => sentences.join(" "));
  return paragraphs.length >= FEWEST_PARAGRAPHS ? paragraphs : null;
}
