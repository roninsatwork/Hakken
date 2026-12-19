"use client";

import { useMemo } from "react";
import type { FunctionReturnType } from "convex/server";
import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import { Split, TextSearch } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { FEW_CONVERSIONS, PAGE_ONE } from "@/convex/utils/cannibalisationPairs";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { useSpanName } from "@/src/hooks/useSpanName";
import { AgainstBars, type AgainstRow } from "@/src/ui/components/screens/AgainstBars";
import { ChartCard } from "@/src/ui/components/screens/ChartCard";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { DatesMenu } from "@/src/ui/components/screens/DatesMenu";
import { FactsList } from "@/src/ui/components/screens/FactsList";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { HakkenSees } from "@/src/ui/components/screens/HakkenSees";
import { Notice } from "@/src/ui/components/screens/Notice";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { tickColumn } from "@/src/ui/components/screens/TableTicks";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { MOST_TICKED, useTickedRows } from "../../../../_components/useTickedRows";
import { PageLinkCell, RecordLinkCell } from "../../../../sites/_components/SiteCells";
import { formatDayInWords, formatNumber, toCsv } from "../../../../sites/_components/siteFormat";
import { useCalendarPeriod } from "../../../../sites/_components/useCalendarPeriod";
import { useSitePager } from "../../../../sites/_components/useSitePagedTable";
import { TABLE_PAGE_KEY, useSiteSearch, useSiteTicks } from "../../../../sites/_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../../../sites/_components/useSiteSort";
import { cannibalisationHref, useCannibalisationBack, useCannibalisationLinks } from "../../../_components/cannibalisation/cannibalisationHrefs";
import { positionWords, usePairName, useWaitingWords, useWhenWords } from "../../../_components/cannibalisation/cannibalisationWords";
import { pairEyeData } from "../../../_components/cannibalisation/pairEye";
import { WhichPageChart } from "../../../_components/cannibalisation/WhichPageChart";
import { PagePart } from "../../../_components/pages/PageParts";
import { useListLinks, usePartHref } from "../../../_components/pages/pagesHrefs";
import { scrolledWords, useInsightsHost, useSpanWords } from "../../../_components/pages/PagesWords";
import { useActionRead } from "@/src/hooks/useActionRead";
import { LoadingBlock } from "@/src/ui/components/screens/LoadingBlock";
import { ImpsHeading } from "@/src/ui/components/screens/ImpsHeading";

/** The page's parts, one under the next, spaced as every Insights page spaces them. */
const SCREEN = "flex flex-col gap-9 pb-8";
/** The page's key in the eye's screen list (`convex/utils/sees/screenEntries/insights.ts`). */
const EYE_SCREEN = "insights.cannibalisationPair";

type Detail = FunctionReturnType<typeof api.insightsCannibalisation.pairDetail>;
type Keyword = NonNullable<Detail["pair"]>["keywords"][number];
type Says = FunctionReturnType<typeof api.insightsCannibalisationReads.pairSays>;
type KeywordSort = "keyword" | "impressions" | "clicks" | "swaps" | "position" | "most";
const MOST = ["a", "b", "both"] as const;
const GOOGLE = ["one", "past"] as const;
const TRACKED = ["above", "below", "unchecked"] as const;
const NARROW = "w-px whitespace-nowrap";
const mono = (value: string) => <span className="font-mono text-[12px]">{value}</span>;
const head = (words: string, hover: string) => <span title={hover}>{words}</span>;

/**
 * Insights → Cannibalisation → a pair's own page (insights-cannibalisation-plan-2026-12-16.md; the wireframe's board Pair
 * in docs/plans/assets/insights-keyword-cannibalisation/): two pages Google showed for the same keywords, with which page
 * it showed each day, each page's own figures from every section, what each page says from its last read, and the
 * keywords they share as the page's one table. Each keyword opens its own page; each page opens its Insights page. A
 * click stays inside Insights.
 */
