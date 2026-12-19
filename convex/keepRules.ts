import type { TableNames } from "./_generated/dataModel";

/**
 * How every table's rows are kept over time (keep-less-history-plan.md,
 * part 4; Anthony, 2026-10-07: "this is about not saving data we don't need
 * to store and don't access regularly"). One entry a table, so a table added
 * to the schema does not type-check until someone says how it is kept, and
 * `keepRules.test.ts` holds the rest: every table named, every job named
 * real.
 *
 * - RECORD — a row a thing (a company, a website, a setting): grows with
 *   things, not with time, and goes with its owner.
 * - LATEST — written over, or rebuilt whole: does not grow with time.
 * - CLEARED — grows with time, and a job clears it after `after`: a purge
 *   pipeline (`purges/<key>`, `purgeScheduleService.ts`, its retention a
 *   super admin may lengthen on Retention Rules) or a function
 *   (`<file>/<function>`).
 * - THINNED — grows with time, and a job keeps fewer of its rows as they age.
 * - FOREVER — grows with time and is kept, for the reason given: a record
 *   people read back, a cost ledger, a history.
 */
export type KeepRule =
  | { keep: "RECORD" }
  | { keep: "LATEST" }
  | { keep: "CLEARED"; after: string; by: string }
  | { keep: "THINNED"; how: string; by: string }
  | { keep: "FOREVER"; why: string };

const RECORD: KeepRule = { keep: "RECORD" };
const LATEST: KeepRule = { keep: "LATEST" };
const cleared = (after: string, by: string): KeepRule => ({ keep: "CLEARED", after, by });
const thinned = (how: string, by: string): KeepRule => ({ keep: "THINNED", how, by });
const forever = (why: string): KeepRule => ({ keep: "FOREVER", why });
/** What the Insights section saved before it was taken out on 4 December 2026 (insights-removal-2026-12-04.md). */
const INSIGHTS_KEPT = "what the Insights section saved before it was taken out, kept for the new one";

/** Deleted with its owner, which a job clears: the owner's rule is the row's. */
const withRun = cleared("180 days, with its run", "purges/agentRunHistory");
const withThread = cleared("180 days, with its thread", "purges/chatHistory");
const withCycle = cleared("90 days, with its collection", "seoCollectionSweep/purgeExpiredCycles");
const withWorkflow = cleared("90 days, with its run", "purges/workflowLogs");

