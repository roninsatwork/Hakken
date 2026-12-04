import { v } from "convex/values";

/**
 * The weekly checks on a website's money pages (docs/plans/active/
 * insights-analyst-plan.md §4.4, phase 8, drawn as the VisAudit and
 * ScIndexing boards): whether Google has indexed each page and when it last
 * read it (Search Console's URL inspection), how fast it is for real
 * visitors (Google's Chrome figures, through PageSpeed Insights), and the
 * structured data it carries (read from the page itself). Pure parts here:
 * reading Google's answers and a page's markup.
 */

export const indexedValidator = v.object({
  /** PASS indexed; NEUTRAL excluded; FAIL a problem; as Google says. */
  verdict: v.string(),
  /** Google's own words for where the page stands ("Submitted and indexed"). */
  coverage: v.union(v.string(), v.null()),
  /** When Google last read the page, as a day. */
  lastRead: v.union(v.string(), v.null()),
  /** Google could fetch it ("SUCCESSFUL") or why not. */
  fetch: v.union(v.string(), v.null()),
  /** Google chose another page as the one to show. */
  otherCanonical: v.boolean(),
});

export const speedValidator = v.object({
  /** The 75th visit's figures: time to show the main content, to respond to a tap, and how much the layout shifts. */
  lcpMs: v.union(v.number(), v.null()),
  inpMs: v.union(v.number(), v.null()),
  cls: v.union(v.number(), v.null()),
  /** Google's own call over the three: FAST, AVERAGE or SLOW. */
  category: v.union(v.string(), v.null()),
  /** The page's own figures, or the whole website's where the page has too few visits. */
  scope: v.union(v.literal("PAGE"), v.literal("WEBSITE")),
});

/** How the checks name themselves to a website: a plain checker, never the platform's name. */
export const PAGE_READER_AGENT = "Mozilla/5.0 (compatible; WebsiteCheck/1.0)";

export const pageFactsValidator = v.object({
  title: v.union(v.string(), v.null()),
  headline: v.union(v.string(), v.null()),
  words: v.number(),
  /** A price or "from £…" anywhere on the page. */
  price: v.boolean(),
  /** Case studies, testimonials, client names or review stars on the page. */
  proof: v.boolean(),
  /** A form on the page itself. */
  form: v.boolean(),
  /** How far down the words the first way to enquire comes, as a share of them (0 at the top); null when none. */
  firstAsk: v.union(v.number(), v.null()),
  /** Its opening words after the headline, for the Conversion specialist to judge: replaced each week, never shown. */
  opening: v.string(),
});
