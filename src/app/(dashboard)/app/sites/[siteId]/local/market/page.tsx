"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { Users } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { CUT_COLUMN, RecordLinkCell } from "../../../_components/SiteCells";
import { ListDownload } from "../../../_components/SiteDownloads";
import { YearChart } from "../../../_components/YearChart";
import { useSiteId, useSite } from "../../../_components/useSite";
import { SiteSees } from "../../../_components/SiteSees";
import { nearbySees } from "@/convex/utils/sees/eyeData/visibilityLocal";
import { businessRecord, useSiteListHref, useSiteRecordHref } from "../../../_components/siteRecordLinks";
import { useSitePager } from "../../../_components/useSitePagedTable";
import { useSiteSearch, useSiteTicks } from "../../../_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../../_components/useSiteSort";
import { CitationsLink, FigureCell, LocalSetupNotice, OfficeSwitch, ratingText, useOfficeId, useOfficeName } from "../_components/LocalParts";

type Row = {
  listingId: Id<"listings">;
  name: string;
  websiteHost: string | null;
  category: string | null;
  metres: number | null;
  rating: number | null;
  reviews: number | null;
  mapBox: number;
  you: boolean;
  watched: boolean;
};

const SHOWS = ["tracked", "other"] as const;
type Show = (typeof SHOWS)[number];
const showOf = (row: Row): Show => (row.watched || row.you ? "tracked" : "other");

const SORTS: SiteSortColumns<Row, "business" | "distance" | "rating" | "reviews" | "pack"> = {
  business: { value: (row) => row.name, first: "asc" },
  distance: { value: (row) => row.metres, first: "asc" },
  rating: { value: (row) => row.rating, first: "desc" },
  reviews: { value: (row) => row.reviews, first: "desc" },
  pack: { value: (row) => (row.mapBox > 0 ? row.mapBox : null), first: "desc" },
};
const nameOf = (row: Row) => row.name;

/**
 * Visibility → Local → Local competitors (docs/plans/active/local-redo-plan-2026-12-01.md; Local market and Rival
 * activity until then): the businesses like yours near an office, and what the ones you track do on Google. The
 * standard Competitor comparison set: the title, one 12-month chart of posts and profile changes, you beside the
 * competitors you track, then one lean table whose bar says how many of all those near the office it lists. A
 * competitor's row opens its own page, any other business's opens its page with Track as a competitor.
 */
