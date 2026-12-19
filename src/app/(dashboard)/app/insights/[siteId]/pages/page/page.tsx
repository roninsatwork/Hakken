"use client";

import { useMemo, useState, type ReactNode } from "react";
import type { FunctionReturnType } from "convex/server";
import { useParams, useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import { FileText, Sparkles, TextSearch } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { pathOfUrl } from "@/convex/utils/urlParts";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { useSpanName } from "@/src/hooks/useSpanName";
import { AssistantLogos } from "@/src/ui/components/screens/AssistantLogos";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { DatesMenu } from "@/src/ui/components/screens/DatesMenu";
import { ChartCard } from "@/src/ui/components/screens/ChartCard";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { HakkenSees } from "@/src/ui/components/screens/HakkenSees";
import { ENGINE_SCREEN_ORDER, useEngineLabel } from "@/src/ui/components/seo/engineLabel";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { formatDayInWords, formatMonth, formatNumber } from "../../../../sites/_components/siteFormat";
import { useCalendarPeriod } from "../../../../sites/_components/useCalendarPeriod";
import { useSitePager } from "../../../../sites/_components/useSitePagedTable";
import { tableKey, useSiteSearch } from "../../../../sites/_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../../../sites/_components/useSiteSort";
import { ClarityScrollDaysCard } from "../../../../clarity/_components/ClarityScrollDays";
import { ConversionExplorerCard } from "../../../../analytics/_components/ConversionExplorer";
import { PagePart, StuckCard } from "../../../_components/pages/PageParts";
import { AnswerInRow } from "../../../_components/pages/PageCitations";
import { useKeywordHref, useOtherPageHref, usePagesBack, usePartHref } from "../../../_components/pages/pagesHrefs";
import { CentralityPart } from "../../../../sites/_components/CentralityPart";
import { centralityHref } from "../../../_components/centrality/centralityHrefs";
import { TrackedAbove } from "../../../_components/pages/PageRanks";
import { useQueryOrFailed } from "@/src/hooks/useQueryOrFailed";
import { PageMonthsChart } from "../../../_components/pages/PageMonthsChart";
import { PagesChart } from "../../../_components/pages/PagesChart";
import { Updating } from "../../../_components/pages/Updating";
import { pageEyeData } from "../../../_components/pages/pageEye";
import { scrolledWords, share, useComparedNames, useDayWithYear, useInsightsHost, useSpanWords } from "../../../_components/pages/PagesWords";
import { useActionRead, type ActionRead } from "@/src/hooks/useActionRead";
import { LoadingBlock } from "@/src/ui/components/screens/LoadingBlock";
import { ImpsHeading } from "@/src/ui/components/screens/ImpsHeading";

/** The page's parts, one under the next, spaced as every Insights page spaces them. */
const SCREEN = "flex flex-col gap-9 pb-8";

/** A page's address as a file name: "/mobile-app-developers/" as "mobile-app-developers", the front page as "home". */
const fileOf = (path: string) => path.replace(/^\/+|\/+$/g, "").replace(/[^a-z0-9]+/gi, "-").toLowerCase() || "home";

/**
 * Insights → Pages → one page (insights-pages-plan-2026-12-15.md; the approved drawing, board Page): everything each
 * section saved about one page of the website, on one page (Anthony, 15 December 2026: "one page"). Its figure boxes,
 * then the same chart as the list for this page alone, then a part for each section switched on, Search Console's
 * keywords last, the second table beside the AI answers', which he asked for by name. Google Analytics' part is its own page screen's Visitors each day chart, read
 * as that screen reads it (Anthony, 15 December 2026: "i think we add this exact chart to replace the current google
 * analytics section"). A box jumps to the part behind its number. Insights reads only what each section saved.
 *
 * Straight under the boxes, the page's last 16 months as bars, the last whole month and the same month a year back in
 * colour: that is how the page is set against last year (Anthony, 16 December 2026: "we should remove the compare
 * figures off these charts i think if we are doing the vertical bar charts thing", then "this is good lets build
 * this"). So neither day chart has a Compare with here, and the boxes say what each number means.
 */
export default function InsightsPagePage() {
  const t = useTranslations("insights.pages.page");
  const tf = useTranslations("googleAnalytics.filters");
  // Each part is headed by its section's name as the menu says it.
  const menu = useTranslations("sidebar");
  const { siteId } = useParams<{ siteId: string }>();
  const id = siteId as Id<"companyWebsites">;
  const key = useSearchParams().get("key") ?? "/";
  const host = useInsightsHost(siteId);
  const back = usePagesBack(siteId);
  const tCannibalisation = useTranslations("insights.cannibalisation");
  const tCentrality = useTranslations("sites.centrality");
  const backLabel = back.from === "cannibalisation" ? tCannibalisation("title") : back.from === "centrality" ? menu("insightsCentrality") : back.from === "freshness" ? menu("insightsFreshness") : t("back");
  const partHref = usePartHref();
  const nameOf = useSpanName();
  const dayWithYear = useDayWithYear();
  const [period, setPeriod] = useCalendarPeriod();
  // The page reads the period before too, which its boxes don't show, so the eye always has something to set the page's
  // figures against.
  const asked = useQuery(api.insightsPages.pageDetail, { siteId: id, period, key, against: "before" });
  // The page stays up while the next answer loads, for the same page: a change of dates keeps what was picked in the
  // chart's Show and in Google Analytics' chart, where a blank page in between had reset them.
  // Adjusted during render, as React recommends.
  // Kept once for each ask, so it can't run on.
  const page = `${siteId} ${key}`;
  const ask = `${page} ${period}`;
  const [kept, setKept] = useState<{ ask: string; page: string; period: typeof period; detail: NonNullable<typeof asked> | null } | null>(null);
  if (asked !== undefined && kept?.ask !== ask) setKept({ ask, page, period, detail: asked });
  const detail = asked !== undefined ? asked : kept?.page === page ? kept.detail : undefined;
  // While the next answer loads, the boxes keep the last one's figures, so the eye names its dates. They're dimmed meanwhile.
  const waiting = asked === undefined && detail !== undefined;
  const shown = waiting && kept ? { period: kept.period } : { period };
  const keywords = useActionRead(api.insightsPages.pageKeywords, detail ? { siteId: id, period, key } : null);
  // The page's last 16 whole months, whatever the dates: its bars and its eye read them.
  const months = useActionRead(api.insightsPageMonths.pageMonths, detail && (detail.sections.searchConsole || detail.sections.analytics) ? { siteId: id, key } : null);
  const monthsRead = months === "FAILED" ? undefined : months;
  // Visibility's part: where the tracked websites rank for the page's keywords, at its newest check, whatever the dates.
  // Part 07's read fails in its part alone: the boxes, the charts and every other part stay (useQueryOrFailed).
  const ranksRead = useQueryOrFailed(api.insightsPageRanks.pageRanks, { siteId: id, key });
  const ranks = ranksRead === "FAILED" ? undefined : ranksRead;
  const keywordHref = useKeywordHref(siteId);
  // Part 08, how easy the page is to get to: Site audit's figures, whatever the dates. Its read fails in its part alone too.
  const reach = useQueryOrFailed(api.insightsCentrality.pageCentrality, detail ? { siteId: id, page: pathOfUrl(detail.address) } : "skip");
  const reachRead = reach === "FAILED" ? undefined : reach;
  const otherPage = useOtherPageHref();
  const names = useComparedNames(shown.period, detail?.span ?? null);
  const stuckWords = useTranslations("insights.pages.page.stuck");
  const engineName = useEngineLabel();
  const te = useTranslations("googleAnalytics.conversionExplorer");
  const tc = useTranslations("insights.pages.chart");
  const keywordsRead = keywords === "FAILED" ? undefined : keywords;
  // The page's own figures for the eye (`pageEye.ts`), named by the dates they're for and the dates they're set against.
  const nowName = names.now;
  const comparedName = names.before;
  const eyeData = useMemo(
    () => (detail ? pageEyeData(detail, keywordsRead, { now: nowName, comparedWith: comparedName }, { stuck: (kind) => stuckWords(kind), engine: engineName, month: formatMonth }, monthsRead, ranks, reachRead) : null),
    [detail, keywordsRead, nowName, comparedName, stuckWords, engineName, monthsRead, ranks, reachRead],
  );

  const path = detail ? pathOfUrl(detail.address) : key;
  const file = fileOf(path);
  // The menu's dates are the page's: they reach the newest day any section holds, as the chart does.
  const dates = <DatesMenu value={{ period }} newest={detail?.newest ?? null} custom={false} onChange={(choice) => setPeriod(choice.period)} />;
  const header = (pills?: ReactNode, description?: string) => (
    <DetailHeader back={{ label: backLabel, href: back.href }} icon={<FileText className="h-6 w-6 text-brand" />} title={path} description={description} pills={pills} action={dates} />
  );
  // The website's name loads on its own: wait for it too, so "not found" never names a blank website.
  if (detail === undefined || (detail === null && !host)) return <div className={SCREEN}>{header()}<LoadingBlock className="h-40" /></div>;
  if (detail === null) return <div className={SCREEN}>{header()}<HakkenEmptyState icon={FileText} title={t("notFoundTitle")} description={t("notFound", { host })} /></div>;

  const { figures, sections } = detail;
  const boxes = [sections.searchConsole, sections.analytics, sections.clarity, sections.generative].filter(Boolean).length;
  const pills = (
    <div className="flex flex-wrap items-center gap-3">
      {detail.kind ? <TagLabel>{detail.kind}</TagLabel> : null}
      {sections.indexChecks ? (
        detail.indexed === null ? <StatusLabel tone="neutral">{t("notChecked")}</StatusLabel> : (
          <>
            {detail.indexed ? <StatusLabel tone="success">{t("inGoogle")}</StatusLabel> : <StatusLabel tone="warning">{t("notIndexed")}</StatusLabel>}
            {detail.checkedDay ? <span className="text-[12px] text-muted">{t("checked", { day: dayWithYear(detail.checkedDay) })}</span> : null}
          </>
        )
      ) : null}
    </div>
  );

  // Each step the eye writes links to a part of this page, or back to Pages: a click stays inside Insights.
  // Each named by its part's own title.
  const eyeLinks = [
    ...(sections.searchConsole || sections.analytics ? [{ label: tc("each", { step: "month" }), href: partHref("months") }] : []),
    ...(sections.searchConsole ? [{ label: t("keywords.title"), href: partHref("keywords") }] : []),
    ...(sections.analytics ? [{ label: te("title", { measure: "visits", step: "day" }), href: partHref("analytics") }] : []),
    ...(sections.clarity ? [{ label: t("stuck.title"), href: partHref("clarity") }] : []),
    ...(sections.generative ? [{ label: t("answers.title"), href: partHref("answers") }] : []),
    ...(ranks?.state === "READY" ? [{ label: t("ahead.title"), href: partHref("ahead") }] : []),
    ...(reach && reach !== "FAILED" && reach.page ? [{ label: tCentrality("title"), href: partHref("reach") }] : []),
    { label: backLabel, href: back.href },
  ];

  return (
    <div className={SCREEN}>
      {eyeData ? <HakkenSees says={[]} steps={[]} advice={EYE_SCREEN} page={{ screen: EYE_SCREEN, siteId: id, data: eyeData, period: shown.period, from: detail.span?.from ?? null, to: detail.span?.to ?? null, links: eyeLinks }} /> : null}
      {header(pills, detail.title ? t("description", { title: detail.title, host }) : t("descriptionNoTitle", { host }))}
      <Updating busy={waiting}>
        {boxes > 0 ? (
          <FigureRow columns={boxes as 1 | 2 | 3 | 4}>
            {sections.searchConsole ? (
              <Figure
                label={t("figures.clicks")}
                value={formatNumber(figures.clicks)}
                detail={figures.impressions === null ? undefined : t("figures.fromImpressions", { impressions: formatNumber(figures.impressions) })}
                href={partHref("keywords")}
              />
            ) : null}
            {sections.analytics ? (
              <Figure
                label={t("figures.conversions")}
                value={formatNumber(figures.conversions)}
                detail={figures.visits === null ? undefined : t("figures.fromVisits", { visits: figures.visits })}
                href={partHref("analytics")}
              />
            ) : null}
            {sections.clarity ? (
              <Figure
                label={t("figures.scrolledShort")} about={t("figures.scrolled")}
                value={scrolledWords(figures.scrolled)}
                detail={t("figures.wholeWebsite", { share: scrolledWords(figures.siteScrolled) })}
                href={partHref("clarity")}
              />
            ) : null}
            {sections.generative ? (
              <Figure
                label={t("figures.cited")}
                value={formatNumber(figures.cited)}
                // The box counts questions, each once; the line says how many of their answers cited the page (16 December 2026).
                detail={detail.citations.rows.length > 0 ? t("figures.citedIn", { cited: formatNumber(detail.citations.cited), answers: detail.citations.answers, questions: detail.citations.questions }) : undefined}
                href={partHref("answers")}
              />
            ) : null}
          </FigureRow>
        ) : null}
      </Updating>
      {/* Straight under the boxes (Anthony, on the board: "lets move this straight under the hero boxes"). */}
      <div id="months" className="scroll-mt-6">
        <PageMonthsChart about={{ siteId: id, period, keys: [key] }} read={months} sections={sections} host={host} exportName={`${host || "site"}-${file}-months`} />
      </div>
      {/* No Compare with: the months above set the page against last year. */}
      <PagesChart
        siteId={id}
        period={period}
        keys={[key]}
        sections={sections}
        host={host}
        names={names}
        against="nothing"
        exportName={`${host || "site"}-${file}-days`}
        dimWhileLoading
      />
      {sections.analytics ? (
        <PagePart name={menu("googleAnalytics")} id="analytics">
          {/* No Compare with, as the page's own chart: the months above set the page against last year. */}
          {detail.analyticsPage ? <ConversionExplorerCard page={detail.analyticsPage} opening="visits" noCompare />
            : <NoAnalyticsPage dates={(detail.span ? nameOf(detail.span) : null) ?? tf("theseDates")} />}
        </PagePart>
      ) : null}
      {sections.clarity ? (
        <PagePart name={menu("clarity")} id="clarity">
          <Updating busy={waiting}>
            <StuckCard detail={detail} host={host} file={file} dates={(detail.span ? nameOf(detail.span) : null) ?? tf("theseDates")} />
          </Updating>
          {/* How far down people scrolled it each day, beside the whole website: Clarity's own page chart (15 December 2026). */}
          {detail.clarityPage ? <ClarityScrollDaysCard siteId={id} period={period} page={detail.clarityPage} host={host} when={(detail.span ? nameOf(detail.span) : null) ?? tf("theseDates")} /> : null}
        </PagePart>
      ) : null}
      {sections.generative ? (
        <PagePart name={menu("generativeSearch")}>
          <div id="answers" className="scroll-mt-6">
            <Updating busy={waiting}>
              <CitationsCard citations={detail.citations} dates={(detail.span ? nameOf(detail.span) : null) ?? tf("theseDates")} answer={(row) => <AnswerInRow siteId={id} row={row} />} />
            </Updating>
          </div>
        </PagePart>
      ) : null}
      {ranks?.state !== "OFF" ? (
        <PagePart name={menu("sites")} id="ahead">
          <TrackedAbove read={ranksRead} host={host} keywordHref={keywordHref} />
        </PagePart>
      ) : null}
      {reach !== null ? (
        <section id="reach" className="scroll-mt-20">
          <CentralityPart read={reach} page={path} hrefs={{ links: `${centralityHref(siteId, path)}#map`, all: centralityHref(siteId), dot: otherPage }} />
        </section>
      ) : null}
      {sections.searchConsole ? (
        <PagePart name={menu("searchConsole")} id="keywords">
          <KeywordsTable read={keywords} dates={detail.span} />
        </PagePart>
      ) : null}
    </div>
  );
}

/** The page's key in the eye's screen list (`convex/utils/sees/screenEntries/insights.ts`). */
const EYE_SCREEN = "insights.page";

/**
 * Google Analytics' part for a page not on its list of pages in these dates: the chart's card with why it's empty, so
 * the Conversions box's jump never lands on nothing (AGENTS.md, "Nothing hidden").
 */
function NoAnalyticsPage({ dates }: { dates: string }) {
  const t = useTranslations("googleAnalytics.conversionExplorer");
  const tp = useTranslations("insights.pages.page");
  return <ChartCard title={t("title", { measure: "visits", step: "day" })} hint={t("hint", { lines: "channel" })} enoughData={false} emptyText={tp("noAnalyticsPage", { dates })}><div /></ChartCard>;
}

type Keywords = FunctionReturnType<typeof api.insightsPages.pageKeywords>;
type KeywordRow = Keywords["rows"][number];
type KeywordSort = "keyword" | "clicks" | "impressions" | "rate" | "position";
const rateOf = (row: KeywordRow) => (row.impressions > 0 ? row.clicks / row.impressions : null);
const KEYWORD_SORTS: SiteSortColumns<KeywordRow, KeywordSort> = {
  keyword: { value: (row) => row.keyword, first: "asc" },
  clicks: { value: (row) => row.clicks, first: "desc" },
  impressions: { value: (row) => row.impressions, first: "desc" },
  rate: { value: rateOf, first: "desc" },
  position: { value: (row) => row.position, first: "asc" },
};
const keywordName = (row: KeywordRow) => row.keyword;
const NARROW = "w-px whitespace-nowrap";
const mono = (value: string) => <span className="font-mono text-[12px]">{value}</span>;
const head = (words: string, hover: string) => <span title={hover}>{words}</span>;

/**
 * Search Console: the keywords Google showed the page for in the main home country, in the days it keeps (the last
 * 90). `dates` are the page's own dates, so the table says when its own were cut short.
 */
function KeywordsTable({ read, dates }: { read: ActionRead<Keywords>; dates: { from: string; to: string } | null }) {
  const t = useTranslations("insights.pages.page.keywords");
  const tp = useTranslations("insights.pages");
  const nameOf = useSpanName();
  const spanWords = useSpanWords();
  const answer = read === "FAILED" ? undefined : read;
  const [search, setSearch, settled] = useSiteSearch();
  const matches = wordStartMatcher(settled.toLowerCase());
  const kept = answer ? answer.rows.filter((row) => !matches || matches(row.keyword)) : undefined;
  const { rows, tableSort } = useSiteSortedList(kept, KEYWORD_SORTS, { opening: "clicks", name: keywordName });
  const pages = useSitePager(rows, { isLoading: read === undefined, cut: answer?.cut ?? null });
  const span = answer?.span ?? null;
  // A whole month with its year, as the drawing says it: "In November 2026".
  const month = span && nameOf(span) ? spanWords(span, true) : null;
  // Older days than the 90 kept are left out, and only then does the table say so (the fresh reader, 15 December 2026).
  const cut = span !== null && dates !== null && span.from > dates.from;
  const between = { from: formatDayInWords(span?.from ?? ""), to: formatDayInWords(span?.to ?? "") };
  // A failed read says only that it failed, in the table: "not sent yet" beside it was untrue.
  const description = read === undefined || read === "FAILED" ? undefined : !span ? t("notYet") : cut ? t("betweenCut", between) : month ? t("inMonth", { month }) : t("between", between);
  return (
    <DataTable
      rows={read === "FAILED" ? [] : pages.pageRows}
      rowKey={keywordName}
      search={{ value: search, onChange: setSearch, placeholder: t("search") }}
      cardHeader={<TableBar footer={pages.footer} noun="keywords" title={t("title")} description={description} />}
      empty={{ icon: <TextSearch className="h-8 w-8 text-muted/30" />, label: read === "FAILED" ? tp("loadFailed") : settled ? t("noMatch") : t("none") }}
      footer={pages.footer}
      sort={tableSort}
      columns={[
        { key: "keyword", header: t("keyword"), sortable: true, className: "w-full max-w-0 min-w-[160px]", cell: (row) => <span className="block truncate text-[13px] text-foreground" title={row.keyword}>{row.keyword}</span> },
        { key: "clicks", header: t("clicks"), sortable: true, align: "right", className: NARROW, cell: (row) => mono(formatNumber(row.clicks)) },
        { key: "impressions", header: <ImpsHeading hover={t("impressionsHover")} />, sortable: true, align: "right", className: NARROW, cell: (row) => mono(formatNumber(row.impressions)) },
        { key: "rate", header: head(t("rate"), t("rateHover")), sortable: true, align: "right", className: NARROW, cell: (row) => mono(share(rateOf(row) === null ? null : (rateOf(row) as number) * 100)) },
        { key: "position", header: head(t("position"), t("positionHover")), sortable: true, align: "right", className: NARROW, cell: (row) => mono(row.position === null ? "–" : row.position.toFixed(1)) },
      ]}
    />
  );
}

type Detail = NonNullable<FunctionReturnType<typeof api.insightsPages.pageDetail>>;
type Citation = Detail["citations"]["rows"][number];
type CitationSort = "question" | "engine" | "day" | "position";
const citationName = (row: Citation) => row.question;
const citationKey = (row: Citation) => `${row.pullId} ${row.engine}`;
/** The answers table's name in the address: the page's second table keeps its search, order and page apart. */
const ANSWERS_TABLE = "answers";

/**
 * Generative Search: the AI answers to the company's tracked questions that cited the page in the dates, a row for
 * each assistant's newest to each question (16 December 2026: "latest each"), in place of a chart of the questions (Anthony, 15 December 2026: "we need to show the citations on this page
 * as it's causing too many questions"). A row opens to the answer itself, as Generative Search's question pages open
 * theirs (`AnswerDetail`; "this rows should be an accordion to show the results that was returned"). Every row starts
 * closed. The answer itself is Generative Search's part (`AnswerInRow`), drawn only while that section is on.
 */
function CitationsCard({ citations, dates, answer }: { citations: Detail["citations"]; dates: string; answer: (row: Citation) => ReactNode }) {
  const t = useTranslations("insights.pages.page.answers");
  const open = useTranslations("generativeSearch.question.table");
  const engineLabel = useEngineLabel();
  const [ticked, setTicked] = useState<string[]>(() => [...ENGINE_SCREEN_ORDER]);
  // Its search, order and page number are its own in the address, apart from the keywords table's.
  const [search, setSearch, settled] = useSiteSearch(tableKey("q", ANSWERS_TABLE), ANSWERS_TABLE);
  const matches = wordStartMatcher(settled.toLowerCase());
  const kept = useMemo(() => citations.rows.filter((row) => ticked.includes(row.engine) && (!matches || matches(row.question))), [citations.rows, ticked, matches]);
  const sorts: SiteSortColumns<Citation, CitationSort> = useMemo(() => ({
    question: { value: (row) => row.question, first: "asc" },
    engine: { value: (row) => engineLabel(row.engine), first: "asc" },
    day: { value: (row) => row.day, first: "desc" },
    position: { value: (row) => row.position, first: "asc" },
  }), [engineLabel]);
  const { rows, tableSort } = useSiteSortedList(kept, sorts, { opening: "day", name: citationName, table: ANSWERS_TABLE });
  const pager = useSitePager(rows, { table: ANSWERS_TABLE });
  // With nothing cited the table's own line says so, so nothing goes above it.
  const lead = citations.rows.length === 0 ? undefined : t("lead", { questions: citations.questions, answers: citations.answers, cited: citations.cited, dates });
  return (
    <DataTable
      rows={pager.pageRows}
      rowKey={citationKey}
      footer={pager.footer}
      sort={tableSort}
      search={{ value: search, onChange: setSearch, placeholder: t("search") }}
      filters={<TickSelect label={t("assistants")} everyWord={t("everyAssistant")} choices={ENGINE_SCREEN_ORDER.map((engine) => ({ key: engine, label: engineLabel(engine) }))} ticked={ticked} onChange={setTicked} />}
      rowDetail={{
        label: (row) => open("open", { engine: engineLabel(row.engine), day: formatDayInWords(row.day) }),
        content: answer,
      }}
      cardHeader={<TableBar footer={pager.footer} noun="answers" title={t("title")} description={lead} />}
      empty={{ icon: <Sparkles className="h-8 w-8 text-muted/30" />, label: citations.rows.length > 0 ? t("noMatch") : t("empty", { dates }) }}
      columns={[
        { key: "question", header: t("question"), sortable: true, className: "w-full max-w-0 min-w-[160px]", cell: (row) => <span className="block truncate text-[13px] text-foreground" title={row.question}>{row.question}</span> },
        { key: "engine", header: t("assistant"), sortable: true, className: "w-px whitespace-nowrap", cell: (row) => <span className="inline-flex items-center gap-2 text-[13px] text-foreground"><AssistantLogos engines={[row.engine]} />{engineLabel(row.engine)}</span> },
        { key: "day", header: <span title={t("askedHover")}>{t("asked")}</span>, sortable: true, className: "w-px whitespace-nowrap", cell: (row) => <span className="text-[13px] text-foreground">{formatDayInWords(row.day)}</span> },
        { key: "position", header: <span title={t("positionHover")}>{t("position")}</span>, sortable: true, align: "right", className: "w-px whitespace-nowrap", cell: (row) => <span className="font-mono text-[12px]">{formatNumber(row.position)}</span> },
      ]}
    />
  );
}