export default function CannibalisationPairPage() {
  const t = useTranslations("insights.cannibalisation.pair");
  const tc = useTranslations("insights.cannibalisation");
  const menu = useTranslations("sidebar");
  const router = useRouter();
  const { siteId } = useParams<{ siteId: string }>();
  const id = siteId as Id<"companyWebsites">;
  const params = useSearchParams();
  const pathname = usePathname();
  // A box's link to the table, filtered to the keywords behind its number, at the table's first page.
  const filteredHref = (set: Record<string, string>) => {
    const next = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries(set)) next.set(key, value);
    next.delete(TABLE_PAGE_KEY);
    return `${pathname}?${next.toString()}#keywords`;
  };
  const a = params.get("a") ?? "";
  const b = params.get("b") ?? "";
  const host = useInsightsHost(siteId);
  const back = useCannibalisationBack(cannibalisationHref(siteId));
  const links = useCannibalisationLinks(siteId);
  const partHref = usePartHref();
  const named = usePairName();
  const waiting = useWaitingWords();
  const nameOf = useSpanName();
  const spanWords = useSpanWords();
  const [period, setPeriod] = useCalendarPeriod();
  const detail = useQuery(api.insightsCannibalisation.pairDetail, { siteId: id, period, a, b });
  const pair = detail?.pair ?? null;
  const ticks = useTickedRows(t("ticks.limit", { most: MOST_TICKED }));
  const ready = pair !== null;
  const everyDay = useActionRead(api.insightsCannibalisation.pairDays, ready ? { siteId: id, period, a, b } : null);
  const tickedDays = useActionRead(api.insightsCannibalisation.pairDays, ready && ticks.keys.length > 0 ? { siteId: id, period, a, b, keywords: [...ticks.keys] } : null);
  const says = useActionRead(api.insightsCannibalisationReads.pairSays, ready ? { siteId: id, a, b } : null);
  const span = detail?.span ?? null;
  const dates = span ? (nameOf(span) ? spanWords(span, true) : spanWords(span)) : tc("table.theseDates");
  const when = useWhenWords()(span);
  const days = everyDay === undefined || everyDay === "FAILED" ? undefined : everyDay;
  const eyeData = useMemo(() => (detail ? pairEyeData(detail, days, dates) : null), [detail, days, dates]);

  const title = pair ? named(pair.row) : named({ a: { path: a }, b: { path: b } });
  const header = (description?: string) => (
    <DetailHeader
      back={{ label: tc("title"), href: back }}
      icon={<Split className="h-6 w-6 text-brand" />}
      title={title}
      description={description}
      action={<DatesMenu value={{ period }} newest={detail?.newest ?? null} custom={false} onChange={(choice) => setPeriod(choice.period)} />}
    />
  );
  if (detail === undefined || !host) return <div className={SCREEN}>{header()}<LoadingBlock className="h-40" /></div>;
  if (detail.state === "OFF") return <div className={SCREEN}>{header()}<Notice>{tc("off", { host })}</Notice></div>;
  if (detail.state === "PREPARING") return <div className={SCREEN}>{header()}<Notice>{tc("preparing", { host })}</Notice></div>;
  if (detail.state === "WAITING") return <div className={SCREEN}>{header()}<Notice>{waiting(period, detail.newest)}</Notice></div>;
  if (!pair) return <div className={SCREEN}>{header()}<HakkenEmptyState icon={Split} title={t("notPairTitle")} description={t("notPair", { a, b, when })} /></div>;

  const { row, visibility } = pair;
  const eyeLinks = [
    { label: t("chart.title"), href: partHref("google") },
    { label: t("figures.title"), href: partHref("figures") },
    { label: t("says.title"), href: partHref("says") },
    { label: t("table.title"), href: partHref("keywords") },
    { label: tc("title"), href: back },
  ];

  return (
    <div className={SCREEN}>
      {eyeData ? <HakkenSees says={[]} steps={[]} advice={EYE_SCREEN} page={{ screen: EYE_SCREEN, siteId: id, data: eyeData, period, from: span?.from ?? null, to: span?.to ?? null, links: eyeLinks }} /> : null}
      {header(t("description", { host, when }))}
      <FigureRow>
        <Figure label={t("boxes.keywordsShort")} about={t("boxes.keywords")} value={formatNumber(row.keywords)} detail={t("boxes.keywordsDetail")} href={partHref("keywords")} />
        <Figure
          label={t("boxes.swapped")}
          value={row.swaps === null ? "–" : formatNumber(row.swaps)}
          detail={row.swaps === null ? tc("figures.swapsNotCounted") : tc("figures.swapsDetail")}
          href={partHref("google")}
        />
        <Figure label={t("boxes.pageOneShort")} about={t("boxes.pageOne")} value={formatNumber(row.pageOne)} detail={t("boxes.pageOneDetail")} href={filteredHref({ google: "one" })} />
        <Figure
          label={t("boxes.aboveShort")} about={t("boxes.above")}
          value={visibility.checked === 0 ? "–" : formatNumber(visibility.above)}
          detail={t("boxes.aboveDetail", { checked: visibility.checked })}
          href={visibility.checked > 0 ? filteredHref({ tracked: "above" }) : partHref("keywords")}
        />
      </FigureRow>
      <PagePart name={t("parts.google")} id="google">
        <WhichPageChart
          ask={{ siteId: id, period, a, b, ...(ticks.keys.length > 0 ? { keywords: [...ticks.keys] } : {}) }}
          title={t("chart.title")}
          lead={ticks.keys.length > 0 ? t("chart.leadTicked", { count: ticks.keys.length }) : t("chart.leadEvery")}
          read={ticks.keys.length > 0 ? tickedDays : everyDay}
          a={row.a.path}
          b={row.b.path}
          host={host}
          exportName={`${host || "site"}-cannibalisation-pair-days`}
        />
      </PagePart>
      <PagePart name={t("parts.figures")} id="figures">
        <PairFigures detail={detail} a={row.a.path} b={row.b.path} when={when} host={host} menu={menu} />
      </PagePart>
      <PagePart name={t("parts.says")} id="says">
        <PairSays says={says} siteId={siteId} pages={[row.a, row.b]} host={host} />
      </PagePart>
      <div id="keywords" className="scroll-mt-6">
        <KeywordsTable
          checked={visibility.checked > 0}
          keywords={pair.keywords}
          cut={pair.cut}
          counted={detail.swapsCounted}
          a={row.a}
          b={row.b}
          ticks={ticks}
          siteId={siteId}
          open={(keyword) => router.push(links.keyword(row.a.key, row.b.key, keyword))}
          keywordHref={(keyword) => links.keyword(row.a.key, row.b.key, keyword)}
        />
      </div>
    </div>
  );
}

