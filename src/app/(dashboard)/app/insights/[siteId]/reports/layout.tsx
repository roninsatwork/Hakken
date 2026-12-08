"use client";

import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { InsightsWebsite } from "../../_components/InsightsWebsite";

/**
 * Every Reports screen of a website: the app's top bar, then the page's column, as the other sections draw them, once
 * the website is known to be one the company owns.
 */
export default function ReportsLayout({ children }: { children: React.ReactNode }) {
  const websites = useQuery(api.seoReportReads.reportWebsites, {});
  return (
    <InsightsWebsite websites={websites}>
      <div className="flex flex-col gap-6 pb-8">{children}</div>
    </InsightsWebsite>
  );
}
