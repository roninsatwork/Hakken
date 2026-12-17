"use client";

import { useQuery } from "convex/react";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { MapPin } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { Change } from "@/src/ui/components/screens/Change";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { Notice } from "@/src/ui/components/screens/Notice";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { CUT_COLUMN, RecordLinkCell } from "../../../../_components/SiteCells";
import { ListDownload } from "../../../../_components/SiteDownloads";
import { SiteSees } from "../../../../_components/SiteSees";
import { mapSearchSees } from "@/convex/utils/sees/eyeData/visibilityLocal";
import { YearChart } from "../../../../_components/YearChart";
import { formatDay, formatMonthInWords, formatNumber } from "../../../../_components/siteFormat";
import { businessRecord, useSiteListHref, useSiteRecordHref } from "../../../../_components/siteRecordLinks";
import { useSite, useSiteId } from "../../../../_components/useSite";
import { useSitePager } from "../../../../_components/useSitePagedTable";
import { sharedSiteQuery, useSiteSearch, useSiteTicks } from "../../../../_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../../../_components/useSiteSort";
import { FigureCell, ratingText, useOfficeId, useOfficeName } from "../../_components/LocalParts";

type Business = {
  listingId: string;
  name: string;
  websiteHost: string | null;
  rating: number | null;
  reviews: number | null;
  place: number;
  before: number | null;
  you: boolean;
  watched: boolean;
};

const SHOWS = ["tracked", "other"] as const;
type Show = (typeof SHOWS)[number];
const showOf = (row: Business): Show => (row.watched || row.you ? "tracked" : "other");

const SORTS: SiteSortColumns<Business, "business" | "rank" | "change" | "rating" | "reviews"> = {
  business: { value: (row) => row.name, first: "asc" },
  rank: { value: (row) => row.place, first: "asc" },
  change: { value: (row) => (row.before === null ? null : row.before - row.place), first: "desc" },
  rating: { value: (row) => row.rating, first: "desc" },
  reviews: { value: (row) => row.reviews, first: "desc" },
};
const nameOf = (row: Business) => row.name;

/**
 * Visibility → Local → Local rankings → one search (docs/plans/active/local-redo-plan-2026-12-01.md): everyone on Google
 * Maps for one search from one office, in Google's order. Four boxes, a 12-month chart of you and the local pack, best
 * rank at the top, then one lean table: the business first, its local rank and how it moved since the check before.
 * Category, Claimed and Google's reason came off: they said the same on nearly every row.
 */
