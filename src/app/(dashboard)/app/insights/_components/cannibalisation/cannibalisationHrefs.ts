"use client";

import { useMemo } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import type { Id } from "@/convex/_generated/dataModel";
import { BACK_KEY, sharedSiteQuery } from "../../../sites/_components/useSiteParam";
import { BACK_MOST } from "../pages/pagesHrefs";

type Site = Id<"companyWebsites"> | string;

/**
 * Where each Insights → Cannibalisation screen opens (insights-cannibalisation-plan-2026-12-16.md, "What it is"): the
 * menu's front, a website's pairs of pages, a pair's own page and a keyword they share, each page named by its key
 * (`pageKey` in convex/insightsPagesRead.ts). Every click on them stays inside Insights.
 */
export const cannibalisationFront = "/app/insights/cannibalisation";
export const cannibalisationHref = (siteId: Site) => `/app/insights/${siteId}/cannibalisation`;


/** The address's own query without the screen's search, filters, sort, page and ticks: the dates and the website only. */
function sharedOf(query: string): URLSearchParams {
  return new URLSearchParams(sharedSiteQuery(new URLSearchParams(query)).replace(/^\?/, ""));
}

/**
 * Links from the screen in view: to a pair's page, to a keyword they share, and to a page's own Insights page, each with
 * the dates, and the screen as it is (its search, filters, sort, page and ticks) as the way back.
 */
export function useCannibalisationLinks(siteId: string): {
  pair: (a: string, b: string) => string;
  keyword: (a: string, b: string, keyword: string) => string;
} {
  const pathname = usePathname();
  const params = useSearchParams();
  const query = params.toString();
  return useMemo(() => {
    const here = `${pathname}${query ? `?${query}` : ""}`;
    const shared = sharedOf(query);
    const link = (path: string, own: Record<string, string>) => {
      const next = new URLSearchParams(own);
      shared.forEach((value, name) => next.set(name, value));
      if (here.length <= BACK_MOST) next.set(BACK_KEY, here);
      return `${cannibalisationHref(siteId)}${path}?${next.toString()}`;
    };
    return {
      pair: (a, b) => link("/pair", { a, b }),
      keyword: (a, b, keyword) => link("/keyword", { a, b, keyword }),
    };
  }, [pathname, query, siteId]);
}

/** Where a page's back row leads: the screen it was opened from, as it was, or else `fallback` with the dates. */
export function useCannibalisationBack(fallback: string): string {
  const params = useSearchParams();
  const back = params.get(BACK_KEY);
  const base = fallback.split("?")[0];
  return back && (back === base || back.startsWith(`${base}?`)) ? back : `${fallback}${fallback.includes("?") ? `&${sharedSiteQuery(params).replace(/^\?/, "")}` : sharedSiteQuery(params)}`;
}
