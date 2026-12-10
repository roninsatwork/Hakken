import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { ActionCtx } from "./_generated/server";
import type { OwnPage } from "./utils/topicOwnPages";

/** The long lists the monthly topic build's steps read whole, a page at a time (`topicMapRun.ts`, `topicAdviceRun.ts`). */

export type KeywordRow = { keyword: string; topicKey?: string; leftOut?: "BRAND" | "UNRELATED"; volume: number; byAi?: boolean };

/** Every keyword of a build, with its topic. */
export async function readKeywords(ctx: ActionCtx, buildId: Id<"insightTopicBuilds">): Promise<KeywordRow[]> {
  const rows: KeywordRow[] = [];
  let cursor: string | null = null;
  for (;;) {
    const page: { rows: KeywordRow[]; cursor: string; done: boolean } = await ctx.runQuery(internal.topicMap.keywordPageInternal, { buildId, cursor });
    rows.push(...page.rows);
    if (page.done) break;
    cursor = page.cursor;
  }
  return rows;
}

/**
 * The company's own pages, every one Hakken holds for the website, whether or not they rank (`holdPages`). One only
 * Search Console has shown, with no click, visit, ranking or sitemap line, may be long gone, so it isn't `seen`.
 */
export async function readOwnPages(ctx: ActionCtx, holdId: Id<"companyWebsites">): Promise<OwnPage[]> {
  const pages: OwnPage[] = [];
  for (let cursor: string | null = null, done = false; !done;) {
    const part: { rows: { page: string; title?: string; pageType?: string; clicks: number; visits?: number; ranks: boolean; crawled: boolean; sitemapFile?: string }[]; cursor: string; isDone: boolean } = await ctx.runQuery(internal.holdPages.holdPagesPage, { holdId, cursor });
    for (const row of part.rows) {
      pages.push({
        page: row.page, clicks: row.clicks, seen: row.ranks || row.crawled || !!row.sitemapFile || row.clicks > 0 || (row.visits ?? 0) > 0,
        ...(row.title ? { title: row.title } : {}), ...(row.pageType ? { kind: row.pageType } : {}),
      });
    }
    cursor = part.cursor;
    done = part.isDone;
  }
  return pages;
}
