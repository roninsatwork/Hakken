/**
 * The topics measured each month: a website's most searched topics in its business. Shared by the build
 * (`topicResults.ts`) and the Topics screens, which say how many get a full check.
 */
export const TOPICS_MEASURED = 10;

/** A brief someone opened, asked for this long ago and still not saved, is asked for again when it's next opened. */
export const BRIEF_ASK_FRESH_MS = 15 * 60 * 1000;

/** Tracked websites one website's topics are compared with, at most: the first added. The Topics screens name any left out. */
export const MOST_TRACKED = 20;

/** The tracked websites, after the company's own, with not one ranking read: they're in no figure of the build. */
export function notCheckedHosts(sites: readonly { host: string }[], rows: readonly { site: number }[]): string[] {
  const ranked = new Set(rows.map((row) => row.site));
  return sites.filter((_, at) => at > 0 && !ranked.has(at)).map((site) => site.host);
}

/** Groups given What to do each month at most, the most missed searches first: a build sorts its topics into ten to thirty. */
export const GROUPS_ADVISED = 30;
