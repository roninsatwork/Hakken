import { checksFor, newestOfEach, rivalChecksFor, type SiteLine, type SitePoint } from "./visibilityChecks";

/**
 * What Visibility's screens hand their eye (ask-hakken-every-chart-page-plan-2026-11-03.md, section 10): each page's
 * own figures, built here once from the answers the page already reads, so the page, a chat app's question
 * (`chatAppEyes/visibility.ts`, ask-hakken-from-ai-chat-apps-plan-2026-11-21.md, Option B) and the test of its rules
 * (`convex/utils/sees/visibilityPeriods.test.ts`) build them the same way. Every name is the reader's own, handed in by
 * the page, or English from `messages/en.json` on the server; every count is over the whole list the page shows (a long
 * list reaches the eye cut to its first rows, so a list is handed the most telling first). Never a guessed money figure
 * (decision 4): what adverts cost and what visits would be worth stay stored and unshown.
 */

type Series = readonly SiteLine[];
type Line = SiteLine;
type Point = SitePoint;
export type Words = Record<string, string>;

/** The middle of a list of figures. */
function middleOf(values: readonly number[]): number | null {
  const sorted = [...values].sort((left, right) => left - right);
  if (sorted.length === 0) return null;
  const at = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[at] : (sorted[at - 1] + sorted[at]) / 2;
}

/** How a chart's step is written: the screen's own formatters, or British English on the server. */
export type StepLabels = { month: (month: string) => string; day: (day: string) => string };
export const ENGLISH_STEPS: StepLabels = {
  month: (month) => new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }),
  day: (day) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }),
};

// --- Competitors ---

type Figure = number | null;
type GroupFigures = ReadonlyArray<{ host: string; isYou: boolean; estimatedTraffic: Figure; keywords: Figure; top3: Figure; referringDomains: Figure; domainRank: Figure }>;
type Rivals = ReadonlyArray<{ host: string; beatsYouOn: number; youBeatOn: number; comparedOn: number; verdict: string }>;
type RivalMoves = ReadonlyArray<{ host: string; newSearches: number; climbed: number; fell: number; visits: Figure; visitsBefore: Figure }>;
const traffic = { estimatedTraffic: (point: Point) => point.estimatedTraffic };

/** Side by side: each website's newest check, the chart's lines against the check before, the searches compared, the moves. */
export function sideBySideSeen(figures: GroupFigures, rivals: Rivals, series: Series | undefined, moves: RivalMoves | undefined, names: Words) {
  const pick = (row: GroupFigures[number]) => ({ estimatedTraffic: row.estimatedTraffic, keywords: row.keywords, top3: row.top3, referringDomains: row.referringDomains });
  const own = figures.find((row) => row.isYou);
  return {
    group: {
      ...(own ? { you: { name: own.host, now: pick(own) } } : {}),
      rivals: figures.filter((row) => !row.isYou).map((row) => ({ name: row.host, now: pick(row) })),
      ...(series ? { lines: { you: checksFor(series.find((line) => line.isYou), traffic), rivals: rivalChecksFor(series, traffic) } } : {}),
      compared: rivals.map((row) => ({ name: row.host, beatsYouOn: row.beatsYouOn, youBeatOn: row.youBeatOn, comparedOn: row.comparedOn, verdict: row.verdict })),
      ...(moves ? { lately: moves.map((row) => ({ name: row.host, newSearches: row.newSearches, climbed: row.climbed, fell: row.fell, visits: row.visits, visitsBefore: row.visitsBefore })) } : {}),
      names,
    },
  };
}

type MarketRow = { host: string; role: string; keywords: number | null; traffic: number | null; sharedKeywords: number | null };

/** The market map, worked out over every website the chart draws: who shares most with you, and the market's middle. */
export function marketSeen(rows: readonly MarketRow[], names: Words) {
  const you = rows.find((row) => row.role === "YOU");
  const others = rows.filter((row) => row.role !== "YOU");
  const most = (role: string) => others.filter((row) => row.role === role && (row.sharedKeywords ?? 0) > 0).sort((left, right) => (right.sharedKeywords ?? 0) - (left.sharedKeywords ?? 0))[0];
  const measured = others.filter((row) => (row.keywords ?? 0) > 0 && row.traffic !== null);
  const row = (entry: MarketRow | undefined) => (entry ? { name: entry.host, role: entry.role, keywords: entry.keywords, traffic: entry.traffic, sharedKeywords: entry.sharedKeywords } : null);
  const yours = you?.traffic ?? null;
  return {
    market: {
      you: row(you),
      outsider: row(most("FOUND")),
      rival: row(most("RIVAL")),
      middle: {
        websites: measured.length,
        traffic: middleOf(measured.map((entry) => entry.traffic!)),
        keywords: middleOf(measured.map((entry) => entry.keywords!)),
        perSearch: middleOf(measured.map((entry) => entry.traffic! / entry.keywords!)),
        more: yours === null ? null : measured.filter((entry) => entry.traffic! > yours).length,
      },
      websites: [...rows].sort((left, right) => (right.sharedKeywords ?? -1) - (left.sharedKeywords ?? -1)).map(row),
      names,
    },
  };
}

