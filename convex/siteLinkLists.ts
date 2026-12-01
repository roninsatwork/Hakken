import { v, type ObjectType } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { moduleQuery } from "./tenantFunctions";
import { MENU_FEATURES } from "./utils/coreModules";
import { requireMySite, type SiteReader } from "./siteAccess";
import { bucketOf, stepValidator } from "./siteFigures";
import { linksCopyKey, readListCopy } from "./siteListCopies";
import { heldTo, listOrder, listPageArgs, listPageResult, listPageSeenResult, newestPerKey, pageOfList, preparingPage, sortDirectionArg, type ListSorts } from "./siteListPages";
import { seen } from "./utils/hakkenSees";
import { allLinksSees, anchorsSees, brokenSees, domainsSees } from "./utils/sees/backlinks";
import { ipSortKey, type SortDirection } from "./utils/sortOrder";
import { wordStartMatcher } from "./utils/wordStarts";
import { readReferringDomains, type ReferringDomainRow } from "./siteReferringDomainParts";
import { networksOf, readAnchors, readServers, type AnchorRow, type ReferringIpRow } from "./siteLinkGroupParts";
import { readLinkChanges } from "./siteLinkWeeks";

/**
 * The link lists behind the Sites backlink pages (Phase 4): every link, the
 * broken ones, every linking website, the anchors, the servers and their
 * networks, and links gained and lost over time.
 *
 * **Counted exactly, any page at once** (docs/plans/active/
 * sites-table-pages-plan.md §5): a list bought in one request of a thousand
 * is read whole, through its index, and searched, filtered, sorted and cut
 * into a page here; every link, which runs to the site's backlink limit, is
 * counted from its compact copy. Every query enters through the caller's own
 * hold (`requireMySite`).
 */

/**
 * A link list bought in one request of at most 1,000 rows — broken links,
 * linking websites, anchors, servers — read whole, so its total is exact and
 * any page opens at once (docs/plans/active/sites-table-pages-plan.md §5.1).
 * The room above 1,000 is for last week's rows, which stay beside this week's
 * until they are cleared (`clearOlder` in `siteLinkFiling.ts`); `newestPerKey`
 * keeps one of each.
 */
const LINK_LIST_READ = 2_500;

/** The every-link copy's layout (`siteListCopyBuilders.ts` writes it): what All backlinks is searched, filtered and sorted by. */
export const LINK_COPY_FIELDS = ["id", "domainFrom", "urlFrom", "anchor", "pageTo", "dofollow", "status", "domainRank", "firstSeen"] as const;

/** Networks shown at once: a chart's worth. */
const SUBNETS_SHOWN = 15;

const status = v.union(v.literal("LIVE"), v.literal("NEW"), v.literal("LOST"));
const nullableNumber = v.union(v.number(), v.null());
const nullableString = v.union(v.string(), v.null());

const backlinkRow = v.object({
  _id: v.id("siteBacklinks"),
  domainFrom: v.string(),
  urlFrom: v.string(),
  urlTo: v.string(),
  pageTo: v.string(),
  anchor: nullableString,
  dofollow: v.boolean(),
  status,
  isBroken: v.boolean(),
  itemType: nullableString,
  domainRank: v.number(),
  pageRank: nullableNumber,
  firstSeen: nullableString,
  lastSeen: nullableString,
  statusCode: nullableNumber,
  day: v.string(),
});

function shapeBacklink(row: Doc<"siteBacklinks">) {
  return {
    _id: row._id,
    domainFrom: row.domainFrom,
    urlFrom: row.urlFrom,
    urlTo: row.urlTo,
    pageTo: row.pageTo,
    anchor: row.anchor ?? null,
    dofollow: row.dofollow,
    status: row.status,
    isBroken: row.isBroken,
    itemType: row.itemType ?? null,
    domainRank: row.domainRank,
    pageRank: row.pageRank ?? null,
    firstSeen: row.firstSeen ?? null,
    lastSeen: row.lastSeen ?? null,
    statusCode: row.statusCode ?? null,
    day: row.day,
  };
}

/** What a link is searched, filtered and sorted by: a stored row, or its line in the every-link copy. */
type LinkFacts = {
  domainFrom: string;
  urlFrom: string;
  anchor?: string | null;
  pageTo: string;
  dofollow: boolean;
  status: "LIVE" | "NEW" | "LOST";
  domainRank: number;
  firstSeen?: string | null;
};

