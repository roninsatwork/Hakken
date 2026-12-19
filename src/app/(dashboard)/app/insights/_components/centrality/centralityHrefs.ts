"use client";

import { useMemo } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import type { Id } from "@/convex/_generated/dataModel";
import { BACK_KEY, sharedSiteQuery } from "../../../sites/_components/useSiteParam";
import { BACK_MOST, pagesHref } from "../pages/pagesHrefs";

type Site = Id<"companyWebsites"> | string;

/**
 * Where each Insights → Harmonic Centrality screen opens (internal-links-build-plan-2026-12-19.md, phases 4 and 5): the
 * menu's front, a website's map of every page, one group of a big website's pages, and the pages a box opens. Every
 * click on them stays inside Insights.
 */
export const centralityFront = "/app/insights/centrality";
/** A website's map, with a page picked on it when one is named. */
export const centralityHref = (siteId: Site, page?: string) => `/app/insights/${siteId}/centrality${page ? `?page=${encodeURIComponent(page)}` : ""}`;

/** A big website's group with a page picked on its map, with no way back of its own: its back row leads to the groups. */
export const groupHref = (siteId: Site, kind: string, page: string) => `${centralityHref(siteId)}/group?group=${encodeURIComponent(kind)}&page=${encodeURIComponent(page)}`;

/** The pages a box on a big website opens, by their clicks from home. */
export const DEPTH_LISTS = ["every", "one", "some", "many"] as const;
export type DepthList = (typeof DEPTH_LISTS)[number];

/** Links from the screen in view, each with this screen as it is, its search, filters, sort and page, as the way back. */
export function useCentralityLinks(siteId: string): { page: (key: string) => string; group: (kind: string, page?: string) => string; list: (which: DepthList) => string } {
  const pathname = usePathname();
  const params = useSearchParams();
  const query = params.toString();
  return useMemo(() => {
    const here = `${pathname}${query ? `?${query}` : ""}`;
    const shared = new URLSearchParams(sharedSiteQuery(new URLSearchParams(query)).replace(/^\?/, ""));
    const link = (path: string, own: Record<string, string>) => {
      const next = new URLSearchParams(own);
      shared.forEach((value, name) => next.set(name, value));
      if (here.length <= BACK_MOST) next.set(BACK_KEY, here);
      return `${path}?${next.toString()}`;
    };
    return {
      page: (key) => link(`${pagesHref(siteId)}/page`, { key }),
      group: (kind, page) => link(`${centralityHref(siteId)}/group`, { group: kind, ...(page ? { page } : {}) }),
      list: (which) => link(`${centralityHref(siteId)}/list`, { show: which }),
    };
  }, [pathname, query, siteId]);
}

/** Where a group's or a list's back row leads: the screen it was opened from, as it was, or else the website's map. */
export function useCentralityBack(siteId: string): string {
  const params = useSearchParams();
  const back = params.get(BACK_KEY);
  const base = centralityHref(siteId);
  return back && (back === base || back.startsWith(`${base}?`) || back.startsWith(`${base}/`)) ? back : `${base}${sharedSiteQuery(params)}`;
}
