"use client";

import { useParams } from "next/navigation";
import { useQuery } from "convex/react";
import { Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import { resultsSees } from "@/convex/utils/sees/research";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { FactsList } from "@/src/ui/components/screens/FactsList";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { NoFigure } from "@/src/ui/components/screens/NoFigure";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { SettingsCard } from "@/src/ui/components/screens/SettingsCard";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { ExternalUrlCell } from "../../../../sites/_components/SiteCells";
import { SiteMark } from "../../../../sites/_components/SiteMark";
import { VisitLink } from "../../../../sites/_components/VisitLink";
import { formatNumber, formatVisits } from "../../../../sites/_components/siteFormat";
import { headerDay } from "../../../_components/KeywordPills";
import { OneLine } from "../../../_components/ResearchCells";
import { ResearchFrame } from "../../../_components/ResearchFrame";
import { ResearchSees } from "../../../_components/ResearchSees";
import { pageRankOf, readableAddress } from "../../../_components/researchWords";
import { lookupHref, useLookupId, useLookupOverview } from "../../../_components/useLookup";

/**
 * A result's own page (board ResultPage of keyword-research-four-pages-plan-2026-12-03.md), opened from its row on
 * Google's results: what the lean table leaves out. Its Page rank, referring domains, organic traffic and organic
 * keywords as four boxes, then its title on Google, classification, top keyword, whose it is, its position and its
 * address. Reading it buys nothing: the figures are the ones Google's results bought.
 */
export default function ResultPage() {
  const t = useTranslations("keywordResearch.result");
  const tr = useTranslations("keywordResearch.results");
  const tt = useTranslations("sites.common.pageTypes");
  const params = useParams<{ position: string }>();
  const lookupId = useLookupId();
  const lookup = useLookupOverview();
  const results = useQuery(api.keywordResearch.lookupResults, { lookupId });
  if (!lookup || results === undefined) return null;

  const position = Number(params.position);
  const row = results?.rows.find((entry) => entry.position === position) ?? null;
  const back = { label: tr("title"), href: lookupHref(lookupId, "results") };
  // A row is only ever held with the day Google was checked, so a row without one is treated as not here.
  if (!row || !results?.checkedAt) {
    return (
      <ResearchFrame current="past" header={<DetailHeader back={back} icon={<Search className="h-6 w-6 text-brand" />} title={tr("title")} />}>
        <HakkenEmptyState icon={Search} title={t("notFoundTitle")} description={t("notFoundBody")} />
      </ResearchFrame>
    );
  }

  const kind = row.kind && tt.has(row.kind) ? tt(row.kind) : tt("OTHER");
  const who = row.who === "YOU" ? tr("you") : row.who === "RIVAL" ? tr("rival") : null;
  const iconUrl = results?.beyond.find((entry) => entry.domain === row.domain)?.iconUrl ?? null;
  const day = headerDay(results.checkedAt);
  return (
    <ResearchFrame
      current="past"
      header={
        <DetailHeader
          back={back}
          icon={<SiteMark host={row.domain} iconUrl={iconUrl} owned={row.who === "YOU"} />}
          title={readableAddress(row.url)}
          description={t("description", { place: String(row.position), keyword: lookup.keyword, day })}
          pills={
            <>
              {who ? <TagLabel>{who}</TagLabel> : null}
              <TagLabel>{kind}</TagLabel>
            </>
          }
          action={<VisitLink href={row.url} icon>{t("open")}</VisitLink>}
        />
      }
    >
      {/* What Hakken sees on every screen: the same findings as Google's results, across the whole top ten. */}
      {results ? <ResearchSees screen="results" seen={resultsSees(results)} /> : null}
      <FigureRow>
        <Figure
          label={tr("pageRank")}
          value={row.strength === null ? <NoFigure /> : formatNumber(pageRankOf(row.strength))}
          detail={<OneLine>{t("pageRankDetail")}</OneLine>}
        />
        <Figure
          label={t("refDomainsShort")} about={t("refDomains")}
          value={row.linkingSites === null ? <NoFigure /> : formatNumber(row.linkingSites)}
          detail={<OneLine>{t("refDomainsDetail")}</OneLine>}
        />
        <Figure
          label={t("traffic")}
          value={row.visits === null ? <NoFigure /> : formatVisits(row.visits)}
          detail={<OneLine>{t("trafficDetail")}</OneLine>}
        />
        <Figure
          label={t("keywordsShort")} about={t("keywords")}
          value={row.keywords === null ? <NoFigure /> : formatNumber(row.keywords)}
          detail={<OneLine>{t("keywordsDetail")}</OneLine>}
        />
      </FigureRow>
      <SettingsCard title={t("about")}>
        <FactsList
          facts={[
            { label: t("titleOnGoogle"), value: row.title || <NoFigure /> },
            { label: tr("classification"), value: kind },
            { label: t("topKeyword"), value: row.topKeyword ?? <NoFigure /> },
            { label: tr("who"), value: who ?? t("other") },
            // By its address on one line, cut, since 16 December 2026, as every screen names a page; its title on hover.
            { label: t("address"), value: <ExternalUrlCell url={row.url} label={readableAddress(row.url)} cut hover={row.title ? `${row.title}\n${readableAddress(row.url)}` : readableAddress(row.url)} /> },
          ]}
        />
      </SettingsCard>
    </ResearchFrame>
  );
}
