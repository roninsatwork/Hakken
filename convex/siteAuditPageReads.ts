"use node";

import { internal } from "./_generated/api";
import type { ActionCtx } from "./_generated/server";
import { readPage } from "./topicAdviceRun";
import { MAP_READS_AT_ONCE } from "./topicPages";

/**
 * Site audit reading a website's own pages: each page's headings and the links in its words, with the menu left out
 * (topical-maps-full-map-plan-2026-12-11.md, step 3). Site audit's crawl keeps counts only (`siteCrawlPages`: words, links in
 * and out), and its list of links drops a page's own link whenever the menu links the same two pages, so it can't say which
 * page links to which. A page is read with the reader Topics uses (`topicAdviceRun.readPage`, Firecrawl, main content only)
 * and kept where Topics keeps its reads (`topicPageReads`, by address and month), so it's read once a month whoever needs it.
 */

export type ReadOutcome = { read: number; failed: number; left: number; stopped: "NO_KEY" | "BUSY" | null };

/**
 * The pages not read this month, read now, one at a time until `deadline`. A page the reader failed on (not the page) is
 * left for the next look; a reader turning everything away stops the rest.
 */
export async function readWebsitePages(ctx: ActionCtx, urls: readonly string[], month: string, deadline: number): Promise<ReadOutcome> {
  const held = new Set<string>();
  for (let start = 0; start < urls.length; start += MAP_READS_AT_ONCE) {
    for (const url of await ctx.runQuery(internal.topicPages.readsHeldInternal, { urls: urls.slice(start, start + MAP_READS_AT_ONCE), month })) held.add(url);
  }
  const open = urls.filter((url) => !held.has(url));
  if (open.length && !process.env.FIRECRAWL_API_KEY) return { read: 0, failed: 0, left: open.length, stopped: "NO_KEY" };
  let read = 0;
  let failed = 0;
  let at = 0;
  for (; at < open.length && Date.now() < deadline; at += 1) {
    const outcome = await readPage(ctx, open[at]!, month);
    if (outcome === "STOPPED") return { read, failed, left: open.length - at, stopped: "BUSY" };
    if (outcome === "READ") read += 1;
    if (outcome === "FAILED") failed += 1;
  }
  return { read, failed, left: open.length - at, stopped: null };
}