export default function LocalCompetitorsPage() {
  const t = useTranslations("sites.local.market");
  const tn = useTranslations("sites.seesNames");
  const siteId = useSiteId();
  const router = useRouter();
  const recordHref = useSiteRecordHref(siteId);
  const listHref = useSiteListHref(siteId);
  const site = useSite();
  const officeId = useOfficeId();
  const officeName = useOfficeName();
  const data = useQuery(api.siteLocalMarket.localMarket, { siteId, ...(officeId ? { officeId } : {}) });
  // The chart's months are a read of their own, so the page reads within its budget (as Reviews' competitor months).
  const chart = useQuery(api.siteLocalMarket.competitorMonths, { siteId, ...(officeId ? { officeId } : {}) });
  const [search, setSearch, term] = useSiteSearch();
  const [showTicks, setShows] = useSiteTicks("show");
  const [categoryTicks, setCategories] = useSiteTicks("category");

  const rows = data?.rows as Row[] | undefined;
  const categories = useMemo(() => [...new Set((rows ?? []).flatMap((row) => (row.category ? [row.category] : [])))].sort(), [rows]);
  const shows = showTicks ?? [...SHOWS];
  const ticked = categoryTicks ?? categories;
  const matches = wordStartMatcher(term);
  const matching = rows?.filter((row) => (!matches || matches(row.name, row.websiteHost))
    && shows.includes(showOf(row))
    && (row.category === null || ticked.includes(row.category)));
  const { rows: sorted, tableSort } = useSiteSortedList(matching, SORTS, { opening: "reviews", name: nameOf });
  const pager = useSitePager(sorted, { isLoading: data === undefined });
  const office = data?.offices.find((entry) => entry.listingId === (officeId ?? data.offices[0]?.listingId)) ?? null;
  const hrefOf = (row: Row) => (row.you ? listHref("local") : recordHref(businessRecord({ host: row.websiteHost, listingId: row.listingId })!));
  const km = (metres: number | null) => (metres === null ? undefined : t("km", { km: (metres / 1000).toFixed(1) }));
  const head = (key: string) => <span className="whitespace-nowrap" title={t(`columns.${key}Hint`)}>{t(`columns.${key}`)}</span>;

  const lines = chart?.lines ?? [];
  const months = lines[0]?.months.map((entry) => entry.month) ?? [];
  const valueAt = (key: string, month: string, measure: string) => {
    const point = lines.find((line) => line.key === key)?.months.find((entry) => entry.month === month);
    return (measure === "changes" ? point?.changes : point?.posts) ?? null;
  };
  const youKey = lines.find((line) => line.you)?.key ?? "";

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={<Users className="h-6 w-6 text-brand" />}
        title={t("title")}
        description={office ? t("description", { office: officeName(office) }) : t("descriptionNoOffice")}
        action={data ? <div className="flex flex-wrap items-center gap-3"><OfficeSwitch offices={data.offices} open={office?.listingId ?? null} /><CitationsLink /></div> : undefined}
      />
      <SiteSees screen="localMarket" seen={data?.seen} data={nearbySees(data ? { ...data, lines } : data, { moreReviewsNearby: tn("moreReviewsNearby") })} />
      {data && data.offices.length === 0 ? <LocalSetupNotice siteId={siteId} reason="noOffice" /> : null}
      {data && data.offices.length > 0 && data.total === null ? <LocalSetupNotice siteId={siteId} reason="notChecked" /> : null}

      {office && lines.length > 0 ? (
        <YearChart
          dated={false}
          businesses
          title={t("chartTitle")}
          exportName={`${site?.host ?? "site"}-local-competitors`}
          host={officeName(office)}
          months={months}
          measures={[{ key: "posts", name: t("measures.posts") }, { key: "changes", name: t("measures.changes") }]}
          opening={["posts"]}
          openingLines="tracked"
          own={(month, measure) => valueAt(youKey, month, measure)}
          tracked={{ websites: lines.map((line) => ({ key: line.key, name: line.name, isYou: line.you })), measures: ["posts", "changes"], value: valueAt }}
        />
      ) : null}

      <DataTable
        rows={pager.pageRows}
        rowKey={(row) => row.listingId}
        onRowClick={(row) => router.push(hrefOf(row))}
        search={{ value: search, onChange: setSearch, placeholder: t("searchPlaceholder") }}
        filters={
          <>
            <TickSelect label={t("showFilter")} everyWord={t("showEvery")} choices={SHOWS.map((entry) => ({ key: entry, label: t(`shows.${entry}`) }))} ticked={shows} onChange={setShows} />
            <TickSelect label={t("categoryFilter")} everyWord={t("everyCategory")} choices={categories.map((entry) => ({ key: entry, label: entry }))} ticked={ticked} onChange={setCategories} />
          </>
        }
        cardHeader={<TableBar footer={pager.footer} noun="businesses" of={data?.total ?? undefined} actions={<ListDownload fileName={`${site?.host ?? "site"}-local-competitors`} rows={sorted ?? []} columns={[{ header: t("columns.business"), value: (row) => row.name }, { header: t("columns.website"), value: (row) => row.websiteHost }, { header: t("columns.category"), value: (row) => row.category }, { header: t("columns.distance"), value: (row) => (row.metres === null ? null : Math.round(row.metres / 100) / 10) }, { header: t("columns.rating"), value: (row) => row.rating }, { header: t("columns.reviews"), value: (row) => row.reviews }, { header: t("columns.pack"), value: (row) => row.mapBox }]} />} />}
        empty={{ icon: <Users className="h-8 w-8 text-muted/30" />, label: term || showTicks || categoryTicks ? t("noMatch") : t("empty") }}
        footer={pager.footer}
        sort={tableSort}
        columns={[
          { key: "business", header: t("columns.business"), sortable: true, className: `${CUT_COLUMN.first} min-w-[160px]`, cell: (row) => <RecordLinkCell cut href={hrefOf(row)} className={`text-[13px] text-foreground ${row.you ? "font-medium" : ""}`}>{row.you && office ? t("you", { name: officeName(office) }) : row.name}</RecordLinkCell> },
          { key: "distance", header: head("distance"), align: "right", sortable: true, cell: (row) => <FigureCell value={row.metres} text={km(row.metres)} /> },
          { key: "rating", header: head("rating"), align: "right", sortable: true, cell: (row) => <FigureCell value={row.rating} text={ratingText(row.rating)} /> },
          { key: "reviews", header: t("columns.reviews"), align: "right", sortable: true, cell: (row) => <FigureCell value={row.reviews} /> },
          { key: "pack", header: head("pack"), align: "right", sortable: true, cell: (row) => <FigureCell value={row.mapBox > 0 ? row.mapBox : null} /> },
        ]}
      />
    </div>
  );
}
