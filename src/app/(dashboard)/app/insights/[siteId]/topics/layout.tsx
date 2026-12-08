"use client";

import { useParams } from "next/navigation";
import type { Id } from "@/convex/_generated/dataModel";
import { TopicsProvider } from "../../_components/TopicsContext";

/** Every Topics screen of a website reads its newest topic build once, through the same model. */
export default function TopicsLayout({ children }: { children: React.ReactNode }) {
  const { siteId } = useParams<{ siteId: string }>();
  return <TopicsProvider siteId={siteId as Id<"companyWebsites">}>{children}</TopicsProvider>;
}
