"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { TextSearch } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import { formatDate } from "@/src/lib/dates";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { pastEye } from "@/convex/utils/sees/eyeData/keywordResearch";
import { researchStartSees } from "@/convex/utils/sees/research";
import { CUT_COLUMN, RecordLinkCell } from "../../sites/_components/SiteCells";
import { ListDownload } from "../../sites/_components/SiteDownloads";
import { formatNumber } from "../../sites/_components/siteFormat";
import { useSitePager } from "../../sites/_components/useSitePagedTable";
import { useSiteSearch } from "../../sites/_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../sites/_components/useSiteSort";
import { ResearchFrame } from "../_components/ResearchFrame";
import { DifficultyCell, FigureCell, ResearchPositionCell, useCountryName } from "../_components/ResearchCells";
import { ResearchSees, useResearchNames } from "../_components/ResearchSees";
import { INTENTS, isIntent } from "../_components/researchWords";
import { lookupHref } from "../_components/useLookup";

type Lookup = FunctionReturnType<typeof api.keywordResearch.pastLookups>[number];

/** Google's first page: a keyword in the top 10. */
const TOP_TEN = 10;
/** Easy to reach: a keyword difficulty under 30 of 100, as the difficulty words count Easy and Very easy. */
const EASY_UNDER = 30;

/**
 * Past lookups' order (docs/plans/active/sites-table-sorting-plan.md): newest first, as it opens; a keyword A to Z; the
 * most searched; the easiest; the best position.
 */
const SORTS: SiteSortColumns<Lookup, "keyword" | "volume" | "difficulty" | "position" | "when"> = {
  keyword: { value: (row) => row.keyword.toLowerCase(), first: "asc" },
  volume: { value: (row) => row.volume, first: "desc" },
  difficulty: { value: (row) => row.difficulty, first: "asc" },
  position: { value: (row) => row.position, first: "asc" },
  when: { value: (row) => row.openedAt, first: "desc" },
};
const nameOf = (row: Lookup) => row.keyword.toLowerCase();

/**
 * Keyword research → Past lookups (board Past2 of keyword-research-four-pages-plan-2026-12-03.md): four boxes, then
 * every keyword the company looked up in a lean table, newest first, each opening its own page. Country and search
 * intent are tick lists in the table's box; each keyword's own page shows both, and the download keeps every column.
 */
