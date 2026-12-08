"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useTranslations } from "next-intl";
import { FileText, Network } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { SITE_SERIES_COLOURS, SiteBarChart } from "@/src/ui/components/charts/SiteCharts";
import { CHART_COMPARATOR_GREY } from "@/src/ui/components/charts/chartPalette";
import { RecordLinkCell } from "@/src/app/(dashboard)/app/sites/_components/SiteCells";
import { TopicChartCard } from "../TopicChartCard";
import { formatDayInWords } from "@/src/app/(dashboard)/app/sites/_components/siteFormat";
import { useSitePager } from "@/src/app/(dashboard)/app/sites/_components/useSitePagedTable";
import { useSiteSortedList, type SiteSortColumns } from "@/src/app/(dashboard)/app/sites/_components/useSiteSort";
import { useSiteSearch } from "@/src/app/(dashboard)/app/sites/_components/useSiteParam";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { useTopics } from "../TopicsContext";
import { keywordHref, sitePageHref, subtopicHref, topicHref, topicsHref, yourPageHref, yourPagesHref } from "../topicHrefs";
import { NARROW, fmt, mono, quietDash } from "../TopicCells";
import { KeywordsScreen, NO_KEY, PageLink, PlaceBands, YOU_COLOUR, head, type KeywordLinks } from "./DetailParts";
import { DetailColumn, EmptyDetail, EmptyState, useLastChecked, type Checked } from "./DetailFrame";
import { inSentence, keyRowsOf } from "./detailData";
import { openingKey } from "../openingKey";

/**
 * Your pages across every topic, and one page of yours (the Topics canvas's boards "yourpages" and "yourpage"): every
 * page that ranks or that the site audit found, with the topic it ranks in most, its length and the links to it, and a page's own keywords.
 */

/** The build's websites, the company's own first, as each keyword's places count them. */
function useBuildHosts(siteId: Id<"companyWebsites">): string[] | undefined {
  const home = useQuery(api.topicScreens.topicsHome, { siteId });
  return home === undefined ? undefined : (home.build?.sites.map((site) => site.host) ?? []);
}

export function YourPagesView() {
  const t = useTranslations("insights.topics.detail");
  const { siteId, model, loading } = useTopics();
  const params = useSearchParams();
  const data = useQuery(api.topicPageScreens.yourTopicPages, { siteId });
  if (loading || data === undefined) return null;
  if (!model || !data) return <EmptyDetail back={{ label: t("topics"), href: topicsHref(siteId) }} title={t("empty.noBuildTitle")} description={t("empty.noBuild")} />;
  return (
    <DetailColumn>
      {/* Only your pages are here, so only your website's check is said (8 December 2026). */}
      {/* The topics you rank in, as Topics counts them: a page counts in every topic it ranks in, not only its main one. */}
      <YourPages key={openingKey(params)} siteId={siteId} data={data} checked={{ span: model.ownChecked, day: model.rankedOn }} topicsRanked={model.topics.filter((topic) => (topic.sites[model.host]?.ranked ?? 0) > 0).length} />
    </DetailColumn>
  );
}

type YourPagesData = NonNullable<FunctionReturnType<typeof api.topicPageScreens.yourTopicPages>>;
type SitePage = YourPagesData["pages"][number];
type Ranks = "ranks" | "none";
const RANKS: Ranks[] = ["ranks", "none"];
/** How far a page is from the home page, as the "From home" filter splits them. */
type Reach = "near" | "deep" | "unaudited";
const REACHES: Reach[] = ["near", "deep", "unaudited"];
/** A page ranks in a topic when it ranks for any keyword of one, the home page too (8 December 2026: "home in"). */
const ranksInTopic = (row: SitePage) => row.keywords > 0;
const inAudit = (row: SitePage) => row.depth !== null || row.words !== null || row.linksIn !== null;
// A page the audit found is near or deep by its clicks from home, so the reach filter holds every page the Pages box counts.
const reachOf = (row: SitePage): Reach => (!inAudit(row) ? "unaudited" : (row.depth ?? 0) >= 3 ? "deep" : "near");
const SORTS: SiteSortColumns<SitePage, "page" | "keywords" | "words" | "depth" | "linksIn"> = {
  page: { value: (row) => row.page, first: "asc" },
  keywords: { value: (row) => row.keywords, first: "desc" },
  words: { value: (row) => row.words, first: "desc" },
  depth: { value: (row) => row.depth, first: "desc" },
  linksIn: { value: (row) => row.linksIn, first: "asc" },
};