/**
 * All backlinks' columns that sort (docs/plans/active/
 * sites-table-sorting-plan.md): the linking website A to Z, as the column
 * shows it first, then its page; the strongest linking website first; the
 * newest first.
 */
const LINK_SORTS: ListSorts<LinkFacts, "from" | "domainRank" | "firstSeen"> = {
  from: { value: (link) => link.domainFrom, first: "asc" },
  domainRank: { value: (link) => link.domainRank, first: "desc" },
  firstSeen: { value: (link) => link.firstSeen, first: "desc" },
};

/** The links matching a search, a status and followed or not, in the order asked for: strongest first unless a heading says otherwise. */
function narrowLinks<Link extends LinkFacts>(
  links: readonly Link[],
  args: { search?: string; status?: LinkFacts["status"]; follow?: "FOLLOW" | "NOFOLLOW"; sort?: keyof typeof LINK_SORTS; direction?: SortDirection },
): Link[] {
  const matches = wordStartMatcher(args.search);
  const dofollow = args.follow === undefined ? undefined : args.follow === "FOLLOW";
  return links
    .filter((link) => (!args.status || link.status === args.status)
      && (dofollow === undefined || link.dofollow === dofollow)
      && (!matches || matches(link.domainFrom, link.urlFrom, link.anchor, link.pageTo)))
    .sort(listOrder(LINK_SORTS, args.sort ?? "domainRank", args.direction, (link) => link.urlFrom));
}

/** A summary group's key for a link with none: no country, no kind of site (Where links come from). */
const NO_GROUP = "(none)";

/**
 * Whether a link is in one of Where links come from's groups, `<breakdown>:<key>`
 * as that screen's rows name them (discovery-detail-and-hakken-sees-plan.md §5):
 * its country, its domain ending, a kind of site it is on, its kind of link,
 * or an attribute it carries — each read from the stored link itself.
 */
export function linkInGroup(row: Pick<Doc<"siteBacklinks">, "domainFrom" | "country" | "platformTypes" | "itemType" | "attributes">, group: string): boolean {
  const at = group.indexOf(":");
  const [breakdown, key] = at < 0 ? [group, ""] : [group.slice(0, at), group.slice(at + 1)];
  switch (breakdown) {
    case "countries": return key === NO_GROUP ? !row.country : row.country === key;
    case "tlds": return row.domainFrom.toLowerCase().endsWith(`.${key.toLowerCase()}`);
    case "platforms": return key === NO_GROUP || key === "unknown" ? !(row.platformTypes?.length) || row.platformTypes.includes(key) : (row.platformTypes ?? []).includes(key);
    case "linkTypes": return (row.itemType ?? NO_GROUP) === key;
    case "attributes": return (row.attributes ?? []).includes(key);
    default: return true;
  }
}

/**
 * Whether a link was gained or lost in a stretch of days, as New and lost
 * links counts them: first seen in it, or lost and last seen in it.
 */
export function linkChangedIn(row: Pick<Doc<"siteBacklinks">, "firstSeen" | "lastSeen" | "status">, from: string, until: string): boolean {
  const within = (day: string | undefined) => Boolean(day && day >= from && day < until);
  return within(row.firstSeen) || (row.status === "LOST" && within(row.lastSeen));
}

const listBacklinksArgs = {
  siteId: v.id("companyWebsites"),
  ...listPageArgs,
  every: v.optional(v.boolean()),
  search: v.optional(v.string()),
  status: v.optional(status),
  follow: v.optional(v.union(v.literal("FOLLOW"), v.literal("NOFOLLOW"))),
  sort: v.optional(v.union(v.literal("from"), v.literal("domainRank"), v.literal("firstSeen"))),
  direction: sortDirectionArg,
  /**
   * Where links come from's group (`<breakdown>:<key>`) and New and lost
   * links' stretch of days (`changedFrom` up to `changedUntil`): both narrow
   * the strongest link from each website, a list read whole, so neither
   * needs a copy of every link's every field (§5, measured 2026-10-10).
   */
  group: v.optional(v.string()),
  changedFrom: v.optional(v.string()),
  changedUntil: v.optional(v.string()),
  /**
   * Only the links to one page of the site: every link kept, from the copy. A page's own screen opens All backlinks so
   * from its Websites linking to it box (Anthony's Way 3, 27 November 2026).
   */
  pageTo: v.optional(v.string()),
};