export const KEEP_RULES: Record<TableNames, KeepRule> = {
  // ── Companies, people and the platform ────────────────────────────────────
  companies: RECORD,
  users: RECORD,
  plans: RECORD,
  invitations: RECORD,
  emailTemplates: RECORD,
  systemSettings: RECORD,
  featureSwitches: RECORD,
  // Ask Hakken in ChatGPT and Claude (ask-hakken-from-ai-chat-apps-plan-2026-11-21.md).
  chatAppGrants: RECORD,
  chatAppLinkStates: RECORD,
  chatAppClients: cleared("90 days, a signed-up client nobody allowed", "purges/chatAppHistory"),
  chatAppCodes: cleared("90 days at the most, and gone the night after it runs out (five minutes)", "purges/chatAppHistory"),
  chatAppPasses: cleared("90 days at the most, and gone the night after it runs out (an hour, or 30 days)", "purges/chatAppHistory"),
  chatAppRequests: cleared("90 days", "purges/chatAppHistory"),
  systemConfig: RECORD,
  apiKeys: RECORD,
  dataMigrations: RECORD,
  widgets: RECORD,
  mockStorageMetadata: RECORD,
  logins: cleared("180 days", "purges/userLogins"),
  auditLogs: cleared("90 days", "purges/auditLogs"),
  authEvents: cleared("180 days", "purges/authEvents"),
  publicApiRequests: cleared("90 days", "purges/publicApiRequests"),
  aiActionRequests: cleared("30 days", "purges/aiActionRequests"),
  webhookDeliveries: cleared("90 days", "purges/webhookDeliveries"),
  analyticsDailySnapshots: cleared("400 days", "purges/analyticsSnapshots"),
  purgeHistory: cleared("365 days, the newest 200 kept", "purges/purgeHistory"),
  phoneCalls: cleared("90 days", "purges/phoneCalls"),
  decisionRuns: cleared("90 days", "purges/decisionRuns"),
  decisionSettings: RECORD,
  voiceTicketRedemptions: cleared("its ticket's life", "voiceRelay/redeemVoiceTicketInternal"),
  jobRuns: LATEST,
  tasks: forever("each piece of work raised, which people read back"),
  notifications: forever("a person's notifications, which they page back through"),
  arcadeScores: forever("the arcade's leaderboards read every score"),
  arcadeRuns: forever("each game played"),
  maintenanceScriptRuns: forever("each script run by hand, a record of what was done"),
  personalDataErasureRuns: forever("the legal record that an erasure completed, or why it failed"),
  apifyRuns: forever("each Apify run, read back when one goes wrong"),

  // ── Sign-in (Convex Auth) ───────────────────────────────────────────────────
  authAccounts: RECORD,
  authSessions: forever("ended by sign-out or a new sign-in; the library has no sweep for sessions left to expire"),
  authRefreshTokens: forever("kept with their session, which the library ends"),
  authVerificationCodes: LATEST,
  authVerifiers: forever("one per sign-in started; the library clears it when the sign-in finishes"),
  authRateLimits: LATEST,

  // ── Billing, credits and uploads ──────────────────────────────────────────
  billingSettings: RECORD,
  billingHealth: LATEST,
  billingAccounts: RECORD,
  billingCheckouts: forever("each checkout started, checked against Stripe"),
  creditAccounts: RECORD,
  creditPrices: RECORD,
  creditSettings: RECORD,
  creditBatches: forever("the credit ledger: what each company was given"),
  creditCharges: forever("the credit ledger: each charge, on the Usage statement"),
  creditMonthRollups: forever("the Usage totals by month"),
  creditPlatformMonths: forever("the platform's totals by month"),
  creditDayTotals: forever("the Usage totals by day"),
  creditSectionMonths: forever("the Usage totals by section and month"),
  creditPacks: RECORD,
  companyCreditPacks: RECORD,
  creditPackRequests: forever("each client's ask for a pack, shown on the company's Plan and credits tab"),
  companyInvoices: forever("what went on each company's monthly invoice"),
  uploadReservations: cleared("10 minutes when not attached", "uploadReservations/cleanup"),
  uploadQuotas: cleared("its hour or day", "uploadReservations/cleanup"),
  uploadControl: LATEST,

  // ── Agents, AI and governance ─────────────────────────────────────────────
  aiProviders: RECORD,
  aiModels: RECORD,
  aiModelDefaults: RECORD,
  aiModelSwaps: RECORD,
  aiModelRollups: LATEST,
  aiRules: RECORD,
  aiTools: RECORD,
  agents: RECORD,
  agentTools: RECORD,
  agentSkills: RECORD,
  agentSkillBindings: RECORD,
  agentSkillRollups: LATEST,
  agentEvalFixtures: RECORD,
  agentEvalSuitePresets: RECORD,
  agentMemories: RECORD,
  agentRuns: cleared("180 days once finished", "purges/agentRunHistory"),
  agentRunSteps: withRun,
  agentToolCalls: withRun,
  agentRunFeedback: withRun,
  agentRunReflections: withRun,
  agentMemoryUsage: withRun,
  agentRunCheckpoints: LATEST,
  agentLogs: cleared("90 days", "purges/agentLogs"),
  agentTransactions: cleared("90 days", "purges/agentTransactions"),
  agentToolIdempotency: cleared("24 hours", "aiToolWriteTools/purgeExpiredToolIdempotency"),
  agentRunApprovals: forever("evidence of what a person approved"),
  agentMemoryCandidates: forever("proposals, kept with their review"),
  agentImprovementSuggestions: forever("proposals, kept with their review"),
  agentVersions: forever("each change to an agent, to compare and roll back"),
  agentSkillVersions: forever("each change to a skill, to compare and roll back"),
  companySkills: RECORD,
  companySkillBindings: RECORD,
  companyMemories: RECORD,
  companyMemoryCandidates: forever("proposals, kept with their review"),
  companyMemoryUsage: withThread,
  companyMemorySweeps: LATEST,
  companyAiDriftEvents: forever("each change found, resolved in place"),
  companyEvalCases: RECORD,
  companyEvalRuns: forever("each case's history of runs"),
  userMemories: RECORD,
  userMemorySweeps: LATEST,
  governanceDayRollups: forever("the governance timeline by day, built to outlive the runs"),
  governanceEstateRollups: LATEST,
  inventoryRollups: LATEST,
  toolConnectors: RECORD,
  toolConnectorSecretRefs: RECORD,
  toolConnectorTestLogs: forever("each connector test, kept with its connector"),
  toolConnectorOAuthConnections: forever("each Connect started; a pending one stops working after 15 minutes"),
  connectorOAuthTokens: RECORD,
  mcpServers: RECORD,
  mcpServerTools: RECORD,
  workflows: RECORD,
  workflowExecutions: cleared("90 days", "purges/workflowLogs"),
  workflowExecutionSteps: withWorkflow,
  schedules: RECORD,
  threads: cleared("180 days after their last message", "purges/chatHistory"),
  messages: withThread,
  messageFeedback: withThread,
  swarmLogs: withThread,

  // ── Knowledge and the wiki ────────────────────────────────────────────────
  knowledgeDocuments: RECORD,
  knowledgeChunks: RECORD,
  knowledgeChunkStats: LATEST,
  knowledgeImportQuotas: LATEST,
  wikiPages: RECORD,
  wikiPageSources: RECORD,
  wikiDistillState: LATEST,
  wikiReviews: RECORD,
  wikiOpenQuestions: forever("each question raised, kept with its answer"),
  wikiUnansweredQuestions: forever("each question asked and not answered, counted"),
  wikiAnswerTallies: forever("the weekly report's counts by day"),
  wikiPageRevisions: forever("each page's history"),
  // The nightly check-up (wiki-sonae-catch-up-plan-2026-11-21.md, phase 2).
  wikiPageTags: RECORD,
  wikiCheckupRuns: forever("each wiki's check-ups, one a night: the Health screen's record and what the undo reads"),
  wikiSourceChanges: forever("each changed or removed document the wiki followed, with the text it took out"),

  // ── Content, news and email ───────────────────────────────────────────────
  contentTranslations: RECORD,
  knowledgeArticles: RECORD,
  libraryArticles: RECORD,
  libraryArticleTexts: RECORD,
  libraryArticleSections: RECORD,
  topics: RECORD,
  insightsCounts: LATEST,
  knowledgeList: RECORD,
  readingEvents: cleared("90 days", "purges/readingEvents"),
  readingTotals: forever("each day's reading totals, which Analytics graphs"),
  readingActive: RECORD,
  newsTakenDown: RECORD,
  newsFollows: RECORD,
  followChannels: RECORD,
  xConnections: RECORD,
  googleUpdates: RECORD,
  newsItems: forever("the News feed, which people page back through"),
  // Written only when someone presses the eye on a story's page, one a website and story (advice-in-ask-hakken-2026-12-12.md).
  readingMeanings: forever("what a story means for a website, written when the eye was pressed, so the next press reads it free"),
  weeklyDigestIssues: forever("one a week, each the issue that was sent"),
  readerPreferences: RECORD,
  emailSuppressions: RECORD,
  outboxMessages: cleared("60 days once sent, failed or skipped", "purges/sentEmails"),
  telegramLinks: RECORD,
  telegramLinkCodes: LATEST,
  telegramWebhookUpdates: cleared("7 days", "telegram/claimWebhookUpdateInternal"),
  telegramBots: RECORD,

  // ── Hakken tasks ──────────────────────────────────────────────────────────
  hakkenTasks: RECORD,
  hakkenTaskChecks: cleared("90 days", "purges/hakkenTaskChecks"),

  // ── Websites and their lists ──────────────────────────────────────────────
  websites: RECORD,
  companyWebsites: RECORD,
  websiteQuestions: RECORD,
  websiteKeywords: RECORD,
  websiteMoves: RECORD,
  websiteSearchStats: LATEST,
  websiteQuestionStats: LATEST,
  websiteIcons: RECORD,
  holdProfiles: RECORD,
  keyTopics: RECORD,
  keyTopicReads: LATEST,
  companyDataLimits: RECORD,
  platformLimits: RECORD,
  websiteDataLimits: RECORD,

  // ── DataForSEO: what was bought ───────────────────────────────────────────
  seoDataPulls: forever("the cost ledger, checked against DataForSEO's invoice"),
  seoPullAnswers: cleared("7 days", "seoCollectionSweep/purgeExpiredRaw"),
  seoCollectionCycles: cleared("90 days once finished", "seoCollectionSweep/purgeExpiredCycles"),
  seoCycleLines: withCycle,
  seoCycleSpend: withCycle,
  seoRunReports: withCycle,
  seoDayRollups: forever("the collection cost screens' totals by day"),
  seoOperationCosts: LATEST,
  seoKeywordIntents: RECORD,
  seoWebsiteMetrics: forever("each collection's figures, drawn on the Sites charts"),

  // ── DataForSEO: what the Sites screens read ───────────────────────────────
  keywordPositionMonths: thinned("daily 90 days, weekly to a year, monthly to two, then cleared", "positionHistory/coarsenPositions"),
  siteKeywordRanks: LATEST,
  siteKeywordFeatures: LATEST,
  sitePageRanks: LATEST,
  siteSections: LATEST,
  sitePageTypes: RECORD,
  siteDaySummaries: forever("a website's figures by day, drawn on the Sites charts"),
  siteListAiDays: forever("a list's AI answers by day, drawn on the AI charts"),
  siteCitedPages: LATEST,
  siteSerpPages: cleared("90 days", "seoCollectionSweep/purgeExpiredSerpPages"),
  serpOverviews: cleared("90 days, with its results page", "siteSerp/deleteSerpPage"),
  searchVolumes: LATEST,
  searchDifficulties: LATEST,
  aiSearchVolumes: LATEST,
  brandRadarMonths: forever("A website's month by month on Google's AI answers: a few hundred bytes a year, the only history of it."),
  brandRadarQuestionParts: LATEST,
  chatGptRadarMonths: forever("A website's month by month in ChatGPT's answers: a few hundred bytes a year, the only history of it."),
  siteBacklinks: LATEST,
  siteReferringDomainParts: LATEST,
  siteAnchorParts: LATEST,
  siteLinkWeeks: forever("a website's links gained and lost by week, drawn on New and lost links"),
  siteReferringIpParts: LATEST,
  sitePaidKeywords: LATEST,
  siteCrawls: forever("each crawl, which the Site audit compares"),
  siteCrawlPages: LATEST,
  siteCrawlLinks: LATEST,
  siteLinkRuns: LATEST,
  sitePageLinks: LATEST,
  sitePageLinkers: LATEST,
  siteCrawlPageHistory: forever("each crawl's count per page, which a page's own site audit charts over 12 months"),
  siteListQuestions: LATEST,
  siteListAiSummary: LATEST,
  siteSummaryRequests: LATEST,
  siteListCopies: LATEST,
  siteListCopyParts: LATEST,
  siteSitemaps: LATEST,
  siteSitemapParts: LATEST,
  holdPages: LATEST,
  moneyPageChecks: LATEST,
  // Search Console's page checks: a row a page, written over; and a row a day of counts, the oldest past 90 days going.
  pageIndexChecks: LATEST,
  pageIndexDays: cleared("90 days", "searchConsolePageChecks/clearOldDays"),
  pageClassifications: RECORD,
  classificationTypes: RECORD,
  // A row a chain and website, written over by each run (collection-reliability-plan.md, RR1).
  collectionSteps: LATEST,
  pageClassificationLines: RECORD,
  pageClassificationPicks: RECORD,
  // Auto Classify's answers, a page's written over when it is asked again, and its one row a website (auto-classify-plan.md).
  pageClassificationAuto: LATEST,
  autoClassifyRuns: LATEST,
  // Auto Setup's one row a company, written over by each run (auto-setup-plan.md, AS11).
  autoSetupRuns: LATEST,
  discoveredCompetitors: RECORD,

  // ── AI answers ────────────────────────────────────────────────────────────
  aiAnswers: forever("who an answer named, behind every count of mentions"),
  aiCitations: forever("who an answer cited, behind every count of citations"),
  aiAnswerTexts: cleared("90 days", "siteAnswers/deleteAnswerText"),
  aiAnswerExtras: cleared("90 days, with its answer's wording", "siteAnswers/deleteAnswerText"),
  aiAnswerIndex: cleared("90 days, with its answer's words", "siteAnswers/deleteAnswerText"),
  promptFanOutQueries: RECORD,
  promptFanOutDays: cleared("12 months", "seoCollectionSweep/purgeExpiredFanOutDays"),
  aiOverviewFanOuts: RECORD,
  fanOutLimits: RECORD,
  fanOutAngles: LATEST,
  fanOutAngleLists: LATEST,
  fanOutPageJudgments: RECORD,
  fanOutQueryChoices: RECORD,
  fanOutFirstChecks: RECORD,
  fanOutQuestionSettings: LATEST,
  generativeAsks: forever("the questions a company asked AI assistants itself, listed on Ask AI assistants"),

  // ── Visibility's Local pages (discovery-local-reputation-ai-plan.md) ──────
  listings: cleared("90 days unseen, unless a company links it", "localSweep/purgeExpiredLocal"),
  listingWeeks: forever("a listing's rating, reviews and photos by week, drawn on Business profile and Rival activity"),
  holdListings: RECORD,
  listingFinds: LATEST,
  mapChecks: cleared("400 days", "localSweep/purgeExpiredLocal"),
  mapPositionWeeks: forever("an office's place on Google Maps for each search, drawn on Map rankings"),
  localMarketParts: LATEST,
  listingActivityParts: LATEST,
  listingReviewParts: forever("a listing's reviews, each once, read by Your reviews, Against rivals and What customers say; cleared with its listing"),
  reviewReplyDrafts: LATEST,
  collectionParts: RECORD,
  localSummaries: LATEST,
  assetSummaries: LATEST,
  webMentionParts: thinned("the newest 1,000 pages within 12 months, trimmed as each week is filed", "webMentions/writeMentions"),
  linkGapPairs: LATEST,

  // ── The Google sign-in Search Console and Google Analytics share ──────────
  googleConnections: RECORD,
  googleTokens: RECORD,
  holdPageAddresses: RECORD,

  // ── Google Analytics (google-analytics-plan.md §4.3) ─────────────────────
  googleAnalyticsConnections: RECORD,
  googleAnalyticsQuotaSeen: LATEST,
  // 92 days (`ANALYTICS_DAYS_KEPT`); the website's day totals 183 (`TOTAL_DAYS_KEPT`, 7 December 2026), for the SEO Report.
  googleAnalyticsDays: cleared("92 days, the day totals 183: a channel day then goes into its week (ga-stored-figures-plan.md SF2)", "googleAnalyticsHistory/rollHistory"),
  googleAnalyticsPageSeries: thinned("each page a day for 90 days, a week to 12 months, a month to two years, reshaped as each day is written; a page with nothing in two years cleared", "googleAnalyticsPageSeries/dropOldPageSeries"),
  googleAnalyticsHistory: thinned("weeks to 12 months, then each into its month; months to two years, then cleared", "googleAnalyticsHistory/rollHistory"),
  // What each list added up to while a finished Google update ran (google-update-lengths-plan-2026-12-19.md).
  googleAnalyticsUpdateSpans: cleared("2 years", "googleAnalyticsUpdateSpans/saveStep"),
  googleAnalyticsPeriodSlots: LATEST,
  googleAnalyticsPeriods: LATEST,
  googleAnalyticsLive: cleared("at the next collection; an event's funnel after 40 days", "googleAnalyticsCollect/dropLive"),
  googleAnalyticsTitles: cleared("a page not seen in the week's ask", "googleAnalyticsTitles/dropOldTitles"),

  // ── Bing Webmaster Tools (bing-webmaster-plan.md §4) ──────────────────────
  bingConnections: RECORD,
  bingTokens: RECORD,
  bingDays: forever("a website's day on Bing, one small row a day, read by the charts and the Executive summary's months, as Search Console's day totals are"),
  bingWeeks: cleared("13 months", "bingWebmasterCollect/dropOldWeeks"),
  bingKeywordBooks: RECORD,
  bingPeriods: LATEST,
  bingPageChecks: LATEST,
  bingLive: cleared("at the next collection", "bingWebmasterCollect/dropLive"),

  // ── Search Console ────────────────────────────────────────────────────────
  searchConsoleConnections: RECORD,
  searchConsoleTracked: RECORD,
  searchConsoleSeen: RECORD,
  searchConsoleDays: forever("a website's totals by day, drawn on the Search Console charts"),
  searchConsoleLists: cleared("90 days", "searchConsoleRollups/dropOldLines"),
  searchConsoleKeywordBooks: cleared("with its month's lines", "searchConsoleKeywordBooks/dropOldBooks"),
  searchConsolePeriods: LATEST,
  searchConsolePeriodBooks: cleared("once no list is read from its build", "searchConsolePeriodBooks/dropUnusedBooks"),
  searchConsolePeriodUses: LATEST,
  // The charts' days, weeks and months, rebuilt after each collection: a day kept 90 days, as its lines are since
  // 16 December 2026; a week or month as far back as the charts reach (52 weeks unless Limits says fewer).
  searchConsoleWeeks: thinned("days 90 days, weeks and months as far back as the charts reach, cleared as each collection's charts are written", "searchConsolePeriods/writeWeeks"),
  // What those charts added up to while each finished Google update ran: two small rows an update.
  searchConsoleUpdateSpans: cleared("2 years", "searchConsoleUpdateChanges/saveChartSpans"),
  searchConsoleSeenDays: LATEST,
  // Each page's clicks a week, for the SEO Report's 13 weeks (7 December 2026): 26 weeks kept.
  searchConsolePageWeeks: cleared("183 days, 26 weeks", "searchConsoleReportWeeks/keepPageWeeks"),
  searchConsoleUpdatePages: cleared("2 years", "searchConsoleUpdatePages/writePageSpan"),
  searchConsolePageMonths: cleared("16 months", "searchConsolePageMonths/keepPageMonths"),
  searchConsoleRuns: forever("each collection, the run log"),

  // ── What Hakken advised (search-console-volatility-plan.md §8, HS5) ───────
  hakkenAdvice: cleared("90 days", "hakkenAdvice/noteAdvice"),

  // ── Insights (insights-analyst-plan.md §8, I7). The section was taken out on 4 December 2026, to be started again,
  // and what it saved is kept as it stands for the new one (insights-removal-2026-12-04.md, point 5): nothing writes
  // to these tables or clears them now. ──
  insightFindings: forever(INSIGHTS_KEPT),
  insightWeeks: forever(INSIGHTS_KEPT),
  insightReports: forever(INSIGHTS_KEPT),
  // Insights' Reports (insights-seo-report-plan-2026-12-07.md): kept two years, then deleted (I7), with their rows.
  reports: cleared("two years, failed ones a month, by the next report written", "seoReports/clearOldReports"),
  reportRows: cleared("two years, with their report", "seoReports/clearOldReports"),
  insightChanges: forever(INSIGHTS_KEPT),
  insightDrafts: forever(INSIGHTS_KEPT),
  insightMeasurements: LATEST,
  insightHistory: forever(INSIGHTS_KEPT),
  insightCompetingGroups: forever(INSIGHTS_KEPT),
  insightPageDecisions: forever(INSIGHTS_KEPT),
  // Insights' topic map, a build a month a website: kept 13 months so a topic's figures line up month by month, then
  // cleared by each new build (topical-authority-plan-2026-12-06.md).
  insightTopicBuilds: cleared("13 months, by the next build", "topicMap/clearOldBuilds"),
  insightTopicGroups: cleared("13 months, with its build", "topicMap/clearOldBuilds"),
  insightTopics: cleared("13 months, with its build", "topicMap/clearOldBuilds"),
  insightTopicKeywords: cleared("13 months, with its build", "topicMap/clearOldBuilds"),
  topicPageReads: cleared("2 months", "topicPages/clearOldReads"),
  topicPageLandings: cleared("2 months", "topicPages/clearOldLandings"),
  insightSubtopics: cleared("13 months, with its build", "topicMap/clearOldBuilds"),
  insightTopicParts: cleared("13 months, with its build", "topicMap/clearOldBuilds"),
  insightTopicPlans: cleared("13 months, with its build", "topicMap/clearOldBuilds"),
  insightTopicAdvice: cleared("13 months, with its build", "topicMap/clearOldBuilds"),
  insightGroupAdvice: cleared("13 months, with its build", "topicMap/clearOldBuilds"),
  insightStepAnswers: cleared("13 months, with its build", "topicMap/clearOldBuilds"),
  // Topical Maps (topical-maps-build-plan-2026-12-10.md): a website's last three maps, each new one clearing the older, and
  // the person's word on a page, kept while the website is.
  insightMapBuilds: cleared("the last 3 maps, by the next map", "topicalMaps/finishMapInternal"),
  insightMapPages: cleared("the last 3 maps, with their map", "topicalMaps/finishMapInternal"),
  insightMapChoices: RECORD,
  insightMapLinks: cleared("the last 3 maps, with their map", "topicalMaps/finishMapInternal"),
  insightMapLeftOut: cleared("the last 3 maps, with their map", "topicalMaps/finishMapInternal"),
  insightMapFits: cleared("the last 3 maps, with their map", "topicalMaps/finishMapInternal"),
  insightMapPace: RECORD,
  insightMapCovers: cleared("13 months a website", "topicalMapsFull/saveCoverInternal"),
  insightMapPlaces: cleared("13 months a page", "topicalMapsFull/saveCoverInternal"),
  topicPageChecks: LATEST,
  // Each site structure review as made and approved (site-structure-review-plan-2026-11-26.md), kept the same way.
  structureReviews: forever("each site structure review, as made and approved"),
  structureReviewParts: forever("each site structure review's facts and words"),
  insightScreenBoxes: forever(INSIGHTS_KEPT),
  // The eye's bubble, written by the Insights team: one row per website, page, dates, country and device, replaced on
  // the next press after its three hours (sees-conversion-specialist-plan-2026-10-30.md S3, S9).
  seesAnswers: cleared("the next press after 3 hours, in place", "seesAsk/askSees"),
  // The eval set (stronger-agents-plan-2026-10-30.md A6): kept, each page with its twenty newest gradings.
  seesEvalPages: forever("the eval set: real pages with the sentences Anthony would write, graded against on every change"),
  insightSearchPicks: LATEST,
  insightPlans: LATEST,
  insightQuestionPanels: LATEST,
  insightConversions: LATEST,
  insightQuickChecks: LATEST,

  // ── Microsoft Clarity (insights-analyst-plan.md §7b; agents-and-clarity-plan.md, Part 0 and "Finishing Parts 3 and 4"): its connections,
  //    its figures — a day kept 180 days (its sources and browsers 90), a month 13 months, the ready-made periods redone each morning —
  //    and the recordings picked each morning, kept 30 days as Clarity keeps them ──
  clarityConnections: RECORD,
  clarityFigures: thinned("days kept 180 days (sources and browsers 90), months of each kind 13 months, the seven calendar periods and what each is set against redone each morning, and each finished Google update's two totals 2 years", "clarity/tidyFigures"),
  clarityRecordings: thinned("kept 30 days, as Clarity keeps its recordings", "clarity/tidyFigures"),
  insightExperiments: RECORD,
  insightTally: RECORD,
  insightLearnings: RECORD,

  // ── Keyword research ──────────────────────────────────────────────────────
  keywordLookups: RECORD,
  researchLists: RECORD,
  researchListKeywords: RECORD,
  researchKeywords: forever("each purchase's keywords; screens read the newest"),
  researchSerps: forever("each purchase's results pages; screens read the newest"),
  researchIdeas: forever("each purchase's ideas; screens read the newest"),
  researchAnswers: forever("each purchase's answers; screens read the newest"),
  researchJobs: forever("each part of a lookup bought"),
};
