"use node";

import { v } from "convex/values";
import { internalAction, type ActionCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { bookOfParts, rowsOfPart, withTokens, type PeriodRow, type ReadPeriod } from "./searchConsolePeriodReads";
import { wholeBookFromAction, type BookScope } from "./searchConsolePeriodBooks";
import { tokenPlace } from "./utils/searchConsoleTerms";
import { unpackedPart } from "./utils/searchConsolePacks";
import { NOT_SORTED_KIND, pageKindsFrom } from "./utils/pageKinds";
import { pageTypeByAddress } from "./utils/siteShapes";
import { TITLES_AT_ONCE } from "./structureReviewReads";
import { pageKey, structureFacts, structureFactsValidator, type ListRow, type PageType, type PairRow, type StructureFacts } from "./utils/structureReview";

/**
 * The site structure review's facts for one website, read from what the sections saved (Search Console's year and its
 * last 3 months against the 3 before, Google Analytics' year of landing pages, the website's Classifications, Sites'
 * judged page types and Page decisions' verdicts), a part at a time, then worked out by `structureFacts`. Null with
 * the reason when the website hasn't the saved figures a review needs.
 */
export type FactsResult = { facts: StructureFacts; host: string } | { missing: "NO_WEBSITE" | "NO_SEARCH_CONSOLE" | "NOT_BUILT" };

type ListName = "competing" | "query" | "page";
type Period = "last12Months" | "last3Months";

/** Hakken's page types the review counts on their own; the rest are Other. */
const REVIEW_TYPES = new Set<PageType>(["HOME", "CATEGORY", "PRODUCT", "ARTICLE", "SERVICE"]);
/** Judged page types read at once, as Search Console's own facts read them. */
const PAGE_VERDICT_PARTS = 40;

export async function readFacts(ctx: ActionCtx, holdId: Id<"companyWebsites">): Promise<FactsResult> {
  const target = await ctx.runQuery(internal.structureReviewReads.reviewTarget, { holdId });
  if (!target) return { missing: "NO_WEBSITE" };
  if (!target.searchConsole) return { missing: "NO_SEARCH_CONSOLE" };

  const books = new Map<string, Promise<string[]>>();
  const book = async (scope: BookScope, kind: "query" | "page") => {
    const key = `${scope.builtAt}|${kind}`;
    let held = books.get(key);
    if (!held) { held = wholeBookFromAction(ctx, scope, kind); books.set(key, held); }
    return await held;
  };
  const nameAll = async (list: ReadPeriod) => {
    if (!list.book) return;
    const [queries, pages] = await Promise.all([book(list.book, "query"), book(list.book, "page")]);
    const name = (value: string | undefined) => {
      if (value === undefined) return undefined;
      const at = tokenPlace(value);
      return at ? (at.kind === "query" ? queries : pages)[at.place] ?? "" : value;
    };
    for (const row of list.rows) {
      row.key = name(row.key) ?? row.key;
      if (row.page !== undefined) row.page = name(row.page);
      if (row.top !== undefined) row.top = name(row.top);
    }
  };
  const readList = async (list: ListName, period: Period, which: "NOW" | "BEFORE"): Promise<ReadPeriod | null> => {
    const rows: PeriodRow[] = [];
    let first: Doc<"searchConsolePeriods"> | null = null;
    for (let part = 0; ; part += 1) {
      const stored: Doc<"searchConsolePeriods"> | null = await ctx.runQuery(internal.structureReviewReads.reviewListPart, { holdId, list, period, which, part, ...(first ? { builtAt: first.builtAt } : {}) });
      if (!stored) break;
      first ??= stored;
      rowsOfPart(unpackedPart(withTokens(stored)), rows);
    }
    if (!first) return null;
    const result: ReadPeriod = { from: first.from, to: first.to, builtAt: first.builtAt, shown: first.shown ?? null, rows, book: bookOfParts([first]) };
    await nameAll(result);
    return result;
  };

  const pages = await readList("page", "last12Months", "NOW");
  const keywords = await readList("query", "last12Months", "NOW");
  if (!pages || !keywords) return { missing: "NOT_BUILT" };
  const competing = await readList("competing", "last12Months", "NOW");
  const recent = await readList("page", "last3Months", "NOW");
  const before = recent ? await readList("page", "last3Months", "BEFORE") : null;

  // A year of landing pages from Google Analytics, a part at a time.
  const landing: Array<{ path: string; visits: number; sales: number; worth: number }> = [];
  let analytics: { from: string; to: string } | null = null;
  if (target.analytics) {
    for (let part = 0; ; part += 1) {
      const held = await ctx.runQuery(internal.structureReviewReads.reviewLandingPart, { holdId, part });
      if (!held) break;
      analytics = { from: held.from, to: held.to };
      landing.push(...held.rows);
      if (part + 1 >= held.parts) break;
    }
  }

  // The website's Classifications, read once and asked about every page here.
  const setup = await ctx.runQuery(internal.pageKinds.pageKindSetupOf, { holdId });
  const kinds = setup ? pageKindsFrom(setup) : null;
  const kindOf = (path: string) => {
    if (!kinds) return null;
    const id = kinds.kindOf(path);
    return id === NOT_SORTED_KIND ? null : { id, name: kinds.nameOf(id) ?? "" };
  };

  // Sites' judged page types, read a part at a time; the link's own folders, then the Classification's type, for the rest.
  const judged = new Map<string, string>();
  for (let cursor: string | null = null, reads = 0; reads < PAGE_VERDICT_PARTS; reads += 1) {
    const part: { rows: Array<{ page: string; pageType: string | null }>; continueCursor: string; isDone: boolean } =
      await ctx.runQuery(internal.searchConsoleFacts.pageFactsPart, { websiteId: target.websiteId, place: 0, of: "types", cursor });
    for (const row of part.rows) if (row.pageType) judged.set(pageKey(row.page), row.pageType);
    if (part.isDone) break;
    cursor = part.continueCursor;
  }
  const typeOf = (path: string): PageType => {
    const bare = path.split("?")[0];
    const named = judged.get(bare) ?? pageTypeByAddress(bare);
    if (named && REVIEW_TYPES.has(named as PageType)) return named as PageType;
    if (named && named !== "UNJUDGED") return "OTHER";
    const kind = kinds?.typeOf(kinds.kindOf(bare));
    if (kind === "INFORMATIONAL") return "ARTICLE";
    if (kind === "PRODUCT") return "PRODUCT";
    if (kind === "SERVICE") return "SERVICE";
    return "OTHER";
  };

  // Page decisions' verdicts, where the weekly run has given them.
  const verdicts = new Map<string, string>();
  for (let part = 0; ; part += 1) {
    const held = await ctx.runQuery(internal.structureReviewReads.reviewVerdicts, { holdId, part });
    if (!held) break;
    for (const entry of held) verdicts.set(pageKey(entry.path), entry.verdict);
  }

  const asRows = (list: ReadPeriod | null): ListRow[] => (list?.rows ?? []).map((row) => ({
    key: row.key, clicks: row.clicks, impressions: row.impressions, positionSum: row.positionSum,
    ...(row.top !== undefined ? { top: row.top } : {}), ...(row.volume !== undefined ? { volume: row.volume } : {}), ...(row.brand ? { brand: true } : {}),
  }));
  const pairs: PairRow[] = (competing?.rows ?? []).map((row) => ({ keyword: row.key, page: row.page ?? "", clicks: row.clicks, impressions: row.impressions }));

  // Every page's title would be thousands of reads: the facts are worked out first, then only the pages named get titles.
  const titles = new Map<string, string | null>();
  const input = {
    span: { from: pages.from, to: pages.to },
    recent: recent ? { from: recent.from, to: recent.to } : null,
    before: before ? { from: before.from, to: before.to } : null,
    analytics,
    saleWord: target.saleWord,
    currency: target.currency,
    pages: asRows(pages), recentPages: asRows(recent), beforePages: asRows(before), keywords: asRows(keywords), pairs, landing,
    kindOf, typeOf, titleOf: (path: string) => titles.get(path) ?? null, verdictOf: (path: string) => verdicts.get(path) ?? null,
  };
  const first = structureFacts(input);
  const named = first.pages.map((page) => page.path);
  for (let at = 0; at < named.length; at += TITLES_AT_ONCE) {
    const found = await ctx.runQuery(internal.structureReviewReads.reviewTitles, { holdId, paths: named.slice(at, at + TITLES_AT_ONCE) });
    for (const entry of found) titles.set(entry.path, entry.title);
  }
  return { facts: structureFacts(input), host: target.host };
}

/** The facts on their own, for a check against a real website on the dev deployment (`npx convex run`) and the tests. */
export const factsOf = internalAction({
  args: { holdId: v.id("companyWebsites") },
  returns: v.union(
    v.object({ facts: structureFactsValidator, host: v.string() }),
    v.object({ missing: v.union(v.literal("NO_WEBSITE"), v.literal("NO_SEARCH_CONSOLE"), v.literal("NOT_BUILT")) }),
  ),
  handler: async (ctx, args): Promise<FactsResult> => await readFacts(ctx, args.holdId),
});