/**
 * The links to the site — the strongest from each linking website, or with
 * `every` every link its limit keeps (`backlinks_all`) — strongest first,
 * newest first, or matching a search (word starts, T8); filtered by live, new
 * or lost, and followed or not.
 *
 * One per linking website is a list of at most a thousand, read whole; every
 * link can run to the site's backlink limit, and is counted from its compact
 * copy (docs/plans/active/sites-table-pages-plan.md §5).
 */
export const listBacklinks = moduleQuery({
  module: MENU_FEATURES.visibility,
  args: listBacklinksArgs,
  returns: listPageSeenResult(backlinkRow),
  handler: async (ctx, args) => await readListBacklinks(ctx, args),
});

/** listBacklinks's answer for the company the reader carries: the screen's, and a chat app's question's (`chatAppEyes/visibility.ts`). */
export async function readListBacklinks(ctx: SiteReader, args: ObjectType<typeof listBacklinksArgs>) {
  const site = await requireMySite(ctx, args.siteId);
  const websiteId = site.website._id;
  const narrowed = Boolean(args.group || (args.changedFrom && args.changedUntil));
  // What Hakken sees is of the links listed: those the filters and search leave.
  const filtered = narrowed || Boolean(args.search || args.status || args.follow || args.pageTo);
  if ((!args.every || narrowed) && !args.pageTo) {
    const read = await ctx.db
      .query("siteBacklinks")
      .withIndex("by_site_pass_rank", (q) => q.eq("websiteId", websiteId).eq("pass", "ONE_PER_DOMAIN"))
      .order("desc")
      .take(LINK_LIST_READ + 1);
    const { rows: held, cut } = heldTo(read, LINK_LIST_READ);
    const inView = newestPerKey(held, (row) => `${row.urlFrom} ${row.urlTo} ${row.anchor ?? ""}`)
      .filter((row) => (!args.group || linkInGroup(row, args.group))
        && (!args.changedFrom || !args.changedUntil || linkChangedIn(row, args.changedFrom, args.changedUntil)));
    const list = narrowLinks(inView, args);
    const page = pageOfList(list, args.page, args.rows, cut);
    return { ...page, rows: page.rows.map(shapeBacklink), seen: allLinksSees(list, filtered) };
  }

  const copy = await readListCopy(ctx, "links", linksCopyKey(websiteId), LINK_COPY_FIELDS);
  if (!copy) return { ...preparingPage(args.rows), seen: seen([]) };
  const links = copy.rows.map(([id, domainFrom, urlFrom, anchor, pageTo, dofollow, linkStatus, domainRank, firstSeen]) => ({
    id: id as Id<"siteBacklinks">,
    domainFrom: domainFrom as string,
    urlFrom: urlFrom as string,
    anchor: anchor as string | null,
    pageTo: pageTo as string,
    dofollow: dofollow as boolean,
    status: linkStatus as LinkFacts["status"],
    domainRank: domainRank as number,
    firstSeen: firstSeen as string | null,
  }));
  // A page's links are those still pointing at it, as its box counts them; a lost one shows when asked for by its status.
  const list = narrowLinks(args.pageTo ? links.filter((link) => link.pageTo === args.pageTo && (args.status !== undefined || link.status !== "LOST")) : links, args);
  const page = pageOfList(list, args.page, args.rows, copy.cut);
  const full = await Promise.all(page.rows.map((link) => ctx.db.get(link.id)));
  return { ...page, rows: full.flatMap((row) => (row ? [shapeBacklink(row)] : [])), seen: allLinksSees(list, filtered) };
}

/**
 * Broken backlinks' columns that sort: the linking website A to Z, then its
 * page; the answer the broken page gives (server errors before a 404); the
 * strongest linking website first.
 */
const BROKEN_SORTS: ListSorts<Doc<"siteBacklinks">, "from" | "code" | "domainRank"> = {
  from: { value: (row) => row.domainFrom, first: "asc" },
  code: { value: (row) => row.statusCode, first: "desc" },
  domainRank: { value: (row) => row.domainRank, first: "desc" },
};

const listBrokenBacklinksArgs = {
  siteId: v.id("companyWebsites"),
  ...listPageArgs,
  search: v.optional(v.string()),
  sort: v.optional(v.union(v.literal("from"), v.literal("code"), v.literal("domainRank"))),
  direction: sortDirectionArg,
};

