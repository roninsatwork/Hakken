"use client";

import { useState } from "react";
import { useParams, usePathname, useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { TextSearch } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { Checkbox } from "@/src/ui/components/screens/Checkbox";
import { DataTable, type DataTableColumn } from "@/src/ui/components/screens/DataTable";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { NoFigure } from "@/src/ui/components/screens/NoFigure";
import { BackRow, DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { CUT_COLUMN } from "../../../sites/_components/SiteCells";
import { SiteMark } from "../../../sites/_components/SiteMark";
import { ListDownload } from "../../../sites/_components/SiteDownloads";
import { formatNumber } from "../../../sites/_components/siteFormat";
import { useSitePager } from "../../../sites/_components/useSitePagedTable";
import { useSiteSearch } from "../../../sites/_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../../sites/_components/useSiteSort";
import { useCompetitorStarts, usePreparedGap } from "../../_components/CompetitorStarts";
import { AddTickedToList, KeywordOpener, useOpenKeyword } from "../../_components/KeywordActions";
import { DifficultyCell, FigureCell } from "../../_components/ResearchCells";
import { COMPETITORS_HREF } from "../../_components/useLookup";
import { ResearchFrame } from "../../_components/ResearchFrame";
import { ResearchSees, useResearchNames } from "../../_components/ResearchSees";
import { competitorEye } from "@/convex/utils/sees/eyeData/keywordResearch";
import { competitorStartSees } from "@/convex/utils/sees/research";

type Gap = NonNullable<FunctionReturnType<typeof api.keywordResearchCompetitors.competitorGap>>;
type Row = Gap["rows"][number];

/** The most searched first, as it opens; a keyword A to Z; its best position; the easiest. */
const SORTS: SiteSortColumns<Row, "keyword" | "theirs" | "volume" | "difficulty" | "traffic"> = {
  keyword: { value: (row) => row.keyword, first: "asc" },
  theirs: { value: (row) => row.position, first: "asc" },
  volume: { value: (row) => row.volume, first: "desc" },
  difficulty: { value: (row) => row.difficulty, first: "asc" },
  traffic: { value: (row) => row.traffic, first: "desc" },
};
const keywordOf = (row: Row) => row.keyword;
/** Sites' own words for what a search is for: the rank intents Content gap carries, each a tick in Search intent. */
const INTENT_CHOICES = ["BUYING", "RESEARCHING", "BRANDED", "IRRELEVANT", "OTHER"] as const;
const intentOf = (row: Row) => ((INTENT_CHOICES as readonly string[]).includes(row.intent) ? row.intent : "OTHER");

/**
 * A competitor's own page (board TrackedSite of keyword-research-four-pages-plan-2026-12-03.md, opened from
 * Competitors), first drawn as Start from a competitor (board 6 of the approved drawings,
 * docs/plans/active/keyword-research-plan.md): the searches a competitor
 * ranks for on Google that the website doesn't rank for at all, the most
 * searched first — Content gap, from what Websites already holds, so there is
 * no cost. Tick keywords to add them to a research list; open one to look it
 * up, at the usual cost.
 */
export default function CompetitorStartPage() {
  const t = useTranslations("keywordResearch.start");
  const tk = useTranslations("keywordResearch");
  const tc = useTranslations("keywordResearch.columns");
  const ti = useTranslations("sites.common.intents");
  const names = useResearchNames();
  const pathname = usePathname();
  const params = useParams<{ rivalSiteId: string }>();
  const search = useSearchParams();
  const setup = useQuery(api.keywordResearch.researchSetup, {});
  const asked = search.get("site");
  const website = setup?.websites.find((entry) => entry.siteId === asked) ?? setup?.websites[0] ?? null;
  const siteId = (website?.siteId ?? null) as Id<"companyWebsites"> | null;
  const rivalSiteId = params.rivalSiteId as Id<"companyWebsites">;
  const starts = useCompetitorStarts(siteId);
  const gap = useQuery(api.keywordResearchCompetitors.competitorGap, siteId ? { siteId, rivalSiteId } : "skip");
  usePreparedGap(siteId, gap?.preparing === true);
  const [text, setText, settled] = useSiteSearch();
  const [unticked, setUnticked] = useState<string[]>([]);
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [done, setDone] = useState<string | null>(null);
  const canLookUp = setup?.canLookUp === true;
  // Keywords are looked up in the website's own country, measured against it.
  const place = { locationCode: website?.homeCountry ?? 0, siteId };
  const opener = useOpenKeyword(place);

  const matches = wordStartMatcher(settled.toLowerCase());
  const found = gap === undefined || gap?.preparing ? undefined : (gap?.rows ?? []).filter((row) => (!matches || matches(row.keyword)) && !unticked.includes(intentOf(row)));
  const { rows: sorted, tableSort } = useSiteSortedList(found, SORTS, { opening: "volume", name: keywordOf });
  const paged = useSitePager(sorted);

  if (setup !== undefined && (!siteId || gap === null)) {
    return (
      <ResearchFrame current="competitors" header={<BackRow label={t("back")} href={COMPETITORS_HREF} />}>
        <HakkenEmptyState icon={TextSearch} title={t("notFoundTitle")} description={t("notFoundBody")} />
      </ResearchFrame>
    );
  }

  const host = gap?.host ?? website?.host ?? "";
  const rivalHost = gap?.rivalHost ?? starts?.rivals.find((rival) => rival.rivalSiteId === rivalSiteId)?.host ?? "";
  const tickedNow = (gap?.rows ?? []).filter((row) => ticked.has(row.keyword)).map(keywordOf);
  const onPage = paged.pageRows ?? [];
  const allTicked = onPage.length > 0 && onPage.every((row) => ticked.has(row.keyword));
  const tick = (keywords: string[], next: boolean) => {
    setDone(null);
    setTicked((before) => {
      const after = new Set(before);
      for (const keyword of keywords) {
        if (next) after.add(keyword);
        else after.delete(keyword);
      }
      return after;
    });
  };

  const columns: DataTableColumn<Row>[] = [
    ...(canLookUp
      ? [{
          key: "tick",
          header: <Checkbox label={t("tickPage")} labelHidden checked={allTicked} disabled={onPage.length === 0} onChange={(next) => tick(onPage.map(keywordOf), next)} />,
          className: "w-11",
          cell: (row: Row) => <Checkbox label={t("tick", { keyword: row.keyword })} labelHidden checked={ticked.has(row.keyword)} onChange={(next) => tick([row.keyword], next)} />,
        }]
      : []),
    { key: "keyword", header: tc("keyword"), sortable: true, className: `${CUT_COLUMN.first} min-w-[160px]`, cell: (row) => <KeywordOpener keyword={row.keyword} canLookUp={canLookUp} opener={opener} /> },
    { key: "theirs", header: <span title={t("positionHover", { rival: rivalHost })}>{tc("position")}</span>, align: "right", sortable: true, cell: (row) => <FigureCell value={row.position} /> },
    { key: "volume", header: <span title={tc("volumeHover")}>{tc("volume")}</span>, align: "right", sortable: true, cell: (row) => <FigureCell value={row.volume} /> },
    { key: "difficulty", header: <span title={tc("kdHover")}>{tc("kd")}</span>, align: "right", sortable: true, cell: (row) => <DifficultyCell value={row.difficulty} /> },
    { key: "traffic", header: <span title={t("trafficHover", { rival: rivalHost })}>{tc("traffic")}</span>, align: "right", sortable: true, cell: (row) => <FigureCell value={row.traffic === null ? null : Math.round(row.traffic)} /> },
  ];

  const rivalIcon = starts?.rivals.find((rival) => rival.rivalSiteId === rivalSiteId)?.iconUrl ?? null;
  return (
    <ResearchFrame
      current="competitors"
      header={
        <DetailHeader
          back={{ label: t("back"), href: COMPETITORS_HREF }}
          icon={rivalHost ? <SiteMark host={rivalHost} iconUrl={rivalIcon} owned={false} /> : <TextSearch className="h-6 w-6 text-brand" />}
          title={rivalHost || t("title")}
          description={rivalHost ? t("pageDescription", { rival: rivalHost }) : undefined}
        />
      }
    >
        <ResearchSees screen="competitor" seen={gap ? competitorStartSees(gap, siteId) : gap} eye="competitor" data={gap ? competitorEye(gap, names, sorted) : undefined} siteId={siteId} />

        <FigureRow>
          <Figure
            label={t("thatYouDont")}
            value={found === undefined ? <NoFigure /> : formatNumber(gap?.rows.length ?? 0)}
            detail={<span className="text-secondary">{t("gapDetail")}</span>}
            emphasis
          />
          <Figure
            label={t("ranksFor")}
            value={gap?.ranksFor == null ? <NoFigure /> : formatNumber(gap.ranksFor)}
            detail={<span className="text-secondary">{t("ranksForDetail", { country: setup?.countries.find((entry) => entry.code === website?.homeCountry)?.label ?? "" })}</span>}
          />
          <Figure
            label={t("visits")}
            value={gap?.visits == null ? <NoFigure /> : formatNumber(Math.round(gap.visits))}
            detail={<span className="text-secondary">{t("visitsDetail")}</span>}
          />
        </FigureRow>

        <DataTable
          rows={paged.pageRows}
          rowKey={keywordOf}
          rowClassName={(row) => (ticked.has(row.keyword) ? "bg-brand/5" : "")}
          search={{ value: text, onChange: setText, placeholder: tk("past.search") }}
          filters={
            <TickSelect
              label={tk("past.intent")}
              everyWord={tk("past.everyIntent")}
              choices={INTENT_CHOICES.map((option) => ({ key: option, label: ti(option) }))}
              ticked={INTENT_CHOICES.filter((option) => !unticked.includes(option))}
              onChange={(next) => setUnticked(INTENT_CHOICES.filter((option) => !next.includes(option)))}
            />
          }
          cardHeader={
            <TableBar
              footer={paged.footer}
              noun="keywords"
              actions={
                <>
                  {done ? <StatusLabel tone="success">{done}</StatusLabel> : null}
                  {canLookUp ? (
                    <AddTickedToList
                      keywords={tickedNow}
                      idleLabel={t("tickFirst")}
                      place={place}
                      back={`${pathname}?site=${siteId ?? ""}`}
                      onAdded={(list, added) => {
                        setTicked(new Set());
                        setDone(t("added", { count: added, list }));
                      }}
                    />
                  ) : null}
                  <ListDownload
                    fileName={`start-from-${rivalHost || "tracked-website"}`}
                    rows={sorted}
                    columns={[
                      { header: tc("keyword"), value: (row) => row.keyword },
                      { header: tc("position"), value: (row) => row.position },
                      { header: tc("volume"), value: (row) => row.volume },
                      { header: tc("difficulty"), value: (row) => row.difficulty },
                      { header: tc("intent"), value: (row) => ti(intentOf(row)) },
                      { header: tc("traffic"), value: (row) => row.traffic },
                    ]}
                  />
                </>
              }
            />
          }
          empty={{ icon: <TextSearch className="h-8 w-8 text-muted/30" />, label: settled || unticked.length > 0 ? tk("past.noMatch") : t("empty", { rival: rivalHost, host }) }}
          footer={{ ...paged.footer, note: setup && canLookUp ? t("note", { credits: setup.creditsPerKeyword }) : undefined }}
          sort={tableSort}
          columns={columns}
        />
    </ResearchFrame>
  );
}