/** Each page's own figures in the dates, a row a figure, each section's only while it's on. */
function PairFigures({ detail, a, b, when, host, menu }: { detail: Detail; a: string; b: string; when: string; host: string; menu: (key: string) => string }) {
  const t = useTranslations("insights.cannibalisation.pair.figures");
  const { sections, figures } = detail;
  const first = figures.a;
  const second = figures.b;
  // A figure a section doesn't hold for a page is a dash, never a 0 (the page audit, 16 December 2026), and a row
  // neither page has a figure for is left out.
  const shown = (word: (value: number) => string, value: number | null | undefined) => (value === null || value === undefined ? "–" : word(value));
  // Each figure is its own section's, to its own newest day: where that isn't the dates' last day, the note says so.
  const lastDayOf = (field: "clicks" | "visits" | "scrolled") => [first?.lastDays[field], second?.lastDays[field]].filter((day): day is string => Boolean(day)).sort().at(-1) ?? null;
  const ending = (field: "clicks" | "visits" | "scrolled" | null) => {
    const day = field ? lastDayOf(field) : null;
    return day && detail.span && day !== detail.span.to ? ` ${t("runsTo", { day: formatDayInWords(day) })}` : "";
  };
  const row = (key: string, label: string, now: number | null | undefined, usual: number | null | undefined, word: (value: number) => string, note: string, field: "clicks" | "visits" | "scrolled" | null, few = false): AgainstRow[] => {
    if ((now === null || now === undefined) && (usual === null || usual === undefined)) return [];
    return [{
      key,
      label,
      now: now ?? 0,
      usual: usual ?? 0,
      nowWord: shown(word, now),
      usualWord: few ? t("tooFew", { value: shown(word, usual) }) : t("otherPage", { value: shown(word, usual) }),
      readout: [{ value: shown(word, now), label: a }, { value: shown(word, usual), label: b }],
      note: (few ? t("tooFewNote", { most: FEW_CONVERSIONS }) : note) + ending(field),
    }];
  };
  const count = (value: number) => formatNumber(value);
  const conversions = (first?.conversions ?? 0) + (second?.conversions ?? 0);
  const rows: AgainstRow[] = [
    ...row("clicks", t("clicks"), first?.clicks, second?.clicks, count, t("clicksNote", { source: menu("searchConsole") }), "clicks"),
    ...(sections.analytics ? [
      ...row("visits", t("visits"), first?.visits, second?.visits, count, t("visitsNote", { source: menu("googleAnalytics") }), "visits"),
      ...row("conversions", t("conversions"), first?.conversions, second?.conversions, count, t("conversionsNote", { source: menu("googleAnalytics") }), "visits", conversions < FEW_CONVERSIONS),
    ] : []),
    ...(sections.clarity ? row("scrolled", t("scrolled"), first?.scrolled, second?.scrolled, (value) => scrolledWords(value), t("scrolledNote", { source: menu("clarity") }), "scrolled") : []),
    ...(sections.generative ? row("cited", t("cited"), first?.cited, second?.cited, count, t("citedNote", { source: menu("generativeSearch") }), null) : []),
  ];
  return (
    <ChartCard
      title={t("title")}
      hint={t("hint", { a, b, when })}
      exportName={`${host || "site"}-cannibalisation-pair-figures`}
      csv={() => toCsv([t("figure"), a, b], rows.map((one) => [one.label, one.readout[0]?.value ?? null, one.readout[1]?.value ?? null]))}
    >
      <AgainstBars namesLeft nowKey={a} usualKey={b} rows={rows} />
    </ChartCard>
  );
}

