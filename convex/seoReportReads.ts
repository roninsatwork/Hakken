import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { tenantQuery } from "./tenantFunctions";
import { findMySite, requireMySite, MAX_HOLDS, type SiteReader } from "./siteAccess";
import { insightsOn } from "./topicResults";
import { updateFacts, updateFactsValidator, updateInLanguage } from "./googleUpdates";
import { appError } from "./utils/appError";
import { isTrackedHold } from "./utils/websitePairing";
import { MOST_PART_ROWS, reportRowPartValidator, reportRowValidator, reportTypeValidator, seoReportBodyValidator, type ReportRow } from "./utils/seoReportShape";

/**
 * What Insights' Reports screens read (docs/plans/active/insights-seo-report-plan-2026-12-07.md, phase 8): the reports
 * written for a website the company owns, as the Insights: SEO Report Agent saved them. Nothing here asks Google or the
 * AI, and nothing is worked out again: a report draws only what it saved, so an old report never changes (R5).
 *
 * Each read is for one of the company's own websites, never a website it tracks, and only while Insights is on for the
 * company. A report still being gathered, or one that failed, is never shown.
 */

/** Reports listed at most for one website: one a month, kept two years (I7), with room to spare. */
const MOST_REPORTS = 60;
/** Google updates read at most for one report. */
const MOST_UPDATES = 30;

/** The company's own website, while Insights is on for it. Throws otherwise, as the Topics screens' reads do. */
async function myReportSite(ctx: SiteReader, siteId: Id<"companyWebsites">) {
  const site = await requireMySite(ctx, siteId);
  if (isTrackedHold(site.hold)) throw appError("NOT_FOUND", "Reports are written for the websites your company owns.");
  if (!(await insightsOn(ctx, site.hold.companyId))) throw appError("NOT_FOUND", "Insights is switched off for this company.");
  return site;
}

/** A written report of the company's own, with its website, or null: someone else's, still gathering or failed. */
async function myWrittenReport(ctx: SiteReader, reportId: Id<"reports">) {
  if (!ctx.companyId) return null;
  const report = await ctx.db.get(reportId);
  if (!report || report.companyId !== ctx.companyId || report.status !== "WRITTEN" || !report.body) return null;
  const site = await findMySite(ctx, report.companyWebsiteId);
  if (!site || isTrackedHold(site.hold) || !(await insightsOn(ctx, site.hold.companyId))) return null;
  return { report: report as Doc<"reports"> & { body: NonNullable<Doc<"reports">["body"]> }, site };
}

/** When the report was written: Ask Hakken's finish, or when the run started for a report saved before that was kept. */
const writtenAtOf = (report: Doc<"reports">) => report.writtenAt ?? report.createdAt;

/** The websites the company owns, for Reports' website menu, those with a report written first. */
export const reportWebsites = tenantQuery({
  args: {},
  returns: v.array(v.object({ siteId: v.id("companyWebsites"), host: v.string(), written: v.boolean() })),
  handler: async (ctx) => {
    if (!ctx.companyId || !(await insightsOn(ctx, ctx.companyId))) return [];
    const holds = await ctx.db.query("companyWebsites").withIndex("by_company", (q) => q.eq("companyId", ctx.companyId as Id<"companies">)).take(MAX_HOLDS);
    const out = [];
    for (const hold of holds) {
      if (isTrackedHold(hold)) continue;
      const website = await ctx.db.get(hold.websiteId);
      if (!website) continue;
      const written = await ctx.db.query("reports").withIndex("by_website_status_run", (q) => q.eq("companyWebsiteId", hold._id).eq("status", "WRITTEN")).first();
      out.push({ siteId: hold._id, host: website.displayHost, written: written !== null });
    }
    return out.sort((a, b) => Number(b.written) - Number(a.written) || a.host.localeCompare(b.host));
  },
});

/** Every report written for one of the company's websites, newest first (Reports, the list). */
export const listReports = tenantQuery({
  args: { siteId: v.id("companyWebsites") },
  returns: v.object({
    host: v.string(),
    reports: v.array(v.object({ reportId: v.id("reports"), kind: reportTypeValidator, month: v.string(), runDay: v.string(), writtenAt: v.number() })),
  }),
  handler: async (ctx, args) => {
    const site = await myReportSite(ctx, args.siteId);
    const rows = await ctx.db
      .query("reports")
      .withIndex("by_website_status_run", (q) => q.eq("companyWebsiteId", args.siteId).eq("status", "WRITTEN"))
      .order("desc")
      .take(MOST_REPORTS);
    return {
      host: site.website.displayHost,
      reports: rows
        .map((report) => ({ reportId: report._id, kind: report.kind, month: report.month, runDay: report.runDay, writtenAt: writtenAtOf(report) }))
        .sort((a, b) => b.writtenAt - a.writtenAt),
    };
  },
});

