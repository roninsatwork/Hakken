"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { FileText, Network } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { Select } from "@/src/ui/components/screens/Select";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { rivalColour } from "@/src/ui/components/charts/SiteCharts";
import { RecordLinkCell } from "@/src/app/(dashboard)/app/sites/_components/SiteCells";
import { useSitePager } from "@/src/app/(dashboard)/app/sites/_components/useSitePagedTable";
import { useSiteSortedList, type SiteSortColumns } from "@/src/app/(dashboard)/app/sites/_components/useSiteSort";
import { useSiteSearch } from "@/src/app/(dashboard)/app/sites/_components/useSiteParam";
import { searchesOnce } from "@/convex/utils/searchFamilies";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { useTopics } from "../TopicsContext";
import type { TopicsModel } from "../topicsModel";
import { NAME_COLUMN, NARROW, fmt, mono, quietDash } from "../TopicCells";
import { groupHref, groupSiteHref, groupSitePageHref, groupSitesHref, keywordHref, topicHref, topicsHref, yourPageHref, type GroupSiteOpening } from "../topicHrefs";
import { CheckedOn, NoTopics, RivalLine } from "../map/TopicMapParts";
import { CoverChart, PlaceBands, RANKED, YOU_COLOUR, head } from "../detail/DetailParts";
import { DetailColumn, EmptyDetail, EmptyState, checkedOfBuild, useRouteKey } from "../detail/DetailFrame";
import { YourPageScreen } from "../detail/YourPageViews";
import { bandOf, keyRowsOf, mostOften, placeOf, samePage, sameHost, type Band, type KeyRow } from "../detail/detailData";
import { asSearch, checkedSpan, keywordsOf, pageRows, pagesOf, perPage, siteRowOf, type GroupRead, type ItsKeyword, type ItsPage, type SiteRow } from "./groupData";
import { openingKey } from "../openingKey";

/**
 * A group's websites, built from the Topics canvas's boards "sites", "site", "sitepages" and "sitepage" (drawn on
 * 7 December 2026 after Anthony asked of lightflows.co.uk's 342 keywords in Web design "where can i see them and what
 * pages they have", then "jsut uilc it"): you and each tracked website in the group, a tracked website's keywords and
 * pages there, and one of its pages. Every figure comes from the group's keywords as the monthly build saved them.
 */

/** What a group's websites read, once it's all there. */
type GroupReady = {
  siteId: Id<"companyWebsites">;
  groupKey: string;
  model: TopicsModel;
  read: GroupRead;
  /** The build's websites in order, yours first, as each place counts them. */
  hosts: string[];
  own: string;
  /** Every keyword in the group, with each website's best place and page. */
  keyRows: KeyRow[];
  named: (host: string) => string;
};

function GroupFrame({ children }: { children: (ready: GroupReady) => ReactNode }) {
  const tm = useTranslations("insights.topics.map");
  const tc = useTranslations("insights.topics.common");
  const { siteId, model, loading } = useTopics();
  const groupKey = useRouteKey("groupKey");
  const read = useQuery(api.topicGroupScreens.groupKeywords, model ? { siteId, groupKey } : "skip");
  const ready = useMemo<GroupReady | null>(() => {
    if (!model || !read) return null;
    const hosts = read.build.sites.map((site) => site.host);
    const own = hosts[0] ?? model.host;
    return {
      siteId,
      groupKey,
      model,
      read,
      hosts,
      own,
      keyRows: keyRowsOf(read.keywords.map((row) => ({ ...row, subtopicKey: null })), hosts),
      named: (host) => (host === own ? tc("you", { host }) : host),
    };
  }, [model, read, siteId, groupKey, tc]);
  if (loading || (model && read === undefined)) return null;
  if (!model) return <NoTopics />;
  if (!ready) return <EmptyDetail back={{ label: tm("back"), href: topicsHref(siteId) }} title={tm("groupGoneTitle")} description={tm("groupGone")} />;
  return <DetailColumn>{children(ready)}</DetailColumn>;
}

/** A website's colour on the Topics charts: yours orange, a tracked website's its own. */
const colourOf = (ready: GroupReady, host: string) => (host === ready.own ? YOU_COLOUR : ready.model.colour[host] ?? rivalColour(Math.max(0, ready.model.tracked.indexOf(host))));

