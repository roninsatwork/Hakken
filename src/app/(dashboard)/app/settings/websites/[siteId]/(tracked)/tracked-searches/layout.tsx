"use client";

import { MENU_FEATURES } from "@/convex/utils/coreModules";
import { TrackedSectionGate } from "../TrackedSectionGate";

/** Settings' copy of Tracked searches, with its Add a search page: closed while Visibility is switched off. */
export default function SettingsTrackedSearchesLayout({ children }: { children: React.ReactNode }) {
  return <TrackedSectionGate section={MENU_FEATURES.visibility}>{children}</TrackedSectionGate>;
}
