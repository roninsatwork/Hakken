"use client";

import { useCallback } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { generativeMentionsPath, generativeYourPagesPath } from "@/convex/utils/generativeSearchPaths";
import { SITE_PAGES, isSiteMenuPath, sitePageForPath, type SitePage } from "./sitePages";
import { useSiteId } from "./useSite";
import { BACK_KEY, sharedSiteQuery } from "./useSiteParam";

/**
 * Where a click on a Sites table opens: a record's own screen, never a modal.
 *
 * Anthony, 2026-09-24: "I don't want any modals that are clickable from the
 * tables or anywhere in this section. These are all new screens with a back
 * button" (docs/plans/active/sites-ux-updates-plan.md §3). Each record has its
 * own address, under the menu page it belongs to, naming what it shows — so it
 * can be bookmarked, shared or opened in a new tab.
 *
 * **The way back travels with the link.** Every link to a record carries the
 * address it was clicked from (`back`): the page, its filters, its search and
 * its table page, all of which live in the address. Back on the record's
 * screen returns there exactly as it was left. A record opened from a bookmark
 * has no `back`, and returns to the page it belongs to.
 */

/** A record a Sites screen can open, by the key that finds it. */
export type SiteRecord =
  | { kind: "keyword"; keyword: string }
  | { kind: "page"; page: string }
  | { kind: "feature"; feature: string }
  | { kind: "answer"; answerId: string }
  | { kind: "rival"; rivalId: string }
  | { kind: "domain"; domain: string }
  | { kind: "anchor"; anchor: string }
  | { kind: "problem"; check: string }
  /** A page's own site audit: what the newest site audit found on one page (site-audit-redo-plan-2026-11-30.md). */
  | { kind: "auditPage"; page: string }
  /** The pages that link to one, opened from its own site audit (internal-links-build-plan-2026-12-19.md). */
  | { kind: "auditLinkers"; page: string }
  /** One square of Position bands' grid: the searches that moved from one band to another, `from.to`. */
  | { kind: "bandMove"; move: string }
  /** A website Google's AI answers quote, by its host (One website, discovery-detail-and-hakken-sees-plan.md §3). */
  | { kind: "website"; host: string }
  /** A question Google's AI answers are given for, as Brand radar reads it (One question). */
  | { kind: "question"; question: string }
  /** A business, by its website host or else its Google place number (One business). */
  | { kind: "business"; business: string }
  /** A page the AI answers read or quote, by its address (One page). */
  | { kind: "aiPage"; url: string }
  /** One backlink, by its id, opened from a linking website's Backlinks table (backlinks-charts-plan-2026-12-01.md). */
  | { kind: "backlink"; link: string }
  /** A website found ranking for the same keywords, by its host, opened from Competitor overview (competitor-overview-plan-2026-12-01.md). */
  | { kind: "organicCompetitor"; host: string }
  /** One of your reviews, by its listing and id (`<listingId>:<reviewId>`), opened from Reviews (reviews-redo-plan-2026-12-01.md). */
  | { kind: "review"; review: string };

/**
 * Where a record lives (`segment`, found by `key`), and the menu page it belongs to. `elsewhere` is where Back leads
 * when the page it was read from has left Visibility: since 30 November 2026, one answer and a page the assistants
 * read go back to Generative Search, where Full answers and Read but not cited went (full-answers-removal-plan-2026-
 * 11-25.md, R3). Back then just says "Back", as it does between records.
 */
type RecordAddress = { segment: string; key: string; parent: SitePage["id"]; elsewhere?: (siteId: string) => string };

/** Each record's screen: its path under the site, the address key holding its identity, and the menu page it belongs to. */
const RECORDS: Record<SiteRecord["kind"], RecordAddress> = {
  keyword: { segment: "keywords/keyword", key: "keyword", parent: "keywordsAll" },
  page: { segment: "keywords/pages/page", key: "path", parent: "keywordsPages" },
  // Search features came off with Google results (google-results-removal-2026-11-30.md): a feature's searches stays, opened
  // from the Overview's AI Overviews figure, and goes back there.
  feature: { segment: "google/features/feature", key: "feature", parent: "overview" },
  answer: { segment: "ai/answers/answer", key: "answer", parent: "overview", elsewhere: generativeMentionsPath },
  rival: { segment: "competitors/rival", key: "rival", parent: "competitorsSideBySide" },
  domain: { segment: "backlinks/domains/domain", key: "domain", parent: "backlinksDomains" },
  // Anchors came off with the Backlinks trim (backlinks-trim-2026-11-30.md): an anchor's old address forwards to Referring
  // domains, its parent now.
  anchor: { segment: "backlinks/anchors/anchor", key: "anchor", parent: "backlinksDomains" },
  problem: { segment: "audit/problem", key: "check", parent: "siteAudit" },
  auditPage: { segment: "audit/page", key: "path", parent: "siteAudit" },
  auditLinkers: { segment: "audit/page/links", key: "path", parent: "siteAudit" },
  bandMove: { segment: "keywords/bands/moved", key: "move", parent: "keywordsBands" },
  // A website and a question moved to Generative Search with Brand radar (26 November 2026): these addresses forward there.
  website: { segment: "radar/sources/website", key: "website", parent: "overview" },
  question: { segment: "radar/question", key: "question", parent: "overview" },
  business: { segment: "local/market/business", key: "business", parent: "localMarket" },
  // Read but not cited moved to Generative Search (F6); the page record stays for Full answers, which opens it.
  aiPage: { segment: "ai/read/page", key: "url", parent: "overview", elsewhere: generativeYourPagesPath },
  backlink: { segment: "backlinks/domains/domain/link", key: "link", parent: "backlinksDomains" },
  organicCompetitor: { segment: "competitors/map/website", key: "website", parent: "competitorsMap" },
  review: { segment: "reviews/review", key: "review", parent: "reviewsYours" },
};

