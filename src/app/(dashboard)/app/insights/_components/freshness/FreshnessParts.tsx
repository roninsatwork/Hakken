"use client";

import { useTranslations } from "next-intl";
import type { FunctionReturnType } from "convex/server";
import type { api } from "@/convex/_generated/api";
import { LONG_TAIL_WORDS, OLD_AGES, isOldAge, type Age } from "@/convex/utils/freshness";
import { useSystemSettings } from "@/src/context/SystemSettingsContext";
import { CHART_SERIES_ORANGE, CHART_SERIES_SLATE } from "@/src/ui/components/charts/chartPalette";
import { SiteBarChart } from "@/src/ui/components/charts/SiteCharts";
import { ChartCard } from "@/src/ui/components/screens/ChartCard";
import { ExplorerToolbar } from "@/src/ui/components/screens/ChartExplorer";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { formatNumber, toCsv } from "../../../sites/_components/siteFormat";
import { useSiteParam } from "../../../sites/_components/useSiteParam";
import { ThanBefore } from "../reports/ReportWords";
import { useAgeHref } from "./freshnessHrefs";

export type FreshnessRead = NonNullable<FunctionReturnType<typeof api.insightsFreshness.freshnessFigures>>;
type AgeFigures = FreshnessRead["ages"][number];
type Figures = Omit<AgeFigures, "age">;

/** Some ages' pages and figures added up. */
export function sumOf(ages: readonly AgeFigures[], keep: (age: Age) => boolean): Figures {
  const sums: Figures = { pages: 0, clicks: 0, was: 0, impressions: 0, longTail: 0, longTailWas: 0 };
  for (const one of ages) if (keep(one.age)) for (const figure of Object.keys(sums) as Array<keyof Figures>) sums[figure] += one[figure];
  return sums;
}

/** The ages on offer: every one, an empty one too so a gap is seen; All at once and No date only where there are some. */
export const agesOffered = (read: Pick<FreshnessRead, "ages">): Age[] => read.ages.filter((one) => one.pages > 0 || (one.age !== "bulk" && one.age !== "none")).map((one) => one.age);

/**
 * The four boxes (board Freshness): the pages over a year old, their clicks, their long-tail clicks and the pages changed
 * lately. Each opens the table on the pages behind its number. Google's two go while Search Console is off.
 */
export function FreshnessBoxes({ read, before }: { read: FreshnessRead; before: string }) {
  const t = useTranslations("insights.freshness.boxes");
  const href = useAgeHref();
  const old = sumOf(read.ages, isOldAge);
  const every = sumOf(read.ages, () => true);
  const dated = every.pages - sumOf(read.ages, (age) => age === "none").pages;
  const lately = sumOf(read.ages, (age) => age === "under3").pages;
  const google = read.searchConsole && read.span !== null;
  const opens = (pages: number, ages: readonly Age[], sort: string) => (pages > 0 ? href(ages, sort) : undefined);
  return (
    <FigureRow columns={google ? 4 : 2}>
      <Figure label={t("old")} value={formatNumber(old.pages)} about={t(read.bulkDays > 0 ? "oldAboutBulk" : "oldAbout", { dated })} href={opens(old.pages, OLD_AGES, "changed")} />
      {google ? (
        <>
          <Figure
            label={t("clicks")}
            value={formatNumber(old.clicks)}
            detail={<ThanBefore figure={{ now: old.clicks, before: read.before ? old.was : null }} before={before} none={t("noBefore", { before })} />}
            about={t("clicksAbout", { clicks: every.clicks })}
            href={opens(old.pages, OLD_AGES, "clicks")}
          />
          <Figure
            label={t("longTail")}
            value={read.longTailKept.now ? formatNumber(old.longTail) : "–"}
            detail={read.longTailKept.now ? <ThanBefore figure={{ now: old.longTail, before: read.longTailKept.before ? old.longTailWas : null }} before={before} none={t("noBefore", { before })} /> : undefined}
            about={`${t("longTailAbout", { words: LONG_TAIL_WORDS })}${read.longTailKept.now ? "" : ` ${t("notYet")}`}`}
            href={opens(old.pages, OLD_AGES, "longTail")}
          />
        </>
      ) : null}
      <Figure label={t("lately")} value={formatNumber(lately)} about={t(read.bulkDays > 0 ? "latelyAboutBulk" : "latelyAbout")} href={opens(lately, ["under3"], google ? "clicks" : "changed")} />
    </FigureRow>
  );
}

const MEASURES = ["pages", "clicks", "impressions"] as const;
type Measure = (typeof MEASURES)[number];
const TITLES = { pages: "titlePages", clicks: "titleClicks", impressions: "titleImpressions" } as const;

/**
 * The chart (board Freshness): the pages, their clicks or their impressions by when each last changed, the old in orange.
 * In the kit's own card, never Visibility's (`SiteChartCard`), whose read is refused while Visibility is off.
 */
export function FreshnessChart({ read, host, dates }: { read: FreshnessRead; host: string; /** The dates of Google's figures, for the picture saved of them. */ dates: string }) {
  const t = useTranslations("insights.freshness.chart");
  const tAges = useTranslations("insights.freshness.ages");
  const { platformName } = useSystemSettings();
  const [chosen, setChosen] = useSiteParam<Measure>("show", "pages", MEASURES);
  const google = read.searchConsole && read.span !== null;
  const measure = google ? chosen : "pages";
  const bars = read.ages.filter((one) => agesOffered(read).includes(one.age));
  const bulk = sumOf(read.ages, (age) => age === "bulk").pages;
  return (
    <ChartCard
      title={t(TITLES[measure])}
      hint={bulk > 0 ? t("hintBulk", { pages: bulk, days: read.bulkDays }) : t("hint")}
      exportName={`${host || "site"}-freshness`}
      caption={[host, measure === "pages" ? null : dates, platformName].filter(Boolean).join(" · ")}
      csv={() => toCsv([t("age"), t("pages"), ...(google ? [t("clicks"), t("impressions")] : [])], bars.map((one) => [tAges(one.age), one.pages, ...(google ? [one.clicks, one.impressions] : [])]))}
      enoughData
      controls={google ? (
        <ExplorerToolbar controls={[{ kind: "select", key: "show", label: t("show"), value: measure, options: MEASURES.map((key) => ({ value: key, label: t(key) })), onChange: (next) => setChosen(next as Measure) }]} />
      ) : undefined}
    >
      <SiteBarChart
        data={bars.map((one) => ({ label: tAges(one.age), age: one.age, [measure]: one[measure] }))}
        height={280}
        named
        keyless
        zeros
        series={[{ key: measure, name: t(measure), colour: CHART_SERIES_SLATE }]}
        labels={(value) => formatNumber(value)}
        highlight={{ colour: CHART_SERIES_ORANGE, rows: (row) => isOldAge(row.age as Age) }}
      />
    </ChartCard>
  );
}
