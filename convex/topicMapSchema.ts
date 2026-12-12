import { defineTable } from "convex/server";
import { v } from "convex/values";
import { topicFactsValidator } from "./utils/topicalAuthority";

/**
 * Insights' topic map (topical-authority-plan-2026-12-06.md, phase 1): a website's keywords, and its tracked websites',
 * sorted into topics and the topics into groups, once a month after the collection. Searches that two of the websites
 * rank for with the same pages sit together first ("Pages first", Anthony, 6 December 2026); the AI places the rest
 * and names them. Each build is kept whole, so a topic's figures line up month by month by its key.
 *
 * Insights reads what the sections saved (Visibility's ranked keywords here) and keeps only its own conclusions.
 */

/** Why a keyword sits outside every topic: a website's own name, or nothing to do with the business. */
/** Whether the business sells a topic (`utils/topicFit.ts`). */
export const topicFitValidator = v.union(v.literal("SELLS"), v.literal("READS"), v.literal("OUTSIDE"), v.literal("UNSURE"));

export const topicLeftOutValidator = v.union(v.literal("BRAND"), v.literal("UNRELATED"));

/**
 * The step a build is on while it runs. START is the first: reading the keywords and naming the page groups, watched
 * like the rest since 8 December 2026, when a first step cut off at an action's ten minutes left its build running for
 * ever.
 */
export const topicStageValidator = v.union(
  v.literal("START"), v.literal("PLACE"), v.literal("LAND"), v.literal("FINISH"), v.literal("MAP"), v.literal("READ"), v.literal("MEASURE"), v.literal("ADVISE"), v.literal("BRIEF"), v.literal("PLAIN"),
);

/** A count of a total: 6 of 10. */
export const partValidator = v.array(v.number());

/** A website's oldest and newest check among a build's places, or null where it ranks for none (7 December 2026). */
export const checkDaysValidator = v.union(v.null(), v.object({ from: v.string(), to: v.string() }));

/** Where a subtopic is answered, from the Topical Authority specialist's map (`utils/topicalAuthority.ts`, `MAP_FORMAT`). */
export const subtopicPageValidator = v.object({
  kind: v.union(v.literal("MAIN"), v.literal("OWN"), v.literal("NEW"), v.literal("JOIN"), v.literal("LEAVE")),
  path: v.optional(v.string()),
  /** For a JOIN: the subtopic whose page answers it too, by its id in the map. */
  joins: v.optional(v.string()),
});

/** The specialist's map of one topic, as `checkMap` reads it: keywords by their place in the topic's facts. */
export const topicMapValidator = v.object({
  main: v.string(),
  subtopics: v.array(v.object({ id: v.string(), name: v.string(), wants: v.string(), keywords: v.array(v.number()), page: subtopicPageValidator, why: v.string() })),
});

/** A page of a topic's plan, as `pageRows` works it out from the map: its subtopics, keywords, priority and the tracked page set against it. */
export const topicPageRowValidator = v.object({
  id: v.string(),
  path: v.string(),
  kind: v.union(v.literal("MAIN"), v.literal("OWN"), v.literal("NEW")),
  subtopics: v.array(v.string()),
  keywords: v.array(v.number()),
  priority: v.union(v.literal("HIGH"), v.literal("MEDIUM"), v.literal("LOW")),
  theirs: v.union(v.null(), v.object({ host: v.string(), page: v.string() })),
});

/** The specialist's advice for a topic, as `checkAdvice` reads it: where the website stands, what to do and each page's target. */
export const topicAdviceValidator = v.object({
  stand: v.array(v.string()),
  steps: v.array(v.object({ title: v.string(), page: v.union(v.string(), v.null()), paragraphs: v.array(v.string()) })),
  pages: v.array(v.object({ page: v.string(), path: v.string(), target: v.string(), why: v.string() })),
});

/** A page's brief, or a left-out subtopic's, as `checkBriefs` reads it. */
export const topicBriefValidator = v.object({
  for: v.string(),
  path: v.union(v.string(), v.null()),
  steps: v.array(v.object({ title: v.string(), paragraphs: v.array(v.string()) })),
});

