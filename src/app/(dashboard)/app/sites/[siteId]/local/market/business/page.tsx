"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Building2 } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { pageAddress } from "@/convex/utils/urlParts";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { NoFigure } from "@/src/ui/components/screens/NoFigure";
import { DetailHeader, PagePrimaryAction } from "@/src/ui/components/screens/PageHeader";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { YearChart } from "../../../../_components/YearChart";
import { Select } from "@/src/ui/components/screens/Select";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { CUT_COLUMN, ExternalUrlCell, RecordLinkCell } from "../../../../_components/SiteCells";
import { SiteChartCard } from "../../../../_components/SiteChartCard";
import { SITE_SERIES_COLOURS, SiteBarChart } from "@/src/ui/components/charts/SiteCharts";
import { ListDownload } from "../../../../_components/SiteDownloads";
import { SiteSees } from "../../../../_components/SiteSees";
import { businessSees } from "@/convex/utils/sees/eyeData/visibilityLocal";
import { ukDay } from "@/convex/utils/calendarPeriods";
import { VisitLink } from "../../../../_components/VisitLink";
import { formatDay, formatNumber, toCsv } from "../../../../_components/siteFormat";
import { useRecordBack, useRecordKey, useSiteListHref, useSiteRecordHref } from "../../../../_components/siteRecordLinks";
import { useSite, useSiteId } from "../../../../_components/useSite";
import { useSitePager } from "../../../../_components/useSitePagedTable";
import { useSiteParam, useSiteSearch } from "../../../../_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../../../_components/useSiteSort";
import { FigureCell, ratingText } from "../../_components/LocalParts";
import { useActivityWords, type ActivityLine } from "../../_components/profileDetails";

type Prompt = { key: string; question: string; platform: "google" | "chatgpt"; it: number | null; you: number | null; href: string };
type Review = { id: string; day: string; stars: number; replied: boolean };
type Place = { search: string; volume: number | null; it: number | null; you: number | null };
type Mention = { url: string; host: string; title: string | null; day: string; kind: number; tone: number; linked: number };
type Post = ActivityLine & { day: string };

// One Show menu, one view at a time (Anthony, 1 December 2026, of today's row of buttons: "please re do these as drop
// downs - one drop down to select from"; reviews-redo-plan-2026-12-01.md). Google's AI and ChatGPT share AI visibility.
const VIEWS = ["reviews", "posts", "map", "ai", "pages"] as const;
const BYS = ["reviews", "rating", "new"] as const;
type By = (typeof BYS)[number];
type View = (typeof VIEWS)[number];
const MENTION_KINDS = ["OTHER", "NEWS", "BLOG", "FORUM", "SHOP", "ORGANISATION"] as const;
const MENTION_TONES = ["NEUTRAL", "WELL", "BADLY"] as const;
const TONE_TONE = { WELL: "success", NEUTRAL: "neutral", BADLY: "danger" } as const;
const PROMPT_SORTS: SiteSortColumns<Prompt, "question" | "platform" | "it" | "you"> = {
  question: { value: (row) => row.question, first: "asc" },
  platform: { value: (row) => row.platform, first: "asc" },
  it: { value: (row) => row.it, first: "asc" },
  you: { value: (row) => row.you, first: "asc" },
};
const REVIEW_SORTS: SiteSortColumns<Review, "day" | "stars" | "reply"> = {
  day: { value: (row) => row.day, first: "desc" },
  stars: { value: (row) => row.stars, first: "desc" },
  reply: { value: (row) => (row.replied ? 1 : 0), first: "desc" },
};
const PLACE_SORTS: SiteSortColumns<Place, "search" | "volume" | "it" | "you"> = {
  search: { value: (row) => row.search, first: "asc" },
  volume: { value: (row) => row.volume, first: "desc" },
  it: { value: (row) => row.it, first: "asc" },
  you: { value: (row) => row.you, first: "asc" },
};
const MENTION_SORTS: SiteSortColumns<Mention, "day" | "page"> = {
  day: { value: (row) => row.day, first: "desc" },
  // By the address shown, A to Z (16 December 2026).
  page: { value: (row) => pageAddress(row.url, ""), first: "asc" },
};
const POST_SORTS: SiteSortColumns<Post, "day"> = { day: { value: (row) => row.day, first: "desc" } };

