"use client";

import { inSentence } from "@/src/lib/inSentence";
import { reportCount, useReportUpdates } from "./reportUpdates";
import { useMemo, useState, type ReactNode } from "react";
import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import { auditCheckNameFrom } from "@/convex/utils/sees/eyeData/visibility";
import { fairHealth, fairQuestions } from "@/convex/utils/seoReportFair";
import { shiftDay, type ReportRow, type ReportRowPart } from "@/convex/utils/seoReportShape";
import { pageAddress, shortAddress } from "@/convex/utils/urlParts";
import { SITE_SERIES_COLOURS, SiteBarChart, SiteLineChart } from "@/src/ui/components/charts/SiteCharts";
import { SiteGainLossChart } from "@/src/ui/components/charts/SiteGainLossChart";
import { CHART_SERIES_AMBER, CHART_SERIES_BLUE, CHART_SERIES_ORANGE, CHART_SERIES_ROSE, CHART_SERIES_TEAL, CHART_SERIES_VIOLET } from "@/src/ui/components/charts/chartPalette";
import { ExplorerToolbar } from "@/src/ui/components/screens/ChartExplorer";
import { ChangeLine } from "@/src/ui/components/screens/Change";
import { DetailsFold } from "@/src/ui/components/screens/DetailsFold";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { NoFigure } from "@/src/ui/components/screens/NoFigure";
import { ScrollPages } from "@/src/ui/components/screens/ScrollPages";
import { Select } from "@/src/ui/components/screens/Select";
import { DayBars } from "@/src/ui/components/screens/DayBars";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { useEngineLabel } from "@/src/ui/components/seo/engineLabel";
import { formatNumber, formatShortDay } from "../../../sites/_components/siteFormat";
import { Part, ReportChartCard, ReportList, mono, numberColumn, upOrDownColumn, type ListSpec } from "./ReportParts";
import { NotConnected, ThanBefore, monthOf, useNotConnectedWords, useReport } from "./ReportWords";
import { ImpsHeading } from "@/src/ui/components/screens/ImpsHeading";

type RowOf<Part extends ReportRowPart> = Extract<ReportRow, { part: Part }>;

/**
 * One part's saved rows, read only once its details fold opens: the fold draws this only when open, so a busy
 * website's long lists cost nothing until someone looks.
 */
function PartRows<Part extends ReportRowPart>({ part, children }: { part: Part; children: (rows: RowOf<Part>[] | undefined, cut: boolean) => ReactNode }) {
  const { reportId } = useReport();
  const read = useQuery(api.seoReportReads.reportPartRows, { reportId, part });
  const rows = read?.rows.filter((row): row is RowOf<Part> => row.part === part);
  return <>{children(rows, read?.cut ?? false)}</>;
}

/** The details under a part's chart: the kit's fold, closed to start, its rows read when it opens. */
function Details<Part extends ReportRowPart>({ id, part, spec }: { id: string; part: Part; spec: ListSpec<RowOf<Part>> }) {
  const t = useTranslations("insights.reports.table");
  return (
    <DetailsFold id={id} title={t("details")}>
      <PartRows part={part}>{(rows, cut) => <ReportList spec={spec} rows={rows} cut={cut} />}</PartRows>
    </DetailsFold>
  );
}

/** A week's first day and its last, as the 90-day charts step: the last week ends on the part's own last day. */
const weekRows = (weeks: readonly string[], to: string) => weeks.map((week) => {
  const last = shiftDay(week, 6);
  return { day: week, lastDay: last > to ? to : last, label: formatShortDay(week) };
});

/**
 * Whether any week of a weekly chart holds a figure. A report written before Search Console's weeks were kept saves its
 * lines with every week empty (null): the chart then says so, rather than draw nothing (Ronins' first report,
 * 7 December 2026, written the evening before the first nightly build kept them).
 */
const weeksHeld = (lines: ReadonlyArray<{ clicks: ReadonlyArray<number | null> }>) => lines.some((line) => line.clicks.some((value) => value !== null));

// ── 1. Pages up and down ─────────────────────────────────────────────────────────────────────────────────────────────

