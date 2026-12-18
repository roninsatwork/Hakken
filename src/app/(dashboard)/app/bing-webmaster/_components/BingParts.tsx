"use client";

import { useMemo } from "react";
import { useSiteIdOnPage } from "@/src/hooks/useSiteIdOnPage";
import { useTranslations } from "next-intl";
import type { Id } from "@/convex/_generated/dataModel";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { ChangeLine } from "@/src/ui/components/screens/Change";
import { HakkenSees, type HakkenSeesStep } from "@/src/ui/components/screens/HakkenSees";
import { bingEyeNamesFrom, type BingEyeNames } from "@/convex/utils/sees/eyeData/bing";
import { formatDay, formatNumber, formatShortDay } from "../../sites/_components/siteFormat";
import { formatPosition, formatRate } from "../../search-console/_components/searchConsoleFormat";
import { useBingDates } from "./useBing";
import { LoadingBlock } from "@/src/ui/components/screens/LoadingBlock";

/**
 * The parts every Bing Webmaster page shares (bing-webmaster-plan.md §5, §6):
 * What Hakken sees, written from the page's own figures, and the four
 * figures, each beside Google's for the same days (BW10).
 */

/** A share of a whole, as the screens write it: "5.3%". */
export function formatShare(value: number | null | undefined): string {
  if (value === null || value === undefined) return "–";
  return `${(value * 100).toLocaleString("en-GB", { maximumFractionDigits: value < 0.1 ? 1 : 0 })}%`;
}

/** A click-through rate to two places, as Bing's own screen writes it: "0.31%". */
export function formatCtr(value: number | null | undefined): string {
  if (value === null || value === undefined) return "–";
  return `${(value * 100).toLocaleString("en-GB", { minimumFractionDigits: value < 0.01 ? 2 : 1, maximumFractionDigits: 2 })}%`;
}

/**
 * What Hakken sees on a Bing page: its sentences, and a step with the link to
 * where it is read. Written from the page's own answer, so it says only what
 * the page shows.
 */
export function BingSees({ says, steps = [], screen, data, links }: {
  says: (string | null | false | undefined)[];
  steps?: HakkenSeesStep[];
  /** The page in the eye's screen list (`bing.<screen>`) and its own figures (sees-every-page-plan-2026-10-31.md). */
  screen?: string;
  data?: unknown;
  /** Where a press's "Do first" steps may send the reader beyond the menu's pages: a keyword's or a page's own screen. */
  links?: ReadonlyArray<{ label: string; href: string }>;
}) {
  const siteId = useSiteIdOnPage() as Id<"companyWebsites"> | undefined;
  const sentences = says.filter((line): line is string => Boolean(line));
  const page = screen && data !== undefined && data !== null
    ? { screen: `bing.${screen}`, ...(siteId ? { siteId } : {}), data, ...(links && links.length > 0 ? { links } : {}) }
    : undefined;
  if (!page && sentences.length === 0) return null;
  return <HakkenSees says={sentences.slice(0, 3)} steps={steps.slice(0, 3)} {...(page ? { page } : {})} />;
}

/**
 * The words the eye's rules name things by, from the section's own translations: Bing and Google as the charts name
 * them, the span before, the period chosen, a week, and the boxes' own labels. Built by the same function a chat app's
 * question builds them with in English (`convex/utils/sees/eyeData/bing.ts`), so the two can't call a thing two names.
 */
export function useBingEyeNames(): BingEyeNames {
  const tc = useTranslations("bingWebmaster.chart");
  const te = useTranslations("bingWebmaster.seen.eye");
  const tv = useTranslations("bingWebmaster.versus");
  const tp = useTranslations("common.periods");
  const { chosen } = useBingDates();
  return useMemo(() => bingEyeNamesFrom({ chart: tc, eye: te, versus: tv, periods: tp }, chosen, { day: formatDay, shortDay: formatShortDay }), [tc, te, tv, tp, chosen]);
}

type Totals = { clicks: number; impressions: number };

/**
 * Clicks, impressions, click-through rate and Bing's share of the website's
 * search clicks, each against Google's for the same days, as drawn (§5,
 * boards 2, 3 and 5). Without Search Console connected, each says so.
 */
