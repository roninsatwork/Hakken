import { normalisePage } from "./pageClassification";
import { decodeXml, parseSitemap, type ParsedSitemap, type TakeEntry } from "./sitemapParser";

export { parseSitemap, type ParsedSitemap, type TakeEntry } from "./sitemapParser";

/**
 * Reading a website's sitemap (docs/plans/active/page-groups-plan.md, "the
 * sitemap is read at each collection"): the website's own list of its pages,
 * set against what was crawled, shown by Google and ranking on Your pages.
 *
 * Nothing here fetches. The reading is handed a `fetchText` that does
 * (`sitemapFetch.ts`, in the Node runtime, through the platform's guard
 * against private and internal addresses), so the rules — where to look,
 * which addresses may be read, how deep to follow, where to stop — are plain
 * code a test can drive with a faked web.
 *
 * - **Where it is found.** The address a person gave in Settings first, when
 *   there is one (sitemap-and-freshness-plan-2026-12-18.md, step 1). Then
 *   robots.txt's `Sitemap:` lines. With none there, the usual addresses in
 *   turn: `/sitemap_index.xml`, `/sitemap.xml`, `/wp-sitemap.xml`.
 * - **What may be read.** Only the website's own host and its www or bare
 *   twin, over https: a robots.txt pointing at a file on another website is
 *   noted, never fetched. An http address on the website itself is read over
 *   https.
 * - **How deep.** A sitemap index is followed to the files it lists, and an
 *   index listed in an index once more — two levels — and no further.
 * - **Where it stops.** At the `sitemapPagesRead` limit, saying so (`cut`);
 *   at `MAX_FILES_READ` files; and when `READING_BUDGET_MS` has passed.
 *
 * Problems are kept as codes (`SitemapProblem`), so the screens say them in
 * the reader's language.
 */

/** The usual addresses tried, in this order, when robots.txt names no sitemap. */
export const USUAL_SITEMAP_PATHS = ["/sitemap_index.xml", "/sitemap.xml", "/wp-sitemap.xml"] as const;

/** Indexes followed below the first file: an index, an index it lists, then only page files. */
export const MAX_INDEX_DEPTH = 2;

/** Files fetched in one reading at most, robots.txt and the usual addresses tried aside. */
export const MAX_FILES_READ = 100;

/** How long one reading may run, well inside an action's ten minutes: what is left is noted, not read. */
export const READING_BUDGET_MS = 5 * 60 * 1000;

/** Files and problems kept on the reading at most, so its record stays small however long an index is. */
export const MAX_FILES_LISTED = 200;

/**
 * Why a file was not read, or why nothing was, as a code the screens put into
 * words: `MISSING:404`, `ANSWERED:500` (another answer), `TIMEOUT`,
 * `TOO_LARGE`, `REFUSED` (an address the platform will not reach),
 * `OTHER_WEBSITE`, `NOT_A_SITEMAP`, `TOO_DEEP`, `UNREAD` (the reading ran out
 * of time or files before it), `FAILED` (the connection broke); and for the
 * reading as a whole, `NONE_FOUND` or `UNREACHABLE`.
 */
export type SitemapProblem = string;

/**
 * What fetching one address brought back: its text, or what a sitemap file read as it arrived was (`parsed`, its pages
 * handed to `take` already), or why not. `missing` is a plain "not here" (404 or 410).
 */
export type FetchedText =
  | { ok: true; url: string; text: string }
  | { ok: true; url: string; parsed: ParsedSitemap }
  | { ok: false; problem: SitemapProblem; missing: boolean };

/**
 * Fetch one address, for robots.txt or a sitemap file (which may arrive gzipped). A sitemap file's pages may be handed
 * to `take` as they arrive, so a big one is never held whole, nor read past the pages wanted.
 */
export type FetchText = (url: string, purpose: "robots" | "sitemap", take?: TakeEntry) => Promise<FetchedText>;

export type SitemapFile = { url: string; pages: number; problem?: SitemapProblem };
export type SitemapPage = { page: string; file: string; lastmod?: string };