/** Search Console's clicks to each page, against the 30 days before. */
export function PagesUpAndDown() {
  const t = useTranslations("insights.reports.pages");
  const tt = useTranslations("insights.reports.table");
  const { body, spans, host } = useReport();
  const off = useNotConnectedWords();
  const updatesOf = useReportUpdates();
  const [show, setShow] = useState<"up" | "down">("up");
  const moved = body.pagesMoved;
  const scTo = body.dates.searchConsoleTo ?? body.dates.to;
  const lines = moved.lines.filter((line) => line.way === show).slice(0, 5);
  const data = weekRows(moved.weeks, scTo).map((week, at) => ({ ...week, ...Object.fromEntries(lines.map((line, index) => [`l${index}`, line.clicks[at] ?? null])) }));
  const spec: ListSpec<RowOf<"pages">> = {
    table: "pages-up-and-down", noun: "pages", title: t("tableTitle"), search: t("search"),
    rowKey: (row) => row.page,
    // Search Console saves a page's whole URL: it's named by its address since 16 December 2026, as every screen names a page.
    name: { words: tt("page"), hover: tt("pageHover"), text: (row) => pageAddress(row.page, host), page: true },
    filter: { label: tt("show"), everyWord: t("everyWay"), choices: [{ key: "up", label: t("up") }, { key: "down", label: t("down") }], of: (row) => (row.clicks > row.before ? "up" : "down") },
    columns: [
      numberColumn("clicks", tt("clicks"), tt("clicksHover", { span: spans.scSpan }), (row) => row.clicks),
      numberColumn("before", tt("before"), tt("clicksHover", { span: spans.scBefore }), (row) => row.before),
      upOrDownColumn(tt("upOrDown"), tt("clicksChangeHover", { before: spans.scBefore }), (row) => row.clicks, (row) => row.before),
    ],
  };
  return (
    <Part id="pages-up-and-down" title={t("title")} line={t("line", { before: spans.scBefore })}>
      {body.connected.searchConsole ? (
        <>
          <FigureRow columns={3}>
            <Figure label={t("up")} value={formatNumber(moved.up)} detail={<span className="text-secondary">{t("upDetail", { before: spans.scBefore })}</span>} href="#pages-up-and-down-details" />
            <Figure label={t("down")} value={formatNumber(moved.down)} detail={<span className="text-secondary">{t("downDetail", { before: spans.scBefore })}</span>} href="#pages-up-and-down-details" />
            <Figure
              named
              label={t("biggestRise")}
              value={moved.biggestRise ? <span title={pageAddress(moved.biggestRise.page, host)} className="block truncate">{pageAddress(moved.biggestRise.page, host)}</span> : <NoFigure />}
              detail={moved.biggestRise ? <ChangeLine by={moved.biggestRise.by}>{t("riseDetail", { count: moved.biggestRise.by })}</ChangeLine> : <span className="text-muted">{t("noRise")}</span>}
              href="#pages-up-and-down-details"
            />
          </FigureRow>
          <ReportChartCard
            part="pages-up-and-down"
            updates={updatesOf({ of: "searchPages", lines: lines.map((line) => line.page) }, lines.map((line, at) => reportCount(`l${at}`, shortAddress(line.page, host), `${at}:clicks`)))}
            title={t("chartTitle")}
            hint={t("chartHint")}
            enoughData={weeksHeld(moved.lines)}
            emptyText={moved.lines.length > 0 ? tt("weeksNotKept") : t("empty", { before: spans.scBefore })}
            controls={(
              <ExplorerToolbar controls={[{
                kind: "select", key: "show", label: tt("show"), value: show,
                options: [{ value: "up", label: t("up") }, { value: "down", label: t("down") }], onChange: (next) => setShow(next as "up" | "down"),
              }]}
              />
            )}
          >
            <SiteLineChart keyless height={280} sharedScale keepEmptyRows data={data} series={lines.map((line, at) => ({ key: `l${at}`, name: shortAddress(line.page, host), colour: SITE_SERIES_COLOURS[at] }))} />
          </ReportChartCard>
          <Details id="pages-up-and-down" part="pages" spec={spec} />
        </>
      ) : <NotConnected words={off.searchConsole} />}
    </Part>
  );
}

// ── 2. Keywords won and lost ─────────────────────────────────────────────────────────────────────────────────────────

/** Search Console's New and lost, week by week, on the kit's gain and loss chart. */
export function KeywordsWonAndLost() {
  const t = useTranslations("insights.reports.keywords");
  const tt = useTranslations("insights.reports.table");
  const { body, spans } = useReport();
  const off = useNotConnectedWords();
  const updatesOf = useReportUpdates();
  const moved = body.keywordsMoved;
  const spec: ListSpec<RowOf<"keywords">> = {
    table: "keywords-won-and-lost", noun: "keywords", title: t("tableTitle"), search: t("search"),
    rowKey: (row) => row.keyword,
    name: { words: tt("keyword"), hover: tt("keywordHover"), text: (row) => row.keyword },
    filter: { label: tt("show"), everyWord: t("everyWay"), choices: [{ key: "won", label: t("wonSeries") }, { key: "lost", label: t("lostSeries") }], of: (row) => (row.won ? "won" : "lost") },
    columns: [
      {
        key: "won", words: t("wonOrLost"), hover: t("wonOrLostHover"), value: (row) => (row.won ? 1 : 0),
        cell: (row) => <StatusLabel tone={row.won ? "success" : "danger"}>{row.won ? t("wonSeries") : t("lostSeries")}</StatusLabel>,
      },
      {
        key: "position", words: tt("position"), hover: tt("positionHover"), value: (row) => row.position,
        cell: (row) => (row.position === null ? <span className="text-[12px] text-muted">{t("notShown")}</span> : mono(row.position.toFixed(1))),
      },
      // A lost keyword's Shown is its impressions in the last 12 months (`readNewLost`), so this table says so.
      numberColumn("shown", <ImpsHeading hover={t("shownHover", { span: spans.scSpan })} />, t("shownHover", { span: spans.scSpan }), (row) => row.shown),
    ],
  };
  return (
    <Part id="keywords-won-and-lost" title={t("title")} line={t("line")}>
      {/* A count Search Console refused when the report was written says so, never two noughts (8 December 2026). */}
      {!body.connected.searchConsole ? <NotConnected words={off.searchConsole} /> : moved.unavailable ? <NotConnected words={t("notKnown")} /> : (
        <>
          <FigureRow columns={2}>
            <Figure label={t("won")} value={formatNumber(moved.won)} href="#keywords-won-and-lost-details" />
            <Figure label={t("lost")} value={formatNumber(moved.lost)} href="#keywords-won-and-lost-details" />
          </FigureRow>
          <ReportChartCard
            part="keywords-won-and-lost"
            updates={updatesOf({ of: "newLost" }, [reportCount("won", t("wonSeries"), "gained"), reportCount("lost", t("lostSeries"), "lost")], { apart: true })}
            title={t("chartTitle")} hint={t("chartHint")} enoughData={moved.steps.length > 0}>
            <SiteGainLossChart
              keyless
              netLabel={t("net")}
              startLegend=""
              series={[
                { key: "new", name: t("wonSeries"), colour: SITE_SERIES_COLOURS[3] },
                { key: "lost", name: t("lostSeries"), colour: SITE_SERIES_COLOURS[1] },
              ]}
              steps={moved.steps.map((step) => ({ day: step.from, lastDay: step.to, label: formatShortDay(step.from), counts: { new: step.won, up: 0, down: 0, lost: step.lost } }))}
            />
          </ReportChartCard>
          <Details id="keywords-won-and-lost" part="keywords" spec={spec} />
        </>
      )}
    </Part>
  );
}

