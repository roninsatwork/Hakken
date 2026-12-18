"use client";

import { useMemo, useState } from "react";
import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { Globe, Search as SearchIcon } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { ChangeLine } from "@/src/ui/components/screens/Change";
import { CompactList } from "@/src/ui/components/screens/CompactList";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { Button } from "@/src/ui/components/screens/Button";
import { SettingsCard } from "@/src/ui/components/screens/SettingsCard";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { CUT_COLUMN, ExternalUrlCell, IntentLabel, PageLinkCell, PositionCell, RecordLinkCell, useFeatureLabel } from "../../../_components/SiteCells";
import { DayBars } from "@/src/ui/components/screens/DayBars";
import { NoFigure } from "@/src/ui/components/screens/NoFigure";
import { CHART_SERIES_BLUE } from "@/src/ui/components/charts/chartPalette";
import { SiteChartCard } from "../../../_components/SiteChartCard";
import { SITE_SERIES_COLOURS, SiteLineChart, rivalColour, type SiteSeries } from "@/src/ui/components/charts/SiteCharts";
import { useSiteRange } from "../../../_components/SiteDateRange";
import { SiteFacts, type SiteFact } from "../../../_components/SiteRecordParts";
import { datedRow, overTheDates } from "../../../_components/datedRows";
import { formatDay, formatDayInWords, formatMonthInWords, formatNumber, formatVisits, toCsv } from "../../../_components/siteFormat";
import { useRecordBack, useRecordKey, useSiteRecordHref } from "../../../_components/siteRecordLinks";
import { useSitePager } from "../../../_components/useSitePagedTable";
import { useSiteSortedList, type SiteSortColumns } from "../../../_components/useSiteSort";
import { useSite, useSiteId } from "../../../_components/useSite";
import { SiteSees } from "../../../_components/SiteSees";
import { searchSees } from "@/convex/utils/sees/eyeData/visibilityKeywords";
import { isPartHeld } from "../../../_components/SiteCoverage";
import { heldIcon } from "../../../_components/siteGroups";
import { MarkedHost } from "../../../_components/SiteMark";
import { pagePath } from "@/convex/utils/siteShapes";
import { pageAddress } from "@/convex/utils/urlParts";
import { useEngineLabel } from "@/src/ui/components/seo/engineLabel";
import { SearchAnswers } from "./SearchAnswers";
import { LoadingBlock } from "@/src/ui/components/screens/LoadingBlock";

/**
 * A search's last year of monthly searches as the kit's small bars (`DayBars`, a line until 18 December 2026), at a fact's size: drawn by hand here, thinner
 * and in another blue, until 2 December 2026 (Anthony: "replace them"). Nothing for fewer than two months.
 *
 * Pointing at a bar shows that month's searches, as every chart does (Anthony, 6 December 2026: "every chart needs a
 * hover"). Google gives the months oldest first and the line keeps no dates, so a month is named by how far it sits
 * before the newest, never by a calendar month it can't be sure of.
 */
function TrendLine({ trend, label }: { trend: readonly number[]; label: string }) {
  const t = useTranslations("sites.keywordRecord.about");
  if (trend.length < 2) return <NoFigure />;
  const months = trend.map((_, at) => (at === trend.length - 1 ? t("trendNewest") : t("trendBefore", { count: trend.length - 1 - at })));
  return (
    <span className="block w-16">
      <DayBars values={trend} colour={CHART_SERIES_BLUE} height={18} label={label} hover={{ days: months, figure: formatNumber, name: t("trendSearches") }} />
    </span>
  );
}

/** Results shown before "Show all": Google's first page. */
const PAGE_ONE = 10;

type Point = { day: string; lastDay: string; position: number | null };
/** A website on this search: this one, or a tracked website. */
type Standing = {
  siteId: Id<"companyWebsites"> | null;
  host: string;
  owned: boolean;
  /** Its position at its newest check in the dates chosen, and that check's day. */
  position: number | null;
  day: string | null;
  page: string | null;
  /** The day its page and visits were read, its own newest check: the "only known" hover names it. */
  pageDay: string | null;
  /** Visits a month the search brings it, as Content gap's Traffic (Seven tables made lean, 17 December 2026). */
  traffic: number | null;
  checked: boolean;
};

/**
 * The tracked websites' columns that sort (docs/plans/active/sites-table-sorting-plan.md): the website A to Z, the
 * position top first, the order it opens on, and the page A to Z. A website with no position comes last either way.
 */
