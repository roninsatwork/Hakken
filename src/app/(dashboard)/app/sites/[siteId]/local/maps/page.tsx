"use client";

import { useQuery } from "convex/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { MapPin } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { Change } from "@/src/ui/components/screens/Change";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import type { StatusTone } from "@/src/ui/components/screens/statusTone";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { CUT_COLUMN, RecordLinkCell } from "../../../_components/SiteCells";
import { ListDownload } from "../../../_components/SiteDownloads";
import { YearChart } from "../../../_components/YearChart";
import { formatMonthInWords, formatNumber } from "../../../_components/siteFormat";
import { useSite, useSiteId } from "../../../_components/useSite";
import { SiteSees } from "../../../_components/SiteSees";
import { mapsSees } from "@/convex/utils/sees/eyeData/visibilityLocal";
import { useSitePager } from "../../../_components/useSitePagedTable";
import { sharedSiteQuery, useSiteSearch, useSiteTicks } from "../../../_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../../_components/useSiteSort";
import { FigureCell, LocalSetupNotice, OfficeSwitch, useOfficeId, useOfficeName } from "../_components/LocalParts";

type Row = {
  keyword: string;
  volume: number | null;
  place: number | null;
  change: number | null;
  googlePosition: number | null;
  checkedDay: string | null;
};

/** Where a search leaves the office: in the local pack (Google's top three on the map), below it, off the map, or not checked yet. */
const PACKS = ["in", "below", "off", "later"] as const;
type Pack = (typeof PACKS)[number];
const PACK_TONES: Record<Pack, StatusTone> = { in: "success", below: "info", off: "neutral", later: "neutral" };
const MOVES = ["up", "down", "same"] as const;
type Move = (typeof MOVES)[number];

function packOf(place: number | null): Pack {
  if (place === null) return "later";
  if (place === 0) return "off";
  return place <= 3 ? "in" : "below";
}
function moveOf(row: Row): Move {
  return (row.change ?? 0) > 0 ? "up" : (row.change ?? 0) < 0 ? "down" : "same";
}

const SORTS: SiteSortColumns<Row, "search" | "volume" | "rank" | "change" | "pack"> = {
  search: { value: (row) => row.keyword, first: "asc" },
  volume: { value: (row) => row.volume, first: "desc" },
  rank: { value: (row) => (row.place ? row.place : null), first: "asc" },
  change: { value: (row) => row.change, first: "desc" },
  pack: { value: (row) => PACKS.indexOf(packOf(row.place)), first: "asc" },
};
const keywordOf = (row: Row) => row.keyword;

/**
 * Visibility → Local → Local rankings (docs/plans/active/local-redo-plan-2026-12-01.md; Map rankings until then): where
 * an office ranks on Google Maps for the searches it is checked for, its tracked searches and its most searched keywords
 * that show a local pack (L1). The standard Competitor comparison set on 1 December: the title, one 12-month chart of
 * the office beside the competitors tracked against it, then one lean table whose bar gives only its count. A row opens
 * the search's own page.
 */