// ── 3. Quick wins ────────────────────────────────────────────────────────────────────────────────────────────────────

/** The searches Search Console has the website 4th to 15th for, as Topical Authority counts its near misses. */
export function QuickWins() {
  const t = useTranslations("insights.reports.quickWins");
  const tt = useTranslations("insights.reports.table");
  const { body, spans } = useReport();
  const off = useNotConnectedWords();
  const wins = body.quickWins;
  const scTo = body.dates.searchConsoleTo ?? body.dates.to;
  const data = weekRows(wins.weeks.map((week) => week.week), scTo).map((week, at) => ({ ...week, quick: wins.weeks[at]?.near ?? null, top: wins.weeks[at]?.top3 ?? null }));
  const spec: ListSpec<RowOf<"quickWins">> = {
    table: "quick-wins", noun: "keywords", title: t("tableTitle"), search: t("search"),
    rowKey: (row) => row.keyword,
    name: { words: tt("keyword"), hover: tt("keywordHover"), text: (row) => row.keyword },
    columns: [
      numberColumn("shown", <ImpsHeading hover={tt("shownHover", { span: spans.scSpan })} />, tt("shownHover", { span: spans.scSpan }), (row) => row.shown),
      numberColumn("position", tt("position"), tt("positionHover"), (row) => row.position, (value) => value.toFixed(1)),
      numberColumn("clicks", tt("clicks"), tt("clicksHover", { span: spans.scSpan }), (row) => row.clicks),
    ],
  };
  return (
    <Part id="quick-wins" title={t("title")} line={t("line")}>
      {body.connected.searchConsole ? (
        <>
          <FigureRow columns={2}>
            <Figure label={t("count")} value={formatNumber(wins.count.now)} detail={<ThanBefore figure={wins.count} before={spans.scBefore} />} href="#quick-wins-details" />
          </FigureRow>
          <ReportChartCard
            part="quick-wins"
            // Different keywords by each week's average position: a day's can't be added up to a week's.
            updates={{ source: "noDays", lines: [] }}
            title={t("chartTitle")}
            hint={t("chartHint")}
            enoughData={wins.weeks.some((week) => week.near !== null || week.top3 !== null)}
            emptyText={tt("weeksNotKept")}
          >
            <SiteLineChart keyless height={260} keepEmptyRows data={data} series={[
              { key: "quick", name: t("count"), colour: SITE_SERIES_COLOURS[0] },
              { key: "top", name: t("top3"), colour: SITE_SERIES_COLOURS[1] },
            ]}
            />
          </ReportChartCard>
          <Details id="quick-wins" part="quickWins" spec={spec} />
        </>
      ) : <NotConnected words={off.searchConsole} />}
    </Part>
  );
}

