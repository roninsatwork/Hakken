"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { Scale } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { reviewsRivalsSeen } from "@/convex/utils/sees/eyeData/visibility";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { Select } from "@/src/ui/components/screens/Select";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { CUT_COLUMN, RecordLinkCell } from "../../../_components/SiteCells";
import { formatDay, formatNumber } from "../../../_components/siteFormat";
import { ListDownload } from "../../../_components/SiteDownloads";
import { useSite, useSiteId } from "../../../_components/useSite";
import { SiteSees } from "../../../_components/SiteSees";
import { businessRecord, useSiteRecordHref } from "../../../_components/siteRecordLinks";
import { useSitePager } from "../../../_components/useSitePagedTable";
import { useSiteParam, useSiteSearch } from "../../../_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../../_components/useSiteSort";
import { YearChart } from "../../../_components/YearChart";
import { FigureCell, LocalSetupNotice, OfficeSwitch, ratingText, useOfficeId, useOfficeName } from "../../local/_components/LocalParts";

type Row = {
  listingId: string;
  name: string;
  source: "GOOGLE" | "TRUSTPILOT" | "TRIPADVISOR";
  you: boolean;
  rating: number | null;
  reviews: number | null;
  newIn: number | null;
  replied: number | null;
  newest: string | null;
  stars: number[];
};
type View = "reviews" | "stars";
const VIEWS: View[] = ["reviews", "stars"];
const STARS = [5, 4, 3, 2, 1] as const;

