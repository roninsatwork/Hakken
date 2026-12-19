"use client";

import { rateSaid } from "@/src/ui/components/charts/ChartUpdates";
import { inSentence } from "@/src/lib/inSentence";
import { partOf } from "@/src/ui/components/charts/ChartUpdates";
import { useReportUpdates } from "./reportUpdates";
import { useState } from "react";
import { useQuery } from "convex/react";
import { Trophy } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import { fairNamedInAi, hasPlaces } from "@/convex/utils/seoReportFair";
import { shiftDay, type NowBefore, type SeoReportBody } from "@/convex/utils/seoReportShape";
import { SITE_SERIES_COLOURS, SiteLineChart } from "@/src/ui/components/charts/SiteCharts";
import { CHART_COMPARATOR_GREY } from "@/src/ui/components/charts/chartPalette";
import { ExplorerToolbar } from "@/src/ui/components/screens/ChartExplorer";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { NoFigure } from "@/src/ui/components/screens/NoFigure";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { ListTable } from "@/src/ui/components/screens/ListTable";
import { LEAD_SECTION } from "../../../_learn/StoryParts";
import { LatestGoogleUpdates, NewsLead } from "../../../news/_components/NewsFrontPage";
import { MarkedHost } from "../../../sites/_components/SiteMark";
import { useSitePager } from "../../../sites/_components/useSitePagedTable";
import { formatDayInWords, formatNumber, formatShortDay } from "../../../sites/_components/siteFormat";
import { Part, ReportChartCard } from "./ReportParts";
import { SectionBar } from "@/src/ui/components/screens/SectionBar";
import { monthOf, ThanBefore, useNotConnectedWords, useReport } from "./ReportWords";
import { LoadingBlock } from "@/src/ui/components/screens/LoadingBlock";

// ── Executive summary ────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * The executive summary, first on the page, with the four boxes down its right-hand side (Anthony, 7 December 2026: "move
 * the hero boxes to a second column in that summary down the right hand side"). Ask Hakken's words, written last from
 * the figures alone (R12). The boxes are facts only, with no links (R20).
 */
export function ExecutiveSummary() {
  const t = useTranslations("insights.reports.summary");
  const { body, spans } = useReport();
  const off = useNotConnectedWords();
  const { summary, connected } = body;
  const ai = useTranslations("insights.reports.ai");
  const previousCheck = body.aiAnswers.checks.at(-2);
  const named = fairNamedInAi(body);
  const box = (label: string, figure: NowBefore | null, on: boolean, offWords: string, before: string, none?: string) => (
    <Figure
      label={label}
      value={on && figure ? formatNumber(figure.now) : <NoFigure className="text-[24px]" />}
      detail={on ? <ThanBefore figure={figure} before={before} {...(none ? { none } : {})} /> : <StatusLabel tone="neutral">{offWords}</StatusLabel>}
    />
  );
  return (
    <section data-part="executive-summary" aria-label={t("title")} className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="flex min-w-0 flex-col gap-4">
        <SectionBar title={t("title")} />
        {summary.paragraphs.map((words, at) => (
          <p key={at} className="max-w-3xl text-[16.5px] leading-relaxed text-foreground/85">{words}</p>
        ))}
      </div>
      <FigureRow columns={1}>
        {box(t("organicVisits"), summary.organicVisits, connected.analytics, off.analytics, spans.before)}
        {box(t("conversions"), summary.conversions, connected.analytics, off.analytics, spans.before)}
        {box(t("clicks"), summary.clicks, connected.searchConsole, off.searchConsole, spans.scBefore)}
        {/* Set against the AI check before the newest, as the AI answers part is, never the 30 days before. */}
        {box(t("namedInAi"), named.figure, connected.aiSearches, off.aiSearches, previousCheck ? t("aiBefore", { month: monthOf(previousCheck.day) }) : "", named.thin === "now" ? ai("thin") : !previousCheck ? ai("noEarlierCheck") : named.thin ? ai("thinBefore", { month: monthOf(previousCheck.day) }) : undefined)}
      </FigureRow>
    </section>
  );
}

