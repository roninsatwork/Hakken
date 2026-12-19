"use client";

import { useMemo } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { Search, TrendingUp } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { CHART_SERIES_ORANGE } from "@/src/ui/components/charts/chartPalette";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { LoadingBlock } from "@/src/ui/components/screens/LoadingBlock";
import { Notice } from "@/src/ui/components/screens/Notice";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { HakkenSees } from "@/src/ui/components/screens/HakkenSees";
import { RankRows, type RankDot } from "@/src/ui/components/screens/RankRows";
import { SectionBar } from "@/src/ui/components/screens/SectionBar";
import { ExternalUrlCell, PageLinkCell } from "../../../../sites/_components/SiteCells";
import { formatNumber } from "../../../../sites/_components/siteFormat";
import { useSitePager } from "../../../../sites/_components/useSitePagedTable";
import { useSiteSearch } from "../../../../sites/_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../../../sites/_components/useSiteSort";
import { useQueryOrFailed } from "@/src/hooks/useQueryOrFailed";
import { keywordEyeData, NotCheckedYet, rivalColours, theirPage, theirUrl, type KeywordRanks } from "../../../_components/pages/PageRanks";
import { useKeywordPageBack, useKeywordPageLink, usePartHref } from "../../../_components/pages/pagesHrefs";
import { useDayWithYear, useInsightsHost } from "../../../_components/pages/PagesWords";

/** The page's parts, one under the next, spaced as every Insights page spaces them. */
const SCREEN = "flex flex-col gap-9 pb-8";
const NARROW = "w-px whitespace-nowrap";
/** The keyword page's key in the eye's screen list (`convex/utils/sees/screenEntries/insights.ts`). */
const EYE_SCREEN = "insights.pageKeyword";

type Ready = Extract<KeywordRanks, { state: "READY" }>;
/** A row of the pages table: the website's own page, or a tracked website's. */
type PageRow = { siteId: string; host: string; yours: boolean; position: number; address: string; url: string | null; key: string | null; day: string | null; aheadBy: number | null };
type PageSort = "page" | "position" | "ahead" | "day";
const PAGE_SORTS: SiteSortColumns<PageRow, PageSort> = {
  page: { value: (row) => row.address, first: "asc" },
  position: { value: (row) => row.position, first: "asc" },
  ahead: { value: (row) => row.aheadBy, first: "desc" },
  day: { value: (row) => row.day, first: "desc" },
};

/**
 * Insights → Pages → a page → a keyword, opened from the page's part 07 (insights-page-tracked-ranks-plan-2026-12-18.md;
 * the canvas's board Keyword): where the website and every tracked website rank on Google for one keyword, at each
 * website's newest check in Visibility, read as Visibility's own keyword screen reads it. No dates menu: Visibility
 * checks once a month, and only its newest check is shown. Your page opens its Insights page; a tracked website's page
 * opens nothing, as it isn't the company's (the Cannibalisation keyword page does the same). A click stays inside Insights.
 */
export default function InsightsKeywordPage() {
  const t = useTranslations("insights.pages.keyword");
  const { siteId } = useParams<{ siteId: string }>();
  const id = siteId as Id<"companyWebsites">;
  const params = useSearchParams();
  const keyword = params.get("keyword") ?? "";
  const key = params.get("key") ?? "/";
  const host = useInsightsHost(siteId);
  const back = useKeywordPageBack(siteId);
  const tp = useTranslations("insights.pages");
  // A failed read says so on the page, with its header and the way back (useQueryOrFailed).
  const asked = useQueryOrFailed(api.insightsPageRanks.keywordRanks, keyword ? { siteId: id, keyword, key } : "skip");
  const read = asked === "FAILED" ? undefined : asked;
  const day = useDayWithYear();
  const from = read?.state === "READY" ? read.from ?? key : key;
  const header = (pills?: React.ReactNode) => (
    <DetailHeader
      back={{ label: from, href: back }}
      icon={<Search className="h-6 w-6 text-brand" />}
      title={read?.state === "READY" ? read.keyword : keyword}
      description={t("description")}
      pills={pills}
    />
  );
  if (!keyword) return <div className={SCREEN}>{header()}<Notice>{t("notFound")}</Notice></div>;
  if (asked === "FAILED") return <div className={SCREEN}>{header()}<Notice>{tp("loadFailed")}</Notice></div>;
  if (read === undefined || !host) return <div className={SCREEN}>{header()}<LoadingBlock className="h-40" /></div>;
  if (read.state === "OFF") return <div className={SCREEN}>{header()}<Notice>{t("off")}</Notice></div>;
  return <KeywordScreen read={read} host={host} header={header} day={day} siteId={siteId} back={{ label: from, href: back }} />;
}

