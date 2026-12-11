"use client";

import { useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { Search as SearchIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import type { Id } from "@/convex/_generated/dataModel";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { useCanWriteHere } from "@/src/ui/components/screens/AccessLevel";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { Notice } from "@/src/ui/components/screens/Notice";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { SaveAction, SaveError } from "@/src/ui/components/screens/SaveControls";
import { Select } from "@/src/ui/components/screens/Select";
import { SettingsCard } from "@/src/ui/components/screens/SettingsCard";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { RecordLinkCell } from "../../../../../../../sites/_components/SiteCells";
import { andList } from "../../../../../../../sites/_components/siteFormat";
import { useSitePager } from "../../../../../../../sites/_components/useSitePagedTable";
import { useSiteSearch } from "../../../../../../../sites/_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../../../../../../sites/_components/useSiteSort";
import { TopicsSees } from "../../../../../../_components/TopicsSees";
import { fmt, HeadingHint, NAME_COLUMN, NARROW } from "../../../../../../_components/TopicCells";
import { LinkChart, type LinkEnd } from "../../../../../../_components/map/LinkChart";
import { useMaps } from "../../../../../../_components/maps/MapsContext";
import { MapChartCard, MapStatus, dayOf, figure, longMonth, mapIcon, nothingHoverOf } from "../../../../../../_components/maps/MapParts";
import { LineLink, Lines, MonthsLine, Part, Plain } from "../../../../../../_components/maps/MapWords";
import { pageEyeData } from "../../../../../../_components/maps/mapsEye";
import { mapLinksHref, mapPageHref, mapPlanHref, mapSearchHref, mapTopicHref, mapsHref } from "../../../../../../_components/maps/mapHrefs";
import type { MapPageRow, MapsModel } from "../../../../../../_components/maps/mapsModel";

/**
 * A page on a map (the canvas's Write, Guide, Improve and Have boards, agreed 11 December 2026). Every page has four figure
 * boxes, the person's say on "Is this right?" and the searches it's for with your place on Google for each. A page to write
 * adds its links, why it's on the map and its brief: proof to add for a page that sells, where it sends readers for a guide.
 * A page to improve adds its place on Google by month, what to change and its links. A page you have adds its links and why
 * it's on the map.
 */

export type MapPageRead = NonNullable<FunctionReturnType<typeof api.topicalMapScreens.mapPage>>;
type Searched = MapPageRead["searches"][number];
type SearchKey = "search" | "volume" | "place";
const NONE = "none";
/** Pages the links chart draws each side, the most searched first; the rest are on the links page. */
const LINKS_A_SIDE = 10;

export default function MapPagePage() {
  const t = useTranslations("insights.topicalMaps");
  const { siteId, model } = useMaps();
  const params = useParams<{ groupKey: string; pageKey: string }>();
  const groupKey = decodeURIComponent(params.groupKey);
  const key = decodeURIComponent(params.pageKey);
  const read = useQuery(api.topicalMapScreens.mapPage, { siteId, groupKey, key });
  if (read === undefined) return null;
  if (read === null || !model) {
    return (
      <div className="flex flex-col gap-6 pb-8">
        <DetailHeader back={{ label: t("title"), href: mapsHref(siteId) }} icon={mapIcon("detail")} title={t("title")} />
        <Notice>{t("page.gone")}</Notice>
      </div>
    );
  }
  return <PageScreen read={read} model={model} siteId={siteId} />;
}

function PageScreen({ read, model, siteId }: { read: MapPageRead; model: MapsModel; siteId: string }) {
  const t = useTranslations("insights.topicalMaps");
  const { page, topic } = read;
  const own = model.pages.filter((row) => row.groupKey === topic.key);
  const pageOf = new Map(own.map((row) => [row.key, row]));
  const fed = page.feeds ? pageOf.get(page.feeds) : undefined;
  const eyeData = useMemo(() => pageEyeData(read, model), [read, model]);
  const sells = page.kind === "SELLS";
  const description = page.depth === 1
    ? t("page.mainOf", { topic: topic.name })
    : sells ? t("page.sellsUnder", { under: read.parent?.name ?? topic.name })
      : fed ? t(page.kind === "CASE_STUDY" ? "page.caseFor" : "page.guideFor", { page: fed.name }) : t(`page.kindLine.${page.kind}`);
  const hrefOf = (row: { key: string }) => mapPageHref(siteId, topic.key, row.key);
  const links = [
    { label: topic.name, href: mapTopicHref(siteId, topic.key) },
    ...(fed ? [{ label: fed.name, href: hrefOf(fed) }] : read.parent ? [{ label: read.parent.name, href: hrefOf(read.parent) }] : []),
    ...(page.month ? [{ label: t("plan.title", { name: topic.name }), href: mapPlanHref(siteId, topic.key) }] : []),
    { label: t("links.title", { name: topic.name }), href: mapLinksHref(siteId, topic.key) },
  ];
  return (
    <div className="flex flex-col gap-6 pb-8">
      <TopicsSees screen="insights.mapPage" siteId={siteId} data={eyeData} links={links} />
      <DetailHeader
        back={{ label: topic.name, href: mapTopicHref(siteId, topic.key) }}
        icon={mapIcon("detail")}
        title={page.name}
        description={description}
        pills={<MapStatus status={page.status} />}
      />
      <PageFigures read={read} model={model} siteId={siteId} fed={fed} />
      {page.status === "IMPROVE" ? (
        <>
          <div id="place">
            <MapChartCard title={t("place.title")} hint={t("place.hint")} exportName={`${model.host}-${page.key}-place`} enoughData={read.places.length > 0}>
              <MonthsLine month={read.month} held={read.places.map((each) => ({ month: each.month, value: each.place }))} name={page.page ?? page.name} reversed checked={model.covers.filter((each) => each.groupKey === "").map((each) => each.month)} />
            </MapChartCard>
          </div>
          <ToChange read={read} />
          <LinksCard read={read} siteId={siteId} pageOf={pageOf} />
        </>
      ) : (
        <>
          <LinksCard read={read} siteId={siteId} pageOf={pageOf} />
          <SettingsCard title={t("page.whyTitle")}>
            <Plain>{read.why}</Plain>
          </SettingsCard>
          {page.status === "WRITE" && read.brief ? <Brief read={read} siteId={siteId} pageOf={pageOf} /> : null}
        </>
      )}
      <YourSay read={read} siteId={siteId} />
      <Searches read={read} siteId={siteId} />
    </div>
  );
}

/** The page's four figure boxes, by its status. */
function PageFigures({ read, model, siteId, fed }: { read: MapPageRead; model: MapsModel; siteId: string; fed: MapPageRow | undefined }) {
  const t = useTranslations("insights.topicalMaps");
  const { page, topic } = read;
  const count = read.searches.length;
  const searches = <Figure emphasis label={t("figures.searchesAMonth")} value={!count ? "–" : page.volume === null ? t("noneYet") : fmt(page.volume)} href="#searches" detail={t("figures.forSearches", { count })} />;
  const shown = (
    <Figure
      label={t("figures.shownFor")}
      value={read.searchConsole ? t("figures.shownOf", { shown: fmt(page.shown), count: fmt(count) }) : "–"}
      href="#searches"
      detail={read.searchConsole ? t("figures.shownDetail", { day: dayOf(read.finishedAt) }) : t("figures.noSearchConsole")}
    />
  );
  const sameMonth = page.month ? model.pages.filter((row) => row.month === page.month).length - 1 : 0;
  const plan = (
    <Figure
      named
      label={t("figures.inPlan")}
      value={page.month ? longMonth(page.month) : page.status === "HAVE" ? t("map.nothingToDo") : t("plan.notPlanned")}
      href={mapPlanHref(siteId, topic.key)}
      detail={!page.month ? (page.status === "HAVE" ? t(nothingHoverOf(page)) : t("plan.notPlannedHover")) : page.status === "IMPROVE" ? t("figures.improveFirst") : t("figures.sameMonth", { count: sameMonth })}
    />
  );
  const place = (
    <Figure
      label={t("figures.place")}
      value={page.place === null ? "–" : fmt(page.place)}
      href={page.status === "IMPROVE" ? "#place" : "#searches"}
      detail={!read.searchConsole ? t("figures.noSearchConsole") : page.place === null ? t("figures.placeNone", { day: dayOf(read.finishedAt) }) : t("figures.placeDetail", { day: dayOf(read.finishedAt) })}
    />
  );
  const yours = page.page ? (
    <Figure
      named
      label={t("figures.yourPage")}
      value={page.page}
      href="#searches"
      detail={page.from === "PERSON" ? t("figures.youSetIt") : page.status === "IMPROVE" ? t("figures.notFirstPage", { search: page.mainSearch ?? page.name }) : t("figures.hakkenFound")}
    />
  ) : null;
  if (page.status === "HAVE") return <FigureRow columns={4}>{searches}{shown}{yours}{place}</FigureRow>;
  if (page.status === "IMPROVE") return <FigureRow columns={4}>{searches}{place}{yours}{plan}</FigureRow>;
  // A page to write: for a guide or a case study, the page it sends readers to; for a page that sells, your closest page.
  const third = fed && page.kind !== "SELLS"
    ? <Figure named label={t(page.kind === "CASE_STUDY" ? "figures.backsUp" : "figures.sendsTo")} value={fed.name} href={mapPageHref(siteId, topic.key, fed.key)} detail={t("figures.sellsPage")} />
    : page.page
      ? <Figure named label={t("figures.closestPage")} value={page.page} href="#searches" detail={page.from === "PERSON" ? t("figures.youSaidWrite") : t("figures.notForThis")} />
      : <Figure named label={t("figures.closestPage")} value={t("figures.noPage")} href="#searches" detail={t("figures.noPageDetail")} />;
  return <FigureRow columns={4}>{searches}{shown}{third}{plan}</FigureRow>;
}

/** The links a page should get and give, drawn with `LinkChart`, the most searched pages first. */
function LinksCard({ read, siteId, pageOf }: { read: MapPageRead; siteId: string; pageOf: ReadonlyMap<string, MapPageRow> }) {
  const t = useTranslations("insights.topicalMaps.links");
  const endOf = (key: string, words: string, have: boolean): LinkEnd[] => {
    const other = pageOf.get(key);
    return other ? [{ key, name: other.name, href: mapPageHref(siteId, read.topic.key, key), status: other.status, words, have }] : [];
  };
  const bySearches = (a: LinkEnd, b: LinkEnd) => (pageOf.get(b.key)?.volume ?? -1) - (pageOf.get(a.key)?.volume ?? -1);
  const into = read.into.flatMap((link) => endOf(link.from, link.words, link.have)).sort(bySearches);
  const out = read.out.flatMap((link) => endOf(link.to, link.words, link.have)).sort(bySearches);
  const more = into.length > LINKS_A_SIDE || out.length > LINKS_A_SIDE;
  return (
    <MapChartCard
      title={t("pageTitle")}
      hint={<>{more ? t("pageHintSome", { count: LINKS_A_SIDE, into: into.length, out: out.length }) : t("pageHint")} <LineLink href={mapLinksHref(siteId, read.topic.key)}>{t("seeEvery")}</LineLink></>}
      exportName={`${read.host}-${read.page.key}-links`}
      enoughData={into.length + out.length > 0}
    >
      <LinkChart page={{ name: read.page.name, status: read.page.status }} into={into.slice(0, LINKS_A_SIDE)} out={out.slice(0, LINKS_A_SIDE)} />
    </MapChartCard>
  );
}

/** What a page to write needs: who it's for, its headings, Google's questions, the words to use, and its proof or where it sends readers. */
function Brief({ read, siteId, pageOf }: { read: MapPageRead; siteId: string; pageOf: ReadonlyMap<string, MapPageRow> }) {
  const t = useTranslations("insights.topicalMaps.brief");
  const brief = read.brief;
  if (!brief) return null;
  const sends = read.out.filter((link) => link.rule !== "SIBLING").flatMap((link) => {
    const to = pageOf.get(link.to);
    return to ? [<>{t("linkTo")} <LineLink href={mapPageHref(siteId, read.topic.key, to.key)}>{to.name}</LineLink> {t("withWords", { words: link.words })}</>] : [];
  });
  return (
    <div id="brief">
      <SettingsCard title={t("title")}>
        {brief.who ? <Part title={t("who")}><Plain>{brief.who}</Plain></Part> : null}
        {brief.headings.length ? <Part title={t("headings")}><Lines items={brief.headings} /></Part> : null}
        {brief.questions.length ? <Part title={t("questions")}><Lines source items={brief.questions} /></Part> : null}
        {brief.words.length ? <Part title={t("words")}><Plain>{andList(brief.words)}</Plain></Part> : null}
        {read.page.kind === "SELLS"
          ? (brief.proof.length ? <Part title={t("proof")}><Lines items={brief.proof} /></Part> : null)
          : (sends.length ? <Part title={t("sends")}><Lines items={sends} /></Part> : null)}
      </SettingsCard>
    </div>
  );
}

/** What to change on a page to improve: what its headings miss, and Google's questions it should answer. */
function ToChange({ read }: { read: MapPageRead }) {
  const t = useTranslations("insights.topicalMaps.brief");
  const brief = read.brief;
  if (!brief) return null;
  return (
    <SettingsCard title={t("changeTitle")}>
      {brief.change.length ? <Lines items={brief.change} /> : <Plain>{t("changeNone")}</Plain>}
      {brief.questions.length ? <Part title={t("questions")}><Lines source items={brief.questions} /></Part> : null}
    </SettingsCard>
  );
}

/** What Hakken decided, and the person's own say: a page they have, or that it needs writing. Kept when the map is made again. */
function YourSay({ read, siteId }: { read: MapPageRead; siteId: string }) {
  const t = useTranslations("insights.topicalMaps.say");
  const canWrite = useCanWriteHere();
  const choose = useMutation(api.topicalMapScreens.chooseMapPage);
  const action = useAdminAction({ scope: "topical-map-page" });
  const { page } = read;
  const had = page.status !== "WRITE";
  const current = had && page.page ? page.page : NONE;
  const [value, setValue] = useState(current);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const decided = page.from === "PERSON"
    ? had ? t("youHave", { page: page.page ?? "" }) : t("youWrite")
    : page.status === "HAVE" ? t("hakkenHave", { page: page.page ?? "" })
      : page.status === "IMPROVE" ? t("hakkenImprove", { page: page.page ?? "" })
        : page.page ? t("hakkenClosest", { page: page.page }) : t("hakkenNone");
  const save = async () => {
    setError("");
    const outcome = await action.run(() => choose({ siteId: siteId as Id<"companyWebsites">, groupKey: read.topic.key, key: page.key, page: value === NONE ? null : value }), { key: "save", suppressErrorToast: true, fallbackMessage: t("failed") });
    if (outcome.ok) setSaved(true);
    else if (!outcome.deduplicated) setError(outcome.message || t("failed"));
  };
  // Someone who can only read the page has nothing to choose: they see the card only when a person marked the page.
  if (!canWrite && page.from !== "PERSON") return null;
  return (
    <SettingsCard title={t("title")}>
      <Plain>{decided}</Plain>
      {canWrite && read.candidates.length > 0 ? (
        <div className="flex flex-wrap items-center gap-3">
          <Select aria-label={t("label")} value={value} onChange={(next) => { setValue(next); setSaved(false); }} className="max-w-xs">
            <option value={NONE}>{t("needsWriting")}</option>
            {read.candidates.map((address) => <option key={address} value={address}>{t("haveAt", { page: address })}</option>)}
          </Select>
          <SaveAction onClick={() => void save()} isSaving={action.isBusy("save")} disabled={value === current && page.from === "PERSON"} label={t("save")} savingLabel={t("saving")} successLabel={t("saved")} showSuccess={saved} />
        </div>
      ) : null}
      {error ? <SaveError>{error}</SaveError> : null}
    </SettingsCard>
  );
}

function Searches({ read, siteId }: { read: MapPageRead; siteId: string }) {
  const t = useTranslations("insights.topicalMaps");
  const router = useRouter();
  const [search, setSearch, term] = useSiteSearch();
  const matches = wordStartMatcher(term.toLowerCase());
  const sorts: SiteSortColumns<Searched, SearchKey> = {
    search: { value: (row) => row.search, first: "asc" },
    volume: { value: (row) => row.volume, first: "desc" },
    place: { value: (row) => row.place, first: "asc" },
  };
  const { rows, tableSort } = useSiteSortedList(read.searches.filter((row) => !matches || matches(row.search)), sorts, { opening: "volume", name: (row) => row.search });
  const pages = useSitePager(rows);
  const hrefOf = (row: Searched) => mapSearchHref(siteId, read.topic.key, read.page.key, row.search);
  return (
    <div id="searches">
      <DataTable
        rows={pages.pageRows}
        rowKey={(row) => row.search}
        onRowClick={(row) => router.push(hrefOf(row))}
        search={{ value: search, onChange: setSearch, placeholder: t("searches.find") }}
        cardHeader={<TableBar footer={pages.footer} noun="searches" title={t("searches.title")} />}
        empty={{ icon: <SearchIcon className="h-8 w-8 text-muted/30" />, label: t("searches.empty") }}
        footer={pages.footer}
        sort={tableSort}
        columns={[
          { key: "search", header: t("columns.search"), sortable: true, className: NAME_COLUMN, cell: (row) => <RecordLinkCell href={hrefOf(row)} cut>{row.search}</RecordLinkCell> },
          { key: "volume", header: <HeadingHint words={t("columns.searches")} hover={t("columns.searchesHover")} />, sortable: true, align: "right", className: NARROW, cell: (row) => figure(row.volume, t("noneYet"), t("noneYetHover")) },
          {
            key: "place", header: <HeadingHint words={t("columns.place")} hover={t("columns.placeHover")} />, sortable: true, align: "right", className: NARROW,
            cell: (row) => <span title={!read.searchConsole ? t("searches.noSearchConsole") : row.page ? t("searches.shows", { page: row.page }) : t("searches.notShown", { day: dayOf(read.finishedAt) })}>{figure(row.place, "–")}</span>,
          },
        ]}
      />
    </div>
  );
}