// ── Google core updates ──────────────────────────────────────────────────────────────────────────────────────────────

/**
 * The Google core updates in the report's dates, and only those, as the signed-off board draws them: the newest as the
 * Reading room's lead story, Google's own words and where it stood, and the rest beside it in the Reading room's list.
 * Each opens its story in the Reading room, and the story's own two links ("Read Google's post", "Ask Hakken about
 * this") are left off (R19: "Its just core updates with links to the article in the reading room", his answer to
 * whether those two links stay). Until 8 December 2026 the build read R19 as the list alone and drew no lead story.
 */
export function CoreUpdates() {
  const t = useTranslations("insights.reports.updates");
  const locale = useLocale();
  const { body, runDay, reportId } = useReport();
  const ids = body.coreUpdates;
  // Each update as it stood when the report was written (`updateFacts`), so an old report never changes (R5).
  const updates = useQuery(api.seoReportReads.reportUpdates, ids.length > 0 ? { reportId, language: locale } : "skip");
  const lead = updates?.[0];
  const story = useQuery(api.news.getNewsItem, lead?.itemId ? { itemId: lead.itemId, language: locale } : "skip");
  // "4 November to 3 December", as the board titles them, with the year only for a report from another year.
  const dates = { from: formatDayInWords(body.dates.from), to: formatDayInWords(body.dates.to) };
  const list = (rows: typeof updates, beside: boolean) => (
    <LatestGoogleUpdates
      updates={ids.length === 0 ? [] : rows}
      today={runDay}
      title={t("title", dates)}
      empty={t("empty", dates)}
      all={false}
      beside={beside}
      titleId="report-google-updates"
    />
  );
  // No update in the dates, or one with no story to lead with: the list alone, saying so.
  if (ids.length === 0 || (updates && (!lead?.itemId || story === null))) {
    return (
      <section data-part="core-updates" aria-label={t("label")} className="border-b border-border-dim pb-8">
        {list(updates, false)}
      </section>
    );
  }
  // The rest beside the lead, as the board lists them. With one update, it's listed beside its own story, as the
  // Reading room's front page lists the lead's update among the last three.
  const rest = updates && updates.length > 1 ? updates.slice(1) : updates;
  return (
    <section data-part="core-updates" aria-label={t("label")} className={LEAD_SECTION}>
      {lead && story ? (
        <NewsLead
          item={{ ...story, update: { startedOn: lead.startedOn, finishedOn: lead.finishedOn, expectedDays: lead.expectedDays, comingIn: lead.comingIn } }}
          today={runDay}
          links={false}
        />
      ) : (
        <LoadingBlock className="h-64" />
      )}
      {list(rest, true)}
    </section>
  );
}

// ── Volatility ───────────────────────────────────────────────────────────────────────────────────────────────────────

type VolatilityLine = "score" | "up" | "down";
const VOLATILITY_LINES: readonly VolatilityLine[] = ["score", "up", "down"];