function KeywordScreen({ read, host, header, day, siteId, back }: {
  read: Ready;
  back: { label: string; href: string };
  host: string;
  header: (pills?: React.ReactNode) => React.ReactNode;
  day: (day: string) => string;
  siteId: string;
}) {
  const t = useTranslations("insights.pages.keyword");
  const tn = useTranslations("sites.seesNames");
  const partHref = usePartHref();
  const yours = read.yours;
  const mine = yours?.position ?? null;
  const placed = read.tracked.filter((standing) => standing.position !== null);
  const colourOf = rivalColours(read.websites, new Set(placed.map((standing) => standing.siteId as string)));
  const top = placed[0] ?? null;
  const above = mine === null ? placed.length : placed.filter((standing) => (standing.position as number) < mine).length;
  const page = yours ? yours.page || "/" : null;

  const dots: RankDot[] = [
    ...placed.map((standing): RankDot => ({
      key: standing.siteId,
      name: standing.host,
      position: standing.position as number,
      colour: colourOf(standing.siteId),
      page: theirPage(standing.host, standing.page, host),
      day: standing.day ? day(standing.day) : undefined,
    })),
    ...(yours && mine !== null ? [{ key: "yours", name: host, position: mine, colour: CHART_SERIES_ORANGE, page: page ?? "/", yours: true, day: day(yours.day) }] : []),
  ];
  const rows: PageRow[] = [
    ...(yours && mine !== null ? [{ siteId: "yours", host, yours: true, position: mine, address: page ?? "/", url: null, key: yours.key, day: yours.day, aheadBy: null }] : []),
    ...placed.map((standing) => ({
      siteId: standing.siteId,
      host: standing.host,
      yours: false,
      position: standing.position as number,
      address: theirPage(standing.host, standing.page, host) ?? standing.host,
      url: theirUrl(standing.host, standing.page),
      key: null,
      day: standing.day,
      aheadBy: mine !== null && (standing.position as number) < mine ? mine - (standing.position as number) : null,
    })),
  ];

  // The figures on the screen for the eye, each as it's shown; a step links to a part of this page or back to the page.
  // Named as Visibility's keyword screen names them, so its rules read this keyword the same way.
  const eyeData = keywordEyeData(read, host, { rivals: tn("trackedTypical"), rivalsAbove: tn("trackedAbove"), rivalsMissing: tn("trackedMissing") });
  const eyeLinks = [
    { label: t("ranks.title"), href: partHref("ranks") },
    { label: t("pages.title"), href: partHref("pages") },
    back,
  ];

  return (
    <div className={SCREEN}>
      <HakkenSees says={[]} steps={[]} advice={EYE_SCREEN} page={{ screen: EYE_SCREEN, siteId: siteId as Id<"companyWebsites">, data: eyeData, links: eyeLinks }} />
      {header(yours ? <span className="text-[12px] text-muted">{t("checked", { day: day(yours.day) })}</span> : undefined)}
      <FigureRow columns={4}>
        <Figure
          label={t("boxes.yours")}
          value={mine === null ? "–" : formatNumber(mine)}
          about={page ? t("boxes.yoursAbout", { page, keyword: read.keyword }) : t("boxes.yoursNone", { host })}
          href={partHref("ranks")}
        />
        <Figure
          label={t("boxes.top")}
          value={top ? formatNumber(top.position as number) : "–"}
          about={top ? t("boxes.topAbout", { host: top.host }) : t("boxes.topNone")}
          href={partHref("pages")}
        />
        <Figure label={t("boxes.ahead")} value={formatNumber(above)} about={page ? t("boxes.aheadAbout", { page }) : t("boxes.aheadAboutNone")} href={partHref("pages")} />
        <Figure label={t("boxes.volume")} value={read.volume === null ? "–" : formatNumber(read.volume)} about={t("boxes.volumeAbout", { keyword: read.keyword })} />
      </FigureRow>
      <section id="ranks" className="flex scroll-mt-6 flex-col gap-4">
        <SectionBar icon={<TrendingUp />} title={t("ranks.title")} description={t("ranks.description", { keyword: read.keyword })} />
        <RankRows
          rows={[{ key: read.keyword, label: read.keyword, dots }]}
          heading={t("ranks.keyword")}
          label={t("ranks.label", { keyword: read.keyword })}
          hover={{ position: t("ranks.position"), page: t("ranks.page"), day: t("ranks.checked") }}
        />
        <NotCheckedYet websites={read.websites} />
      </section>
      <section id="pages" className="flex scroll-mt-6 flex-col gap-4">
        <SectionBar title={t("pages.title")} description={t("pages.description")} />
        <PagesTable rows={rows} siteId={siteId} day={day} keyword={read.keyword} host={host} />
      </section>
    </div>
  );
}

