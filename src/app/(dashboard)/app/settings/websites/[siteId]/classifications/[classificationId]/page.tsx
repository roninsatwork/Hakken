"use client";

import { useParams } from "next/navigation";
import type { Id } from "@/convex/_generated/dataModel";
import { SettingsClassificationEditor } from "../../_components/SettingsClassificationEditor";

/** One Classification's own page: its name, type, description, rules and pages. */
export default function ClassificationPage() {
  const params = useParams<{ siteId: string; classificationId: string }>();
  return <SettingsClassificationEditor siteId={params.siteId as Id<"companyWebsites">} classificationId={params.classificationId as Id<"pageClassifications">} />;
}
