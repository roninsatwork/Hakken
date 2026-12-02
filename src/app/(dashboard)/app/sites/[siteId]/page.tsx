"use client";

import { useMemo, useState } from "react";
import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { LayoutDashboard } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { SITE_SERIES_COLOURS } from "@/src/ui/components/charts/SiteCharts";
import { useSiteRange } from "../_components/SiteDateRange";
import { formatDayInWords } from "../_components/siteFormat";
import { ukDay } from "@/convex/utils/calendarPeriods";
import { useSite, useSiteId } from "../_components/useSite";
import { overviewSees } from "@/convex/utils/sees/site";
import { SiteSees } from "../_components/SiteSees";
import { overviewSeen } from "@/convex/utils/sees/eyeData/visibility";
import { useEngineLabel } from "@/src/ui/components/seo/engineLabel";
import { newestOfEach } from "@/convex/utils/sees/eyeData/visibilityChecks";
import { YearChart, lastTwelveMonths, type YearLines } from "../_components/YearChart";
import { YearBars } from "../_components/YearBars";
import { OverviewPanels, aiNamed } from "./OverviewPanels";
import { OverviewSections } from "./OverviewSections";

type Measure = "estimatedTraffic" | "keywords" | "pages" | "referringDomains" | "backlinks" | "domainRank" | "aiNamed" | "crawledPages";
type Line = NonNullable<ReturnType<typeof useSeries>>[number];
type Point = Line["points"][number];

/**
 * Never what the Google visits would be worth as adverts (`trafficValue`): our data supplier's guess, not money anyone
 * measured (ask-hakken-every-chart-page-plan-2026-11-03.md, decision 4; Anthony, 2026-11-03: "Yes, all of it"). It
 * stays stored; only drawing it went.
 */
const MEASURES: Measure[] = ["estimatedTraffic", "keywords", "pages", "referringDomains", "backlinks", "domainRank", "aiNamed", "crawledPages"];

/**
 * The measures a site can be set beside the websites it tracks on: each counted the same way for every site. Ranking
 * pages are the pages of the searches a list holds, and a tracked website's list holds part of it
 * (sites-data-completeness-plan.md, §8.7); only the website itself is crawled.
 */
const COMPARABLE: Measure[] = ["estimatedTraffic", "keywords", "referringDomains", "backlinks", "domainRank", "aiNamed"];

const BANDS = ["p01_03", "p04_10", "p11_20", "p21_50", "p51_up"] as const;

function useSeries(from: string, to: string, step: "day" | "week" | "month", withRivals: boolean, skip = false) {
  const siteId = useSiteId();
  return useQuery(api.siteCharts.siteSeries, skip ? "skip" : { siteId, from, to, step, withRivals });
}

/**
 * A measure's value at a point. Keywords are the supplier's count of every search the site ranks for, and nothing
 * else: the searches a list holds would put a part of one site beside the whole of another.
 */
function valueOf(point: Point | null | undefined, measure: Measure): number | null {
  if (!point) return null;
  switch (measure) {
    case "keywords":
      return point.rankedKeywordsTotal ?? null;
    case "aiNamed":
      return aiNamed(point)?.named ?? null;
    default:
      return point[measure] ?? null;
  }
}

/** A line's points by month, `2026-11`, as `siteSeries` answers by month. */
function byMonth(line: Line | null | undefined): Map<string, Point> {
  return new Map((line?.points ?? []).map((point) => [point.day.slice(0, 7), point]));
}

/**
 * Overview (docs/plans/active/visibility-overview-way-1-plan-2026-11-28.md, Way 1 drawn and approved on 28 November
 * 2026). Two cards at the top hold the newest check in the dates chosen, beside the check before them, each figure with
 * its last 12 months as a small line. Then two charts of the last 12 months whatever the dates say, as checks come about
 * once a month (Anthony: "a chart that does not respect the time box on the page and shows the last 12 months"): the
 * performance chart, its tick boxes now a Show menu, and the positions as a bar a month. Then the pages, the searches
 * by what they're for, and the websites the company tracks, each from the newest check as before.
 */