/** What each page says, from its last read for the website's topical map: its words, and the links to it. */
function PairSays({ says, siteId, pages, host }: { says: Says | "FAILED" | undefined; siteId: string; pages: ReadonlyArray<{ key: string; path: string }>; host: string }) {
  // A page's own Insights page, with the dates and this screen as its way back (the page audit, 16 December 2026).
  const pageLink = useListLinks(siteId).page;
  const t = useTranslations("insights.cannibalisation.pair.says");
  const tp = useTranslations("insights.pages");
  const read = says === undefined || says === "FAILED" ? null : says;
  // The two pages can be read in different months, so no one day is named. Where neither was read, each page says so.
  const hint = !read ? undefined : !read.mapped ? t("noMap", { host }) : read.a || read.b ? t("hint") : undefined;
  return (
    <ChartCard title={t("title")} hint={hint} enoughData={says !== "FAILED"} emptyText={tp("loadFailed")}>
      {says === undefined ? <LoadingBlock className="h-24" /> : read && read.mapped ? (
        <div className="flex flex-col gap-6">
          {pages.map((page, at) => {
            const one = at === 0 ? read.a : read.b;
            return (
              <div key={page.key} className="flex flex-col gap-3">
                <PageLinkCell href={pageLink(page.key)} page={page.path} />
                {one ? (
                  <FactsList
                    columns={3}
                    facts={[
                      { label: t("pageTitle"), value: one.title ?? t("none") },
                      { label: t("heading"), value: one.heading ?? t("none") },
                      { label: t("words"), value: <span className="font-mono">{formatNumber(one.words)}</span> },
                      { label: t("topic"), value: one.topic ? (one.topic.main ? t("topicMain", { topic: one.topic.name }) : t("topicPage", { topic: one.topic.name })) : t("notOnMap") },
                      { label: t("linksIn"), value: <span className="font-mono">{formatNumber(one.linksIn)}</span> },
                      { label: t("linkWords"), value: one.linkWords.length > 0 ? one.linkWords.join(", ") : t("none") },
                    ]}
                  />
                ) : <p className="text-[13px] text-secondary">{t("notRead")}</p>}
              </div>
            );
          })}
        </div>
      ) : <div />}
    </ChartCard>
  );
}