function YourPages({ siteId, data, checked: days, topicsRanked }: { siteId: Id<"companyWebsites">; data: YourPagesData; checked: Checked; topicsRanked: number }) {
  const td = useTranslations("insights.topics.detail");
  const t = useTranslations("insights.topics.detail.yourPages");
  const tt = useTranslations("insights.topics.detail.table");
  const tp = useTranslations("insights.topics.detail.pages");
  const checked = useLastChecked(days);
  const params = useSearchParams();
  const shown = params.get("show");
  const [ticked, setTicked] = useState<string[]>(shown === "ranks" || shown === "none" ? [shown] : [...RANKS]);
  // `?reach=near,deep` opens on the pages in the site audit, `?reach=deep` on those 3 clicks or more from home.
  const asked = (params.get("reach") ?? "").split(",").filter((reach) => (REACHES as string[]).includes(reach));
  const [reaches, setReaches] = useState<string[]>(asked.length > 0 ? asked : [...REACHES]);
  const [search, setSearch, settled] = useSiteSearch();
  const matches = wordStartMatcher(settled.toLowerCase());
  const all = data.pages;
  const list = all.filter((row) => ticked.includes(ranksInTopic(row) ? "ranks" : "none") && reaches.includes(reachOf(row)) && (!matches || matches(row.page.replace(/[/-]/g, " ").trim()) || (row.topic ? matches(row.topic.name.toLowerCase()) : false)));
  const { rows: sorted, tableSort } = useSiteSortedList(list, SORTS, { opening: "keywords", name: (row) => row.page });
  const pager = useSitePager(sorted);
  const audited = all.filter(inAudit);
  const ranking = all.filter(ranksInTopic);
  const opens = (opening: string) => `${yourPagesHref(siteId)}${opening}#pages`;
  const day = data.auditDay ? formatDayInWords(data.auditDay) : null;
  const steps = [0, 1, 2, 3, 4];
  const chart = steps.map((step) => {
    const here = audited.filter((row) => (step === 4 ? (row.depth as number) >= 4 : row.depth === step));
    return { label: step === 0 ? t("home") : step === 4 ? t("fourOrMore") : t("clicks", { count: step }), ranks: here.filter(ranksInTopic).length, none: here.filter((row) => !ranksInTopic(row)).length };
  });
  const notAudited = quietDash(t("notAudited"));
  return (
    <>
      <DetailHeader
        back={{ label: td("topics"), href: topicsHref(siteId) }}
        icon={<FileText className="h-6 w-6 text-brand" />}
        title={t("title")}
        description={t("description")}
        pills={checked}
      />
      <FigureRow columns={4}>
        <Figure emphasis label={t("pages")} value={day ? fmt(audited.length) : "–"} href={opens("?reach=near,deep")} detail={day ? t("pagesDetail", { day, count: fmt(data.auditFound ?? audited.length) }) : t("noAudit")} />
        <Figure label={t("ranking")} value={fmt(ranking.length)} href={opens("?show=ranks")} detail={t("rankingDetail", { count: fmt(topicsRanked) })} />
        <Figure label={t("none")} value={fmt(all.length - ranking.length)} href={opens("?show=none")} detail={t("noneDetail")} />
        <Figure label={t("deep")} value={day ? fmt(audited.filter((row) => reachOf(row) === "deep").length) : "–"} href={opens("?reach=deep")} detail={day ? t("deepDetail", { count: fmt(audited.length) }) : t("noAudit")} />
      </FigureRow>
      <TopicChartCard title={t("chartTitle")} hint={t("chartHint")} exportName={`${data.host}-page-depth`} enoughData={audited.length > 0}>
        <div className={NO_KEY}>
          <SiteBarChart
            data={chart}
            stacked
            series={[
              { key: "ranks", name: t("seriesRanks"), colour: SITE_SERIES_COLOURS[0] },
              { key: "none", name: t("seriesNone"), colour: CHART_COMPARATOR_GREY },
            ]}
          />
        </div>
      </TopicChartCard>
      <div id="pages">
        <DataTable
          rows={pager.pageRows}
          rowKey={(row) => row.page}
          search={{ value: search, onChange: setSearch, placeholder: tp("search") }}
          filters={
            <>
              <TickSelect align="end" changed={false} label={tt("show")} everyWord={t("everyPage")} choices={RANKS.map((key) => ({ key, label: t(key === "ranks" ? "ranking" : "none") }))} ticked={ticked} onChange={setTicked} />
              <TickSelect align="end" changed={false} label={t("depth")} everyWord={t("everyPage")} choices={REACHES.map((key) => ({ key, label: t(`reach.${key}`) }))} ticked={reaches} onChange={setReaches} />
            </>
          }
          cardHeader={<TableBar footer={pager.footer} noun="pages" title={tp("tableTitle")} description={data.cut ? `${t("tableDescription")} ${t("cut")}` : t("tableDescription")} />}
          empty={{ icon: <Network className="h-8 w-8 text-muted/30" />, label: tp("noMatch") }}
          footer={pager.footer}
          sort={tableSort}
          columns={[
            { key: "page", header: head(tp("page"), t("pageHover")), sortable: true, className: "w-[36%] max-w-0 min-w-[160px]", cell: (row) => <PageLink href={yourPageHref(siteId, row.page)}>{row.page}</PageLink> },
            { key: "topic", header: head(t("topic"), t("topicHover")), className: "w-[22%] max-w-0", cell: (row) => (row.topic ? <RecordLinkCell cut href={topicHref(siteId, row.topic.key)}>{row.topic.name}</RecordLinkCell> : quietDash(t("noTopic"))) },
            { key: "keywords", header: head(tp("keywords"), t("keywordsHover")), sortable: true, align: "right", className: NARROW, cell: (row) => mono(fmt(row.keywords), row.keywords === 0) },
            { key: "words", header: head(t("words"), day ? t("wordsHover", { day }) : t("noAudit")), sortable: true, align: "right", className: NARROW, cell: (row) => (row.words === null ? notAudited : mono(fmt(row.words))) },
            { key: "depth", header: head(t("depth"), t("depthHover")), sortable: true, align: "right", className: NARROW, cell: (row) => (row.depth === null ? notAudited : mono(fmt(row.depth))) },
            { key: "linksIn", header: head(t("linksIn"), t("linksInHover")), sortable: true, align: "right", className: NARROW, cell: (row) => (row.linksIn === null ? notAudited : mono(fmt(row.linksIn), row.linksIn <= 1)) },
          ]}
        />
      </div>
    </>
  );
}

