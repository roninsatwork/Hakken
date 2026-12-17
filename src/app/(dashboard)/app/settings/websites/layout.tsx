"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import Header from "@/src/ui/components/layout/Header";
import { AccessLevelProvider } from "@/src/ui/components/screens/AccessLevel";
import { LoadingBlock } from "@/src/ui/components/screens/LoadingBlock";

/**
 * Settings → Your websites, and each website's own pages (docs/plans/active/clients-mix-build-plan-2026-12-05.md).
 * Everyone in the company sees them (Anthony, 5 December 2026: "i want all users to be able to see this"), and only the
 * company's admin sees the save buttons (`AccessLevelProvider`'s admin rule). The backend refuses anyone else's change
 * whatever a screen shows.
 */
export default function YourWebsitesLayout({ children }: { children: React.ReactNode }) {
  const me = useQuery(api.users.getMe);
  return (
    <AccessLevelProvider role={me?.role}>
      <Header />
      <div className="flex w-full flex-col gap-6 pb-12">
        {me === undefined ? <LoadingBlock className="h-24" /> : children}
      </div>
    </AccessLevelProvider>
  );
}
