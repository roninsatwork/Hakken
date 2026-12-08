"use client";

import { useQuery } from "convex/react";
import { Tags } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { ClassificationEditorPage } from "@/src/app/(dashboard)/_features/classification/ClassificationEditor";
import { SETTINGS_CLASSIFICATION_WORDS } from "./settingsWords";

/**
 * A Classification's own page in Settings, new or saved (clients-mix-build-plan-2026-12-05.md; drawn as
 * `look/mixClassEdit-1440.png`): Admin's editor, in Settings' words, for one of the company's own websites.
 */
export function SettingsClassificationEditor({ siteId, classificationId }: { siteId: Id<"companyWebsites">; classificationId: Id<"pageClassifications"> | null }) {
  const site = useQuery(api.websiteSettings.mySite, { siteId });
  return (
    <ClassificationEditorPage
      companyWebsiteId={siteId}
      classificationId={classificationId}
      site={site === undefined ? undefined : { host: site.host, owned: true }}
      listHref={`/app/settings/websites/${siteId}/classifications`}
      words={SETTINGS_CLASSIFICATION_WORDS}
      icon={<Tags className="h-6 w-6 text-brand" />}
    />
  );
}