/** Search Console's Volatility chart, as its page draws it, day by day for the last 90 days, with its Show tick list. */
export function Volatility() {
  const t = useTranslations("insights.reports.volatility");
  const sc = useTranslations("searchConsole.volatility");
  const { body } = useReport();
  const off = useNotConnectedWords();
  const updatesOf = useReportUpdates();
  const [ticked, setTicked] = useState<string[]>([...VOLATILITY_LINES]);
  const names: Record<VolatilityLine, string> = { score: sc("series"), up: sc("up"), down: sc("down") };
  const rows = body.volatility;
  const data = rows.map((row) => ({ day: row.day, label: formatShortDay(row.day), score: row.score, up: row.up, down: row.down }));
  const series = VOLATILITY_LINES.map((key, at) => ({ key, name: names[key], colour: SITE_SERIES_COLOURS[at] })).filter((line) => ticked.includes(line.key));
  // Where the scores start inside the 90 days, the chart says from when: every line, not only the two parts. It said
  // "Google's figures for each day before then aren't kept", though Google keeps 16 months: Hakken's own days had gone
  // (8 December 2026, `searchConsoleDayRefill.ts`).
  const figuresFrom = rows.find((row) => row.score !== null || row.up !== null || row.down !== null)?.day ?? null;
  const scored = body.connected.searchConsole && rows.some((row) => row.score !== null);
  return (
    <ReportChartCard
      part="volatility"
      updates={updatesOf({ of: "volatility" }, series.map((line) => {
        const part = { score: "volatility", up: "volatilityUp", down: "volatilityDown" }[line.key];
        return { key: line.key, noun: line.name, moves: "rate", count: (parts) => parts[part] ?? 0, per: (parts) => parts.scored ?? 0, say: (value) => value.toFixed(2) };
      }), { apart: true })}
      title={t("title")}
      hint={t("hint")}
      enoughData={scored}
      emptyText={body.connected.searchConsole ? sc("chartNothing") : off.searchConsole}
      controls={scored ? (
        <ExplorerToolbar controls={[{
          kind: "ticks", key: "lines", label: sc("show"), everyWord: t("allLines"),
          choices: VOLATILITY_LINES.map((key) => ({ key, label: names[key] })), ticked, onChange: setTicked,
        }]}
        />
      ) : undefined}
    >
      {figuresFrom && rows[0] && figuresFrom > rows[0].day ? (
        <p className="mb-3 text-[12px] text-secondary">{t("from", { day: formatDayInWords(figuresFrom) })}</p>
      ) : null}
      {series.length === 0 ? (
        <p className="py-10 text-center text-[13px] text-muted">{sc("nothingTicked")}</p>
      ) : (
        <SiteLineChart keyless height={280} series={series} sharedScale keepEmptyRows formatValue={(value) => value.toFixed(1)} data={data} />
      )}
    </ReportChartCard>
  );
}

// ── Leaderboards ─────────────────────────────────────────────────────────────────────────────────────────────────────

type Measure = "domainRank" | "traffic" | "top3" | "aiOverview";
const MEASURES: readonly Measure[] = ["domainRank", "traffic", "top3", "aiOverview"];
type Standing = SeoReportBody["leaderboards"][number];
type Placed = Standing & { place: number | null };

