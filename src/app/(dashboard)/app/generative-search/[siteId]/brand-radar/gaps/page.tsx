"use client";

import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useTranslations } from "next-intl";
import { Search as SearchIcon } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { gapsSeen } from "@/convex/utils/sees/eyeData/brandRadar";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { CHART_COMPARATOR_GREY } from "@/src/ui/components/charts/chartPalette";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import type { StatusTone } from "@/src/ui/components/screens/statusTone";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { CUT_COLUMN, RecordLinkCell } from "../../../../sites/_components/SiteCells";
import { SiteChartCard } from "../../../../sites/_components/SiteChartCard";
import { SITE_SERIES_COLOURS, SiteBarChart } from "@/src/ui/components/charts/SiteCharts";
import { SiteSees } from "../../../../sites/_components/SiteSees";
import { formatDay, formatNumber, toCsv } from "../../../../sites/_components/siteFormat";
import { useSite, useSiteId } from "../../../../sites/_components/useSite";
import { useSitePager } from "../../../../sites/_components/useSitePagedTable";
import { useSiteSearch, useSiteTicks } from "../../../../sites/_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../../../sites/_components/useSiteSort";
import { BOX_KINDS, NamedSites, boxOf, useBrandRadarLinks, type BoxKind } from "../_components/BrandRadarParts";

type Gaps = FunctionReturnType<typeof api.siteAiOverviewGaps.overviewGaps>;
type Gap = Gaps["rows"][number] & { box: BoxKind };

const SORTS: SiteSortColumns<Gap, "search" | "place" | "box" | "searched"> = {
  search: { value: (row) => row.keyword, first: "asc" },
  place: { value: (row) => row.position, first: "asc" },
  box: { value: (row) => BOX_KINDS.indexOf(row.box), first: "asc" },
  searched: { value: (row) => row.volume, first: "desc" },
};
const keywordOf = (row: Gap) => row.keyword;
const NARROW = "w-px whitespace-nowrap";
const head = (words: string, hover: string) => <span title={hover}>{words}</span>;
/** A search's AI Overview as a status: cites others is the one to act on. The words carry it, not the colour. */
const BOX_TONES: Record<BoxKind, StatusTone> = { others: "warning", you: "success", none: "neutral" };
/** The parts of Google's results the chart splits your searches into. */
const BANDS = [
  { key: "top10", test: (place: number | null) => place !== null && place <= 10 },
  { key: "to100", test: (place: number | null) => place !== null && place > 10 },
  { key: "notIn", test: (place: number | null) => place === null },
] as const;

/**
 * Generative Search → Brand radar → AI Overview gaps (brand-radar-generative-search-plan-2026-11-26.md; picked as
 * way 2, "Where you rank", `docs/plans/assets/brand-radar-three-ways/Searches2.dc.html`): your tracked searches where
 * Google shows an AI Overview, where you rank against whether it cites you, then every search. Your place is the newest
 * check's, never the estimate, and every website the AI Overview cites is kept (`siteAiOverviewGaps.ts`).
 */
