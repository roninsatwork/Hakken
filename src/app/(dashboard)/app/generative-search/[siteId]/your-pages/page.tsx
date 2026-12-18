"use client";

import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "convex/react";
import { useLocale, useTranslations } from "next-intl";
import { Link2 } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { generativeYourPagePath } from "@/convex/utils/generativeSearchPaths";
import { shortAddress } from "@/convex/utils/urlParts";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TickActions, tickColumn, type TableTicks } from "@/src/ui/components/screens/TableTicks";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { useEngineLabel } from "@/src/ui/components/seo/engineLabel";
import { CUT_COLUMN, PageLinkCell } from "../../../sites/_components/SiteCells";
import { SiteChartCard } from "../../../sites/_components/SiteChartCard";
import { SITE_SERIES_COLOURS, SiteLineChart } from "@/src/ui/components/charts/SiteCharts";
import { CHART_SERIES_SLATE } from "@/src/ui/components/charts/chartPalette";
import { useSiteRange } from "../../../sites/_components/SiteDateRange";
import { datedRow } from "../../../sites/_components/datedRows";
import { toCsv } from "../../../sites/_components/siteFormat";
import { SiteSees } from "../../../sites/_components/SiteSees";
import { yourPagesSeen } from "@/convex/utils/sees/eyeData/generativeSearch";
import { useSite, useSiteId } from "../../../sites/_components/useSite";
import { useSitePager } from "../../../sites/_components/useSitePagedTable";
import { sharedSiteQuery, useSiteSearch } from "../../../sites/_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../../sites/_components/useSiteSort";

type Row = { page: string; url: string; linked: number; engines: string[]; read: number; readLinked: number };

/** The most pages drawn on the chart at once (`MOST_TICKED_PAGES`). */
const MOST_TICKED = 10;
const rate = (row: Row) => (row.read > 0 ? (row.readLinked / row.read) * 100 : null);
const SORTS: SiteSortColumns<Row, "page" | "linked" | "engines" | "read" | "rate"> = {
  page: { value: (row) => row.page, first: "asc" },
  linked: { value: (row) => row.linked, first: "desc" },
  engines: { value: (row) => row.engines.length, first: "desc" },
  read: { value: (row) => row.read, first: "desc" },
  rate: { value: rate, first: "desc" },
};
const pageOf = (row: Row) => row.page;

/**
 * Generative Search → Your pages (docs/plans/active/generative-search-four-pages-plan-2026-11-25.md, F3; drawn as the
 * board "Your pages"): which of your pages AI assistants link to, and which they read but don't link to. It takes in
 * Visibility's Sources cited and Read but not cited. The chart shows who gets the links at each check, or the pages
 * ticked in the table. A row opens that page.
 */
