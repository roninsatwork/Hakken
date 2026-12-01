/**
 * What Backlinks' lists and records hand the eye (visibility-16-eyes, 22 November 2026): Linking websites, a linking
 * website's own screen, Broken backlinks, All backlinks and an anchor's own screen. Built here once, so each screen, a chat
 * app's question (`chatAppEyes/visibility.ts`) and the every-period test (`convex/utils/sees/visibilityRestPeriods.test.ts`)
 * hand the rules (`own/visibilityLinkLists.ts`) the same figures.
 *
 * A list reaches the eye as its first page, so the counts over the whole list come from the query's own box
 * (`seen.says`): the very counts the screen's What Hakken sees box says, which the eye otherwise drops as plumbing. Link
 * counts are `backlinks` and a record's figures are never under `website` or `links`, both of which the eye drops
 * (`pageData.ts`, `agentTools.ts`): until this, a linking website's screen handed the eye nothing at all.
 */

type Said = { code: string; a?: number; b?: number; c?: number; text?: string };
type Box = { says?: ReadonlyArray<Said> } | null | undefined;
type Totals = { backlinks?: number | null; referringDomains?: number | null; anchors?: number | null } | null | undefined;
type LinkRow = {
  anchor?: string | null; dofollow?: boolean; domainFrom: string; domainRank?: number | null; firstSeen?: string | null; lastSeen?: string | null;
  pageTo?: string | null; status?: string | null; statusCode?: number | null; isBroken?: boolean;
};

const said = (box: Box, code: string) => box?.says?.find((one) => one.code === code);

/** Each name counted, the most first: the pages a website's links point at, the words they use. */
function counted(values: ReadonlyArray<string | null | undefined>, most = 5): Array<{ name: string; backlinks: number }> {
  const counts = new Map<string, number>();
  for (const value of values) if (value) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts.entries()].map(([name, backlinks]) => ({ name, backlinks })).sort((left, right) => right.backlinks - left.backlinks).slice(0, most);
}

/**
 * The links a record lists, summed: how many are followed, lost and broken, and what they point at. Where on a page a link
 * sits (`location`: "nav", "footer") stays out, as the app has no words for it yet and a code is never a finding's name.
 */
function heldOf(links: readonly LinkRow[], noAnchor: string) {
  return {
    listed: links.length,
    followed: links.filter((row) => row.dofollow === true).length,
    lost: links.filter((row) => row.status === "LOST").length,
    broken: links.filter((row) => row.isBroken === true).length,
    pages: counted(links.map((row) => row.pageTo)),
    anchors: counted(links.map((row) => (row.anchor === undefined ? null : row.anchor || noAnchor))),
    websites: counted(links.map((row) => row.domainFrom)),
  };
}

/**
 * Backlinks › Linking websites: the websites linking now of every one seen, those that stopped, and the page of websites
 * on screen with their links, strength and spam score, beside every link counted.
 */
export function linkingWebsitesSees(
  page: { rows: ReadonlyArray<{ domain: string; backlinks: number; rank?: number | null; spamScore?: number | null; status?: string | null; nofollowPages?: number | null }>; total: number; seen?: Box } | null | undefined,
  totals: Totals,
  names: { linkingNow: string; stoppedLinking: string; referringDomainsYear?: string; domainRankYear?: string; lostYear?: string; newYear?: string },
  /**
   * The two charts' last 12 months (backlinks-charts-plan-2026-12-01.md): referring domains, backlinks and domain rank a
   * month, and the websites first seen and lost in each. Under `chart`, a day a row, as Top pages hands its chart.
   */
  year?: { series: ReadonlyArray<{ day: string; referringDomains?: number | null; backlinks?: number | null; domainRank?: number | null }>; months: ReadonlyArray<{ month: string; gained: number; lost: number }> },
) {
  if (!page) return undefined;
  const linking = said(page.seen, "domains");
  const stopped = said(page.seen, "lost");
  const fresh = said(page.seen, "new");
  return {
    linking: {
      now: linking?.a ?? null,
      ever: linking?.b ?? page.total,
      stopped: stopped?.a ?? 0,
      ...(stopped?.text ? { strongestStopped: stopped.text } : {}),
      fresh: fresh?.a ?? 0,
      backlinks: totals?.backlinks ?? null,
      referringDomains: totals?.referringDomains ?? null,
    },
    domains: page.rows.map((row) => ({
      name: row.domain, backlinks: row.backlinks, domainRank: row.rank ?? null, spamScore: row.spamScore ?? null, stillLinking: row.status === "LOST" ? 0 : 1,
      nofollowPages: row.nofollowPages ?? null,
    })),
    ...(year ? { chart: yearChart(year.series, year.months) } : {}),
    names,
  };
}

/** A chart's 12 months for the eye: a row a month, its figures and the websites first seen and lost in it. */
function yearChart(
  series: ReadonlyArray<{ day: string; referringDomains?: number | null; backlinks?: number | null; domainRank?: number | null }>,
  months: ReadonlyArray<{ month: string; gained: number; lost: number }>,
) {
  const points = new Map(series.map((point) => [point.day.slice(0, 7), point]));
  return months.map(({ month, gained, lost }) => {
    const point = points.get(month);
    return {
      day: `${month}-01`,
      referringDomains: point?.referringDomains ?? null,
      backlinks: point?.backlinks ?? null,
      domainRank: point?.domainRank ?? null,
      gained,
      lost,
    };
  });
}

