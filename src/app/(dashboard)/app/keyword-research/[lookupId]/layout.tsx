"use client";

import type { ReactNode } from "react";
import { TextSearch } from "lucide-react";
import { useTranslations } from "next-intl";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import Header from "@/src/ui/components/layout/Header";
import { BackRow } from "@/src/ui/components/screens/PageHeader";
import { PAST_LOOKUPS_HREF, useLookupOverview } from "../_components/useLookup";
import { LoadingBlock } from "@/src/ui/components/screens/LoadingBlock";

/**
 * One lookup's pages: the keyword's own page, Google's results and a result's page, a page for each kind of idea, What
 * the AI says and a platform's answer (keyword-research-four-pages-plan-2026-12-03.md). Each draws Keyword research's
 * frame itself, so this only waits for the lookup, and reads one that is not the company's as one not found.
 */
export default function LookupLayout({ children }: { children: ReactNode }) {
  const t = useTranslations("keywordResearch.lookup");
  const lookup = useLookupOverview();

  if (lookup === undefined) {
    return (
      <>
        <Header />
        <LoadingBlock className="h-24" />
      </>
    );
  }

  if (lookup === null) {
    return (
      <>
        <Header />
        <div className="flex flex-col gap-9 pb-8">
          <BackRow label={t("back")} href={PAST_LOOKUPS_HREF} />
          <HakkenEmptyState icon={TextSearch} title={t("notFoundTitle")} description={t("notFoundBody")} />
        </div>
      </>
    );
  }

  return <>{children}</>;
}