export default function PastLookupsPage() {
  const t = useTranslations("keywordResearch");
  const router = useRouter();
  const countryName = useCountryName();
  const lookups = useQuery(api.keywordResearch.pastLookups, {});
  const lists = useQuery(api.keywordResearch.researchLists, {});

  // Every country a lookup was made in, each a tick to start (AGENTS.md, "Filters are tick lists").
  const countries = useMemo(() => {
    const seen = new Map<string, string>();
    for (const row of lookups ?? []) seen.set(String(row.locationCode), countryName(row.locationCode, row.country));
    return [...seen].map(([key, label]) => ({ key, label }));
  }, [lookups, countryName]);
  const [unticked, setUnticked] = useState<{ countries: string[]; intents: string[] }>({ countries: [], intents: [] });
  const tickedCountries = countries.map((choice) => choice.key).filter((key) => !unticked.countries.includes(key));
  const tickedIntents = INTENTS.filter((intent) => !unticked.intents.includes(intent));

  const [search, setSearch, settled] = useSiteSearch();
  const matches = wordStartMatcher(settled.toLowerCase());
  const found = lookups?.filter((row) =>
    (!matches || matches(row.keyword))
    && !unticked.countries.includes(String(row.locationCode))
    // A lookup Google gave no intent for shows while every intent is ticked.
    && (isIntent(row.intent) ? tickedIntents.includes(row.intent) : unticked.intents.length === 0));
  const { rows, tableSort } = useSiteSortedList(found, SORTS, { opening: "when", name: nameOf });
  const page = useSitePager(rows);

  const all = lookups ?? [];
  const oldest = all.length > 0 ? Math.min(...all.map((row) => row.openedAt)) : null;
  const figure = (value: number) => (lookups ? formatNumber(value) : "…");
  const names = useResearchNames();

  return (
    <ResearchFrame
      current="past"
      header={<PageHeader divider icon={<TextSearch className="h-6 w-6 text-brand" />} title={t("past.title")} description={t("past.description")} />}
    >
      <ResearchSees screen="start" seen={lookups && lists && researchStartSees(lookups, lists)} eye="past" data={lookups ? pastEye(lookups, names, rows ?? lookups) : undefined} />
      <FigureRow columns={4}>
        <Figure label={t("past.figures.lookedUpShort")} about={t("past.figures.lookedUp")} value={figure(all.length)} detail={oldest ? t("past.figures.since", { day: formatDate(oldest, { options: { day: "numeric", month: "long" } }) }) : null} />
        <Figure label={t("past.figures.top10")} value={figure(all.filter((row) => row.position !== null && row.position <= TOP_TEN).length)} detail={t("past.figures.top10Detail")} />
        <Figure label={t("past.figures.notInTop100")} value={figure(all.filter((row) => row.notInTop100).length)} detail={t("past.figures.notInTop100Detail")} />
        <Figure label={t("past.figures.easy")} value={figure(all.filter((row) => row.difficulty !== null && row.difficulty < EASY_UNDER).length)} detail={t("past.figures.easyDetail")} />
      </FigureRow>
      <DataTable
        rows={page.pageRows}
        rowKey={(row) => row.lookupId}
        onRowClick={(row) => router.push(lookupHref(row.lookupId))}
        search={{ value: search, onChange: setSearch, placeholder: t("past.search") }}
        filters={
          <>
            <TickSelect
              label={t("past.country")}
              everyWord={t("past.everyCountry")}
              choices={countries}
              ticked={tickedCountries}
              onChange={(next) => setUnticked((was) => ({ ...was, countries: countries.map((choice) => choice.key).filter((key) => !next.includes(key)) }))}
            />
            <TickSelect
              label={t("past.intent")}
              everyWord={t("past.everyIntent")}
              choices={INTENTS.map((intent) => ({ key: intent, label: t(`intents.${intent}`) }))}
              ticked={tickedIntents}
              onChange={(next) => setUnticked((was) => ({ ...was, intents: INTENTS.filter((intent) => !next.includes(intent)) }))}
            />
          </>
        }
        cardHeader={
          <TableBar
            footer={page.footer}
            noun="keywords"
            actions={
              <ListDownload
                fileName="past-lookups"
                rows={rows}
                columns={[
                  { header: t("columns.keyword"), value: (row) => row.keyword },
                  { header: t("columns.country"), value: (row) => countryName(row.locationCode, row.country) },
                  { header: t("columns.measuredAgainst"), value: (row) => row.host },
                  { header: t("columns.volume"), value: (row) => row.volume },
                  { header: t("columns.difficulty"), value: (row) => row.difficulty },
                  { header: t("columns.intent"), value: (row) => (isIntent(row.intent) ? t(`intents.${row.intent}`) : row.intent) },
                  { header: t("columns.position"), value: (row) => row.position },
                  { header: t("columns.lookedUp"), value: (row) => new Date(row.openedAt).toISOString().slice(0, 10) },
                ]}
              />
            }
          />
        }
        empty={{ icon: <TextSearch className="h-8 w-8 text-muted/30" />, label: settled || unticked.countries.length > 0 || unticked.intents.length > 0 ? t("past.noMatch") : t("past.empty") }}
        footer={page.footer}
        sort={tableSort}
        columns={[
          { key: "keyword", header: t("columns.keyword"), sortable: true, className: `${CUT_COLUMN.first} min-w-[160px]`, cell: (row) => <RecordLinkCell href={lookupHref(row.lookupId)} cut>{row.keyword}</RecordLinkCell> },
          { key: "volume", header: <span title={t("columns.volumeHover")}>{t("columns.volume")}</span>, align: "right", sortable: true, cell: (row) => <FigureCell value={row.volume} /> },
          { key: "difficulty", header: <span title={t("columns.kdHover")}>{t("columns.kd")}</span>, align: "right", sortable: true, cell: (row) => <DifficultyCell value={row.difficulty} /> },
          { key: "position", header: <span title={t("columns.positionHover")}>{t("columns.position")}</span>, align: "right", sortable: true, cell: (row) => <ResearchPositionCell position={row.position} /> },
          { key: "when", header: t("columns.lookedUp"), align: "right", sortable: true, cell: (row) => <span className="font-mono text-[12px] tabular-nums text-secondary">{formatDate(row.openedAt)}</span> },
        ]}
      />
    </ResearchFrame>
  );
}
