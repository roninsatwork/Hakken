"use client";

import { MENU_FEATURES } from "@/convex/utils/coreModules";
import { TrackedSectionGate } from "../TrackedSectionGate";

/** Settings' copy of Tracked websites, with its Track a website and Move pages: closed while Visibility is switched off. */
export default function SettingsTrackedWebsitesLayout({ children }: { children: React.ReactNode }) {
  return <TrackedSectionGate section={MENU_FEATURES.visibility}>{children}</TrackedSectionGate>;
}
