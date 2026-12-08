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