/** The page Google showed for each website, best first: yours opens its Insights page, a tracked website's its live page in a new tab. */
function PagesTable({ rows: all, siteId, day, keyword, host }: { rows: PageRow[]; siteId: string; day: (day: string) => string; keyword: string; host: string }) {
  const t = useTranslations("insights.pages.keyword.pages");
  // Your page keeps the way back to the list this keyword was reached from.
  const pageLink = useKeywordPageLink(siteId);
  const [search, setSearch, settled] = useSiteSearch();
  const matches = wordStartMatcher(settled.toLowerCase());
  const kept = useMemo(() => all.filter((row) => !matches || matches(row.address) || matches(row.host)), [all, matches]);
  const { rows, tableSort } = useSiteSortedList(kept, PAGE_SORTS, { opening: "position", name: (row) => row.address });
  const pages = useSitePager(rows);
  return (
    <DataTable
      rows={pages.pageRows}
      rowKey={(row) => row.siteId}
      search={{ value: search, onChange: setSearch, placeholder: t("search") }}
      empty={{ icon: <Search className="h-8 w-8 text-muted/30" />, label: settled ? t("noMatch") : t("none", { keyword }) }}
      footer={pages.footer}
      sort={tableSort}
      columns={[
        {
          key: "page",
          header: t("page"),
          sortable: true,
          className: "w-full max-w-0 min-w-[160px]",
          // Yours opens its Insights page; a tracked website's opens its live page in a new tab ("Open their page").
          cell: (row) => (row.yours && row.key ? <PageLinkCell href={pageLink(row.key)} page={row.address} />
            : row.url ? <ExternalUrlCell url={row.url} label={row.address} cut />
              : <span className="block truncate text-[12px] text-secondary" title={row.address}>{row.address}</span>),
        },
        { key: "position", header: <span title={t("positionHover", { keyword })}>{t("position")}</span>, sortable: true, align: "right", className: NARROW, cell: (row) => <span className="font-mono text-[12px]">{formatNumber(row.position)}</span> },
        { key: "ahead", header: <span title={t("aheadHover", { host })}>{t("ahead")}</span>, sortable: true, align: "right", className: NARROW, cell: (row) => <span className="font-mono text-[12px]">{row.aheadBy === null ? "–" : formatNumber(row.aheadBy)}</span> },
        { key: "day", header: <span title={t("dayHover")}>{t("day")}</span>, sortable: true, className: NARROW, cell: (row) => <span className="text-[13px] text-foreground">{row.day ? day(row.day) : "–"}</span> },
      ]}
    />
  );
}
