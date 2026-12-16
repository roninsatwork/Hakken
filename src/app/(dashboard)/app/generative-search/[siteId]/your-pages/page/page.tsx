"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import { useLocale, useTranslations } from "next-intl";
import { FileText } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { generativeQuestionPath, generativeYourPagePath, generativeYourPagesPath } from "@/convex/utils/generativeSearchPaths";
import { hostOfUrl, pageAddress, pathOfUrl } from "@/convex/utils/urlParts";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { SegmentedChoice } from "@/src/ui/components/screens/SettingsCard";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { useEngineLabel } from "@/src/ui/components/seo/engineLabel";
import { CUT_COLUMN, ExternalUrlCell, PageLinkCell, RecordLinkCell } from "../../../../sites/_components/SiteCells";
import { SiteChartCard } from "../../../../sites/_components/SiteChartCard";
import { SITE_SERIES_COLOURS, SiteLineChart } from "@/src/ui/components/charts/SiteCharts";
import { useSiteRange } from "../../../../sites/_components/SiteDateRange";
import { VisitLink } from "../../../../sites/_components/VisitLink";
import { datedRow } from "../../../../sites/_components/datedRows";
import { formatNumericDay, toCsv } from "../../../../sites/_components/siteFormat";
import { SiteSees } from "../../../../sites/_components/SiteSees";
import { yourPageSeen } from "@/convex/utils/sees/eyeData/generativeSearch";
import { useSite, useSiteId } from "../../../../sites/_components/useSite";
import { useSitePager } from "../../../../sites/_components/useSitePagedTable";
import { sharedSiteQuery, useSiteSearch } from "../../../../sites/_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../../../sites/_components/useSiteSort";

