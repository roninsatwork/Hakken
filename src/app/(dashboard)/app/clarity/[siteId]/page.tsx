"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "convex/react";
import { useLocale, useTranslations } from "next-intl";
import { LayoutDashboard, MousePointerClick } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { CHART_SERIES_AMBER, CHART_SERIES_BLUE, CHART_SERIES_ORANGE, CHART_SERIES_ROSE, CHART_SERIES_TEAL, CHART_SERIES_VIOLET } from "@/src/ui/components/charts/chartPalette";
import { ChartCard } from "@/src/ui/components/screens/ChartCard";
import { ExplorerToolbar } from "@/src/ui/components/screens/ChartExplorer";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { HakkenSees, type HakkenSeesStep } from "@/src/ui/components/screens/HakkenSees";
import { Notice } from "@/src/ui/components/screens/Notice";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { ScrollPages } from "@/src/ui/components/screens/ScrollPages";
import { ShiftLines } from "@/src/ui/components/screens/ShiftLines";
import { DayBars } from "@/src/ui/components/screens/DayBars";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { usePageKinds } from "../../_components/usePageKinds";
import { formatDay, formatNumber, toCsv } from "../../sites/_components/siteFormat";
import {
  ThanLine,
  percent,
  tooFew,
  useClarityLinks,
  useClaritySpanWords,
  useCountedWords,
  usePeriodWords,
  useClaritySeesWords,
  useWaitingWords,
} from "../_components/ClarityParts";
import { overviewSees } from "@/convex/utils/sees/eyeData/clarity";
import { pageLinks } from "../_components/claritySees";
import { useClarityArgs, useClarityPageHref, useClarityQuery, useClaritySiteId, useClarityStatus, useClarityChosen } from "../_components/useClarity";
import { LoadingBlock } from "@/src/ui/components/screens/LoadingBlock";

/** A Classification's colour on the shapes, as the Dashboard's Clarity chart colours them. */
const KIND_COLOURS = [CHART_SERIES_ORANGE, CHART_SERIES_VIOLET, CHART_SERIES_TEAL, CHART_SERIES_BLUE, CHART_SERIES_AMBER, CHART_SERIES_ROSE];

/**
 * Clarity's Overview, Way 1 of "Microsoft Clarity, redrawn" (docs/plans/active/clarity-picks-build-plan-2026-11-23.md;
 * Anthony, 23 November 2026, "love way 1"): three boxes, each with its days as small upright bars (a line until 18 December 2026); the busiest pages as shapes
 * filled as far down as people read; then each Classification's pages, the dates chosen beside the dates before. Every
 * chart shows its figures when pointed at, and the eye reads only what the screen shows.
 */