/**
 * One written report, as it was saved: its header and its body. Null when it isn't the company's or isn't written.
 * The id comes from the page's address, so it's taken as words: a mistyped or cut address is "not found", never an error.
 */
export const report = tenantQuery({
  args: { reportId: v.string() },
  returns: v.union(v.null(), v.object({
    reportId: v.id("reports"),
    siteId: v.id("companyWebsites"),
    host: v.string(),
    kind: reportTypeValidator,
    month: v.string(),
    runDay: v.string(),
    writtenAt: v.number(),
    body: seoReportBodyValidator,
  })),
  handler: async (ctx, args) => {
    const reportId = ctx.db.normalizeId("reports", args.reportId);
    const found = reportId ? await myWrittenReport(ctx, reportId) : null;
    if (!found) return null;
    const { report: row, site } = found;
    return {
      reportId: row._id,
      siteId: row.companyWebsiteId,
      host: site.website.displayHost,
      kind: row.kind,
      month: row.month,
      runDay: row.runDay,
      writtenAt: writtenAtOf(row),
      body: row.body,
    };
  },
});

/**
 * Every row of one part's table, in the order it opens in. Read only when the part's details fold opens, so a busy
 * website's long lists cost nothing until someone looks. `cut` is true when the table holds less than the whole list
 * (`cutParts`, saved when it was gathered), and the table says so.
 */
export const reportPartRows = tenantQuery({
  args: { reportId: v.id("reports"), part: reportRowPartValidator },
  returns: v.object({ rows: v.array(reportRowValidator), cut: v.boolean() }),
  handler: async (ctx, args) => {
    const found = await myWrittenReport(ctx, args.reportId);
    if (!found) return { rows: [], cut: false };
    const saved = await ctx.db
      .query("reportRows")
      .withIndex("by_report_part_at", (q) => q.eq("reportId", args.reportId).eq("row.part", args.part))
      .take(MOST_PART_ROWS + 1);
    const rows: ReportRow[] = saved.slice(0, MOST_PART_ROWS).map((saved) => saved.row);
    return { rows, cut: saved.length > MOST_PART_ROWS || (found.report.body.cutParts ?? []).includes(args.part) };
  },
});

/**
 * The Google updates a report names (its `coreUpdates`), each with its Reading room story, newest first: shaped as
 * the Reading room's own list (`googleUpdates.listLatestGoogleUpdates`), so the report draws them with its part. Each
 * update's dates and state are the ones saved with the report (`updateFacts`), so an old report shows them as they were
 * (R5): the December 2026 core update, announced when Ronins' report was written, would otherwise have changed on it
 * once Google started it. A report saved before 8 December 2026 has none saved and shows them as they are now.
 */
export const reportUpdates = tenantQuery({
  args: { reportId: v.id("reports"), language: v.string() },
  returns: v.array(v.object({ _id: v.id("googleUpdates"), title: v.string(), itemId: v.union(v.id("newsItems"), v.null()), ...updateFactsValidator.fields })),
  handler: async (ctx, args) => {
    const found = await myWrittenReport(ctx, args.reportId);
    if (!found) return [];
    const { body } = found.report;
    const saved = new Map((body.updateFacts ?? []).map((fact) => [fact.id, fact]));
    const ids = [...new Set(body.coreUpdates)].slice(0, MOST_UPDATES);
    const out = [];
    for (const id of ids) {
      const row = await ctx.db.get(id);
      if (!row) continue;
      const item = await ctx.db.query("newsItems").withIndex("by_google_update", (q) => q.eq("googleUpdateId", row._id)).first();
      const { title } = await updateInLanguage(ctx, row, args.language);
      const then = saved.get(id);
      const facts = then
        ? { startedOn: then.startedOn, finishedOn: then.finishedOn, expectedDays: then.expectedDays, comingIn: then.comingIn }
        : updateFacts(row);
      out.push({ _id: row._id, title, itemId: item?._id ?? null, ...facts });
    }
    return out.sort((a, b) => b.startedOn.localeCompare(a.startedOn));
  },
});