type OrganicRecord = {
  website: { host: string; kind: string | null; certainty: string | null; keywords: number | null; traffic: number | null; sharedKeywords: number; averagePosition: number | null; day: string | null } | null;
  beside: ReadonlyArray<{ host: string; role: string; keywords: number | null; traffic: number | null; sharedKeywords: number | null }>;
};

/**
 * An organic competitor's own page (competitor-overview-plan-2026-12-01.md): its figures as the four boxes show them,
 * your website's under them, and the competitors its chart sets it beside.
 */
export function organicCompetitorSeen(record: OrganicRecord | null | undefined, names: Words) {
  const website = record?.website;
  if (!website) return undefined;
  const you = record.beside.find((row) => row.role === "YOU");
  return {
    organicCompetitor: {
      name: website.host, kind: website.kind, certainty: website.certainty, day: website.day,
      keywords: website.keywords, traffic: website.traffic, sharedKeywords: website.sharedKeywords, averagePosition: website.averagePosition,
      you: you ? { name: you.host, keywords: you.keywords, traffic: you.traffic } : null,
      competitors: record.beside.filter((row) => row.role === "RIVAL").map((row) => ({ name: row.host, keywords: row.keywords, traffic: row.traffic, sharedKeywords: row.sharedKeywords })),
      names,
    },
  };
}

type Shared = { total: number; rows: ReadonlyArray<{ keyword: string; theirPosition: number; yourPosition: number; volume: number | null; theirTraffic: number | null }> };
type Cited = ReadonlyArray<{ times: number }>;

/** What a competitor did last month, beside every competitor's average (competitor-comparison-plan-2026-12-01.md). */
type Lately = { newSearches: number; climbed: number; fell: number; average: { newSearches: number | null; climbed: number | null; fell: number | null } };

/**
 * A competitor's own screen: the four boxes, its line and yours over the chart's months, the keywords it leads, the
 * table, its pages AI cites and what it did last month.
 */
export function rivalSeen(rival: string, figures: GroupFigures, verdict: string | null, sharedAll: number | null | undefined, lead: string, shared: Shared, series: Series | undefined, cited: Cited | undefined, names: Words, lately?: Lately) {
  const mine = figures.find((row) => row.isYou);
  const their = figures.find((row) => !row.isYou && row.host === rival);
  if (!mine || !their) return undefined;
  const pick = (row: GroupFigures[number]) => ({ estimatedTraffic: row.estimatedTraffic, keywords: row.keywords, referringDomains: row.referringDomains, domainRank: row.domainRank });
  const line = (entry: Line | undefined) => [...(entry?.before ? [entry.before] : []), ...(entry?.points ?? [])].map((point) => ({ day: point.lastDay, estimatedTraffic: point.estimatedTraffic ?? null }));
  return {
    rival: {
      name: rival, yours: pick(mine), theirs: pick(their), verdict,
      ...(sharedAll !== undefined && sharedAll !== null ? { sharedAll } : {}),
      ...(lead === "THEM" ? { theyLead: shared.total } : {}),
      shared: shared.rows.map((row) => ({ keyword: row.keyword, theirPosition: row.theirPosition, yourPosition: row.yourPosition, volume: row.volume, theirTraffic: row.theirTraffic })),
      yourLine: line(series?.find((entry) => entry.isYou)), theirLine: line(series?.find((entry) => !entry.isYou && entry.host === rival)),
      ...(cited ? { citedPages: cited.length, cited: cited.reduce((sum, row) => sum + row.times, 0) } : {}),
      ...(lately ? { lately } : {}),
      names,
    },
  };
}

// --- AI answers ---

type Mention = { prompt: string; engine: string; asked: number; named: number; recommended: number; warnedAgainst: number; lastStance: string | null };