/** Links pointing at pages here that no longer work, strongest linking website first unless a heading says otherwise. */
export const listBrokenBacklinks = moduleQuery({
  module: MENU_FEATURES.visibility,
  args: listBrokenBacklinksArgs,
  returns: listPageSeenResult(backlinkRow),
  handler: async (ctx, args) => await readListBrokenBacklinks(ctx, args),
});

/** listBrokenBacklinks's answer for the company the reader carries: the screen's, and a chat app's question's (`chatAppEyes/visibility.ts`). */
export async function readListBrokenBacklinks(ctx: SiteReader, args: ObjectType<typeof listBrokenBacklinksArgs>) {
  const site = await requireMySite(ctx, args.siteId);
  const read = await ctx.db
    .query("siteBacklinks")
    .withIndex("by_site_pass_rank", (q) => q.eq("websiteId", site.website._id).eq("pass", "BROKEN"))
    .order("desc")
    .take(LINK_LIST_READ + 1);
  const { rows: held, cut } = heldTo(read, LINK_LIST_READ);
  const matches = wordStartMatcher(args.search);
  const every = newestPerKey(held, (row) => `${row.urlFrom} ${row.urlTo} ${row.anchor ?? ""}`);
  const list = every
    .filter((row) => !matches || matches(row.domainFrom, row.urlFrom, row.anchor, row.pageTo))
    .sort(listOrder(BROKEN_SORTS, args.sort ?? "domainRank", args.direction, (row) => row.urlFrom));
  const page = pageOfList(list, args.page, args.rows, cut);
  return { ...page, rows: page.rows.map(shapeBacklink), seen: brokenSees(every) };
}

const groupShape = {
  rank: v.number(),
  backlinks: v.number(),
  firstSeen: nullableString,
  lostDate: nullableString,
  status,
  spamScore: nullableNumber,
  day: v.string(),
};

function shapeGroup(row: { rank: number; backlinks: number; firstSeen?: string; lostDate?: string; status: "LIVE" | "NEW" | "LOST"; spamScore?: number; day: string }) {
  return {
    rank: row.rank,
    backlinks: row.backlinks,
    firstSeen: row.firstSeen ?? null,
    lostDate: row.lostDate ?? null,
    status: row.status,
    spamScore: row.spamScore ?? null,
    day: row.day,
  };
}

/**
 * Referring domains' columns that sort: the website A to Z; the strongest,
 * most links, most suspicious and newest first.
 */
const DOMAIN_SORTS: ListSorts<ReferringDomainRow, "domain" | "rank" | "backlinks" | "spam" | "firstSeen"> = {
  domain: { value: (row) => row.domain, first: "asc" },
  rank: { value: (row) => row.rank, first: "desc" },
  backlinks: { value: (row) => row.backlinks, first: "desc" },
  spam: { value: (row) => row.spamScore, first: "desc" },
  firstSeen: { value: (row) => row.firstSeen, first: "desc" },
};

const listReferringDomainsArgs = {
  siteId: v.id("companyWebsites"),
  ...listPageArgs,
  search: v.optional(v.string()),
  status: v.optional(status),
  /**
   * Only the websites with at least one nofollow link here: what Link
   * quality's "Nofollow linking websites" counts, as DataForSEO does
   * (docs/plans/active/sites-audit-fixes-plan.md, 4.13).
   */
  follow: v.optional(v.literal("NOFOLLOW")),
  /**
   * Only the websites with at least one followed link here: the other half of the Link attribute tick list
   * (docs/plans/active/backlinks-charts-plan-2026-12-01.md). Ticking both, or neither, filters nothing.
   */
  dofollow: v.optional(v.boolean()),
  sort: v.optional(v.union(v.literal("domain"), v.literal("rank"), v.literal("backlinks"), v.literal("spam"), v.literal("firstSeen"))),
  direction: sortDirectionArg,
};

/** Every website linking here, live or lost: strongest first unless a heading says otherwise. */
export const listReferringDomains = moduleQuery({
  module: MENU_FEATURES.visibility,
  args: listReferringDomainsArgs,
  returns: listPageSeenResult(v.object({
    domain: v.string(),
    ...groupShape,
    brokenBacklinks: nullableNumber,
    referringPages: nullableNumber,
    nofollowPages: nullableNumber,
  })),
  handler: async (ctx, args) => await readListReferringDomains(ctx, args),
});

