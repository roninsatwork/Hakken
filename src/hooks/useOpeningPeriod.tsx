"use client";

import { createContext, useContext, type ReactNode } from "react";
import { OPENING_PERIOD, openingOn, ukDay, type MenuPeriod } from "@/convex/utils/calendarPeriods";

/**
 * The period a website's screens open on, set by its section's layout from the days its source has sent
 * (`openingPeriod`): This month once the source has a day of it, else Last month (Anthony, 17 December 2026: "we need
 * this compontent to degault to this month everywhere"). Every reader of the Dates menu takes it from here, so the
 * menu, the address, the figures and the eye agree. A screen with no source of its own sets it too: Insights' layout,
 * the Dashboard and Settings (`OpensOnThisMonth`). With none set, as a test that draws a page without its layout,
 * Last month.
 */
export const OpeningPeriodContext = createContext<MenuPeriod>(OPENING_PERIOD);

/** The period this screen opens on. */
export function useOpeningPeriod(): MenuPeriod {
  return useContext(OpeningPeriodContext);
}

/** Opens what's inside on This month, or Last month on the 1st (`openingOn`): for screens with no one source. */
export function OpensOnThisMonth({ children }: { children: ReactNode }) {
  return <OpeningPeriodContext.Provider value={openingOn(ukDay())}>{children}</OpeningPeriodContext.Provider>;
}