/**
 * Visibility → One business (docs/plans/active/discovery-detail-and-hakken-
 * sees-plan.md §3, DS2–DS3; drawn as "Detail · One business"): a business the
 * website is up against — where Google's AI names it, where ChatGPT shows it,
 * its place on Google Maps for the website's searches, the pages naming it and
 * what it posts — each beside the website's own figure. Opened from every
 * table listing businesses; never as a modal.
 */
export default function OneBusinessPage() {
  const t = useTranslations("sites.businessRecord");
  const tm = useTranslations("sites.mentions");
  const tr = useTranslations("sites.record");
  const ty = useTranslations("sites.reviews.rivals");
  const siteId = useSiteId();
  const site = useSite();
  const router = useRouter();
  const recordHref = useSiteRecordHref(siteId);
  const listHref = useSiteListHref(siteId);
  const activity = useActivityWords();
  const back = useRecordBack("business");
  const asked = useRecordKey("business");
  const data = useQuery(api.siteBusinessDetail.businessDetail, asked ? { siteId, business: asked } : "skip");
  const track = useMutation(api.siteLocalListings.linkListing);
  const action = useAdminAction({ scope: "site-local-business" });
  const prompts: Prompt[] | undefined = data ? [
    ...data.questions.map((row) => ({ key: `google|${row.question}`, question: row.question, platform: "google" as const, it: row.it, you: row.you, href: recordHref({ kind: "question", question: row.question }) })),
    ...data.answers.map((row) => ({ key: `chatgpt|${row.answerId}`, question: row.question, platform: "chatgpt" as const, it: row.it, you: row.you, href: recordHref({ kind: "answer", answerId: row.answerId }) })),
  ] : undefined;
  // Opens on the first view with rows: a business known only on Google Maps opens on its map places.
  const counts: Record<View, number> = { reviews: data?.reviews.length ?? 0, posts: data?.posts.length ?? 0, map: data?.map.length ?? 0, ai: prompts?.length ?? 0, pages: data?.mentions.length ?? 0 };
  const [view, setView] = useSiteParam<View>("view", VIEWS.find((entry) => counts[entry] > 0) ?? "reviews", VIEWS);
  const [by, setBy] = useState<By>("reviews");
  const [search, setSearch, term] = useSiteSearch();
  const matches = wordStartMatcher(term);

  const reviews = useSiteSortedList(data?.reviews, REVIEW_SORTS, { opening: "day", name: (row) => row.id, table: "reviews" });
  const reviewsPager = useSitePager(reviews.rows, { isLoading: data === undefined, table: "reviews" });
  const promptRows = useSiteSortedList(prompts?.filter((row) => !matches || matches(row.question)), PROMPT_SORTS, { opening: "it", name: (row) => row.key, table: "ai" });
  const promptsPager = useSitePager(promptRows.rows, { isLoading: data === undefined, table: "ai" });
  const places = useSiteSortedList(data?.map.filter((row) => !matches || matches(row.search)), PLACE_SORTS, { opening: "volume", name: (row) => row.search, table: "map" });
  const placesPager = useSitePager(places.rows, { isLoading: data === undefined, table: "map" });
  const mentions = useSiteSortedList(data?.mentions.filter((row) => !matches || matches(row.title, row.host)), MENTION_SORTS, { opening: "day", name: (row) => row.url, table: "pages" });
  const mentionsPager = useSitePager(mentions.rows, { isLoading: data === undefined, table: "pages" });
  const posts = useSiteSortedList((data?.posts as Post[] | undefined)?.filter((row) => !matches || matches(row.text)), POST_SORTS, { opening: "day", name: (row) => `${row.day}${row.kind}${row.text ?? ""}`, table: "posts" });
  const postsPager = useSitePager(posts.rows, { isLoading: data === undefined, table: "posts" });

  const icon = <Building2 className="h-6 w-6 text-brand" />;
  if (!asked) return <DetailHeader back={back} icon={icon} title={t("missingTitle")} description={t("missingBody")} />;

  const placeWords = (place: number | null) => (place === null ? null : t("place", { place }));
  const youCell = (place: number | null, missing: string) => (place === null ? <StatusLabel tone="neutral">{missing}</StatusLabel> : <StatusLabel tone="success">{placeWords(place)}</StatusLabel>);
  const fileBase = `${site?.host ?? "site"}-${data?.host ?? "business"}`;
  const searchBox = { value: search, onChange: setSearch, placeholder: t("searchPlaceholder") };
  const views = (
    <Select chip={{ label: `${t("show")}: ${t(`views.${view}`)}` }} aria-label={t("show")} value={view} onChange={(next) => setView(next as View)}>
      {VIEWS.map((entry) => <option key={entry} value={entry}>{t(`views.${entry}`)}</option>)}
    </Select>
  );
  const description = data
    ? [data.category, data.town && (data.km !== null ? t("townAway", { town: data.town, km: data.km.toLocaleString("en-GB") }) : data.town), data.host].filter(Boolean).join(" · ") || t("descriptionLoading")
    : t("descriptionLoading");
  const f = data?.figures;
  const percent = (share: number | null) => (share === null ? null : Math.round(share * 100));
  const yours = (value: string | null) => <span className="text-muted">{t("figures.yours", { value: value ?? "–" })}</span>;
  const bars = (data?.beside ?? [])
    .map((row) => ({ label: row.you ? ty("youRow", { name: row.name }) : row.name, it: row.it, value: by === "reviews" ? row.reviews : by === "rating" ? row.rating : row.newIn }))
    .filter((row) => row.value !== null)
    .sort((left, right) => (right.value ?? 0) - (left.value ?? 0));
  const byName = t(`chart.by.${by}`);
  // The 12-month chart's lines: your office, then it. Posts, reviews, rating and photos are read only for a competitor
  // you track, so any other business's chart is its local pack and local rank on your searches.
  const lines = data?.lines ?? [];
  const months = lines[0]?.months.map((entry) => entry.month) ?? [];
  const itKey = lines.find((line) => !line.you)?.key ?? "";
  const lineValue = (key: string, month: string, measure: string) => {
    const point = lines.find((line) => line.key === key)?.months.find((entry) => entry.month === month) as Record<string, number | null> | undefined;
    return point?.[measure] ?? null;
  };
  const yearMeasures = (data?.watched ? ["posts", "reviews", "newReviews", "rating", "photos"] : ["inPack", "average"]).map((key) => ({ key, name: t(`yearMeasures.${key}`) }));

  return (
    <div className="flex flex-col gap-6">
      <DetailHeader
        back={back}
        icon={icon}
        title={data?.name ?? asked.replace(/^listing:/, "")}
        description={description}
        pills={data ? (
          <>
            {data.watched ? <StatusLabel tone="neutral">{t("labels.rival")}</StatusLabel> : null}
            {data.rivalId ? <RecordLinkCell href={recordHref({ kind: "rival", rivalId: data.rivalId })} className="text-[12px] text-secondary">{t("labels.rankings")}</RecordLinkCell> : null}
          </>
        ) : undefined}
        action={data ? (
          <div className="flex flex-wrap items-center gap-3">
            {/* A business you don't track: tracking it is the page's one main action (local-redo-plan-2026-12-01.md). */}
            {!data.watched && data.listingId ? (
              <PagePrimaryAction disabled={action.isBusy("track")} onClick={() => void action.run(() => track({ siteId, listingId: data.listingId!, role: "RIVAL" }), { key: "track", fallbackMessage: t("trackFailed") })}>
                {t("track")}
              </PagePrimaryAction>
            ) : null}
            {data.host ? <VisitLink icon href={`https://${data.host}`}>{t("visit", { host: data.host })}</VisitLink> : null}
            {data.profileUrl ? <VisitLink icon href={data.profileUrl}>{t("openOnGoogle")}</VisitLink> : null}
          </div>
        ) : undefined}
      />
      <SiteSees screen="business" seen={data?.seen} data={businessSees(data, ukDay(), { you: site?.host ?? "" })} />

      {data === undefined || !f ? (
        <div className="h-40 animate-pulse rounded-2xl bg-sidebar/30" aria-busy="true" aria-label={tr("loading")} />
      ) : (
        <>
          {data.watched ? (
            <FigureRow>
              <Figure label={t("figures.rating")} value={ratingText(f.rating)} detail={yours(f.ratingYou === null ? null : ratingText(f.ratingYou))} />
              <Figure label={t("figures.reviews")} value={f.reviews === null ? "–" : formatNumber(f.reviews)} detail={yours(f.reviewsYou === null ? null : formatNumber(f.reviewsYou))} />
              <Figure label={t("figures.newReviews")} value={f.newIn === null ? "–" : formatNumber(f.newIn)} detail={<span className="text-muted">{t("figures.newYours", { value: f.newInYou === null ? "–" : formatNumber(f.newInYou) })}</span>} />
              <Figure label={t("figures.responses")} value={f.replied === null ? "–" : `${percent(f.replied)}%`} detail={yours(f.repliedYou === null ? null : `${percent(f.repliedYou)}%`)} />
            </FigureRow>
          ) : (
            // A business you don't track: only what's read for every business near you, so no box is ever a dash.
            <FigureRow columns={3}>
              <Figure label={t("figures.rating")} value={ratingText(f.rating)} detail={yours(f.ratingYou === null ? null : ratingText(f.ratingYou))} />
              <Figure label={t("figures.reviews")} value={f.reviews === null ? "–" : formatNumber(f.reviews)} detail={yours(f.reviewsYou === null ? null : formatNumber(f.reviewsYou))} />
              <Figure
                label={t("figures.localPack")}
                emphasis
                value={t("figures.localPackOf", { count: data.map.filter((row) => row.it !== null && row.it <= 3).length, of: data.map.length })}
                detail={<span className="text-muted">{t("figures.localPackDetail")}</span>}
              />
            </FigureRow>
          )}

          <SiteChartCard
            title={t("chart.title")}
            hint={t(`chart.hint.${by}`, { name: data.name })}
            exportName={`${fileBase}-against-you`}
            csv={() => toCsv([t("columns.business"), byName], bars.map((row) => [row.label, row.value]))}
            enoughData={bars.length > 0}
            dated={false}
            controls={
              <div className="flex flex-wrap items-center gap-3">
                <Select chip={{ label: `${t("show")}: ${byName}` }} aria-label={t("show")} value={by} onChange={(next) => setBy(next as By)}>
                  {BYS.map((choice) => <option key={choice} value={choice}>{t(`chart.by.${choice}`)}</option>)}
                </Select>
              </div>
            }
          >
            <SiteBarChart
              data={bars}
              named
              height={240}
              series={[{ key: "value", name: byName, colour: SITE_SERIES_COLOURS[1] }]}
              highlight={{ colour: SITE_SERIES_COLOURS[0], rows: (row) => row.it === true }}
              labels={(value) => (by === "rating" ? value.toFixed(1) : formatNumber(value))}
              formatScale={by === "rating" ? (value) => value.toFixed(1) : undefined}
            />
          </SiteChartCard>

          {lines.length > 1 ? (
            <YearChart
              dated={false}
              businesses
              title={t("yearTitle", { name: data.name })}
              exportName={`${fileBase}-and-you`}
              host={lines.find((line) => line.you)?.name ?? ""}
              months={months}
              measures={yearMeasures}
              opening={[yearMeasures[0].key]}
              openingLines="tracked"
              reversed={["average"]}
              own={(month, measure) => lineValue(itKey, month, measure)}
              tracked={{ websites: lines.map((line) => ({ key: line.key, name: line.name, isYou: line.you })), measures: yearMeasures.map((measure) => measure.key), value: lineValue }}
            />
          ) : null}

          {view === "reviews" ? (
            <DataTable
              rows={reviewsPager.pageRows}
              rowKey={(row) => row.id}
              filters={views}
              cardHeader={<TableBar footer={reviewsPager.footer} noun="reviews" actions={<ListDownload fileName={`${fileBase}-reviews`} rows={reviews.rows ?? []} columns={[{ header: t("columns.date"), value: (row) => row.day }, { header: t("columns.stars"), value: (row) => row.stars }, { header: t("columns.reply"), value: (row) => (row.replied ? t("reply.replied") : t("reply.waiting")) }]} />}>{f.reviews !== null && data.reviews.length > 0 ? <span className="text-[13px] text-secondary">{t("reviewsBar", { total: formatNumber(f.reviews) })}</span> : null}</TableBar>}
              empty={{ icon: <Building2 className="h-8 w-8 text-muted/30" />, label: data.watched ? t("reviewsEmpty") : t("reviewsEmptyTrack") }}
              footer={reviewsPager.footer}
              sort={reviews.tableSort}
              columns={[
                { key: "day", header: t("columns.date"), sortable: true, className: "min-w-[160px]", cell: (row) => <span className="block truncate font-mono text-[12px] tabular-nums text-foreground">{formatDay(row.day)}</span> },
                { key: "stars", header: t("columns.stars"), align: "right", sortable: true, cell: (row) => <FigureCell value={row.stars} /> },
                { key: "reply", header: t("columns.reply"), sortable: true, cell: (row) => (row.replied ? <StatusLabel tone="success">{t("reply.replied")}</StatusLabel> : <StatusLabel tone="neutral">{t("reply.waiting")}</StatusLabel>) },
              ]}
            />
          ) : view === "ai" ? (
            <DataTable
              rows={promptsPager.pageRows}
              rowKey={(row) => row.key}
              filters={views}
              search={searchBox}
              onRowClick={(row) => router.push(row.href)}
              cardHeader={<TableBar footer={promptsPager.footer} noun="questions" actions={<ListDownload fileName={`${fileBase}-ai-visibility`} rows={promptRows.rows ?? []} columns={[{ header: t("columns.prompt"), value: (row) => row.question }, { header: t("columns.platformHint"), value: (row) => t(`platforms.${row.platform}`) }, { header: t("columns.it"), value: (row) => row.it }, { header: t("columns.you"), value: (row) => row.you }]} />} />}
              empty={{ icon: <Building2 className="h-8 w-8 text-muted/30" />, label: term ? t("noMatch") : data.rivalId ? t("aiEmpty") : t("notWatched") }}
              footer={promptsPager.footer}
              sort={promptRows.tableSort}
              columns={[
                { key: "question", header: t("columns.prompt"), sortable: true, className: `${CUT_COLUMN.first} min-w-[160px]`, cell: (row) => <RecordLinkCell cut href={row.href}>{row.question}</RecordLinkCell> },
                { key: "platform", header: <span className="whitespace-nowrap" title={t("columns.platformHint")}>{t("columns.platform")}</span>, sortable: true, cell: (row) => <span className="whitespace-nowrap text-[12px] text-secondary">{t(`platforms.${row.platform}`)}</span> },
                { key: "it", header: t("columns.it"), align: "right", sortable: true, cell: (row) => (row.it === null ? <NoFigure /> : <span className="font-mono text-[12px] tabular-nums">{placeWords(row.it)}</span>) },
                { key: "you", header: t("columns.you"), sortable: true, cell: (row) => youCell(row.you, row.platform === "google" ? t("notNamed") : t("notShown")) },
              ]}
            />
          ) : view === "map" ? (
            <DataTable
              rows={placesPager.pageRows}
              rowKey={(row) => row.search}
              filters={views}
              search={searchBox}
              onRowClick={(row) => router.push(listHref("local/maps/search", { keyword: row.search }))}
              cardHeader={<TableBar footer={placesPager.footer} noun="searches" actions={<ListDownload fileName={`${fileBase}-map`} rows={places.rows ?? []} columns={[{ header: t("columns.search"), value: (row) => row.search }, { header: t("columns.volume"), value: (row) => row.volume }, { header: t("columns.it"), value: (row) => row.it }, { header: t("columns.you"), value: (row) => row.you }]} />} />}
              empty={{ icon: <Building2 className="h-8 w-8 text-muted/30" />, label: term ? t("noMatch") : t("mapEmpty") }}
              footer={placesPager.footer}
              sort={places.tableSort}
              columns={[
                { key: "search", header: t("columns.search"), sortable: true, cell: (row) => <RecordLinkCell href={listHref("local/maps/search", { keyword: row.search })}>{row.search}</RecordLinkCell> },
                { key: "volume", header: t("columns.volume"), align: "right", sortable: true, cell: (row) => <FigureCell value={row.volume} /> },
                { key: "it", header: t("columns.it"), align: "right", sortable: true, cell: (row) => <FigureCell value={row.it} /> },
                { key: "you", header: t("columns.you"), sortable: true, cell: (row) => (row.you === null ? <StatusLabel tone="neutral">{t("notOnMap")}</StatusLabel> : <StatusLabel tone="success">{formatNumber(row.you)}</StatusLabel>) },
              ]}
            />
          ) : view === "pages" ? (
            <DataTable
              rows={mentionsPager.pageRows}
              rowKey={(row) => row.url}
              filters={views}
              search={searchBox}
              onRowClick={(row) => window.open(row.url, "_blank", "noopener,noreferrer")}
              cardHeader={<TableBar footer={mentionsPager.footer} noun="mentions" actions={<ListDownload fileName={`${fileBase}-mentions`} rows={mentions.rows ?? []} columns={[{ header: t("columns.date"), value: (row) => row.day }, { header: t("columns.address"), value: (row) => pageAddress(row.url, "") }, { header: t("columns.title"), value: (row) => row.title ?? "" }, { header: t("columns.kind"), value: (row) => tm(`kinds.${MENTION_KINDS[row.kind]}`) }, { header: t("columns.tone"), value: (row) => tm(`toneOne.${MENTION_TONES[row.tone]}`) }, { header: t("columns.link"), value: (row) => (row.linked ? t("linksToIt") : t("noLink")) }]} />} />}
              empty={{ icon: <Building2 className="h-8 w-8 text-muted/30" />, label: term ? t("noMatch") : data.rivalId ? t("pagesEmpty") : t("notWatched") }}
              footer={mentionsPager.footer}
              sort={mentions.tableSort}
              columns={[
                { key: "day", header: t("columns.date"), sortable: true, cell: (row) => <span className="whitespace-nowrap text-[12px] text-secondary">{formatDay(row.day)}</span> },
                {
                  key: "page",
                  header: t("columns.address"),
                  sortable: true,
                  className: CUT_COLUMN.first,
                  // By its address since 16 December 2026, as every screen names a page: one line, its title only on hover.
                  cell: (row) => <ExternalUrlCell cut url={row.url} label={pageAddress(row.url, "")} hover={row.title ? `${row.title}\n${row.url}` : undefined} />,
                },
                { key: "kind", header: t("columns.kind"), cell: (row) => <TagLabel>{tm(`kinds.${MENTION_KINDS[row.kind]}`)}</TagLabel> },
                { key: "tone", header: t("columns.tone"), cell: (row) => <StatusLabel tone={TONE_TONE[MENTION_TONES[row.tone]]}>{tm(`toneOne.${MENTION_TONES[row.tone]}`)}</StatusLabel> },
                { key: "link", header: t("columns.link"), cell: (row) => (row.linked ? <StatusLabel tone="success">{t("linksToIt")}</StatusLabel> : <StatusLabel tone="neutral">{t("noLink")}</StatusLabel>) },
              ]}
            />
          ) : (
            <DataTable
              rows={postsPager.pageRows}
              rowKey={(row) => `${row.day}${row.kind}${row.text ?? ""}`}
              filters={views}
              search={searchBox}
              rowClickable={() => Boolean(data.profileUrl)}
              onRowClick={() => { if (data.profileUrl) window.open(data.profileUrl, "_blank", "noopener,noreferrer"); }}
              cardHeader={<TableBar footer={postsPager.footer} noun="rivalActions" actions={<ListDownload fileName={`${fileBase}-posts`} rows={posts.rows ?? []} columns={[{ header: t("columns.date"), value: (row) => row.day }, { header: t("columns.what"), value: activity.what }, { header: t("columns.detail"), value: activity.detail }]} />} />}
              empty={{ icon: <Building2 className="h-8 w-8 text-muted/30" />, label: term ? t("noMatch") : t("postsEmpty") }}
              footer={postsPager.footer}
              sort={posts.tableSort}
              columns={[
                { key: "day", header: t("columns.date"), sortable: true, cell: (row) => <span className="whitespace-nowrap text-[12px] text-secondary">{formatDay(row.day)}</span> },
                { key: "what", header: t("columns.what"), cell: (row) => <TagLabel>{activity.what(row)}</TagLabel> },
                { key: "detail", header: t("columns.detail"), cell: (row) => <span className="text-[12px] text-secondary">{activity.detail(row)}</span> },
              ]}
            />
          )}
        </>
      )}
    </div>
  );
}