/** The oldest and newest check among the places of the websites named, yours included. */
const checkedOf = (ready: GroupReady, hosts: readonly string[]) => checkedSpan(ready.read.build.checkDays, [0, ...hosts.map((host) => ready.hosts.indexOf(host)).filter((at) => at > 0)]);

// ── The websites in a group ───────────────────────────────────────────────

type SiteSort = "site" | "keywords" | "top3" | "pages" | "topics" | "volume";
const SITE_SORTS: SiteSortColumns<SiteRow, SiteSort> = {
  site: { value: (row) => row.host, first: "asc" },
  keywords: { value: (row) => row.keywords, first: "desc" },
  top3: { value: (row) => row.top3, first: "desc" },
  pages: { value: (row) => row.pages, first: "desc" },
  topics: { value: (row) => row.topics, first: "desc" },
  volume: { value: (row) => row.volume, first: "desc" },
};

/** You and each tracked website in a group: what each ranks for there, how well, and with how many pages. */
export function GroupSitesView() {
  return <GroupFrame>{(ready) => <GroupSites ready={ready} />}</GroupFrame>;
}

function GroupSites({ ready }: { ready: GroupReady }) {
  const t = useTranslations("insights.topics.group");
  const td = useTranslations("insights.topics.detail");
  const { siteId, groupKey, model, read, own } = ready;
  const name = read.group.name;
  const rows = useMemo(() => model.sites.map((host) => siteRowOf(read, host)), [model.sites, read]);
  const by = new Map(rows.map((row) => [row.host, row]));
  const of = (host: string) => by.get(host) ?? siteRowOf(read, host);
  const you = of(own);
  const tracked = rows.filter((row) => row.host !== own);
  const [search, setSearch, settled] = useSiteSearch();
  const matches = wordStartMatcher(settled.toLowerCase());
  const list = rows.filter((row) => !matches || matches(row.host));
  const { rows: sorted, tableSort } = useSiteSortedList(list, SITE_SORTS, { opening: "keywords", name: (row) => row.host });
  const pager = useSitePager(sorted);
  const ofTracked = (count: number) => td("ofTotal", { count: fmt(count), total: fmt(tracked.length) });
  return (
    <>
      <DetailHeader
        back={{ label: name, href: groupHref(siteId, groupKey) }}
        icon={<Network className="h-6 w-6 text-brand" />}
        title={t("sitesTitle", { group: name })}
        description={t("sitesDescription", { group: name })}
        pills={model.rankedOn || model.checked ? <CheckedOn span={model.checked} day={model.rankedOn} /> : undefined}
      />
      <FigureRow columns={4}>
        <Figure emphasis label={t("tracked")} value={fmt(tracked.length)} href="#websites" detail={t("trackedRank", { count: fmt(tracked.filter((row) => row.keywords > 0).length), group: name })} />
        <Figure label={t("moreKeywords")} value={ofTracked(tracked.filter((row) => row.keywords > you.keywords).length)} href="#websites" detail={<RivalLine model={model} count={(host) => of(host).keywords} words="keywordsRival" />} />
        <Figure label={t("moreTop")} value={ofTracked(tracked.filter((row) => row.top3 > you.top3).length)} href="#websites" detail={<RivalLine model={model} count={(host) => of(host).top3} words="pagesRival" />} />
        <Figure label={t("perPage")} value={fmt(perPage(you))} href="#websites" detail={<RivalLine model={model} count={(host) => perPage(of(host))} words="pagesRival" />} />
      </FigureRow>
      <CoverChart
        rows={ready.keyRows}
        sites={model.sites}
        own={own}
        exportName={`${own}-${groupKey}-websites`}
        title={t("placesTitle")}
        hint={t("placesHint", { group: name })}
        totals
      />
      <div id="websites">
        <DataTable
          rows={pager.pageRows}
          rowKey={(row) => row.host}
          search={{ value: search, onChange: setSearch, placeholder: t("searchSites") }}
          cardHeader={<TableBar footer={pager.footer} noun="websites" title={t("sitesTable")} description={t("sitesTableDescription")} />}
          empty={{ icon: <Network className="h-8 w-8 text-muted/30" />, label: t("noSite") }}
          footer={pager.footer}
          sort={tableSort}
          columns={[
            { key: "site", header: head(t("headSite"), t("headSiteHover")), sortable: true, className: NAME_COLUMN, cell: (row) => <RecordLinkCell cut href={groupSiteHref(siteId, groupKey, row.host)}>{ready.named(row.host)}</RecordLinkCell> },
            { key: "keywords", header: head(t("headKeywords"), t("headKeywordsHover", { group: name })), sortable: true, align: "right", className: NARROW, cell: (row) => mono(fmt(row.keywords), row.keywords === 0) },
            { key: "top3", header: head(t("headTop3"), t("headTop3Hover")), sortable: true, align: "right", className: NARROW, cell: (row) => mono(fmt(row.top3), row.top3 === 0) },
            { key: "pages", header: head(t("headPages"), t("headPagesHover")), sortable: true, align: "right", className: NARROW, cell: (row) => mono(fmt(row.pages), row.pages === 0) },
            { key: "topics", header: head(t("headTopics"), t("headTopicsHover", { count: fmt(read.topics.length), group: name })), sortable: true, align: "right", className: NARROW, cell: (row) => mono(fmt(row.topics), row.topics === 0) },
            { key: "volume", header: head(td("table.volume"), t("addedHover")), sortable: true, align: "right", className: NARROW, cell: (row) => mono(fmt(row.volume), row.volume === 0) },
          ]}
        />
      </div>
    </>
  );
}

