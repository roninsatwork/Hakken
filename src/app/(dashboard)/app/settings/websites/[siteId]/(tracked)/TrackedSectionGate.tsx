"use client";

import { openingOn, openingPeriod, ukDay } from "@/convex/utils/calendarPeriods";
import { CapabilityGate } from "../../../../_components/CapabilityGate";
import { OpeningPeriodContext } from "../../../../sites/_components/useCalendarPeriod";
import { useSite } from "../../../../sites/_components/useSite";

/**
 * A tracked page's copy inside a website's Settings, closed with its section: Tracked searches and Tracked websites are
 * Visibility's, Tracked questions Generative Search's. They read that section's figures, which the server refuses while
 * the section is switched off for the company (docs/plans/active/features-switches-plan-2026-11-21.md), so the copy sends
 * people to the Dashboard then, as the section's own pages do, and the side menu leaves it out.
 */
export function TrackedSectionGate({ section, children }: { section: string; children: React.ReactNode }) {
  return (
    <CapabilityGate moduleKey={section}>
      <SitePeriod>{children}</SitePeriod>
    </CapabilityGate>
  );
}

/** This month once the website's checks have a day of it, as in Visibility, for the figures that read a period. */
function SitePeriod({ children }: { children: React.ReactNode }) {
  const site = useSite();
  return <OpeningPeriodContext.Provider value={site ? openingPeriod(site.latestDay, site.heldFrom, ukDay()) : openingOn(ukDay())}>{children}</OpeningPeriodContext.Provider>;
}
