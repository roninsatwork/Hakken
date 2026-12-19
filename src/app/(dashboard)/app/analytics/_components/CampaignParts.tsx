"use client";

import { analyticsLine, inSentence, partOf, useAnalyticsUpdates } from "./analyticsUpdates";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import {
  EYE_CAMPAIGNS, MAP_CAMPAIGNS, answerHasRates, campaignDayFigure, campaignFigures, campaignMapForEye, campaignMapRows, campaignNamesFrom,
  campaignsByDayForEye, whatPeopleDidForEye, type CampaignCount, type CampaignShow,
} from "@/convex/utils/sees/eyeData/googleAnalyticsCampaigns";
import { CHART_COMPARATOR_GREY, CHART_SERIES_ORANGE } from "@/src/ui/components/charts/chartPalette";
import { ConversionsMap, type ConversionsMapColumn, type ConversionsMapRow, type ConversionsMapWords } from "@/src/ui/components/screens/ConversionsMap";
import { DaysChart, type DaysLine } from "@/src/ui/components/screens/DaysChart";
import { ExplorerToolbar } from "@/src/ui/components/screens/ChartExplorer";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { MapCard } from "@/src/ui/components/screens/MapCard";
import { PageMap, arrowMove, type PageMapBox } from "@/src/ui/components/screens/PageMap";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { useSeesPart } from "@/src/ui/components/screens/hakkenSeesStore";
import { formatNumber, toCsv } from "../../sites/_components/siteFormat";
import { useSiteParam, useTickFilter } from "../../sites/_components/useSiteParam";
import { BeforeLine } from "./AnalyticsFigures";
import { formatPercent } from "./analyticsFormat";
import { shiftDays } from "./stepScale";
import { useIsShop } from "./useIsShop";
import { useAnalyticsArgs, useAnalyticsHref, useAnalyticsSiteId, useAnalyticsStatus, useFromHere, useStep } from "./useAnalytics";
import { useThingDone } from "./useEventName";
import { spansOfList, useSpanInWords, useSpanWords } from "./VisitsCharts";

/**
 * What Campaigns reads and says (docs/plans/active/campaigns-new-page-plan-2026-11-05.md; board "The new page so far"). Every chart
 * on the page is a shared part (`DaysChart`, `MapCard` with `PageMap`, `ConversionsMap`), as Anthony asked: "I only want reusable
 * shared components". What's here is the reading, the words and the figures each part is handed.
 */

/** The map's rule, shared with a chat app's question (`eyeData/googleAnalyticsCampaigns.ts`), kept here for the screen's tests. */
export { boxedCampaigns } from "@/convex/utils/sees/eyeData/googleAnalyticsCampaigns";

const pct = (share: number) => `${(share * 100).toFixed(1)}%`;

/** A campaign and where its link was, in the reader's words: the table's, the map's, the squares' and the eye's. */
export function useCampaignNames() {
  const t = useTranslations("googleAnalytics.campaigns");
  return useMemo(() => campaignNamesFrom(t as unknown as Parameters<typeof campaignNamesFrom>[0]), [t]);
}

/** A campaign's own page, by its key, which comes back to the screen it was opened from (18 December 2026). */
export function useCampaignHref(): (key: string) => string {
  const hrefFor = useAnalyticsHref(useAnalyticsSiteId());
  const from = useFromHere();
  return (key) => hrefFor("campaigns/campaign", { key, from });
}

/** The places ticked, or undefined for everywhere: the boxes, charts, table and download all follow them. */
export type CameFromChoice = { cameFrom: string[] | undefined };

/** Kept in the address. The places themselves come with the list, so the menu reads the same address beside them (`CameFromSelect`). */
export function useCameFromChoice(): CameFromChoice {
  return { cameFrom: useTickFilter<string>("cameFrom", []).picked };
}