// ── A tracked website in a group ──────────────────────────────────────────

type Show = "keywords" | "pages";
const SHOWS: Show[] = ["keywords", "pages"];
type You = "YES" | "NO";
const YOUS: You[] = ["YES", "NO"];

/** The tracked website named in the address, as the build writes it, or null when it isn't one of the build's. */
function useHost(ready: GroupReady): string | null {
  const host = useSearchParams().get("host") ?? "";
  return ready.hosts.find((each) => sameHost(each, host)) ?? null;
}

/**
 * A tracked website in a group: every keyword it ranks for there with the page that ranks, or its pages with their
 * keywords counted, picked in the table's Show menu. A figure box opens the list behind it through the address
 * (`GroupSiteOpening`), so the screen starts again narrowed to it.
 */
export function GroupSiteView() {
  const params = useSearchParams();
  return <GroupFrame>{(ready) => <GroupSite key={openingKey(params)} ready={ready} />}</GroupFrame>;
}

function SiteGone({ ready }: { ready: GroupReady }) {
  const t = useTranslations("insights.topics.group");
  return <EmptyState back={{ label: t("sitesTitle", { group: ready.read.group.name }), href: groupSitesHref(ready.siteId, ready.groupKey) }} title={t("siteGoneTitle")} description={t("siteGone")} />;
}

function GroupSite({ ready }: { ready: GroupReady }) {
  const host = useHost(ready);
  if (!host) return <SiteGone ready={ready} />;
  return host === ready.own ? <OwnSite ready={ready} /> : <TrackedSite ready={ready} host={host} />;
}

/**
 * Your website in a group: your pages that rank there, as a tracked website's are listed (Anthony, 6 December 2026:
 * "always the detail"). Its keywords beside yours would say each place twice, so only the pages are here; each opens
 * as your page.
 */
function OwnSite({ ready }: { ready: GroupReady }) {
  const t = useTranslations("insights.topics.group");
  const { siteId, groupKey, read, own } = ready;
  const name = read.group.name;
  const pages = useMemo(() => pagesOf(keywordsOf(read, own)), [read, own]);
  return (
    <>
      <DetailHeader
        back={{ label: t("sitesTitle", { group: name }), href: groupSitesHref(siteId, groupKey) }}
        icon={<Network className="h-6 w-6 text-brand" />}
        title={t("siteTitle", { host: own, group: name })}
        description={t("ownDescription", { group: name })}
        pills={<CheckedOn span={checkedOf(ready, [own])} day={read.build.rankedOn} />}
      />
      <div id="its">
        <ItsPages ready={ready} host={own} pages={pages} showMenu={null} title={t("ownPagesTable")} />
      </div>
    </>
  );
}