export type SitemapReading = {
  source: "GIVEN" | "ROBOTS" | "USUAL_ADDRESS" | "NONE";
  /** The sitemap's own address: the first one read, before any files it lists. None when none was. */
  address?: string;
  /** The page files read, with their pages, and every file that could not be. Indexes read fine are not listed. */
  files: SitemapFile[];
  /** Every page once, in the order read, each with the file that first listed it. */
  pages: SitemapPage[];
  cut: boolean;
  /** For a reading that found nothing: `NONE_FOUND`, or `UNREACHABLE` when nothing answered at all. */
  problem?: SitemapProblem;
  /** For one that reached nothing: what the website answered first, such as `ANSWERED:403` or `TIMEOUT`. */
  why?: SitemapProblem;
};

/** Whether a file wasn't read because the website didn't answer for it, rather than for what it is. */
const notAnswered = (problem: SitemapProblem) => problem === "TIMEOUT" || problem === "FAILED" || problem.startsWith("ANSWERED:");

/** A website's own hosts: itself and its www or bare twin. Hosts are kept without `www.` (`websiteIdentity.ts`). */
export function siteHosts(host: string): string[] {
  const bare = host.toLowerCase().replace(/^www\./, "");
  return [bare, `www.${bare}`];
}

/** Whether an address is on the website — a path, or a full address on one of its hosts — over http or https. */
export function onWebsite(address: string, host: string): boolean {
  const text = address.trim();
  if (text.startsWith("/") && !text.startsWith("//")) return true;
  try {
    const parsed = new URL(text.startsWith("//") ? `https:${text}` : text);
    return (parsed.protocol === "https:" || parsed.protocol === "http:") && siteHosts(host).includes(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

/**
 * The https address a listed sitemap is read from, or null when it may not
 * be read: on another website, or not a web address at all. A path is the
 * website's own; an http address on the website is read over https.
 */
export function sitemapAddress(address: string, host: string): string | null {
  const text = decodeXml(address.trim());
  if (!text) return null;
  try {
    const parsed = new URL(text, `https://${siteHosts(host)[0]}/`);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    if (!siteHosts(host).includes(parsed.hostname.toLowerCase())) return null;
    parsed.protocol = "https:";
    parsed.port = "";
    parsed.hash = "";
    return parsed.toString();
  } catch {
    return null;
  }
}

/** The sitemaps robots.txt names, in its order: every `Sitemap:` line, whatever its case. */
export function robotsSitemaps(text: string): string[] {
  const found: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*sitemap\s*:\s*(\S+)/i.exec(line.split("#")[0] ?? "");
    if (match && !found.includes(match[1])) found.push(match[1]);
  }
  return found;
}

/** A file's own name as a person reads it — `post-sitemap.xml`, `sitemap.xml?page=2` — from its address. */
export function fileNameOf(url: string): string {
  try {
    const parsed = new URL(url);
    const name = decodeURIComponent(parsed.pathname.split("/").filter(Boolean).at(-1) ?? "") || parsed.hostname;
    return `${name}${parsed.search}`;
  } catch {
    return url;
  }
}

/** A file waiting to be read; one found by trying an address has been read already (`read`), its pages kept. */
type Queued = { url: string; depth: number; read?: { parsed: ParsedSitemap; kept: number } };

/**
 * Read a website's sitemap, up to `limit` pages: find it, follow its indexes,
 * read its page files, and keep each page once. `given` is the address a
 * person gave for it, tried before anywhere else.
 */
export async function readSitemap(options: {
  host: string;
  limit: number;
  fetchText: FetchText;
  given?: string | null;
  now?: () => number;
  budgetMs?: number;
  maxFiles?: number;
}): Promise<SitemapReading> {
  const { host, fetchText } = options;
  const limit = Math.max(1, Math.floor(options.limit));
  const now = options.now ?? Date.now;
  const started = now();
  const budget = options.budgetMs ?? READING_BUDGET_MS;
  const maxFiles = options.maxFiles ?? MAX_FILES_READ;
  const files: SitemapFile[] = [];
  const pages: SitemapPage[] = [];
  const seen = new Set<string>();
  const queued = new Set<string>();
  const queue: Queued[] = [];
  let answered = false;
  let cut = false;
  let address: string | undefined;
  let why: SitemapProblem | undefined;

  const note = (file: SitemapFile) => {
    if (files.length < MAX_FILES_LISTED) files.push(file);
  };
  const enqueue = (listed: string, depth: number) => {
    const url = sitemapAddress(listed, host);
    if (!url) {
      note({ url: listed.trim(), pages: 0, problem: "OTHER_WEBSITE" });
      return;
    }
    if (queued.has(url)) return;
    queued.add(url);
    queue.push({ url, depth });
  };
  /** One file fetched, its pages kept as they arrive: what it was and how many, or why not. */
  const readFile = async (url: string): Promise<{ ok: true; parsed: ParsedSitemap; kept: number } | { ok: false; problem: SitemapProblem; missing: boolean; kept: number }> => {
    const file = fileNameOf(url);
    let kept = 0;
    const take: TakeEntry = (entry) => {
      if (!onWebsite(entry.loc, host)) return true;
      const page = normalisePage(entry.loc);
      if (seen.has(page)) return true;
      if (pages.length >= limit) {
        cut = true;
        return false;
      }
      seen.add(page);
      pages.push(entry.lastmod ? { page, file, lastmod: entry.lastmod } : { page, file });
      kept += 1;
      return true;
    };
    const got = await fetchText(url, "sitemap", take);
    if (!got.ok) {
      if (!got.missing) why ??= got.problem;
      return { ...got, kept };
    }
    answered = true;
    if ("parsed" in got) return { ok: true, parsed: got.parsed, kept };
    const parsed = parseSitemap(got.text);
    if (parsed.kind === "urlset") for (const entry of parsed.entries) if (!take(entry)) break;
    return { ok: true, parsed, kept };
  };
  /** An address tried for the sitemap: queued, read already, when there's one there. */
  const tried = async (url: string): Promise<"FOUND" | SitemapProblem> => {
    const got = await readFile(url);
    if (!got.ok) {
      if (got.missing) answered = true;
      return got.problem;
    }
    if (got.parsed.kind === "other") return "NOT_A_SITEMAP";
    queued.add(url);
    queue.push({ url, depth: 0, read: got });
    return "FOUND";
  };

  let source: SitemapReading["source"] = "GIVEN";
  const given = options.given ? sitemapAddress(options.given, host) : null;
  if (given) {
    const found = await tried(given);
    if (found !== "FOUND") note({ url: given, pages: 0, problem: found });
  }
  if (queue.length === 0) {
    source = "ROBOTS";
    const robots = await fetchText(`https://${siteHosts(host)[0]}/robots.txt`, "robots");
    if (robots.ok || robots.missing) answered = true;
    else why ??= robots.problem;
    for (const listed of robots.ok && "text" in robots ? robotsSitemaps(robots.text) : []) enqueue(listed, 0);
  }
  if (queue.length === 0) {
    source = "USUAL_ADDRESS";
    for (const path of USUAL_SITEMAP_PATHS) if ((await tried(`https://${siteHosts(host)[0]}${path}`)) === "FOUND") break;
    if (queue.length === 0) return { source: "NONE", files, pages: [], cut: false, ...(answered ? { problem: "NONE_FOUND" } : { problem: "UNREACHABLE", ...(why ? { why } : {}) }) };
  }

  let read = 0;
  while (queue.length > 0) {
    if (pages.length >= limit && !queue[0].read) {
      cut = true;
      break;
    }
    if (read >= maxFiles || now() - started > budget) {
      // What is left is noted once, not file by file: an index can list thousands.
      note({ url: queue[0].url, pages: 0, problem: `UNREAD:${queue.length}` });
      break;
    }
    const next = queue.shift()!;
    read += 1;
    const got = next.read ? { ok: true as const, ...next.read } : await readFile(next.url);
    if (!got.ok) {
      note({ url: next.url, pages: got.kept, problem: got.problem });
      continue;
    }
    if (got.parsed.kind === "other") {
      note({ url: next.url, pages: 0, problem: "NOT_A_SITEMAP" });
      continue;
    }
    address ??= next.url;
    if (got.parsed.kind === "index") {
      if (next.depth >= MAX_INDEX_DEPTH) {
        note({ url: next.url, pages: 0, problem: "TOO_DEEP" });
        continue;
      }
      for (const loc of got.parsed.locs) enqueue(loc, next.depth + 1);
      continue;
    }
    note({ url: next.url, pages: got.kept });
    if (cut) break;
  }
  // Its addresses are known, and the website answered for none of them: not a sitemap with no pages, one not reached.
  if (pages.length === 0 && files.length > 0 && files.every((file) => file.problem !== undefined && notAnswered(file.problem))) {
    return { source: "NONE", ...(address ? { address } : {}), files, pages: [], cut: false, problem: "UNREACHABLE", ...(why ? { why } : {}) };
  }
  return { source, ...(address ? { address } : {}), files, pages, cut };
}