/** The menu on the table's search row. A place that's no longer in these dates still says what it is. */
export function CameFromSelect({ choices }: { choices: ReadonlyArray<{ cameFrom: string }> | null | undefined }) {
  const t = useTranslations("googleAnalytics.campaigns");
  const { place } = useCampaignNames();
  const places = choices?.map((one) => one.cameFrom) ?? [];
  const filter = useTickFilter<string>("cameFrom", places);
  return <TickSelect align="end" label={t("cameFromLabel")} everyWord={t("everywhere")} choices={filter.all.map((one) => ({ key: one, label: place(one) }))} ticked={filter.ticked} onChange={filter.set} changed={false} />;
}

/**
 * The whole list's read, however the table is paged or whichever list it's showing: the boxes and the eye read it. A device's list
 * the next collection builds is every device's meanwhile, as the table does. And the whole website's own figures to set it beside.
 */
export function useCampaigns(choice: CameFromChoice) {
  const args = useAnalyticsArgs();
  const status = useAnalyticsStatus();
  const ready = Boolean(status?.connection?.newestDay);
  const ask = { ...args, list: "campaign" as const, sort: "visits" as const, direction: "desc" as const, page: 1, rows: EYE_CAMPAIGNS, ...(choice.cameFrom ? { cameFrom: choice.cameFrom } : {}) };
  const read = useQuery(api.googleAnalyticsReads.analyticsListPage, ready ? ask : "skip");
  const everyDevice = useQuery(api.googleAnalyticsReads.analyticsListPage, read?.live ? { ...ask, device: "" } : "skip");
  const every = read?.live ? everyDevice : read;
  const overview = useQuery(api.googleAnalyticsReads.analyticsOverview, ready ? args : "skip");
  // A website that sells, by the one rule. Any other website's page speaks of events.
  const sells = useIsShop();
  return { every, overview, sells };
}

type Campaigns = ReturnType<typeof useCampaigns>;

/** The key of a word: a website that doesn't sell says Events where a shop says Conversions. */
function said(key: string, sells: boolean): string {
  return key === "conversions" && !sells ? "events" : key;
}

/** Four boxes, each set against the dates before: what campaigns brought, and their share of the whole website. */
export function CampaignBoxes({ campaigns }: { campaigns: Campaigns }) {
  const t = useTranslations("googleAnalytics.campaigns.boxes");
  const { every, overview, sells } = campaigns;
  const dates = spansOfList(every);
  const spans = useSpanWords(...dates);
  const inWords = useSpanInWords(...dates);
  const totals = every?.campaignTotals;
  const now = overview?.now;
  if (!totals || !now) return null;
  const before = overview?.before ?? null;
  const share = (part: number, whole: number) => (whole > 0 ? pct(part / whole) : "–");
  const was = (part: number | null, whole: number | null | undefined) => (part !== null && whole ? <span className="text-secondary">{t("was", { figure: pct(part / whole), before: inWords.before })}</span> : undefined);
  // None then and none now is a true thing to say, not nothing to compare with.
  const against = (figure: number, was: number | null) => (figure === 0 && was === 0 ? <span className="text-[12px] text-muted">{t("noneEither", { before: inWords.before })}</span> : <BeforeLine now={figure} before={was} named={spans.before} />);
  const [done, doneBefore, siteDone, siteDoneBefore] = sells
    ? [totals.bought, totals.boughtBefore, now.purchases, before?.purchases]
    : [totals.conversions, totals.conversionsBefore, now.conversions, before?.conversions];
  return (
    <FigureRow columns={4}>
      <Figure label={t("visitsShort")} about={t("visits")} value={formatNumber(totals.visits)} detail={against(totals.visits, totals.visitsBefore)} />
      <Figure label={t("shareShort")} about={t("share")} value={share(totals.visits, now.visits)} detail={was(totals.visitsBefore, before?.visits)} />
      <Figure label={t(sells ? "boughtShort" : "eventsShort")} about={t(sells ? "bought" : "events")} value={formatNumber(done)} detail={against(done, doneBefore)} />
      <Figure label={t(sells ? "boughtShareShort" : "eventsShareShort")} about={t(sells ? "boughtShare" : "eventsShare")} value={share(done, siteDone)} detail={was(doneBefore, siteDoneBefore)} />
    </FigureRow>
  );
}

type Show = CampaignShow;
const SHOWS: readonly Show[] = ["visits", "bought", "conversions", "left"];
type DayPoint = { day: string; lastDay?: string; visits: number; engaged: number; conversions: number; bought: number };
const figureOf = campaignDayFigure;