/** Mentions: each assistant over every question, each on the chart against the check before, the questions never named. */
export function aiMentionsSeen(rows: readonly Mention[], line: Line | undefined, engineLabel: (engine: string) => string, names: Words) {
  const engines = [...new Set(rows.map((row) => row.engine))].map((name) => {
    const of = rows.filter((row) => row.engine === name);
    return { name: engineLabel(name), asked: of.reduce((sum, row) => sum + row.asked, 0), named: of.reduce((sum, row) => sum + row.named, 0), recommended: of.reduce((sum, row) => sum + row.recommended, 0) };
  });
  const dated = (line?.points ?? []).filter((point) => point.ai.length > 0);
  const newest = dated.at(-1);
  const first = line?.before && line.before.ai.length > 0 ? line.before : dated.length > 1 ? dated[0] : null;
  const prompts = [...new Set(rows.map((row) => row.prompt))];
  return {
    mentions: {
      engines,
      moved: newest ? newest.ai.map((entry) => {
        const before = first?.ai.find((one) => one.engine === entry.engine);
        return { name: engineLabel(entry.engine), named: entry.named, asked: entry.asked, ...(before ? { namedBefore: before.named, askedBefore: before.asked } : {}) };
      }) : [],
      questions: prompts.length,
      neverNamed: prompts.filter((prompt) => rows.some((row) => row.prompt === prompt && row.asked > 0) && rows.every((row) => row.prompt !== prompt || row.named === 0)).length,
      warned: rows.reduce((sum, row) => sum + row.warnedAgainst, 0),
      names,
    },
    answers: rows.map((row) => ({ question: row.prompt, engine: engineLabel(row.engine), asked: row.asked, named: row.named, recommended: row.recommended, lastStance: row.lastStance })),
  };
}

type Voice = ReadonlyArray<{ engine: string; asked: number; lastDay: string | null; sites: ReadonlyArray<{ host: string; isYou: boolean; named: number }> }>;

/** `readShareOfVoice`'s answer: each website's count of every answer kept (`named`), and of the newest answers only (`latest`). */
type VoiceRead = ReadonlyArray<{ engine: string; asked: number; answered?: number | null; lastDay: string | null; sites: ReadonlyArray<{ host: string; isYou: boolean; named: number; latest?: number }> }>;

/**
 * The share read's newest answers only: each question counted once, by its newest answer, and `asked` the questions
 * answered. The same questions are asked at every check, so every answer kept counts one question many times (Anthony,
 * 17 December 2026, then "Newest too" for Ask Hakken in ChatGPT and Claude). A summary not added up again since then
 * holds no newest answers, and counts none.
 */
export function newestVoice(engines: VoiceRead): Voice {
  return engines.map((engine) => ({
    engine: engine.engine,
    asked: engine.answered ?? 0,
    lastDay: engine.lastDay,
    sites: engine.sites.map((entry) => ({ host: entry.host, isYou: entry.isYou, named: entry.latest ?? 0 })),
  }));
}

/** Share of voice: each assistant by its name on screen, with every website's answers naming it, yours marked. */
export function shareSeen(engines: Voice, engineLabel: (engine: string) => string) {
  return { voice: { engines: engines.map((engine) => ({ name: engineLabel(engine.engine), asked: engine.asked, websites: engine.sites.map((entry) => ({ name: entry.host, named: entry.named, you: entry.isYou ? 1 : 0 })) })) } };
}

type Radar = { months: string[]; businesses: ReadonlyArray<{ host: string; you: boolean; mentions: number | null; before: number | null; asks: number | null; pagesCited: number; series: Array<number | null> }>; questions: ReadonlyArray<{ question: string; volume: number; you: number | null; rivals: readonly string[] }> };

/** Brand radar: each business against the month before, its pages cited and its line, and the questions naming rivals only. */
export function radarSeen(data: Radar, names: Words) {
  return {
    radar: {
      businesses: data.businesses.map((row) => ({ name: row.host, you: row.you ? 1 : 0, mentions: row.mentions, before: row.before, asks: row.asks, pagesCited: row.pagesCited, months: row.series })),
      months: data.months,
      questionsAll: data.questions.length,
      rivalsNotYou: data.questions.filter((row) => row.you === null && row.rivals.length > 0).length,
      questions: [...data.questions].sort((left, right) => right.volume - left.volume).map((row) => ({ question: row.question, volume: row.volume, you: row.you, rivals: row.rivals.length })),
      names,
    },
  };
}

// Web mentions came off Visibility on 30 November 2026, with its builders (web-mentions-removal-2026-11-30.md).

// --- Reviews ---