/** The keywords the two pages share: the page's one table. A tick draws a keyword on the chart; a row opens its page. */
function KeywordsTable({ keywords, cut, counted, checked, a, b, ticks, siteId, open, keywordHref }: {
  /** Whether any keyword they share was checked for a tracked website above you, so the table offers that filter. */
  checked: boolean;
  keywords: readonly Keyword[];
  cut: number | null;
  counted: boolean;
  a: { key: string; path: string };
  b: { key: string; path: string };
  ticks: ReturnType<typeof useTickedRows>;
  siteId: string;
  open: (keyword: string) => void;
  keywordHref: (keyword: string) => string;
}) {
  const tc = useTranslations("insights.cannibalisation");
  // A page's own Insights page, with the dates and this screen as its way back (the page audit, 16 December 2026).
  const pageLink = useListLinks(siteId).page;
  const t = useTranslations("insights.cannibalisation.pair.table");
  const [search, setSearch, settled] = useSiteSearch();
  const [mostTicks, setMost] = useSiteTicks("shown");
  const [googleTicks, setGoogle] = useSiteTicks("google");
  const [trackedTicks, setTracked] = useSiteTicks("tracked");
  const most = useMemo(() => mostTicks ?? [...MOST], [mostTicks]);
  const google = useMemo(() => googleTicks ?? [...GOOGLE], [googleTicks]);
  const tracked = useMemo(() => trackedTicks ?? [...TRACKED], [trackedTicks]);
  const matches = wordStartMatcher(settled.toLowerCase());
  // Your website on page one for the keyword, as the box counts it, and a tracked website above you where it's checked.
  const googleOf = (row: Keyword) => (row.position !== null && row.position <= PAGE_ONE ? "one" : "past");
  const trackedOf = (row: Keyword) => (row.above === null ? "unchecked" : row.above ? "above" : "below");
  const shownName = (row: Keyword) => (row.shownMost === "a" ? a.path : row.shownMost === "b" ? b.path : t("same"));
  const sorts: SiteSortColumns<Keyword, KeywordSort> = useMemo(() => ({
    keyword: { value: (row) => row.keyword, first: "asc" },
    impressions: { value: (row) => row.impressions, first: "desc" },
    clicks: { value: (row) => row.clicks, first: "desc" },
    swaps: { value: (row) => row.swaps, first: "desc" },
    position: { value: (row) => row.position, first: "asc" },
    most: { value: (row) => (row.shownMost === "a" ? a.path : row.shownMost === "b" ? b.path : ""), first: "asc" },
  }), [a.path, b.path]);
  const kept = useMemo(() => keywords.filter((row) => (!matches || matches(row.keyword)) && most.includes(row.shownMost) && google.includes(googleOf(row))
    && (!checked || tracked.includes(trackedOf(row)))), [keywords, matches, most, google, tracked, checked]);
  const { rows, tableSort } = useSiteSortedList(kept, sorts, { opening: "impressions", name: (row) => row.keyword });
  const pages = useSitePager(rows, { cut });
  return (
    <DataTable
      rows={pages.pageRows}
      rowKey={(row) => row.keyword}
      onRowClick={(row) => open(row.keyword)}
      search={{ value: search, onChange: setSearch, placeholder: t("search") }}
      filters={
        <div className="flex flex-wrap items-center gap-3">
          <TickSelect label={t("shownMost")} choices={[{ key: "a", label: a.path }, { key: "b", label: b.path }, { key: "both", label: t("same") }]} ticked={most} onChange={setMost} everyWord={t("everyPage")} />
          <TickSelect label={tc("filters.google")} choices={[{ key: "one", label: t("onPageOne") }, { key: "past", label: t("pastPageOne") }]} ticked={google} onChange={setGoogle} everyWord={t("everyPage")} />
          {checked ? <TickSelect label={t("tracked")} choices={[{ key: "above", label: t("trackedAbove") }, { key: "below", label: t("trackedBelow") }, { key: "unchecked", label: t("trackedNot") }]} ticked={tracked} onChange={setTracked} everyWord={t("everyPage")} /> : null}
        </div>
      }
      cardHeader={<TableBar footer={pages.footer} noun="keywords" title={t("title")} description={t("description")} />}
      empty={{ icon: <TextSearch className="h-8 w-8 text-muted/30" />, label: t("noMatch") }}
      footer={pages.footer}
      sort={tableSort}
      columns={[
        tickColumn<Keyword>(ticks, { rowKey: (row) => row.keyword, label: (row) => t("tickLabel", { keyword: row.keyword }), heading: t("tickHeading") }),
        { key: "keyword", header: t("keyword"), sortable: true, className: "w-full max-w-0 min-w-[160px]", cell: (row) => <RecordLinkCell href={keywordHref(row.keyword)} cut className="text-[13px] text-info" hover={row.keyword}>{row.keyword}</RecordLinkCell> },
        { key: "impressions", header: <ImpsHeading hover={t("impressionsHover")} />, sortable: true, align: "right", className: NARROW, cell: (row) => mono(formatNumber(row.impressions)) },
        { key: "clicks", header: head(t("clicks"), t("clicksHover")), sortable: true, align: "right", className: NARROW, cell: (row) => mono(formatNumber(row.clicks)) },
        ...(counted ? [{ key: "swaps", header: head(t("swaps"), t("swapsHover")), sortable: true, align: "right" as const, className: NARROW, cell: (row: Keyword) => mono(formatNumber(row.swaps ?? 0)) }] : []),
        { key: "position", header: head(t("position"), t("positionHover")), sortable: true, align: "right", className: NARROW, cell: (row) => mono(positionWords(row.position)) },
        {
          key: "most",
          header: head(t("shownMost"), t("shownMostHover")),
          sortable: true,
          className: "w-[220px] max-w-[220px]",
          cell: (row) => (row.shownMost === "both" ? <span className="text-[12px] text-secondary">{t("same")}</span>
            : <PageLinkCell href={pageLink(row.shownMost === "a" ? a.key : b.key)} page={shownName(row)} />),
        },
      ]}
    />
  );
}