const STANDING_COLUMNS: SiteSortColumns<Standing, "website" | "position" | "traffic" | "page"> = {
  website: { value: (row) => row.host, first: "asc" },
  position: { value: (row) => row.position, first: "asc" },
  traffic: { value: (row) => row.traffic, first: "desc" },
  page: { value: (row) => row.page, first: "asc" },
};
const hostOf = (row: Standing) => row.host;

/** The last day of a month, from any day in it. */
const lastOfMonth = (day: string) => new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)), 0)).toISOString().slice(0, 10);

/**
 * One search's own screen (Organic search › Keywords › a keyword), in the look Anthony picked on 27 November 2026 (Way 3
 * of the canvas "A keyword's page, new look"; docs/plans/active/visibility-keyword-page-way-3-plan-2026-11-27.md, binding):
 * the search's header, three boxes, Position over time with this website and its tracked websites on one scale, the
 * tracked websites as a lean table, then what's known about the search. Every figure from a check follows the dates menu
 * ("the screen needs to reflect the time period in scope"). Figures known only at the newest check say so on other dates.
 *
 * Gone from the page before it: the page that ranks, whose link counts the saved links can't back up, and where else the
 * website shows on Google ("remove this panel"). Kept: the eye, a search the AI answers ran, a search tracked or checked
 * once, and Google's own results page for a tracked search, each stacked full width.
 *
 * No guessed money (Anthony, 2026-11-03, on every guessed money figure: "Yes, all of it"): neither what a click costs
 * advertisers nor what the ranking page's visits would be worth as ads. Both stay in what is stored.
 *
 * Opened from any list of keywords, never as a modal (Anthony, 2026-09-24: "These are all new screens with a back
 * button"), and Back returns to that list as it was left.
 */
