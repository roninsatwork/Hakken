"use client";

import { TrendingUp } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { Id } from "@/convex/_generated/dataModel";
import { CHART_SERIES_ORANGE } from "@/src/ui/components/charts/chartPalette";
import { RIVAL_COLOURS } from "@/src/ui/components/charts/SiteCharts";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { LoadingBlock } from "@/src/ui/components/screens/LoadingBlock";
import { Notice } from "@/src/ui/components/screens/Notice";
import { RankRows, type RankDot, type RankRow } from "@/src/ui/components/screens/RankRows";
import { SectionBar } from "@/src/ui/components/screens/SectionBar";
import { Select } from "@/src/ui/components/screens/Select";
import { formatNumber } from "../../../sites/_components/siteFormat";
import { useDayWithYear } from "./PagesWords";
import { aheadFigures, RANKS_SHOWN, rowsShown, shownOf, theirPage, type PageRanks, type RanksShown } from "./pageRanksFigures";
import type { QueryRead } from "@/src/hooks/useQueryOrFailed";

export { aheadFigures, keywordEyeData, rowsShown, shownOf, theirPage, theirUrl, type KeywordRanks, type PageRanks, type TrackedNames } from "./pageRanksFigures";

/**
 * Part 07, Visibility, of a page's own page, and the keyword page it opens (insights-page-tracked-ranks-plan-2026-12-18.md;
 * the canvas's boards Page and Keyword, Anthony, 18 December 2026: "1) whats ahead of us 2) Insights against insights
 * 3) latest check only"). Where the company's tracked websites rank on Google, at each website's newest check in
 * Visibility, whatever the dates: Visibility checks once a month. Each website keeps one colour on both screens, yours
 * orange, the rest in the order Visibility lists them.
 */

type Website = { siteId: Id<"companyWebsites">; host: string };

/**
 * Each tracked website's colour, by its place in Visibility's list among the websites the screen draws, the same on
 * every row. There are five colours, so only the websites drawn take one: with seven tracked, the first and the sixth
 * would otherwise share a blue. Past five drawn, colours repeat.
 */
export function rivalColours(websites: readonly Website[], drawn: ReadonlySet<string>): (siteId: string) => string {
  const shown = websites.filter((website) => drawn.has(website.siteId));
  const at = new Map(shown.map((website, index) => [website.siteId as string, RIVAL_COLOURS[index % RIVAL_COLOURS.length]]));
  return (siteId) => at.get(siteId) ?? RIVAL_COLOURS[RIVAL_COLOURS.length - 1];
}


/**
 * The tracked websites Visibility hasn't checked yet, named under a chart: they have no place on any keyword, which
 * isn't the same as not being on Google ("kyan.com and tomandco.co.uk"). Nothing when every one is checked.
 */
export function NotCheckedYet({ websites }: { websites: ReadonlyArray<{ host: string; checked: boolean }> }) {
  const tp = useTranslations("insights.pages");
  const locale = useLocale();
  const waiting = websites.filter((website) => !website.checked).map((website) => website.host);
  if (waiting.length === 0) return null;
  const hosts = new Intl.ListFormat(locale, { type: "conjunction" }).format(waiting);
  return <p className="text-[13px] text-secondary">{tp("trackedNotChecked", { hosts, count: waiting.length })}</p>;
}

/**
 * Which keywords part 07's chart shows, kept in the address (`?ranks=`) so a box's link opens its own keywords, and a
 * link to the part with a choice made. The Show menu changes it in place, never scrolling the page.
 */
function useRanksShown(): { shown: RanksShown; hrefOf: (shown: RanksShown) => string; choose: (shown: RanksShown) => void } {
  const pathname = usePathname();
  const params = useSearchParams();
  const router = useRouter();
  const query = (shown: RanksShown) => {
    const next = new URLSearchParams(params.toString());
    if (shown === "all") next.delete("ranks");
    else next.set("ranks", shown);
    const text = next.toString();
    return `${pathname}${text ? `?${text}` : ""}`;
  };
  return {
    shown: shownOf(params.get("ranks")),
    hrefOf: (shown) => `${query(shown)}#ahead`,
    choose: (shown) => router.replace(query(shown), { scroll: false }),
  };
}