export default function BrandRadarGapsPage() {
  const t = useTranslations("generativeSearch.brandRadar.gaps");
  const router = useRouter();
  const siteId = useSiteId();
  const site = useSite();
  const links = useBrandRadarLinks(siteId);
  const data = useQuery(api.siteAiOverviewGaps.overviewGaps, { siteId });
  const gaps = (data?.rows ?? []).map((row) => ({ ...row, box: boxOf(row) }));
  const checked = gaps.reduce<string | null>((newest, row) => (row.checked && (!newest || row.checked > newest) ? row.checked : newest), null);
  const day = checked ? formatDay(checked) : "";
  const withBox = gaps.filter((row) => row.overview);
  const citesYou = gaps.filter((row) => row.box === "you");
  const citesOthers = gaps.filter((row) => row.box === "others");
  const pageOne = citesOthers.filter((row) => row.position !== null && row.position <= 10);

  const [boxTicks, setBox] = useSiteTicks("overview");
  const shown = boxTicks ?? [...BOX_KINDS];
  const [search, setSearch, settled] = useSiteSearch();
  const matches = wordStartMatcher(settled.toLowerCase());
  const rows = data ? gaps.filter((row) => shown.includes(row.box) && (!matches || matches(row.keyword))) : undefined;
  const { rows: sorted, tableSort } = useSiteSortedList(rows, SORTS, { opening: "box", name: keywordOf });
  const pager = useSitePager(sorted, { isLoading: data === undefined });

  const bars = BANDS.map((band) => {
    const inBand = gaps.filter((row) => band.test(row.position));
    return { label: t(`chart.bands.${band.key}`), you: inBand.filter((row) => row.box === "you").length, others: inBand.filter((row) => row.box === "others").length, none: inBand.filter((row) => row.box === "none").length };
  });
  const place = (row: Gap) => (row.position === null ? <span title={t("columns.notInHover")}>{t("columns.notIn")}</span> : t("place", { place: row.position }));
  const fileBase = `${site?.host ?? "site"}-ai-overview-gaps`;
  const before = data?.quotedBefore ?? null;

  return (
    <div className="flex flex-col gap-9">
      <PageHeader icon={<SearchIcon className="h-5 w-5 text-brand" />} title={t("title")} description={t("description")} />
      {/* The eye reads totals over every search: it keeps only a list's first rows (`eyeData/brandRadar.ts`). */}
      <SiteSees section="generativeSearch" screen="overviewGaps" eye="brandRadarGaps" seen={data?.seen} data={gapsSeen(data)} />

      {data ? (
        <FigureRow>
          <Figure label={t("figures.withBoxShort")} about={t("figures.withBox")} value={formatNumber(withBox.length)} detail={<span className="text-secondary">{t("figures.withBoxDetail", { count: data.searches })}</span>} />
          <Figure
            label={t("figures.citesYou")}
            value={formatNumber(citesYou.length)}
            detail={<span className="text-secondary">{before !== null && data.beforeDay ? t(before === citesYou.length ? "figures.citesYouSame" : "figures.citesYouBefore", { count: before, day: formatDay(data.beforeDay) }) : t("figures.citesYouFirst")}</span>}
          />
          <Figure
            label={t("figures.pageOneShort")} about={t("figures.pageOne")}
            value={formatNumber(pageOne.length)}
            detail={<span className="text-secondary">{pageOne.length > 0 ? pageOne.slice(0, 3).map((row) => t("figures.pageOneRow", { search: row.keyword, place: row.position ?? 0 })).join(", ") : t("figures.pageOneNone")}</span>}
          />
          <Figure label={t("figures.citesOthers")} value={formatNumber(citesOthers.length)} detail={<span className="text-secondary">{t("figures.citesOthersDetail")}</span>} />
        </FigureRow>
      ) : null}

      <SiteChartCard
        dated={false}
        title={t("chart.title")}
        hint={day ? t("chart.hint", { day }) : ""}
        exportName={`${fileBase}-where-you-rank`}
        csv={() => toCsv([t("chart.part"), t("chart.you"), t("chart.others"), t("chart.none")], bars.map((row) => [row.label, row.you, row.others, row.none]))}
        enoughData={gaps.length > 0}
      >
        <SiteBarChart
          stacked
          height={240}
          data={bars}
          series={[{ key: "you", name: t("chart.you"), colour: SITE_SERIES_COLOURS[0] }, { key: "others", name: t("chart.others"), colour: SITE_SERIES_COLOURS[1] }, { key: "none", name: t("chart.none"), colour: CHART_COMPARATOR_GREY }]}
          formatValue={(value) => formatNumber(value)}
          updateKey={false}
        />
      </SiteChartCard>

      <DataTable
        rows={pager.pageRows}
        rowKey={keywordOf}
        onRowClick={(row) => router.push(links.search(row.keyword))}
        search={{ value: search, onChange: setSearch, placeholder: t("table.search") }}
        filters={<TickSelect align="end" label={t("columns.box")} everyWord={t("table.allSearches")} choices={BOX_KINDS.map((kind) => ({ key: kind, label: t(`boxes.${kind}`) }))} ticked={shown} onChange={setBox} />}
        cardHeader={<TableBar footer={pager.footer} noun="searches" title={t("table.title")} description={t("table.description")} />}
        empty={{ icon: <SearchIcon className="h-8 w-8 text-muted/30" />, label: data && data.rows.length === 0 ? t("table.empty") : t("table.noMatch") }}
        footer={pager.footer}
        sort={tableSort}
        columns={[
          { key: "search", header: t("columns.search"), sortable: true, className: `${CUT_COLUMN.first} min-w-[160px]`, cell: (row) => <RecordLinkCell cut href={links.search(row.keyword)}>{row.keyword}</RecordLinkCell> },
          { key: "place", header: head(t("columns.place"), day ? t("columns.placeHover", { day }) : t("columns.place")), sortable: true, align: "right", className: NARROW, cell: (row) => <span className="font-mono text-[12px] text-foreground">{place(row)}</span> },
          { key: "box", header: head(t("columns.box"), t("columns.boxHover")), sortable: true, className: NARROW, cell: (row) => <StatusLabel tone={BOX_TONES[row.box]}>{t(`boxes.${row.box}`)}</StatusLabel> },
          { key: "cites", header: head(t("columns.cites"), t("columns.citesHover")), className: NARROW, cell: (row) => <NamedSites hosts={row.quotes} own={site?.host ?? ""} most={4} /> },
          { key: "searched", header: head(t("columns.searched"), t("columns.searchedHover", { place: site?.placeLabel ?? "" })), sortable: true, align: "right", className: NARROW, cell: (row) => <span className="font-mono text-[12px] text-foreground">{row.volume === null ? "–" : formatNumber(row.volume)}</span> },
        ]}
      />
    </div>
  );
}