/** listReferringDomains's answer for the company the reader carries: the screen's, and a chat app's question's (`chatAppEyes/visibility.ts`). */
export async function readListReferringDomains(ctx: SiteReader, args: ObjectType<typeof listReferringDomainsArgs>) {
  const site = await requireMySite(ctx, args.siteId);
  // Strongest first, the newest list first among equals, as each check's list is packed (`siteReferringDomainParts.ts`).
  const read = await readReferringDomains(ctx, site.website._id);
  const { rows: held, cut } = heldTo(read, LINK_LIST_READ);
  const matches = wordStartMatcher(args.search);
  const name = (row: ReferringDomainRow) => row.domain;
  const every = newestPerKey(held, name);
  const list = every
    .filter((row) => (!args.status || row.status === args.status) && (!matches || matches(row.domain)))
    .filter((row) => !args.follow || (row.nofollowPages ?? 0) > 0)
    .filter((row) => !args.dofollow || (row.referringPages ?? 0) > (row.nofollowPages ?? 0))
    .sort(listOrder(DOMAIN_SORTS, args.sort ?? "rank", args.direction, name));
  const page = pageOfList(list, args.page, args.rows, cut);
  return {
    ...page,
    rows: page.rows.map((row) => ({
      domain: row.domain,
      ...shapeGroup(row),
      brokenBacklinks: row.brokenBacklinks ?? null,
      referringPages: row.referringPages ?? null,
      nofollowPages: row.nofollowPages ?? null,
    })),
    seen: domainsSees(every),
  };
}

/**
 * The websites that started and stopped linking here each month, from the newest list's first-seen and lost days
 * (docs/plans/active/backlinks-charts-plan-2026-12-01.md): Referring domains' "New and lost referring domains" chart.
 * Every month from `from` to `to` (`2025-12` … `2026-11`) is answered, a month with none as 0, so the chart draws all
 * twelve. Only websites still in the list count, as a website lost long ago may have dropped out of it.
 */
export const referringDomainMonths = moduleQuery({
  module: MENU_FEATURES.visibility,
  args: { siteId: v.id("companyWebsites"), from: v.string(), to: v.string() },
  returns: v.object({ months: v.array(v.object({ month: v.string(), gained: v.number(), lost: v.number() })) }),
  handler: async (ctx, args) => await readReferringDomainMonths(ctx, args),
});

/** referringDomainMonths's answer for the company the reader carries: the screen's, and a chat app's question's (`chatAppEyes/visibility.ts`). */
export async function readReferringDomainMonths(ctx: SiteReader, args: { siteId: Id<"companyWebsites">; from: string; to: string }) {
  const site = await requireMySite(ctx, args.siteId);
  const read = await readReferringDomains(ctx, site.website._id);
  const { rows: held } = heldTo(read, LINK_LIST_READ);
  const every = newestPerKey(held, (row: ReferringDomainRow) => row.domain);
  return { months: domainMonths(every, args.from, args.to) };
}

/** Each month from `from` to `to`, with the websites first seen and lost in it. */
export function domainMonths(rows: ReadonlyArray<Pick<ReferringDomainRow, "firstSeen" | "lostDate">>, from: string, to: string) {
  const counts = new Map<string, { gained: number; lost: number }>();
  for (let month = from; month <= to; month = nextMonth(month)) counts.set(month, { gained: 0, lost: 0 });
  for (const row of rows) {
    const gained = counts.get((row.firstSeen ?? "").slice(0, 7));
    if (gained) gained.gained += 1;
    const lost = counts.get((row.lostDate ?? "").slice(0, 7));
    if (lost) lost.lost += 1;
  }
  return [...counts].map(([month, count]) => ({ month, ...count }));
}

/** The month after `2026-11`: `2026-12`; after `2026-12`, `2027-01`. */
function nextMonth(month: string): string {
  const year = Number(month.slice(0, 4));
  const next = Number(month.slice(5, 7)) + 1;
  return next > 12 ? `${year + 1}-01` : `${year}-${String(next).padStart(2, "0")}`;
}

/** Anchors' columns that sort: the words A to Z; most links, most linking websites and newest first. */
const ANCHOR_SORTS: ListSorts<AnchorRow, "anchor" | "backlinks" | "domains" | "firstSeen"> = {
  anchor: { value: (row) => row.anchor, first: "asc" },
  backlinks: { value: (row) => row.backlinks, first: "desc" },
  domains: { value: (row) => row.referringDomains, first: "desc" },
  firstSeen: { value: (row) => row.firstSeen, first: "desc" },
};

