"use client";

import { useTranslations } from "next-intl";
import { useSiteId } from "./useSite";

/**
 * Where a Backlinks screen's "Do first" steps should point first (backlinks-charts-plan-2026-12-01.md): the referring
 * domains that stopped linking, the broken backlinks, and the competitors side by side. Without these the writer took the
 * menu's nearest names: Organic search's New and lost, which counts keywords, for lost backlinks, and Reviews' Against
 * rivals for finding new websites to link (1 December 2026, a real press on Ronins' website).
 */
export function useBacklinkStepLinks(): Array<{ label: string; href: string }> {
  const siteId = useSiteId();
  const t = useTranslations("sites.menu.pages");
  const tl = useTranslations("sites.linkLists");
  const base = `/app/sites/${siteId}`;
  return [
    { label: `${t("backlinksDomains")}: ${tl("statuses.LOST")}`, href: `${base}/backlinks/domains?status=LOST` },
    { label: t("backlinksBroken"), href: `${base}/backlinks/broken` },
    { label: t("competitorsSideBySide"), href: `${base}/competitors` },
  ];
}
