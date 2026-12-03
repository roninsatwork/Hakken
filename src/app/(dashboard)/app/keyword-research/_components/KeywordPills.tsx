"use client";

import { useTranslations } from "next-intl";
import { formatDate } from "@/src/lib/dates";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { useCountryName } from "./ResearchCells";
import { lookupHref, type LookupOverview } from "./useLookup";

/** A day as the keyword's pages say it in their header: "21 October". */
export const headerDay = (at: number) => formatDate(at, { options: { day: "numeric", month: "long" } });

/** The way back from Google's results, an ideas page or What the AI says: to the keyword's own page, by its name. */
export const keywordBack = (lookup: LookupOverview) => ({ label: lookup.keyword, href: lookupHref(lookup.lookupId) });

/**
 * The pills Google's results, Keyword ideas and What the AI says wear under their title (boards Results2, Ideas2 and Ai1
 * of keyword-research-four-pages-plan-2026-12-03.md): the country, the keyword's search volume and its keyword
 * difficulty (Anthony, 3 December 2026: "search volume and keywrod dificulty is really key"), each with its full name on
 * hover. Each page adds its own after them: when it was bought or asked.
 */
export function KeywordPills({ lookup }: { lookup: LookupOverview }) {
  const t = useTranslations("keywordResearch.page");
  const countryName = useCountryName();
  const volume = lookup.overview?.volume ?? null;
  const difficulty = lookup.overview?.difficulty ?? null;
  return (
    <>
      <TagLabel>{countryName(lookup.locationCode, lookup.country)}</TagLabel>
      {volume === null ? null : (
        <span className="inline-flex items-center" title={t("volumeHover")}>
          <TagLabel>{t("volume", { count: volume })}</TagLabel>
        </span>
      )}
      {difficulty === null ? null : (
        <span className="inline-flex items-center" title={t("kdHover")}>
          <TagLabel>{t("kd", { kd: difficulty })}</TagLabel>
        </span>
      )}
    </>
  );
}
