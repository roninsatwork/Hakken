"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { ArrowUpRight, TextSearch } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import { lookUpEye } from "@/convex/utils/sees/eyeData/keywordResearch";
import { researchStartSees } from "@/convex/utils/sees/research";
import { formatDate } from "@/src/lib/dates";
import { ChartCard } from "@/src/ui/components/screens/ChartCard";
import { CompactList } from "@/src/ui/components/screens/CompactList";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { LookUpCard } from "./_components/LookUpCard";
import { ResearchFrame } from "./_components/ResearchFrame";
import { FigureCell } from "./_components/ResearchCells";
import { ResearchSees, useResearchNames } from "./_components/ResearchSees";
import { PAST_LOOKUPS_HREF, lookupHref } from "./_components/useLookup";

type Lookup = FunctionReturnType<typeof api.keywordResearch.pastLookups>[number];

/** How many of the newest lookups Look up lists under its box. */
const RECENT = 5;

/**
 * Keyword research → Look up (board LookUp2 of keyword-research-four-pages-plan-2026-12-03.md): What Hakken sees of
 * the lookups so far, one search line, the country and the website as chips, what it costs, then the last few lookups
 * to go back to. The page's one job; past
 * lookups, competitors and research lists each have a page of their own in the menu beside it. A read-only account
 * sees no box that buys anything, only its last lookups.
 */
export default function KeywordResearchPage() {
  const t = useTranslations("keywordResearch");
  const setup = useQuery(api.keywordResearch.researchSetup, {});
  const lookups = useQuery(api.keywordResearch.pastLookups, {});
  const lists = useQuery(api.keywordResearch.researchLists, {});
  // The website a lookup is measured against: the company's first, until another is chosen.
  const [chosenSite, setSiteId] = useState<string | null>(null);
  const siteId = chosenSite ?? setup?.websites[0]?.siteId ?? "";
  const recent = lookups?.slice(0, RECENT) ?? [];
  const names = useResearchNames();

  return (
    <ResearchFrame
      current="lookUp"
      header={<PageHeader divider icon={<TextSearch className="h-6 w-6 text-brand" />} title={t("lookUp.title")} description={t("lookUp.description")} />}
    >
      <ResearchSees screen="start" seen={lookups && lists && researchStartSees(lookups, lists)} eye="lookUp" data={lookups && lists ? lookUpEye(lookups, lists, names) : undefined} />
      {setup && setup.canLookUp ? <LookUpCard setup={setup} siteId={siteId} onSiteId={setSiteId} /> : null}
      {recent.length > 0 ? (
        <>
          <ChartCard title={t("recent.title")} hint={t("recent.hint")}>
            <CompactList<Lookup>
              rows={recent}
              rowKey={(row) => row.lookupId}
              searchText={(row) => row.keyword}
              rowLink={{ href: (row) => lookupHref(row.lookupId), label: (row) => row.keyword }}
              empty={t("past.empty")}
              columns={[
                { key: "keyword", header: t("columns.keyword"), cell: (row) => <span className="block truncate text-[13px] text-foreground">{row.keyword}</span> },
                { key: "volume", header: <span title={t("columns.volumeHover")}>{t("columns.volume")}</span>, align: "right", cell: (row) => <FigureCell value={row.volume} /> },
                { key: "when", header: t("columns.lookedUp"), align: "right", cell: (row) => <span className="font-mono text-[12px] tabular-nums text-secondary">{formatDate(row.openedAt)}</span> },
              ]}
            />
          </ChartCard>
          <Link href={PAST_LOOKUPS_HREF} className="inline-flex items-center gap-1.5 text-[13px] text-secondary hover:text-foreground">
            {t("recent.more")}
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </>
      ) : null}
    </ResearchFrame>
  );
}
