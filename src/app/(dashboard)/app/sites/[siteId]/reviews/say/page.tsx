"use client";

import { useQuery } from "convex/react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { MessagesSquare } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { Notice } from "@/src/ui/components/screens/Notice";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { SiteChartCard } from "../../../_components/SiteChartCard";
import { SITE_SERIES_COLOURS, SiteBarChart } from "@/src/ui/components/charts/SiteCharts";
import { CUT_COLUMN, RecordLinkCell } from "../../../_components/SiteCells";
import { formatDay, formatNumber, toCsv } from "../../../_components/siteFormat";
import { ListDownload } from "../../../_components/SiteDownloads";
import { useSite, useSiteId } from "../../../_components/useSite";
import { SiteSees } from "../../../_components/SiteSees";
import { useSiteListHref } from "../../../_components/siteRecordLinks";
import { useSitePager } from "../../../_components/useSitePagedTable";
import { useSiteSearch } from "../../../_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../../_components/useSiteSort";
import { FigureCell, OfficeSwitch, useOfficeId } from "../../local/_components/LocalParts";

type Topic = { topic: string; praise: number; complaints: number; complaintsThisYear: number; competitors: number; topCompetitor: { name: string; reviews: number } | null; newest: string | null };

const SORTS: SiteSortColumns<Topic, "topic" | "praise" | "complaints" | "competitors" | "newest"> = {
  topic: { value: (row) => row.topic, first: "asc" },
  praise: { value: (row) => row.praise, first: "desc" },
  complaints: { value: (row) => row.complaints, first: "desc" },
  competitors: { value: (row) => row.competitors, first: "desc" },
  newest: { value: (row) => row.newest, first: "desc" },
};
/** The topics the chart draws: the most mentioned, yours or your competitors'. */
const CHART_TOPICS = 8;
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const inYours = (row: Topic) => row.praise + row.complaints > 0;
/** Two or three names as a person says them: "Skills and Team", "Skills, Team and Project". */
const andList = (names: readonly string[], and: string) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} ${and} ${names.at(-1)}`);

/**
 * Visibility → Reviews → Review sentiment (docs/plans/active/reviews-redo-plan-2026-12-01.md; What customers say until
 * then): what the company's own reviews praise and complain about, as its AI read them, beside the topics in its
 * competitors' reviews, as Google counts them on their profiles. One upright bar chart of the topics mentioned most
 * (Anthony, 1 December 2026: "can we make it vertical bar chart to save space"), and one lean table. A topic your reviews
 * mention opens Reviews with only that topic ticked. How the stars split moved to Competitor reviews, the drafted replies
 * to each review's own page.
 */
export default function ReviewSentimentPage() {
  const t = useTranslations("sites.reviews.say");
  const ta = useTranslations("sites.reviews");
  const siteId = useSiteId();
  const site = useSite();
  const router = useRouter();
  const listHref = useSiteListHref(siteId);
  const officeId = useOfficeId();
  const data = useQuery(api.siteReviews.whatCustomersSay, { siteId, ...(officeId ? { officeId } : {}) });
  const [search, setSearch, term] = useSiteSearch();
  const matches = wordStartMatcher(term);
  const { rows: sorted, tableSort } = useSiteSortedList(data?.topics.filter((row) => !matches || matches(row.topic)), SORTS, { opening: "praise", name: (row) => row.topic });
  const pager = useSitePager(sorted, { isLoading: data === undefined });

  const topics = data?.topics ?? [];
  const topPraise = topics.reduce((most, row) => Math.max(most, row.praise), 0);
  const praised = topics.filter((row) => topPraise > 0 && row.praise === topPraise).map((row) => capital(row.topic)).sort();
  const complaints = topics.reduce((sum, row) => sum + row.complaints, 0);
  const complained = [...topics].sort((left, right) => right.complaints - left.complaints)[0];
  const theirs = [...topics].filter((row) => row.topCompetitor).sort((left, right) => (right.topCompetitor?.reviews ?? 0) - (left.topCompetitor?.reviews ?? 0))[0];
  const bars = [...topics].sort((left, right) => Math.max(right.praise, right.competitors) - Math.max(left.praise, left.competitors) || left.topic.localeCompare(right.topic))
    .slice(0, CHART_TOPICS)
    .map((row) => ({ label: capital(row.topic), you: row.praise, competitors: row.competitors }));
  const yourTopics = topics.filter(inYours).length;
  const reviewsHref = (row: Topic) => listHref("reviews", { topic: row.topic, ...(officeId ? { office: officeId } : {}) });
  const fileBase = `${site?.host ?? "site"}-review-sentiment`;
  const head = (key: string) => <span className="whitespace-nowrap" title={t(`columns.${key}Hint`)}>{t(`columns.${key}`)}</span>;

  return (
    <div className="flex flex-col gap-9">
      <PageHeader
        icon={<MessagesSquare className="h-6 w-6 text-brand" />}
        title={t("title")}
        description={t("description")}
        action={data ? <OfficeSwitch offices={data.offices} open={officeId ?? null} allOffices /> : undefined}
      />
      <SiteSees screen="reviewsSay" seen={data?.seen} data={data} />
      {data && data.unread > 0 ? <Notice>{t("reading", { count: data.unread })}</Notice> : null}

      {data ? (
        <FigureRow>
          <Figure
            label={t("figures.praised")}
            named
            value={praised.length > 0 ? andList(praised, ta("and")) : "–"}
            detail={<span className="text-secondary">{praised.length === 0 ? t("figures.nothingYet") : t(praised.length > 1 ? "figures.praisedTie" : "figures.praisedDetail", { count: topPraise, total: data.reviews })}</span>}
          />
          <Figure
            label={t("figures.complaints")}
            value={formatNumber(complaints)}
            detail={<span className="text-secondary">{complaints === 0 || !complained ? t("figures.complaintsNone", { total: data.reviews }) : t("figures.complaintsTop", { topic: complained.topic })}</span>}
          />
          <Figure
            label={t("figures.competitorsTopShort")} about={t("figures.competitorsTop")}
            named
            value={theirs?.topCompetitor ? capital(theirs.topic) : "–"}
            detail={<span className="text-secondary">{theirs?.topCompetitor ? t("figures.competitorsTopDetail", { name: theirs.topCompetitor.name, count: theirs.topCompetitor.reviews }) : data.competitors === 0 ? t("figures.noCompetitors") : t("figures.noCompetitorTopics")}</span>}
          />
          <Figure
            label={t("figures.read")}
            value={t("figures.readValue", { read: data.withWords, total: data.reviews })}
            detail={<span className="text-secondary">{data.reviews > data.withWords ? t("figures.readDetail", { count: data.reviews - data.withWords }) : t("figures.readAll")}</span>}
          />
        </FigureRow>
      ) : null}

      <SiteChartCard
        title={t("chart.title")}
        hint={topics.length > bars.length ? t("chart.hint", { count: bars.length, all: topics.length }) : t("chart.hintAll")}
        exportName={fileBase}
        csv={() => toCsv([t("columns.topic"), t("chart.you"), t("chart.competitors")], bars.map((row) => [row.label, row.you, row.competitors]))}
        enoughData={bars.some((row) => row.you > 0 || row.competitors > 0)}
        dated={false}
      >
        <SiteBarChart
          data={bars}
          named
          height={240}
          series={[{ key: "you", name: t("chart.you"), colour: SITE_SERIES_COLOURS[0] }, { key: "competitors", name: t("chart.competitors"), colour: SITE_SERIES_COLOURS[1] }]}
          labels={(value) => (value > 0 ? formatNumber(value) : null)}
        />
      </SiteChartCard>

      <DataTable
        rows={pager.pageRows}
        rowKey={(row) => row.topic}
        onRowClick={(row) => router.push(reviewsHref(row))}
        rowClickable={inYours}
        search={{ value: search, onChange: setSearch, placeholder: t("searchPlaceholder") }}
        cardHeader={<TableBar footer={pager.footer} noun="topics" actions={<ListDownload fileName={fileBase} rows={sorted ?? []} columns={[{ header: t("columns.topic"), value: (row) => row.topic }, { header: t("columns.praiseHint"), value: (row) => row.praise }, { header: t("columns.complaintsHint"), value: (row) => row.complaints }, { header: t("columns.competitorsHint"), value: (row) => row.competitors }, { header: t("columns.newestHint"), value: (row) => row.newest }]} />}>{yourTopics > 0 ? <span className="text-[13px] text-secondary">{t("from", { count: yourTopics })}</span> : null}</TableBar>}
        empty={{ icon: <MessagesSquare className="h-8 w-8 text-muted/30" />, label: term ? t("noMatch") : t("empty") }}
        footer={pager.footer}
        sort={tableSort}
        columns={[
          {
            key: "topic",
            header: t("columns.topic"),
            sortable: true,
            className: `${CUT_COLUMN.first} min-w-[160px]`,
            cell: (row) => (inYours(row)
              ? <RecordLinkCell cut href={reviewsHref(row)}>{capital(row.topic)}</RecordLinkCell>
              : <span className="block truncate text-[13px] text-foreground">{capital(row.topic)}</span>),
          },
          { key: "praise", header: head("praise"), align: "right", sortable: true, cell: (row) => <FigureCell value={row.praise} /> },
          { key: "complaints", header: head("complaints"), align: "right", sortable: true, cell: (row) => <FigureCell value={row.complaints} /> },
          { key: "competitors", header: head("competitors"), align: "right", sortable: true, cell: (row) => <FigureCell value={row.competitors} /> },
          { key: "newest", header: head("newest"), sortable: true, cell: (row) => <span className="whitespace-nowrap font-mono text-[12px] tabular-nums text-secondary">{row.newest ? formatDay(row.newest) : "–"}</span> },
        ]}
      />
    </div>
  );
}
