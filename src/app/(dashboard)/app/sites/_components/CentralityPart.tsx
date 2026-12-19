"use client";

import type { FunctionReturnType } from "convex/server";
import { useTranslations } from "next-intl";
import type { api } from "@/convex/_generated/api";
import type { QueryRead } from "@/src/hooks/useQueryOrFailed";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { LoadingBlock } from "@/src/ui/components/screens/LoadingBlock";
import { Notice } from "@/src/ui/components/screens/Notice";
import { ReachRings, type ReachDot } from "@/src/ui/components/screens/ReachRings";
import { SectionBar } from "@/src/ui/components/screens/SectionBar";
import { formatDayInWords, formatNumber } from "./siteFormat";

/** What both reads of a page's harmonic centrality answer: Site audit's (`pageReach`) and Insights' (`pageCentrality`). */
export type PageReachRead = NonNullable<FunctionReturnType<typeof api.insightsCentrality.pageCentrality>>;

/** A page's place among the website's pages, as every screen says it: "19th". */
export function usePlaceWords(): (place: number) => string {
  const t = useTranslations("sites.centrality");
  return (place) => t("place", { place });
}

/**
 * How easy a page is to get to from the website's other pages (internal-links-build-plan-2026-12-19.md): four boxes and
 * the rings round it. The same part on Site audit → a page, where the figures are kept, and Insights → Pages → a page.
 * Each screen hands in where its boxes and dots open, so a click on an Insights page stays inside Insights.
 */
export function CentralityPart({ read, page, hrefs }: {
  read: QueryRead<PageReachRead>;
  /** The page's address: "/ai-agency/". */
  page: string;
  hrefs: { links: string; all: string; dot: (page: string) => string };
}) {
  const t = useTranslations("sites.centrality");
  const place = usePlaceWords();
  const ready = read !== undefined && read !== "FAILED" ? read : null;
  const shown = ready?.shown ?? null;
  const own = ready?.page ?? null;
  // With no internal link and none in the menu either, nothing gets there through the menu: a dash, never a count.
  const byMenu = own !== null && (own.noLinks === null || own.noLinks === "MENU");
  const description = shown ? `${t("description")} ${t("readOn", { day: formatDayInWords(shown.day) })}` : t("description");
  const name = own?.page ?? (page || "/");
  // What stands in for the chart when there's none to draw, or beside it when some pages are missing from the count.
  const instead = read === "FAILED" ? t("loadFailed")
    : !ready ? null
      : ready.state !== "READY" ? t(`states.${ready.state}`)
        : !own ? t("notCounted", { page: name })
          : null;
  const missing = shown && shown.leftOut > 0 ? t("leftOut", { total: formatNumber(shown.pages + shown.leftOut), pages: formatNumber(shown.pages) })
    : shown && shown.read < shown.pages ? t("partRead", { read: formatNumber(shown.read), pages: formatNumber(shown.pages) })
      : null;
  const dots = (ready?.near ?? []).flatMap((each): ReachDot[] => (each.clicks >= 1 && each.clicks <= 3 ? [{ key: each.page, name: each.page, ring: each.clicks as 1 | 2 | 3, href: hrefs.dot(each.page), words: each.words }] : []));

  return (
    <div className="flex w-full flex-col gap-4">
      <SectionBar title={t("title")} description={description} />
      {read === undefined ? <LoadingBlock className="h-40" /> : null}
      {instead ? <Notice>{instead}</Notice> : null}
      {own && shown ? (
        <>
          {missing ? <Notice>{missing}</Notice> : null}
          <FigureRow columns={4}>
            <Figure label={t("boxes.centrality")} value={place(own.rank)} about={t("boxes.centralityAbout", { place: own.rank, pages: formatNumber(shown.pages) })} href={hrefs.all} />
            <Figure label={t("boxes.links")} value={formatNumber(own.links)} about={shown.typicalLinks === null ? t("boxes.linksAbout") : t("boxes.linksTypical", { typical: formatNumber(shown.typicalLinks) })} href={own.links > 0 ? hrefs.links : undefined} />
            <Figure
              label={t("boxes.depth")}
              value={formatNumber(own.depth)}
              about={own.depth === 0 ? t("boxes.depthHome") : shown.typicalDepth === null ? t("boxes.depthAbout") : t("boxes.depthTypical", { typical: shown.typicalDepth })}
              href={hrefs.all}
            />
            <Figure label={t("boxes.menu")} value={byMenu ? formatNumber(own.menuOnly) : "–"} about={byMenu ? t("boxes.menuAbout") : own.noLinks === "UNKNOWN" ? t("boxes.menuUnknown") : t("boxes.menuNone")} />
          </FigureRow>
          {own.noLinks ? <Notice>{t(`noLinks.${own.noLinks}`, { page: name })}</Notice> : (
            <ReachRings
              centre={{ name, figures: [{ value: t("placeOf", { place: own.rank, pages: formatNumber(shown.pages) }), label: t("boxes.centrality") }, { value: formatNumber(own.links), label: t("boxes.links") }] }}
              dots={dots}
              ringName={(ring) => t("clicks", { count: ring })}
              label={t("chart", { page: name })}
              hover={{ clicks: (ring) => t("clicksTo", { count: ring, page: name }), words: t("linkWords") }}
            />
          )}
          {ready?.nearCut ? <p className="text-[13px] text-secondary">{t("cut", { shown: formatNumber(ready.near.length), count: formatNumber(ready.nearCut) })}</p>
            : own.clicks[3] > 0 ? <p className="text-[13px] text-secondary">{t("beyond", { count: own.clicks[3] })}</p> : null}
        </>
      ) : null}
    </div>
  );
}
