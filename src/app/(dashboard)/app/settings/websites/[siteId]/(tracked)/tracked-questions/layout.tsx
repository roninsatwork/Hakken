"use client";

import { MENU_FEATURES } from "@/convex/utils/coreModules";
import { TrackedSectionGate } from "../TrackedSectionGate";

/** Settings' copy of Tracked questions, with its Add and Change pages: closed while Generative Search is switched off. */
export default function SettingsTrackedQuestionsLayout({ children }: { children: React.ReactNode }) {
  return <TrackedSectionGate section={MENU_FEATURES.generativeSearch}>{children}</TrackedSectionGate>;
}
