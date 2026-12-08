"use client";

import { useParams } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { InsightsWebsite } from "../../_components/InsightsWebsite";
import { TopicsProvider } from "../../_components/TopicsContext";

/**
 * Every Topics screen of a website: the app's top bar, as Reports and the other sections draw it, then the page. Each
 * reads the website's newest topic build once, through the same model, once the website is known to be the company's.
 */
export default function TopicsLayout({ children }: { children: React.ReactNode }) {
  const { siteId } = useParams<{ siteId: string }>();
  const websites = useQuery(api.topicScreens.topicWebsites, {});
  return (
    <InsightsWebsite websites={websites}>
      <TopicsProvider siteId={siteId as Id<"companyWebsites">}>{children}</TopicsProvider>
    </InsightsWebsite>
  );
}