/** The address key holding the way back, kept with the other address keys (`useSiteParam.ts`). */
export { BACK_KEY };

/**
 * How long a way back may be. A record opened from a record carries that
 * record's own way back inside its own, so a long chain doubles as it grows;
 * past this, the chain is dropped and Back goes to the page it belongs to.
 */
const MAX_BACK_LENGTH = 1_800;

function identityOf(record: SiteRecord): string {
  switch (record.kind) {
    case "keyword":
      return record.keyword;
    case "page":
      return record.page;
    case "feature":
      return record.feature;
    case "answer":
      return record.answerId;
    case "rival":
      return record.rivalId;
    case "domain":
      return record.domain;
    case "anchor":
      return record.anchor;
    case "problem":
      return record.check;
    case "auditPage":
    case "auditLinkers":
      return record.page;
    case "bandMove":
      return record.move;
    case "website":
      return record.host;
    case "question":
      return record.question;
    case "business":
      return record.business;
    case "aiPage":
      return record.url;
    case "backlink":
      return record.link;
    case "organicCompetitor":
      return record.host;
    case "review":
      return record.review;
  }
}

/** A record from its kind and key as the server names it (What Hakken sees' links), or null for a kind this screen does not know. */
export function siteRecordOf(kind: string, key: string): SiteRecord | null {
  switch (kind) {
    case "keyword":
      return { kind, keyword: key };
    case "page":
      return { kind, page: key };
    case "feature":
      return { kind, feature: key };
    case "answer":
      return { kind, answerId: key };
    case "rival":
      return { kind, rivalId: key };
    case "domain":
      return { kind, domain: key };
    case "anchor":
      return { kind, anchor: key };
    case "problem":
      return { kind, check: key };
    case "auditPage":
    case "auditLinkers":
      return { kind, page: key };
    case "bandMove":
      return { kind, move: key };
    case "website":
      return { kind, host: key };
    case "question":
      return { kind, question: key };
    case "business":
      return { kind, business: key };
    case "aiPage":
      return { kind, url: key };
    case "backlink":
      return { kind, link: key };
    case "organicCompetitor":
      return { kind, host: key };
    case "review":
      return { kind, review: key };
    default:
      return null;
  }
}

/**
 * One business's record, by its website when it has one, else its Google
 * profile (`listing:<id>`) — the key One business finds it by
 * (discovery-detail-and-hakken-sees-plan.md §3). Null when neither is known,
 * as for a ChatGPT card with no website: nothing is held to open.
 */
export function businessRecord(from: { host?: string | null; listingId?: string | null }): SiteRecord | null {
  if (from.host) return { kind: "business", business: from.host };
  if (from.listingId) return { kind: "business", business: `listing:${from.listingId}` };
  return null;
}

/** The menu page a kind of record belongs to. */
export function recordParent(kind: SiteRecord["kind"]): SitePage {
  const parent = RECORDS[kind].parent;
  return SITE_PAGES.find((page) => page.id === parent) ?? SITE_PAGES[0];
}

/** A record's identity, read from the address of its own screen; empty when missing. */
export function useRecordKey(kind: SiteRecord["kind"]): string {
  const params = useSearchParams();
  return params.get(RECORDS[kind].key) ?? "";
}

/**
 * Links to records, from the page being read: the dates travel, and this
 * page — its filters, its search and its table page — is the way back. A
 * record of another of the company's sites — a competitor's ranking for the
 * same search — opens under that site (`onSiteId`), still with the way back
 * to here.
 */
export function useSiteRecordHref(siteId: string): (record: SiteRecord, onSiteId?: string) => string {
  const pathname = usePathname();
  const params = useSearchParams();
  return useCallback((record: SiteRecord, onSiteId?: string) => {
    const address = RECORDS[record.kind];
    const query = new URLSearchParams(sharedSiteQuery(params).replace(/^\?/, ""));
    query.set(address.key, identityOf(record));
    const current = params.toString();
    const here = `${pathname}${current ? `?${current}` : ""}`;
    if (here.length <= MAX_BACK_LENGTH) query.set(BACK_KEY, here);
    return `/app/sites/${onSiteId ?? siteId}/${address.segment}?${query.toString()}`;
  }, [pathname, params, siteId]);
}

