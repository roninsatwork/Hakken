"use client";

import { useMemo } from "react";
import { useQuery } from "convex/react";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { FileText } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { CHART_SERIES_ORANGE, CHART_SERIES_SLATE } from "@/src/ui/components/charts/chartPalette";
import { AgainstBars, type AgainstRow } from "@/src/ui/components/screens/AgainstBars";
import { ChartCard } from "@/src/ui/components/screens/ChartCard";
import { DaysChart } from "@/src/ui/components/screens/DaysChart";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { HakkenSees, type HakkenSeesStep } from "@/src/ui/components/screens/HakkenSees";
import { DetailHeader } from "@/src/ui/components/screens/PageHeader";
import { Notice } from "@/src/ui/components/screens/Notice";
import { usePageKinds } from "../../../../_components/usePageKinds";
import { formatNumber } from "../../../../sites/_components/siteFormat";
import { HeatmapLink, ThanLine, percent, tooFew, useClarityLinks, useClaritySeesWords, useClaritySpanWords, useDeviceName, usePeriodWords, useWaitingWords } from "../../../_components/ClarityParts";
import { pageSees } from "@/convex/utils/sees/eyeData/clarity";
import { useClarityArgs, useClarityQuery, useClaritySiteId, useClarityStatus, useClarityChosen } from "../../../_components/useClarity";

/**
 * A page's own screen in Clarity, Way 1 of "Microsoft Clarity, redrawn" (docs/plans/active/clarity-picks-build-plan-2026-11-23.md;
 * Anthony, 23 November 2026, "i think this screen"): four boxes against the dates before; the page beside the whole website
 * as bars against marks; then how far down people read it each day, beside the whole website. "Open the heatmap" sits in its
 * header (CS8). Every chart shows its figures when pointed at.
 */
