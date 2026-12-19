"use client";

import { CapabilityGate } from "../_components/CapabilityGate";
import { MENU_FEATURES } from "@/convex/utils/coreModules";
import { OpensOnThisMonth } from "@/src/hooks/useOpeningPeriod";

/**
 * Insights closes when it's switched off for the company, for everyone or for the company alone, as the other
 * sections do: its pages send people to the Dashboard.
 */
export default function InsightsLayout({ children }: { children: React.ReactNode }) {
  // Its Dates menus open on This month, as every screen's does (Anthony, 17 December 2026).
  return <CapabilityGate moduleKey={MENU_FEATURES.insights}><OpensOnThisMonth>{children}</OpensOnThisMonth></CapabilityGate>;
}