export default function LocalRankingsPage() {
  const t = useTranslations("sites.local.maps");
  const tn = useTranslations("sites.seesNames");
  const siteId = useSiteId();
  const site = useSite();
  const router = useRouter();
  const params = useSearchParams();
  const officeId = useOfficeId();
  const officeName = useOfficeName();
  const data = useQuery(api.siteLocalMaps.mapRankings, { siteId, ...(officeId ? { officeId } : {}) });
  // The chart's months are a read of their own, so the page reads within its budget (as Reviews' competitor months).
  const chart = useQuery(api.siteLocalMaps.rankingMonths, { siteId, ...(officeId ? { officeId } : {}) });
  const [search, setSearch, term] = useSiteSearch();
  const [packTicks, setPacks] = useSiteTicks("pack");
  const [moveTicks, setMoves] = useSiteTicks("moved");
  const packs = packTicks ?? [...PACKS];
  const moves = moveTicks ?? [...MOVES];

  const matches = wordStartMatcher(term);
  const matching = (data?.rows as Row[] | undefined)?.filter((row) => (!matches || matches(row.keyword))
    && packs.includes(packOf(row.place))
    && moves.includes(moveOf(row)));
  const { rows: sorted, tableSort } = useSiteSortedList(matching, SORTS, { opening: "volume", name: keywordOf });
  const pager = useSitePager(sorted, { isLoading: data === undefined });
  const office = data?.office ?? null;
  const recordHref = (keyword: string) => {
    const query = new URLSearchParams(sharedSiteQuery(params).replace(/^\?/, ""));
    query.set("keyword", keyword);
    if (office) query.set("office", office.listingId);
    return `/app/sites/${siteId}/local/maps/search?${query}`;
  };

  // The 12-month chart: the office, then the competitors tracked against it, each month's local pack and average rank.
  const lines = chart?.lines ?? [];
  const months = lines[0]?.months.map((entry) => entry.month) ?? [];
  const valueAt = (key: string, month: string, measure: string) => {
    const point = lines.find((line) => line.key === key)?.months.find((entry) => entry.month === month);
    return (measure === "average" ? point?.average : point?.inPack) ?? null;
  };
  const youKey = lines.find((line) => line.you)?.key ?? "";
  // The month a row's move is counted from: the one before its newest check.
  const checked = (data?.rows as Row[] | undefined)?.find((row) => row.checkedDay)?.checkedDay ?? null;
  const before = checked ? formatMonthInWords(new Date(Date.UTC(Number(checked.slice(0, 4)), Number(checked.slice(5, 7)) - 2, 1)).toISOString().slice(0, 7)) : null;
  const head = (key: string, hover: string) => <span className="whitespace-nowrap" title={hover}>{t(`columns.${key}`)}</span>;

  return (
    <div className="flex flex-col gap-9">
      <PageHeader
        icon={<MapPin className="h-6 w-6 text-brand" />}
        title={t("title")}
        description={office ? t("description", { office: officeName(office) }) : t("descriptionNoOffice")}
        action={data ? <OfficeSwitch offices={data.offices} open={office?.listingId ?? null} /> : undefined}
      />
      <SiteSees screen="localMaps" seen={data?.seen} data={mapsSees(data ? { ...data, lines } : data, { searchesChecked: tn("searchesChecked") })} />
      {data && !office ? <LocalSetupNotice siteId={siteId} reason="noOffice" /> : null}

      {office ? (
        <YearChart
          dated={false}
          businesses
          title={t("chartTitle")}
          exportName={`${site?.host ?? "site"}-local-rankings`}
          host={officeName(office)}
          months={months}
          measures={[{ key: "inPack", name: t("measures.inPack") }, { key: "average", name: t("measures.average") }]}
          opening={["inPack"]}
          openingLines="tracked"
          reversed={["average"]}
          own={(month, measure) => valueAt(youKey, month, measure)}
          tracked={{
            websites: lines.map((line) => ({ key: line.key, name: line.name, isYou: line.you })),
            measures: ["inPack", "average"],
            value: valueAt,
          }}
        />
      ) : null}

      <DataTable
        rows={pager.pageRows}
        rowKey={keywordOf}
        onRowClick={(row) => router.push(recordHref(row.keyword))}
        search={{ value: search, onChange: setSearch, placeholder: t("searchPlaceholder") }}
        filters={
          <>
            <TickSelect label={t("packFilter")} everyWord={t("packEvery")} choices={PACKS.map((entry) => ({ key: entry, label: t(`packs.${entry}`) }))} ticked={packs} onChange={setPacks} />
            <TickSelect label={t("moveFilter")} everyWord={t("moveEvery")} choices={MOVES.map((entry) => ({ key: entry, label: t(`moves.${entry}`) }))} ticked={moves} onChange={setMoves} />
          </>
        }
        cardHeader={<TableBar footer={pager.footer} noun="searches" title={t("tableTitle")} description={office ? t("tableDescription", { office: officeName(office) }) : t("tableDescriptionNoOffice")} actions={<ListDownload fileName={`${site?.host ?? "site"}-local-rankings`} rows={sorted ?? []} columns={[{ header: t("columns.search"), value: (row) => row.keyword }, { header: t("columns.volume"), value: (row) => row.volume }, { header: t("columns.rank"), value: (row) => (row.place ? row.place : null) }, { header: t("columns.change"), value: (row) => row.change }, { header: t("columns.pack"), value: (row) => t(`packs.${packOf(row.place)}`) }, { header: t("columns.position"), value: (row) => row.googlePosition }]} />} />}
        empty={{ icon: <MapPin className="h-8 w-8 text-muted/30" />, label: term || packTicks || moveTicks ? t("noMatch") : office ? t("empty") : t("noOffice") }}
        footer={pager.footer}
        sort={tableSort}
        columns={[
          { key: "search", header: t("columns.search"), sortable: true, className: `${CUT_COLUMN.first} min-w-[160px]`, cell: (row) => <RecordLinkCell cut href={recordHref(row.keyword)} className="text-[13px] text-foreground">{row.keyword}</RecordLinkCell> },
          { key: "volume", header: head("volume", t("columns.volumeHint")), align: "right", sortable: true, cell: (row) => <FigureCell value={row.volume} text={row.volume === null ? undefined : formatNumber(row.volume)} /> },
          { key: "rank", header: head("rank", t("columns.rankHint")), align: "right", sortable: true, cell: (row) => <FigureCell value={row.place ? row.place : null} /> },
          { key: "change", header: head("change", before ? t("columns.changeHint", { month: before }) : t("columns.changeHintFirst")), align: "right", sortable: true, cell: (row) => <Change by={row.change} same={row.place !== null && row.place > 0} /> },
          // Short words, the whole on hover (Anthony, 17 December 2026: "make these shorter and leave more room in the table").
          { key: "pack", header: head("pack", t("columns.packHint")), sortable: true, className: "w-px whitespace-nowrap", cell: (row) => <span title={t(`packs.${packOf(row.place)}`)}><StatusLabel tone={PACK_TONES[packOf(row.place)]}>{t(`packsShort.${packOf(row.place)}`)}</StatusLabel></span> },
          // Position came off the lean table (Seven tables made lean, 17 December 2026): it's the search's own page's box,
          // and stays in the download.
        ]}
      />
    </div>
  );
}