function TrackedSite({ ready, host }: { ready: GroupReady; host: string }) {
  const t = useTranslations("insights.topics.group");
  const tm = useTranslations("insights.topics.map");
  const td = useTranslations("insights.topics.detail");
  const params = useSearchParams();
  const { siteId, groupKey, read, own } = ready;
  const name = read.group.name;
  const rows = useMemo(() => keywordsOf(read, host), [read, host]);
  const site = siteRowOf(read, host);
  const you = siteRowOf(read, own);
  const missed = rows.filter((row) => row.you === null);
  const [show, setShow] = useState<Show>(params.get("show") === "pages" ? "pages" : "keywords");
  const [places, setPlaces] = useState<Band[]>(params.get("place") === "top" ? ["top"] : [...RANKED]);
  const [yours, setYours] = useState<You[]>(params.get("you") === "missing" ? ["NO"] : [...YOUS]);
  const opens = (opening: GroupSiteOpening) => `${groupSiteHref(siteId, groupKey, host, opening)}#its`;
  const words: Record<Show, string> = { keywords: t("showKeywords"), pages: t("showPages") };
  const showMenu = (
    <Select chip={{ label: tm("showChip", { by: words[show] }) }} aria-label={tm("show")} value={show} onChange={(next) => setShow(next as Show)}>
      {SHOWS.map((choice) => <option key={choice} value={choice}>{words[choice]}</option>)}
    </Select>
  );
  return (
    <>
      <DetailHeader
        back={{ label: t("sitesTitle", { group: name }), href: groupSitesHref(siteId, groupKey) }}
        icon={<Network className="h-6 w-6 text-brand" />}
        title={t("siteTitle", { host, group: name })}
        description={t("siteDescription", { host, group: name })}
        pills={<CheckedOn span={checkedOf(ready, [host])} day={read.build.rankedOn} />}
      />
      <FigureRow columns={4}>
        <Figure emphasis label={t("itsKeywords")} value={fmt(site.keywords)} href={opens({})} detail={t("youRankFor", { count: fmt(you.keywords) })} />
        <Figure label={t("itsPages")} value={fmt(site.pages)} href={opens({ show: "pages" })} detail={t("youHave", { count: fmt(you.pages) })} />
        <Figure label={t("top3")} value={fmt(site.top3)} href={opens({ place: "top" })} detail={t("youHave", { count: fmt(you.top3) })} />
        <Figure label={td("table.missing")} value={fmt(missed.length)} href={opens({ you: "missing" })} detail={tm("missingSearched", { volume: fmt(searchesOnce(missed.map(asSearch))) })} />
      </FigureRow>
      <PlaceBands
        ranked
        title={td("sitePage.chartTitle")}
        hint={t("siteChartHint", { host, group: name })}
        rows={ready.keyRows}
        exportName={`${own}-${host}-${groupKey}-places`}
        lines={[
          { key: "its", name: host, colour: colourOf(ready, host), place: (row) => placeOf(row, host) },
          { key: "you", name: ready.named(own), colour: YOU_COLOUR, place: (row) => row.you },
        ]}
      />
      <div id="its">
        {show === "keywords"
          ? <ItsKeywords ready={ready} host={host} rows={rows} filters={{ showMenu, places, setPlaces, yours, setYours }} />
          : <ItsPages ready={ready} host={host} pages={pagesOf(rows)} showMenu={showMenu} />}
      </div>
    </>
  );
}

const ITS_SORTS: SiteSortColumns<ItsKeyword, "keyword" | "topic" | "place" | "you" | "volume"> = {
  keyword: { value: (row) => row.search, first: "asc" },
  topic: { value: (row) => row.topic.name, first: "asc" },
  place: { value: (row) => row.place, first: "asc" },
  you: { value: (row) => row.you, first: "asc" },
  volume: { value: (row) => row.volume, first: "desc" },
};

/** Your place for a keyword, or a quiet dash saying you don't rank for it. */
function YourPlace({ place }: { place: number | null }) {
  const t = useTranslations("insights.topics.group");
  return place === null ? quietDash(t("youNone")) : mono(String(place));
}

/** The "Its place" tick list: the places on Google its keywords can have. */
function PlaceTicks({ places, setPlaces }: { places: Band[]; setPlaces: (next: Band[]) => void }) {
  const t = useTranslations("insights.topics.group");
  const td = useTranslations("insights.topics.detail");
  return (
    <TickSelect
      align="end"
      changed={places.length !== RANKED.length}
      label={td("sitePage.its")}
      everyWord={t("everyPlace")}
      choices={RANKED.map((band) => ({ key: band, label: td(`places.${band}`) }))}
      ticked={places}
      onChange={(next) => setPlaces(next as Band[])}
    />
  );
}