// ── 4. Leads ─────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Google Analytics' conversions from every channel, by the channels' own names. */
export function Leads() {
  const t = useTranslations("insights.reports.leads");
  const tt = useTranslations("insights.reports.table");
  const { body, spans } = useReport();
  const off = useNotConnectedWords();
  const updatesOf = useReportUpdates();
  const leads = body.leads;
  const keys = leads.channels.map((_, at) => `c${at}`);
  const [ticked, setTicked] = useState<string[]>(keys);
  const data = weekRows(leads.weeks, body.dates.to).map((week, at) => ({ ...week, ...Object.fromEntries(leads.channels.map((channel, index) => [`c${index}`, channel.conversions[at] ?? null])) }));
  const series = leads.channels
    .map((channel, at) => ({ key: `c${at}`, name: channel.name, colour: SITE_SERIES_COLOURS[at % SITE_SERIES_COLOURS.length] }))
    .filter((line) => ticked.includes(line.key));
  const spec: ListSpec<RowOf<"channels">> = {
    table: "leads", noun: "channels", title: t("tableTitle"), search: t("search"),
    rowKey: (row) => row.channel,
    name: { words: t("channel"), hover: t("channelHover"), text: (row) => row.channel },
    columns: [
      numberColumn("conversions", t("leads"), t("leadsHover", { span: spans.span }), (row) => row.conversions),
      numberColumn("before", tt("before"), t("beforeHover", { before: spans.before }), (row) => row.before),
      upOrDownColumn(tt("upOrDown"), tt("conversionsChangeHover", { before: spans.before }), (row) => row.conversions, (row) => row.before),
      numberColumn("visits", t("visits"), t("visitsHover", { span: spans.span }), (row) => row.visits),
      numberColumn("rate", t("rateWords"), t("rateHover"), (row) => (row.visits > 0 ? (row.conversions / row.visits) * 100 : null), (value) => `${value.toFixed(1)}%`),
    ],
  };
  return (
    <Part id="leads" title={t("title")} line={t("line")}>
      {body.connected.analytics ? (
        <>
          <FigureRow columns={3}>
            <Figure label={t("conversions")} value={formatNumber(leads.conversions.now)} detail={<ThanBefore figure={leads.conversions} before={spans.before} />} href="#leads-details" />
            <Figure
              named
              label={t("topChannel")}
              value={leads.topChannel ? leads.topChannel.name : <NoFigure />}
              detail={<span className="text-secondary">{leads.topChannel ? t("topDetail", { count: formatNumber(leads.topChannel.conversions), total: formatNumber(leads.conversions.now) }) : t("noTop", { span: spans.span })}</span>}
              href="#leads-details"
            />
            {/* The rate is conversions for every 100 visits, as the summary's facts count it (seoReportSummary.ts). */}
            <Figure label={t("rate")} value={leads.rate === null ? <NoFigure /> : `${leads.rate.toFixed(1)}%`} detail={<span className="text-secondary">{t("rateDetail")}</span>} href="#leads-details" />
          </FigureRow>
          <ReportChartCard
            part="leads"
            updates={updatesOf({ of: "channels", lines: series.map((line) => line.name) }, series.map((line, at) => reportCount(line.key, series.length === 1 ? inSentence(t("conversions")) : line.name, `${at}:conversions`)))}
            title={t("chartTitle")}
            hint={t("chartHint")}
            enoughData={leads.channels.length > 0}
            controls={leads.channels.length > 0 ? (
              <ExplorerToolbar controls={[{
                kind: "ticks", key: "channels", label: tt("show"), everyWord: t("allChannels", { count: leads.channels.length }),
                choices: leads.channels.map((channel, at) => ({ key: `c${at}`, label: channel.name })), ticked, onChange: setTicked,
              }]}
              />
            ) : undefined}
          >
            <SiteBarChart keyless stacked height={260} data={data} series={series} />
          </ReportChartCard>
          <Details id="leads" part="channels" spec={spec} />
        </>
      ) : <NotConnected words={off.analytics} />}
    </Part>
  );
}

// ── 5. AI answers ────────────────────────────────────────────────────────────────────────────────────────────────────