const listAnchorsArgs = {
  siteId: v.id("companyWebsites"),
  ...listPageArgs,
  search: v.optional(v.string()),
  sort: v.optional(v.union(v.literal("anchor"), v.literal("backlinks"), v.literal("domains"), v.literal("firstSeen"))),
  direction: sortDirectionArg,
};

/** The words other websites link here with: most links first unless a heading says otherwise. */
export const listAnchors = moduleQuery({
  module: MENU_FEATURES.visibility,
  args: listAnchorsArgs,
  returns: listPageSeenResult(v.object({
    anchor: v.string(),
    ...groupShape,
    referringDomains: v.number(),
  })),
  handler: async (ctx, args) => await readListAnchors(ctx, args),
});

/** listAnchors's answer for the company the reader carries: the screen's, and a chat app's question's (`chatAppEyes/visibility.ts`). */
export async function readListAnchors(ctx: SiteReader, args: ObjectType<typeof listAnchorsArgs>) {
  const site = await requireMySite(ctx, args.siteId);
  // Most links first, the newest list first among equals, as each check's list is packed (`siteLinkGroupParts.ts`).
  const read = await readAnchors(ctx, site.website._id);
  const { rows: held, cut } = heldTo(read, LINK_LIST_READ);
  const matches = wordStartMatcher(args.search);
  const name = (row: AnchorRow) => row.anchor;
  const every = newestPerKey(held, name);
  const list = every
    .filter((row) => !matches || matches(row.anchor))
    .sort(listOrder(ANCHOR_SORTS, args.sort ?? "backlinks", args.direction, name));
  const page = pageOfList(list, args.page, args.rows, cut);
  return {
    ...page,
    rows: page.rows.map((row) => ({ anchor: row.anchor, ...shapeGroup(row), referringDomains: row.referringDomains })),
    seen: anchorsSees(every, site.website.host),
  };
}

/** Referring IPs' columns that sort: the address in number order; most linking websites and most links first. */
const IP_SORTS: ListSorts<ReferringIpRow, "ip" | "domains" | "backlinks"> = {
  ip: { value: (row) => ipSortKey(row.ip), first: "asc" },
  domains: { value: (row) => row.referringDomains, first: "desc" },
  backlinks: { value: (row) => row.backlinks, first: "desc" },
};

const listReferringIpsArgs = {
  siteId: v.id("companyWebsites"),
  ...listPageArgs,
  search: v.optional(v.string()),
  subnet: v.optional(v.string()),
  sort: v.optional(v.union(v.literal("ip"), v.literal("domains"), v.literal("backlinks"))),
  direction: sortDirectionArg,
};

/** The servers links come from, or those on one network: most links first unless a heading says otherwise. */
export const listReferringIps = moduleQuery({
  module: MENU_FEATURES.visibility,
  args: listReferringIpsArgs,
  returns: listPageResult(v.object({
    ip: v.string(),
    subnet: v.string(),
    ...groupShape,
    referringDomains: v.number(),
  })),
  handler: async (ctx, args) => await readListReferringIps(ctx, args),
});

/** listReferringIps's answer for the company the reader carries: the screen's, and a chat app's question's (`chatAppEyes/visibility.ts`). */
export async function readListReferringIps(ctx: SiteReader, args: ObjectType<typeof listReferringIpsArgs>) {
  const site = await requireMySite(ctx, args.siteId);
  // Most links first, the newest list first among equals, as each check's list is packed (`siteLinkGroupParts.ts`).
  const read = await readServers(ctx, site.website._id);
  const { rows: held, cut } = heldTo(read, LINK_LIST_READ);
  const matches = wordStartMatcher(args.search);
  const name = (row: ReferringIpRow) => row.ip;
  // The network chosen holds while searching, and the order holds within it.
  const list = newestPerKey(held, name)
    .filter((row) => (!args.subnet || row.subnet === args.subnet) && (!matches || matches(row.ip, row.subnet)))
    .sort(listOrder(IP_SORTS, args.sort ?? "backlinks", args.direction, name));
  const page = pageOfList(list, args.page, args.rows, cut);
  return {
    ...page,
    rows: page.rows.map((row) => ({
      ip: row.ip, subnet: row.subnet, ...shapeGroup(row), referringDomains: row.referringDomains,
    })),
  };
}

