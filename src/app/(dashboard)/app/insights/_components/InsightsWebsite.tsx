"use client";

import type { ReactNode } from "react";
import { useParams } from "next/navigation";
import { Globe } from "lucide-react";
import { useTranslations } from "next-intl";
import type { Id } from "@/convex/_generated/dataModel";
import Header from "@/src/ui/components/layout/Header";
import { SeesStandIn } from "@/src/ui/components/screens/SeesStandIn";
import { WebsiteNotFound, useWebsiteWasOpen } from "../../_components/WebsiteNotFound";

/**
 * One website's Insights screens (Topics, Reports): the app's top bar, then the page, once the website in the address is
 * one the company owns. A website it doesn't hold, a tracked one, one removed since, or an address cut short says "Website
 * not found", as every other section's website screens do, where the page's reads used to throw it to the error screen.
 * `websites` is the section's own list of the company's websites, undefined while it loads.
 *
 * Every page has the eye and Ask Hakken (insights-vision-2026-12-06.md, rule 5): the stand-in the other sections' layouts
 * draw, with the chat, which a page with its own findings replaces (Topics, Every topic, a group, a topic, a report).
 */
export function InsightsWebsite({ websites, children }: { websites: ReadonlyArray<{ siteId: string }> | undefined; children: ReactNode }) {
  const t = useTranslations("insights.site");
  const { siteId } = useParams<{ siteId: string }>();
  const found = websites?.some((website) => website.siteId === siteId) ?? false;
  const wasOpen = useWebsiteWasOpen(siteId, found);
  return (
    <>
      <Header />
      {found && <SeesStandIn section="insights" siteId={siteId as Id<"companyWebsites">} />}
      {websites === undefined ? null : found ? children : (
        <WebsiteNotFound siteId={siteId} wasOpen={wasOpen} icon={Globe} title={t("notFoundTitle")} description={t("notFoundDescription")} />
      )}
    </>
  );
}