/** Part 07: every keyword where a tracked website shows on Google, a row each, opening the keyword's page. */
export function TrackedAbove({ read, host, keywordHref }: {
  /** Its read, or "FAILED" when it threw: it says so here, and the rest of the page stays (useQueryOrFailed). */
  read: QueryRead<PageRanks>;
  host: string;
  keywordHref: (keyword: string) => string;
}) {
  const t = useTranslations("insights.pages.page.ahead");
  const tp = useTranslations("insights.pages");
  const day = useDayWithYear();
  const { shown, hrefOf, choose } = useRanksShown();
  if (read !== undefined && read !== "FAILED" && read.state === "OFF") return null;
  // Its bar stays up while it loads or when its read failed, so the parts keep their numbers: 07 never turns into 08.
  const bar = (description: string) => <SectionBar icon={<TrendingUp />} title={t("title")} description={description} />;
  if (read === undefined) return (
    <div className="flex w-full flex-col gap-4">
      {bar(t("descriptionNoDay"))}
      <LoadingBlock className="h-40" />
    </div>
  );
  if (read === "FAILED") return (
    <div className="flex w-full flex-col gap-4">
      {bar(t("descriptionNoDay"))}
      <Notice>{tp("loadFailed")}</Notice>
    </div>
  );
  const figures = aheadFigures(read);
  const shownRows = rowsShown(read.rows, shown);
  const colourOf = rivalColours(read.websites, new Set(read.rows.flatMap((row) => [...row.above, ...row.below].map((standing) => standing.siteId as string))));
  const dotOf = (standing: (typeof read.rows)[number]["above"][number]): RankDot => ({
    key: standing.siteId,
    name: standing.host,
    position: standing.position as number,
    colour: colourOf(standing.siteId),
    page: theirPage(standing.host, standing.page, host),
    day: standing.day ? day(standing.day) : undefined,
  });
  const rows: RankRow[] = shownRows.map((row) => ({
    key: row.keyword,
    label: row.keyword,
    figure: row.volume === null ? "–" : formatNumber(row.volume),
    href: keywordHref(row.keyword),
    dots: [
      ...row.above.map(dotOf),
      { key: "yours", name: host, position: row.position, colour: CHART_SERIES_ORANGE, page: row.page || "/", yours: true, day: day(row.day) },
      // The tracked websites below the page too (Anthony, 18 December 2026: "can we add the below us too").
      ...row.below.map(dotOf),
    ],
  }));
  const description = read.day ? t("description", { day: day(read.day) }) : t("descriptionNoDay");
  return (
    <div className="flex w-full flex-col gap-4">
      {bar(description)}
      {/* Each box opens the keywords behind its number: a box with nothing behind it opens nothing. */}
      <FigureRow columns={4}>
        <Figure label={t("boxes.keywords")} value={formatNumber(figures.keywords)} about={t("boxes.keywordsAbout", { keywords: read.keywords })} href={figures.keywords > 0 ? hrefOf("all") : undefined} />
        <Figure label={t("boxes.outranked")} value={formatNumber(figures.outranked)} about={t("boxes.outrankedAbout")} href={figures.outranked > 0 ? hrefOf("outranked") : undefined} />
        <Figure label={t("boxes.lead")} value={formatNumber(figures.lead)} about={t("boxes.leadAbout")} href={figures.lead > 0 ? hrefOf("lead") : undefined} />
        <Figure
          label={t("boxes.best")}
          value={figures.best ? formatNumber(figures.best.position) : "–"}
          about={figures.best ? t("boxes.bestAbout", { keyword: figures.best.keyword }) : t("boxes.bestNone")}
          href={figures.best ? keywordHref(figures.best.keyword) : undefined}
        />
      </FigureRow>
      {/* With no chart, the empty state says the counts itself. */}
      {read.read < read.keywords && read.rows.length > 0 ? <p className="text-[13px] text-secondary">{t("cut", { read: read.read, keywords: read.keywords })}</p> : null}
      {read.rows.length > 0 ? (
        <>
          {/* A drop-down, never a switch (AGENTS.md, "No view switches"), wearing its name as Dates does: SHOW | All keywords. */}
          <div className="flex justify-end">
            <Select aria-label={t("show")} value={shown} onChange={(next) => choose(shownOf(next))}>
              {RANKS_SHOWN.map((choice) => <option key={choice} value={choice}>{t(`shown.${choice}`)}</option>)}
            </Select>
          </div>
          {rows.length > 0 ? (
            <RankRows rows={rows} heading={t("keyword")} label={t("chartLabel")} hover={{ position: t("position"), page: t("page"), day: t("checked") }} figure={{ heading: t("volume"), about: t("volumeAbout") }} />
          ) : (
            <p className="text-[13px] text-secondary">{t("noneShown")}</p>
          )}
        </>
      ) : (
        <HakkenEmptyState
          icon={TrendingUp}
          title={read.checked ? t("noneTitle") : t("notCheckedTitle")}
          description={!read.checked ? t("notChecked", { host }) : read.keywords === 0 ? t("noKeywords", { host }) : read.read < read.keywords ? t("noneCut", { keywords: read.keywords, read: read.read }) : t("none", { keywords: read.keywords })}
        />
      )}
      <NotCheckedYet websites={read.websites} />
    </div>
  );
}
