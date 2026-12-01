"use client";

import { useMemo } from "react";
import { useQuery } from "convex/react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { MessageSquareText } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { reviewsSeen } from "@/convex/utils/sees/eyeData/visibility";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { useSiteDrafts } from "../../_components/useSiteDrafts";
import { CUT_COLUMN, RecordLinkCell } from "../../_components/SiteCells";
import { formatDay, formatNumber } from "../../_components/siteFormat";
import { ListDownload } from "../../_components/SiteDownloads";
import { useSite, useSiteId } from "../../_components/useSite";
import { SiteSees } from "../../_components/SiteSees";
import { useSiteRecordHref } from "../../_components/siteRecordLinks";
import { useSitePager } from "../../_components/useSitePagedTable";
import { useSiteSearch, useSiteTicks } from "../../_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../_components/useSiteSort";
import { YearChart } from "../../_components/YearChart";
import { FigureCell, LocalSetupNotice, OfficeSwitch, ratingText, useOfficeId, useOfficeName } from "../local/_components/LocalParts";

type Row = { listingId: string; id: string; day: string; stars: number; text: string | null; name: string | null; guide: boolean; replyDay: string | null; replyRough: boolean; topics: string[] };
type Month = { month: string; new: number | null; total: number | null };

const STARS = ["5", "4", "3", "2", "1"] as const;
const REPLIES = ["replied", "waiting"] as const;
const SORTS: SiteSortColumns<Row, "date" | "stars" | "reply"> = {
  date: { value: (row) => row.day, first: "desc" },
  stars: { value: (row) => row.stars, first: "desc" },
  reply: { value: (row) => (row.replyDay ? 1 : 0), first: "desc" },
};
const idOf = (row: Row) => `${row.listingId}|${row.id}`;
const percent = (share: number | null) => (share === null ? null : Math.round(share * 100));
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Visibility → Reviews (docs/plans/active/reviews-redo-plan-2026-12-01.md, redone from discovery-local-reputation-ai-
 * plan.md step 2; Anthony, 1 December 2026: "do that same to the review section"): every review on the company's own
 * profiles, newest first, one line a row, and whether it has a reply. Four boxes, each beside the competitors; a 12-month
 * chart of new reviews, yours or beside the competitors'; no dates menu. A review opens its own page.
 */
