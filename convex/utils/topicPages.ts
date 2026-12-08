/**
 * What Insights keeps from a page it reads for a topic (topical-authority-plan-2026-12-06.md, parts 5, 6, 8 and 9),
 * worked out from Firecrawl's main-content Markdown, which leaves the menu, header and footer out. Links are counted
 * from the page's own words, never from the site audit's list alone, which drops a page's link when the menu links the
 * same two pages (6 December 2026). Ported from the canvas gather's `pagefacts.py`.
 */

export type PageFacts = {
  title: string | null;
  words: number;
  headings: { level: number; text: string }[];
  /** Links in the page's own words to another page of the same website, as full addresses, once each. */
  links: { to: string; words: string }[];
  /** Figures a reader sees: percentages and counts such as "120 apps". */
  figures: number;
  /** Whether the page's structured data names an author. */
  author: boolean;
  /** Published and changed dates, from its structured data. */
  dates: string[];
  /** The years the page says, in its own words, it was updated, reviewed or checked. */
  updated: string[];
  faq: boolean;
};

const hostOf = (url: string): string | null => {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
};

/** An address without its anchor, query or closing slash, so two ways of writing one page meet. */
export function pageKey(url: string): string {
  try {
    const parsed = new URL(url);
    const path = parsed.pathname.replace(/\/+$/, "") || "/";
    return `${parsed.hostname.replace(/^www\./, "").toLowerCase()}${path}`;
  } catch {
    return url;
  }
}