/** Whether an address is one of this site's own pages: what the menu keeps lit. */
export function isThisSitesAddress(address: string, siteId: string): boolean {
  const base = `/app/sites/${siteId}`;
  return address === base || address.startsWith(`${base}/`) || address.startsWith(`${base}?`);
}

/**
 * Whether an address is a Sites page at all: the only kind of way back that
 * is followed, so a link cannot send anybody off the app. Which site it is
 * does not matter — each site checks its own reader — and a competitor's
 * record opened from this site's comes back here.
 */
function isSitesAddress(address: string): boolean {
  return address.startsWith("/app/sites/") && !address.startsWith("//");
}

/**
 * Where Back leads from a record's screen: the address it was opened from,
 * when that is a Sites page, or else the page the record belongs to, with the
 * dates.
 */
export function useSiteBackHref(siteId: string, kind: SiteRecord["kind"]): string {
  const params = useSearchParams();
  const back = params.get(BACK_KEY);
  if (back && isSitesAddress(back)) return back;
  const elsewhere = RECORDS[kind].elsewhere;
  if (elsewhere) return `${elsewhere(siteId)}${sharedSiteQuery(params)}`;
  const parent = recordParent(kind);
  return `/app/sites/${siteId}${parent.segment ? `/${parent.segment}` : ""}${sharedSiteQuery(params)}`;
}

/**
 * The back row of a record's screen, for its `DetailHeader` (the record-level
 * header, docs/developer/screen-kit.md "Headers"): where Back leads
 * (`useSiteBackHref`), and what it says. It names the page it leads to when
 * that is one of the menu's pages — "Back to Keywords" — and from one
 * record to another just says "Back", since a record is not a page with a name.
 */
export function useRecordBack(kind: SiteRecord["kind"]): { label: string; href: string; page?: string } {
  const siteId = useSiteId();
  const href = useSiteBackHref(siteId, kind);
  const label = useBackLabel()(href);
  const page = useBackPage()(href);
  return { label, href, ...(page ? { page } : {}) };
}

/**
 * The name of the menu page a way back leads to — "Fan-out queries" — which a
 * record's header shows as its path; none when it leads to another record.
 */
function useBackPage(): (href: string) => string | null {
  const tm = useTranslations("sites.menu.pages");
  const siteId = useSiteId();
  return (href) => {
    const path = href.split("?")[0];
    // A way back out of Visibility (`elsewhere`) is no page of its menu.
    if (!isSitesAddress(path)) return null;
    const onSite = path.match(/^\/app\/sites\/([^/?]+)/)?.[1] ?? siteId;
    return isSiteMenuPath(path, onSite) ? tm(sitePageForPath(path, onSite).id) : null;
  };
}

/** What a back row says for where it leads: "Back to Keywords" for a menu page of any site, "Back" for a record. */
function useBackLabel(): (href: string) => string {
  const t = useTranslations("sites.record");
  const tm = useTranslations("sites.menu.pages");
  const siteId = useSiteId();
  return (href) => {
    const path = href.split("?")[0];
    if (!isSitesAddress(path)) return t("back");
    const onSite = path.match(/^\/app\/sites\/([^/?]+)/)?.[1] ?? siteId;
    return isSiteMenuPath(path, onSite) ? t("backTo", { page: tm(sitePageForPath(path, onSite).id) }) : t("back");
  };
}

/**
 * The back row of one of the menu's own pages, when it was opened from a link
 * on another page — a figure that opens the records behind it, a band that
 * opens its keywords — and null when it was opened from the menu, where the
 * menu itself is the way around.
 */
export function useListBack(): { label: string; href: string } | null {
  const params = useSearchParams();
  const label = useBackLabel();
  const back = params.get(BACK_KEY);
  return back && isSitesAddress(back) ? { label: label(back), href: back } : null;
}

/**
 * Links from here to one of the menu's own pages, narrowed by its filters —
 * a band's keywords, a folder's pages — with the dates and the way back to
 * here, like a link to a record.
 */
export function useSiteListHref(siteId: string): (segment: string, filters?: Record<string, string>, onSiteId?: string) => string {
  const pathname = usePathname();
  const params = useSearchParams();
  return useCallback((segment: string, filters: Record<string, string> = {}, onSiteId?: string) => {
    const query = new URLSearchParams(sharedSiteQuery(params).replace(/^\?/, ""));
    for (const [key, value] of Object.entries(filters)) query.set(key, value);
    const current = params.toString();
    const here = `${pathname}${current ? `?${current}` : ""}`;
    if (here.length <= MAX_BACK_LENGTH) query.set(BACK_KEY, here);
    return `/app/sites/${onSiteId ?? siteId}${segment ? `/${segment}` : ""}?${query.toString()}`;
  }, [pathname, params, siteId]);
}
