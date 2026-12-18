"use client";

import { useQuery } from "convex/react";
import { useTranslations } from "next-intl";
import { Globe } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { Notice } from "@/src/ui/components/screens/Notice";
import { Select } from "@/src/ui/components/screens/Select";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { SiteChartCard } from "../../../../_components/SiteChartCard";
import { SITE_SERIES_COLOURS, SiteBarChart } from "@/src/ui/components/charts/SiteCharts";
import { formatDay, formatNumber, toCsv } from "../../../../_components/siteFormat";
import { useRecordBack, useRecordKey } from "../../../../_components/siteRecordLinks";
import { useSiteId } from "../../../../_components/useSite";
import { useSiteParam } from "../../../../_components/useSiteParam";
import { SiteSees } from "../../../../_components/SiteSees";
import { organicCompetitorSeen } from "@/convex/utils/sees/eyeData/visibility";
import { LoadingBlock } from "@/src/ui/components/screens/LoadingBlock";

type By = "traffic" | "keywords" | "shared";
const BYS: By[] = ["traffic", "keywords", "shared"];
/** Each Show choice's figure on a row of the market. */
const FIELD = { traffic: "traffic", keywords: "keywords", shared: "sharedKeywords" } as const;
/** How sure the judgment was of what kind of website it is, as the line under the title says it. */
const SURE_KEY = { SURE: "kindSure", FAIRLY_SURE: "kindFairlySure", NOT_SURE: "kindNotSure" } as const;

/**
 * An organic competitor's own page (Competitors › Competitor overview › a website), opened from a row of Competitor
 * overview's table (docs/plans/active/competitor-overview-plan-2026-12-01.md; Anthony, 1 December 2026: "the table is
 * too busy ... it needs a detail page"). A website found ranking for some of the same keywords: its figures beside
 * yours, what kind of website it might be, and where it stands among you and your competitors. Which keywords the two
 * share isn't kept, only how many, so there is no list of them.
 */
export default function SiteOrganicCompetitorPage() {
  const t = useTranslations("sites.organicCompetitor");
  const tm = useTranslations("sites.marketMap");
  const tr = useTranslations("sites.record");
  const tn = useTranslations("sites.seesNames");
  const siteId = useSiteId();
  const back = useRecordBack("organicCompetitor");
  const asked = useRecordKey("organicCompetitor");
  const record = useQuery(api.siteCompetitors.organicCompetitorRecord, asked ? { siteId, host: asked } : "skip");
  const [by, setBy] = useSiteParam<By>("by", "traffic", BYS);
  const tp = useTranslations("sites.menu.pages");
  // Where the eye's "Do first" steps point first. Without them a real press (1 December 2026) sent this website to
  // Content gap, which lists only what the competitors you track rank for. Organic and Suggested competitors came off
  // the same day.
  const base = `/app/sites/${siteId}`;
  const stepLinks = [
    { label: tp("competitorsMap"), href: `${base}/competitors/map` },
    { label: tp("competitorsSideBySide"), href: `${base}/competitors` },
  ];
  const icon = <Globe className="h-6 w-6 text-brand" />;

  if (!asked) return <DetailHeader back={back} icon={icon} title={t("missingTitle")} description={t("missingBody")} />;

  const website = record?.website ?? null;
  const you = record?.beside.find((row) => row.role === "YOU") ?? null;
  const host = website?.host ?? asked;
  // What kind of website it might be, as sure as the judgment was, and the day discovery last found it.
  const about = website
    ? [
      ...(website.kind ? [t(SURE_KEY[website.certainty ?? "NOT_SURE"], { kind: website.kind })] : []),
      ...(website.day ? [t("lastChecked", { day: formatDay(website.day) })] : []),
    ].join(" · ")
    : "";
  const field = FIELD[by];
  const bars = (record?.beside ?? [])
    .filter((row) => row[field] !== null)
    .sort((left, right) => (right[field] ?? 0) - (left[field] ?? 0))
    .map((row) => ({ label: row.host, value: row[field] }));
  const byName = t(`chart.by.${by}`);
  const yours = (value: number | null | undefined) => (value === null || value === undefined ? undefined : <span className="text-muted">{t("figures.yours", { value: formatNumber(value) })}</span>);

  return (
    <div className="flex flex-col gap-9">
      <DetailHeader
        back={back}
        icon={icon}
        title={host}
        description={website ? t("description") : undefined}
        pills={website ? (
          <>
            <StatusLabel tone="neutral">{tm("role.FOUND")}</StatusLabel>
            {about ? <TagLabel>{about}</TagLabel> : null}
          </>
        ) : undefined}
        action={website ? (
          <a href={`https://${website.host}`} target="_blank" rel="noopener noreferrer nofollow" className="text-[13px] text-info hover:underline">
            {t("openSite")} →
          </a>
        ) : undefined}
      />
      <SiteSees
        screen="competitorsWebsite"
        links={stepLinks}
        seen={record?.seen}
        data={organicCompetitorSeen(record, { keywordsInCommon: tn("keywordsInCommon"), moreVisitsBeside: tn("moreVisitsBeside") })}
      />

      {record === undefined ? (
        <LoadingBlock className="h-40" label={tr("loading")} />
      ) : !website ? (
        <Notice>{t("notFound")}</Notice>
      ) : (
        <>
          <FigureRow>
            <Figure label={t("figures.traffic")} value={formatNumber(website.traffic)} detail={yours(you?.traffic)} />
            <Figure label={t("figures.keywordsShort")} about={t("figures.keywords")} value={formatNumber(website.keywords)} detail={yours(you?.keywords)} />
            <Figure label={t("figures.sharedShort")} about={t("figures.shared")} value={formatNumber(website.sharedKeywords)} detail={<span className="text-muted">{t("figures.sharedDetail")}</span>} />
            <Figure
              label={t("figures.position")}
              value={website.averagePosition === null ? "–" : website.averagePosition.toFixed(1)}
              detail={<span className="text-muted">{t("figures.positionDetail", { count: website.sharedKeywords })}</span>}
            />
          </FigureRow>
          <SiteChartCard
            title={t("chart.title")}
            hint={t(`chart.hint.${by}`, { host })}
            exportName={`${host}-against-you`}
            csv={() => toCsv([tm("columns.website"), byName], bars.map((row) => [row.label, row.value]))}
            enoughData={bars.length > 0}
            dated={false}
            controls={
              <div className="flex flex-wrap items-center gap-3">
                <Select chip={{ label: `${t("chart.show")}: ${byName}` }} aria-label={t("chart.show")} value={by} onChange={(next) => setBy(next as By)}>
                  {BYS.map((choice) => <option key={choice} value={choice}>{t(`chart.by.${choice}`)}</option>)}
                </Select>
              </div>
            }
          >
            <SiteBarChart
              data={bars}
              horizontal
              series={[{ key: "value", name: byName, colour: SITE_SERIES_COLOURS[1] }]}
              highlight={{ colour: SITE_SERIES_COLOURS[0], rows: (row) => row.label === host }}
              labels={(value) => formatNumber(value)}
            />
          </SiteChartCard>
        </>
      )}
    </div>
  );
}
