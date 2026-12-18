"use client";

import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { backTarget } from "./analyticsBack";

/**
 * A record screen's Back: the screen it was opened from, as it was (`from`, landing-pages-flow-plan.md LF9), named
 * by its menu name or the channel or event it showed; else `fallback`. A page's own screen, an event and a group of
 * visitors share it (17 December 2026), so an event opened from Connection goes back to Connection, and a group goes
 * back to Visits on the same table page, sort and search.
 */
export function useBackTo(siteId: string, fallback: { label: string; href: string }): { label: string; href: string } {
  const back = backTarget(useSearchParams().get("from"));
  const tm = useTranslations("googleAnalytics.menu");
  const tp = useTranslations("googleAnalytics.page");
  if (!back) return fallback;
  const label = back.screen === "page" ? tp("backToPage")
    : back.screen === "conversionPages" ? tp("backToConversionPages")
      : back.screen === "channel" ? back.name ?? tm("channels")
        : back.screen === "event" ? back.name ?? tm("events")
          : tm(back.screen);
  return { label, href: `/app/analytics/${siteId}/${back.path}` };
}
