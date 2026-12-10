import { defineTable } from "convex/server";
import { v } from "convex/values";

/**
 * Credits: what a company holds, what each piece of work charged it, and what
 * that work really cost us (docs/plans/active/usage-credits-plan.md).
 *
 * Step 1 of that plan is the record alone: every charge is written, with its
 * real cost beside it, and nothing is refused — so the cost audit has real
 * sites to read before any price is set. Only `creditLedger.ts` writes these.
 */

/** The kinds of paid work a price line exists for (`creditKinds.ts`). */
export const creditKindValidator = v.union(
  v.literal("rankings"),
  v.literal("aiAnswers"),
  v.literal("aiQuestions"),
  v.literal("questionChecks"),
  v.literal("brandRadar"),
  v.literal("keywordResearch"),
  v.literal("siteAudit"),
  v.literal("backlinks"),
  v.literal("assistant"),
  v.literal("taskAlerts"),
  v.literal("taskReports"),
  v.literal("taskResearch"),
  v.literal("sees"),
  v.literal("chatApps"),
  v.literal("autoClassify"),
  v.literal("autoSetup"),
  v.literal("keyTopics"),
);

/**
 * Where a batch of credits came from: `plan`, a month's credits for a company with no plan (the platform's allowance);
 * `pack`, a company's monthly credit pack; `extra`, a one-off pack on top (plans-and-credit-packs-plan-2026-12-02.md);
 * `topup`, the bought credits the first credits plan drew and never built.
 */
export const creditSourceValidator = v.union(v.literal("plan"), v.literal("topup"), v.literal("pack"), v.literal("extra"));

/** Which kind of pack a client asked for: a different monthly pack, or a one-off extra. */
export const creditPackAskValidator = v.union(v.literal("monthly"), v.literal("extra"));

/** The part of the app a piece of work was for (`CREDIT_SECTIONS` in `creditKinds.ts`). */
export const creditSectionValidator = v.union(
  v.literal("visibility"),
  // Generative Search's pages, since 24 November 2026 (generative-search-mentions-plan-2026-11-24.md, G6).
  v.literal("generativeSearch"),
  v.literal("searchConsole"),
  v.literal("bingWebmaster"),
  v.literal("googleAnalytics"),
  v.literal("clarity"),
  v.literal("insights"),
  v.literal("dashboard"),
  v.literal("assistant"),
  v.literal("mcp"),
  v.literal("hakkenTasks"),
  v.literal("keywordResearch"),
);

/** Which app asked an MCP question (as `chatAppRequests.app`). */
export const creditAppValidator = v.union(v.literal("chatgpt"), v.literal("claude"), v.literal("local"));

/** Why a statement line that is not plain work was written (`creditCharges.reason`). */
export const creditReasonValidator = v.union(v.literal("raised"), v.literal("recounted"), v.literal("nothingBack"));

/** What a statement line is: work charged, a batch granted or ended, work that failed given back, or work counted again. */
export const creditEntryValidator = v.union(v.literal("charge"), v.literal("grant"), v.literal("ended"), v.literal("refund"), v.literal("recount"));

