"use client";

import { useMemo } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import type { Id } from "@/convex/_generated/dataModel";
import type { Age } from "@/convex/utils/freshness";

/** Where Insights → Freshness opens for a website (sitemap-and-freshness-plan-2026-12-18.md). */
export const freshnessHref = (siteId: Id<"companyWebsites"> | string) => `/app/insights/${siteId}/freshness`;

/** The address keys of the table's ages and its order. */
export const AGE_KEY = "age";
const TABLE_KEYS = [AGE_KEY, "sort", "dir", "q", "p"];

/**
 * The page in view with its table narrowed to some ages, in a heading's order, its dates and chart as they are: what a box
 * opens, the pages behind its number.
 */
export function useAgeHref(): (ages: readonly Age[], sort: string) => string {
  const pathname = usePathname();
  const query = useSearchParams().toString();
  return useMemo(() => (ages: readonly Age[], sort: string) => {
    const params = new URLSearchParams(query);
    for (const key of TABLE_KEYS) params.delete(key);
    params.set(AGE_KEY, ages.join(","));
    params.set("sort", sort);
    return `${pathname}?${params.toString()}#pages`;
  }, [pathname, query]);
}