export default function GenerativeYourPagesPage() {
  const t = useTranslations("generativeSearch.yourPages");
  const tc = useTranslations("generativeSearch.mentions.chart");
  const locale = useLocale();
  const router = useRouter();
  const params = useSearchParams();
  const siteId = useSiteId();
  const site = useSite();
  const range = useSiteRange();
  const engineLabel = useEngineLabel();
  const data = useQuery(api.generativePages.generativePages, { siteId });
  const links = useQuery(api.generativePages.generativeLinks, { siteId, from: range.from, to: range.to, step: range.step });

  const dayName = (day: string, options: Intl.DateTimeFormatOptions) => new Date(`${day}T12:00:00Z`).toLocaleDateString(locale === "en" ? "en-GB" : locale, { ...options, timeZone: "UTC" });
  const dayWords = (day: string) => dayName(day, { day: "numeric", month: "long" });
  const when = range.period === "lastMonth" || range.period === "thisMonth"
    ? tc("inMonth", { month: dayName(range.from, { month: "long" }) })
    : tc("fromTo", { from: dayWords(range.from), to: dayWords(range.to) });
  const percent = (value: number) => `${Math.round(value)}%`;

  // The boxes.
  const rows = useMemo(() => data?.rows ?? [], [data]);
  const linkedPages = rows.filter((row) => row.linked > 0);
  const linksInAll = linkedPages.reduce((sum, row) => sum + row.linked, 0);
  const reads = rows.reduce((sum, row) => sum + row.read, 0);
  const readLinked = rows.reduce((sum, row) => sum + row.readLinked, 0);
  const least = [...rows].filter((row) => row.read > 0).sort((left, right) => (right.read - right.readLinked) - (left.read - left.readLinked) || right.read - left.read)[0];

  // The chart: who gets the links at each step, or the pages ticked in the table.
  const [ticked, setTicked] = useState<string[]>([]);
  const ticks: TableTicks = { keys: ticked, set: setTicked, most: MOST_TICKED, limit: t("table.tickLimit", { most: MOST_TICKED }) };
  const pageLinks = useQuery(api.generativePages.generativePageLinks, ticked.length > 0 ? { siteId, from: range.from, to: range.to, step: range.step, pages: ticked } : "skip");
  const [enginesTicked, setEnginesTicked] = useState<string[] | null>(null);
  const enginesShown = useMemo(() => enginesTicked ?? links?.engines ?? [], [enginesTicked, links]);
  const counted = (engines: readonly string[], values: readonly number[]) => engines.reduce((sum, engine, at) => sum + (enginesShown.includes(engine) ? values[at] ?? 0 : 0), 0);
  const shareRows = useMemo(() => {
    if (!links) return [];
    return links.steps.map((step, at) => {
      const you = counted(links.engines, links.you[at] ?? []);
      const rivals = counted(links.engines, links.rivals[at] ?? []);
      const all = counted(links.engines, links.links[at] ?? []);
      const share = (part: number) => (all === 0 ? 0 : Math.round((part / all) * 100));
      return datedRow(step, { you: share(you), rivals: share(rivals), others: all === 0 ? 0 : 100 - share(you) - share(rivals) });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [links, enginesShown]);
  const tickedRows = useMemo(() => {
    if (!pageLinks) return [];
    return pageLinks.steps.map((step, at) => datedRow(step, Object.fromEntries(pageLinks.pages.map((page, index) => [`p${index}`, counted(pageLinks.engines, page.links[at] ?? [])]))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageLinks, enginesShown]);
  const drawingPages = ticked.length > 0;
  const series = drawingPages
    // A page by its address, "/" for the home page, since 16 December 2026, as every screen names a page.
    ? (pageLinks?.pages ?? []).map((page, index) => ({ key: `p${index}`, name: shortAddress(page.page), colour: SITE_SERIES_COLOURS[index % SITE_SERIES_COLOURS.length] }))
    : [
      { key: "you", name: t("chart.you"), colour: SITE_SERIES_COLOURS[0] },
      { key: "rivals", name: t("chart.rivals"), colour: SITE_SERIES_COLOURS[1] },
      // Everyone else in the chart palette's slate, as Google Analytics' "everything else": the theme's muted grey drew it dim.
      { key: "others", name: t("chart.others"), colour: CHART_SERIES_SLATE },
    ];
  const chartRows = drawingPages ? tickedRows : shareRows;
  const counts = links !== undefined && links.links.some((step) => step.some((value) => value > 0));
  // Your pages' own eye (generative-search-four-pages-plan-2026-11-25.md, F7): each page's links and ChatGPT's reads, and
  // who got the links over the dates, from every assistant.
  const eyeData = useMemo(() => {
    if (!data || !links) return undefined;
    const sum = (values: readonly number[] | undefined) => (values ?? []).reduce((total, value) => total + value, 0);
    const you = links.steps.reduce((total, _step, at) => total + sum(links.you[at]), 0);
    const rivals = links.steps.reduce((total, _step, at) => total + sum(links.rivals[at]), 0);
    const all = links.steps.reduce((total, _step, at) => total + sum(links.links[at]), 0);
    return yourPagesSeen(
      data.rows.map((row) => ({ page: row.page, linked: row.linked, read: row.read, readLinked: row.readLinked })),
      { host: site?.host ?? "", newest: all > 0 ? { you, rivals, others: Math.max(0, all - you - rivals) } : null },
    );
  }, [data, links, site?.host]);

  // The table: every page of yours an answer linked to or ChatGPT read, the most linked first.
  const [search, setSearch, settled] = useSiteSearch();
  const matches = wordStartMatcher(settled.toLowerCase());
  const matching = useMemo(() => rows.filter((row) => !matches || matches(row.page)), [rows, matches]);
  const { rows: sorted, tableSort } = useSiteSortedList(data ? matching : undefined, SORTS, { opening: "linked", name: pageOf });
  const pager = useSitePager(sorted, { isLoading: data === undefined });
  const hrefOf = (row: Row) => `${generativeYourPagePath(siteId, row.page)}${sharedSiteQuery(params).replace(/^\?/, "&")}`;

  return (
    <div className="flex flex-col gap-9">
      <PageHeader icon={<Link2 className="h-5 w-5 text-brand" />} title={t("title")} description={t("description")} />
      {/* The eye reads the links as Sources cited's box did, until Your pages has rules of its own (plan F7). */}
      <SiteSees section="generativeSearch" screen="aiSources" eye="yourPages" seen={data?.seen} data={eyeData} />

      {data ? (
        <FigureRow>
          <Figure label={t("boxes.linked")} value={linkedPages.length} detail={t("boxes.linkedDetail", { count: linksInAll })} />
          <Figure label={t("boxes.rate")} value={reads === 0 ? "–" : percent((readLinked / reads) * 100)} detail={reads === 0 ? t("boxes.noReads") : t("boxes.rateDetail", { count: readLinked, of: reads })} />
          <Figure named label={t("boxes.leastShort")} about={t("boxes.least")} value={least ? least.page : "–"} detail={!least ? undefined : least.readLinked === 0 ? t("boxes.leastNever", { read: least.read }) : t("boxes.leastSome", { read: least.read, linked: least.readLinked })} />
          <Figure named label={t("boxes.beatsShort")} about={t("boxes.beats")} value={data.beatsYou?.host ?? "–"} detail={data.beatsYou ? t("boxes.beatsDetail", { count: data.beatsYou.answers }) : reads === 0 ? undefined : t("boxes.beatsNone")} />
        </FigureRow>
      ) : null}

      <SiteChartCard
        title={t("chart.title")}
        hint={drawingPages ? t("chart.hintTicked", { count: ticked.length, when }) : t("chart.hint", { when })}
        controls={<TickSelect label={tc("assistants")} everyWord={tc("everyAssistant")} changed={false} choices={(links?.engines ?? []).map((engine) => ({ key: engine, label: engineLabel(engine) }))} ticked={enginesShown} onChange={setEnginesTicked} />}
        exportName={`${site?.host ?? "site"}-who-gets-the-links-${range.from}-to-${range.to}`}
        csv={() => toCsv(["day", ...series.map((entry) => entry.name)], chartRows.map((row) => [row.day, ...series.map((entry) => Number(row[entry.key] ?? 0))]))}
        // Links are counted at each check from 25 November 2026: until a website's checks are counted again, the chart
        // says it fills in as checks run.
        enoughData={enginesShown.length === 0 || (drawingPages ? tickedRows.length > 0 : counts)}
      >
        {enginesShown.length > 0 ? (
          <SiteLineChart
            key={drawingPages ? "pages" : "shares"}
            sharedScale
            pointDots={false}
            data={chartRows}
            formatScale={drawingPages ? (value) => String(Math.round(value)) : percent}
            formatValue={(value) => (drawingPages ? String(value) : percent(value))}
            series={series}
          />
        ) : (
          <p className="py-16 text-center text-[13px] text-secondary">{tc("noAssistant")}</p>
        )}
      </SiteChartCard>

      <DataTable
        rows={pager.pageRows}
        rowKey={pageOf}
        onRowClick={(row) => router.push(hrefOf(row))}
        search={{ value: search, onChange: setSearch, placeholder: t("table.search") }}
        cardHeader={<TableBar footer={pager.footer} noun="pages" title={t("table.title")} description={data?.cut ? `${t("table.description")} ${t("table.cut", { count: 100 })}` : t("table.description")} actions={<TickActions ticks={ticks} rows={pager.pageRows ?? []} rowKey={pageOf} />} />}
        empty={{ icon: <Link2 className="h-8 w-8 text-muted/30" />, label: settled ? t("table.noMatch") : t("table.empty") }}
        footer={pager.footer}
        sort={tableSort}
        columns={[
          tickColumn<Row>(ticks, { rowKey: pageOf, label: (row) => t("table.tickLabel", { page: row.page }), heading: t("table.tickHeading") }),
          { key: "page", header: t("table.columns.page"), sortable: true, className: CUT_COLUMN.first, cell: (row) => <PageLinkCell href={hrefOf(row)} page={row.page} /> },
          { key: "linked", header: <span title={t("table.columns.linkedHover")}>{t("table.columns.linked")}</span>, sortable: true, align: "right", className: "w-px whitespace-nowrap", cell: (row) => <span className="font-mono text-[12px]">{row.linked}</span> },
          { key: "engines", header: <span title={t("table.columns.assistantsHover")}>{t("table.columns.assistants")}</span>, sortable: true, align: "right", className: "w-px whitespace-nowrap", cell: (row) => <span className="font-mono text-[12px]" title={row.engines.map((engine) => engineLabel(engine as never)).join(", ")}>{row.engines.length}</span> },
          { key: "read", header: <span title={t("table.columns.readHover")}>{t("table.columns.read")}</span>, sortable: true, align: "right", className: "w-px whitespace-nowrap", cell: (row) => <span className="font-mono text-[12px]">{row.read}</span> },
          { key: "rate", header: <span title={t("table.columns.rateHover")}>{t("table.columns.rate")}</span>, sortable: true, align: "right", className: "w-px whitespace-nowrap", cell: (row) => <span className="font-mono text-[12px]">{rate(row) === null ? "–" : percent(rate(row) ?? 0)}</span> },
        ]}
      />
    </div>
  );
}