export default function ClarityOverviewPage() {
  const t = useTranslations("clarity.overview");
  const tc = useTranslations("clarity.common");
  const tp = useTranslations("common.periods");
  const siteId = useClaritySiteId();
  const status = useClarityStatus();
  const args = useClarityArgs();
  const chosen = useClarityChosen();
  const query = useClarityQuery();
  const pageHref = useClarityPageHref();
  const links = useClarityLinks();
  const periodWords = usePeriodWords();
  const countedWords = useCountedWords();
  const waitingWords = useWaitingWords();
  const spanWords = useClaritySpanWords();
  const kinds = usePageKinds(siteId);
  const locale = useLocale();
  const [against, setAgainst] = useState<"before" | "none">("before");
  const data = useQuery(api.clarityScreens.clarityOverview, args);
  // What the eye reads: the answer, every name in the screen's own words (claritySees.ts).
  const seesWords = useClaritySeesWords(chosen, kinds);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const seen = useMemo(() => (data ? overviewSees(data, seesWords) : undefined), [data, chosen, kinds.choices, status?.host, locale]);
  const header = <PageHeader icon={<LayoutDashboard className="h-5 w-5 text-brand" />} title={t("title")} description={t("description")} />;
  if (status?.connection?.status !== "CONNECTED" && !status?.connection?.newestDay) {
    return <>{header}<HakkenEmptyState icon={MousePointerClick} title={t("notConnectedTitle")} description={t("notConnectedDescription")} action={<Link href={`/app/clarity/${siteId}/connection`} className="text-[13px] text-info hover:underline">{t("connect")}</Link>} /></>;
  }
  if (data === undefined) return <>{header}<LoadingBlock className="h-40" /></>;

  const { now, before, period } = data;
  const held = period.now?.days ?? 0;
  const span = periodWords(period, chosen);
  const errorSpan = countedWords(period, chosen, data.byDay);
  const waiting = waitingWords(period, chosen);
  const nowName = chosen === "custom" ? spanWords(period.now) ?? span : tp(chosen);
  const beforeWords = spanWords(period.before);
  const errorsHref = `/app/clarity/${siteId}/errors${query}`;
  const kindName = (kind: string, name: string | null) => name ?? kinds.label(kind);
  const kindsShown = [...new Set(data.busiest.map((page) => kindName(page.kind, page.kindName)))];
  const colourOf = (name: string) => KIND_COLOURS[kindsShown.indexOf(name) % KIND_COLOURS.length];
  const dayNames = data.byDay.map((day) => formatDay(day.day));
  const groups = data.groups.filter((group) => !tooFew(group.now.visits) && group.now.scroll !== null);
  const comparing = against === "before" && Boolean(beforeWords);

  // What Hakken sees: only what this screen shows. The page read least far down, the Classification read furthest, the errors.
  const worst = data.pages.worst;
  const furthest = [...groups].sort((a, b) => (b.now.scroll ?? 0) - (a.now.scroll ?? 0))[0];
  const says = [
    worst ? t("sees.worstPlain", { page: worst.page, scroll: percent(worst.now.scroll) }) : t("sees.noneJudged", { held, scroll: percent(now.scroll) }),
    ...(furthest && groups.length > 1 ? [t("sees.furthestPlain", { group: kindName(furthest.kind, furthest.name), scroll: percent(furthest.now.scroll) })] : []),
    now.errors > 0 ? t("sees.brokePlain", { count: now.errors, span: errorSpan }) : t("sees.noBroke", { span: errorSpan }),
  ];
  const steps: HakkenSeesStep[] = [
    ...(worst ? [{ words: t("do.top", { page: worst.page }), link: tc("openHeatmap"), href: links.heatmap(worst.page), external: true }] : []),
    ...(now.errors > 0 ? [{ words: t("do.brokeLook"), link: t("do.errorsLink"), href: errorsHref }] : []),
  ];

  return (
    <>
      {header}
      {waiting || held < period.expected || period.countedFrom || period.pages || period.cutDays > 0 ? (
        <Notice>
          {[
            waiting,
            !waiting && held < period.expected ? t("soFarNotice", { held, since: formatDay(period.firstDay) }) : null,
            period.pages?.from ? tc("pagesFrom", { day: formatDay(period.pages.from) }) : null,
            period.countedFrom ? tc("countedFrom", { day: formatDay(period.countedFrom) }) : null,
            period.cutDays > 0 ? tc("cut", { count: period.cutDays }) : null,
          ].filter(Boolean).join(" ")}
        </Notice>
      ) : null}
      <HakkenSees says={says} steps={steps} page={{ screen: "clarity.overview", siteId, data: seen, links: pageLinks([worst?.page, ...data.busiest.slice(0, 3).map((row) => row.page)], pageHref) }} />
      <FigureRow columns={3}>
        <Figure
          label={tc("visits")}
          value={formatNumber(now.visits)}
          detail={<ThanLine now={now.visits} before={before?.visits} beforeWords={beforeWords} />}
          foot={<DayBars values={data.byDay.map((day) => day.visits)} colour={CHART_SERIES_ORANGE} label={tc("visits")} hover={{ days: dayNames, figure: formatNumber, name: tc("visits") }} />}
        />
        <Figure
          label={tc("readShort")} about={tc("read")}
          value={percent(now.scroll)}
          detail={<ThanLine now={now.scroll} before={before?.scroll} beforeWords={beforeWords} kind="share" />}
          foot={<DayBars values={data.byDay.map((day) => day.scroll ?? 0)} colour={CHART_SERIES_VIOLET} label={tc("read")} hover={{ days: dayNames, figure: (value) => `${Math.round(value)}%`, name: tc("read") }} />}
        />
        <Figure
          label={tc("brokeShort")} about={tc("broke")}
          href={errorsHref}
          value={formatNumber(now.errors)}
          detail={<ThanLine now={now.errors} before={before?.errors} beforeWords={beforeWords} better="down" />}
          foot={<DayBars values={data.byDay.map((day) => day.errors ?? 0)} colour={CHART_SERIES_ROSE} label={tc("broke")} hover={{ days: dayNames, figure: formatNumber, name: tc("broke") }} />}
        />
      </FigureRow>

      <ChartCard
        title={t("shapes.title")}
        hint={t("shapes.hint")}
        exportName={`${status?.host ?? "site"}-clarity-busiest-pages`}
        csv={() => toCsv([tc("columns.page"), tc("visits"), tc("read")], data.busiest.map((page) => [page.page, page.now.visits, page.now.scroll]))}
        enoughData={data.busiest.length > 0}
        emptyText={t("shapes.empty")}
      >
        <ScrollPages
          pages={data.busiest.map((page) => ({
            key: page.page,
            label: page.page,
            href: pageHref(page.page),
            visits: page.now.visits,
            scroll: page.now.scroll ?? 0,
            colour: colourOf(kindName(page.kind, page.kindName)),
            readout: [
              { value: percent(page.now.scroll), label: tc("read") },
              { value: formatNumber(page.now.visits), label: tc("visits") },
              { value: percent(now.scroll), label: tc("wholeWebsite") },
            ],
          }))}
          average={now.scroll}
          visitsWord={(count) => t("shapes.visits", { count, figure: formatNumber(count) })}
          averageWord={t("shapes.average", { average: Math.round(now.scroll ?? 0) })}
          legend={kindsShown.map((name) => ({ name, colour: colourOf(name) }))}
        />
      </ChartCard>

      <ChartCard
        title={t("kinds.title")}
        exportName={`${status?.host ?? "site"}-clarity-classifications`}
        csv={() => toCsv([tc("columns.group"), tc("visits"), nowName, beforeWords ?? ""], groups.map((group) => [kindName(group.kind, group.name), group.now.visits, group.now.scroll, group.scrollBefore]))}
        enoughData={groups.length > 0}
        emptyText={t("kinds.empty")}
        controls={beforeWords ? <ExplorerToolbar controls={[{ kind: "select", key: "compare", label: tc("compareWith"), value: against, options: [{ value: "before", label: beforeWords }, { value: "none", label: tc("noComparison") }], onChange: (next) => setAgainst(next as "before" | "none") }]} /> : undefined}
      >
        <ShiftLines
          min={0}
          max={100}
          tick={(value) => `${value}%`}
          zones={[{ upTo: 25, name: t("zones.top") }, { upTo: 50, name: t("zones.above") }, { upTo: 75, name: t("zones.below") }, { upTo: 100, name: t("zones.bottom") }]}
          fromKey={beforeWords ?? ""}
          toKey={nowName}
          rows={groups.map((group) => ({
            key: group.kind,
            label: kindName(group.kind, group.name),
            from: comparing ? group.scrollBefore : null,
            to: group.now.scroll ?? 0,
            figures: comparing && group.scrollBefore !== null ? `${Math.round(group.scrollBefore)}% → ${Math.round(group.now.scroll ?? 0)}%` : `${Math.round(group.now.scroll ?? 0)}%`,
            detail: t("shapes.visits", { count: group.now.visits, figure: formatNumber(group.now.visits) }),
            readout: [
              { value: percent(group.now.scroll), label: nowName },
              ...(comparing && group.scrollBefore !== null ? [{ value: percent(group.scrollBefore), label: beforeWords ?? "" }] : []),
              { value: formatNumber(group.now.visits), label: tc("visits") },
            ],
          }))}
        />
      </ChartCard>
    </>
  );
}