const topSubnetsArgs = { siteId: v.id("companyWebsites") };

/** The networks with the most linking websites: the Referring IPs chart. */
export const topSubnets = moduleQuery({
  module: MENU_FEATURES.visibility,
  args: topSubnetsArgs,
  returns: v.array(v.object({ subnet: v.string(), ips: v.number(), backlinks: v.number(), referringDomains: v.number() })),
  handler: async (ctx, args) => await readTopSubnets(ctx, args),
});

/** topSubnets's answer for the company the reader carries: the screen's, and a chat app's question's (`chatAppEyes/visibility.ts`). */
export async function readTopSubnets(ctx: SiteReader, args: ObjectType<typeof topSubnetsArgs>) {
  const site = await requireMySite(ctx, args.siteId);
  // Counted from the servers the list beside it shows, not kept a second time (`networksOf`).
  const { rows: held } = heldTo(await readServers(ctx, site.website._id), LINK_LIST_READ);
  return networksOf(newestPerKey(held, (row) => row.ip)).slice(0, SUBNETS_SHOWN);
}

const linkChangesArgs = { siteId: v.id("companyWebsites"), from: v.string(), to: v.string(), step: stepValidator };

/** Links and linking websites gained and lost, added up per day, week or month. */
export const linkChanges = moduleQuery({
  module: MENU_FEATURES.visibility,
  args: linkChangesArgs,
  returns: v.array(v.object({
    day: v.string(),
    newBacklinks: v.number(),
    lostBacklinks: v.number(),
    newReferringDomains: v.number(),
    lostReferringDomains: v.number(),
  })),
  handler: async (ctx, args) => await readLinkChangeSteps(ctx, args),
});

/** linkChanges's answer for the company the reader carries: the screen's, and a chat app's question's (`chatAppEyes/visibility.ts`). */
export async function readLinkChangeSteps(ctx: SiteReader, args: ObjectType<typeof linkChangesArgs>) {
  const site = await requireMySite(ctx, args.siteId);
  // The website's weeks, one packed record (`siteLinkWeeks.ts`): those in the dates asked.
  const rows = (await readLinkChanges(ctx, site.website._id)).filter((row) => row.day >= args.from && row.day <= args.to);
  const points = new Map<string, { day: string; newBacklinks: number; lostBacklinks: number; newReferringDomains: number; lostReferringDomains: number }>();
  for (const row of rows) {
    const key = bucketOf(row.day, args.step);
    const held = points.get(key) ?? { day: key, newBacklinks: 0, lostBacklinks: 0, newReferringDomains: 0, lostReferringDomains: 0 };
    held.newBacklinks += row.newBacklinks;
    held.lostBacklinks += row.lostBacklinks;
    held.newReferringDomains += row.newReferringDomains;
    held.lostReferringDomains += row.lostReferringDomains;
    points.set(key, held);
  }
  return [...points.values()].sort((left, right) => left.day.localeCompare(right.day));
}

/** An anchor's spam score from which its links read as bought or spam (DataForSEO's 0–100; the "PBN" anchors score 60 and more). */
const SPAMMY_ANCHOR = 50;
/** Anchors first seen this many days before the list's day are new. */
const FRESH_DAYS = 90;
const shareShape = v.object({ links: v.number(), websites: v.number(), anchors: v.number() });

const anchorFiguresArgs = { siteId: v.id("companyWebsites") };

/**
 * The whole anchor list, summed for the eye on Anchors (ask-hakken-every-chart-page-plan-2026-11-03.md, section 10:
 * "38% of links use one search phrase as their words"): the page shows one page of a list of hundreds, so the rules'
 * shares are worked out here, over every anchor. The links with the most-used words, those naming the business, those
 * with no words, those whose words score as spam, and those first seen in the last 90 days. No money, nothing bought.
 */
export const anchorFigures = moduleQuery({
  module: MENU_FEATURES.visibility,
  args: anchorFiguresArgs,
  returns: v.object({
    day: v.union(v.string(), v.null()),
    anchors: v.number(),
    links: v.number(),
    top: v.union(v.null(), v.object({ anchor: v.string(), links: v.number(), websites: v.number() })),
    brand: shareShape,
    noWords: shareShape,
    spammy: shareShape,
    fresh: shareShape,
  }),
  handler: async (ctx, args) => await readAnchorFigures(ctx, args),
});

