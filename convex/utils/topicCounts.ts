/** The group for topics that share no group's word or pages. They have no subject in common, so it gets no What to do. */
export const OTHER_GROUP = "Other";

/** Tracked websites one website's topics are compared with, at most: the first added. The Topics screens name any left out. */
export const MOST_TRACKED = 20;

/** The tracked websites, after the company's own, with not one ranking read: they're in no figure of the build. */
export function notCheckedHosts(sites: readonly { host: string }[], rows: readonly { site: number }[]): string[] {
  const ranked = new Set(rows.map((row) => row.site));
  return sites.filter((_, at) => at > 0 && !ranked.has(at)).map((site) => site.host);
}

/** Groups given What to do each month at most, the most missed searches first: a build sorts its topics into ten to thirty. */
export const GROUPS_ADVISED = 30;

/** The What to do row for every page of the website, beside each group's: no group's key is written like it. */
export const WHOLE_WEBSITE = "*";