/**
 * Visits from campaigns each day, against the same days of the dates before where those are held day by day (weeks and months, as on
 * Visits and Funnel), with Up or down under it: in weeks on a daily chart, as a day against the day before says little.
 */
export function CampaignDaysCard({ choice, campaign, sells, dates }: {
  choice?: CameFromChoice;
  /** One campaign by its key, for its own page (18 December 2026): only its visits, and the titles say so. */
  campaign?: string;
  sells: boolean;
  /** The list's dates and the dates it's set against (`spansOfList`). */
  dates: ReturnType<typeof spansOfList>;
}) {
  const t = useTranslations("googleAnalytics.campaigns.daily");
  const to = useTranslations("googleAnalytics.campaignPage");
  const tm = useTranslations("googleAnalytics.campaigns.map");
  const args = useAnalyticsArgs();
  const status = useAnalyticsStatus();
  const [step] = useStep();
  const [chosen, setShow] = useSiteParam<Show>("show", "visits", SHOWS);
  const show: Show = chosen === "bought" && !sells ? "visits" : chosen;
  const [against, setAgainst] = useState<"before" | "none">("before");
  const chart = useQuery(api.googleAnalyticsChartReads.analyticsCampaignChart, status?.connection?.newestDay ? { ...args, ...(choice?.cameFrom ? { cameFrom: choice.cameFrom } : {}), ...(campaign !== undefined ? { campaign } : {}) } : "skip");
  const spans = useSpanWords(...dates);
  const inWords = useSpanInWords(...dates);
  const updatesOf = useAnalyticsUpdates();
  const before = chart?.before ?? null;
  const drawn = Boolean(before?.drawn) && (before?.points.length ?? 0) > 0;
  const comparing = against === "before" && drawn;
  // Built by the same function a chat app's question builds it with (chatAppEyes/googleAnalytics.ts).
  const seen = useMemo(() => campaignsByDayForEye(chart), [chart]);
  useSeesPart(campaign !== undefined ? "campaignByDay" : "campaignsByDay", seen);
  const valued = (points: readonly DayPoint[], which: Show) => points.map((point) => ({ day: point.day, ...(point.lastDay ? { lastDay: point.lastDay } : {}), value: figureOf(point, which) }));
  const last = chart?.points[chart.points.length - 1]?.day ?? "";
  // A day September didn't have, like 31 October's, has no figure rather than none. October's 31st has no day in November to sit on.
  const lines: DaysLine[] = [
    { key: "now", name: spans.now, colour: CHART_SERIES_ORANGE, points: valued(chart?.points ?? [], show) },
    ...(comparing && before ? [{
      key: "before", name: spans.beforeTitle, colour: CHART_COMPARATOR_GREY, dashed: true, gaps: true,
      points: valued(before.points, show).map((point) => ({ ...point, day: shiftDays(point.day, before.shift) })).filter((point) => point.day <= last),
    }] : []),
  ];
  return (
    <DaysChart
      title={campaign !== undefined && show !== "left" ? to(`daily.${said(show, sells) as "visits"}.${step}`) : t(`title.${said(show, sells)}.${step}`)}
      hint={comparing ? t("hintAgainst", { now: spans.now, before: inWords.before }) : t("hint", { now: spans.now })}
      exportName={campaign !== undefined ? "google-analytics-campaign-each-day" : "google-analytics-campaigns-each-day"}
      updates={updatesOf({
        lines: { of: "campaigns", ...(choice?.cameFrom ? { cameFrom: choice.cameFrom } : {}), ...(campaign !== undefined ? { campaign } : {}) },
        drawn: [analyticsLine({
          key: show, noun: inSentence(t(`show.${said(show, sells)}`)),
          count: (parts) => figureOf({ day: "", visits: partOf(0, "visits")(parts), engaged: partOf(0, "engaged")(parts), conversions: partOf(0, "conversions")(parts), bought: partOf(0, "bought")(parts) }, show),
        })],
      })}
      csvDay={t("csvDay")}
      host={status?.host ?? ""}
      step={step}
      waiting={chart === undefined ? undefined : chart.live ? t("collecting") : null}
      controls={[
        { kind: "select", key: "show", label: t("showLabel"), value: show, options: SHOWS.filter((one) => one !== "bought" || sells).map((one) => ({ value: one, label: t(`show.${said(one, sells)}`) })), onChange: (next) => setShow(next as Show) },
        ...(drawn ? [{
          kind: "select" as const, key: "against", label: t("compareWith"), value: against,
          options: [{ value: "before", label: spans.beforeTitle }, { value: "none", label: t("nothing") }],
          onChange: (next: string) => setAgainst(next as "before" | "none"),
        }] : []),
      ]}
      lines={lines}
      figure={t(`show.${said(show, sells)}`)}
      anything={(rows) => rows.some((row) => Number(row.now) > 0)}
      // Visits with nothing bought are still visits, so only the visits chart may say nobody came.
      empty={show !== "visits" ? tm("empty") : campaign !== undefined ? to("none") : t("empty")}
      height={240}
    />
  );
}