export function BingFigures({ bing, google }: { bing: Totals | null; google: Totals | null }) {
  const t = useTranslations("bingWebmaster.figures");
  const tChange = useTranslations("ui.change");
  if (!bing) return <LoadingBlock className="h-24" />;
  const ctr = bing.impressions > 0 ? bing.clicks / bing.impressions : null;
  const googleCtr = google && google.impressions > 0 ? google.clicks / google.impressions : null;
  const points = ctr !== null && googleCtr !== null ? Math.round((ctr - googleCtr) * 10_000) / 100 : null;
  const share = google && bing.clicks + google.clicks > 0 ? bing.clicks / (bing.clicks + google.clicks) : null;
  return (
    <FigureRow>
      <Figure
        label={t("clicks")}
        value={formatNumber(bing.clicks)}
        detail={<span className="text-secondary">{google ? t("google", { value: formatNumber(google.clicks) }) : t("noGoogle")}</span>}
      />
      <Figure
        label={t("impressions")}
        value={formatNumber(bing.impressions)}
        detail={<span className="text-secondary">{google ? t("google", { value: formatNumber(google.impressions) }) : t("noGoogle")}</span>}
      />
      <Figure
        label={t("ctrShort")} about={t("ctr")}
        value={formatCtr(ctr)}
        detail={points !== null && googleCtr !== null ? (
          <ChangeLine by={points} against={t("againstGoogle", { google: formatCtr(googleCtr) })}>
            {tChange(points >= 0 ? "higher" : "lower", { change: Math.abs(points).toLocaleString("en-GB", { maximumFractionDigits: 2 }), count: Math.abs(points) })}
          </ChangeLine>
        ) : <span className="text-secondary">{t("noGoogle")}</span>}
      />
      <Figure
        label={t("shareShort")} about={t("share")}
        value={formatShare(share)}
        detail={<span className="text-secondary">{google ? t("shareOf", { bing: formatNumber(bing.clicks), total: formatNumber(bing.clicks + google.clicks) }) : t("noGoogle")}</span>}
      />
    </FigureRow>
  );
}

/** One keyword's or page's figures on its own screen, each beside Google's for the same 90 days. */
export function BingRecordFigures({ row }: {
  row: { clicks: number; impressions: number; ctr: number | null; position: number | null; googleClicks: number | null; googleImpressions: number | null; googlePosition: number | null } | null;
}) {
  const t = useTranslations("bingWebmaster.figures");
  const tChange = useTranslations("ui.change");
  if (!row) return <LoadingBlock className="h-24" />;
  const googleCtr = row.googleImpressions && row.googleClicks !== null ? row.googleClicks / row.googleImpressions : null;
  const points = row.ctr !== null && googleCtr !== null ? Math.round((row.ctr - googleCtr) * 10_000) / 100 : null;
  const places = row.position !== null && row.googlePosition !== null ? Math.round((row.googlePosition - row.position) * 10) / 10 : null;
  const plain = (value: number | null, format: (value: number) => string) =>
    <span className="text-secondary">{value === null ? t("noGoogle") : t("googlePlain", { value: format(value) })}</span>;
  return (
    <FigureRow>
      <Figure label={t("clicks")} value={formatNumber(row.clicks)} detail={plain(row.googleClicks, formatNumber)} />
      <Figure label={t("impressions")} value={formatNumber(row.impressions)} detail={plain(row.googleImpressions, formatNumber)} />
      <Figure
        label={t("ctrShort")} about={t("ctr")}
        value={formatRate(row.ctr)}
        detail={points !== null && googleCtr !== null ? (
          <ChangeLine by={points} against={t("againstGoogle", { google: formatRate(googleCtr) })}>
            {tChange(points >= 0 ? "higher" : "lower", { change: Math.abs(points).toLocaleString("en-GB", { maximumFractionDigits: 1 }), count: Math.abs(points) })}
          </ChangeLine>
        ) : plain(null, formatNumber)}
      />
      <Figure
        label={t("position")}
        value={formatPosition(row.position)}
        detail={places !== null ? (
          <ChangeLine by={places} against={t("againstGoogle", { google: formatPosition(row.googlePosition) })}>
            {tChange(places >= 0 ? "better" : "worse", { change: Math.abs(places).toLocaleString("en-GB"), count: Math.abs(places) })}
          </ChangeLine>
        ) : plain(null, formatNumber)}
      />
    </FigureRow>
  );
}
