"use client";

import { useQuery } from "convex/react";

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { ClassificationEditorPage } from "@/src/app/(dashboard)/_features/classification/ClassificationEditor";
import { SECTION_ICONS } from "../../../_components/websitesSection";
import { ADMIN_CLASSIFICATION_WORDS, classificationListHref } from "./classificationWords";

/**
 * A classification's own page in Admin (docs/plans/active/page-groups-plan.md, decision 6): the shared editor, in
 * Admin's words, for the website as Admin reads it. Settings has the same editor for a company admin's own websites
 * (clients-mix-build-plan-2026-12-05.md).
 */
export function ClassificationEditor({ companyId, companyWebsiteId, classificationId }: {
  companyId: Id<"companies">;
  companyWebsiteId: Id<"companyWebsites">;
  classificationId: Id<"pageClassifications"> | null;
}) {
  const header = useQuery(api.websiteClientView.getSiteHeader, { companyWebsiteId });
  const Icon = SECTION_ICONS.classification;
  return (
    <ClassificationEditorPage
      companyWebsiteId={companyWebsiteId}
      classificationId={classificationId}
      site={header === undefined ? undefined : header === null ? null : { host: header.displayHost, owned: header.relationship === "OWNED" }}
      listHref={classificationListHref(companyId, companyWebsiteId)}
      words={ADMIN_CLASSIFICATION_WORDS}
      icon={<Icon className="h-6 w-6 text-brand" />}
    />
  );
}
