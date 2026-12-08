"use client";

import { useParams } from "next/navigation";
import type { Id } from "@/convex/_generated/dataModel";
import { SettingsClassificationEditor } from "../../_components/SettingsClassificationEditor";

/** A new Classification, on a page of its own: it has fields, so never a pop-up. */
export default function NewClassificationPage() {
  const siteId = useParams<{ siteId: string }>().siteId as Id<"companyWebsites">;
  return <SettingsClassificationEditor siteId={siteId} classificationId={null} />;
}
