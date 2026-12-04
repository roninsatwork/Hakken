import type { Infer } from "convex/values";
import type {
  competitorGapShape,
  competitorStartsShape,
  lookupAnswersShape,
  lookupIdeasShape,
  lookupOverviewShape,
  lookupResultsShape,
  pastLookupsShape,
  researchListShape,
  researchListsShape,
} from "../keywordResearchShapes";

/**
 * Keyword research's pages as Ask Hakken reads them (keyword-research-ask-hakken-plan-2026-12-03.md): the figures each
 * page shows, built once from the page's own reads, so the eye's chat on the page and Ask Hakken's tool away from it
 * are handed the same thing. Plain code, free of any Convex function, so the screens and the server share it.
 *
 * In the SEO terms list's words (30 November 2026): search volume, KD, search intent, organic keywords, content gap,
 * tracked keywords. Never money: what a click costs and what a lookup cost stay out.
 *
 * The eye's own finding rules for these pages are left for later (the plan, "Left out"). Until then its general rules
 * must find nothing here, or the panel would show findings no one has checked, so no field shares a name with a figure
 * those rules count (`convex/utils/sees/measures.ts`: no `keywords`, `traffic`, `visits`, `searches`, `linkingWebsites`
 * and the rest). `convex/utils/researchPageData.test.ts` holds it.
 */

type PastLookups = Infer<typeof pastLookupsShape>;
type LookupOverview = NonNullable<Infer<typeof lookupOverviewShape>>;
type LookupResults = NonNullable<Infer<typeof lookupResultsShape>>;
type LookupIdeas = NonNullable<Infer<typeof lookupIdeasShape>>;
type LookupAnswers = NonNullable<Infer<typeof lookupAnswersShape>>;
type CompetitorStarts = Infer<typeof competitorStartsShape>;
type CompetitorGap = NonNullable<Infer<typeof competitorGapShape>>;
type ResearchLists = Infer<typeof researchListsShape>;
type ResearchList = NonNullable<Infer<typeof researchListShape>>;
type TopPage = NonNullable<LookupOverview["topResult"]>;

/** In Google's top 10, as Past lookups' box counts it. */
export const RESEARCH_TOP_TEN = 10;
/** Easy to rank for: KD under this, as Past lookups' box counts it. */
export const RESEARCH_EASY_UNDER = 30;
/** How many of the last lookups Look up shows. */
export const RESEARCH_RECENT = 5;

/** Each page's key for the eye (`visibility.research…`): Keyword research sits under Visibility's switch. */
export const RESEARCH_EYE_KEYS = {
  lookUp: "visibility.researchLookUp",
  pastLookups: "visibility.researchPastLookups",
  keyword: "visibility.researchKeyword",
  results: "visibility.researchResults",
  ideas: "visibility.researchIdeas",
  aiAnswers: "visibility.researchAiAnswers",
  competitors: "visibility.researchCompetitors",
  competitor: "visibility.researchCompetitor",
  lists: "visibility.researchLists",
  list: "visibility.researchList",
} as const;

/** "Worth it", in the page's own words (`keywordResearch.verdicts`). */
const WORTH_IT: Record<string, string> = {
  WINNING: "Already winning",
  IMPROVE: "Improve your page",
  NEW_PAGE: "Worth a new page",
  TOO_HARD: "Too hard for now",
};
const worthIt = (verdict: string | null) => (verdict ? WORTH_IT[verdict] ?? null : null);

/** Each kind of idea, as the menu names it. */
const IDEA_KINDS: Record<LookupIdeas["kind"], string> = { TERMS: "Terms match", QUESTIONS: "Questions", ALSO_RANK: "Also rank for" };

/** A day as the pages date it, "2026-12-03". */
const dayOf = (at: number | null | undefined) => (typeof at === "number" ? new Date(at).toISOString().slice(0, 10) : null);

/** Sample figures (a test run's), said once where a page holds them, so they are never read as real. */
const sampled = (sample: boolean) => (sample ? { sampleFiguresNotReal: true } : {});

/** One of Google's results, as Overview's top five and Google's results list it. */
function resultRow(page: TopPage) {
  return {
    position: page.position,
    website: page.domain,
    address: page.url,
    title: page.title,
    pageKind: page.kind,
    strength: page.strength,
    linkingSites: page.linkingSites,
    monthlyVisits: page.visits,
    keywordsItRanksFor: page.keywords,
    topKeyword: page.topKeyword,
  };
}

