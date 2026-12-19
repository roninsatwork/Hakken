import { v, type Infer } from "convex/values";
import { aiEngineValidator } from "../seoAiEngines";

/**
 * The shapes the Sites screens read, shared by the tables that hold them and
 * the queries that page through them.
 *
 * See docs/plans/active/user-sites-plan.md. Kept apart from the schema so a
 * query's validator and a table's field are the same object, not two copies
 * that drift a letter at a time.
 */

/**
 * Where a ranking sits on Google's results, as a band.
 *
 * **The spelling is the ordering.** An index on (band, position) reads in the
 * same order as one on position alone, because the band codes sort as the
 * positions they cover — `p01_03` before `p04_10` before `p51_up` — and a row
 * that no longer ranks sorts last as `zz_none`. That is what lets one index
 * serve both "best position first" and "only page one" without a second read.
 */
export const RANK_BANDS = ["p01_03", "p04_10", "p11_20", "p21_50", "p51_up", "zz_none"] as const;
export type RankBand = (typeof RANK_BANDS)[number];
export const rankBandValidator = v.union(
  v.literal("p01_03"),
  v.literal("p04_10"),
  v.literal("p11_20"),
  v.literal("p21_50"),
  v.literal("p51_up"),
  v.literal("zz_none"),
);

/** The band a position falls in; no position is a search it no longer ranks for. */
export function bandForPosition(position: number | undefined): RankBand {
  if (position === undefined) return "zz_none";
  if (position <= 3) return "p01_03";
  if (position <= 10) return "p04_10";
  if (position <= 20) return "p11_20";
  if (position <= 50) return "p21_50";
  return "p51_up";
}

/** What a search is for, or not judged yet. The judged values are `seoKeywordIntents`' own. */
export const RANK_INTENTS = ["BUYING", "RESEARCHING", "BRANDED", "IRRELEVANT", "OTHER", "UNJUDGED"] as const;
export type RankIntent = (typeof RANK_INTENTS)[number];
export const rankIntentValidator = v.union(
  v.literal("BUYING"),
  v.literal("RESEARCHING"),
  v.literal("BRANDED"),
  v.literal("IRRELEVANT"),
  v.literal("OTHER"),
  v.literal("UNJUDGED"),
);

/**
 * How a ranking moved at its last check, against the check before.
 *
 * `LOST` is a search the site ranked for and no longer does. A search it has
 * never ranked for has no row at all, so "lost" always means something was
 * there to lose.
 */
export const RANK_STATUSES = ["NEW", "UP", "DOWN", "SAME", "LOST"] as const;
export type RankStatus = (typeof RANK_STATUSES)[number];
export const rankStatusValidator = v.union(
  v.literal("NEW"),
  v.literal("UP"),
  v.literal("DOWN"),
  v.literal("SAME"),
  v.literal("LOST"),
);

/** The status of a ranking, from its position now and at the check before. */
export function statusFor(position: number | undefined, previous: number | undefined, hadRow: boolean): RankStatus {
  if (position === undefined) return "LOST";
  if (!hadRow || previous === undefined) return "NEW";
  if (position < previous) return "UP";
  if (position > previous) return "DOWN";
  return "SAME";
}

/**
 * One engine's answers for a site on a day. A list tagged by engine rather than
 * an object keyed by one, so the engine names stay in `seoAiEngines.ts`.
 */
export const engineDayValidator = v.object({
  engine: aiEngineValidator,
  asked: v.number(),
  named: v.number(),
  recommended: v.number(),
  /**
   * The links the answers gave to this website's pages, and on the asker's own line every link they gave to any
   * website (generative-search-four-pages-plan-2026-11-25.md, F3). Absent on a row counted before 25 November 2026
   * until its window is counted again.
   */
  linked: v.optional(v.number()),
  links: v.optional(v.number()),
});
export type EngineDay = Infer<typeof engineDayValidator>;

/**
 * The last entry of a links breakdown in which each link is counted once —
 * by country, domain ending or kind of link — adding up every group past the
 * largest few, so shares of it are shares of all the links
 * (docs/plans/active/sites-audit-fixes-plan.md, 2.3).
 */