/** One leaderboard: every website on one figure, best first, your row lit. Rows open nothing (R11). */
function LeaderTable({ measure }: { measure: Measure }) {
  const t = useTranslations("insights.reports.leaderboards");
  const tc = useTranslations("insights.topics.common");
  const { body, host } = useReport();
  const [sort, setSort] = useState<{ key: string; direction: "asc" | "desc" }>({ key: measure, direction: "desc" });
  const figureOf = (row: Standing) => row[measure];
  // A website with no figure has no position, and sorts last whichever way. With only one measured, nobody has one.
  const places = hasPlaces(body.leaderboards.map(figureOf));
  const ranked: Placed[] = [...body.leaderboards]
    .sort((a, b) => (figureOf(b) ?? -1) - (figureOf(a) ?? -1))
    .map((row, at) => ({ ...row, place: !places || figureOf(row) === null ? null : at + 1 }));
  const valueOf = (row: Placed): number | string | null => (sort.key === "website" ? row.host : sort.key === "place" ? row.place : figureOf(row));
  const rows = [...ranked].sort((a, b) => {
    const one = valueOf(a);
    const two = valueOf(b);
    if (one === null || two === null) return one === two ? 0 : one === null ? 1 : -1;
    const by = typeof one === "number" && typeof two === "number" ? one - two : String(one).localeCompare(String(two));
    // Position's best is its smallest, so the best first runs it upwards, as the board's does.
    const best = sort.key === "place" ? -by : by;
    return sort.direction === "asc" ? best : -best;
  });
  const onSort = (key: string) => setSort((now) => (now.key === key
    ? { key, direction: now.direction === "desc" ? "asc" : "desc" }
    : { key, direction: key === "website" ? "asc" : "desc" }));
  // The Sites tables' footer, with the exact total, as every list in the app.
  const pager = useSitePager(rows, { isLoading: false, table: `seo-report-${measure}` });
  const figureClass = (row: Placed) => `font-mono text-[12px] ${row.isYou ? "font-semibold text-foreground" : "text-secondary"}`;
  return (
    <ListTable
      rows={pager.pageRows}
      footer={pager.footer}
      rowKey={(row) => row.host}
      // No search box and no count (Anthony, 7 December 2026: "we don't need the search bar in these league tables").
      noun="websites"
      counted={false}
      title={t(measure)}
      empty={{ icon: <Trophy className="h-8 w-8 text-muted/30" />, label: t("empty", { host }) }}
      sort={{ ...sort, onSort }}
      // Your row lit in the brand colour ("our site row needs to be highlighted"), at 10% as the brand is an off-white.
      rowClassName={(row) => (row.isYou ? "bg-brand/10" : "")}
      columns={[
        {
          key: "place", header: <span className="whitespace-nowrap" title={t("positionHover")}>{t("position")}</span>, sortable: true, className: "w-px whitespace-nowrap",
          cell: (row) => (row.place === null ? <NoFigure /> : <span className={figureClass(row)}>{row.place}</span>),
        },
        {
          key: "website", header: t("website"), sortable: true, className: "w-full max-w-0 min-w-[160px]",
          cell: (row) => (
            <MarkedHost host={row.host} owned={row.isYou}>
              <span title={row.host} className={`block truncate text-[13px] text-foreground ${row.isYou ? "font-semibold" : ""}`}>{row.isYou ? tc("you", { host: row.host }) : row.host}</span>
            </MarkedHost>
          ),
        },
        {
          key: measure, header: <span className="whitespace-nowrap" title={t(`${measure}Hover`)}>{t(`${measure}Words`)}</span>, align: "right", sortable: true, className: "w-px whitespace-nowrap",
          cell: (row) => { const value = figureOf(row); return value === null ? <NoFigure /> : <span className={figureClass(row)}>{formatNumber(value)}</span>; },
        },
      ]}
    />
  );
}

/**
 * Four leaderboards in a 2 by 2 grid, not one (Anthony, 7 December 2026: "i dont want one table - i thnk we need 4"):
 * this website and every website it tracks, each ranked on one figure. Four tables on one page sets the one-table rule
 * aside here, on his word ("Four tables, rule aside").
 */
export function Leaderboards() {
  const t = useTranslations("insights.reports.leaderboards");
  const { body, host } = useReport();
  // Your website is always a row (`readSiteAndRivals`), so a table is never empty: with no tracked website, say so here,
  // naming this website, as another of the company's websites may track some.
  const onlyYou = !body.leaderboards.some((row) => !row.isYou);
  return (
    <section data-part="leaderboards" aria-label={t("title")} className="flex flex-col gap-4">
      <SectionBar title={t("title")} description={onlyYou ? <>{t("line")} {t("empty", { host })}</> : t("line")} />
      <div className="grid grid-cols-1 gap-x-12 gap-y-8 xl:grid-cols-2">
        {MEASURES.map((measure) => <LeaderTable key={measure} measure={measure} />)}
      </div>
    </section>
  );
}

// ── Performance ──────────────────────────────────────────────────────────────────────────────────────────────────────

type Source = "analytics" | "searchConsole";
type AnalyticsDay = SeoReportBody["performance"]["analytics"][number];
type SearchDay = SeoReportBody["performance"]["searchConsole"][number];
type Line<Day> = {
  id: string; name: string; of: (day: Day) => number | null; whole: boolean; lowerBetter?: boolean;
  /** The figure over several days, as a Google update's change adds it up: what it counts, for every so many of what. */
  over: [count: (parts: Record<string, number>) => number, per?: string, scale?: number];
};

const ratio = (top: number, bottom: number, scale: number) => (bottom > 0 ? Math.round((top / bottom) * scale * 10) / 10 : null);