/** A group's What to do, as `checkGroupAdvice` reads it: where the website stands, and a step for each topic picked. */
export const groupAdviceValidator = v.object({
  stand: v.string(),
  steps: v.array(v.object({ topicKey: v.string(), topic: v.string(), page: v.union(v.string(), v.null()), paragraph: v.string() })),
});

/** A step from pages that have been read, as `utils/topicSteps.writtenSteps` words it. */
export const writtenStepValidator = v.object({ title: v.string(), paragraphs: v.array(v.string()) });

/** `FINDING`: Jev's answer to a question about the short list What to do is chosen from (`utils/topicFindings.ts`), kept for the build. */
export const stepAnswerKindValidator = v.union(v.literal("PAGE"), v.literal("SEARCH"), v.literal("TEXT"), v.literal("FINDING"));
export const pageSaidValidator = v.object({ choice: v.string(), sure: v.boolean(), likely: v.array(v.object({ choice: v.string(), value: v.number() })) });
export const pageCheckValidator = v.object({ key: v.string(), asks: v.string(), counts: v.string(), say: v.string() });

/** What the company's own website holds for a topic: the pages nearest it and how many products are it (`utils/topicOwnPages.ts`). */
export const topicOwnValidator = v.object({
  pages: v.array(v.object({ page: v.string(), title: v.optional(v.string()), same: v.boolean() })),
  products: v.number(),
  /** A new page could be made for it: never for a shop that sells fewer than three of the thing. */
  mayBeNew: v.boolean(),
  /** Saved by builds of 9 December 2026 only, for the specialist's choice of page. */
  rankingSells: v.optional(v.boolean()),
});

/** One website's figures in a topic, from Visibility's ranked keywords. */
export const topicSiteFiguresValidator = v.object({
  websiteId: v.id("websites"),
  host: v.string(),
  /** The topic's keywords it ranks for at all. */
  ranked: v.number(),
  /** The ones it's on Google's page one for. */
  top10: v.number(),
  /** The ones it's in Google's top 3 for, which get most of the clicks. Absent from a build made before 10 December 2026 that hasn't been filled. */
  top3: v.optional(v.number()),
  best: v.union(v.number(), v.null()),
  /** Its page that ranks for the most of the topic's keywords, and how many of its pages rank for any. */
  page: v.union(v.string(), v.null()),
  pages: v.number(),
  /** The visits a month DataForSEO estimates it gets from the topic's keywords. */
  traffic: v.number(),
});

