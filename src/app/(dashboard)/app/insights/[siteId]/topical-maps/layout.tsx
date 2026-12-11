"use client";

import { useParams } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { InsightsWebsite } from "../../_components/InsightsWebsite";
import { MapsProvider } from "../../_components/maps/MapsContext";

/**
 * Every Topical Maps screen of a website: the app's top bar, then the page. Each reads the website's newest map once,
 * through the same model, once the website is known to be the company's.
 */
export default function TopicalMapsLayout({ children }: { children: React.ReactNode }) {
  const { siteId } = useParams<{ siteId: string }>();
  const websites = useQuery(api.topicScreens.topicWebsites, {});
  return (
    <InsightsWebsite websites={websites}>
      <MapsProvider siteId={siteId as Id<"companyWebsites">}>{children}</MapsProvider>
    </InsightsWebsite>
  );
}