/** Tracked AI searches: how many questions each assistant named you for, at the last 3 monthly checks. */
export function AiAnswers() {
  const t = useTranslations("insights.reports.ai");
  const tt = useTranslations("insights.reports.table");
  const engineName = useEngineLabel();
  const { body } = useReport();
  const off = useNotConnectedWords();
  const ai = body.aiAnswers;
  const named = fairQuestions(body);
  const checks = ai.checks;
  const newest = checks.at(-1);
  const previous = checks.at(-2);
  const newestMonth = monthOf(newest?.day ?? body.dates.to);
  // No earlier check means no month to name: the hovers say so rather than name a check that never ran.
  const previousMonth = previous ? monthOf(previous.day) : null;
  const engines = [...new Set([...(newest?.engines ?? []), ...checks.flatMap((check) => check.engines)].map((one) => one.engine))];
  const data = engines.map((engine) => ({
    label: engineName(engine),
    ...Object.fromEntries(checks.map((check, at) => [`k${at}`, check.engines.find((one) => one.engine === engine)?.named ?? 0])),
  }));
  // The newest check in orange, the ones before in blue then violet, as the board draws them.
  const series = checks.map((check, at) => ({ key: `k${at}`, name: t("check", { month: monthOf(check.day) }), colour: SITE_SERIES_COLOURS[checks.length - 1 - at] }));
  const spec: ListSpec<RowOf<"questions">> = {
    table: "ai-answers", noun: "questions", title: t("tableTitle"), search: t("search"),
    rowKey: (row) => row.question,
    name: { words: t("question"), hover: t("questionHover"), text: (row) => row.question },
    columns: [
      { key: "named", words: t("namedYou"), hover: t("namedHover", { month: newestMonth }), value: (row) => row.named, cell: (row) => mono(t("of", { named: row.named, asked: row.asked })) },
      {
        key: "before", words: tt("before"), hover: previousMonth ? t("beforeHover", { month: previousMonth }) : t("noEarlierCheck"), value: (row) => row.namedBefore,
        cell: (row) => (row.namedBefore === null || row.askedBefore === null ? <NoFigure /> : mono(t("of", { named: row.namedBefore, asked: row.askedBefore }))),
      },
      upOrDownColumn(tt("upOrDown"), previousMonth ? t("changeHover", { month: previousMonth }) : t("noEarlierCheck"), (row) => row.named, (row) => row.namedBefore),
    ],
  };
  return (
    <Part id="ai-answers" title={t("title")} line={t("line")}>
      {body.connected.aiSearches ? (
        <>
          <FigureRow columns={2}>
            <Figure
              label={t("namedShort")} about={t("named")}
              value={t("namedValue", { named: formatNumber(ai.named.now), questions: formatNumber(ai.questions) })}
              detail={<ThanBefore figure={named.figure} before={t("theCheck", { month: previousMonth ?? newestMonth })} {...(named.thin === "now" ? { none: t("thin") } : !previousMonth ? { none: t("noEarlierCheck") } : named.thin ? { none: t("thinBefore", { month: previousMonth }) } : {})} />}
              href="#ai-answers-details"
            />
            <Figure
              named
              label={t("mostNamed")}
              value={ai.mostNamed ? engineName(ai.mostNamed.engine) : <NoFigure />}
              detail={<span className="text-secondary">{ai.mostNamed ? t("mostDetail", { count: formatNumber(ai.mostNamed.questions), questions: formatNumber(ai.questions) }) : t("noneNamed")}</span>}
              href="#ai-answers-details"
            />
          </FigureRow>
          <ReportChartCard part="ai-answers" title={t("chartTitle")} hint={t("chartHint", { questions: formatNumber(ai.questions) })} enoughData={checks.length > 0}>
            <SiteBarChart keyless named height={260} data={data} series={series} />
          </ReportChartCard>
          <Details id="ai-answers" part="questions" spec={spec} />
        </>
      ) : <NotConnected words={off.aiSearches} />}
    </Part>
  );
}

// ── 6. Site health ───────────────────────────────────────────────────────────────────────────────────────────────────

type HealthShow = "problems" | "notIndexed";

/** Site health's details: the audit's problems, or the pages Google hasn't indexed, picked from a Show menu. */
function SiteHealthDetails({ newestMonth, previousMonth, notCompared }: {
  newestMonth: string;
  previousMonth: string | null;
  /** Why the two audits can't be compared, where one read too few pages: Before and Up or down are then left blank. */
  notCompared: string | null;
}) {
  const t = useTranslations("insights.reports.health");
  const tt = useTranslations("insights.reports.table");
  const audit = useTranslations("sites.audit");
  const { host } = useReport();
  const checkName = useMemo(() => auditCheckNameFrom(audit), [audit]);
  const [show, setShow] = useState<HealthShow>("problems");
  const words: Record<HealthShow, string> = { problems: t("problemsChoice"), notIndexed: t("notIndexedChoice") };
  const picker = (
    <Select chip={{ label: tt("show"), choice: words[show], changed: false }} aria-label={tt("show")} value={show} onChange={(next) => setShow(next as HealthShow)}>
      {(["problems", "notIndexed"] as const).map((choice) => <option key={choice} value={choice}>{words[choice]}</option>)}
    </Select>
  );
  const before = (row: RowOf<"problems">) => (notCompared ? null : row.before);
  const problems: ListSpec<RowOf<"problems">> = {
    table: "site-health-problems", noun: "problems", title: t("problemsTitle"), search: t("problemsSearch"),
    rowKey: (row) => row.problem,
    name: { words: t("problem"), hover: t("problemHover"), text: (row) => checkName(row.problem) },
    columns: [
      numberColumn("pages", t("pages"), t("pagesHover", { month: newestMonth }), (row) => row.pages),
      numberColumn("before", tt("before"), notCompared ?? (previousMonth ? t("pagesHover", { month: previousMonth }) : t("noEarlierAudit")), before),
      upOrDownColumn(tt("upOrDown"), notCompared ?? (previousMonth ? t("changeHover", { month: previousMonth }) : t("noEarlierAudit")), (row) => row.pages, before),
    ],
  };
  const notIndexed: ListSpec<RowOf<"notIndexed">> = {
    table: "site-health-not-indexed", noun: "pages", title: t("notIndexedTitle"), search: t("notIndexedSearch"),
    rowKey: (row) => row.page,
    name: { words: tt("page"), hover: tt("pageHover"), text: (row) => pageAddress(row.page, host), page: true },
    columns: [
      // Google's reason, as Indexing shows it, marked as Google's words.
      { key: "reason", words: t("reason"), hover: t("reasonHover"), value: (row) => row.reason, cell: (row) => <span data-words="source" className="text-[12px] text-foreground">{row.reason}</span> },
      { key: "checked", words: t("checked"), hover: t("checkedHover"), value: (row) => row.checked, cell: (row) => (row.checked ? mono(formatShortDay(row.checked)) : <NoFigure />) },
    ],
  };
  return (
    <>
      {/* Where the Not indexed box points: the fold opens on the pages Google left out. */}
      <span id="not-indexed-details" className="block scroll-mt-6" aria-hidden="true" />
      <DetailsFold
        id="site-health"
        title={tt("details")}
        also={["#not-indexed-details"]}
        onOpens={(hash) => setShow(hash === "#not-indexed-details" ? "notIndexed" : "problems")}
      >
        {show === "problems" ? (
          <PartRows part="problems">{(rows, cut) => <ReportList key="problems" spec={problems} rows={rows} cut={cut} picker={picker} />}</PartRows>
        ) : (
          <PartRows part="notIndexed">{(rows, cut) => <ReportList key="notIndexed" spec={notIndexed} rows={rows} cut={cut} picker={picker} />}</PartRows>
        )}
      </DetailsFold>
    </>
  );
}