/** anchorFigures's answer for the company the reader carries: the screen's, and a chat app's question's (`chatAppEyes/visibility.ts`). */
export async function readAnchorFigures(ctx: SiteReader, args: ObjectType<typeof anchorFiguresArgs>) {
  const site = await requireMySite(ctx, args.siteId);
  const { rows: held } = heldTo(await readAnchors(ctx, site.website._id), LINK_LIST_READ);
  const every = newestPerKey(held, (row) => row.anchor).filter((row) => row.status !== "LOST");
  const day = every.reduce<string | null>((newest, row) => (newest === null || row.day > newest ? row.day : newest), null);
  // The business's own name, as its website spells it: "acme" of acme.co.uk, as the box finds it (`anchorsSees`).
  const brand = site.website.host.toLowerCase().replace(/^www\./, "").split(".")[0];
  const freshFrom = day ? new Date(Date.parse(`${day}T00:00:00Z`) - FRESH_DAYS * 86_400_000).toISOString().slice(0, 10) : null;
  const sum = (rows: typeof every) => ({ links: rows.reduce((total, row) => total + row.backlinks, 0), websites: rows.reduce((total, row) => total + row.referringDomains, 0), anchors: rows.length });
  const top = [...every].sort((left, right) => right.backlinks - left.backlinks)[0];
  return {
    day,
    anchors: every.length,
    links: every.reduce((total, row) => total + row.backlinks, 0),
    top: top ? { anchor: top.anchor, links: top.backlinks, websites: top.referringDomains } : null,
    brand: sum(every.filter((row) => brand.length >= 3 && row.anchor.toLowerCase().replace(/\s+/g, "").includes(brand))),
    noWords: sum(every.filter((row) => row.anchor.trim() === "")),
    spammy: sum(every.filter((row) => (row.spamScore ?? 0) >= SPAMMY_ANCHOR)),
    fresh: sum(every.filter((row) => freshFrom !== null && row.firstSeen !== undefined && row.firstSeen >= freshFrom)),
  };
}

const serverFiguresArgs = { siteId: v.id("companyWebsites") };

/**
 * Every server and network links come from, summed for the eye on Referring IPs (section 10: "One network holds 14% of
 * linking websites"): the server carrying the most links and its share of every link, and the network holding the most
 * linking websites, over the whole list rather than the page on screen.
 */
export const serverFigures = moduleQuery({
  module: MENU_FEATURES.visibility,
  args: serverFiguresArgs,
  returns: v.object({
    servers: v.number(),
    networks: v.number(),
    links: v.number(),
    websites: v.number(),
    /** Servers each carrying one linking website only. */
    oneWebsiteServers: v.number(),
    topServer: v.union(v.null(), v.object({ ip: v.string(), subnet: v.string(), links: v.number(), websites: v.number() })),
    topNetwork: v.union(v.null(), v.object({ subnet: v.string(), servers: v.number(), links: v.number(), websites: v.number() })),
  }),
  handler: async (ctx, args) => await readServerFigures(ctx, args),
});

/** serverFigures's answer for the company the reader carries: the screen's, and a chat app's question's (`chatAppEyes/visibility.ts`). */
export async function readServerFigures(ctx: SiteReader, args: ObjectType<typeof serverFiguresArgs>) {
  const site = await requireMySite(ctx, args.siteId);
  const { rows: held } = heldTo(await readServers(ctx, site.website._id), LINK_LIST_READ);
  const every = newestPerKey(held, (row) => row.ip).filter((row) => row.status !== "LOST");
  const networks = networksOf(every);
  const server = [...every].sort((left, right) => right.backlinks - left.backlinks)[0];
  const network = [...networks].sort((left, right) => right.referringDomains - left.referringDomains || right.backlinks - left.backlinks)[0];
  return {
    servers: every.length,
    networks: networks.length,
    links: every.reduce((total, row) => total + row.backlinks, 0),
    websites: every.reduce((total, row) => total + row.referringDomains, 0),
    oneWebsiteServers: every.filter((row) => row.referringDomains === 1).length,
    topServer: server ? { ip: server.ip, subnet: server.subnet, links: server.backlinks, websites: server.referringDomains } : null,
    topNetwork: network ? { subnet: network.subnet, servers: network.ips, links: network.backlinks, websites: network.referringDomains } : null,
  };
}