export default function SiteOverviewPage() {
  const t = useTranslations("sites.overview");
  const tm = useTranslations("sites.overview.measures");
  const siteId = useSiteId();
  const site = useSite();
  const range = useSiteRange();
  const extras = useQuery(api.siteOverview.overviewExtras, { siteId });
  const today = ukDay();
  const months = useMemo(() => lastTwelveMonths(today), [today]);
  const first = `${months[0]}-01`;
  const [lines, setLines] = useState<YearLines>("you");

  const own = useSeries(range.from, range.to, range.step, false);
  // The check before the dates as its own day, for the AI answers it holds: the point before the dates carries the day
  // summary's figures but not the answers, which Named by AI's change since that check needs.
  const beforeDay = own?.[0]?.before?.day ?? null;
  const beforeCheck = useSeries(beforeDay ?? range.from, beforeDay ?? range.from, "day", false, beforeDay === null);
  const year = useSeries(first, today, "month", false);
  // The tracked websites' months and the two calendar years only once the chart draws them.
  const everyone = useSeries(first, today, "month", true, lines !== "tracked");
  const thisYear = Number(today.slice(0, 4));
  const twoYears = useSeries(`${thisYear - 1}-01-01`, today, "month", false, lines !== "years");

  // What the eye reads (ask-hakken-every-chart-page-plan-2026-11-03.md, section 10): the top's figures at the newest
  // check against the check before the dates, the assistants' answers naming the website, and the website beside the
  // websites it tracks. Never what visits would be worth or what adverts cost (decision 4).
  const te = useTranslations("sites.overview.eye");
  const engineLabel = useEngineLabel();
  const seen = useMemo(() => overviewSeen(own?.[0], extras, engineLabel, { middle: te("middle"), shared: te("shared") }), [own, extras, engineLabel, te]);

  if (own === undefined) {
    return (
      <div className="flex flex-col gap-4" aria-busy="true">
        <div className="h-56 animate-pulse rounded-2xl bg-sidebar/30" />
        <div className="h-56 animate-pulse rounded-2xl bg-sidebar/30" />
        <div className="h-72 animate-pulse rounded-2xl bg-sidebar/30" />
      </div>
    );
  }

  const line = own[0];
  const points = line?.points ?? [];
  const latest = newestOfEach(points);
  const before = line?.before ?? null;
  // The check the top cards show: the newest in the dates with a figure they read.
  const checkDay = [...points].reverse().find((point) => point.estimatedTraffic !== undefined || point.rankedKeywordsTotal !== undefined)?.day ?? null;
  const yearPoints = year?.[0]?.points ?? [];
  const yearByMonth = byMonth(year?.[0]);
  // DataForSEO's bands over everything the site ranks for, where read out; the list's own only for a list that is the
  // whole site.
  const listWhole = site?.coverage?.whole ?? false;
  const trackedByMonth = new Map<string, Map<string, Point>>((everyone ?? []).map((entry) => [entry.websiteId, byMonth(entry)]));
  const twoYearsByMonth = byMonth(twoYears?.[0]);
  const host = site?.host ?? "";

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={<LayoutDashboard className="h-5 w-5 text-brand" />}
        title={t("title")}
        description={checkDay ? t("description", { day: formatDayInWords(checkDay) }) : t("descriptionNone")}
      />
      <SiteSees screen="overview" seen={overviewSees(line)} data={seen} />

      <OverviewPanels latest={latest} before={before} beforeAi={beforeCheck?.[0]?.points.at(-1) ?? null} extras={extras} year={yearPoints} />

      <div id="performance">
        <YearChart
          title={t("performance")}
          exportName={`${host || "site"}-performance`}
          host={host}
          months={months}
          measures={MEASURES.map((measure) => ({ key: measure, name: tm(measure) }))}
          opening={["estimatedTraffic", "keywords"]}
          own={(month, measure) => valueOf(yearByMonth.get(month), measure as Measure)}
          tracked={{
            websites: (everyone ?? []).map((entry) => ({ key: entry.websiteId, name: entry.host, isYou: entry.isYou })),
            measures: COMPARABLE,
            value: (website, month, measure) => valueOf(trackedByMonth.get(website)?.get(month), measure as Measure),
          }}
          years={(month, measure) => valueOf(twoYearsByMonth.get(month), measure as Measure)}
          onLinesChange={setLines}
        />
      </div>

      <YearBars
        title={t("positions")}
        hint={t("yearPositionsHint")}
        exportName={`${host || "site"}-positions`}
        months={months}
        pick={t("positionsPick")}
        parts={BANDS.map((band, index) => ({ key: band, name: t(`bands.${band}`), colour: SITE_SERIES_COLOURS[index] }))}
        value={(month, band) => {
          const point = yearByMonth.get(month);
          const bands = point?.allBands ?? (listWhole ? point?.bands : undefined);
          return bands ? bands[band as (typeof BANDS)[number]] : null;
        }}
      />

      <OverviewSections latest={latest} extras={extras} />
    </div>
  );
}
