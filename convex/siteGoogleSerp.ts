/**
 * How a domain on Google's results page is matched to a website, for a search's own page (`siteRecords.ts`).
 *
 * This file held the reads of Visibility's Google results pages: who ranks above the site, which features each page
 * shows and what people also ask. They left with the section on 30 November 2026
 * (docs/plans/active/google-results-removal-2026-11-30.md; Anthony: "Delete the whole section. We don't need it"). A
 * search's own page still reads its results page whole.
 */

/** The domain as a site is known: lower case, without `www.`. */
export function bare(domain: string): string {
  return domain.toLowerCase().replace(/^www\./, "");
}

/** Whether a domain on the page is this host or one of its subdomains. */
export function isHost(domain: string, host: string): boolean {
  const name = bare(domain);
  return name === host || name.endsWith(`.${host}`);
}
