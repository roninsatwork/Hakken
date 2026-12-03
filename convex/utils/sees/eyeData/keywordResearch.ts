/**
 * What Keyword research's pages hand the eye and Ask Hakken (keyword-research-ask-hakken-plan-2026-12-03.md; Anthony,
 * 3 December 2026: "lets do this"). Built here once, so each page, Ask Hakken's `read_keyword_research`
 * (`assistantKeywordResearchReads.ts`) and the eye's test on saved figures (`keywordResearchFindings.test.ts`) hand the
 * rules (`own/keywordResearch.ts`) the same figures, from the very read the page draws with.
 *
 * Never money: what a click costs advertisers (`cpc`), what a lookup cost (`costUsd`, `costs`) and what a keyword costs in
 * credits stay behind, because each builder names the figures it hands and none of those is one. Nor a page's title from
 * Google's results or an AI assistant's answer in its own words: text from the open web never reaches the chat. Every
 * name is the reader's own: a keyword, a website, a list, and the words for a search intent or a verdict from the
 * screen's translations (English from `messages/en.json` on the server).
 */

type Num = number | null;

/** The words a page reads a search intent and a verdict in: the screen's translations, or English on the server. */
export type ResearchNames = {
  /** A lookup's intent ("commercial"), as the page says it: its word, the code itself where it has none, null for none. */
  intent: (code: string | null) => string | null;
  /** A Content gap row's intent ("BUYING"), as the competitor's page says it: "Unknown" for a code it has no word for. */
  gapIntent: (code: string) => string;
  /** A list keyword's verdict ("NEW_PAGE"), as the page says it; null for none. */
  verdict: (code: string | null) => string | null;
  /** A lookup's country, as the page names it ("United Kingdom"): the screen's word, or the server's label. */
  country: (locationCode: number, label: string) => string;
};

/** What searchers want, as our data supplier judges a lookup's keyword (`researchWords.ts`'s INTENTS). */
const LOOKUP_INTENTS: readonly string[] = ["commercial", "informational", "navigational", "transactional"];
/** Content gap's own judgement of a competitor's keyword, as the competitor's page filters by it. */
const GAP_INTENTS: readonly string[] = ["BUYING", "RESEARCHING", "BRANDED", "IRRELEVANT", "OTHER"];
const VERDICTS: readonly string[] = ["WINNING", "IMPROVE", "NEW_PAGE", "TOO_HARD"];

/**
 * The names, from a reader of Keyword research's words (`keywordResearch`) and of Websites' intents
 * (`sites.common.intents`): the screens' `useTranslations`, or `englishWords` on the server. One mapping, so the eye,
 * Ask Hakken and the page never name an intent or a verdict two ways.
 */
export function researchNamesFrom(
  research: (key: string) => string,
  gapIntents: (key: string) => string,
  country: (locationCode: number, label: string) => string = (_code, label) => label,
): ResearchNames {
  return {
    country,
    intent: (code) => (code === null ? null : LOOKUP_INTENTS.includes(code) ? research(`intents.${code}`) : code),
    gapIntent: (code) => gapIntents(GAP_INTENTS.includes(code) ? code : "OTHER"),
    verdict: (code) => (code !== null && VERDICTS.includes(code) ? research(`verdicts.${code}`) : null),
  };
}

/** Each page's key in the eye's screen list (`screenEntries/keywordResearch.ts`), in Visibility's section, as the pages sit in its menu. */
export const RESEARCH_EYES = {
  lookUp: "visibility.researchLookUp",
  past: "visibility.researchPast",
  keyword: "visibility.researchKeyword",
  competitors: "visibility.researchCompetitors",
  competitor: "visibility.researchCompetitor",
  lists: "visibility.researchLists",
  list: "visibility.researchList",
} as const;
export type ResearchEye = keyof typeof RESEARCH_EYES;
/** The seven pages, by the names Ask Hakken's `read_keyword_research` takes (`assistantKeywordResearchReads.ts`). */
export const RESEARCH_SCREENS = ["lookUp", "past", "keyword", "competitors", "competitor", "lists", "list"] as const satisfies readonly ResearchEye[];