export default function SiteKeywordPage() {
  const t = useTranslations("sites.keywordRecord");
  const tChange = useTranslations("ui.change");
  const tv = useTranslations("sites.aiSearched.pageVerdict");
  const engineLabel = useEngineLabel();
  const tr = useTranslations("sites.record");
  const siteId = useSiteId();
  const site = useSite();
  // A list held in part cannot say a search does not rank: only that it is not among those held (§4.F).
  const partHeld = isPartHeld(site?.coverage);
  const range = useSiteRange();
  const back = useRecordBack("keyword");
  const recordHref = useSiteRecordHref(siteId);
  const featureLabel = useFeatureLabel();
  const asked = useRecordKey("keyword");
  const [allResults, setAllResults] = useState(false);
  // The tracked websites left off the chart: every one is drawn to start.
  const [hidden, setHidden] = useState<readonly string[]>([]);

  const record = useQuery(api.siteRecords.keywordRecord, asked ? { siteId, keyword: asked } : "skip");
  // The search as a fan-out query: what the Fan-out queries table left to this page.
  const fromAi = useQuery(api.siteAngles.keywordAngle, asked ? { siteId, keyword: asked } : "skip");
  // Where this website and each tracked website stood at every check in the dates chosen, in one read.
  const lines = useQuery(
    api.siteGoogle.searchPositionsAcross,
    record ? { siteIds: [siteId, ...record.rivals.map((rival) => rival.siteId)], keyword: record.keyword, from: range.from, to: range.to, step: range.step } : "skip",
  );
  const ownLine = lines?.find((line) => line.siteId === siteId);
  // This website's line, in the shape the eye reads it.
  const positions = useMemo(
    () => (record && lines ? (ownLine ? [{ keyword: record.keyword, points: ownLine.points, weeklyBefore: ownLine.weeklyBefore }] : []) : undefined),
    [record, lines, ownLine],
  );

  // The search's figures for the eye, and so for Ask Hakken: yours and each tracked website's position at the newest
  // check in the dates chosen, every line on the chart, never a cost or a worth. Named as the page names them.
  const tn = useTranslations("sites.seesNames");
  const sees = useMemo(
    () => searchSees(
      record, positions, fromAi, site?.host ?? "",
      { rivals: tn("trackedTypical"), rivalsAbove: tn("trackedAbove"), rivalsMissing: tn("trackedMissing") },
      lines ? { lines, dates: { from: range.from, to: range.to } } : undefined,
    ),
    [record, positions, fromAi, site?.host, tn, lines, range.from, range.to],
  );

  // The dates chosen, said as Mentions' chart says them: "in October", else "from 28 May to 27 November".
  const wholeMonth = range.from.endsWith("-01") && range.to === lastOfMonth(range.from);
  const when = wholeMonth
    ? t("when.inMonth", { month: formatMonthInWords(range.from.slice(0, 7)) })
    : t("when.fromTo", { from: formatDayInWords(range.from), to: formatDayInWords(range.to) });

  const rank = record?.rank ?? null;
  // What the search is: this site's own figures, or a competitor's for a search it does not rank for.
  const search = record?.search ?? null;
  // This website's checks in the dates chosen, oldest first, each on the day it was checked.
  const checks = (ownLine?.points ?? []).filter((point): point is Point & { position: number } => point.position !== null);
  const firstCheck = checks[0] ?? null;
  const newestCheck = checks.at(-1) ?? null;
  // A search this company tracks, or gave its one first check as a fan-out
  // query, was checked on Google itself: where that check found the site
  // stands in for a search the site's keyword list does not hold.
  const checkedOnce = record?.checkedOnce ?? null;
  const rankedNow = rank && rank.status !== "LOST" ? rank.position : null;
  const checkNow = record?.tracked?.lastCheckedDay ? record.tracked.lastPosition : checkedOnce?.position ?? null;
  // Ranking at all, at its newest check of any date: what the header and the empty lines say.
  const ranking = (rankedNow ?? checkNow) !== null;
  // Google's results page for a tracked search, where this website's row and page come from.
  const checkedResult = rankedNow === null && checkNow !== null ? record?.serp?.results.find((row) => row.isYou && row.url) ?? null : null;
  const checkedPage = checkedResult?.url ? pagePath(checkedResult.url) : null;
  // The newest day the record's own figures (visits, pages) were read: they are known for that check only.
  const newestDay = rank?.day ?? record?.tracked?.lastCheckedDay ?? checkedOnce?.day ?? null;
  const onlyNewestOn = (day: string | null) => (day ? t("figures.onlyNewest", { day: formatDayInWords(day) }) : null);
  // Visits are in the keyword list only, so a search outside it says what the figure is, never a day it isn't known on.
  const visitsOnlyNewest = rank ? onlyNewestOn(rank.day) : null;

  const positionDetail = (() => {
    if (!newestCheck) return <span className="text-muted">{t("figures.notChecked", { when })}</span>;
    if (newestCheck.lastDay === rank?.day && rank.status === "NEW" && checks.length === 1) return <span className="text-muted">{t("figures.newAtCheck")}</span>;
    if (!firstCheck || firstCheck.lastDay === newestCheck.lastDay) return <span className="text-muted">{t("figures.checkedOnce", { day: formatDayInWords(newestCheck.lastDay) })}</span>;
    const moved = firstCheck.position - newestCheck.position;
    // Under the number, only the move; the check it's set against goes in the box's (i) (docs/design-system/components/Figure).
    const against = t("figures.againstCheck", { day: formatDayInWords(firstCheck.lastDay) });
    if (moved === 0) return <ChangeLine by={0} against={against}>{tChange("noChange")}</ChangeLine>;
    return (
      <ChangeLine by={moved} against={against}>
        {tChange(moved > 0 ? "better" : "worse", { change: formatNumber(Math.abs(moved)), count: Math.abs(moved) })}
      </ChangeLine>
    );
  })();
  const positionValue = newestCheck
    ? newestCheck.position
    : !ranking ? t(partHeld ? "figures.notInHeld" : "figures.notRanking") : "–";
  // Visits are read with the keyword list: known for its newest check alone.
  const visitsKnown = Boolean(rank && newestCheck && newestCheck.lastDay === rank.day);

  // Google Ads' figures for a search the keyword list does not measure: a fan-out query's (`searchVolumes.ts`).
  const bought = record?.bought ?? null;
  const boughtLow = bought && bought.trend.length > 0 ? Math.min(...bought.trend) : null;
  const boughtHigh = bought && bought.trend.length > 0 ? Math.max(...bought.trend) : null;
  const trendLow = search && search.trend.length > 0 ? Math.min(...search.trend) : null;
  const trendHigh = search && search.trend.length > 0 ? Math.max(...search.trend) : null;
  // Each of Google's parts its own label, in Google's own names, never one long line of commas.
  const featureLabels = (features: readonly string[]) => (features.length === 0 ? "–" : (
    <span className="flex flex-wrap justify-end gap-x-3 gap-y-1">{features.map((feature) => <TagLabel key={feature}>{featureLabel(feature)}</TagLabel>)}</span>
  ));
  // The checks in the dates chosen: each day, or how many and the newest when there are more than a few.
  const checkDays = checks.length === 0 ? t("about.notChecked")
    : checks.length <= 3 ? andList(checks.map((check) => formatDayInWords(check.lastDay)), t("about.and"))
    : t("about.manyChecks", { count: checks.length, day: formatDayInWords(checks.at(-1)!.lastDay) });
  const aboutFacts: SiteFact[] = search
    ? [
      { key: "difficulty", label: t("about.difficulty"), value: search.difficulty === null ? "–" : t("about.outOf100", { value: search.difficulty }) },
      {
        key: "competition",
        label: t("about.competition"),
        value: search.competitionLevel && t.has(`about.competitionLevels.${search.competitionLevel}`) ? t(`about.competitionLevels.${search.competitionLevel}`) : "–",
      },
      {
        key: "searchIntent",
        label: t("about.searchIntent"),
        value: search.searchIntent ? (t.has(`about.searchIntents.${search.searchIntent}`) ? t(`about.searchIntents.${search.searchIntent}`) : search.searchIntent) : "–",
      },
      // "Pages Google found for it" came off on 27 November 2026: Google gives the count alone, so its pages can't be listed.
      { key: "features", label: t("about.features"), value: featureLabels(search.serpFeatures) },
      {
        key: "trend",
        label: t("about.trend"),
        value: trendLow === null || trendHigh === null ? "–" : (
          <span className="inline-flex items-center gap-3">
            <TrendLine trend={search.trend} label={`${t("about.trend")}: ${search.trend.join(", ")}`} />
            <span className="text-secondary">{t("about.trendRange", { low: formatNumber(trendLow), high: formatNumber(trendHigh) })}</span>
          </span>
        ),
      },
      ...(rank ? [{ key: "firstSeen", label: t("about.firstSeen"), value: formatDayInWords(rank.firstSeenDay) }] : []),
      { key: "checks", label: t("about.checks"), value: checkDays },
    ]
    : record?.serp || bought
      // Not in the keyword list: what the results page itself showed, and
      // Google Ads' figures where they were bought (`searchVolumes.ts`).
      ? [
        ...(record?.serp ? [{ key: "features", label: t("about.features"), value: featureLabels(record.serp.features) }] : []),
        {
          key: "volume",
          label: t("figures.volume"),
          value: !bought
            ? <span className="text-muted">{t("about.notInList")}</span>
            : bought.volume === null ? <span className="text-muted">{t("about.tooFew")}</span> : formatNumber(bought.volume),
        },
        ...(bought ? [
          {
            key: "competition",
            label: t("about.competition"),
            value: bought.competition && t.has(`about.competitionLevels.${bought.competition}`) ? t(`about.competitionLevels.${bought.competition}`) : "–",
          },
          ...(boughtLow !== null && boughtHigh !== null ? [{
            key: "trend",
            label: t("about.trend"),
            value: (
              <span className="inline-flex items-center gap-3">
                <TrendLine trend={bought.trend} label={`${t("about.trend")}: ${bought.trend.join(", ")}`} />
                <span className="text-secondary">{t("about.trendRange", { low: formatNumber(boughtLow), high: formatNumber(boughtHigh) })}</span>
              </span>
            ),
          }] : []),
          { key: "from", label: t("about.volumeFrom"), value: <span className="text-muted">{t("about.googleAds", { day: formatDay(bought.day) })}</span> },
        ] : []),
      ]
      : [];

  // Each website on this search at its newest check in the dates chosen, best placed first. A website with no check in
  // its own list in the dates keeps the record's position when the record's day falls in them (a tracked search's
  // Google check). Pages are known for the newest check alone.
  const lineOf = (id: Id<"companyWebsites">) => (lines?.find((line) => line.siteId === id)?.points ?? [])
    .filter((point) => point.position !== null);
  const inDates = (day: string | null) => day !== null && day >= range.from && day <= range.to;
  const standings: Standing[] | undefined = record && lines
    ? [
      {
        siteId: null,
        host: site?.host ?? "",
        owned: site?.relationship === "OWNED",
        position: newestCheck?.position ?? null,
        day: newestCheck?.lastDay ?? null,
        page: newestCheck && newestCheck.lastDay === newestDay ? (rank && rank.status !== "LOST" && rank.page !== "" ? rank.page : checkedPage) : null,
        pageDay: newestDay,
        traffic: newestCheck && newestCheck.lastDay === newestDay && rank && rank.status !== "LOST" ? rank.traffic : null,
        checked: false,
      },
      ...record.rivals.map((rival) => {
        const newest = lineOf(rival.siteId).at(-1) ?? null;
        const fromRecord = !newest && inDates(rival.day) ? { position: rival.position, day: rival.day } : null;
        const at = newest ? { position: newest.position, day: newest.lastDay } : fromRecord;
        return {
          siteId: rival.siteId,
          host: rival.host,
          owned: rival.relationship === "OWNED",
          position: at?.position ?? null,
          day: at?.day ?? null,
          page: at && at.day === rival.day ? rival.page : null,
          pageDay: rival.day,
          traffic: at && at.day === rival.day ? rival.traffic : null,
          checked: rival.checked,
        };
      }),
    ]
    : undefined;
  const standingDays = [...new Set((standings ?? []).map((row) => row.day).filter((day): day is string => day !== null))];
  const tableDescription = standingDays.length === 0 ? t("rivals.notChecked", { when })
    : standingDays.length > 1 ? t("rivals.eachNewest")
    : checks.length === 1 ? t("rivals.onlyCheck", { day: formatDayInWords(standingDays[0]) })
    : t("rivals.newestCheck", { day: formatDayInWords(standingDays[0]) });

  // The chart: this website's line in orange, each tracked website's in a rival's colour beside it, every line solid and
  // all on one scale (a dashed line is an earlier period everywhere in the app; Anthony, 2 December 2026).
  const trackedDrawn = (record?.rivals ?? []).filter((rival) => lineOf(rival.siteId).length > 0);
  const shownTracked = trackedDrawn.filter((rival) => !hidden.includes(rival.host));
  const keyOf = (id: string) => `p_${id}`;
  const series: SiteSeries[] = [
    { key: keyOf(siteId), name: t("rivals.thisWebsiteNamed", { host: site?.host ?? "" }), colour: SITE_SERIES_COLOURS[0] },
    ...shownTracked.map((rival) => ({
      key: keyOf(rival.siteId),
      name: rival.host,
      colour: rivalColour(trackedDrawn.indexOf(rival)),
    })),
  ];
  const chartRows = (() => {
    const byStep = new Map<string, { day: string; lastDay: string; values: Record<string, number | null> }>();
    for (const line of lines ?? []) {
      if (line.siteId !== siteId && !shownTracked.some((rival) => rival.siteId === line.siteId)) continue;
      for (const point of line.points) {
        const row = byStep.get(point.day) ?? { day: point.day, lastDay: point.lastDay, values: {} };
        row.values[keyOf(line.siteId)] = point.position;
        if (point.lastDay > row.lastDay) row.lastDay = point.lastDay;
        byStep.set(point.day, row);
      }
    }
    // Every step of the dates chosen on the axis, a step with no check left empty.
    return overTheDates([...byStep.values()].sort((left, right) => left.day.localeCompare(right.day)).map((row) => datedRow(row, row.values)), range.from, range.to, range.step);
  })();
  const trackedMenu = trackedDrawn.length > 0 ? (
    <TickSelect
      align="end"
      label={t("trackedWebsites")}
      everyWord=""
      choices={trackedDrawn.map((rival) => ({ key: rival.host, label: rival.host }))}
      ticked={trackedDrawn.map((rival) => rival.host).filter((host) => !hidden.includes(host))}
      onChange={(next) => setHidden(trackedDrawn.map((rival) => rival.host).filter((host) => !next.includes(host)))}
      changed={false}
    />
  ) : undefined;

  const trackedFacts: SiteFact[] = record?.tracked
    ? [
      { key: "position", label: t("tracked.position"), value: <PositionCell position={record.tracked.lastPosition} /> },
      { key: "best", label: t("tracked.best"), value: record.tracked.bestPosition ?? "–" },
      { key: "first", label: t("tracked.firstChecked"), value: formatDay(record.tracked.firstCheckedDay) },
      { key: "last", label: t("tracked.lastChecked"), value: formatDay(record.tracked.lastCheckedDay) },
    ]
    : [];

  // Whether any answer that ran this search named the site: said plainly, as a tag.
  const mentionedValue = (answers: Array<{ stance: string }>) => {
    const named = answers.filter((answer) => answer.stance !== "NOT_NAMED").length;
    return named > 0
      ? <StatusLabel tone="success">{t("fromAi.mentionedYes", { named, count: answers.length })}</StatusLabel>
      : <StatusLabel tone="warning">{t("fromAi.mentionedNo", { count: answers.length })}</StatusLabel>;
  };

  const fromAiPage = (() => {
    if (!fromAi?.page) return <span className="text-muted">{tv("unjudged")}</span>;
    if (fromAi.page.verdict === "ANSWERED" && fromAi.page.page) {
      // By its address since 16 December 2026, as every screen names a page. The grid lets the facts cut it, not grow.
      return <span className="grid grid-cols-[minmax(0,1fr)]"><PageLinkCell href={recordHref({ kind: "page", page: fromAi.page.page })} page={fromAi.page.page} /></span>;
    }
    if (fromAi.page.verdict === "NONE") return <StatusLabel tone="warning">{tv("NONE")}</StatusLabel>;
    return <span className="text-muted">{tv(fromAi.page.verdict === "OFF_TOPIC" ? "OFF_TOPIC" : "UNSURE")}</span>;
  })();
  const fromAiFacts: SiteFact[] = fromAi
    ? [
      { key: "asked", label: t("fromAi.asked"), value: fromAi.questions.map((question) => `“${question}”`).join(", ") },
      // A search the company added itself (clients-make-their-own-changes-plan-2026-12-05.md): no assistant ran it, so it
      // says so in place of who searched it, and has no times.
      { key: "engines", label: t("fromAi.searchedBy"), value: fromAi.own ? t("fromAi.addedByYou") : fromAi.engines.map(engineLabel).join(", ") },
      ...(fromAi.own ? [] : [{ key: "times", label: t("fromAi.timesSeen"), value: t("fromAi.timesSeenValue", { count: fromAi.timesSeen, day: formatDay(fromAi.lastSeenDay) }) }]),
      ...(fromAi.otherWordings.length > 0
        ? [{ key: "wordings", label: t("fromAi.otherWordings"), value: fromAi.otherWordings.map((wording) => `“${wording}”`).join(", ") }]
        : []),
      { key: "intent", label: t("fromAi.intent"), value: <IntentLabel intent={fromAi.intent} /> },
      ...(site?.relationship === "TRACKED" ? [] : [{ key: "page", label: t("fromAi.page"), value: fromAiPage }]),
      ...(fromAi.answers.length > 0 ? [{ key: "mentioned", label: t("fromAi.mentioned", { host: site?.host ?? "" }), value: mentionedValue(fromAi.answers) }] : []),
    ]
    : [];

  const checkedOnceFacts: SiteFact[] = checkedOnce
    ? [
      { key: "position", label: t("checkedOnce.position"), value: <PositionCell position={checkedOnce.position} /> },
      { key: "checked", label: t("checkedOnce.checked"), value: formatDay(checkedOnce.day) },
      { key: "again", label: t("checkedOnce.again"), value: <span className="text-muted">{t("checkedOnce.onlyIfTracked")}</span> },
    ]
    : [];

  const { rows: sortedStandings, tableSort: standingsSort } = useSiteSortedList(standings, STANDING_COLUMNS, { opening: "position", name: hostOf });
  const standingsPager = useSitePager(sortedStandings);
  const router = useRouter();
  // A tracked website never collected yet says so, rather than that it doesn't rank (Anthony, 6 December 2026).
  const notSeen = (row: Standing) => (row.siteId === null
    ? t(partHeld ? "figures.notInHeld" : "figures.notRanking")
    : site?.rivalsNotChecked.includes(row.host) ? t("about.notChecked")
    : row.checked ? t("rivals.notOnPage", { count: record?.serp?.results.length ?? 0 })
    : row.owned ? t("figures.notInHeld") : t("rivals.notRanking"));

  if (!asked) {
    return <DetailHeader back={back} icon={<SearchIcon className="h-5 w-5 text-brand" />} title={t("missingTitle")} description={t("missingBody")} />;
  }

  return (
    <div className="flex flex-col gap-9">
      <DetailHeader
        back={back}
        icon={<SearchIcon className="h-5 w-5 text-brand" />}
        title={record?.keyword ?? asked}
        // One sentence about this search (Anthony chose header "B", 2026-09-29): what the page shows, or why it is
        // empty for a search checked once or not ranking.
        description={record === undefined ? undefined
          : checkedOnce ? t("checkedOnceNotice", { day: formatDay(checkedOnce.day) })
          : !ranking ? t(partHeld ? "notInHeld" : "notRanking")
          : t("description")}
        pills={search || fromAi || record?.tracked || checkedOnce ? (
          <>
            {record?.tracked ? <StatusLabel size="md" tone="info">{t("trackedPill")}</StatusLabel> : null}
            {checkedOnce ? <StatusLabel size="md" tone="info">{t("checkedOncePill")}</StatusLabel> : null}
            {/* What the searcher wants: the keyword list's judgement, or the AI answers' for a search only they ran. */}
            {search || fromAi ? <IntentLabel size="md" intent={search ? search.intent : fromAi?.intent ?? null} /> : null}
          </>
        ) : undefined}
      />
      <SiteSees screen="keywordRecord" seen={record?.seen} data={sees} />

      {/* Until every website's checks are in, the figures, chart and table would read as "not checked". */}
      {record === undefined || (record !== null && lines === undefined) ? (
        <LoadingBlock className="h-40" label={tr("loading")} />
      ) : (
        <>
          <FigureRow columns={3}>
            <Figure label={t("figures.position")} value={positionValue} detail={positionDetail} />
            <Figure label={t("figures.volumeShort")} about={t("figures.volume")} value={formatNumber(search?.volume ?? bought?.volume)} detail={<span className="text-muted">{t("figures.volumeDetail")}</span>} />
            <Figure
              label={t("figures.traffic")}
              value={visitsKnown ? formatNumber(rank?.traffic) : "–"}
              detail={<span className="text-muted">{visitsKnown || !visitsOnlyNewest ? t("figures.trafficDetail") : visitsOnlyNewest}</span>}
            />
          </FigureRow>

          {fromAi ? (
            <SettingsCard title={t("fromAi.title")}>
              <SiteFacts facts={fromAiFacts} empty="–" />
            </SettingsCard>
          ) : null}
          {fromAi && fromAi.answers.length > 0 ? <SearchAnswers answers={fromAi.answers} names={fromAi.names} host={site?.host ?? ""} /> : null}

          <SiteChartCard
            title={t("chartTitle")}
            hint={t(trackedDrawn.length > 0 ? "chartHintTracked" : "chartHint", { when })}
            weeklyBefore={ownLine?.weeklyBefore ?? null}
            tracked
            controls={trackedMenu}
            exportName={`${site?.host ?? "site"}-${record.keyword.replace(/[^a-z0-9]+/gi, "-")}-positions-${range.from}-to-${range.to}`}
            csv={() => toCsv(["day", ...series.map((line) => line.name)], chartRows.map((row) => [String(row.day), ...series.map((line) => ((row as Record<string, unknown>)[line.key] as number | null | undefined) ?? "")]))}
            enoughData={chartRows.length > 0}
          >
            <SiteLineChart reversed sharedScale={series.length > 1} data={chartRows} series={series} />
          </SiteChartCard>

          <DataTable
            cardHeader={<TableBar footer={standingsPager.footer} noun="websites" title={t("rivals.title")} description={tableDescription} />}
            rows={record.rivals.length === 0 ? [] : standingsPager.pageRows}
            rowKey={(row) => row.siteId ?? "this"}
            rowClassName={(row) => (row.siteId === null ? "bg-brand/5" : "")}
            // A tracked website's row opens its own page for this search; this website's row is this page.
            onRowClick={(row) => { if (row.siteId) router.push(recordHref({ kind: "keyword", keyword: record.keyword }, row.siteId)); }}
            rowClickable={(row) => row.siteId !== null}
            sort={standingsSort}
            footer={standingsPager.footer}
            empty={{ icon: <Globe className="h-8 w-8 text-muted/30" />, label: t("rivals.none") }}
            columns={[
              {
                key: "website",
                header: t("rivals.website"),
                sortable: true,
                className: CUT_COLUMN.first,
                cell: (row) => (
                  <MarkedHost host={row.host} iconUrl={heldIcon(site?.holds, { siteId: row.siteId ?? site?.siteId })} owned={row.owned}>
                    {row.siteId === null
                      // One line, cut with "…" and whole on hover, as the other rows' names are.
                      ? <span className="block truncate text-[13px] text-foreground" title={t("rivals.thisWebsiteNamed", { host: row.host })}>{row.host} <span className="text-muted">· {t("rivals.thisWebsite")}</span></span>
                      : <RecordLinkCell cut href={recordHref({ kind: "keyword", keyword: record.keyword }, row.siteId)}>{row.host}</RecordLinkCell>}
                  </MarkedHost>
                ),
              },
              {
                key: "position",
                header: <span title={t("rivals.positionHover")}>{t("rivals.position")}</span>,
                align: "right",
                sortable: true,
                className: "w-px whitespace-nowrap",
                cell: (row) => (row.position === null
                  ? <span className="text-[12px] text-muted" title={notSeen(row)}>–</span>
                  : <span className="font-mono text-[12px] text-foreground">{row.position}</span>),
              },
              {
                key: "traffic",
                header: <span title={t("rivals.trafficHover")}>{t("rivals.traffic")}</span>,
                align: "right",
                sortable: true,
                className: "w-px whitespace-nowrap",
                cell: (row) => (row.traffic === null
                  ? <span className="text-[12px] text-muted">–</span>
                  : <span className="font-mono text-[12px] text-foreground">{formatVisits(row.traffic)}</span>),
              },
              {
                key: "page",
                header: t("rivals.page"),
                sortable: true,
                className: "w-[280px] max-w-[280px]",
                cell: (row) => (row.page
                  // Its path, as the website is named in its own column, opening the page's own screen on that website.
                  ? <PageLinkCell href={recordHref({ kind: "page", page: row.page }, row.siteId ?? undefined)} page={row.page} />
                  : <span className="text-[12px] text-muted" title={row.position !== null ? onlyNewestOn(row.pageDay) ?? undefined : undefined}>–</span>),
              },
            ]}
          />

          <SettingsCard title={t("about.title")}>
            <SiteFacts facts={aboutFacts} empty={ranking ? t("about.notInList") : t(partHeld ? "notInHeld" : "notRanking")} />
          </SettingsCard>

          {record.tracked ? (
            <SettingsCard title={t("tracked.title")}>
              {!record.tracked.isActive ? <p className="text-[12px] text-muted">{t("tracked.paused")}</p> : null}
              <SiteFacts facts={trackedFacts} empty="–" />
            </SettingsCard>
          ) : null}

          {checkedOnce ? (
            <SettingsCard title={t("checkedOnce.title")}>
              <SiteFacts facts={checkedOnceFacts} empty="–" />
            </SettingsCard>
          ) : null}

          {record.serp && (record.serp.questions.length > 0 || record.serp.related.length > 0) ? (
            <SettingsCard title={t("serp.questions")}>
              {record.serp.questions.length > 0 ? (
                <CompactList
                  rows={record.serp.questions}
                  rowKey={(question) => question}
                  empty="–"
                  columns={[{ key: "question", className: "text-[13px] text-foreground", cell: (question) => question }]}
                />
              ) : null}
              {record.serp.related.length > 0 ? (
                // The kit's heading row names the related searches, in place of a heading drawn by hand.
                <CompactList
                  rows={record.serp.related}
                  rowKey={(related) => related}
                  searchText={(related) => related}
                  empty="–"
                  columns={[{
                    key: "related",
                    header: t("serp.related"),
                    className: "text-[13px]",
                    cell: (related) => <RecordLinkCell href={recordHref({ kind: "keyword", keyword: related })} className="text-[13px] text-info">{related}</RecordLinkCell>,
                  }]}
                />
              ) : null}
            </SettingsCard>
          ) : null}

          {record.serp ? (
            <SettingsCard title={t("serp.title")}>
              <p className="text-[12px] text-muted">{t("serp.checked", { day: formatDay(record.serp.day) })}</p>
              <CompactList
                rows={allResults ? record.serp.results : record.serp.results.slice(0, PAGE_ONE)}
                rowKey={(row) => `${row.position}:${row.domain}`}
                empty="–"
                columns={[
                  { key: "position", align: "right", className: "w-10 font-mono text-[12px] text-muted", cell: (row) => row.position },
                  {
                    key: "domain",
                    className: "text-[13px]",
                    cell: (row) => (
                      <span className="flex flex-wrap items-center gap-2">
                        <span className={row.isYou || row.rivalSiteId ? "text-foreground" : "text-secondary"}>{row.domain}</span>
                        {row.isYou ? <StatusLabel tone="success">{t("serp.thisWebsite")}</StatusLabel> : null}
                        {row.rivalSiteId ? <StatusLabel tone="warning">{t("serp.competitor")}</StatusLabel> : null}
                      </span>
                    ),
                  },
                  // Each page by its address since 16 December 2026, as every screen names a page: yours by its path, opening
                  // its own screen; another website's by its website and path. One line, cut; the grid lets the list cut it.
                  {
                    key: "url",
                    className: "text-[12px]",
                    cell: (row) => (row.url
                      ? (
                        <span className="grid grid-cols-[minmax(0,1fr)]">
                          {row.isYou
                            ? <PageLinkCell href={recordHref({ kind: "page", page: pagePath(row.url) })} page={pageAddress(row.url)} />
                            : <ExternalUrlCell url={row.url} label={pageAddress(row.url, "")} cut />}
                        </span>
                      )
                      : null),
                  },
                ]}
              />
              {record.serp.results.length > PAGE_ONE ? (
                <Button variant="ghost" onClick={() => setAllResults((shown) => !shown)} className="self-start px-0 text-[12px] text-info hover:bg-transparent hover:underline">
                  {allResults ? t("serp.showTop") : t("serp.showAll", { count: record.serp.results.length })}
                </Button>
              ) : null}
            </SettingsCard>
          ) : record.serpNotKept ? (
            // Checked before the 90 days Google's full page is kept: where the site stood, from the positions kept.
            <SettingsCard title={t("serp.title")}>
              <p className="text-[12px] text-muted">{t("serp.checked", { day: formatDay(record.serpNotKept.day) })}</p>
              <SiteFacts
                facts={[{ key: "position", label: t("checkedOnce.position"), value: <PositionCell position={record.serpNotKept.position} /> }]}
                empty="–"
              />
              <p className="text-[13px] text-muted">{t("serp.pageNotKept")}</p>
            </SettingsCard>
          ) : null}
        </>
      )}
    </div>
  );
}

/** "5 October, 15 October and 15 November": a short list in a sentence, never a comma before its "and". */
function andList(words: readonly string[], and: string): string {
  return words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} ${and} ${words.at(-1)}`;
}
