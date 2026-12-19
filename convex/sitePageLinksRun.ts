"use node";

import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalAction, type ActionCtx } from "./_generated/server";
import { readWebsitePages } from "./siteAuditPageReads";
import { LINK_PAGES_MOST, LINK_ROWS_PER_WRITE, LINK_WAITS_MOST, type LinkRunState } from "./sitePageLinks";
import { MAP_READS_AT_ONCE } from "./topicPages";
import { addressesOf, middle, pathKey, reachOfPages, type LinkPageIn, type PageReach } from "./utils/harmonicCentrality";
import { getErrorMessage } from "./utils/lang";
import { pagePath } from "./utils/siteShapes";
import { bareHost } from "./utils/topicMapBatches";

/**
 * A website's pages read for the links in their words, and how easy each is to get to worked out from them
 * (internal-links-build-plan-2026-12-19.md, phase 1). One step after another: each reads pages for a few minutes and hands
 * on, and the one with nothing left to read works the rest out and saves it.
 *
 * A step goes down the list of pages from where the last one got to, so each page is looked up and asked for once. Those that
 * gave no answer are tried once more at the end, and then counted as not read.
 *
 * The links come from each page's own words, never from the site audit's list, which drops a page's link when the menu
 * links the same two pages (`siteAuditPageReads.ts`). A page read this month for another part of Insights isn't read again.
 */

/** How long a step reads pages before it hands on, as Topical Maps' does. */
const LINK_READ_STEP_MS = 6 * 60 * 1000;
/** The most characters of pages linking to one page saved in one record: past it, their link words are cut shorter. */
const LINKERS_CHARS_MOST = 900_000;
/** The most characters saved in one change. */
const SAVE_CHARS_MOST = 4_000_000;

type State = NonNullable<LinkRunState>;
type Audited = { url: string; page: string; statusCode: number | null; depth: number | null; inbound: number; redirectTo: string | null };
type Address = { key: string; url: string };

export const step = internalAction({
  args: { websiteId: v.id("websites"), startedAt: v.number() },
  returns: v.null(),
  handler: async (ctx, args): Promise<null> => {
    try {
      const state: LinkRunState = await ctx.runMutation(internal.sitePageLinks.beginStep, args);
      if (!state) return null;
      const { audited, redirects } = await auditOf(ctx, state);
      const pages = await pagesOf(ctx, args.websiteId, state, audited);
      const listed = [...pages].slice(0, LINK_PAGES_MOST);
      if (listed.length < 2) return await ctx.runMutation(internal.sitePageLinks.fail, { ...args, why: "Neither its sitemap nor its site audit lists its pages." });
      const addresses = new Map(listed.map(([key, page]) => [key, addressesOf(state.host, page, auditedAddress(audited.get(key)))]));

      const read = await readOn(ctx, state, listed.map(([key]) => key), addresses);
      await ctx.runMutation(internal.sitePageLinks.recordReads, { websiteId: args.websiteId, pages: read.bought });
      if (read.stopped === "BUSY" && state.waits < LINK_WAITS_MOST) return await ctx.runMutation(internal.sitePageLinks.handOn, { ...args, busy: true, at: read.at, missed: read.missed, again: state.again });
      if (read.stopped === null && read.at < listed.length) return await ctx.runMutation(internal.sitePageLinks.handOn, { ...args, busy: false, at: read.at, missed: read.missed, again: state.again });
      if (read.stopped === null && read.missed > 0 && !state.again) return await ctx.runMutation(internal.sitePageLinks.handOn, { ...args, busy: false, at: 0, missed: 0, again: true });

      // With no key, a reader busy every time it was asked, or pages that never answered, what's been read is what there is.
      const every = [...addresses].flatMap(([key, all]) => all.map((url) => ({ key, url })));
      const links = await linksOf(ctx, every, state.month);
      if (links.size === 0) return await ctx.runMutation(internal.sitePageLinks.fail, { ...args, why: read.stopped === "NO_KEY" ? "The page reader has no key." : "None of its pages could be read." });
      await dropGone(ctx, every.filter((each) => !audited.has(each.key)), state.month, pages, redirects);

      // An audit whose pages never came in can't say nothing links to one.
      const whole = audited.size > 0 && (state.audit?.whole ?? false);
      const counted = listed.filter(([key]) => pages.has(key));
      const reached = reachOfPages(counted.map(([key, page]) => {
        const row = audited.get(key);
        return { page, depth: key === "/" ? 0 : row?.depth ?? null, inbound: row ? row.inbound : whole ? 0 : null, read: links.has(key), links: links.get(key) ?? [] };
      }), redirects, { opened: [...audited.values()].filter((row) => row.statusCode === 200).length, whole });
      const builtAt = Date.now();
      for (const rows of batchesOf(reached)) await ctx.runMutation(internal.sitePageLinks.saveRows, { ...args, builtAt, auditDay: state.audit?.day ?? null, rows });
      await ctx.runMutation(internal.sitePageLinks.finish, {
        ...args,
        shown: {
          builtAt, month: state.month, pages: reached.length, read: reached.filter((row) => row.read).length, links: reached.reduce((sum, row) => sum + row.links, 0),
          fromSitemap: state.sitemapReadAt !== null, leftOut: Math.max(0, pages.size - counted.length), ...(state.audit ? { auditDay: state.audit.day } : {}), auditWhole: whole,
          typicalLinks: middle(reached.map((row) => row.links)), typicalDepth: middle(reached.flatMap((row) => (row.depth === null ? [] : [row.depth]))),
        },
      });
    } catch (error) {
      await ctx.runMutation(internal.sitePageLinks.stumble, { ...args, why: getErrorMessage(error) });
    }
    return null;
  },
});