/** One page of yours, opened from Your pages. */
export function YourPageRouteView() {
  const t = useTranslations("insights.topics.detail.yourPages");
  const { siteId, model } = useTopics();
  const path = useSearchParams().get("path") ?? "";
  const hosts = useBuildHosts(siteId);
  if (hosts === undefined) return null;
  return (
    <DetailColumn>
      <YourPageScreen siteId={siteId} path={path} back={{ label: t("title"), href: yourPagesHref(siteId) }} hosts={hosts} checked={{ span: model?.checked ?? null, day: model?.rankedOn ?? null }} />
    </DetailColumn>
  );
}

/**
 * Your page's own page: every keyword it ranks for in every topic, its length and the links to it from your other
 * pages. Drawn inside a topic's screens and from Your pages, each with its own way back.
 */
export function YourPageScreen({ siteId, path, back, hosts, checked: days }: { siteId: Id<"companyWebsites">; path: string; back: { label: string; href: string }; hosts: readonly string[]; checked: Checked }) {
  const t = useTranslations("insights.topics.detail");
  const tc = useTranslations("insights.topics.common");
  const data = useQuery(api.topicPageScreens.yourTopicPage, { siteId, page: path });
  const checked = useLastChecked(days);
  if (data === undefined) return null;
  if (data === null) return <EmptyState back={back} title={t("empty.noBuildTitle")} description={t("empty.noBuild")} />;
  if (data.rows.length === 0 && !data.audit) return <EmptyState back={back} icon={FileText} title={t("empty.pageTitle")} description={t("empty.yourPage")} />;
  const own = hosts[0] ?? data.host;
  const rows = keyRowsOf(data.rows, hosts);
  const subtopicName = new Map(data.subtopics.map((subtopic) => [`${subtopic.topicKey}|${subtopic.key}`, subtopic.name]));
  const links: KeywordLinks = {
    keyword: (row) => keywordHref(siteId, row.topicKey ?? "", row.search),
    leader: (row) => (row.leader && row.leaderPage ? sitePageHref(siteId, row.topicKey ?? "", row.leader, row.leaderPage) : null),
    subtopic: (row) => {
      const name = row.sub ? subtopicName.get(`${row.topicKey ?? ""}|${row.sub}`) : undefined;
      return row.sub && name ? { name, href: subtopicHref(siteId, row.topicKey ?? "", row.sub) } : null;
    },
  };
  const audit = data.audit;
  const day = audit ? formatDayInWords(audit.day) : null;
  const notAudited = t("yourPages.notAudited");
  const description = data.pageFor
    ? t("yourPage.descriptionFor", { subtopic: inSentence(data.pageFor.name) })
    : data.mainTopic ? t("yourPage.descriptionIn", { topic: data.mainTopic.name }) : t("yourPage.description");
  // A website too big to read whole in one go says so, never a list that looks complete (8 December 2026).
  const said = data.cut ? `${description} ${t("yourPage.cut")}` : description;
  return (
    <KeywordsScreen
      header={{ back, icon: <FileText className="h-6 w-6 text-brand" />, title: `${data.host}${data.page}`, description: said, pills: checked }}
      keywords={{ list: rows, title: t("yourPage.tableTitle"), links, filtered: false, id: "its-keywords" }}
    >
      <FigureRow columns={4}>
        <Figure emphasis label={t("yourPage.keywords")} value={fmt(rows.length)} href="#its-keywords" detail={t("yourPage.topThree", { count: fmt(rows.filter((row) => row.you !== null && row.you <= 3).length) })} />
        <Figure label={t("yourPage.words")} value={audit?.words != null ? fmt(audit.words) : "–"} href={`${yourPagesHref(siteId)}?sort=words#pages`} detail={audit && day ? t("yourPage.wordsDetail", { day }) : notAudited} />
        <Figure label={t("yourPage.depth")} value={audit?.depth != null ? fmt(audit.depth) : "–"} href={`${yourPagesHref(siteId)}?sort=depth#pages`} detail={audit?.depth != null ? t(audit.depth === 1 ? "yourPage.depthOne" : "yourPage.depthFewest") : notAudited} />
        <Figure label={t("yourPage.linksIn")} value={audit?.linksIn != null ? fmt(audit.linksIn) : "–"} href={`${yourPagesHref(siteId)}?sort=linksIn#pages`} detail={audit?.linksIn != null ? t("yourPage.linksInDetail") : notAudited} />
      </FigureRow>
      <PlaceBands
        title={t("yourPage.chartTitle")}
        hint={t("yourPage.chartHint")}
        rows={rows}
        exportName={`${own}-${data.page.replace(/[^a-z0-9]+/gi, "-")}-places`}
        lines={[
          { key: "you", name: tc("you", { host: own }), colour: YOU_COLOUR, place: (row) => row.you },
          { key: "best", name: t("yourPage.bestTracked"), colour: CHART_COMPARATOR_GREY, place: (row) => row.leaderPosition },
        ]}
      />
    </KeywordsScreen>
  );
}