const cleanHeading = (line: string) => line.replace(/^#{1,6}\s+/, "").replace(/[#*_`]/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").trim();

export function pageFacts(markdown: string, landedUrl: string, metadataTitle: string | null, structuredData: readonly string[]): PageFacts {
  const host = hostOf(landedUrl);
  const headings = markdown.split("\n").flatMap((line) => {
    const match = /^(#{1,4})\s+\S/.exec(line);
    if (!match) return [];
    const text = cleanHeading(line);
    return text ? [{ level: match[1].length, text }] : [];
  });

  // Links in the words, not pictures, to another page on the same website.
  const links: { to: string; words: string }[] = [];
  const seen = new Set<string>();
  const self = pageKey(landedUrl);
  // Pictures out first, so a linked picture is a link with no words.
  const withoutPictures = markdown.replace(/!\[[^\]]*\]\([^)]*\)/g, "");
  for (const match of withoutPictures.matchAll(/\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
    let to: URL;
    try {
      to = new URL(match[2], landedUrl);
    } catch {
      continue;
    }
    if (to.protocol !== "http:" && to.protocol !== "https:") continue;
    if (to.hostname.replace(/^www\./, "").toLowerCase() !== host) continue;
    const key = pageKey(to.toString());
    if (key === self) continue;
    const words = match[1].replace(/[*_`]/g, "").replace(/\s+/g, " ").trim();
    const each = `${key} ${words.toLowerCase()}`;
    if (seen.has(each)) continue;
    seen.add(each);
    to.hash = "";
    links.push({ to: to.toString(), words });
  }

  // The words a reader sees: not picture or link addresses.
  const seenText = markdown.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/https?:\/\/\S+/g, "");
  const lower = seenText.toLowerCase();
  const structured = structuredData.join(" ");
  return {
    title: metadataTitle,
    words: seenText.split(/\s+/).filter(Boolean).length,
    headings,
    links,
    figures: [...lower.matchAll(/\b\d+(?:\.\d+)?%|\b\d{2,}\+?\s+(?:apps|projects|clients|years|customers|websites)\b/g)].length,
    author: /"author"/.test(structured),
    dates: [...structured.matchAll(/"date(?:Published|Modified)"\s*:\s*"([^"]+)"/g)].map((match) => match[1]).slice(0, 2),
    updated: [...new Set([...seenText.matchAll(/\b(?:updated|reviewed|checked)\b[\s\S]{0,40}?\b(20[12]\d)\b/gi)].map((match) => match[1]))].sort(),
    faq: /FAQPage/.test(structured),
  };
}

/** The pages to read for one topic: every page of the website's own that ranks for it, and each tracked website's best few. */
export function topicPagesToRead(
  rows: readonly { site: number; keyword: string; url: string | null }[],
  keywords: ReadonlySet<string>,
  trackedEach: number,
): string[] {
  const bySite = new Map<number, Map<string, number>>();
  for (const row of rows) {
    if (!row.url || !keywords.has(row.keyword)) continue;
    const counts = bySite.get(row.site) ?? new Map<string, number>();
    counts.set(row.url, (counts.get(row.url) ?? 0) + 1);
    bySite.set(row.site, counts);
  }
  const out: string[] = [];
  for (const [site, counts] of [...bySite].sort((a, b) => a[0] - b[0])) {
    const ranked = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([url]) => url);
    out.push(...(site === 0 ? ranked : ranked.slice(0, trackedEach)));
  }
  return out;
}

/** A string's size in UTF-8, as Convex counts a row's words, without making a copy of it. */
export function utf8Length(text: string): number {
  let bytes = 0;
  for (let at = 0; at < text.length; at += 1) {
    const code = text.charCodeAt(at);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    // A pair of surrogates is one character of four bytes: two units of two each.
    else if (code >= 0xd800 && code <= 0xdfff) bytes += 2;
    else bytes += 3;
  }
  return bytes;
}

/** A row's size, near enough: its JSON in UTF-8, a little over what Convex counts. */
export const rowBytes = (row: unknown): number => utf8Length(JSON.stringify(row) ?? "");

/**
 * What one saved page read holds at most, well under Convex's one megabyte a row: a page of 400,000 characters in
 * another alphabet, or with thousands of links, passed it, and the save failed the whole build (8 December 2026).
 */
export const ROW_BYTES_MOST = 800_000;
/** Each part of a page read kept, at most. Its words take what's left of `ROW_BYTES_MOST`. */
export const READ_PARTS_MOST = { headings: 300, headingChars: 200, links: 600, linkChars: 400, linkWords: 150, titleChars: 500, whyChars: 1_000, dates: 10 } as const;

type FittedRead = {
  title?: string;
  why?: string;
  headings: { level: number; text: string }[];
  links: { to: string; words: string }[];
  dates: string[];
  updated: string[];
  text: string;
  cut?: boolean;
};

/** Cut to a number of UTF-8 bytes, never in the middle of a character. */
function cutToBytes(text: string, bytes: number): string {
  if (utf8Length(text) <= bytes) return text;
  let keep = Math.min(text.length, Math.max(0, bytes));
  let cut = text.slice(0, keep);
  while (keep > 0 && utf8Length(cut) > bytes) {
    keep = Math.floor(keep * Math.max(0.5, bytes / utf8Length(cut)));
    cut = text.slice(0, keep);
  }
  // A lone half of a pair isn't kept.
  return /[\ud800-\udbff]$/.test(cut) ? cut.slice(0, -1) : cut;
}

/**
 * A page read cut to fit one row: its headings, links and dates to `READ_PARTS_MOST`, then its words to what's left of
 * `ROW_BYTES_MOST`, which `cut` says. Everything else is kept as read.
 */
export function fitPageRead<T extends FittedRead>(read: T): T & { cut?: boolean } {
  const parts = READ_PARTS_MOST;
  const fitted: T & { cut?: boolean } = {
    ...read,
    ...(read.title !== undefined ? { title: read.title.slice(0, parts.titleChars) } : {}),
    ...(read.why !== undefined ? { why: read.why.slice(0, parts.whyChars) } : {}),
    headings: read.headings.slice(0, parts.headings).map((heading) => ({ level: heading.level, text: heading.text.slice(0, parts.headingChars) })),
    links: read.links.filter((link) => link.to.length <= parts.linkChars).slice(0, parts.links).map((link) => ({ to: link.to, words: link.words.slice(0, parts.linkWords) })),
    dates: read.dates.slice(0, parts.dates),
    updated: read.updated.slice(0, parts.dates),
  };
  // Links and headings in another alphabet take three bytes a letter: halved while they'd take over half the row.
  // Measured as if cut, so the mark fits too.
  const restOf = () => rowBytes({ ...fitted, text: "", cut: true });
  let rest = restOf();
  while (rest > ROW_BYTES_MOST / 2 && (fitted.links.length > 0 || fitted.headings.length > 0)) {
    if (fitted.links.length > 0) fitted.links = fitted.links.slice(0, Math.floor(fitted.links.length / 2));
    else fitted.headings = fitted.headings.slice(0, Math.floor(fitted.headings.length / 2));
    rest = restOf();
  }
  const text = cutToBytes(read.text, ROW_BYTES_MOST - rest);
  return text.length < read.text.length ? { ...fitted, text, cut: true } : fitted;
}

/**
 * Bytes of saved rows one query reads at most before it stops and says how far it got: under Convex's 8MB a query,
 * with room for one more row of the largest kind.
 */
export const READ_BYTES_MOST = 5_000_000;

/** A running count of the bytes a query has read, which says when to stop. */
export function readBudget(most = READ_BYTES_MOST): { add: (row: unknown) => void; spent: () => boolean } {
  let used = 0;
  return {
    add: (row) => { if (row) used += rowBytes(row); },
    spent: () => used >= most,
  };
}

/**
 * The month a build sorts, as every step reads it: the build's own month, never the clock's, so a build that runs past
 * midnight at the end of a month still reads its own month's pages and Google's results.
 */
export function buildMonth(month: string): { month: string; year: string; from: string } {
  return { month, year: month.slice(0, 4), from: `${month}-01` };
}