/** Look up: what a new keyword costs, and the last few lookups to go back to. */
export function lookUpPageData(lookups: PastLookups, setup: { creditsPerKeyword: number; limits: { reuseDays: number } } | null | undefined) {
  return {
    ...(setup ? { cost: { creditsForEachNewKeyword: setup.creditsPerKeyword, freeIfLookedUpInTheLastDays: setup.limits.reuseDays } } : {}),
    recentLookups: lookups.slice(0, RESEARCH_RECENT).map((row) => ({ keyword: row.keyword, country: row.country, searchVolume: row.volume, lookedUp: dayOf(row.openedAt) })),
  };
}

/** Past lookups: its four boxes, then every keyword looked up, newest first. */
export function pastLookupsPageData(lookups: PastLookups) {
  const oldest = lookups.length > 0 ? Math.min(...lookups.map((row) => row.openedAt)) : null;
  return {
    figures: {
      lookedUp: lookups.length,
      since: dayOf(oldest),
      inGoogleTop10: lookups.filter((row) => row.position !== null && row.position <= RESEARCH_TOP_TEN).length,
      notInGoogleTop100: lookups.filter((row) => row.notInTop100).length,
      kdUnder30: lookups.filter((row) => row.difficulty !== null && row.difficulty < RESEARCH_EASY_UNDER).length,
    },
    lookups: lookups.map((row) => ({
      keyword: row.keyword,
      country: row.country,
      website: row.host,
      searchVolume: row.volume,
      kd: row.difficulty,
      searchIntent: row.intent,
      yourPosition: row.position,
      notInGoogleTop100: row.notInTop100,
      lookedUp: dayOf(row.openedAt),
      ...sampled(row.sample),
    })),
  };
}

/** A keyword's Overview: its figures, what it means for the website, its 24 months, its countries and Google's top five. */
export function keywordPageData(lookup: LookupOverview) {
  const overview = lookup.overview;
  const forWebsite = lookup.forWebsite;
  return {
    keyword: lookup.keyword,
    country: lookup.country,
    lookedUp: dayOf(lookup.openedAt),
    ...sampled(lookup.sample),
    figures: overview
      ? {
          searchVolume: overview.volume,
          kd: overview.difficulty,
          linkingSitesToReachTopTen: overview.topTenLinkingSites,
          topTenStrength: overview.topTenStrength,
          searchIntent: overview.intent,
          resultsOnGoogle: overview.resultsCount,
          onGooglesPage: overview.serpKinds,
        }
      : null,
    topResult: lookup.topResult ? resultRow(lookup.topResult) : null,
    forYourWebsite: forWebsite
      ? {
          website: forWebsite.host,
          worthIt: worthIt(forWebsite.verdict),
          yourPosition: forWebsite.position,
          yourPage: forWebsite.url,
          notInGoogleTop100: forWebsite.notInTop100,
          yourMonthlyVisits: forWebsite.visits,
          yourStrength: forWebsite.strength,
          tracked: forWebsite.tracked,
          competitors: forWebsite.competitors.map((row) => ({ website: row.host, position: row.position })),
        }
      : null,
    searchVolumeByMonth: (overview?.monthly ?? []).map((row) => ({ month: row.month, searchVolume: row.volume })),
    searchVolumeByCountry: lookup.countries
      .filter((row) => row.state === "HOME" || row.state === "READY")
      .map((row) => ({ country: row.label, searchVolume: row.volume })),
    googleTopFive: (lookup.top ?? []).map(resultRow),
  };
}

/** Google's results: the top ten with each page's figures, and where the website and its competitors are in the top 100. */
export function resultsPageData(results: LookupResults) {
  return {
    keyword: results.keyword,
    country: results.country,
    checked: dayOf(results.checkedAt),
    ...(results.from ? { askedFrom: results.from } : {}),
    ...sampled(results.sample),
    googleTopTen: results.rows.map((row) => ({ ...resultRow(row), whose: row.who === "YOU" ? "yours" : row.who === "RIVAL" ? "a tracked website's" : null })),
    youAndYourCompetitors: results.beyond.map((row) => ({ website: row.domain, whose: row.who === "YOU" ? "yours" : "a tracked website's", position: row.position, address: row.url })),
  };
}

/** One kind of idea: how many of each kind, then the ideas, with the website's position on each. */
export function ideasPageData(ideas: LookupIdeas) {
  return {
    keyword: ideas.keyword,
    country: ideas.country,
    kind: IDEA_KINDS[ideas.kind],
    ...sampled(ideas.sample),
    howManyOfEachKind: { termsMatch: ideas.counts.TERMS, questions: ideas.counts.QUESTIONS, alsoRankFor: ideas.counts.ALSO_RANK },
    // Each idea without what a click costs (Anthony, 2026-11-03: "Yes, all of it").
    ideas: ideas.rows.map((row) => ({ keyword: row.keyword, searchVolume: row.volume, kd: row.difficulty, searchIntent: row.intent, yourPosition: row.position, yourPage: row.page })),
  };
}