/** The newest site audit's score and problems, and Search Console's pages not indexed. */
export function SiteHealth() {
  const t = useTranslations("insights.reports.health");
  const { body } = useReport();
  const health = body.siteHealth;
  // An audit that read too few pages gives no score and no bar: it says how many it read instead.
  const { speaks, score, beforeThin, audits } = fairHealth(body);
  const newestDay = health.newestDay ?? health.audits.at(-1)?.day;
  // The audit the Before figures come from (`beforeDay`), or on an older report the scored one before the newest.
  const previousDay = health.beforeDay ?? health.audits.at(-2)?.day;
  const newestMonth = monthOf(newestDay ?? body.dates.to);
  const previousMonth = previousDay ? monthOf(previousDay) : null;
  const thin = speaks ? null : t("thin", { count: health.pagesRead ?? 0 });
  const none = previousMonth === null ? t("noEarlierAudit") : beforeThin ? t("thinBefore", { month: previousMonth }) : undefined;
  return (
    <Part id="site-health" title={t("title")} line={t("line")}>
      <FigureRow columns={3}>
        <Figure
          label={t("score")}
          value={score ? t("scoreValue", { score: formatNumber(score.now) }) : <NoFigure />}
          detail={score ? <ThanBefore figure={score} points before={t("theAudit", { month: previousMonth ?? newestMonth })} {...(none ? { none } : {})} /> : <span className="text-muted">{thin ?? t(newestDay ? "noScore" : "noAudit")}</span>}
          href="#site-health-details"
        />
        <Figure
          label={t("problems")}
          // An audit that read no pages found no problems because it looked at none: never 0.
          value={newestDay && health.pagesRead !== 0 ? formatNumber(health.problems) : <NoFigure />}
          detail={<span className="text-secondary">{newestDay ? t("problemsDetail", { month: newestMonth }) : t("noAudit")}</span>}
          href="#site-health-details"
        />
        {/* Null when no page was checked with Google yet: never 0, which says Google found nothing (8 December 2026). */}
        {health.notIndexed === null ? (
          <Figure label={t("notIndexed")} value={<NoFigure />} detail={<span className="text-secondary">{t("notIndexedNotChecked")}</span>} />
        ) : (
          <Figure label={t("notIndexed")} value={formatNumber(health.notIndexed)} detail={<span className="text-secondary">{t(health.notIndexed > 0 ? "notIndexedDetail" : "notIndexedNone")}</span>} href="#not-indexed-details" />
        )}
      </FigureRow>
      <ReportChartCard part="site-health" title={t("chartTitle")} hint={t(audits.length < health.audits.length ? "chartHintLeftOut" : "chartHint")} enoughData={audits.length > 0} emptyText={newestDay ? t("chartEmpty") : t("noAudit")}>
        <SiteBarChart
          keyless
          named
          height={240}
          data={audits.map((one) => ({ label: t("audit", { month: monthOf(one.day) }), score: one.score }))}
          series={[{ key: "score", name: t("score"), colour: SITE_SERIES_COLOURS[0] }]}
        />
      </ReportChartCard>
      <SiteHealthDetails newestMonth={newestMonth} previousMonth={previousMonth} notCompared={thin ?? (previousMonth !== null && beforeThin ? t("thinBefore", { month: previousMonth }) : null)} />
    </Part>
  );
}

// ── 7. Tracked pages ─────────────────────────────────────────────────────────────────────────────────────────────────

/** Where the Tracked pages chart reads from, as Performance's From menu offers it, and what Google Analytics' counts. */
type TrackedFrom = "analytics" | "searchConsole";
type TrackedCount = "visits" | "conversions";

/**
 * Search Console's Tracked pages: each week's clicks to the tracked pages ticked, five to start. From Google Analytics
 * (8 December 2026, Anthony: "so we can see clicks and we can also see visits and conversions") the visits that started
 * on each page instead, or their conversions, picked from a From menu as Performance's, never a switch.
 */