type Count = CampaignCount;
const COUNTS: readonly Count[] = ["visits", "bought", "conversions"];

/**
 * All your campaigns (Anthony, 2026-11-05: "let keep this control on our new page design"): each a box, the bigger the more it had,
 * orange if it went up and grey if it went down. A campaign with next to nothing is left out, and the line under the map says so.
 * Pressing a box opens the campaign's own page (18 December 2026).
 */
export function CampaignMapCard({ choice, campaigns }: { choice: CameFromChoice; campaigns: Campaigns }) {
  const t = useTranslations("googleAnalytics.campaigns.map");
  const args = useAnalyticsArgs();
  const status = useAnalyticsStatus();
  const { sells, every } = campaigns;
  const { name, place } = useCampaignNames();
  const [chosen, setCount] = useSiteParam<Count>("count", "visits", COUNTS);
  const router = useRouter();
  const campaignHref = useCampaignHref();
  const openCampaign = (key: string) => router.push(campaignHref(key));
  const count: Count = chosen === "bought" && !sells ? "visits" : chosen;
  const inWords = useSpanInWords(...spansOfList(every));
  const ready = Boolean(status?.connection?.newestDay);
  const ask = { ...args, list: "campaign" as const, sort: count, direction: "desc" as const, page: 1, rows: MAP_CAMPAIGNS, ...(choice.cameFrom ? { cameFrom: choice.cameFrom } : {}) };
  const read = useQuery(api.googleAnalyticsReads.analyticsListPage, ready ? ask : "skip");
  const everyDevice = useQuery(api.googleAnalyticsReads.analyticsListPage, read?.live ? { ...ask, device: "" } : "skip");
  const list = read?.live ? everyDevice : read;
  const rows = useMemo(() => campaignMapRows(list, count), [list, count]);
  const boxes: PageMapBox[] = rows.map((row) => {
    const shown = campaignFigures(row, count);
    const others = COUNTS.filter((one) => one !== count && (one !== "bought" || sells));
    return {
      id: row.key,
      name: name(row),
      size: shown.now,
      now: shown.now,
      before: shown.before,
      figure: t(`figure.${said(count, sells)}`, { count: shown.now }),
      readout: [
        { value: formatNumber(shown.now), label: t(`in.${said(count, sells)}`, { when: inWords.now }) },
        ...(shown.before !== null ? [
          { value: formatNumber(shown.before), label: t(`in.${said(count, sells)}`, { when: inWords.before }) },
          { value: arrowMove(shown.now, shown.before) ?? t("same"), label: t("upOrDown") },
        ] : []),
        ...others.map((one) => ({ value: formatNumber(campaignFigures(row, one).now), label: t(`measure.${said(one, sells)}`) })),
        { value: row.bounceRate === null ? "–" : formatPercent(row.bounceRate), label: t("left") },
      ],
    };
  });
  const seen = useMemo(() => campaignMapForEye(list, count, rows, { name, place }), [list, count, rows, name, place]);
  useSeesPart("campaignMap", seen);
  const left = (list?.total ?? 0) - rows.length;
  const allRead = (list?.total ?? 0) <= (list?.rows.length ?? 0);
  const most = Math.max(0, ...(list?.rows ?? []).filter((row) => !rows.includes(row)).map((row) => row.visits));
  const under = left <= 0 ? null : count === "visits" && allRead ? t("leftOutVisits", { count: left, most }) : t("leftOut", { count: left });
  return (
    <MapCard
      title={t("title")}
      hint={`${t(`hint.${said(count, sells)}`)} ${t("colourHint", { before: inWords.before })}`}
      exportName="google-analytics-campaign-map"
      csv={() => toCsv(
        [t("csv.campaign"), t("csv.cameFrom"), t("csv.visits"), t("csv.visitsBefore"), ...(sells ? [t("csv.bought"), t("csv.boughtBefore")] : []), t(`csv.${said("conversions", sells)}`), t(`csv.${said("conversions", sells)}Before`)],
        rows.map((row) => [name(row), place(row.cameFrom ?? "notKnown"), row.visits, row.visitsBefore ?? null, ...(sells ? [row.purchases, row.purchasesBefore ?? null] : []), row.conversions, row.conversionsBefore]),
      )}
      host={status?.host ?? ""}
      controls={[{ kind: "select", key: "count", label: t("count"), value: count, options: COUNTS.filter((one) => one !== "bought" || sells).map((one) => ({ value: one, label: t(`measure.${said(one, sells)}`) })), onChange: (next) => setCount(next as Count) }]}
      loading={list === undefined}
      message={boxes.length === 0 ? t("empty") : null}
      under={under ? <p className="text-[12px] text-muted">{under}</p> : null}
    >
      <PageMap boxes={boxes} height={380} onOpen={openCampaign} />
    </MapCard>
  );
}

