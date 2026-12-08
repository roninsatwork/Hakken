"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { AccessLevelProvider } from "@/src/ui/components/screens/AccessLevel";
import { TrackingInSettingsContext } from "../../../../_components/trackingPaths";

/**
 * Settings → Your websites → a website → What's tracked: copies of Visibility's Tracked searches and Tracked websites and
 * Generative Search's Tracked questions, with their add, track, move and change pages, inside the website's Settings
 * (Anthony, 5 December 2026: "we need to stay inside the section", then "copy them, don't move them"). The pages are the
 * same files as there, so the two never drift, and stay where they were. Here every link stays in Settings and no eye is
 * drawn (`trackingPaths.ts`). Anyone in the company changes what's tracked, as in Visibility and Generative Search, but
 * people who can only read; the backend refuses them whatever a screen shows. Each page closes with its own section
 * (`TrackedSectionGate.tsx`).
 */
export default function SettingsTrackedLayout({ children }: { children: React.ReactNode }) {
  const me = useQuery(api.users.getMe);
  return (
    <AccessLevelProvider role={me?.role} policy="app">
      <TrackingInSettingsContext.Provider value>
        {children}
      </TrackingInSettingsContext.Provider>
    </AccessLevelProvider>
  );
}