export const creditTables = {
  /**
   * A batch of a company's credits: the plan's for one month, or one top-up's.
   *
   * Work draws from the open batch that ends soonest, so plan credits — which
   * end with their month — are used before bought ones, which last 12 months.
   * What a batch still holds when it ends is written off as its own line.
   */
  creditBatches: defineTable({
    companyId: v.id("companies"),
    source: creditSourceValidator,
    /** `YYYY-MM`, UTC, for a plan batch: one a month, found by it. */
    month: v.optional(v.string()),
    granted: v.number(),
    left: v.number(),
    startsAt: v.number(),
    endsAt: v.number(),
    state: v.union(v.literal("open"), v.literal("ended")),
    endedAt: v.optional(v.number()),
    /** What it still held when it ended. */
    writtenOff: v.optional(v.number()),
    /** A pack's or an extra pack's: which pack, and what it cost in pounds when it was added. */
    packId: v.optional(v.id("creditPacks")),
    priceGBP: v.optional(v.number()),
    /** Who added an extra pack. */
    addedBy: v.optional(v.id("users")),
    createdAt: v.number(),
  })
    /** A company's open batches, soonest-ending first: the order credits are drawn in. */
    .index("by_company_state_ends", ["companyId", "state", "endsAt"])
    .index("by_company_month", ["companyId", "month"])
    /** The hourly ending of batches whose time is up. */
    .index("by_state_ends", ["state", "endsAt"])
    /** Invoices: the extra packs every company was given in a month, for the next month's invoices. */
    .index("by_source_starts", ["source", "startsAt"]),

  /**
   * The statement: one row per charge, refund, monthly grant or ending.
   *
   * A collection's work is charged one row per website and kind of work, not
   * per request: the row opens when the run plans its first line, gathers the
   * units of every line — bought, or served by a request another company paid
   * for, which is charged in full all the same — and its real cost as requests
   * settle, then closes when the run finishes. Only then are credits taken.
   *
   * `realCostUsd` is what the suppliers charged us for this company's share;
   * `reusedValueUsd` what the data it was served for nothing cost whoever
   * bought it. **Both are super admin only**: no company screen reads them.
   */
  creditCharges: defineTable({
    companyId: v.id("companies"),
    /**
     * A `recount` is a charge's credits counted again once what came back
     * was known after it was charged (finish-off-plan.md, items 3 and 9):
     * credits given back in, or taken out, as a line of its own — the line it
     * corrects is never rewritten.
     */
    entry: creditEntryValidator,
    /** `open` while a run is still gathering; `void` when it closed with nothing to charge. */
    state: v.union(v.literal("open"), v.literal("charged"), v.literal("void")),
    /** When it was charged; for an open run, when it opened. */
    at: v.number(),
    kind: v.optional(creditKindValidator),
    /** For a grant or an ending: which kind of batch. */
    source: v.optional(creditSourceValidator),
    websiteId: v.optional(v.id("websites")),
    /** Who started it, or who set up the schedule that did. */
    userId: v.optional(v.id("users")),
    how: v.union(v.literal("scheduled"), v.literal("byHand"), v.literal("automatic"), v.literal("bought")),
    /** Keywords, answers, pages, links or questions, as the price line counts them. */
    units: v.number(),
    /** Plan lines gathered into this charge, for a collection's run. */
    lines: v.number(),
    /** Units taken back off because their request failed or was never sent. */
    failedUnits: v.number(),
    /** The price line as it stood when the run opened: what it is charged at. */
    price: v.optional(v.object({ credits: v.number(), per: v.number() })),
    creditsOut: v.number(),
    creditsIn: v.number(),
    /** The batches that paid, and how much each. */
    paidFrom: v.array(v.object({ batchId: v.id("creditBatches"), credits: v.number() })),
    /** Credits no batch could cover (docs/plans/active/usage-credits-plan.md, outstanding question 2). */
    owed: v.number(),
    /** Every open batch's credits, less what is owed, once this was written. */
    balanceAfter: v.optional(v.number()),
    realCostUsd: v.number(),
    reusedValueUsd: v.number(),
    /** What it is for, once: `cycle:<id>:<website>:<kind>`, `research:<run>`, `message:<id>`, `pull:<id>`. */
    runKey: v.optional(v.string()),
    cycleId: v.optional(v.id("seoCollectionCycles")),
    agentRunId: v.optional(v.id("agentRuns")),
    messageId: v.optional(v.id("messages")),
    pullId: v.optional(v.id("seoDataPulls")),
    batchId: v.optional(v.id("creditBatches")),
    /** The charge a refund gives back, or a recount counts again. */
    refundOf: v.optional(v.id("creditCharges")),
    /** What a person would call it: the keywords looked up. */
    detail: v.optional(v.string()),
    /**
     * The detail Usage can show beside a charge (Anthony, 2026-11-23: "lets add all the detail to the capture and then
     * we can [pick] what we want for usage - its important we track more than we are"). `section` is set on every
     * charge from 23 November 2026, and filled in on older ones by `creditDetail.fillChargeDetail`.
     */
    section: v.optional(creditSectionValidator),
    /** The screen the work read: the eye's page, or the one an MCP tool read (`searchConsole.performance`). */
    screen: v.optional(v.string()),
    /** The app address a piece of work was started from: an Ask Hakken conversation begun from the eye's panel. */
    page: v.optional(v.string()),
    /** An MCP question: which app asked, the tool it called and the dates it read. */
    app: v.optional(creditAppValidator),
    tool: v.optional(v.string()),
    period: v.optional(v.string()),
    /**
     * Why a line that is not plain work was written: `raised`, a month's
     * plan credits raised after they were granted (finish-off-plan.md, item
     * 3a); `recounted`, a charge counted again from what came back (item 3);
     * `nothingBack`, a lookup that brought nothing back, given back (item 9).
     * A refund with none is work that failed.
     */
    reason: v.optional(creditReasonValidator),
    /** What it stood at before: a raised batch's credits, or a recounted charge's units. */
    before: v.optional(v.number()),
    /**
     * An open collection run: its lines whose requests are still out. It
     * stays open, when its collection finishes, until each has come back —
     * so what they bring is counted before it is charged (item 3).
     */
    pendingLines: v.optional(v.number()),
    /** A charge counted again since it was charged: the units and credits it stands at now. */
    unitsNow: v.optional(v.number()),
    creditsNow: v.optional(v.number()),
    /** Units the one-off recount (`creditCorrections.ts`) found it owes, not yet written as a recount line. */
    recountUnits: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_company_at", ["companyId", "at"])
    /** By work and By website: one kind's or one website's lines in a month, a page at a time (finish-off-plan.md, item 10). */
    .index("by_company_kind_at", ["companyId", "kind", "at"])
    .index("by_company_website_at", ["companyId", "websiteId", "at"])
    /** Usage → By work: one section's lines in a month, a page at a time (usage-for-clients-plan-2026-11-23.md, "The reads"). */
    .index("by_company_section_at", ["companyId", "section", "at"])
    /** A company's runs still being counted, for Usage while a collection runs (finish-off-plan.md, item 4). */
    .index("by_company_state_at", ["companyId", "state", "at"])
    .index("by_run_key", ["runKey"])
    .index("by_cycle_state", ["cycleId", "state"])
    /** Runs left open: closed by the hourly sweep once their collection has nothing in flight. */
    .index("by_state_at", ["state", "at"]),

  /**
   * The credit packs a company can have each month, or once as an extra (plans-and-credit-packs-plan-2026-12-02.md):
   * £25 for 500, £50 for 1,000 and £100 for 2,000 to start, set on Admin → Settings → Credit packs. A pack in use is
   * never deleted: it is switched off, and the companies on it keep it until moved.
   */
  creditPacks: defineTable({
    priceGBP: v.number(),
    credits: v.number(),
    /** Where it sits in the list, smallest first. */
    order: v.number(),
    active: v.boolean(),
    updatedAt: v.number(),
    updatedBy: v.optional(v.id("users")),
  }).index("by_order", ["order"]),

  /** A company's monthly credit pack, picked with its plan on its Plan and credits tab. None means no pack. */
  companyCreditPacks: defineTable({
    companyId: v.id("companies"),
    packId: v.optional(v.id("creditPacks")),
    updatedAt: v.number(),
    updatedBy: v.optional(v.id("users")),
  }).index("by_company", ["companyId"]),

  /** A client asking for a different monthly pack, or for an extra one: open until a super admin acts on it. */
  creditPackRequests: defineTable({
    companyId: v.id("companies"),
    userId: v.id("users"),
    ask: creditPackAskValidator,
    packId: v.id("creditPacks"),
    priceGBP: v.number(),
    credits: v.number(),
    state: v.union(v.literal("open"), v.literal("done"), v.literal("replaced")),
    at: v.number(),
    doneAt: v.optional(v.number()),
    doneBy: v.optional(v.id("users")),
  })
    .index("by_company_state", ["companyId", "state", "at"]),

  /**
   * What goes on a company's invoice for a month, sent by hand while billing runs outside Stripe (Anthony, 2 December
   * 2026: "i will be invoicing the clients manually"). Written when the company's month starts: the plan and pack as
   * they stood that day. The extra packs added the month before are read from their batches beside it.
   */
  companyInvoices: defineTable({
    companyId: v.id("companies"),
    /** `YYYY-MM`, UK time, as credit months are. */
    month: v.string(),
    planName: v.optional(v.string()),
    planGBP: v.number(),
    packGBP: v.number(),
    packCredits: v.number(),
    sentAt: v.optional(v.number()),
    sentBy: v.optional(v.id("users")),
    updatedAt: v.number(),
  })
    .index("by_month", ["month"])
    .index("by_company_month", ["companyId", "month"]),

  /** What a company owes past its last credit, carried until outstanding question 2 says what pays it. */
  creditAccounts: defineTable({
    companyId: v.id("companies"),
    owed: v.number(),
    updatedAt: v.number(),
  }).index("by_company", ["companyId"]),

  /**
   * The price list: one line per kind of work, `credits` for every `per`
   * units. A kind with no row is priced from `DEFAULT_CREDIT_PRICES` — the
   * placeholders the plan was drawn with, until the cost audit.
   */
  creditPrices: defineTable({
    kind: creditKindValidator,
    credits: v.number(),
    per: v.number(),
    updatedAt: v.number(),
    updatedBy: v.optional(v.id("users")),
  }).index("by_kind", ["kind"]),

  /** The platform's credit settings, one row; absent, the defaults in `creditKinds.ts`. */
  creditSettings: defineTable({
    key: v.literal("platform"),
    /** Credits in a month's plan batch, where the company's plan sets none. */
    planCredits: v.number(),
    /** What one credit covers, in US dollars of real cost (outstanding question 1). */
    creditCoversUsd: v.number(),
    /**
     * The share of every credit sold we keep, in percent, which suggested
     * prices are worked out with (page-screen-redo-plan-2026-11-03.md, step
     * 7). Absent until someone saves one: `DEFAULT_MARGIN_PERCENT`.
     */
    marginPercent: v.optional(v.number()),
    updatedAt: v.number(),
    updatedBy: v.optional(v.id("users")),
  }).index("by_key", ["key"]),

  /**
   * Credits charged per company, month, kind and website: what the Usage
   * screens' totals read, so no screen sums the statement (the rule
   * `seoDayRollups` already keeps). A month is a row per kind and website,
   * not per day as well, so a company's month stays one small read however
   * many websites it watches. `websiteKey` is the website's id, or `none`.
   */
  creditMonthRollups: defineTable({
    companyId: v.id("companies"),
    /** `YYYY-MM`, UTC. */
    month: v.string(),
    kind: creditKindValidator,
    websiteKey: v.string(),
    credits: v.number(),
    runs: v.number(),
    realCostUsd: v.number(),
    /**
     * Who started work of it by hand this month, a few at most: By work's and
     * By website's "Started by 2 people", read without reading the statement
     * (finish-off-plan.md, item 10).
     */
    byHandUsers: v.optional(v.array(v.id("users"))),
    updatedAt: v.number(),
  })
    .index("by_company_month_kind_site", ["companyId", "month", "kind", "websiteKey"])
    .index("by_company_month", ["companyId", "month"]),

  /**
   * Every company's month, per kind of work: what Admin → Settings → Credit
   * prices reads to set prices from — credits charged, the units they were
   * charged for, what the suppliers charged us (`realCostUsd`) and what
   * sharing saved (`reusedValueUsd`). Six rows a month, whatever the number
   * of companies.
   */
  creditPlatformMonths: defineTable({
    /** `YYYY-MM`, UTC. */
    month: v.string(),
    kind: creditKindValidator,
    credits: v.number(),
    runs: v.number(),
    units: v.number(),
    realCostUsd: v.number(),
    reusedValueUsd: v.number(),
    updatedAt: v.number(),
  }).index("by_month_kind", ["month", "kind"]),

  /**
   * Credits charged per company, month and section: what Usage's By work menu
   * and pages read (docs/plans/active/usage-for-clients-plan-2026-11-23.md,
   * "The reads"). A press of the eye's section is its page's, so it can't be
   * read off the month's rollups by kind; it's kept here as each charge closes
   * or moves, beside them. `screens` names the eye's pages pressed this month,
   * a few at most, for "On 17 pages".
   */
  creditSectionMonths: defineTable({
    companyId: v.id("companies"),
    /** `YYYY-MM`, UTC. */
    month: v.string(),
    section: creditSectionValidator,
    credits: v.number(),
    runs: v.number(),
    screens: v.optional(v.array(v.string())),
    updatedAt: v.number(),
  })
    .index("by_company_month_section", ["companyId", "month", "section"]),

  /** Credits charged per company and day, and how many of them by hand: the Usage chart's days and its pace. */
  creditDayTotals: defineTable({
    companyId: v.id("companies"),
    /** `YYYY-MM-DD`, UTC. */
    day: v.string(),
    credits: v.number(),
    /** Credits for work someone started — a lookup, a question — rather than a schedule. */
    byHand: v.number(),
    updatedAt: v.number(),
  }).index("by_company_day", ["companyId", "day"]),
};