export default function ReviewsPage() {
  const t = useTranslations("sites.reviews.yours");
  const tr = useTranslations("sites.reviews");
  const siteId = useSiteId();
  const site = useSite();
  const router = useRouter();
  const recordHref = useSiteRecordHref(siteId);
  const officeName = useOfficeName();
  const drafts = useSiteDrafts(siteId, "REVIEWS", site?.host ?? "site");
  const officeId = useOfficeId();
  const data = useQuery(api.siteReviews.yourReviews, { siteId, ...(officeId ? { officeId } : {}) });
  // The competitors' months are a read of their own, so Reviews reads no more than its budget (reviews-redo-plan-2026-12-01.md).
  const theirMonths = useQuery(api.siteReviews.competitorReviewMonths, { siteId, ...(officeId ? { officeId } : {}) });
  const [search, setSearch, term] = useSiteSearch();
  const [starTicks, setStars] = useSiteTicks("stars");
  const [replyTicks, setReplies] = useSiteTicks("reply");
  const [topicTicks, setTopics] = useSiteTicks("topic");
  const [siteTicks, setSites] = useSiteTicks("site");

  const office = officeId ? data?.offices.find((entry) => entry.listingId === officeId) ?? null : null;
  const sources = [...new Set((data?.listings ?? []).map((entry) => entry.source))];
  const listingOf = (id: string) => data?.listings.find((entry) => entry.listingId === id);
  const placeOf = (id: string) => {
    const entry = listingOf(id);
    if (!entry) return "";
    return entry.source === "GOOGLE" && entry.town ? officeName({ name: "", town: entry.town }) : tr(`sources.${entry.source}`);
  };
  // Every office side by side names each review's office in place of its reviewer, who is on the review's own page.
  const byOffice = !office && (data?.offices.length ?? 0) > 1;
  const stars = starTicks ?? [...STARS];
  const replies = replyTicks ?? [...REPLIES];
  const topics = topicTicks ?? data?.topics ?? [];
  const sites = siteTicks ?? sources;
  const matches = wordStartMatcher(term);
  const matching = (data?.rows as Row[] | undefined)?.filter((row) => (!matches || matches(row.text, row.name))
    && stars.includes(String(row.stars))
    && replies.includes(row.replyDay ? "replied" : "waiting")
    && (topicTicks === null || row.topics.some((topic) => topics.includes(topic)))
    && (siteTicks === null || sites.includes(listingOf(row.listingId)?.source ?? "")));
  const { rows: sorted, tableSort } = useSiteSortedList(matching, SORTS, { opening: "date", name: idOf });
  const pager = useSitePager(sorted, { isLoading: data === undefined });
  const hrefOf = (row: Row) => recordHref({ kind: "review", review: `${row.listingId}:${row.id}` });

  const business = office ? officeName(office) : data?.offices[0] ? officeName(data.offices[0]) : site?.host ?? "";
  const seen = useMemo(() => (data ? reviewsSeen(data, theirMonths, { business }) : undefined), [data, theirMonths, business]);
  const figures = data?.figures;
  const theirs = data?.competitors;
  const monthOf = (list: readonly Month[] | undefined, month: string) => list?.find((entry) => entry.month === month);
  const read = (entry: Month | undefined, measure: string) => (entry ? (measure === "new" ? entry.new : entry.total) : null);
  const fileBase = `${site?.host ?? "site"}-reviews`;
  const ratingDetail = !theirs || theirs.count === 0
    ? t("figures.noCompetitors")
    : theirs.ratingLow === null || theirs.ratingHigh === null
      ? null
      : theirs.ratingLow === theirs.ratingHigh
      ? t("figures.ratingOne", { low: ratingText(theirs.ratingLow) })
      : t("figures.ratingRange", { low: ratingText(theirs.ratingLow), high: ratingText(theirs.ratingHigh) });
  // With no competitor tracked, the first box says where to track one; the others say nothing.
  const repliedDetail = !theirs || theirs.count === 0
    ? null
    : !theirs.mostReplied || theirs.mostReplied.share === 0
      ? t("figures.noneReplied")
      : theirs.mostReplied.share === 1
        ? t("figures.mostRepliedAll", { name: theirs.mostReplied.name })
        : t("figures.mostReplied", { name: theirs.mostReplied.name, share: percent(theirs.mostReplied.share) ?? 0 });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={<MessageSquareText className="h-6 w-6 text-brand" />}
        title={t("title")}
        description={t("description")}
        action={data ? <OfficeSwitch offices={data.offices} open={officeId ?? null} allOffices /> : undefined}
      />
      <SiteSees screen="reviews" seen={data?.seen} data={seen} />
      {/* Hakken's drafted fixes (insights-analyst-plan.md I23, I39): approved and copied, or dismissed, on each draft's own page. */}
      {drafts.shown ? (
        <>
          <DataTable
            rows={drafts.pager.pageRows}
            rowKey={(row) => row.draftId}
            onRowClick={(row) => router.push(drafts.href(row.draftId))}
            search={drafts.search}
            filters={drafts.filters}
            cardHeader={<TableBar footer={drafts.pager.footer} noun="results" title={drafts.title} actions={drafts.download} />}
            empty={drafts.empty}
            footer={drafts.pager.footer}
            columns={drafts.columns}
          />
          {drafts.link}
        </>
      ) : null}
      {data && data.listings.length === 0 ? <LocalSetupNotice siteId={siteId} reason="noOffice" /> : null}

      {figures && theirs ? (
        <FigureRow>
          <Figure label={t("figures.rating")} value={ratingText(figures.googleRating)} detail={ratingDetail ? <span className="text-secondary">{ratingDetail}</span> : undefined} />
          <Figure
            label={t("figures.new")}
            emphasis
            value={formatNumber(figures.newIn)}
            detail={<span className="text-secondary">{theirs.count > 0 && theirMonths && theirMonths.newIn !== null ? t("figures.newDetail", { count: formatNumber(theirMonths.newIn) }) : t("figures.newDetailAlone")}</span>}
          />
          <Figure label={t("figures.responses")} value={t("figures.responsesValue", { replied: formatNumber(figures.replied), total: formatNumber(figures.total) })} detail={repliedDetail ? <span className="text-secondary">{repliedDetail}</span> : undefined} />
          <Figure
            label={t("figures.fiveStar")}
            value={figures.fiveStar === null ? "–" : `${percent(figures.fiveStar)}%`}
            detail={theirs.fiveStar === null ? undefined : <span className="text-secondary">{t("figures.fiveStarDetail", { share: percent(theirs.fiveStar) ?? 0 })}</span>}
          />
        </FigureRow>
      ) : null}

      <YearChart
        dated={false}
        businesses
        title={t("chartTitle")}
        exportName={fileBase}
        host={business}
        months={(data?.months ?? []).map((entry) => entry.month)}
        measures={[{ key: "new", name: t("measures.new") }, { key: "total", name: t("measures.total") }]}
        opening={["new", "total"]}
        own={(month, measure) => read(monthOf(data?.months, month), measure)}
        tracked={{
          websites: [{ key: "you", name: business, isYou: true }, ...(theirMonths?.lines ?? []).map((line) => ({ key: line.key, name: line.name, isYou: false }))],
          measures: ["new", "total"],
          value: (key, month, measure) => read(monthOf(key === "you" ? data?.months : theirMonths?.lines.find((line) => line.key === key)?.months, month), measure),
        }}
        years={(month, measure) => read(monthOf(data?.years, month), measure)}
      />

      <DataTable
        rows={pager.pageRows}
        rowKey={idOf}
        onRowClick={(row) => router.push(hrefOf(row))}
        search={{ value: search, onChange: setSearch, placeholder: t("searchPlaceholder") }}
        filters={
          <>
            <TickSelect label={t("starsFilter")} everyWord={t("anyStars")} choices={STARS.map((star) => ({ key: star, label: t("star", { count: Number(star) }) }))} ticked={stars} onChange={setStars} />
            <TickSelect label={t("replyFilter")} everyWord={t("replyEvery")} choices={REPLIES.map((entry) => ({ key: entry, label: t(`reply.${entry}`) }))} ticked={replies} onChange={setReplies} />
            {(data?.topics.length ?? 0) > 0 ? (
              <TickSelect label={t("topicFilter")} everyWord={t("topicEvery")} choices={(data?.topics ?? []).map((topic) => ({ key: topic, label: capital(topic) }))} ticked={topics} onChange={setTopics} />
            ) : null}
            {sources.length > 1 ? (
              <TickSelect label={t("sitesFilter")} everyWord={t("sitesEvery")} choices={sources.map((source) => ({ key: source, label: tr(`sources.${source}`) }))} ticked={sites} onChange={setSites} />
            ) : null}
          </>
        }
        cardHeader={<TableBar footer={pager.footer} noun="reviews" actions={<ListDownload fileName={fileBase} rows={sorted ?? []} columns={[{ header: t("columns.date"), value: (row) => row.day }, { header: t("columns.office"), value: (row) => placeOf(row.listingId) }, { header: t("columns.stars"), value: (row) => row.stars }, { header: t("columns.review"), value: (row) => row.text }, { header: t("columns.reviewer"), value: (row) => row.name }, { header: t("columns.reply"), value: (row) => row.replyDay }]} />} />}
        empty={{ icon: <MessageSquareText className="h-8 w-8 text-muted/30" />, label: term || starTicks || replyTicks || topicTicks || siteTicks ? t("noMatch") : t("empty") }}
        footer={pager.footer}
        sort={tableSort}
        columns={[
          {
            key: "review",
            header: t("columns.review"),
            className: `${CUT_COLUMN.first} min-w-[160px]`,
            cell: (row) => (row.text
              ? <RecordLinkCell cut href={hrefOf(row)}>{row.text.replace(/\s+/g, " ")}</RecordLinkCell>
              : <RecordLinkCell cut href={hrefOf(row)} className="text-[13px] text-muted">{t("starsOnly")}</RecordLinkCell>),
          },
          { key: "stars", header: t("columns.stars"), align: "right", sortable: true, cell: (row) => <FigureCell value={row.stars} /> },
          byOffice
            ? { key: "office", header: t("columns.office"), cell: (row) => <span className="block truncate text-[12px] text-secondary">{placeOf(row.listingId)}</span> }
            : { key: "reviewer", header: t("columns.reviewer"), cell: (row) => <span className="block truncate text-[12px] text-secondary">{row.name ?? "–"}</span> },
          { key: "date", header: t("columns.date"), sortable: true, cell: (row) => <span className="whitespace-nowrap font-mono text-[12px] tabular-nums text-secondary">{formatDay(row.day)}</span> },
          {
            key: "reply",
            header: t("columns.reply"),
            sortable: true,
            cell: (row) => (row.replyDay ? <StatusLabel tone="success">{t("reply.replied")}</StatusLabel> : <StatusLabel tone="warning">{t("reply.waiting")}</StatusLabel>),
          },
        ]}
      />
    </div>
  );
}