function ItsKeywords({ ready, host, rows, filters }: {
  ready: GroupReady;
  host: string;
  rows: ItsKeyword[];
  filters: { showMenu: ReactNode; places: Band[]; setPlaces: (next: Band[]) => void; yours: You[]; setYours: (next: You[]) => void };
}) {
  const t = useTranslations("insights.topics.group");
  const td = useTranslations("insights.topics.detail");
  const { siteId, groupKey } = ready;
  const name = ready.read.group.name;
  const { places, yours } = filters;
  const [search, setSearch, settled] = useSiteSearch();
  const matches = wordStartMatcher(settled.toLowerCase());
  const list = rows.filter((row) => places.includes(bandOf(row.place)) && yours.includes(row.you === null ? "NO" : "YES") && (!matches || matches(row.search)));
  const { rows: sorted, tableSort } = useSiteSortedList(list, ITS_SORTS, { opening: "volume", name: (row) => row.search });
  const pager = useSitePager(sorted);
  const youWords: Record<You, string> = { YES: t("youRank"), NO: t("youMissing") };
  return (
    <DataTable
      rows={pager.pageRows}
      rowKey={(row) => `${row.topic.key}|${row.search}`}
      search={{ value: search, onChange: setSearch, placeholder: td("table.search") }}
      filters={
        <div className="flex flex-wrap items-center gap-2">
          {filters.showMenu}
          <PlaceTicks places={places} setPlaces={filters.setPlaces} />
          <TickSelect
            align="end"
            changed={yours.length !== YOUS.length}
            label={td("table.you")}
            everyWord={td("table.every")}
            choices={YOUS.map((choice) => ({ key: choice, label: youWords[choice] }))}
            ticked={yours}
            onChange={(next) => filters.setYours(next as You[])}
          />
        </div>
      }
      cardHeader={<TableBar footer={pager.footer} noun="keywords" title={td("sitePage.tableTitle")} description={t("siteKeywordsDescription", { group: name })} />}
      empty={{ icon: <Network className="h-8 w-8 text-muted/30" />, label: td("table.noMatch") }}
      footer={pager.footer}
      sort={tableSort}
      columns={[
        { key: "keyword", header: head(td("table.keyword"), td("table.keywordHover")), sortable: true, className: "w-[30%] max-w-0 min-w-[160px]", cell: (row) => <RecordLinkCell cut href={keywordHref(siteId, row.topic.key, row.search)}>{row.search}</RecordLinkCell> },
        { key: "topic", header: head(t("headTopic"), t("headTopicHover", { group: name })), sortable: true, className: "w-[22%] max-w-0", cell: (row) => <RecordLinkCell cut href={topicHref(siteId, row.topic.key)}>{row.topic.name}</RecordLinkCell> },
        { key: "place", header: head(td("sitePage.its"), t("headItsPlaceHover", { host })), sortable: true, align: "right", className: NARROW, cell: (row) => mono(String(row.place)) },
        { key: "you", header: head(td("table.you"), td("table.youHover")), sortable: true, align: "right", className: NARROW, cell: (row) => <YourPlace place={row.you} /> },
        { key: "volume", header: head(td("table.volume"), td("table.volumeHover")), sortable: true, align: "right", className: NARROW, cell: (row) => mono(fmt(row.volume)) },
        { key: "page", header: head(t("headItsPage"), t("headItsPageHover", { host })), className: "w-[28%] max-w-0", cell: (row) => <RecordLinkCell cut href={groupSitePageHref(siteId, groupKey, host, row.page)}>{row.page}</RecordLinkCell> },
      ]}
    />
  );
}

const PAGE_SORTS: SiteSortColumns<ItsPage, "page" | "keywords" | "topic" | "best" | "volume"> = {
  page: { value: (row) => row.page, first: "asc" },
  keywords: { value: (row) => row.rows.length, first: "desc" },
  topic: { value: (row) => row.topic.name, first: "asc" },
  best: { value: (row) => row.best, first: "asc" },
  volume: { value: (row) => row.volume, first: "desc" },
};

