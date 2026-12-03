"use client";

import { useEffect } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";

/**
 * A website's competitors and their content gaps (keyword-research-four-pages-plan-2026-12-03.md, Competitors and a
 * competitor's own page): the keywords each ranks for that the website doesn't, from Content gap, what Visibility
 * already holds, so nothing is bought.
 */

/** A competitor's gap, for the website it is measured against. */
export const competitorHref = (rivalSiteId: string, siteId: string) => `/app/keyword-research/competitor/${rivalSiteId}?site=${siteId}`;

/**
 * The website's competitors' gaps, asking Websites to prepare its gap list
 * the first time it is wanted — as Content gap does — and reading it once it
 * is there. Building the list buys nothing.
 */
export function useCompetitorStarts(siteId: Id<"companyWebsites"> | null) {
  const starts = useQuery(api.keywordResearchCompetitors.competitorStarts, siteId ? { siteId } : "skip");
  usePreparedGap(siteId, starts?.preparing === true);
  return starts;
}

/** While a website's gap list is not there yet, ask for it to be built — once a visit; a failure leaves the waiting state. */
export function usePreparedGap(siteId: Id<"companyWebsites"> | null, preparing: boolean) {
  const ensure = useMutation(api.siteListCopyBuilders.ensureSiteListCopy);
  useEffect(() => {
    if (!preparing || !siteId) return;
    void ensure({ siteId, list: "gap" }).catch(() => undefined);
  }, [preparing, siteId, ensure]);
}
