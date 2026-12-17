"use client";

import Link from "next/link";
import { Button, buttonClasses } from "@/src/ui/components/screens/Button";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

export function getSafeCompanyAiReturnTo(
  returnTo: string | null | undefined,
  companyId: string,
  fallbackHref: string
) {
  if (!returnTo) return fallbackHref;
  if (returnTo.includes("://") || returnTo.startsWith("//")) return fallbackHref;
  const companyPrefix = `/admin/companies/${companyId}`;
  return returnTo.startsWith(companyPrefix) ? returnTo : fallbackHref;
}

/**
 * The same guard for the platform's own AI screens, which have no company in
 * their address. A returnTo is a value from the address bar, so it may only
 * ever send the reader back inside /admin/ai.
 */
export function getSafeGlobalAiReturnTo(
  returnTo: string | null | undefined,
  fallbackHref: string
) {
  if (!returnTo) return fallbackHref;
  if (returnTo.includes("://") || returnTo.startsWith("//")) return fallbackHref;
  return returnTo.startsWith("/admin/ai") ? returnTo : fallbackHref;
}

type CompanyAiFormPageHeaderProps = {
  backHref: string;
  title: string;
  description: string;
  icon: ReactNode;
};

export function CompanyAiFormPageHeader({
  backHref,
  title,
  description,
  icon,
}: CompanyAiFormPageHeaderProps) {
  const t = useTranslations("common");
  // The kit's record header: the quiet way back on its own row, then the title block (the new look; it was a rounded
  // back button over a hand-written title).
  return <DetailHeader back={{ label: t("back"), href: backHref }} icon={icon} title={title} description={description} />;
}

type CompanyAiFormActionsProps = {
  backHref: string;
  submitLabel: string;
  isSubmitting: boolean;
};

export function CompanyAiFormActions({
  backHref,
  submitLabel,
  isSubmitting,
}: CompanyAiFormActionsProps) {
  const t = useTranslations("common");
  return (
    <div className="flex flex-col-reverse gap-3 border-t border-line pt-5 sm:flex-row sm:justify-end">
      <Link href={backHref} className={buttonClasses("outline")}>
        {t("cancel")}
      </Link>
      <Button variant="brand" type="submit" disabled={isSubmitting}>
        {submitLabel}
      </Button>
    </div>
  );
}