function ItsPages({ ready, host, pages, showMenu, title }: { ready: GroupReady; host: string; pages: ItsPage[]; showMenu: ReactNode; title?: string }) {
  const t = useTranslations("insights.topics.group");
  const td = useTranslations("insights.topics.detail");
  const { siteId, groupKey } = ready;
  const name = ready.read.group.name;
  const [search, setSearch, settled] = useSiteSearch();
  const matches = wordStartMatcher(settled.toLowerCase());
  const list = pages.filter((row) => !matches || matches(row.page));
  const { rows: sorted, tableSort } = useSiteSortedList(list, PAGE_SORTS, { opening: "keywords", name: (row) => row.page });
  const pager = useSitePager(sorted);
  return (
    <DataTable
      rows={pager.pageRows}
      rowKey={(row) => row.page}
      search={{ value: search, onChange: setSearch, placeholder: t("searchPages") }}
      filters={showMenu}
      cardHeader={<TableBar footer={pager.footer} noun="pages" title={title ?? t("itsPagesTable")} description={t("sitePagesDescription", { group: name })} />}
      empty={{ icon: <FileText className="h-8 w-8 text-muted/30" />, label: t("noPage") }}
      footer={pager.footer}
      sort={tableSort}
      columns={[
        { key: "page", header: head(t("headPage"), t("headPageHover", { host, group: name })), sortable: true, className: "w-[34%] max-w-0 min-w-[160px]", cell: (row) => <RecordLinkCell cut href={groupSitePageHref(siteId, groupKey, host, row.page)}>{row.page}</RecordLinkCell> },
        { key: "keywords", header: head(t("headKeywords"), t("headPageKeywordsHover", { group: name })), sortable: true, align: "right", className: NARROW, cell: (row) => mono(fmt(row.rows.length)) },
        { key: "topic", header: head(t("headTopic"), t("headPageTopicHover")), sortable: true, className: "w-[30%] max-w-0", cell: (row) => <RecordLinkCell cut href={topicHref(siteId, row.topic.key)}>{row.topic.name}</RecordLinkCell> },
        { key: "best", header: head(t("headBest"), t("headBestHover")), sortable: true, align: "right", className: NARROW, cell: (row) => mono(String(row.best)) },
        { key: "volume", header: head(td("table.volume"), t("addedHover")), sortable: true, align: "right", className: NARROW, cell: (row) => mono(fmt(row.volume)) },
      ]}
    />
  );
}

// ── A tracked website's page in a group ───────────────────────────────────

/** A website's page in a group: a tracked website's with its keywords there, yours as your page's own page. */
export function GroupSitePageView() {
  const params = useSearchParams();
  return <GroupFrame>{(ready) => <GroupSitePage key={openingKey(params)} ready={ready} />}</GroupFrame>;
}

function GroupSitePage({ ready }: { ready: GroupReady }) {
  const t = useTranslations("insights.topics.group");
  const host = useHost(ready);
  const path = useSearchParams().get("path") ?? "";
  if (!host) return <SiteGone ready={ready} />;
  if (host === ready.own) {
    const back = { label: t("sitesTitle", { group: ready.read.group.name }), href: groupSitesHref(ready.siteId, ready.groupKey) };
    return <YourPageScreen siteId={ready.siteId} path={path} back={back} hosts={ready.hosts} checked={checkedOfBuild(ready.read.build)} />;
  }
  return <TrackedSitePage ready={ready} host={host} path={path} />;
}