/** The newest site audit's pages by their keys, and where its moved ones lead. */
async function auditOf(ctx: ActionCtx, state: State): Promise<{ audited: Map<string, Audited>; redirects: Map<string, string> }> {
  const audited = new Map<string, Audited>();
  const redirects = new Map<string, string>();
  for (let cursor: string | null = null, done = state.audit === null; !done;) {
    const read: { rows: Audited[]; cursor: string; isDone: boolean } = await ctx.runQuery(internal.sitePageLinks.auditedPagesPage, { pullId: state.audit!.pullId, cursor });
    for (const row of read.rows) {
      const key = pathKey(row.page);
      if (row.redirectTo !== null && bareHost(hostOf(row.redirectTo)) === state.host && pathKey(pagePath(row.redirectTo)) !== key) redirects.set(key, pagePath(row.redirectTo));
      const held = audited.get(key);
      // One page under two addresses, "/shop/" and "/shop/?page=2": the one that answered and is nearest home.
      if (!held || (row.statusCode === 200 && (held.statusCode !== 200 || (row.depth ?? Infinity) < (held.depth ?? Infinity)))) audited.set(key, row);
    }
    cursor = read.cursor;
    done = read.isDone;
  }
  return { audited, redirects };
}

/** The website's pages: its sitemap's, or those the audit opened when it has none. Never one the audit found gone or moved. */
async function pagesOf(ctx: ActionCtx, websiteId: Id<"websites">, state: State, audited: ReadonlyMap<string, Audited>): Promise<Map<string, string>> {
  const answered = (key: string) => { const row = audited.get(key); return row === undefined || row.statusCode === null || row.statusCode === 200; };
  const pages = new Map<string, string>([["/", "/"]]);
  for (let cursor: string | null = null, done = state.sitemapReadAt === null; !done;) {
    const read: { rows: Array<{ page: string }>; cursor: string; isDone: boolean } = await ctx.runQuery(internal.holdPages.sitemapPagesPage, { websiteId, readAt: state.sitemapReadAt!, cursor });
    for (const { page } of read.rows) if (!pages.has(pathKey(page)) && answered(pathKey(page))) pages.set(pathKey(page), page);
    cursor = read.cursor;
    done = read.isDone;
  }
  if (state.sitemapReadAt === null) for (const [key, row] of audited) if (row.statusCode === 200 && !pages.has(key)) pages.set(key, row.page.split(/[?#]/)[0]);
  return pages;
}

/**
 * Pages read from where the run has got to, for as long as a step has. `at` is the first page not yet asked for, `missed` how
 * many gave no answer on the way down, and `bought` how many the reader was paid for.
 */
async function readOn(ctx: ActionCtx, state: State, keys: readonly string[], addresses: ReadonlyMap<string, string[]>): Promise<{ at: number; missed: number; bought: number; stopped: "NO_KEY" | "BUSY" | null }> {
  const deadline = Date.now() + LINK_READ_STEP_MS;
  let { missed } = state;
  let bought = 0;
  for (let from = state.at; from < keys.length; from += MAP_READS_AT_ONCE) {
    if (Date.now() >= deadline) return { at: from, missed, bought, stopped: null };
    const here = keys.slice(from, from + MAP_READS_AT_ONCE);
    const held = await heldOf(ctx, here.flatMap((key) => addresses.get(key)!.map((url) => ({ key, url }))), state.month);
    const open = here.filter((key) => !held.has(key));
    const outcome = await readWebsitePages(ctx, open.map((key) => addresses.get(key)![0]!), state.month, deadline);
    const asked = open.length - outcome.left;
    bought += outcome.read + outcome.failed;
    missed += asked - outcome.read - outcome.failed;
    if (outcome.left > 0) return { at: from + here.indexOf(open[asked]!), missed, bought, stopped: outcome.stopped };
  }
  return { at: keys.length, missed, bought, stopped: null };
}

/** Which pages are read this month already, under any way of writing their addresses. */
async function heldOf(ctx: ActionCtx, every: readonly Address[], month: string): Promise<Set<string>> {
  const held = new Set<string>();
  for (let from = 0; from < every.length; from += MAP_READS_AT_ONCE) {
    const part = every.slice(from, from + MAP_READS_AT_ONCE);
    const found = new Set<string>(await ctx.runQuery(internal.topicPages.readsHeldInternal, { urls: part.map((each) => each.url), month }));
    for (const each of part) if (found.has(each.url)) held.add(each.key);
  }
  return held;
}

/** The links in each page's words, by its key. */
async function linksOf(ctx: ActionCtx, every: readonly Address[], month: string): Promise<Map<string, LinkPageIn["links"]>> {
  const links = new Map<string, LinkPageIn["links"]>();
  const keyOf = new Map(every.map((each) => [each.url, each.key]));
  for (let from = 0; from < every.length; from += MAP_READS_AT_ONCE) {
    for (const read of await ctx.runQuery(internal.topicPages.headingsAndLinksInternal, { urls: every.slice(from, from + MAP_READS_AT_ONCE).map((each) => each.url), month })) {
      const key = keyOf.get(read.url)!;
      if (!links.has(key)) links.set(key, read.links.map((link) => ({ to: pagePath(link.to), words: link.words })));
    }
  }
  return links;
}

/** Pages the audit never reached that turned out gone, or moved: off the list, and a link to one that moved counts where it lands. */
async function dropGone(ctx: ActionCtx, unseen: readonly Address[], month: string, pages: Map<string, string>, redirects: Map<string, string>): Promise<void> {
  const keyOf = new Map(unseen.map((each) => [each.url, each.key]));
  for (let from = 0; from < unseen.length; from += MAP_READS_AT_ONCE) {
    const landings: Array<{ url: string; gone: boolean; landedUrl: string }> = await ctx.runQuery(internal.sitePageLinks.landingsOf, { urls: unseen.slice(from, from + MAP_READS_AT_ONCE).map((each) => each.url), month });
    for (const landing of landings) {
      const key = keyOf.get(landing.url)!;
      const lands = pathKey(pagePath(landing.landedUrl));
      if (key === "/" || (!landing.gone && lands === key)) continue;
      pages.delete(key);
      if (!landing.gone) redirects.set(key, pagePath(landing.landedUrl));
    }
  }
}

/** The pages ready to save, in changes no bigger than one may be, each page's own record no bigger than one may be. */
function* batchesOf(reached: readonly PageReach[]) {
  let rows = [];
  let size = 0;
  for (const { score: _score, noLinks, via, from, ...row } of reached) {
    let fitted = from;
    for (let letters = 40; letters > 0 && JSON.stringify(fitted).length > LINKERS_CHARS_MOST; letters = Math.floor(letters / 2)) fitted = from.map((link) => ({ page: link.page, words: link.words.slice(0, letters) }));
    const own = { ...row, from: fitted, ...(noLinks ? { noLinks } : {}), ...(via !== null ? { via } : {}) };
    const chars = JSON.stringify(own).length;
    if (rows.length > 0 && (rows.length === LINK_ROWS_PER_WRITE || size + chars > SAVE_CHARS_MOST)) {
      yield rows;
      rows = [];
      size = 0;
    }
    rows.push(own);
    size += chars;
  }
  if (rows.length > 0) yield rows;
}

/** The address the audit opened, without what follows a "?", so a page reads the same however it was linked. */
function auditedAddress(row: Audited | undefined): string | null {
  return row && row.statusCode === 200 ? row.url.split(/[?#]/)[0]! : null;
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
}