export const BREAKDOWN_REST = "(rest)";

/** How the newest answer to a question treated a website it named. */
export const newestStanceValidator = v.union(v.literal("RECOMMENDED"), v.literal("NAMED"), v.literal("WARNED_AGAINST"));
export type NewestStance = Infer<typeof newestStanceValidator>;

/**
 * How an answer treated a website, in one order everywhere: the warning
 * first, as Mentions has always read it, then a recommendation, then a plain
 * mention. An answer can recommend a website and warn against it at once, and
 * Mentions, Full answers and the answers download used to call that answer
 * two different things (docs/plans/active/sites-audit-fixes-plan.md, 4.6).
 */
export function answerStance(
  answer: { named: readonly string[]; recommended: readonly string[]; warnedAgainst: readonly string[] } | null | undefined,
  websiteId: string,
): NewestStance | "NOT_NAMED" {
  if (answer?.warnedAgainst.includes(websiteId)) return "WARNED_AGAINST";
  if (answer?.recommended.includes(websiteId)) return "RECOMMENDED";
  if (answer?.named.includes(websiteId)) return "NAMED";
  return "NOT_NAMED";
}

/**
 * How one engine's latest answers to one of a company's questions treated one
 * website of its group (`siteListQuestions`): how many named it, recommended
 * it and warned against it, and how the newest answer did.
 */
export const questionSiteValidator = v.object({
  websiteId: v.id("websites"),
  named: v.number(),
  recommended: v.number(),
  warnedAgainst: v.number(),
  /** The day of the newest answer that named it. */
  lastNamedDay: v.optional(v.string()),
  /** How the newest answer treated it, when that answer named it. */
  newest: v.optional(newestStanceValidator),
});
export type QuestionSite = Infer<typeof questionSiteValidator>;

/** One engine's latest answers to one of a company's questions: how many, the newest's day, and the group's websites they named. */
export const questionEngineValidator = v.object({
  engine: aiEngineValidator,
  asked: v.number(),
  lastDay: v.string(),
  sites: v.array(questionSiteValidator),
});
export type QuestionEngine = Infer<typeof questionEngineValidator>;

/**
 * One engine's answers to a company's whole list (`siteListAiSummary`): how
 * many, the newest day, how often each website of the group was named, and
 * which of them the newest answer to any question named.
 */
export const listEngineValidator = v.object({
  engine: aiEngineValidator,
  asked: v.number(),
  lastDay: v.string(),
  /**
   * `times` every answer kept that named the website; `latest` the questions whose newest answer named it. The same
   * questions are asked again each check, so adding up every answer counts one question many times (Anthony,
   * 17 December 2026, on the Dashboard's AI squares: "This is garbage as constantsly search the same terms - we need to
   * only follow that latest dates"). Absent on a summary written before then.
   */
  named: v.array(v.object({ websiteId: v.id("websites"), times: v.number(), latest: v.optional(v.number()) })),
  newestNamed: v.array(v.id("websites")),
  /** The list's questions this engine has answered: the most `latest` can be. Absent on a summary written before 17 December 2026. */
  answered: v.optional(v.number()),
});
export type ListEngine = Infer<typeof listEngineValidator>;

/**
 * A website outside a list's group that its answers keep naming: how often,
 * and when last — what Suggested competitors offers as "named by AI".
 */
export const namedOtherValidator = v.object({
  websiteId: v.id("websites"),
  host: v.string(),
  times: v.number(),
  lastDay: v.string(),
});
export type NamedOther = Infer<typeof namedOtherValidator>;

/** How many of one website's pages the answers to a company's questions link to, in all and per engine. */
export const listCitedValidator = v.object({
  websiteId: v.id("websites"),
  pages: v.number(),
  engines: v.array(v.object({ engine: aiEngineValidator, pages: v.number() })),
});
export type ListCited = Infer<typeof listCitedValidator>;

/** One group of a site's searches: how many, and the visits a month they bring. */
const intentShareValidator = v.object({ searches: v.number(), visits: v.number() });

