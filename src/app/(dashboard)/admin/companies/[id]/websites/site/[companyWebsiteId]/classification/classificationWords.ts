"use client";

import { useClassificationWords as useSharedWords } from "@/src/app/(dashboard)/_features/classification/classificationWords";
import { siteBase } from "../siteView";

export { LINE_KINDS, useClassificationTypes, type ClassificationType, type LineKind } from "@/src/app/(dashboard)/_features/classification/classificationWords";

/** Admin's words for the Page classification screens. */
export const ADMIN_CLASSIFICATION_WORDS = "admin.siteView.classification";

/** Where a website's Page classification lives; a classification's own page is under it, and a new one's at `/new`. */
export function classificationBase(companyId: string, companyWebsiteId: string): string {
  return `${siteBase(companyId, companyWebsiteId)}/classification`;
}

/** The Classifications view, where a classification's own page goes back to. */
export function classificationListHref(companyId: string, companyWebsiteId: string): string {
  return `${classificationBase(companyId, companyWebsiteId)}?view=classifications`;
}

/** The shared words, in Admin's own. */
export function useClassificationWords() {
  return useSharedWords(ADMIN_CLASSIFICATION_WORDS);
}
