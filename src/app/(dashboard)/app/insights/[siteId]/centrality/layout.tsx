"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { InsightsWebsite } from "../../_components/InsightsWebsite";

/**
 * Every Insights → Harmonic Centrality screen of a website (internal-links-build-plan-2026-12-19.md): the app's top bar
 * and the eye, then the page, once the website is known to be one the company owns.
 */
export default function InsightsCentralityLayout({ children }: { children: React.ReactNode }) {
  const websites = useQuery(api.topicScreens.topicWebsites, {});
  return <InsightsWebsite websites={websites}>{children}</InsightsWebsite>;
}