export const topicMapTables = {
  /** One sorting of a website's keywords, made after a month's collection or when a super admin asks. */
  insightTopicBuilds: defineTable({
    companyId: v.id("companies"),
    companyWebsiteId: v.id("companyWebsites"),
    websiteId: v.id("websites"),
    locationCode: v.number(),
    /** The month it sorts, "2026-12". */
    month: v.string(),
    status: v.union(v.literal("RUNNING"), v.literal("DONE"), v.literal("FAILED")),
    runId: v.optional(v.id("agentRuns")),
    /** The websites compared, the company's own first. */
    sites: v.array(v.object({ websiteId: v.id("websites"), host: v.string() })),
    /** The day Visibility last checked the keywords it sorted. */
    rankedOn: v.optional(v.string()),
    /** The tracked websites compared that had no rankings saved yet, so they're in no figure (6 December 2026). */
    notChecked: v.optional(v.array(v.string())),
    /**
     * Each website's oldest and newest check among the places saved, in the order of `sites` (7 December 2026). A
     * keyword left out of a website's latest check keeps its place from an earlier one, so "Last checked" alone
     * wasn't true. Absent from a build made before.
     */
    checkDays: v.optional(v.array(checkDaysValidator)),
    keywords: v.number(),
    topics: v.number(),
    groups: v.number(),
    /** Keywords left out, by why. */
    brand: v.number(),
    unrelated: v.number(),
    /** Placed by shared pages, and by the AI. */
    byPages: v.number(),
    byAi: v.number(),
    costUsd: v.optional(v.number()),
    why: v.optional(v.string()),
    /** Each website's ranking pages in every topic, counted once, in the order of `sites`. */
    pages: v.optional(v.array(v.number())),
    startedAt: v.number(),
    finishedAt: v.optional(v.number()),
    /**
     * The step it's on while it runs, and when that step last moved. A sorting runs in steps of a few minutes, each
     * handing on to the next, because a Convex action stops at ten minutes (the first, on 6 December 2026, was cut off
     * placing its seventh batch). A step that stops moving is begun again by `watchBuild`, twice at most.
     */
    stage: v.optional(topicStageValidator),
    stepAt: v.optional(v.number()),
    /** Times the step it's on was begun again: back to none each time a step hands on (8 December 2026). */
    restarts: v.optional(v.number()),
    /**
     * Each keyword's own page is saved on its row (`ownPage`), so one of your pages reads only its own keywords. Absent
     * from a build made before 8 December 2026, whose page is read from every keyword.
     */
    ownPagesSaved: v.optional(v.boolean()),
    /**
     * When its topics were last sorted again into the website's key topics, after a change in Settings (`topicKeyStore.ts`).
     * A group's What to do written before then was for the groups before, so it isn't shown.
     */
    sortedAt: v.optional(v.number()),
    /**
     * The run writing What to do again for a finished build, after its topics were sorted again (Anthony, 10 December 2026: "Yes,
     * build and run it"). The build stays done, so its map stays up. A later sort puts its own run here, and the one before stops.
     */
    advising: v.optional(v.id("agentRuns")),
  })
    .index("by_hold_started", ["companyWebsiteId", "startedAt"]),

  /** A group of topics, such as Apps or AI, in one build. */
  insightTopicGroups: defineTable({
    buildId: v.id("insightTopicBuilds"),
    key: v.string(),
    name: v.string(),
    /** Its topics outside the business are left out of every figure. */
    topics: v.number(),
    /** Each website's ranking pages in its topics, counted once, in the order of the build's `sites`. */
    pages: v.optional(v.array(v.number())),
  })
    .index("by_build", ["buildId"]),

  /** A topic in one build: its name, its group, and each website's figures. */
  insightTopics: defineTable({
    buildId: v.id("insightTopicBuilds"),
    /** Kept month to month: a topic keeps its key while it keeps most of its keywords. */
    key: v.string(),
    name: v.string(),
    groupKey: v.string(),
    /** Whether it's about the business. A topic outside it, such as cheap flights, is kept and shown as left out. */
    inBusiness: v.boolean(),
    /** Whether the business sells it, as Jev judged it whole (`utils/topicFit.ts`). Absent where nothing was asked. */
    fit: v.optional(topicFitValidator),
    /** The website's own pages nearest it, whether or not they rank: saved only for a topic What to do may name. */
    own: v.optional(topicOwnValidator),
    /** How its keywords were first put together: by the pages two websites rank with, or by the AI. */
    from: v.union(v.literal("PAGES"), v.literal("AI")),
    keywords: v.number(),
    /** Searches a month across its keywords. */
    volume: v.number(),
    sites: v.array(topicSiteFiguresValidator),
    /** Its keywords a tracked website ranks for and the website doesn't, and the searches a month they bring. */
    missing: v.optional(v.number()),
    missingVolume: v.optional(v.number()),
    /** The topics sharing the most ranking pages with it, home pages left out: the lines on the topic map. */
    links: v.optional(v.array(v.object({ key: v.string(), shared: v.number() }))),
  })
    .index("by_build_key", ["buildId", "key"]),

  /**
   * A subtopic of a measured topic, saved by builds made before 9 December 2026, when a topic was split into subtopics.
   * None is saved since (a topic is one page) and no screen reads them: old builds' rows go with their builds.
   */
  insightSubtopics: defineTable({
    buildId: v.id("insightTopicBuilds"),
    topicKey: v.string(),
    key: v.string(),
    name: v.string(),
    target: v.string(),
    keywords: v.number(),
    volume: v.number(),
    questions: v.array(v.string()),
    /** Its id in the map ("s1"), what the person searching wants, its page and why that page. */
    mapId: v.optional(v.string()),
    wants: v.optional(v.string()),
    page: v.optional(subtopicPageValidator),
    why: v.optional(v.string()),
    /** Each website's figures in it, once measured. */
    sites: v.optional(v.array(topicSiteFiguresValidator)),
  })
    .index("by_build_topic", ["buildId", "topicKey"]),

  /**
   * One measured topic's plan: the facts the Topical Authority specialist was handed and the map it made, kept so the
   * advice, the briefs and next month's comparison read the same. `failed` says why a topic has no map.
   */
  insightTopicPlans: defineTable({
    buildId: v.id("insightTopicBuilds"),
    topicKey: v.string(),
    facts: topicFactsValidator,
    map: v.optional(topicMapValidator),
    /** Keywords the specialist left out of its map, counted in a subtopic of their own so none is lost. */
    mended: v.optional(v.number()),
    failed: v.optional(v.string()),
    /**
     * Times the AI was too busy to map it, each followed by a wait before it's asked again (`BUSY_WAITS`). A plan with
     * neither a map nor a failure is still waiting.
     */
    waits: v.optional(v.number()),
    /** The specialist's run that made the map, with its log and cost. */
    runId: v.optional(v.id("agentRuns")),
    at: v.number(),
  })
    .index("by_build_topic", ["buildId", "topicKey"]),

  /**
   * One measured topic's advice and briefs from the Topical Authority specialist, from its plan. Written afresh only
   * when the website's standing or the map moved since last month; otherwise last month's is carried on, saying from
   * which build (Anthony, 6 December 2026: advice rewritten only when measures move). Each part names the run that wrote it.
   */
  insightTopicAdvice: defineTable({
    buildId: v.id("insightTopicBuilds"),
    topicKey: v.string(),
    rows: v.array(topicPageRowValidator),
    advice: v.optional(topicAdviceValidator),
    /** Lines still at fault after it was asked again, shown with the figure's key where a figure isn't held. */
    adviceFaults: v.optional(v.array(v.string())),
    adviceRunId: v.optional(v.id("agentRuns")),
    briefs: v.optional(v.array(topicBriefValidator)),
    briefFaults: v.optional(v.array(v.string())),
    /** The briefs still at fault, by their id ("p1", "s9"): only they are asked for again. */
    briefsAtFault: v.optional(v.array(v.string())),
    /** Times the briefs were asked for: those at fault are asked again, three times in all at most. */
    briefTries: v.optional(v.number()),
    briefRunId: v.optional(v.id("agentRuns")),
    /**
     * Briefs asked for by someone opening them, being written now: each by its id ("p1", "s9") and when it was asked.
     * Since 9 December 2026 a brief is written the first time it's opened, not for every page each month.
     */
    briefsAsked: v.optional(v.array(v.object({ id: v.string(), at: v.number() }))),
    /** Last month's build the advice and briefs were carried on from, unchanged. */
    carriedFrom: v.optional(v.id("insightTopicBuilds")),
    /**
     * The rules the advice and briefs were written to (`ADVICE_RULES`): they're carried on only while the rules are the
     * same, so a rule that came in since gets them written again. None on advice written before 8 December 2026.
     */
    rules: v.optional(v.string()),
    failed: v.optional(v.string()),
    /** Times the AI was too busy to write its advice or briefs, each followed by a wait (`BUSY_WAITS`, for the topic). */
    waits: v.optional(v.number()),
    /** Depth was asked for, in a step of its own before the advice, whether or not it was judged. */
    depthTried: v.optional(v.boolean()),
    /** The lines still over age 12 were asked for in plainer words, once (`utils/topicPlain.ts`), on this run. */
    plainDone: v.optional(v.boolean()),
    plainRunId: v.optional(v.id("agentRuns")),
    at: v.number(),
  })
    .index("by_build_topic", ["buildId", "topicKey"]),

  /**
   * What to do for one group of topics, such as Web design (Anthony, 9 December 2026: the groups are the main topics).
   * Since 12 December 2026 `steps` are written only when someone presses the eye (`seesAdviceActions.ts`). From 10 December the
   * monthly build saved them, worded by code from the pages themselves. `advice` and what goes with it are from builds before
   * that, when the specialist wrote it.
   */
  insightGroupAdvice: defineTable({
    buildId: v.id("insightTopicBuilds"),
    groupKey: v.string(),
    advice: v.optional(groupAdviceValidator),
    /**
     * Steps code worded from what Jev found on the pages themselves (Anthony, 10 December 2026, of the steps for Ronins: "Yes,
     * go ahead"). Shown in place of `advice`, which is kept. The row for `WHOLE_WEBSITE` holds what most pages lack. Empty where
     * the build found nothing it could say for sure.
     */
    steps: v.optional(v.array(writtenStepValidator)),
    /**
     * Where you stand in a key topic, a line a paragraph, written with its steps by the Head of Strategy (`topicTeamAdvice.writeUp`)
     * and shown above them (Anthony, 10 December 2026, of Online shops': "Put it on"). None in builds before that day.
     */
    stand: v.optional(v.array(v.string())),
    /** The group whose step covers this one's page, as a page is in one step on the whole website: its What to do is shown as there. */
    stepsIn: v.optional(v.string()),
    /**
     * A key topic's What to do while the rest were still being written, until 12 December 2026: `forRun` is the writing it's
     * part of, and `runId` its own run, kept so that trying again never pays for an answer twice. Shown once every topic is done.
     */
    draft: v.optional(v.object({ forRun: v.id("agentRuns"), runId: v.id("agentRuns"), tries: v.number(), steps: v.optional(v.array(writtenStepValidator)), stand: v.optional(v.array(v.string())), failed: v.optional(v.string()) })),
    /** Lines still at fault after they were asked for again. */
    faults: v.optional(v.array(v.string())),
    /** What code handed the specialist, so next month carries the words on while it's the same (`groupStanding`). */
    standing: v.optional(v.string()),
    carriedFrom: v.optional(v.id("insightTopicBuilds")),
    failed: v.optional(v.string()),
    /** The pages the specialist could choose from, in builds before 10 December 2026. */
    choices: v.optional(v.array(v.string())),
    /** The part of a shop's website the group is, such as "lighting" (`topicSections.ts`). */
    section: v.optional(v.string()),
    /** On the `WHOLE_WEBSITE` row: the website's own pages found gone when the topics were grouped, so no step is about one. */
    gone: v.optional(v.array(v.string())),
    /** Times an answer or a page couldn't be had, each followed by a wait (`BUSY_WAITS`): on the `WHOLE_WEBSITE` row. */
    waits: v.optional(v.number()),
    runId: v.optional(v.id("agentRuns")),
    at: v.number(),
  })
    .index("by_build_group", ["buildId", "groupKey"]),

  /**
   * The parts for one measured topic and one website, each a count of a total (`utils/topicParts.ts`). Links in is held
   * only for the company's own website, so it may be absent, and a screen says so. Coverage and Depth counted subtopics:
   * a build since 9 December 2026 saves neither, and no screen reads them.
   */
  insightTopicParts: defineTable({
    buildId: v.id("insightTopicBuilds"),
    topicKey: v.string(),
    websiteId: v.id("websites"),
    host: v.string(),
    coverage: v.optional(partValidator),
    keywords: partValidator,
    depth: v.optional(partValidator),
    proof: partValidator,
    outside: v.optional(partValidator),
    /** The websites linking to its topic pages, for the company's own website, from Visibility's list of every link to it. */
    linkingWebsites: v.optional(v.number()),
    fresh: partValidator,
    ai: partValidator,
    mainPage: v.union(v.string(), v.null()),
    /** Its pages in Google's top 20 for the topic, best first. */
    pages: v.array(v.string()),
    /** For the company's own website: links in its topic pages' own words between them, and the pages none link to. */
    links: v.optional(v.array(v.object({ from: v.string(), to: v.string(), words: v.string() }))),
    cutOff: v.optional(v.array(v.string())),
  })
    .index("by_build_topic", ["buildId", "topicKey"]),

  /**
   * A page read for a topic, once a month, shared by every company whose topics need it: a fact about the page, like
   * Google's results. What Firecrawl read from its main content, the menu left out (`utils/topicPages.ts`), with the
   * page's own words kept for the Topical Authority specialist to judge (topical-authority-plan-2026-12-06.md, "A build
   * note this replaces": Anthony's words of 6 December say to get the data).
   */
  topicPageReads: defineTable({
    /** The address as asked for, and where it landed: a page that sends people on counts once, as where it lands. */
    url: v.string(),
    landedUrl: v.string(),
    host: v.string(),
    month: v.string(),
    status: v.union(v.literal("READ"), v.literal("FAILED")),
    why: v.optional(v.string()),
    title: v.optional(v.string()),
    words: v.number(),
    headings: v.array(v.object({ level: v.number(), text: v.string() })),
    links: v.array(v.object({ to: v.string(), words: v.string() })),
    figures: v.number(),
    author: v.boolean(),
    dates: v.array(v.string()),
    updated: v.array(v.string()),
    faq: v.boolean(),
    /** Its main content as Markdown, whole unless past what one row holds, which `cut` says. */
    text: v.string(),
    cut: v.optional(v.boolean()),
    readAt: v.number(),
  })
    .index("by_url_month", ["url", "month"])
    .index("by_month_read", ["month", "readAt"]),
  /**
   * Where a ranking address lands, checked once a month for every tracked website's ranking pages without reading
   * them (`utils/pageLanding.ts`): an old address Google still shows that redirects counts as the page it lands on
   * (Anthony, 8 December 2026: "fix everything"). Shared by every company, like the pages read.
   */
  topicPageLandings: defineTable({
    url: v.string(),
    month: v.string(),
    /** Where it ended and the last answer's code; absent when it couldn't be checked, which `problem` says. */
    landedUrl: v.optional(v.string()),
    code: v.optional(v.number()),
    problem: v.optional(v.string()),
    checkedAt: v.number(),
  })
    .index("by_url_month", ["url", "month"])
    .index("by_month", ["month"]),

  /**
   * Each answer Jev gave for a build's What to do, as it came, so a step begun again asks nothing twice. `PAGE` is a topic's page,
   * `SEARCH` whether a search belongs on it and `TEXT` what a page read has. A row with no answer is one given up on.
   */
  insightStepAnswers: defineTable({
    buildId: v.id("insightTopicBuilds"),
    kind: stepAnswerKindValidator,
    key: v.string(),
    said: v.optional(pageSaidValidator),
    yes: v.optional(v.array(v.object({ key: v.string(), value: v.number() }))),
  })
    .index("by_build", ["buildId", "kind", "key"]),

  /**
   * The yes or no checks made on a page, which the Topical Authority specialist writes from the wiki: one list for shops and one
   * for businesses that sell their work, shared by every company. Written again when the Reading room's teaching articles on
   * topical authority change (`taught`).
   */
  topicPageChecks: defineTable({
    kind: v.union(v.literal("SHOP"), v.literal("SERVICE")),
    checks: v.array(pageCheckValidator),
    taught: v.string(),
    at: v.number(),
  }),

  /** Each keyword's topic in one build, or why it's left out. */
  insightTopicKeywords: defineTable({
    buildId: v.id("insightTopicBuilds"),
    keyword: v.string(),
    /** Absent when it's left out. */
    topicKey: v.optional(v.string()),
    leftOut: v.optional(topicLeftOutValidator),
    volume: v.number(),
    /** Placed by the AI, rather than by shared pages or last month's topic. Neither a topic nor left out: still to place. */
    byAi: v.optional(v.boolean()),
    /** Its subtopic, in a measured topic. */
    subtopicKey: v.optional(v.string()),
    /** Each website ranking for it, by its place in the build's `sites`, best placed first: Visibility's check. */
    places: v.optional(v.array(v.object({ site: v.number(), position: v.number(), page: v.string() }))),
    /** The company's own page ranking for it, as one page is written everywhere (`samePage`): absent where it doesn't rank. */
    ownPage: v.optional(v.string()),
  })
    .index("by_build_keyword", ["buildId", "keyword"])
    // One of your pages' keywords, without reading the build's every keyword (`topicPageScreens.yourTopicPage`).
    .index("by_build_own_page", ["buildId", "ownPage"])
    // A topic's keywords read a part at a time, from the keyword last read (`topicReads.ts`).
    .index("by_build_topic", ["buildId", "topicKey", "keyword"]),
};