/** What the AI says: the question, each assistant's answer and who it names, and Google's AI Overview searches. */
export function aiAnswersPageData(answers: LookupAnswers) {
  return {
    keyword: answers.keyword,
    country: answers.country,
    question: answers.question,
    asked: dayOf(answers.askedAt),
    ...sampled(answers.sample),
    figures: answers.figures,
    answers: answers.engines.map((engine) => ({
      assistant: engine.engine,
      answered: engine.answered,
      yourPlaceAmongBusinessesNamed: engine.yourPlace,
      competitorsNamed: engine.rivalsNamed,
      businessesNamed: engine.named.map((entry) => entry.host),
      yourPagesCited: engine.citedYours,
      answer: engine.answer,
    })),
    mostNamed: answers.mostNamed.map((row) => ({ business: row.host, whose: row.who === "YOU" ? "yours" : row.who === "RIVAL" ? "a tracked website" : null, answersNamingIt: row.count })),
    aiOverviewSearches: answers.searches.map((row) => ({ search: row.query, timesSeen: row.times, yourPage: row.page })),
  };
}

/** Competitors: each competitor of the website, the biggest content gap first, as the page opens. */
export function competitorsPageData(host: string, starts: CompetitorStarts) {
  return {
    website: host,
    ...(starts.preparing ? { preparing: "The website's keywords are being prepared, so the content gaps aren't ready yet." } : {}),
    competitors: [...starts.rivals]
      .sort((left, right) => (right.gap ?? -1) - (left.gap ?? -1))
      .map((rival) => ({
        competitor: rival.host,
        organicKeywords: rival.ranksFor,
        contentGap: starts.preparing ? null : rival.gap,
        gapTraffic: starts.preparing ? null : rival.gapTraffic,
      })),
  };
}

/** A competitor's page: its three boxes, then its content gap, the most searched first. */
export function competitorPageData(gap: CompetitorGap) {
  return {
    website: gap.host,
    competitor: gap.rivalHost,
    ...(gap.preparing ? { preparing: "The website's keywords are being prepared, so the content gap isn't ready yet." } : {}),
    figures: {
      contentGap: gap.preparing ? null : gap.rows.length,
      organicKeywords: gap.ranksFor,
      gapTraffic: gap.visits === null ? null : Math.round(gap.visits),
    },
    contentGap: gap.rows.map((row) => ({
      keyword: row.keyword,
      theirPosition: row.position,
      searchVolume: row.volume,
      kd: row.difficulty,
      searchIntent: row.intent,
      theirMonthlyVisits: row.traffic,
    })),
  };
}

/** Research lists: the four boxes, then every list, the last changed first. */
export function listsPageData(lists: ResearchLists) {
  const sum = (pick: (row: ResearchLists[number]) => number) => lists.reduce((total, row) => total + pick(row), 0);
  return {
    figures: {
      researchLists: lists.length,
      keywordsOnTheLists: sum((row) => row.keywords),
      searchVolume: sum((row) => row.volume),
      trackedKeywords: sum((row) => row.tracked),
    },
    lists: lists.map((row) => ({
      name: row.name,
      website: row.host,
      keywordCount: row.keywords,
      searchVolume: row.volume,
      trackedKeywords: row.tracked,
      changed: dayOf(row.updatedAt),
    })),
  };
}

/** A list's page: its four boxes, then its keywords, each with its page and whether it's worth it. */
export function listPageData(list: ResearchList) {
  const verdicts = (verdict: string) => list.rows.filter((row) => row.verdict === verdict).length;
  return {
    name: list.name,
    website: list.host,
    figures: {
      keywordCount: list.rows.length,
      trackedKeywords: list.rows.filter((row) => row.tracked).length,
      searchVolume: list.rows.reduce((total, row) => total + (row.volume ?? 0), 0),
      // Worth it is worked out against the list's website: none without one.
      ...(list.host ? { worthANewPage: verdicts("NEW_PAGE"), improveYourPage: verdicts("IMPROVE") } : {}),
    },
    keywords: list.rows.map((row) => ({
      keyword: row.text,
      searchVolume: row.volume,
      kd: row.difficulty,
      searchIntent: row.intent,
      yourPosition: row.position,
      yourPage: row.url,
      worthIt: worthIt(row.verdict),
      tracked: row.tracked,
      added: dayOf(row.addedAt),
    })),
  };
}