const starsAt = (row: Row, star: number) => (row.stars.length === 5 ? row.stars[star - 1] : null);
const SORTS: SiteSortColumns<Row, string> = {
  business: { value: (row) => row.name, first: "asc" },
  rating: { value: (row) => row.rating, first: "desc" },
  reviews: { value: (row) => row.reviews, first: "desc" },
  new: { value: (row) => row.newIn, first: "desc" },
  replied: { value: (row) => row.replied, first: "desc" },
  newest: { value: (row) => row.newest, first: "desc" },
  ...Object.fromEntries(STARS.map((star) => [`star${star}`, { value: (row: Row) => starsAt(row, star), first: "desc" as const }])),
};
const keyOf = (row: Row) => `${row.listingId}`;
const percent = (share: number | null) => (share === null ? null : Math.round(share * 100));
/** Two or three names as a person says them: "Air Social and Lightflows". */
const andList = (names: readonly string[], and: string) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} ${and} ${names.at(-1)}`);

/**
 * Visibility → Reviews → Competitor reviews (docs/plans/active/reviews-redo-plan-2026-12-01.md; Reviews against rivals until
 * then): an office's reviews beside the competitors tracked near it. Four boxes; their Google reviews over the last 12
 * months, opening on the competitors; one lean table whose Show menu picks Reviews (rating, reviews, new, replied, newest)
 * or Stars (how the stars split, from What customers say). No dates menu, and no days to answer: Google dates older
 * replies only to the year. A competitor's row opens its own page.
 */
export default function CompetitorReviewsPage() {
  const t = useTranslations("sites.reviews.rivals");
  const tr = useTranslations("sites.reviews");
  const siteId = useSiteId();
  const site = useSite();
  const router = useRouter();
  const recordHref = useSiteRecordHref(siteId);
  const officeId = useOfficeId();
  const data = useQuery(api.siteReviews.reviewsAgainstRivals, { siteId, ...(officeId ? { officeId } : {}) });
  const [view, setView] = useSiteParam<View>("show", "reviews", VIEWS);
  const [search, setSearch, term] = useSiteSearch();
  const matches = wordStartMatcher(term);
  const rows = data?.rows as Row[] | undefined;
  const { rows: sorted, tableSort } = useSiteSortedList(rows?.filter((row) => !matches || matches(row.name)), SORTS, { opening: view === "stars" ? "star5" : "reviews", name: keyOf });
  const pager = useSitePager(sorted, { isLoading: data === undefined });
  const officeName = useOfficeName();
  const seenName = data?.office ? officeName(data.office) : undefined;
  const seen = useMemo(() => (data ? reviewsRivalsSeen(data, (source) => tr(`sources.${source}` as "sources.GOOGLE"), seenName) : undefined), [data, tr, seenName]);

  const google = (rows ?? []).filter((row) => row.source === "GOOGLE");
  const you = google.find((row) => row.you);
  const others = google.filter((row) => !row.you);
  const byReviews = [...google].sort((left, right) => (right.reviews ?? 0) - (left.reviews ?? 0) || Number(right.you) - Number(left.you));
  const place = you ? byReviews.indexOf(you) + 1 : null;
  const leader = byReviews[0];
  const bestRating = Math.max(...google.map((row) => row.rating ?? 0));
  const best = others.filter((row) => row.rating !== null && row.rating === bestRating).map((row) => row.name);
  const mostNew = [...others].filter((row) => row.newIn !== null).sort((left, right) => right.newIn! - left.newIn!)[0];
  const mostReplied = [...others].filter((row) => row.replied !== null).sort((left, right) => right.replied! - left.replied!).slice(0, 2);
  const youName = data?.office ? officeName(data.office) : site?.host ?? "";
  const nameOf = (row: Row) => (row.you ? t("youRow", { name: row.source === "GOOGLE" ? youName : tr(`sources.${row.source}`) }) : row.name);
  const hrefOf = (row: Row) => recordHref(businessRecord({ listingId: row.listingId })!);
  const head = (key: string, words?: string, hover?: string) => <span className="whitespace-nowrap" title={hover ?? t(`columns.${key}Hint`)}>{words ?? t(`columns.${key}`)}</span>;
  const number = (value: number | null, strong = false) => (value === null ? <FigureCell value={null} /> : <span className={`font-mono text-[12px] tabular-nums ${strong ? "text-foreground" : "text-secondary"}`}>{formatNumber(value)}</span>);
  const fileBase = `${site?.host ?? "site"}-competitor-reviews`;
  const months = data?.months ?? [];
  const lineOf = (key: string) => data?.lines.find((line) => line.listingId === key);
  const valueAt = (key: string, month: string, measure: string) => {
    const line = lineOf(key);
    const at = months.indexOf(month);
    return line && at >= 0 ? ((measure === "new" ? line.new[at] : line.total[at]) ?? null) : null;
  };
  const youKey = data?.lines.find((line) => line.you)?.listingId ?? "";

  const views = (
    <Select chip={{ label: `${t("show")}: ${t(`views.${view}`)}` }} aria-label={t("show")} value={view} onChange={(next) => setView(next as View)}>
      {VIEWS.map((entry) => <option key={entry} value={entry}>{t(`views.${entry}`)}</option>)}
    </Select>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={<Scale className="h-6 w-6 text-brand" />}
        title={t("title")}
        description={t("description")}
        action={data ? <OfficeSwitch offices={data.offices} open={data.office?.listingId ?? null} /> : undefined}
      />
      <SiteSees screen="reviewsRivals" seen={data?.seen} data={seen} />
      {data && !data.office ? <LocalSetupNotice siteId={siteId} reason="noOffice" /> : null}

      {data?.office && you && place !== null ? (
        <FigureRow>
          <Figure
            label={t("figures.reviews")}
            emphasis
            value={formatNumber(you.reviews)}
            detail={<span className="text-secondary">{leader && !leader.you ? t("figures.placeDetail", { place, of: google.length, name: leader.name, count: formatNumber(leader.reviews) }) : t("figures.leadDetail", { of: google.length })}</span>}
          />
          <Figure
            label={t("figures.rating")}
            value={ratingText(you.rating)}
            detail={<span className="text-secondary">{best.length === 0 || (you.rating ?? 0) > bestRating ? t("figures.ratingYouBest", { of: google.length }) : t("figures.ratingBest", { names: andList(best, tr("and")), count: best.length, rating: ratingText(bestRating) })}</span>}
          />
          <Figure
            label={t("figures.new")}
            value={you.newIn === null ? "–" : formatNumber(you.newIn)}
            detail={<span className="text-secondary">{mostNew && (mostNew.newIn ?? 0) > 0 ? t("figures.newDetail", { name: mostNew.name, count: formatNumber(mostNew.newIn) }) : t("figures.newDetailAlone")}</span>}
          />
          <Figure
            label={t("figures.responses")}
            value={you.replied === null ? "–" : `${percent(you.replied)}%`}
            detail={mostReplied.length > 0 ? <span className="text-secondary">{mostReplied.map((row) => t("figures.responsesOne", { name: row.name, share: percent(row.replied) ?? 0 })).join(" · ")}</span> : undefined}
          />
        </FigureRow>
      ) : null}

      <YearChart
        dated={false}
        businesses
        title={t("chartTitle")}
        exportName={fileBase}
        host={youName}
        months={months}
        measures={[{ key: "total", name: t("measures.total") }, { key: "new", name: t("measures.new") }]}
        opening={["total"]}
        openingLines="tracked"
        own={(month, measure) => valueAt(youKey, month, measure)}
        tracked={{
          // Your line first, so it takes the first colour, as on every 12-month chart.
          websites: [...(data?.lines ?? [])].sort((left, right) => Number(right.you) - Number(left.you)).map((line) => ({ key: line.listingId, name: line.name, isYou: line.you })),
          measures: ["total", "new"],
          value: valueAt,
        }}
      />

      <DataTable
        rows={pager.pageRows}
        rowKey={keyOf}
        onRowClick={(row) => { if (!row.you) router.push(hrefOf(row)); }}
        rowClickable={(row) => !row.you}
        search={{ value: search, onChange: setSearch, placeholder: t("findCompetitor") }}
        filters={views}
        cardHeader={<TableBar footer={pager.footer} noun="businesses" actions={<ListDownload fileName={fileBase} rows={sorted ?? []} columns={[{ header: t("columns.business"), value: nameOf }, { header: t("columns.ratingHint"), value: (row) => row.rating }, { header: t("columns.reviewsHint"), value: (row) => row.reviews }, { header: t("columns.newHint"), value: (row) => row.newIn }, { header: t("columns.repliedHint"), value: (row) => percent(row.replied) }, { header: t("columns.newestHint"), value: (row) => row.newest }, ...STARS.map((star) => ({ header: t("columns.starsHint", { count: star }), value: (row: Row) => starsAt(row, star) }))]} />}><span className="text-[13px] text-secondary">{t("youAndCompetitors", { count: others.length })}</span></TableBar>}
        empty={{ icon: <Scale className="h-8 w-8 text-muted/30" />, label: term ? t("noMatch") : t("empty") }}
        footer={pager.footer}
        sort={tableSort}
        columns={[
          {
            key: "business",
            header: t("columns.business"),
            sortable: true,
            className: `${CUT_COLUMN.first} min-w-[160px]`,
            cell: (row) => (row.you
              ? <span className="block truncate text-[13px] font-medium text-foreground">{nameOf(row)}</span>
              : <RecordLinkCell cut href={hrefOf(row)}>{nameOf(row)}</RecordLinkCell>),
          },
          ...(view === "reviews" ? [
            { key: "rating", header: head("rating"), align: "right" as const, sortable: true, cell: (row: Row) => <FigureCell value={row.rating} text={ratingText(row.rating)} /> },
            { key: "reviews", header: head("reviews"), align: "right" as const, sortable: true, cell: (row: Row) => number(row.reviews, true) },
            { key: "new", header: head("new"), align: "right" as const, sortable: true, cell: (row: Row) => number(row.newIn) },
            { key: "replied", header: head("replied"), align: "right" as const, sortable: true, cell: (row: Row) => (row.replied === null ? <FigureCell value={null} /> : <span className="font-mono text-[12px] tabular-nums text-secondary">{percent(row.replied)}%</span>) },
            { key: "newest", header: head("newest"), sortable: true, cell: (row: Row) => <span className="whitespace-nowrap font-mono text-[12px] tabular-nums text-secondary">{row.newest ? formatDay(row.newest) : "–"}</span> },
          ] : STARS.map((star) => ({
            key: `star${star}`,
            header: head("stars", t("columns.stars", { count: star }), t("columns.starsHint", { count: star })),
            align: "right" as const,
            sortable: true,
            cell: (row: Row) => number(starsAt(row, star), star === 5),
          }))),
        ]}
      />
    </div>
  );
}