/**
 * The site's searches by what they are for, with the visits each group
 * brings — searches naming the brand, ready to buy, researching, and the
 * rest — worked out at each ranking rebuild, so the Overview's "Branded and
 * other searches" reads one row and keeps a history.
 */
export const intentSplitValidator = v.object({
  branded: intentShareValidator,
  buying: intentShareValidator,
  researching: intentShareValidator,
  other: intentShareValidator,
});
export type IntentSplit = Infer<typeof intentSplitValidator>;

/** How many keywords sit in each band, by band code. `zz_none` is never counted. */
export const bandCountsValidator = v.object({
  p01_03: v.number(),
  p04_10: v.number(),
  p11_20: v.number(),
  p21_50: v.number(),
  p51_up: v.number(),
});
export type BandCounts = Infer<typeof bandCountsValidator>;

export function emptyBandCounts(): BandCounts {
  return { p01_03: 0, p04_10: 0, p11_20: 0, p21_50: 0, p51_up: 0 };
}

/**
 * The path of a ranking page, which is what a person recognises and what the
 * page filter matches on. The host is the site's own, so it adds nothing.
 */
export function pagePath(url: string | undefined): string {
  if (!url) return "";
  try {
    const parsed = new URL(url);
    return parsed.pathname || "/";
  } catch {
    return url;
  }
}

/**
 * The folder a page sits in — `/hub/bad-websites/` is in `/hub/`. A page at the
 * top of the site, like `/ai-agency/`, is in `/` with the home page: it is a
 * page, not a folder, and a section per top-level page would be a second list
 * of pages rather than a structure.
 */
export function sectionOf(path: string): string {
  const segments = path.split("/").filter(Boolean);
  return segments.length <= 1 ? "/" : `/${segments[0]}/`;
}

/**
 * A competitor's keywords read for the content gap, most-searched first. Here
 * rather than in `siteContentGap.ts` because the Content gap page names it,
 * and a client screen importing a Convex module would ship the backend with it.
 */
export const GAP_KEYWORDS_PER_RIVAL = 5_000;

/**
 * How hard a search is to rank for, as a band of DataForSEO's keyword
 * difficulty (0–100), for the All keywords filter. The steps are Ahrefs' own
 * (easy to 10, medium to 30, hard to 70, then very hard), because that is the
 * scale the owner compares against; the number itself is DataForSEO's.
 */
export const KD_BANDS = ["kd00_10", "kd11_30", "kd31_70", "kd71_100"] as const;
export type KdBand = (typeof KD_BANDS)[number];
export const kdBandValidator = v.union(
  v.literal("kd00_10"),
  v.literal("kd11_30"),
  v.literal("kd31_70"),
  v.literal("kd71_100"),
);

export function kdBandFor(difficulty: number | undefined): KdBand | undefined {
  if (difficulty === undefined) return undefined;
  if (difficulty <= 10) return "kd00_10";
  if (difficulty <= 30) return "kd11_30";
  if (difficulty <= 70) return "kd31_70";
  return "kd71_100";
}

/**
 * One keyword a site ranks for, as the parser hands it to the filing
 * mutation: the ranking, and what DataForSEO says about the search and the
 * ranking page (docs/plans/active/user-sites-plan.md, Phase 2).
 */
export const rankedPositionValidator = v.object({
  keyword: v.string(),
  position: v.optional(v.number()),
  pagePosition: v.optional(v.number()),
  url: v.optional(v.string()),
  searchVolume: v.optional(v.number()),
  cpc: v.optional(v.number()),
  difficulty: v.optional(v.number()),
  trend: v.optional(v.array(v.number())),
  traffic: v.optional(v.number()),
  trafficValue: v.optional(v.number()),
  serpFeatures: v.optional(v.array(v.string())),
  pageRank: v.optional(v.number()),
  pageReferringDomains: v.optional(v.number()),
  pageBacklinks: v.optional(v.number()),
  competition: v.optional(v.number()),
  competitionLevel: v.optional(v.string()),
  searchIntent: v.optional(v.string()),
  resultsCount: v.optional(v.number()),
  previousPositionDfs: v.optional(v.number()),
  movementDfs: v.optional(v.union(v.literal("NEW"), v.literal("UP"), v.literal("DOWN"), v.literal("SAME"))),
});

