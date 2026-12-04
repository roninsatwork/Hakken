import { v } from "convex/values";

// ---------------------------------------------------------------------------------------------------------------------
// What is saved

export const saleWordValidator = v.union(v.literal("SALES"), v.literal("CONVERSIONS"));
const spanValidator = v.object({ from: v.string(), to: v.string() });
const position = v.union(v.number(), v.null());

export const PAIR_KINDS = ["PARENT_CHILD", "ACROSS_SECTIONS", "SIDE_BY_SIDE", "CATEGORY_PRODUCT", "TWO_PRODUCTS", "TWO_POSTS", "POST_AND_PAGE", "OTHER"] as const;
const pairKindValidator = v.union(...PAIR_KINDS.map((kind) => v.literal(kind)));

export const pageFactsValidator = v.object({
  path: v.string(),
  name: v.string(),
  section: v.union(v.string(), v.null()),
  type: v.string(),
  clicks: v.number(),
  impressions: v.number(),
  position,
  /** Clicks in the last 3 months and the 3 months before; null where that span isn't held. */
  recent: v.union(v.number(), v.null()),
  before: v.union(v.number(), v.null()),
  visits: v.number(),
  sales: v.number(),
  worth: v.number(),
  keyword: v.union(v.string(), v.null()),
  searches: v.union(v.number(), v.null()),
  keywordPosition: position,
  /** The keywords it shares, each with its share of the keyword's impressions out of 100 and the other pages. */
  shares: v.array(v.object({ keyword: v.string(), share: v.number(), searches: v.union(v.number(), v.null()), others: v.array(v.string()) })),
  verdict: v.union(v.string(), v.null()),
});

const keywordFactsValidator = v.object({ keyword: v.string(), searches: v.union(v.number(), v.null()), position, impressions: v.number(), pages: v.array(v.string()) });

export const sectionFactsValidator = v.object({
  id: v.string(),
  name: v.string(),
  /** Its clicks out of every 100, to one place. */
  share: v.number(),
  clicks: v.number(),
  position,
  pagesShown: v.number(),
  shared: v.number(),
  reviewed: v.array(v.string()),
  keywords: v.array(keywordFactsValidator),
  mirror: v.array(v.object({ band: v.string(), keywords: v.number(), clicks: v.number() })),
  map: v.array(v.string()),
  moves: v.array(v.string()),
});

export const structureFactsValidator = v.object({
  span: spanValidator,
  recent: v.union(spanValidator, v.null()),
  before: v.union(spanValidator, v.null()),
  analytics: v.union(spanValidator, v.null()),
  saleWord: saleWordValidator,
  currency: v.union(v.string(), v.null()),
  totals: v.object({ clicks: v.number(), impressions: v.number(), pagesShown: v.number(), shared: v.number(), visits: v.number(), sales: v.number(), worth: v.number() }),
  types: v.array(v.object({ type: v.string(), pages: v.number(), clicks: v.number(), position })),
  classes: v.array(v.object({ id: v.string(), name: v.string(), pages: v.number(), clicks: v.number(), position })),
  topKeywords: v.array(keywordFactsValidator),
  /** Whether the biggest keywords are the category pages' or, for a website Hakken can tell none of, every page's. */
  topFor: v.union(v.literal("CATEGORY"), v.literal("ALL")),
  /** The section the home page would sit in: every section leaves it out, and this one says so. */
  homeSection: v.string(),
  pairs: v.array(v.object({ kind: pairKindValidator, share: v.number(), keywords: v.number(), keyword: v.string() })),
  sections: v.array(sectionFactsValidator),
  gaps: v.array(v.object({ keyword: v.string(), head: v.string(), searches: v.number(), position, pages: v.array(v.string()) })),
  blog: v.union(v.null(), v.object({
    share: v.number(), position, posts: v.number(), clicks: v.number(), best: v.array(v.string()),
    sameGround: v.array(v.object({ paths: v.array(v.string()), keywords: v.number(), impressions: v.number(), keyword: v.string() })),
    noSale: v.number(), visits: v.number(), sales: v.number(),
  })),
  filters: v.object({ pages: v.number(), clicks: v.number(), impressions: v.number(), kinds: v.array(v.object({ name: v.string(), pages: v.number() })) }),
  sells: v.object({ usual: v.union(v.number(), v.null()), pages: v.array(v.string()) }),
  pages: v.array(pageFactsValidator),
});
