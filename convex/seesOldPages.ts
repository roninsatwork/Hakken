"use node";

import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { ActionCtx } from "./_generated/server";
import { readWebsitePages } from "./siteAuditPageReads";
import { pageReadCostUsd } from "./utils/autoSetupAgent";
import { ukDay } from "./utils/calendarPeriods";
import { addressesOf } from "./utils/harmonicCentrality";
import { withoutAddresses, type PageWords } from "./utils/sees/pageQuotes";

/**
 * The old pages' own words, read when the eye is pressed on Insights → Freshness and at no other time (sitemap-and-
 * freshness-plan-2026-12-18.md, step 9), so it can say what's out of date on them.
 *
 * They're read with the reader Topics and Site audit use and kept where those keep theirs (`topicPageReads`, by address and
 * month), so a page read this month for either isn't read or paid for again. One that can't be read is left out, and the
 * run's log says so: the press carries on from the figures.
 */

/** The screen whose press reads pages. */
export const READS_OLD_PAGES = "insights.freshness";
/** Old pages read on a press: those Google shows most, at about $0.001 each when not read already this month. */
export const OLD_PAGES_READ = 3;
/** How long a press waits for them, well inside the ten minutes an action has with the writing after it. */
export const OLD_PAGES_WAIT_MS = 60 * 1000;

/**
 * The most of one page's words the writer is handed, in characters: about 10,000 words, longer than any page a person
 * reads through. The rest is left off, and the run's log says so.
 */
export const OLD_PAGE_CHARACTERS = 60_000;

type Line = { heading: string; detail: string; failed?: boolean };
const HEADING = "Read the old pages";

/** The pages the screen handed over as its old ones shown most (`eyeData/freshness.ts`), most first. */
function oldPagesOf(data: unknown): string[] {
  const rows = (data as { oldPagesShownMost?: unknown } | null)?.oldPagesShownMost;
  return (Array.isArray(rows) ? rows : [])
    .map((row) => (row as { name?: unknown } | null)?.name)
    // A page of the website's own, by its path alone: the address it's read at is always the website's.
    .filter((name): name is string => typeof name === "string" && name.startsWith("/") && !name.startsWith("//"))
    .slice(0, OLD_PAGES_READ);
}

export async function readOldPages(ctx: ActionCtx, run: { runId: Id<"agentRuns"> }, page: { screen: string; host: string; data?: unknown }): Promise<{ pages: PageWords[]; lines: Line[] }> {
  const asked = page.screen === READS_OLD_PAGES ? oldPagesOf(page.data) : [];
  if (asked.length === 0) return { pages: [], lines: [] };
  const month = ukDay().slice(0, 7);
  // Each page under every way its address is written, as it may have been read for another part of Insights already.
  const addresses = new Map(asked.map((path) => [path, addressesOf(page.host, path, null)]));
  const held = async () => {
    const answer: { rows: Array<{ url: string; read: boolean; text: string }> } = await ctx.runQuery(internal.topicPages.pageReadsInternal, { urls: [...addresses.values()].flat(), month });
    return new Map(answer.rows.map((row) => [row.url, row]));
  };
  const before = await held();
  const unread = asked.filter((path) => !addresses.get(path)!.some((url) => before.has(url)));
  const outcome = await readWebsitePages(ctx, unread.map((path) => addresses.get(path)![0]!), month, Date.now() + OLD_PAGES_WAIT_MS);
  const bought = outcome.read + outcome.failed;
  if (bought > 0) {
    await ctx.runMutation(internal.modelSpend.recordRunCostInternal, {
      runId: run.runId, actionContext: `Read ${bought} old ${bought === 1 ? "page" : "pages"} of ${page.host}`, status: "SUCCESS",
      inputTokens: 0, outputTokens: 0, costUsd: bought * pageReadCostUsd(), modelId: "firecrawl", providerKey: "firecrawl",
    });
  }
  const after = bought > 0 ? await held() : before;
  const pages = asked.flatMap((path) => {
    const read = addresses.get(path)!.map((url) => after.get(url)).find((row) => row?.read && row.text.trim());
    const text = withoutAddresses(read?.text ?? "");
    return read ? [{ page: path, text: text.slice(0, OLD_PAGE_CHARACTERS), cut: text.length > OLD_PAGE_CHARACTERS }] : [];
  });
  const cut = pages.filter((one) => one.cut);
  const missing = asked.filter((path) => !pages.some((one) => one.page === path));
  return {
    pages,
    lines: [{
      heading: HEADING,
      detail: `${pages.length} of ${asked.length} read: ${pages.map((one) => one.page).join(", ") || "none"}.${missing.length > 0 ? ` Not read: ${missing.join(", ")}.` : ""} ${bought} bought${outcome.stopped ? `, and the reader stopped (${outcome.stopped})` : ""}.${cut.length > 0 ? ` Too long to hand over whole: ${cut.map((one) => one.page).join(", ")}.` : ""}`,
      ...(pages.length === 0 ? { failed: true } : {}),
    }],
  };
}
