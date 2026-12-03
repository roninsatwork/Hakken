"use client";

import type { ReactNode } from "react";
import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import Header from "@/src/ui/components/layout/Header";
import { formatNumber } from "../../sites/_components/siteFormat";
import { SectionMenu, type SectionMenuItem } from "../../_components/SectionMenu";
import { COMPETITORS_HREF, KEYWORD_RESEARCH_HREF, LISTS_HREF, PAST_LOOKUPS_HREF } from "./useLookup";

/**
 * Every Keyword research page's frame (keyword-research-four-pages-plan-2026-12-03.md; Anthony, 2 December 2026: "the
 * page is doing too much, we need to make the UX better and move this into multiple screens"): the page's own header,
 * then Keyword research's menu beside the page, as Usage and Google Analytics lay theirs out. A competitor's and a
 * list's own pages sit in it too, their menu item lit.
 */

export type ResearchPage = "lookUp" | "past" | "competitors" | "lists";

export function ResearchFrame({ current, header, children }: { current: ResearchPage; header: ReactNode; children: ReactNode }) {
  return (
    <>
      <Header />
      <div className="flex flex-col gap-6 pb-8">
        {header}
        {/* Beside the page only from 1,280 wide, as Usage's menu: under that it left the tables too narrow. */}
        <div className="grid grid-cols-1 gap-8 xl:grid-cols-[240px_minmax(0,1fr)]">
          <aside className="xl:sticky xl:top-4 xl:self-start">
            <ResearchMenu current={current} />
          </aside>
          <section className="flex min-w-0 flex-col gap-6">{children}</section>
        </div>
      </div>
    </>
  );
}

/** Keyword research's menu: its four pages, with how many lookups, competitors and lists each holds. */
function ResearchMenu({ current }: { current: ResearchPage }) {
  const t = useTranslations("keywordResearch");
  const setup = useQuery(api.keywordResearch.researchSetup, {});
  const lookups = useQuery(api.keywordResearch.pastLookups, {});
  const lists = useQuery(api.keywordResearch.researchLists, {});
  // Competitors are the first website's, as the Competitors page shows them.
  const siteId = (setup?.websites[0]?.siteId ?? null) as Id<"companyWebsites"> | null;
  const starts = useQuery(api.keywordResearchCompetitors.competitorStarts, siteId ? { siteId } : "skip");
  const count = (rows: readonly unknown[] | undefined) => (rows ? formatNumber(rows.length) : null);
  const items: SectionMenuItem[] = [
    { id: "lookUp", label: t("lookUp.title"), href: KEYWORD_RESEARCH_HREF },
    { id: "past", label: t("past.title"), href: PAST_LOOKUPS_HREF, count: count(lookups) },
    { id: "competitors", label: t("competitors.title"), href: COMPETITORS_HREF, count: count(starts?.rivals) },
    { id: "lists", label: t("lists.title"), href: LISTS_HREF, count: count(lists) },
  ];
  return (
    <SectionMenu
      label={t("title")}
      currentId={current}
      openAtFirst={["research"]}
      groups={[{ id: "research", label: t("title"), items }]}
    />
  );
}