/** The results-page features a site can appear in besides the organic places, as the full keyword list files them. */
export const KEYWORD_FEATURES = ["ai_overview_reference", "featured_snippet", "local_pack"] as const;
export type KeywordFeature = (typeof KEYWORD_FEATURES)[number];
export const keywordFeatureValidator = v.union(
  v.literal("ai_overview_reference"),
  v.literal("featured_snippet"),
  v.literal("local_pack"),
);

/** One appearance of a site in a results-page feature, as parsed. */
export const featurePositionValidator = v.object({
  keyword: v.string(),
  feature: keywordFeatureValidator,
  position: v.optional(v.number()),
  url: v.optional(v.string()),
});

/**
 * What kind of page a ranking page is, for Top pages. Worked out from the
 * address where the address says it plainly, and otherwise by the page-type
 * Decision (`seo.page-type`); `UNJUDGED` until one of them has.
 */
export const PAGE_TYPES = [
  "HOME", "SERVICE", "PRODUCT", "CATEGORY", "ARTICLE", "CASE_STUDY",
  "ABOUT", "CONTACT", "LOCATION", "CAREERS", "LEGAL", "OTHER", "UNJUDGED",
] as const;
export type PageType = (typeof PAGE_TYPES)[number];
export const pageTypeValidator = v.union(
  v.literal("HOME"),
  v.literal("SERVICE"),
  v.literal("PRODUCT"),
  v.literal("CATEGORY"),
  v.literal("ARTICLE"),
  v.literal("CASE_STUDY"),
  v.literal("ABOUT"),
  v.literal("CONTACT"),
  v.literal("LOCATION"),
  v.literal("CAREERS"),
  v.literal("LEGAL"),
  v.literal("OTHER"),
  v.literal("UNJUDGED"),
);

/** Folder names that say what a page is, whatever site they are on. */
const PAGE_TYPE_FOLDERS: Array<[RegExp, PageType]> = [
  [/^(contact|contact-us|get-in-touch|enquire|enquiries|get-a-quote|quote|book|booking)$/, "CONTACT"],
  [/^(about|about-us|our-story|who-we-are|team|our-team|meet-the-team)$/, "ABOUT"],
  [/^(blog|blogs|news|insights|articles?|guides?|resources|hub|journal|stories|press|learn|knowledge|knowledge-base|faqs?)$/, "ARTICLE"],
  [/^(case-studies|case-study|work|our-work|portfolio|projects?|clients|success-stories|showcase)$/, "CASE_STUDY"],
  [/^(careers?|jobs|vacancies|join-us|work-with-us)$/, "CAREERS"],
  [/^(privacy|privacy-policy|cookies|cookie-policy|terms|terms-and-conditions|terms-of-service|legal|gdpr|accessibility|sitemap|disclaimer)$/, "LEGAL"],
  [/^(services?|what-we-do|solutions|capabilities|expertise|our-services)$/, "SERVICE"],
  [/^(category|categories|collections?|product-category|departments?)$/, "CATEGORY"],
  [/^(locations?|areas|areas-we-cover|areas-we-serve|branches|find-us)$/, "LOCATION"],
];

/**
 * The page type the address alone gives away — the home page, `/contact/`,
 * anything under `/blog/` — or null when only reading the page would tell.
 * Free and certain, so the Decision is only asked about the rest.
 */
export function pageTypeByAddress(path: string): PageType | null {
  const segments = path.toLowerCase().split("/").filter(Boolean)
    .map((segment) => segment.replace(/\.(html?|php|aspx?)$/, ""));
  if (segments.length === 0 || (segments.length === 1 && /^(index|home|default)$/.test(segments[0]))) return "HOME";
  for (const [pattern, type] of PAGE_TYPE_FOLDERS) if (pattern.test(segments[0])) return type;
  if (/^(shop|store|products?)$/.test(segments[0])) return segments.length > 1 ? "PRODUCT" : "CATEGORY";
  return null;
}