type SquareCount = "times" | "per100" | "rate";
const SQUARE_COUNTS: readonly SquareCount[] = ["times", "per100", "rate"];

const per100 = (times: number, visits: number) => (visits > 0 ? (100 * times) / visits : 0);
const rateWords = (rate: number) => (rate >= 10 ? formatNumber(Math.round(rate)) : rate.toFixed(1));

/**
 * What people did after they arrived (Anthony, 2026-11-05: "lets keep this chart on our new design"): the busiest campaigns down the
 * side and the website's most counted things across, the same part as on Conversions. Count chooses what each square leads with: the
 * times it happened, those for every 100 visits, or the conversion rate (Anthony, 2026-11-05: "we need conversion rate % too"), the
 * share of a campaign's visits that did it at least once, so it can't pass 100%. It's brighter the more it has against the other campaigns.
 */
export function CampaignSquaresCard({ choice }: { choice: CameFromChoice }) {
  const t = useTranslations("googleAnalytics.campaigns.squares");
  const shop = useIsShop();
  const args = useAnalyticsArgs();
  const status = useAnalyticsStatus();
  const thing = useThingDone();
  const { name, short } = useCampaignNames();
  const campaignHref = useCampaignHref();
  const [chosen, setCount] = useSiteParam<SquareCount>("squares", "times", SQUARE_COUNTS);
  const answer = useQuery(api.googleAnalyticsCampaignReads.analyticsCampaignActions, status?.connection?.newestDay ? { ...args, ...(choice.cameFrom ? { cameFrom: choice.cameFrom } : {}) } : "skip");
  const events = useMemo(() => answer?.events ?? [], [answer?.events]);
  // Saved lists from before both units were kept hold only the times, so there's no rate to offer.
  const hasRates = answerHasRates(answer);
  const count: SquareCount = chosen === "rate" && !hasRates ? "times" : chosen;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `thing` is new each draw; the answer decides.
  const seen = useMemo(() => whatPeopleDidForEye(answer, thing, name), [answer, name]);
  useSeesPart("whatPeopleDid", seen);
  const visitsOf = new Map((answer?.rows ?? []).map((row) => [row.key, row.visits]));
  const didOf = new Map((answer?.rows ?? []).map((row) => [row.key, row.visitsDid]));
  const conversionRate = (key: string, at: number) => per100(didOf.get(key)?.[at] ?? 0, visitsOf.get(key) ?? 0);
  const shadeOf = (row: { key: string; visits: number; times: number[] }, at: number) => (count === "rate" ? conversionRate(row.key, at) : per100(row.times[at] ?? 0, row.visits));
  const tops = events.map((_, at) => Math.max(0, ...(answer?.rows ?? []).map((row) => shadeOf(row, at))));
  const columns: ConversionsMapColumn[] = events.map((event) => ({ key: event, name: thing(event), visits: 0, visitsBefore: null }));
  const rows: ConversionsMapRow[] = (answer?.rows ?? []).map((row) => ({
    eventName: row.key,
    name: short(row),
    counted: true,
    cells: row.times.map((times) => ({ visits: times, times, visitsBefore: null, timesBefore: null })),
  }));
  const fullNames = new Map((answer?.rows ?? []).map((row) => [row.key, name(row)]));
  const words: ConversionsMapWords = {
    rowTotal: (row) => t("rowTotal", { visits: formatNumber(visitsOf.get(row.eventName) ?? 0), count: visitsOf.get(row.eventName) ?? 0 }),
    hover: (row, column, _, cell) => {
      const at = columns.indexOf(column);
      const did = didOf.get(row.eventName)?.[at];
      return `${t("hover", { campaign: fullNames.get(row.eventName) ?? row.name, thing: column.name, times: formatNumber(cell.times), count: cell.times, rate: rateWords(per100(cell.times, visitsOf.get(row.eventName) ?? 0)) })}${hasRates ? ` ${t("hoverVisits", { did: formatNumber(did ?? 0), visits: formatNumber(visitsOf.get(row.eventName) ?? 0), count: visitsOf.get(row.eventName) ?? 0, rate: pct(conversionRate(row.eventName, at) / 100) })}` : ""}`;
    },
    hoverBefore: () => "",
    figures: t(count === "rate" ? "keyRate" : "key"),
    shades: t(count === "rate" ? "shadesRate" : "shades"),
    empty: t("nobody"),
  };
  return (
    <ConversionsMap
      title={t("title")}
      hint={t("hint", { count: rows.length })}
      controls={<ExplorerToolbar controls={[{ kind: "select", key: "squares", label: t("count"), value: count, options: SQUARE_COUNTS.filter((one) => one !== "rate" || hasRates).map((one) => ({ value: one, label: t(`counts.${one === "rate" && !shop ? "rateEvents" : one}`) })), onChange: (next) => setCount(next as SquareCount) }]} />}
      columns={columns}
      rows={rows}
      rowHref={(row) => campaignHref(row.eventName)}
      count="events"
      compare={false}
      words={words}
      newWord=""
      squareOf={(row, _, cell, at) => {
        const rate = per100(cell.times, visitsOf.get(row.eventName) ?? 0);
        const did = didOf.get(row.eventName)?.[at] ?? 0;
        const shade = count === "rate" ? conversionRate(row.eventName, at) : rate;
        const square = count === "rate"
          ? { text: pct(conversionRate(row.eventName, at) / 100), note: t("visitsNote", { visits: formatNumber(did), count: did }) }
          : count === "per100"
            ? { text: rateWords(rate), note: t("timesNote", { times: formatNumber(cell.times), count: cell.times }) }
            : { text: formatNumber(cell.times), note: t("per100", { rate: rateWords(rate) }) };
        // The ramp's brightest for the campaign that does it most for its visits, column by column.
        return { ...square, share: tops[at] > 0 ? (shade / tops[at]) * 0.9 : 0 };
      }}
      pickWord={t("pick")}
      exportName="google-analytics-campaign-squares"
      csv={() => toCsv(
        [t("csvCampaign"), t("csvVisits"), ...columns.flatMap((column) => [t("csvTimes", { thing: column.name }), ...(hasRates ? [t("csvVisitsDid", { thing: column.name })] : [])])],
        (answer?.rows ?? []).map((row) => [name(row), row.visits, ...events.flatMap((_, at) => [row.times[at] ?? 0, ...(hasRates ? [row.visitsDid[at] ?? 0] : [])])]),
      )}
      caption={status?.host}
      emptyText={answer === undefined ? undefined : t("none")}
    />
  );
}