export function TrackedPages() {
  const t = useTranslations("insights.reports.tracked");
  const tt = useTranslations("insights.reports.table");
  const perf = useTranslations("insights.reports.performance");
  const { body, spans, host } = useReport();
  const off = useNotConnectedWords();
  const tracked = body.trackedPages;
  const [from, setFrom] = useState<TrackedFrom>("searchConsole");
  const [counting, setCounting] = useState<TrackedCount>("visits");
  const [ticked, setTicked] = useState<string[]>(tracked.lines.slice(0, 5).map((_, at) => `t${at}`));
  const isAnalytics = from === "analytics";
  // Google Analytics' weeks end on the report's last day, Search Console's on Google's newest.
  const to = isAnalytics ? body.dates.to : body.dates.searchConsoleTo ?? body.dates.to;
  const measure = isAnalytics ? counting : "clicks";
  const valuesOf = (line: (typeof tracked.lines)[number]) => (measure === "clicks" ? line.clicks : line[measure] ?? []);
  const data = weekRows(tracked.weeks, to).map((week, at) => ({ ...week, ...Object.fromEntries(tracked.lines.map((line, index) => [`t${index}`, valuesOf(line)[at] ?? null])) }));
  const held = tracked.lines.some((line) => valuesOf(line).some((value) => value !== null));
  const series = tracked.lines
    .map((line, at) => ({ key: `t${at}`, name: shortAddress(line.page, host), colour: SITE_SERIES_COLOURS[at % SITE_SERIES_COLOURS.length] }))
    .filter((line) => ticked.includes(line.key));
  const updatesOf = useReportUpdates();
  const drawnLines = tracked.lines.filter((_, at) => ticked.includes(`t${at}`));
  const title = measure === "clicks" ? t("chartTitle") : measure === "visits" ? t("chartTitleVisits") : t("chartTitleConversions");
  const hint = measure === "clicks" ? t("chartHint") : measure === "visits" ? t("chartHintVisits") : t("chartHintConversions");
  const emptyText = isAnalytics ? (body.connected.analytics ? t("analyticsNotKept") : off.analytics) : tracked.lines.length > 0 ? tt("weeksNotKept") : undefined;
  const spec: ListSpec<RowOf<"trackedPages">> = {
    table: "tracked-pages", noun: "pages", title: t("tableTitle"), search: t("search"),
    rowKey: (row) => row.page,
    name: { words: tt("page"), hover: t("pageHover"), text: (row) => pageAddress(row.page, host), page: true },
    columns: [
      numberColumn("clicks", tt("clicks"), tt("clicksHover", { span: spans.scSpan }), (row) => row.clicks),
      numberColumn("before", tt("before"), tt("clicksHover", { span: spans.scBefore }), (row) => row.before),
      upOrDownColumn(tt("upOrDown"), tt("clicksChangeHover", { before: spans.scBefore }), (row) => row.clicks, (row) => row.before),
      numberColumn("shown", <ImpsHeading hover={tt("shownHover", { span: spans.scSpan })} />, tt("shownHover", { span: spans.scSpan }), (row) => row.shown),
    ],
  };
  return (
    <Part id="tracked-pages" title={t("title")} line={t("line")}>
      {body.connected.searchConsole ? (
        <>
          <FigureRow columns={2}>
            <Figure label={t("pages")} value={formatNumber(tracked.pages)} detail={<span className="text-secondary">{t("pagesDetail")}</span>} href="#tracked-pages-details" />
            <Figure label={t("clicks")} value={formatNumber(tracked.clicks.now)} detail={<ThanBefore figure={tracked.clicks} before={spans.scBefore} />} href="#tracked-pages-details" />
          </FigureRow>
          <ReportChartCard
            part="tracked-pages"
            updates={updatesOf({ of: isAnalytics ? "landingPages" : "searchPages", lines: drawnLines.map((line) => line.page) }, drawnLines.map((line, at) => reportCount(line.page, drawnLines.length === 1 ? inSentence(measure === "clicks" ? t("clicks") : t(measure)) : shortAddress(line.page, host), `${at}:${measure}`)))}
            title={title}
            hint={hint}
            enoughData={held}
            {...(emptyText ? { emptyText } : {})}
            controls={tracked.lines.length > 0 ? (
              <ExplorerToolbar controls={[
                { kind: "select", key: "from", label: perf("from"), value: from, options: [{ value: "analytics", label: perf("analytics") }, { value: "searchConsole", label: perf("searchConsole") }], onChange: (next) => setFrom(next as TrackedFrom) },
                ...(isAnalytics ? [{ kind: "select" as const, key: "count", label: t("count"), value: counting, options: [{ value: "visits", label: t("visits") }, { value: "conversions", label: t("conversions") }], onChange: (next: string) => setCounting(next as TrackedCount) }] : []),
                {
                  kind: "ticks", key: "pages", label: tt("show"), everyWord: t("allPages", { count: tracked.lines.length }),
                  choices: tracked.lines.map((line, at) => ({ key: `t${at}`, label: pageAddress(line.page, host) })), ticked, onChange: setTicked,
                },
              ]}
              />
            ) : undefined}
          >
            <SiteLineChart keyless height={280} sharedScale keepEmptyRows data={data} series={series} />
          </ReportChartCard>
          <Details id="tracked-pages" part="trackedPages" spec={spec} />
        </>
      ) : <NotConnected words={off.searchConsole} />}
    </Part>
  );
}

