"use client";

import { CapabilityGate } from "../_components/CapabilityGate";
import { MENU_FEATURES } from "@/convex/utils/coreModules";

/**
 * Insights closes when it's switched off for the company, for everyone or for the company alone, as the other
 * sections do: its pages send people to the Dashboard.
 */
export default function InsightsLayout({ children }: { children: React.ReactNode }) {
  return <CapabilityGate moduleKey={MENU_FEATURES.insights}>{children}</CapabilityGate>;
}
