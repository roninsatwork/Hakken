"use client";

import { useMemo } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import type { Id } from "@/convex/_generated/dataModel";
import { BACK_KEY, sharedSiteQuery } from "../../../sites/_components/useSiteParam";

type Site = Id<"companyWebsites"> | string;

/**
 * Where each Insights → Pages screen opens (insights-pages-plan-2026-12-15.md, "What it is"): the menu's front, a
 * website's list of every page, and one page's own page, named by its key (`pageKey` in convex/insightsPagesRead.ts).
 * Every click on them stays inside Insights.
 */
export const pagesFront = "/app/insights/pages";
export const pagesHref = (siteId: Site) => `/app/insights/${siteId}/pages`;
/** One page's own page. `part` jumps to one of its parts: `keywords`, `analytics`, `clarity` or `answers`. */
export const pageHref = (siteId: Site, key: string, part?: string) => `${pagesHref(siteId)}/page?key=${encodeURIComponent(key)}${part ? `#${part}` : ""}`;

/** The longest list address a page's link carries as its way back, as the Sites screens' links do. */
export const BACK_MOST = 1_800;

/**
 * A row's link from the list to its page's own page: the page, the dates and Compare with, and the list as it is
 * (its filters, sort, page and ticks) as the way back.
 */
export function useListLinks(siteId: string): { page: (key: string) => string } {
  const pathname = usePathname();
  const params = useSearchParams();
  const query = params.toString();
  return useMemo(() => {
    const here = `${pathname}${query ? `?${query}` : ""}`;
    const shared = new URLSearchParams(sharedSiteQuery(new URLSearchParams(query)).replace(/^\?/, ""));
    return {
      page: (key: string) => {
        const link = new URLSearchParams({ key });
        shared.forEach((value, name) => link.set(name, value));
        if (here.length <= BACK_MOST) link.set(BACK_KEY, here);
        return `${pagesHref(siteId)}/page?${link.toString()}`;
      },
    };
  }, [pathname, query, siteId]);
}

/**
 * Where a page's back row leads: the list it was opened from, as it was, or a pair of pages or a keyword on Insights →
 * Cannibalisation, or Insights → Harmonic Centrality or Freshness, it was opened from (`from` names which, for the row's words); else
 * the list with the dates.
 */
export function usePagesBack(siteId: string): { href: string; from: "pages" | "cannibalisation" | "centrality" | "freshness" } {
  const params = useSearchParams();
  const list = pagesHref(siteId);
  const pairs = `/app/insights/${siteId}/cannibalisation`;
  const back = params.get(BACK_KEY);
  if (back && (back === list || back.startsWith(`${list}?`))) return { href: back, from: "pages" };
  if (back && (back === pairs || back.startsWith(`${pairs}?`) || back.startsWith(`${pairs}/`))) return { href: back, from: "cannibalisation" };
  const map = `/app/insights/${siteId}/centrality`;
  if (back && (back === map || back.startsWith(`${map}?`) || back.startsWith(`${map}/`))) return { href: back, from: "centrality" };
  const ages = `/app/insights/${siteId}/freshness`;
  if (back && (back === ages || back.startsWith(`${ages}?`))) return { href: back, from: "freshness" };
  return { href: `${list}${sharedSiteQuery(params)}`, from: "pages" };
}

/** A link to one part of the page in view, its address kept: a figure box's jump to the list behind its number. */
export function usePartHref(): (part: string) => string {
  const pathname = usePathname();
  const query = useSearchParams().toString();
  return (part) => `${pathname}${query ? `?${query}` : ""}#${part}`;
}

/**
 * From one page's own page, another page's: the same dates, Compare with and way back, another page. An AI answer
 * opened on a page links the website's pages it cited, and each opens here, in Insights.
 */
export function useOtherPageHref(): (page: string) => string {
  const pathname = usePathname();
  const query = useSearchParams().toString();
  return useMemo(() => (page: string) => {
    // Only the dates, Compare with and the way back: this page's searches, orders and table pages aren't the other's.
    const params = new URLSearchParams(query);
    const link = new URLSearchParams({ key: page });
    new URLSearchParams(sharedSiteQuery(params).replace(/^\?/, "")).forEach((value, name) => link.set(name, value));
    const back = params.get(BACK_KEY);
    if (back) link.set(BACK_KEY, back);
    return `${pathname}?${link.toString()}`;
  }, [pathname, query]);
}

/**
 * A keyword's own page in Insights → Pages, opened from a page's part 07 (insights-page-tracked-ranks-plan-2026-12-18.md):
 * the keyword, the page it was opened from, the dates and the page's own way back to the list.
 */
export function useKeywordHref(siteId: string): (keyword: string) => string {
  const query = useSearchParams().toString();
  return useMemo(() => (keyword: string) => {
    const params = new URLSearchParams(query);
    const link = new URLSearchParams({ keyword, key: params.get("key") ?? "/" });
    new URLSearchParams(sharedSiteQuery(params).replace(/^\?/, "")).forEach((value, name) => link.set(name, value));
    const back = params.get(BACK_KEY);
    if (back) link.set(BACK_KEY, back);
    return `${pagesHref(siteId)}/keyword?${link.toString()}`;
  }, [query, siteId]);
}

/**
 * From a keyword's page, a page of the website with the same dates and the way back to the list the keyword's page was
 * reached from, so its back row returns to that list as it was, filters and all (the audit, 18 December 2026). The page
 * the keyword was opened from opens at part 07.
 */
export function useKeywordPageLink(siteId: string): (key?: string) => string {
  const query = useSearchParams().toString();
  return useMemo(() => (key?: string) => {
    const params = new URLSearchParams(query);
    const from = params.get("key") ?? "/";
    const link = new URLSearchParams({ key: key ?? from });
    new URLSearchParams(sharedSiteQuery(params).replace(/^\?/, "")).forEach((value, name) => link.set(name, value));
    const back = params.get(BACK_KEY);
    if (back) link.set(BACK_KEY, back);
    return `${pagesHref(siteId)}/page?${link.toString()}${key === undefined || key === from ? "#ahead" : ""}`;
  }, [query, siteId]);
}

/** From a keyword's page, the page it was opened from: the same dates and that page's own way back to the list. */
export function useKeywordPageBack(siteId: string): string {
  return useKeywordPageLink(siteId)();
}
