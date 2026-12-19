"use client";

import { MENU_FEATURES } from "@/convex/utils/coreModules";
import { CapabilityGate } from "../../../../_components/CapabilityGate";

/**
 * Key topics, with its add and change pages: closed while Insights is switched off, as only Insights uses them
 * (docs/plans/active/key-topics-hidden-without-insights-plan-2026-12-19.md). The side menu leaves it out then.
 */
export default function KeyTopicsLayout({ children }: { children: React.ReactNode }) {
  return <CapabilityGate moduleKey={MENU_FEATURES.insights}>{children}</CapabilityGate>;
}