/**
 * Performance (Anthony, 7 December 2026: "a chart of pages and keyword traffic ... for the last 90 days so we get an
 * overview of the site's performance before we drill down"): Google Analytics first, with a From menu to switch to
 * Search Console, each with its own page's Show menu, and the 90 days before dashed under it.
 */
export function Performance() {
  const t = useTranslations("insights.reports.performance");
  const ga = useTranslations("googleAnalytics.overview.days.show");
  const days = useTranslations("searchConsole.performance.days");
  const { body } = useReport();
  const off = useNotConnectedWords();
  const { performance, connected, dates } = body;
  const [from, setFrom] = useState<Source>(connected.analytics || !connected.searchConsole ? "analytics" : "searchConsole");
  const [shown, setShown] = useState<Record<Source, string>>({ analytics: "visits", searchConsole: "clicks" });
  const [against, setAgainst] = useState("before");
  // The Overview's day chart for Google Analytics (OverviewParts.tsx): a shop counts conversions, others call them events.
  const analyticsLines: Line<AnalyticsDay>[] = [
    { id: "visits", name: ga("visits"), of: (day) => day.visits, whole: true, over: [partOf(0, "visits")] },
    { id: "views", name: ga("views"), of: (day) => day.views, whole: true, over: [partOf(0, "views")] },
    { id: "pages", name: ga("pages"), of: (day) => ratio(day.views, day.visits, 1), whole: false, over: [partOf(0, "views"), "0:visits"] },
    { id: "length", name: ga("length"), of: (day) => (day.visits > 0 ? Math.round(day.seconds / day.visits) : null), whole: true, over: [partOf(0, "length"), "0:visits"] },
    { id: "stayed", name: ga("stayed"), of: (day) => day.engaged, whole: true, over: [partOf(0, "engaged")] },
    { id: "left", name: ga("left"), of: (day) => ratio(Math.max(0, day.visits - day.engaged), day.visits, 100), whole: false, over: [(parts) => Math.max(0, partOf(0, "visits")(parts) - partOf(0, "engaged")(parts)), "0:visits", 100] },
    ...(performance.shop
      ? [{ id: "conversions", name: ga("conversions"), of: (day: AnalyticsDay) => day.conversions, whole: true, over: [partOf(0, "conversions")] as Line<AnalyticsDay>["over"] }]
      : [
        { id: "conversions", name: ga("events"), of: (day: AnalyticsDay) => day.conversions, whole: true, over: [partOf(0, "conversions")] as Line<AnalyticsDay>["over"] },
        { id: "conversionsRate", name: ga("eventsRate"), of: (day: AnalyticsDay) => ratio(day.conversions, day.visits, 100), whole: false, over: [partOf(0, "conversions"), "0:visits", 100] as Line<AnalyticsDay>["over"] },
      ]),
  ];
  // Search Console's Performance chart (PerformanceDaysCard).
  const searchLines: Line<SearchDay>[] = [
    { id: "clicks", name: t("clicks"), of: (day) => day.clicks, whole: true, over: [(parts) => parts.clicks ?? 0] },
    { id: "impressions", name: t("impressions"), of: (day) => day.impressions, whole: true, over: [(parts) => parts.impressions ?? 0] },
    { id: "ctr", name: t("ctr"), of: (day) => ratio(day.clicks, day.impressions, 100), whole: false, over: [(parts) => parts.clicks ?? 0, "impressions", 100] },
    { id: "position", name: t("position"), of: (day) => day.position, whole: false, lowerBetter: true, over: [(parts) => parts.placed ?? 0, "impressions"] },
  ];
  const isAnalytics = from === "analytics";
  const lines = (isAnalytics ? analyticsLines : searchLines) as Line<AnalyticsDay | SearchDay>[];
  const line = lines.find((one) => one.id === shown[from]) ?? lines[0];
  const updatesOf = useReportUpdates();
  const [count, per, scale = 1] = line.over;
  const saved = (isAnalytics ? performance.analytics : performance.searchConsole) as (AnalyticsDay | SearchDay)[];
  const byDay = new Map(saved.map((day) => [day.day, day]));
  // The last 90 days to the part's own last day, each beside the same place in the 90 days before.
  const to = isAnalytics ? dates.to : dates.searchConsoleTo ?? dates.to;
  const comparing = against === "before";
  const data = Array.from({ length: 90 }, (_, at) => {
    const day = shiftDay(to, at - 89);
    const now = byDay.get(day);
    const before = byDay.get(shiftDay(day, -90));
    return { day, label: formatShortDay(day), now: now ? line.of(now) : null, ...(comparing ? { before: before ? line.of(before) : null } : {}) };
  });
  const on = isAnalytics ? connected.analytics : connected.searchConsole;
  // The dates named, as a report is read months after it's written.
  const span = { from: formatDayInWords(shiftDay(to, -89)), to: formatDayInWords(to), beforeFrom: formatDayInWords(shiftDay(to, -179)), beforeTo: formatDayInWords(shiftDay(to, -90)) };
  const hint = [comparing ? t("hintAgainst", span) : t("hint", span), ...(line.lowerBetter ? [days("lowerBetter")] : [])].join(" ");
  // Where the saved days start inside the 90 before, say from when: Google Analytics' days were kept for 92 days until
  // 7 December 2026, and Search Console saves no day Google sent nothing for, so the dashed line starts late or not at
  // all (8 December 2026). "The figures start", never "kept": Search Console keeps every day it gets.
  const heldFrom = saved[0]?.day ?? null;
  const beforeNote = comparing && on && heldFrom && heldFrom > shiftDay(to, -179)
    ? t(heldFrom <= shiftDay(to, -90) ? "beforeFrom" : "beforeNone", { day: formatDayInWords(heldFrom) })
    : null;
  return (
    <Part id="performance" title={t("title")} line={t("line")}>
      <ReportChartCard
        part="performance"
        updates={updatesOf({ of: isAnalytics ? "analytics" : "site" }, [{
          key: line.id, noun: inSentence(line.name), moves: line.lowerBetter ? "places" : per ? "rate" : "count",
          count, ...(per ? { per: (parts: Record<string, number>) => parts[per] ?? 0, scale } : {}), say: line.whole ? (value) => formatNumber(Math.round(value)) : per && scale === 100 ? rateSaid : (value) => value.toFixed(1),
        }])}
        title={t("chartTitle", { name: line.name })}
        hint={hint}
        enoughData={on && data.some((row) => row.now !== null)}
        emptyText={on ? t("empty") : isAnalytics ? off.analytics : off.searchConsole}
        controls={(
          <ExplorerToolbar controls={[
            { kind: "select", key: "from", label: t("from"), value: from, options: [{ value: "analytics", label: t("analytics") }, { value: "searchConsole", label: t("searchConsole") }], onChange: (next) => setFrom(next as Source) },
            { kind: "select", key: "show", label: days("showLabel"), value: line.id, options: lines.map((one) => ({ value: one.id, label: one.name })), onChange: (next) => setShown({ ...shown, [from]: next }) },
            { kind: "select", key: "against", label: t("compareWith"), value: against, options: [{ value: "before", label: t("before") }, { value: "none", label: t("nothing") }], onChange: setAgainst },
          ]}
          />
        )}
      >
        {beforeNote ? <p className="mb-3 text-[12px] text-secondary">{beforeNote}</p> : null}
        <SiteLineChart
          keyless
          height={300}
          sharedScale
          keepEmptyRows
          reversed={Boolean(line.lowerBetter)}
          formatValue={line.whole ? (value) => formatNumber(value) : (value) => value.toFixed(1)}
          data={data}
          series={[
            { key: "now", name: t("now"), colour: SITE_SERIES_COLOURS[0] },
            ...(comparing ? [{ key: "before", name: t("before"), colour: CHART_COMPARATOR_GREY, dashed: true }] : []),
          ]}
        />
      </ReportChartCard>
    </Part>
  );
}