type ReviewMonth = { month: string; new: number | null; total: number | null };
type Reviews = {
  figures: { googleRating: number | null; total: number; newIn: number; waiting: number; oldestWaitingDays: number | null; replied: number; fiveStar: number | null };
  competitors: { count: number; ratingLow: number | null; ratingHigh: number | null; fiveStar: number | null; mostReplied: { name: string; share: number } | null };
  months: readonly ReviewMonth[];
  rows: ReadonlyArray<{ day: string; stars: number }>;
};
/** The competitors' months, a read of their own (`competitorReviewMonths`). */
type CompetitorMonths = { newIn: number | null; lines: ReadonlyArray<{ name: string; months: readonly ReviewMonth[] }> };

const percent = (share: number | null) => (share === null ? null : Math.round(share * 100));

/** Reviews: the boxes, the competitors' figures beside them, and the last 12 months, yours and theirs. */
export function reviewsSeen(data: Reviews, theirs: CompetitorMonths | null | undefined, names: Words) {
  const low = data.rows.filter((row) => row.stars <= 3).length;
  return {
    reviews: {
      rating: data.figures.googleRating === null ? null : Math.round(data.figures.googleRating * 10) / 10,
      held: data.figures.total, new12Months: data.figures.newIn, waiting: data.figures.waiting, oldestWaitingDays: data.figures.oldestWaitingDays,
      replied: data.figures.replied, fiveStarPercent: percent(data.figures.fiveStar), oneToThreeStars: low,
      competitors: {
        count: data.competitors.count, ratingLow: data.competitors.ratingLow, ratingHigh: data.competitors.ratingHigh,
        new12Months: theirs?.newIn ?? null, fiveStarPercent: percent(data.competitors.fiveStar),
        mostReplied: data.competitors.mostReplied ? { name: data.competitors.mostReplied.name, percent: percent(data.competitors.mostReplied.share) } : null,
      },
      names,
    },
    months: data.months.map((month) => ({ month: month.month, new: month.new, total: month.total })),
    competitorMonths: (theirs?.lines ?? []).map((line) => ({ name: line.name, new: line.months.map((month) => month.new), total: line.months.map((month) => month.total) })),
  };
}

type ReviewBusinesses = {
  months?: readonly string[];
  rows: ReadonlyArray<{ name: string; source: string; you: boolean; rating: number | null; reviews: number | null; newIn: number | null; replied: number | null; newest: string | null; stars: readonly number[] }>;
  lines?: ReadonlyArray<{ name: string; total: ReadonlyArray<number | null>; new: ReadonlyArray<number | null> }>;
};

/**
 * Competitor reviews: each business's profile, and its reviews at each month's end over the last 12 months. Your Google
 * profile goes by the name the page gives it (`youName`, "Guildford office"), so the eye and the table say the same.
 */
export function reviewsRivalsSeen(data: ReviewBusinesses, sourceName: (source: string) => string, youName?: string) {
  return {
    group: {
      businesses: data.rows.map((row) => ({
        name: row.you && row.source === "GOOGLE" && youName ? youName : row.name, source: sourceName(row.source), google: row.source === "GOOGLE" ? 1 : 0, you: row.you ? 1 : 0, rating: row.rating, reviews: row.reviews,
        new12Months: row.newIn, repliedPercent: percent(row.replied), newest: row.newest, fiveStars: row.stars[4] ?? null, oneToThreeStars: row.stars.length === 5 ? row.stars[0] + row.stars[1] + row.stars[2] : null,
      })),
    },
    months: (data.months ?? []).map((month, at) => ({ month, ...Object.fromEntries((data.lines ?? []).map((line) => [line.name, line.total[at] ?? null])) })),
  };
}

// --- The Overview and Site audit (Paid search left on 30 November 2026, paid-search-removal-2026-11-30.md) ---

type Extras = { competitors: { you: { visits: Figure; keywords: Figure }; rivals: ReadonlyArray<{ host: string; visits: Figure; keywords: Figure; shared: Figure; sharedVisits: Figure }> } };