export default function LocalSearchPage() {
  const t = useTranslations("sites.local.mapSearch");
  const tm = useTranslations("sites.local.maps");
  const tn = useTranslations("sites.seesNames");
  const siteId = useSiteId();
  const router = useRouter();
  const recordHref = useSiteRecordHref(siteId);
  const listHref = useSiteListHref(siteId);
  const site = useSite();
  const params = useSearchParams();
  const keyword = params.get("keyword") ?? "";
  const officeId = useOfficeId();
  const officeName = useOfficeName();
  const data = useQuery(api.siteLocalMaps.mapSearch, keyword ? { siteId, keyword, ...(officeId ? { officeId } : {}) } : "skip");
  // The businesses' ratings and reviews by month, asked for only once the chart's Show menu draws one of them.
  const [profileDrawn, setProfileDrawn] = useState(false);
  const profiles = useQuery(api.siteLocalMaps.mapSearchProfileMonths, keyword && profileDrawn ? { siteId, keyword, ...(officeId ? { officeId } : {}) } : "skip");
  const [search, setSearch, term] = useSiteSearch();
  const [showTicks, setShows] = useSiteTicks("show");
  const shows = showTicks ?? [...SHOWS];
  const matches = wordStartMatcher(term);
  const rows = (data?.businesses as Business[] | undefined)?.filter((row) => (!matches || matches(row.name, row.websiteHost)) && shows.includes(showOf(row)));
  const { rows: sorted, tableSort } = useSiteSortedList(rows, SORTS, { opening: "rank", name: nameOf });
  const pager = useSitePager(sorted, { isLoading: data === undefined });
  const back = { label: t("back"), href: `/app/sites/${siteId}/local/maps${sharedSiteQuery(params)}` };
  const hrefOf = (row: Business) => (row.you ? listHref("local") : recordHref(businessRecord({ host: row.websiteHost, listingId: row.listingId })!));
  const packOf = (place: number) => (place === 0 ? "off" : place <= 3 ? "in" : "below");
  // A row's move is counted from the month before this check, named on the column's hover as Local rankings names it.
  const before = data ? formatMonthInWords(new Date(Date.UTC(Number(data.day.slice(0, 4)), Number(data.day.slice(5, 7)) - 2, 1)).toISOString().slice(0, 7)) : "";
  const head = (key: string) => <span className="whitespace-nowrap" title={t(`columns.${key}Hint`, { month: before })}>{t(`columns.${key}`)}</span>;

  const lines = data?.lines ?? [];
  const months = lines[0]?.months.map((entry) => entry.month) ?? [];
  // A business's local rank, star rating or reviews held in a month: the chart's Show menu (Seven tables made lean,
  // 17 December 2026).
  const figureAt = (key: string, month: string, measure: string) => {
    if (measure === "rating" || measure === "reviews") return profiles?.find((line) => line.key === key)?.months.find((one) => one.month === month)?.[measure] ?? null;
    return lines.find((line) => line.key === key)?.months.find((one) => one.month === month)?.rank ?? null;
  };
  const youKey = lines.find((line) => line.you)?.key ?? "";

  return (
    <div className="flex flex-col gap-9">
      <DetailHeader
        back={back}
        icon={<MapPin className="h-6 w-6 text-brand" />}
        title={keyword}
        description={data ? t("description", { office: officeName(data.office), day: formatDay(data.day) }) : undefined}
        pills={data ? (
          <>
            <StatusLabel tone={packOf(data.place) === "in" ? "success" : packOf(data.place) === "below" ? "info" : "neutral"}>{tm(`packs.${packOf(data.place)}`)}</StatusLabel>
            <TagLabel>{data.volume === null ? t("volumeUnknown") : t("volume", { count: data.volume, shown: formatNumber(data.volume) })}</TagLabel>
          </>
        ) : undefined}
      />
      <SiteSees screen="localMapSearch" seen={data?.seen} data={mapSearchSees(data, keyword, { localPackAverage: tn("localPackAverage") })} />
      {data === null ? <Notice>{t("notChecked")}</Notice> : null}

      {data ? (
        <FigureRow>
          <Figure
            label={t("figures.rank")}
            value={data.place > 0 ? String(data.place) : "–"}
            detail={data.place > 0
              ? (data.change === null ? <span className="text-secondary">{t("figures.firstCheck")}</span> : <><Change by={data.change} kind="places" same /> <span className="text-secondary">{t("figures.sinceBefore")}</span></>)
              : <span className="text-secondary">{t("figures.notInFirst", { count: data.businesses.length })}</span>}
          />
          <Figure label={t("figures.position")} value={data.googlePosition === null ? "–" : String(data.googlePosition)} detail={<span className="text-secondary">{data.googlePosition === null ? t("figures.positionNone") : t("figures.positionDetail")}</span>} />
          <Figure label={t("figures.rating")} value={ratingText(data.you?.rating)} detail={<span className="text-secondary">{data.boxRating === null ? "–" : t("figures.packAverage", { value: ratingText(data.boxRating) })}</span>} />
          <Figure label={t("figures.reviews")} value={data.you?.reviews ?? "–"} detail={<span className="text-secondary">{data.boxReviews === null ? "–" : t("figures.packAverage", { value: formatNumber(Math.round(data.boxReviews)) })}</span>} />
        </FigureRow>
      ) : null}

      {data ? (
        <YearChart
          dated={false}
          businesses
          title={t("chartTitle")}
          exportName={`${site?.host ?? "site"}-${keyword.replace(/\s+/g, "-")}-local-rank`}
          host={officeName(data.office)}
          months={months}
          measures={[{ key: "rank", name: tm("columns.rank") }, { key: "rating", name: t("columns.rating") }, { key: "reviews", name: t("columns.reviews") }]}
          opening={["rank"]}
          openingLines="tracked"
          reversed={["rank"]}
          onMeasuresChange={(drawn) => setProfileDrawn(drawn.some((measure) => measure !== "rank"))}
          own={(month, measure) => figureAt(youKey, month, measure)}
          tracked={{ websites: lines.map((line) => ({ key: line.key, name: line.name, isYou: line.you })), measures: ["rank", "rating", "reviews"], value: (key, month, measure) => figureAt(key, month, measure) }}
        />
      ) : null}

      {data ? (
        <DataTable
          rows={pager.pageRows}
          rowKey={(row) => row.listingId}
          onRowClick={(row) => router.push(hrefOf(row))}
          search={{ value: search, onChange: setSearch, placeholder: t("searchPlaceholder") }}
          filters={<TickSelect label={t("showFilter")} everyWord={t("showEvery")} choices={SHOWS.map((entry) => ({ key: entry, label: t(`shows.${entry}`) }))} ticked={shows} onChange={setShows} />}
          cardHeader={<TableBar footer={pager.footer} noun="businesses" title={t("tableTitle")} description={t("tableDescription")} actions={<ListDownload fileName={`${site?.host ?? "site"}-${keyword.replace(/\s+/g, "-")}-on-maps`} rows={sorted ?? []} columns={[{ header: t("columns.business"), value: (row) => row.name }, { header: t("columns.rank"), value: (row) => row.place }, { header: t("columns.change"), value: (row) => (row.before === null ? null : row.before - row.place) }, { header: t("columns.rating"), value: (row) => row.rating }, { header: t("columns.reviews"), value: (row) => row.reviews }]} />} />}
          empty={{ icon: <MapPin className="h-8 w-8 text-muted/30" />, label: term || showTicks ? t("noMatch") : t("empty") }}
          footer={pager.footer}
          sort={tableSort}
          columns={[
            { key: "business", header: t("columns.business"), sortable: true, className: `${CUT_COLUMN.first} min-w-[160px]`, cell: (row) => <RecordLinkCell cut href={hrefOf(row)} className={`text-[13px] text-foreground ${row.you ? "font-medium" : ""}`}>{row.you ? t("you", { name: officeName(data.office) }) : row.name}</RecordLinkCell> },
            { key: "rank", header: head("rank"), align: "right", sortable: true, cell: (row) => <FigureCell value={row.place} /> },
            { key: "change", header: head("change"), align: "right", sortable: true, cell: (row) => <Change by={row.before === null ? null : row.before - row.place} same={row.before !== null} /> },
            { key: "rating", header: head("rating"), align: "right", sortable: true, cell: (row) => <FigureCell value={row.rating} text={ratingText(row.rating)} /> },
            { key: "reviews", header: t("columns.reviews"), align: "right", sortable: true, cell: (row) => <FigureCell value={row.reviews} /> },
          ]}
        />
      ) : null}
    </div>
  );
}