/**
 * Backlinks › a linking website's own screen: its links and strength as the newest summary counts them, beside every link
 * counted, and the links listed on the screen summed: followed, lost, where on the page they sit, what they point at.
 */
export function linkingWebsiteSees(
  record: { domain: string; website: { backlinks?: number | null; referringPages?: number | null; rank?: number | null; spamScore?: number | null; status?: string | null; firstSeen?: string | null } | null; links: readonly LinkRow[] } | null | undefined,
  totals: Totals,
  names: { noAnchor: string; followedHeld: string; lostHeld: string },
  /** The ten strongest websites linking here, which the screen's chart sets this one beside (backlinks-charts-plan-2026-12-01.md). */
  against?: ReadonlyArray<{ domain: string; rank?: number | null; backlinks?: number | null }>,
) {
  if (!record) return undefined;
  const summary = record.website;
  return {
    linkingSite: {
      name: record.domain,
      backlinks: summary?.backlinks ?? null,
      referringPages: summary?.referringPages ?? null,
      domainRank: summary?.rank ?? null,
      spamScore: summary?.spamScore ?? null,
      stillLinking: summary ? (summary.status === "LOST" ? 0 : 1) : null,
      firstSeen: summary?.firstSeen ?? null,
    },
    held: heldOf(record.links, names.noAnchor),
    whole: { backlinks: totals?.backlinks ?? null, referringDomains: totals?.referringDomains ?? null },
    ...(against ? { strongest: against.map((row) => ({ name: row.domain, domainRank: row.rank ?? null, backlinks: row.backlinks ?? null })) } : {}),
    names: { followedHeld: names.followedHeld, lostHeld: names.lostHeld },
  };
}

/**
 * Backlinks › a linking website › one backlink (backlinks-charts-plan-2026-12-01.md): the link's own figures, beside the
 * other links of the website it comes from as that website's screen lists them. Under `backlink` and `others`, never
 * `link` or `links`, which the eye drops.
 */
export function backlinkSees(
  record: { link: (LinkRow & { linkRank?: number | null; spamScore?: number | null; linksOnPage?: number | null }) | null } | null | undefined,
  site: { links: ReadonlyArray<LinkRow & { linkRank?: number | null }> } | null | undefined,
  names: { noAnchor: string; thisBacklink?: string; linksAverage?: string; followedHeld?: string; lostHeld?: string },
) {
  const link = record?.link;
  if (!link) return undefined;
  const others = (site?.links ?? []).filter((row) => row !== link);
  const ranks = others.map((row) => row.linkRank).filter((rank): rank is number => typeof rank === "number");
  return {
    backlink: {
      name: link.domainFrom,
      pageRank: link.linkRank ?? null,
      spamScore: link.spamScore ?? null,
      followed: link.dofollow ? 1 : 0,
      stillLinking: link.status === "LOST" ? 0 : 1,
      linksOnPage: link.linksOnPage ?? null,
      firstSeen: link.firstSeen ?? null,
      lastSeen: link.lastSeen ?? null,
    },
    others: {
      ...heldOf(site?.links ?? [], names.noAnchor),
      pageRankAverage: ranks.length ? Math.round((ranks.reduce((sum, rank) => sum + rank, 0) / ranks.length) * 10) / 10 : null,
      pageRankHighest: ranks.length ? Math.max(...ranks) : null,
    },
    names: { thisBacklink: names.thisBacklink ?? "", linksAverage: names.linksAverage ?? "", followedHeld: names.followedHeld ?? "", lostHeld: names.lostHeld ?? "" },
  };
}

/**
 * Backlinks › Broken backlinks: the links pointing at pages that no longer work, over the whole list (the box's count),
 * beside every link and linking website counted, and the page of them on screen.
 */
export function brokenLinksSees(
  page: { rows: readonly LinkRow[]; total: number; seen?: Box } | null | undefined,
  totals: Totals,
  names: { brokenLinks: string; brokenFollowed: string; brokenWebsites: string; brokenSince?: string },
  /** The chart's last 12 months: broken links a month, counted since 23 September 2026 (backlinks-charts-plan-2026-12-01.md). */
  series?: ReadonlyArray<{ day: string; brokenBacklinks?: number | null }>,
) {
  if (!page) return undefined;
  const broken = said(page.seen, "broken");
  return {
    broken: {
      backlinks: broken?.a ?? page.total,
      pages: broken?.b ?? null,
      // Counted over the page on screen: the list opens strongest first, and is short where it matters.
      followed: page.rows.filter((row) => row.dofollow === true).length,
      websites: new Set(page.rows.map((row) => row.domainFrom)).size,
      listed: page.rows.length,
      everyLink: totals?.backlinks ?? null,
      everyWebsite: totals?.referringDomains ?? null,
    },
    brokenLinks: page.rows.map((row) => ({
      name: row.domainFrom, page: row.pageTo ?? null, domainRank: row.domainRank ?? null, followed: row.dofollow ? 1 : 0, statusCode: row.statusCode ?? null,
      firstSeen: row.firstSeen ?? null, lastSeen: row.lastSeen ?? null,
    })),
    brokenPages: counted(page.rows.map((row) => row.pageTo)),
    ...(series ? { chart: series.map((point) => ({ day: point.day, brokenBacklinks: point.brokenBacklinks ?? null })) } : {}),
    names,
  };
}