/** The Overview: the panels' figures against the check before the dates, the assistants, and the website beside its rivals. */
export function overviewSeen(line: Line | undefined, extras: Extras | undefined, engineLabel: (engine: string) => string, names: Words) {
  if (!line) return undefined;
  const newest = newestOfEach(line.points);
  const named = (point: Point | null | undefined, engine: string) => point?.ai.find((entry) => entry.engine === engine);
  return {
    headline: checksFor(line, {
      estimatedTraffic: (point) => point.estimatedTraffic,
      keywords: (point) => point.rankedKeywordsTotal ?? point.keywords,
      top3: (point) => (point.allBands ?? point.bands)?.p01_03,
      referringDomains: (point) => point.referringDomains,
      aiOverviewRefs: (point) => point.aiOverviewRefs,
    }, { host: line.host }),
    assistants: { engines: (newest?.ai ?? []).map((entry) => ({ name: engineLabel(entry.engine), named: entry.named, asked: entry.asked, ...(named(line.before, entry.engine) ? { namedBefore: named(line.before, entry.engine)!.named } : {}) })) },
    ...(newest?.allBands ? { bands: newest.allBands } : {}),
    ...(extras ? {
      rivals: {
        youName: line.host, you: { visits: extras.competitors.you.visits, keywords: extras.competitors.you.keywords },
        rivals: extras.competitors.rivals.map((row) => ({ name: row.host, visits: row.visits, keywords: row.keywords, shared: row.shared, sharedVisits: row.sharedVisits })),
        middleName: names.middle ?? "", sharedName: names.shared ?? "",
      },
    } : {}),
  };
}

type Audit = { day: string; pagesCrawled: number; pagesFound: Figure; onPageScore: Figure; turnedAway: unknown; issues: ReadonlyArray<{ check: string; severity: string; pages: number }> };

/** Site audit: the newest crawl's boxes and problems by their names on screen, the crawls against the one before, the money pages. */
/**
 * Site audit's visits over the last 12 months as a line the eye reads (site-audit-redo-plan-2026-11-30.md): each visit's
 * crawled pages and Site health, the newest against the one before it. The screen draws them as stacked bars.
 */
export function auditYearLine(host: string, visits: ReadonlyArray<{ day: string; pagesCrawled: number; onPageScore: number | null }>): Line {
  const points = visits.map((visit) => ({ day: visit.day, lastDay: visit.day, crawledPages: visit.pagesCrawled, ...(visit.onPageScore !== null ? { onPageScore: Math.round(visit.onPageScore) } : {}) }) as unknown as Point);
  return { host, isYou: true, points, before: null };
}

export function auditSeen(audit: Audit, line: Line | undefined, label: (check: string) => string, names: Words) {
  return {
    crawl: {
      day: audit.day, pagesCrawled: audit.pagesCrawled, pagesFound: audit.pagesFound, onPageScore: audit.onPageScore, turnedAway: audit.turnedAway ? 1 : 0,
      issues: audit.issues.map((issue) => ({ name: label(issue.check), severity: issue.severity, pages: issue.pages })),
      names: { errors: names.errors ?? "" },
    },
    crawls: checksFor(line, { brokenPages: (point) => point.brokenPages, onPageScore: (point) => point.onPageScore, crawledPages: (point) => point.crawledPages }, { host: names.host ?? "" }),
  };
}

// --- Rows a screen puts together before its eye reads them ---

/** The market map's websites as its chart draws them: a website found ranking beside you only when judged a competitor, unless every one is asked for. */
export function marketMapRows<Row extends { role: string; kind: string | null }>(rows: readonly Row[], everything: boolean): Row[] {
  return rows.filter((row) => row.role !== "FOUND" || everything || row.kind === null || row.kind === "COMPETITOR");
}

// --- Names a screen reads out, in the reader's words or English (`utils/sees/serverWords.ts`) ---

/** A `useTranslations`-shaped reader of one namespace. */
type Say = ((key: string, values?: Record<string, string | number>) => string) & { has: (key: string) => boolean };

/** An AI engine's name (`aiEngines`), as `useEngineLabel` gives it. */
export function engineNameFrom(t: Say) {
  return (engine: string) => {
    if (engine === "ai_mode") return t("aiMode");
    if (engine === "google_ai_overview") return t("googleAiOverview");
    return t.has(engine) ? t(engine) : engine;
  };
}

/** A results-page feature's name (`sites.common.features`): ours where we have one, else DataForSEO's own, made readable. */
export function featureNameFrom(t: Say) {
  return (feature: string) => (t.has(feature) ? t(feature) : feature.replace(/_/g, " ").replace(/^./, (first) => first.toUpperCase()));
}

/** A site audit check's name (`sites.audit`): ours where we have one, else the check's own code in words. */
export function auditCheckNameFrom(t: Say) {
  return (check: string) => (t.has(`checks.${check}`) ? t(`checks.${check}`) : check.replace(/_/g, " "));
}

/** Words that open a sentence: "The month before" for "the month before". */
export const capitalised = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);