/**
 * Fields that are money, at any depth: what a click costs advertisers, what a lookup or a part of one cost, what a keyword
 * costs in credits. None is handed over; the tests hold every builder and Ask Hakken's read to it.
 */
export const RESEARCH_MONEY = ["cpc", "costUsd", "costs", "creditsPerKeyword", "spentUsd", "trafficValue", "competitionLevel"] as const;

/** Google's first page. */
const PAGE_ONE = 10;
/** Past lookups' "Easy" box: a KD under 30, the drawings' "easy" band (`researchWords.ts`'s `difficultyWord`). */
const EASY_UNDER = 30;
/** Look up lists the newest five lookups under its box, as the page draws them. */
const RECENT = 5;
/** A keyword's page draws its newest 12 months and Google's top five. */
const MONTHS_SHOWN = 12;
const TOP_SHOWN = 5;

/** A day as the pages write it, in English: "3 Dec 2026". */
const dayOf = (at: number) => new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
/** A month as the chart's hover says it, in English: "Dec 2025". */
const monthOf = (month: string) => new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
/** A page's address without its scheme, as the pages show it. */
const addressOf = (url: string | null) => (url ? url.replace(/^https?:\/\//, "").replace(/^www\./, "") : null);
const whole = (value: Num) => (value === null ? null : Math.round(value));

type LookupRow = {
  keyword: string;
  locationCode: number;
  country: string;
  host: string | null;
  state: string;
  openedAt: number;
  volume: Num;
  difficulty: Num;
  intent: string | null;
  position: Num;
  notInTop100: boolean;
};

type ListRow = { name: string; keywords: number; volume: number; tracked: number; host: string | null };

/** A lookup as a row the eye reads: its figures and where the website measured stands, never what it cost. */
function lookupRow(row: LookupRow, names: ResearchNames) {
  return {
    name: row.keyword,
    country: names.country(row.locationCode, row.country),
    ...(row.host ? { website: row.host } : {}),
    lookedUp: dayOf(row.openedAt),
    ...(row.state !== "READY" ? { state: row.state === "WAITING" ? "being looked up" : "not found" } : {}),
    volume: row.volume,
    difficulty: row.difficulty,
    intent: names.intent(row.intent),
    position: row.position,
    ...(row.host && row.notInTop100 ? { notInTop100: true } : {}),
  };
}

const listRow = (row: ListRow) => ({ name: row.name, keywords: row.keywords, volume: row.volume, tracked: row.tracked, ...(row.host ? { website: row.host } : {}) });

/** The mean of the figures held, to one decimal; null with none. */
function meanOf(values: readonly Num[]): Num {
  const held = values.filter((value): value is number => value !== null && Number.isFinite(value));
  return held.length === 0 ? null : Math.round((held.reduce((sum, value) => sum + value, 0) / held.length) * 10) / 10;
}

/**
 * A list of keywords summed over every row, not only the first the eye keeps (`pageData.ts` keeps 25): their search volume
 * added up, and the average keyword difficulty and position, so a rule sets one keyword against the whole list.
 */
function keywordTotals(rows: ReadonlyArray<{ volume: Num; difficulty: Num; position?: Num }>) {
  return {
    totalVolume: rows.reduce((sum, row) => sum + (row.volume ?? 0), 0),
    averageDifficulty: meanOf(rows.map((row) => row.difficulty)),
    averagePosition: meanOf(rows.map((row) => row.position ?? null)),
  };
}

/** Look up: how many keywords were looked up and lists made, the newest five lookups as the page lists them, and the lists. */
export function lookUpEye(lookups: readonly LookupRow[], lists: readonly ListRow[], names: ResearchNames) {
  const recent = lookups.slice(0, RECENT);
  return {
    lookups: lookups.length,
    lists: lists.length,
    ...keywordTotals(recent),
    rows: recent.map((row) => lookupRow(row, names)),
    researchLists: lists.map(listRow),
  };
}

/**
 * Past lookups: its four boxes over every lookup (looked up, on Google's first page, not in Google's top 100, easy), then
 * the table as it stands (`shown`: searched, filtered and sorted as the reader left it; every lookup, newest first, for
 * Ask Hakken), each keyword with its search volume, KD, search intent and the website's position.
 */
export function pastEye(lookups: readonly LookupRow[], names: ResearchNames, shown: readonly LookupRow[] = lookups) {
  return {
    lookups: lookups.length,
    onPageOne: lookups.filter((row) => row.position !== null && row.position <= PAGE_ONE).length,
    notInTop100: lookups.filter((row) => row.notInTop100).length,
    easy: lookups.filter((row) => row.difficulty !== null && row.difficulty < EASY_UNDER).length,
    ...(shown.length !== lookups.length ? { shown: shown.length } : {}),
    ...keywordTotals(shown),
    rows: shown.map((row) => lookupRow(row, names)),
  };
}

type TopPage = { position: number; url: string; domain: string; kind: string | null; strength: Num; linkingSites: Num; visits: Num; keywords: Num };
type KeywordRead = {
  keyword: string;
  locationCode: number;
  country: string;
  state: string;
  openedAt: number;
  serpBoughtAt: Num;
  overview: { volume: Num; difficulty: Num; intent: string | null; monthly: ReadonlyArray<{ month: string; volume: number }>; topTenStrength: Num } | null;
  top: readonly TopPage[] | null;
  forWebsite: {
    host: string;
    position: Num;
    url: string | null;
    notInTop100: boolean;
    visits: Num;
    strength: Num;
    tracked: boolean;
    verdict: string | null;
    competitors: ReadonlyArray<{ host: string; position: Num }>;
  } | null;
};

/** One of Google's results: its place, its website and page, and what is held of its figures. Never its title. */
export const researchResultRow = (page: TopPage) => ({
  position: page.position,
  name: page.domain,
  page: addressOf(page.url),
  ...(page.kind ? { kind: page.kind } : {}),
  strength: page.strength,
  linkingWebsites: page.linkingSites,
  traffic: whole(page.visits),
  keywords: page.keywords,
});

/**
 * A keyword's own page: its four boxes (search volume, KD, search intent, the website's position), its last 12 months,
 * Google's top five, and where the website and each of its competitors sit for it in Google's top 100 — held from the
 * lookup's first purchase, at no extra cost.
 */
export function keywordEye(lookup: KeywordRead, names: ResearchNames) {
  const site = lookup.forWebsite;
  const months = (lookup.overview?.monthly ?? []).slice(-MONTHS_SHOWN);
  return {
    keyword: lookup.keyword,
    country: names.country(lookup.locationCode, lookup.country),
    lookedUp: dayOf(lookup.openedAt),
    ...(lookup.state !== "READY" ? { state: lookup.state === "WAITING" ? "being looked up" : "not found" } : {}),
    ...(lookup.serpBoughtAt ? { googleCheckedOn: dayOf(lookup.serpBoughtAt) } : {}),
    volume: lookup.overview?.volume ?? null,
    difficulty: lookup.overview?.difficulty ?? null,
    intent: names.intent(lookup.overview?.intent ?? null),
    topTenStrength: lookup.overview?.topTenStrength ?? null,
    ...(site
      ? {
          website: site.host,
          position: site.position,
          ...(site.notInTop100 ? { notInTop100: true } : {}),
          ...(site.url ? { page: addressOf(site.url) } : {}),
          strength: site.strength,
          tracked: site.tracked,
          verdict: names.verdict(site.verdict),
          // Each competitor tracked beside the website, at its place in Google's top 100, or said not to be in it: a
          // blank place alone, which the eye drops, would read as not known.
          competitors: site.competitors.map((rival) => ({ name: rival.host, position: rival.position, ...(rival.position === null && lookup.serpBoughtAt ? { notInTop100: true } : {}) })),
        }
      : {}),
    months: months.map((point) => ({ month: monthOf(point.month), volume: point.volume })),
    top: (lookup.top ?? []).slice(0, TOP_SHOWN).map(researchResultRow),
  };
}

type Starts = { preparing: boolean; rivals: ReadonlyArray<{ host: string; gap: Num; ranksFor: Num; gapTraffic: Num }> };

/** Competitors: each competitor of the website, its organic keywords, its content gap and the gap's estimated visitors. */
export function competitorsEye(starts: Starts, website: string | null) {
  return {
    ...(website ? { website } : {}),
    ...(starts.preparing ? { preparing: true } : {}),
    competitors: starts.rivals.length,
    rows: starts.rivals.map((rival) => ({ name: rival.host, keywords: rival.ranksFor, contentGap: rival.gap, gapTraffic: whole(rival.gapTraffic) })),
  };
}

type Gap = {
  host: string;
  rivalHost: string;
  preparing: boolean;
  ranksFor: Num;
  visits: Num;
  rows: ReadonlyArray<{ keyword: string; position: number; volume: Num; difficulty: Num; intent: string; traffic: Num }>;
};

/**
 * A competitor's own page: its three boxes (its organic keywords, its content gap, gap traffic), then the content gap's
 * keywords — the ones it ranks for that the website doesn't — as the table stands (`shown`: searched, filtered and sorted
 * as the reader left it), or the most searched first for Ask Hakken.
 */
export function competitorEye(gap: Gap, names: ResearchNames, shown?: Gap["rows"]) {
  const rows = shown ?? [...gap.rows].sort((left, right) => (right.volume ?? -1) - (left.volume ?? -1));
  return {
    website: gap.host,
    competitor: gap.rivalHost,
    ...(gap.preparing ? { preparing: true } : {}),
    keywords: gap.ranksFor,
    contentGap: gap.rows.length,
    gapTraffic: whole(gap.visits),
    ...(rows.length !== gap.rows.length ? { shown: rows.length } : {}),
    ...keywordTotals(rows.map((row) => ({ volume: row.volume, difficulty: row.difficulty }))),
    rows: rows.map((row) => ({ name: row.keyword, position: row.position, volume: row.volume, difficulty: row.difficulty, intent: names.gapIntent(row.intent), traffic: whole(row.traffic) })),
  };
}

/** Research lists: how many lists, keywords and tracked keywords, then the table as it stands (`shown`), or every list. */
export function listsEye(lists: readonly ListRow[], shown: readonly ListRow[] = lists) {
  return {
    lists: lists.length,
    keywords: lists.reduce((sum, list) => sum + list.keywords, 0),
    tracked: lists.reduce((sum, list) => sum + list.tracked, 0),
    ...(shown.length !== lists.length ? { shown: shown.length } : {}),
    rows: shown.map(listRow),
  };
}

type ListKeyword = { text: string; volume: Num; difficulty: Num; intent: string | null; position: Num; url: string | null; verdict: string | null; tracked: boolean };
type ListRead = { name: string; host: string | null; rows: readonly ListKeyword[] };

/**
 * A list's own page: its four boxes (keywords and how many are tracked, their search volume added up, how many are worth a
 * new page and how many need the website's page improved), then its keywords as the table stands (`shown`), each with its
 * figures, the website's page for it and whether it's worth it.
 */
export function listEye(list: ListRead, names: ResearchNames, shown: readonly ListKeyword[] = list.rows) {
  const verdicts = (code: string) => list.rows.filter((row) => row.verdict === code).length;
  return {
    list: list.name,
    ...(list.host ? { website: list.host, worthANewPage: verdicts("NEW_PAGE"), improveYourPage: verdicts("IMPROVE") } : {}),
    keywords: list.rows.length,
    tracked: list.rows.filter((row) => row.tracked).length,
    volume: list.rows.reduce((sum, row) => sum + (row.volume ?? 0), 0),
    ...(shown.length !== list.rows.length ? { shown: shown.length } : {}),
    ...keywordTotals(shown),
    rows: shown.map((row) => ({
      name: row.text,
      volume: row.volume,
      difficulty: row.difficulty,
      intent: names.intent(row.intent),
      position: row.position,
      ...(row.url ? { page: addressOf(row.url) } : {}),
      verdict: names.verdict(row.verdict),
      tracked: row.tracked,
    })),
  };
}