/** The Sites tables that can be downloaded whole, as a CSV file built on the server (`siteExports.ts`). */
export const SITE_EXPORT_KINDS = [
  "keywords", "pages", "gap", "cited", "backlinks", "links", "broken", "domains", "anchors", "ips", "answers", "yourPages",
] as const;
export type SiteExportKind = (typeof SITE_EXPORT_KINDS)[number];
export const siteExportKindValidator = v.union(
  v.literal("keywords"), v.literal("pages"), v.literal("gap"), v.literal("cited"), v.literal("backlinks"),
  v.literal("links"), v.literal("broken"), v.literal("domains"), v.literal("anchors"), v.literal("ips"),
  v.literal("answers"), v.literal("yourPages"),
);

/**
 * One collection run's report (`seoRunReports.ts`): its requests and what they
 * cost, by kind, by website and by the Collector run that sent them, and the
 * AI judgements they led to. Shared by the table and the functions that write
 * and read it.
 */
/** A request of a run that needs a look, and why (reliability plan V1). */
export const attentionRow = v.object({
  pullId: v.id("seoDataPulls"),
  operationId: v.string(),
  /** The website, question or search it asked about. */
  about: v.string(),
  kind: v.union(v.literal("FAILED"), v.literal("NOT_FILED"), v.literal("TOO_LARGE"), v.literal("ROWS_LEFT_OFF")),
  /** Why, in DataForSEO's or the filing's own words. */
  detail: v.optional(v.string()),
  /** Rows left off a list to fit. */
  rows: v.optional(v.number()),
  at: v.optional(v.number()),
});

export const runReportFields = {
  cycleId: v.id("seoCollectionCycles"),
  companyId: v.id("companies"),
  builtAt: v.number(),
  /** Nothing was still waiting to go or being answered when this was worked out. */
  final: v.boolean(),
  requests: v.number(),
  costUsd: v.number(),
  waiting: v.number(),
  answering: v.number(),
  filed: v.number(),
  failed: v.number(),
  aiJudgements: v.number(),
  aiCostUsd: v.number(),
  firstSentAt: v.optional(v.number()),
  lastSentAt: v.optional(v.number()),
  byOperation: v.array(v.object({
    operationId: v.string(),
    requests: v.number(),
    costUsd: v.number(),
    answering: v.number(),
    /** Of its cost, what was bought on every run as the everyday check, rather than on its own cadence. */
    everyRunCostUsd: v.optional(v.number()),
    /**
     * Of its cost, what was bought for the company's competitors: what the
     * estimate prices under today's rules (finish-off plan, item 15). Absent
     * from a report worked out before 2026-10-05. Their lists' first pages
     * were kept apart until 2026-12-10, and older reports still hold it.
     */
    trackedCostUsd: v.optional(v.number()),
    trackedFirstPageCostUsd: v.optional(v.number()),
  })),
  /** A website's requests; the ones asked about several websites at once have no website. */
  bySite: v.array(v.object({
    websiteId: v.optional(v.id("websites")),
    host: v.string(),
    requests: v.number(),
    costUsd: v.number(),
    /** What its keyword list cost, and how many keywords came back, for the price per thousand. */
    keywordListCostUsd: v.number(),
    keywords: v.number(),
  })),
  /** The Collector runs that sent them; no `runId` for a send nothing recorded. */
  byCollectorRun: v.array(v.object({
    runId: v.optional(v.id("agentRuns")),
    requests: v.number(),
    costUsd: v.number(),
    startedAt: v.optional(v.number()),
    stopped: v.optional(v.union(v.literal("SPEND_LIMIT"), v.literal("QUEUE_EMPTY"), v.literal("TIME_UP"))),
  })),
  ai: v.array(v.object({ decisionKey: v.string(), judgements: v.number(), costUsd: v.number() })),
  /**
   * Its requests that need a look — failed, answered but not filed, too large
   * to keep, or rows left off to fit — the first fifty, and how many in all.
   * Absent from a report worked out before 2026-09-25.
   */
  attention: v.optional(v.array(attentionRow)),
  attentionTotal: v.optional(v.number()),
};