function TrackedSitePage({ ready, host, path }: { ready: GroupReady; host: string; path: string }) {
  const t = useTranslations("insights.topics.group");
  const td = useTranslations("insights.topics.detail");
  const params = useSearchParams();
  const { siteId, groupKey, read, own } = ready;
  const name = read.group.name;
  const rows = useMemo(() => pageRows(keywordsOf(read, host), path), [read, host, path]);
  const chartRows = useMemo(() => ready.keyRows.filter((row) => row.at[host] && samePage(row.at[host].page) === samePage(path)), [ready.keyRows, host, path]);
  const [places, setPlaces] = useState<Band[]>(params.get("place") === "top" ? ["top"] : [...RANKED]);
  const [search, setSearch, settled] = useSiteSearch();
  const matches = wordStartMatcher(settled.toLowerCase());
  const list = rows.filter((row) => places.includes(bandOf(row.place)) && (!matches || matches(row.search)));
  const { rows: sorted, tableSort } = useSiteSortedList(list, ITS_SORTS, { opening: "volume", name: (row) => row.search });
  const pager = useSitePager(sorted);
  const back = { label: t("siteTitle", { host, group: name }), href: groupSiteHref(siteId, groupKey, host) };
  if (rows.length === 0) return <EmptyState back={back} icon={FileText} title={td("empty.pageTitle")} description={td("empty.page", { topic: name })} />;
  const yours = rows.filter((row) => row.you !== null).length;
  const topics = new Set(rows.map((row) => row.topic.key)).size;
  const top3 = rows.filter((row) => row.place <= 3).length;
  const yourTop3 = rows.filter((row) => row.you !== null && row.you <= 3).length;
  const nearest = mostOften(rows, (row) => row.yourPage ?? null);
  const opens = (place?: "top") => `${groupSitePageHref(siteId, groupKey, host, path, place ? { place } : {})}#page-keywords`;
  return (
    <>
      <DetailHeader
        back={back}
        icon={<FileText className="h-6 w-6 text-brand" />}
        title={`${host}${path}`}
        description={t("pageDescription", { host, group: name })}
        // No link out to their page: a click in Insights opens an Insights page (Anthony, 6 December 2026).
        pills={<CheckedOn span={checkedOf(ready, [host])} day={read.build.rankedOn} />}
      />
      <FigureRow columns={4}>
        <Figure emphasis label={td("sitePage.keywords")} value={fmt(rows.length)} href={opens()} detail={td("sitePage.keywordsDetail", { count: fmt(yours) })} />
        <Figure label={t("pageTopics")} value={fmt(topics)} href={opens()} detail={td("sitePage.subtopicsDetail", { count: fmt(read.topics.length), topic: name })} />
        <Figure label={t("top3")} value={fmt(top3)} href={opens("top")} detail={t("pageTop3Detail", { count: yourTop3 })} />
        <Figure
          label={td("sitePage.yourPage")}
          named
          value={<span className="block truncate" title={nearest?.value ?? undefined}>{nearest?.value ?? "–"}</span>}
          href={nearest ? yourPageHref(siteId, nearest.value) : undefined}
          detail={nearest ? td("sitePage.yourPageDetail", { count: fmt(nearest.count) }) : td("sitePage.noYourPage")}
        />
      </FigureRow>
      <PlaceBands
        ranked
        title={td("sitePage.chartTitle")}
        hint={td("sitePage.chartHint")}
        rows={chartRows}
        exportName={`${own}-${host}-page-places`}
        lines={[
          { key: "its", name: `${host}${path}`, colour: colourOf(ready, host), place: (row) => placeOf(row, host) },
          { key: "you", name: ready.named(own), colour: YOU_COLOUR, place: (row) => row.you },
        ]}
      />
      <div id="page-keywords">
        <DataTable
          rows={pager.pageRows}
          rowKey={(row) => `${row.topic.key}|${row.search}`}
          search={{ value: search, onChange: setSearch, placeholder: td("table.search") }}
          filters={<PlaceTicks places={places} setPlaces={setPlaces} />}
          cardHeader={<TableBar footer={pager.footer} noun="keywords" title={td("sitePage.tableTitle")} description={td("table.describe")} />}
          empty={{ icon: <Network className="h-8 w-8 text-muted/30" />, label: td("table.noMatch") }}
          footer={pager.footer}
          sort={tableSort}
          columns={[
            { key: "keyword", header: head(td("table.keyword"), td("table.keywordHover")), sortable: true, className: "w-[30%] max-w-0 min-w-[160px]", cell: (row) => <RecordLinkCell cut href={keywordHref(siteId, row.topic.key, row.search)}>{row.search}</RecordLinkCell> },
            { key: "topic", header: head(t("headTopic"), t("headTopicHover", { group: name })), sortable: true, className: "w-[22%] max-w-0", cell: (row) => <RecordLinkCell cut href={topicHref(siteId, row.topic.key)}>{row.topic.name}</RecordLinkCell> },
            { key: "place", header: head(td("sitePage.its"), td("sitePage.itsHover")), sortable: true, align: "right", className: NARROW, cell: (row) => mono(String(row.place)) },
            { key: "you", header: head(td("table.you"), td("table.youHover")), sortable: true, align: "right", className: NARROW, cell: (row) => <YourPlace place={row.you} /> },
            { key: "volume", header: head(td("table.volume"), td("table.volumeHover")), sortable: true, align: "right", className: NARROW, cell: (row) => mono(fmt(row.volume)) },
            { key: "yours", header: head(td("sitePage.yourPage"), t("headYourPageHover")), className: "w-[28%] max-w-0", cell: (row) => (row.yourPage ? <RecordLinkCell cut href={yourPageHref(siteId, row.yourPage)}>{row.yourPage}</RecordLinkCell> : quietDash(t("noYourPageRow"))) },
          ]}
        />
      </div>
    </>
  );
}