export default function ClarityPageScreen() {
  const t = useTranslations("clarity.page");
  const tc = useTranslations("clarity.common");
  const siteId = useClaritySiteId();
  const status = useClarityStatus();
  const args = useClarityArgs();
  const chosen = useClarityChosen();
  const query = useClarityQuery();
  const path = useSearchParams().get("path") ?? "/";
  const links = useClarityLinks();
  const deviceName = useDeviceName();
  const periodWords = usePeriodWords();
  const waitingWords = useWaitingWords();
  const spanWords = useClaritySpanWords();
  const kinds = usePageKinds(siteId);
  const data = useQuery(api.clarityScreens.clarityPage, { ...args, page: path });
  // What the eye reads: the answer, in the screen's own words (claritySees.ts).
  const seesWords = useClaritySeesWords(chosen);
  const locale = useLocale();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const seen = useMemo(() => (data ? pageSees(data, path, seesWords) : undefined), [data, path, chosen, status?.host, locale]);
  const kindName = data ? data.kindName ?? kinds.label(data.kind) : null;
  const header = (
    <DetailHeader
      back={{ label: t("back"), href: `/app/clarity/${siteId}/pages${query}` }}
      icon={<FileText className="h-5 w-5 text-brand" />}
      title={path}
      description={kindName && status?.host ? t("descriptionKind", { kind: kindName, host: status.host }) : data?.title ?? undefined}
      action={<HeatmapLink page={path} label={t("openHeatmap")} />}
    />
  );
  if (data === undefined) return <>{header}<div className="h-40 animate-pulse rounded-2xl bg-sidebar/30" aria-busy="true" /></>;

  const { now, before, website, period } = data;
  const span = periodWords(period, chosen, "pages");
  const waiting = waitingWords(period, chosen);
  const beforeWords = spanWords(period.before);
  const topError = data.errors[0];
  const says = now.visits === 0
    ? [t("sees.none", { span })]
    : [
      t("sees.readPlain", { page: path, scroll: percent(now.scroll), website: percent(website.scroll) }),
      ...(tooFew(now.visits) ? [t("sees.few", { count: now.visits })] : []),
      ...(now.errors > 0 ? [topError ? t("sees.brokeOn", { count: now.errors, where: errorWhere(topError.name) }) : t("sees.broke", { count: now.errors })] : []),
    ];
  const steps: HakkenSeesStep[] = [
    ...(now.visits > 0 && now.scroll !== null && website.scroll !== null && now.scroll < website.scroll ? [{ words: t("do.top"), link: tc("openHeatmap"), href: links.heatmap(path), external: true }] : []),
    ...(now.errors > 0 && data.recordings.some((row) => row.kind === "ERRORS" || row.kind === "ERROR_CLICKS") ? [{ words: t("do.watchErrors"), link: t("do.recordingsLink"), href: `/app/clarity/${siteId}/recordings${query}` }] : []),
  ];
  function errorWhere(name: string): string {
    const [browser, device] = name.split("|");
    return tc("browserOn", { browser, device: deviceName(device ?? "").toLowerCase() });
  }
  const inVisits = (count: number, visits: number) => (count === 0 ? tc("none") : tc("inVisits", { count: formatNumber(count), visits: formatNumber(visits) }));
  const beside = (key: string, label: string, mine: number, usual: number, mineWord: string, usualWord: string): AgainstRow => ({
    key,
    label,
    now: mine,
    usual,
    nowWord: mineWord,
    usualWord: t("beside.usual", { figure: usualWord }),
    readout: [{ value: mineWord, label: t("beside.thisPage") }, { value: usualWord, label: tc("wholeWebsite") }],
  });

  return (
    <>
      {header}
      {waiting ? <Notice>{waiting}</Notice> : null}
      <HakkenSees says={says} steps={steps} page={{ screen: "clarity.page", siteId, data: seen }} />
      <FigureRow columns={4}>
        <Figure label={tc("visits")} value={formatNumber(now.visits)} detail={<ThanLine now={now.visits} before={before?.visits} beforeWords={beforeWords} />} />
        <Figure label={tc("read")} value={percent(now.scroll)} detail={<ThanLine now={now.scroll} before={before?.scroll} beforeWords={beforeWords} kind="share" />} />
        <Figure label={tc("left")} value={formatNumber(now.quickBack)} detail={<ThanLine now={now.quickBack} before={before?.quickBack} beforeWords={beforeWords} better="down" />} />
        <Figure label={tc("nothing")} value={formatNumber(now.dead)} detail={<ThanLine now={now.dead} before={before?.dead} beforeWords={beforeWords} better="down" />} />
      </FigureRow>

      <ChartCard title={t("beside.title")} exportName={`${status?.host ?? "site"}-clarity-page-beside`}>
        <AgainstBars
          nowKey={t("beside.thisPage")}
          usualKey={tc("wholeWebsite")}
          rows={[
            beside("read", tc("read"), now.scroll ?? 0, website.scroll ?? 0, percent(now.scroll), percent(website.scroll)),
            beside("left", tc("left"), now.shares.quickBack ?? 0, website.shares.quickBack ?? 0, inVisits(now.quickBack, now.visits), inVisits(website.quickBack, website.visits)),
            beside("nothing", tc("nothing"), now.shares.dead ?? 0, website.shares.dead ?? 0, inVisits(now.dead, now.visits), inVisits(website.dead, website.visits)),
            beside("broke", tc("broke"), now.shares.errors ?? 0, website.shares.errors ?? 0, inVisits(now.errors, now.visits), inVisits(website.errors, website.visits)),
          ]}
        />
      </ChartCard>

      <DaysChart
        title={tc("readEachDay")}
        hint={t("chart.hintBeside", { when: span })}
        exportName={`${status?.host ?? "site"}-clarity-page-read`}
        csvDay={tc("day")}
        host={status?.host ?? ""}
        step="day"
        waiting={null}
        controls={[]}
        lines={[
          { key: "page", name: t("beside.thisPage"), colour: CHART_SERIES_ORANGE, gaps: true, points: data.byDay.filter((day) => day.page !== null).map((day) => ({ day: day.day, value: day.page ?? 0 })) },
          { key: "website", name: tc("wholeWebsite"), colour: CHART_SERIES_SLATE, dashed: true, gaps: true, points: data.byDay.filter((day) => day.website !== null).map((day) => ({ day: day.day, value: day.website ?? 0 })) },
        ]}
        figure={tc("read")}
        format={(value) => `${Math.round(value)}%`}
        anything={() => data.byDay.some((day) => day.page !== null)}
        empty={t("chart.empty")}
        height={280}
      />
    </>
  );
}
