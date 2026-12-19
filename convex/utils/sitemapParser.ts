/**
 * A sitemap file read a piece at a time (docs/plans/active/sitemap-and-freshness-plan-2026-12-18.md, step 4).
 *
 * A sitemap file may be 50 MB, and held whole beside its text it was several times that in a step with 512 MB. So the
 * text is pushed in as it arrives and each page taken from it is let go at once: what's held is the entry being read.
 * The reading says when it has enough (`take` answers false), and the rest is never fetched.
 *
 * Read with patterns rather than an XML library: the format is a handful of elements, and a file cut short still gives
 * every entry it holds whole. Pure: nothing here fetches.
 */

export type SitemapEntry = { loc: string; lastmod?: string };

export type ParsedSitemap =
  | { kind: "index"; locs: string[] }
  | { kind: "urlset"; entries: SitemapEntry[] }
  | { kind: "other" };

/** Takes a page as it's read, and answers whether to go on reading the file. */
export type TakeEntry = (entry: SitemapEntry) => boolean;

/**
 * Characters read without meeting a sitemap's own element, or a whole entry of one, before a file is given up as not a
 * sitemap: a page of HTML, most often. One entry, with every language and image it may name, is far shorter.
 */
const MOST_UNREAD_CHARACTERS = 2 * 1024 * 1024;

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'" };

/** Text inside an XML element: its CDATA unwrapped and its entities read. */
export function decodeXml(text: string): string {
  const unwrapped = text.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
  return unwrapped.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, name: string) => {
    if (name[0] === "#") {
      const code = name[1] === "x" || name[1] === "X" ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    }
    return ENTITIES[name.toLowerCase()] ?? whole;
  }).trim();
}

/** Namespaces whose `loc` is not the page's own: an image's, a video's, a news item's. */
const OTHER_LOCS = new Set(["image", "video", "news", "xhtml"]);