// ── How people read your pages ───────────────────────────────────────────────────────────────────────────────────────

/** Each Classification's colour, in the order the pages show them, as Clarity's Overview colours them. */
const KIND_COLOURS = [CHART_SERIES_ORANGE, CHART_SERIES_VIOLET, CHART_SERIES_TEAL, CHART_SERIES_BLUE, CHART_SERIES_AMBER, CHART_SERIES_ROSE];
const percent = (value: number | null) => (value === null ? "–" : `${Math.round(value)}%`);

/**
 * How people read your pages, from Microsoft Clarity, as its Overview draws it (Anthony's screenshot is the spec): three
 * boxes with their small bars (lines until 18 December 2026), then the busiest pages' shapes, with no colour key as their hover names each page.
 */
export function HowPeopleRead() {
  const t = useTranslations("insights.reports.reading");
  const tt = useTranslations("insights.reports.table");
  const tc = useTranslations("clarity.common");
  const shapes = useTranslations("clarity.overview.shapes");
  const { body, spans, host } = useReport();
  const off = useNotConnectedWords();
  const read = body.reading;
  const spec: ListSpec<RowOf<"readPages">> = {
    table: "how-people-read", noun: "pages", title: t("tableTitle"), search: t("search"),
    rowKey: (row) => row.page,
    // Clarity saves a path already: the address leaves it as it is.
    name: { words: tt("page"), hover: tt("pageHover"), text: (row) => pageAddress(row.page, host), page: true },
    columns: [
      numberColumn("visits", tc("visits"), t("visitsHover", { span: spans.span }), (row) => row.visits),
      numberColumn("scroll", t("scrolled"), t("scrolledHover"), (row) => row.scroll, (value) => percent(value)),
      numberColumn("before", tt("before"), t("beforeHover", { before: spans.before }), (row) => row.before, (value) => percent(value)),
      upOrDownColumn(tt("upOrDown"), t("changeHover", { before: spans.before }), (row) => row.scroll, (row) => row.before),
    ],
  };
  if (!read || !body.connected.clarity) {
    return <Part id="how-people-read" title={t("title")} line={t("line")}><NotConnected words={off.clarity} /></Part>;
  }
  const days = read.byDay.map((day) => formatShortDay(day.day));
  const kinds = [...new Set(read.busiest.map((page) => page.kind ?? ""))];
  const colourOf = (kind: string | null) => KIND_COLOURS[kinds.indexOf(kind ?? "") % KIND_COLOURS.length];
  return (
    <Part id="how-people-read" title={t("title")} line={t("line")}>
      <FigureRow columns={3}>
        <Figure
          label={tc("visits")}
          value={formatNumber(read.visits.now)}
          detail={<ThanBefore figure={read.visits} before={spans.before} />}
          href="#how-people-read-details"
          foot={<DayBars values={read.byDay.map((day) => day.visits)} colour={CHART_SERIES_ORANGE} label={tc("visits")} hover={{ days, figure: formatNumber, name: tc("visits") }} />}
        />
        <Figure
          label={tc("readShort")} about={tc("read")}
          value={read.scroll.now === null ? <NoFigure /> : `${read.scroll.now.toFixed(1)}%`}
          detail={<ThanBefore figure={read.scroll} before={spans.before} points />}
          href="#how-people-read-details"
          foot={<DayBars values={read.byDay.map((day) => day.scroll ?? 0)} colour={CHART_SERIES_VIOLET} label={tc("read")} hover={{ days, figure: (value) => percent(value), name: tc("read") }} />}
        />
        <Figure
          label={tc("brokeShort")} about={tc("broke")}
          value={formatNumber(read.broke.now)}
          detail={<ThanBefore figure={read.broke} before={spans.before} fewerIsBetter />}
          foot={<DayBars values={read.byDay.map((day) => day.broke)} colour={CHART_SERIES_ROSE} label={tc("broke")} hover={{ days, figure: formatNumber, name: tc("broke") }} />}
        />
      </FigureRow>
      <ReportChartCard part="how-people-read" title={shapes("title")} hint={shapes("hint")} enoughData={read.busiest.length > 0} emptyText={shapes("empty")}>
        <ScrollPages
          pages={read.busiest.map((page) => ({
            key: page.page,
            label: page.page,
            visits: page.visits,
            scroll: page.scroll,
            colour: colourOf(page.kind),
            readout: [
              { value: percent(page.scroll), label: tc("read") },
              { value: formatNumber(page.visits), label: tc("visits") },
              { value: percent(read.scroll.now), label: tc("wholeWebsite") },
            ],
          }))}
          average={read.scroll.now}
          visitsWord={(count) => shapes("visits", { count, figure: formatNumber(count) })}
          averageWord={shapes("average", { average: Math.round(read.scroll.now ?? 0) })}
        />
      </ReportChartCard>
      <Details id="how-people-read" part="readPages" spec={spec} />
    </Part>
  );
}