type Answer = { prompt: string; engine: string; day: string; linked: boolean };
type Instead = { url: string; host: string; whose: "YOURS" | "RIVAL" | "OTHER"; times: number };
const ANSWER_SORTS: SiteSortColumns<Answer, "question" | "day" | "engine" | "linked"> = {
  question: { value: (row) => row.prompt, first: "asc" },
  day: { value: (row) => row.day, first: "desc" },
  engine: { value: (row) => row.engine, first: "asc" },
  linked: { value: (row) => (row.linked ? 1 : 0), first: "desc" },
};
const INSTEAD_SORTS: SiteSortColumns<Instead, "page" | "whose" | "times"> = {
  page: { value: (row) => row.url, first: "asc" },
  whose: { value: (row) => row.host, first: "asc" },
  times: { value: (row) => row.times, first: "desc" },
};
const answerKey = (row: Answer) => `${row.engine} ${row.day} ${row.prompt}`;
const shortUrl = (url: string) => url.replace(/^https?:\/\//, "").replace(/^www\./, "");

/**
 * Generative Search → one of your pages (docs/plans/active/generative-search-four-pages-plan-2026-11-25.md, F4; drawn as
 * the board "One of your pages"): how often AI answers link to it, how often ChatGPT read it and then linked to it, its
 * links at each check by assistant, and one table with two views, the answers that linked to it or read it, and the
 * pages linked in its place. It opens on top of Your pages, as a record does.
 */
export default function GenerativeYourPagePage() {
  const t = useTranslations("generativeSearch.yourPage");
  const tc = useTranslations("generativeSearch.mentions.chart");
  const locale = useLocale();
  const siteId = useSiteId();
  const site = useSite();
  const params = useSearchParams();
  const asked = params.get("page") ?? "";
  const range = useSiteRange();
  const engineLabel = useEngineLabel();
  const data = useQuery(api.generativePages.generativePage, asked ? { siteId, page: asked } : "skip");
  const links = useQuery(api.generativePages.generativePageLinks, asked ? { siteId, from: range.from, to: range.to, step: range.step, pages: [asked] } : "skip");
  const back = { label: t("back"), href: `${generativeYourPagesPath(siteId)}${sharedSiteQuery(params)}` };

  const dayName = (day: string, options: Intl.DateTimeFormatOptions) => new Date(`${day}T12:00:00Z`).toLocaleDateString(locale === "en" ? "en-GB" : locale, { ...options, timeZone: "UTC" });
  const dayWords = (day: string) => dayName(day, { day: "numeric", month: "long" });
  const when = range.period === "lastMonth" || range.period === "thisMonth"
    ? tc("inMonth", { month: dayName(range.from, { month: "long" }) })
    : tc("fromTo", { from: dayWords(range.from), to: dayWords(range.to) });
  const percent = (value: number) => `${Math.round(value)}%`;

  // The boxes.
  const answers = useMemo(() => data?.answers ?? [], [data]);
  const linked = answers.filter((row) => row.linked);
  const linkers = new Set(linked.map((row) => row.engine));
  // ChatGPT's reads of it, counted from its reads alone: a ChatGPT answer that linked to it without a read saved isn't one.
  const reads = data?.read ?? 0;
  const readLinked = data?.readLinked ?? 0;
  const top = data?.instead[0];
  // The page's own eye (generative-search-four-pages-plan-2026-11-25.md, F7): its links by assistant, ChatGPT's reads
  // without a link, and the websites linked in its place.
  const eyeData = useMemo(() => (data ? yourPageSeen(data.page, data.answers, data.read, data.readLinked, data.instead, engineLabel, { readWithoutLink: t("answers.readNotLinked") }) : undefined), [data, engineLabel, t]);

  // The chart: its links at each check, a line for each assistant that linked to it.
  const engines = useMemo(() => (links?.engines ?? []).filter((engine) => (links?.pages[0]?.links ?? []).some((step) => (step[(links?.engines ?? []).indexOf(engine)] ?? 0) > 0)), [links]);
  const [enginesTicked, setEnginesTicked] = useState<string[] | null>(null);
  const enginesShown = enginesTicked ?? engines;
  const chartRows = useMemo(() => {
    if (!links || !links.pages[0]) return [];
    const page = links.pages[0];
    return links.steps.map((step, at) => datedRow(step, Object.fromEntries(enginesShown.map((engine) => [engine, page.links[at]?.[links.engines.indexOf(engine as never)] ?? 0]))));
  }, [links, enginesShown]);

  // One table, two views.
  const [view, setView] = useState<"answers" | "instead">("answers");
  const [search, setSearch, settled] = useSiteSearch();
  const matches = wordStartMatcher(settled.toLowerCase());
  const answerRows = useMemo(() => answers.filter((row) => !matches || matches(row.prompt)), [answers, matches]);
  const insteadRows = useMemo(() => (data?.instead ?? []).filter((row) => !matches || matches(shortUrl(row.url))), [data, matches]);
  const { rows: sortedAnswers, tableSort: answerSort } = useSiteSortedList(data === undefined ? undefined : answerRows, ANSWER_SORTS, { opening: "day", name: (row) => row.prompt });
  const { rows: sortedInstead, tableSort: insteadSort } = useSiteSortedList(data === undefined ? undefined : insteadRows, INSTEAD_SORTS, { opening: "times", name: (row) => row.url });
  const answersPager = useSitePager(sortedAnswers, { isLoading: data === undefined });
  const insteadPager = useSitePager(sortedInstead, { isLoading: data === undefined });
  const views = data ? (
    <SegmentedChoice
      size="compact"
      label={t("views.label")}
      value={view}
      onChange={(next) => setView(next)}
      options={[{ value: "answers", label: t("views.answers", { count: answers.length }) }, { value: "instead", label: t("views.instead", { count: data.instead.length }) }]}
    />
  ) : undefined;
  const ownHost = site?.host ?? hostOfUrl(data?.url ?? "");
  const questionHref = (prompt: string) => `${generativeQuestionPath(siteId, prompt)}${sharedSiteQuery(params).replace(/^\?/, "&")}`;

  if (!asked || data === null) {
    return (
      <>
        <DetailHeader back={back} icon={<FileText className="h-6 w-6 text-brand" />} title={asked || t("notFoundTitle")} />
        <HakkenEmptyState icon={FileText} title={t("notFoundTitle")} description={t("notFoundDescription")} />
      </>
    );
  }

  return (
    <>
      <DetailHeader
        back={back}
        icon={<FileText className="h-6 w-6 text-brand" />}
        title={data?.page ?? asked}
        description={data ? t("description", { address: shortUrl(data.url) }) : undefined}
        action={data ? <VisitLink icon href={data.url}>{t("open")}</VisitLink> : undefined}
      />
      {/* The eye reads ChatGPT's reads of it as Visibility's one page did (plan F7). */}
      <SiteSees section="generativeSearch" screen="aiPage" eye="yourPage" seen={data?.seen} data={eyeData} />

      {data ? (
        <FigureRow>
          <Figure emphasis label={t("boxes.linked")} value={linked.length} detail={t("boxes.linkedDetail", { count: linkers.size })} />
          <Figure label={t("boxes.read")} value={reads} detail={t("boxes.readDetail")} />
          <Figure label={t("boxes.rate")} value={reads === 0 ? "–" : percent((readLinked / reads) * 100)} detail={reads === 0 ? t("boxes.notRead") : readLinked === 0 ? t("boxes.rateNever") : t("boxes.rateSome", { count: readLinked, of: reads })} />
          <Figure named label={t("boxes.instead")} value={top ? top.host : "–"} detail={top ? t("boxes.insteadDetail", { count: top.times }) : t("boxes.insteadNone")} />
        </FigureRow>
      ) : null}

      <SiteChartCard
        title={t("chart.title")}
        hint={t("chart.hint", { when })}
        controls={<TickSelect label={tc("assistants")} everyWord={tc("everyAssistant")} changed={false} choices={engines.map((engine) => ({ key: engine, label: engineLabel(engine) }))} ticked={enginesShown} onChange={setEnginesTicked} />}
        exportName={`${site?.host ?? "site"}-page-links-${range.from}-to-${range.to}`}
        csv={() => toCsv(["day", ...enginesShown], chartRows.map((row) => [row.day, ...enginesShown.map((engine) => Number(row[engine] ?? 0))]))}
        enoughData={enginesShown.length === 0 || chartRows.length > 0}
      >
        {enginesShown.length > 0 ? (
          <SiteLineChart
            sharedScale
            pointDots={false}
            data={chartRows}
            formatValue={(value) => String(value)}
            series={enginesShown.map((engine, at) => ({ key: engine, name: engineLabel(engine as never), colour: SITE_SERIES_COLOURS[at % SITE_SERIES_COLOURS.length] }))}
          />
        ) : (
          <p className="py-16 text-center text-[13px] text-secondary">{tc("noAssistant")}</p>
        )}
      </SiteChartCard>

      {view === "answers" ? (
        <DataTable
          rows={answersPager.pageRows}
          rowKey={answerKey}
          views={views}
          search={{ value: search, onChange: setSearch, placeholder: t("answers.search") }}
          cardHeader={<TableBar footer={answersPager.footer} noun="answers" title={t("answers.title")} description={t("answers.description")} />}
          empty={{ icon: <FileText className="h-8 w-8 text-muted/30" />, label: settled ? t("noMatch") : t("answers.empty") }}
          footer={answersPager.footer}
          sort={answerSort}
          columns={[
            { key: "question", header: t("answers.columns.question"), sortable: true, className: "w-full max-w-0 min-w-[160px]", cell: (row) => <RecordLinkCell cut href={questionHref(row.prompt)}>{row.prompt}</RecordLinkCell> },
            { key: "day", header: t("answers.columns.checked"), sortable: true, className: "w-px whitespace-nowrap", cell: (row) => <span className="block truncate font-mono text-[12px] text-foreground" title={dayWords(row.day)}>{formatNumericDay(row.day)}</span> },
            { key: "engine", header: t("answers.columns.assistant"), sortable: true, className: "w-px whitespace-nowrap", cell: (row) => <span className="text-[13px] text-foreground">{engineLabel(row.engine as never)}</span> },
            { key: "linked", header: <span title={t("answers.columns.thisPageHover")}>{t("answers.columns.thisPage")}</span>, sortable: true, className: "w-px whitespace-nowrap", cell: (row) => <StatusLabel tone={row.linked ? "success" : "warning"}>{row.linked ? t("answers.linked") : t("answers.readNotLinked")}</StatusLabel> },
          ]}
        />
      ) : (
        <DataTable
          rows={insteadPager.pageRows}
          rowKey={(row) => row.url}
          views={views}
          search={{ value: search, onChange: setSearch, placeholder: t("instead.search") }}
          cardHeader={<TableBar footer={insteadPager.footer} noun="pages" title={t("instead.title")} description={t("instead.description")} />}
          empty={{ icon: <FileText className="h-8 w-8 text-muted/30" />, label: settled ? t("noMatch") : t("instead.empty") }}
          footer={insteadPager.footer}
          sort={insteadSort}
          columns={[
            {
              key: "page",
              header: t("instead.columns.page"),
              sortable: true,
              className: CUT_COLUMN.first,
              // By its address since 16 December 2026, as every screen names a page: one of yours opens its own page
              // here, another website's opens on that website.
              cell: (row) => (row.whose === "YOURS"
                ? <PageLinkCell href={`${generativeYourPagePath(siteId, pathOfUrl(row.url))}${sharedSiteQuery(params).replace(/^\?/, "&")}`} page={pageAddress(row.url, ownHost)} />
                : <ExternalUrlCell url={row.url} label={shortUrl(row.url)} cut />),
            },
            { key: "whose", header: t("instead.columns.whose"), sortable: true, className: "w-px whitespace-nowrap", cell: (row) => <span className="text-[13px] text-foreground">{row.whose === "YOURS" ? t("instead.yours") : row.host}</span> },
            { key: "times", header: <span title={t("instead.columns.timesHover")}>{t("instead.columns.times")}</span>, sortable: true, align: "right", className: "w-px whitespace-nowrap", cell: (row) => <span className="font-mono text-[12px]">{row.times}</span> },
          ]}
        />
      )}
    </>
  );
}
