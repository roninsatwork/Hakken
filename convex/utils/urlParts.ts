/**
 * The parts of a page's address the Visibility screens compare: its website
 * (lowercase, without "www.") and its path. Shared by Brand radar, Your
 * assets and the detail screens, which each held a copy.
 */

/** A page's website, lowercase and without "www."; the address itself when it is not one. */
export function hostOfUrl(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return url.toLowerCase();
  }
}

/** A page's path, "/" for a website's front page; the address itself when it is not one. */
export function pathOfUrl(url: string): string {
  try {
    return new URL(url).pathname || "/";
  } catch {
    return url;
  }
}

/**
 * A page's address as every screen writes it (Anthony, 16 December 2026, on Search Console's Pages beside Insights'
 * Pages: "all screens in the app to this standard"): its path on the website's own host, the host too on any other,
 * and the section it links to, which Google counts as a page of its own, so "…/#types-and-uses" does not read as a
 * second copy of its page (2026-10-04). Without a host, the path alone; with an empty one, the host always. A page's
 * title is said only on hover.
 */
export function pageAddress(url: string, host?: string): string {
  const bare = (text: string) => text.toLowerCase().replace(/^www\./, "");
  // A website given as a whole address or a Search Console property ("https://www.x/", "sc-domain:x") is its host.
  const own = host === undefined || host === "" ? host : bare(host.replace(/^sc-domain:/, "").replace(/^[a-z]+:\/\//i, "").split(/[/?#]/)[0]);
  // Letters a browser shows as letters: "/café/" rather than "/caf%C3%A9/"; an address that won't read back stays as it is.
  const readable = (text: string, decode: (text: string) => string) => {
    try {
      return decode(text);
    } catch {
      return text;
    }
  };
  // A path alone is already the address on its own website.
  if (url.startsWith("/")) return readable(url, decodeURI);
  try {
    // An address written without its "https://" ("example.co.uk/ai-agency/") is read as one.
    const parsed = new URL(/^[a-z][a-z0-9+.-]*:/i.test(url) ? url : `https://${url}`);
    const path = `${readable(parsed.pathname || "/", decodeURI)}${parsed.search}${readable(parsed.hash, decodeURIComponent)}`;
    return own === undefined || bare(parsed.hostname) === own ? path : `${bare(parsed.hostname)}${path}`;
  } catch {
    return url;
  }
}

/** Letters a page's address keeps as a chart's line name (`shortAddress`): "i dont like long axis lables" (17 November 2026). */
export const SHORT_ADDRESS = 28;

/** A page's address for a chart's key, cut to about 28 letters with "…"; the whole of it in the hover and the table. */
export function shortAddress(url: string, host?: string): string {
  const address = pageAddress(url, host);
  // Cut by letters, never inside one (an emoji or a letter kept as "%C3%A9").
  const letters = [...address];
  if (letters.length <= SHORT_ADDRESS) return address;
  return `${letters.slice(0, SHORT_ADDRESS).join("").replace(/%[0-9A-F]{0,2}$/i, "").replace(/[/\s,.;:?!-]+$/, "")}…`;
}

/** Whether a website is this one or one of its subdomains. */
export function isOnHost(host: string, own: string): boolean {
  return host === own || host.endsWith(`.${own}`);
}

/** Whether a page is on this website or one of its subdomains. */
export function urlIsOnHost(url: string, own: string): boolean {
  return isOnHost(hostOfUrl(url), own);
}

/** A page's identity across answers: its website and path, without "www.", its query or its fragment. */
export function pageKeyOfUrl(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.hostname.replace(/^www\./, "").toLowerCase()}${parsed.pathname}`;
  } catch {
    return url.replace(/^https?:\/\/(www\.)?/, "").split(/[?#]/)[0];
  }
}
