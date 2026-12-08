import { defineTable } from "convex/server";
import { v } from "convex/values";
import { reportRowValidator, reportStatusValidator, reportTypeValidator, seoReportBodyValidator } from "./utils/seoReportShape";

/**
 * Insights' Reports (docs/plans/active/insights-seo-report-plan-2026-12-07.md): the reports the Insights agents write
 * for each website a company owns (R1, R18), kept as written (R5) for two years (I7). The SEO Report is the first
 * kind; `kind` has room for more (R9). The old Insights' `insightReports` keeps its rows as they were, untouched.
 */
export const seoReportTables = {
  reports: defineTable({
    companyId: v.id("companies"),
    companyWebsiteId: v.id("companyWebsites"),
    kind: reportTypeValidator,
    /** Gathering while the agent works, and never on Reports; written once Ask Hakken's summary passes its check. */
    status: reportStatusValidator,
    /** The day the run started, and the month it is the report for: one report a website a month (R1). */
    runDay: v.string(),
    month: v.string(),
    /** When Ask Hakken finished writing it: the time on the report's header. */
    writtenAt: v.optional(v.number()),
    body: v.optional(seoReportBodyValidator),
    /** Why a report failed, for Admin's run log. Never on a client's screen. */
    problem: v.optional(v.string()),
    runId: v.optional(v.id("agentRuns")),
    /**
     * Which try this is at the month's report, from 1: a report that fails or stops is tried again by itself, an hour or
     * more apart, up to `MOST_TRIES` (`seoReports.ts`). Missing on reports started before 8 December 2026, which were
     * first tries.
     */
    attempt: v.optional(v.number()),
    createdAt: v.number(),
  })
    .index("by_website_month", ["companyWebsiteId", "kind", "month"])
    .index("by_website_status_run", ["companyWebsiteId", "status", "runDay"])
    .index("by_status_created", ["status", "createdAt"]),

  /** Each part's table rows, in the order the table opens in (`at`). */
  reportRows: defineTable({
    reportId: v.id("reports"),
    at: v.number(),
    row: reportRowValidator,
  }).index("by_report_part_at", ["reportId", "row.part", "at"]),
};