/** The first `loc` of a block that is the entry's own, not an image's or a video's. */
function ownLoc(block: string): string | null {
  for (const match of block.matchAll(/<(?:([\w-]+):)?loc\b[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?loc\s*>/gi)) {
    if (match[1] && OTHER_LOCS.has(match[1].toLowerCase())) continue;
    const loc = decodeXml(match[2]);
    if (loc) return loc;
  }
  return null;
}

function ownLastmod(block: string): string | undefined {
  const match = /<(?:[\w-]+:)?lastmod\b[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?lastmod\s*>/i.exec(block);
  const value = match ? decodeXml(match[1]) : "";
  return value ? value.slice(0, 40) : undefined;
}

const INDEX_ELEMENT = /<(?:[\w-]+:)?sitemapindex\b/i;
const PAGES_ELEMENT = /<(?:[\w-]+:)?urlset\b/i;
const INDEX_ENTRY = /<(?:[\w-]+:)?sitemap\b[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?sitemap\s*>/gi;
const PAGE_ENTRY = /<(?:[\w-]+:)?url\b[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?url\s*>/gi;
const ADDRESS_LINE = /^https?:\/\/\S+$/i;

/**
 * One sitemap file, pushed in as it arrives: an index of other sitemaps, a list of pages (XML, or the plain-text form of
 * one address a line), or something else. `push` answers false once there's nothing more to read for; `finish` says what
 * the file was. With `take` each page is handed on as it's read and not kept, so `finish`'s entries are empty.
 */
export class SitemapParser {
  private held = "";
  private kind: "index" | "urlset" | "text" | "other" | null = null;
  private readonly locs: string[] = [];
  private readonly entries: SitemapEntry[] = [];
  private stopped = false;

  constructor(private readonly take?: TakeEntry) {}

  push(text: string): boolean {
    if (this.stopped) return false;
    this.held += text;
    this.read(false);
    if (!this.stopped && this.held.length > MOST_UNREAD_CHARACTERS) {
      // No entry ends in two million characters: not a sitemap, or one broken from here on.
      if (this.kind === null || this.kind === "text") this.kind = "other";
      this.stopped = true;
    }
    if (this.stopped) this.held = "";
    return !this.stopped;
  }

  finish(): ParsedSitemap {
    if (!this.stopped) this.read(true);
    if (this.kind === "index") return { kind: "index", locs: this.locs };
    if (this.kind === "urlset") return { kind: "urlset", entries: this.entries };
    if (this.kind === "text" && this.entries.length > 0) {
      if (!this.take) return { kind: "urlset", entries: this.entries };
      for (const entry of this.entries) if (!this.take(entry)) break;
      return { kind: "urlset", entries: [] };
    }
    return { kind: "other" };
  }

  private read(last: boolean): void {
    if (this.kind === null || this.kind === "index" || this.kind === "urlset") this.dropComments(last);
    if (this.kind === null) this.settleKind(last);
    if (this.kind === "index") this.eachEntry(INDEX_ENTRY, (block) => {
      const loc = ownLoc(block);
      if (loc) this.locs.push(loc);
      return true;
    });
    else if (this.kind === "urlset") this.eachEntry(PAGE_ENTRY, (block) => {
      const loc = ownLoc(block);
      if (!loc) return true;
      const lastmod = ownLastmod(block);
      const entry = lastmod ? { loc, lastmod } : { loc };
      if (this.take) return this.take(entry);
      this.entries.push(entry);
      return true;
    });
    else if (this.kind === "text") this.readLines(last);
  }

  /** The end of what may be read now: an unfinished comment, and all after it, waits for the rest of it. */
  private readable = 0;

  private dropComments(last: boolean): void {
    for (let from = 0; ;) {
      const open = this.held.indexOf("<!--", from);
      if (open < 0) {
        this.readable = this.held.length;
        return;
      }
      const close = this.held.indexOf("-->", open + 4);
      if (close < 0) {
        // Never closed: the rest is as it stands, as a file cut short is read.
        this.readable = last ? this.held.length : open;
        return;
      }
      this.held = this.held.slice(0, open) + this.held.slice(close + 3);
      from = open;
    }
  }

  private settleKind(last: boolean): void {
    const body = this.held.slice(0, this.readable);
    const index = INDEX_ELEMENT.exec(body);
    const pages = PAGES_ELEMENT.exec(body);
    if (index && (!pages || index.index < pages.index)) this.kind = "index";
    else if (pages) this.kind = "urlset";
    else if (!body.includes("<") && (last || body.includes("\n"))) this.kind = body.trim() ? "text" : null;
    if (this.kind === null && last) this.kind = "other";
  }

  /** Each whole entry read and let go; the last, unfinished one is kept for the next piece. */
  private eachEntry(pattern: RegExp, read: (block: string) => boolean): void {
    pattern.lastIndex = 0;
    const body = this.readable >= this.held.length ? this.held : this.held.slice(0, this.readable);
    let done = 0;
    for (let match = pattern.exec(body); match; match = pattern.exec(body)) {
      done = pattern.lastIndex;
      if (!read(match[1])) {
        this.stopped = true;
        return;
      }
    }
    if (done > 0) this.held = this.held.slice(done);
  }

  /** The plain-text form: one address a line, and nothing else. A line that isn't an address makes it something else. */
  private readLines(last: boolean): void {
    const lines = this.held.split(/\r?\n/);
    this.held = last ? "" : lines.pop() ?? "";
    for (const raw of lines) {
      const line = raw.trim();
      if (!line) continue;
      if (!ADDRESS_LINE.test(line)) {
        this.kind = "other";
        this.stopped = true;
        return;
      }
      this.entries.push({ loc: line });
    }
  }
}

/** A sitemap file's whole text read at once. */
export function parseSitemap(text: string): ParsedSitemap {
  const parser = new SitemapParser();
  parser.push(text);
  return parser.finish();
}
