"use client";

import { useMemo } from "react";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useLocale, useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import { eventFigures, productsChartForEye, type ProductChartView, type ShopChoice } from "@/convex/utils/sees/eyeData/googleAnalyticsProducts";
import { BarsCard } from "@/src/ui/components/screens/BarsCard";
import { useSeesPart } from "@/src/ui/components/screens/hakkenSeesStore";
import { CHART_COMPARATOR_GREY, CHART_SERIES_ORANGE } from "@/src/ui/components/charts/chartPalette";
import { useSiteParam, useTickFilter } from "@/src/app/(dashboard)/app/sites/_components/useSiteParam";
import { useEventName } from "@/src/app/(dashboard)/app/analytics/_components/useEventName";
import { capitalFirst } from "@/src/app/(dashboard)/app/analytics/_components/analyticsFormat";
import { periodWord, useAnalyticsArgs, usePeriod } from "@/src/app/(dashboard)/app/analytics/_components/useAnalytics";

/**
 * Products' two charts (products-screen-4-plan-2026-11-02.md, phase 3; board "4 · Your products" of the canvas
 * "Products page, three ways"), each the kit's configurable chart drawn as bars (`ChartExplorer` with `bars`). Visits
 * and items only, never money.
 */

export type { ShopChoice };
type Answer = NonNullable<FunctionReturnType<typeof api.googleAnalyticsProductReads.analyticsProducts>>;

/**
 * Bought or left behind: for each step the shop picked, its visits split into those that ended with the sale and those
 * that didn't, the step most visits reached first. Its two dropdowns pick the steps and the sale from the shop's own
 * events (Anthony, 2026-11-02: "too bespoke to Morehandles - perhaps we add the events to a drop down").
 */
export function BoughtOrLeftChart({ answer, choice, onPick, host }: {
  answer: Answer;
  choice: ShopChoice;
  onPick: (next: ShopChoice) => void;
  host: string;
}) {
  const t = useTranslations("googleAnalytics.products.steps");
  const nameOf = useEventName();
  const figureOf = eventFigures(answer);
  const sold = choice.sale ? figureOf(choice.sale).visits : 0;
  const steps = choice.steps.map(figureOf).sort((left, right) => right.visits - left.visits);
  const data = steps.map((step) => ({ label: nameOf(step.eventName), bought: Math.min(sold, step.visits), left: Math.max(0, step.visits - sold) }));
  const series = [
    { key: "bought", name: t("endedWith", { sale: choice.sale ? nameOf(choice.sale) : "" }), colour: CHART_SERIES_ORANGE },
    { key: "left", name: t("leftWithout"), colour: CHART_COMPARATOR_GREY },
  ];
  // The shop's own events, most visits first, and any it picked that recorded nothing in these dates.
  const listed = [...new Set([...answer.events.map((event) => event.eventName), ...choice.steps, ...(choice.sale ? [choice.sale] : [])])];
  return (
    <BarsCard
      title={t("title")}
      hint={t("hint")}
      exportName="google-analytics-shop-steps"
      csvHeading={t("stepsLabel")}
      host={host}
      waiting={null}
      controls={[
        {
          kind: "ticks", key: "steps", label: t("stepsLabel"), everyWord: t("everyEvent"),
          choices: listed.filter((name) => name !== choice.sale).map((name) => ({ key: name, label: nameOf(name) })),
          ticked: choice.steps,
          onChange: (next) => onPick({ steps: next, sale: choice.sale }),
        },
        {
          kind: "select", key: "sale", label: t("saleLabel"), value: choice.sale ?? "",
          options: [...(choice.sale ? [] : [{ value: "", label: t("noSale") }]), ...listed.map((name) => ({ value: name, label: nameOf(name) }))],
          onChange: (value) => onPick({ steps: choice.steps.filter((step) => step !== value), sale: value || null }),
        },
      ]}
      nothingTicked={choice.sale === null ? t("noSale") : choice.steps.length === 0 ? t("noSteps") : null}
      rows={data}
      series={series}
      figure={t("visits")}
      totalOf={(row) => Number(row.bought ?? 0) + Number(row.left ?? 0)}
      stacked
      anything={data.some((row) => row.bought + row.left > 0)}
      empty={t("empty")}
    />
  );
}

const VIEWS = ["left", "sold", "more", "less"] as const satisfies readonly ProductChartView[];
type View = (typeof VIEWS)[number];

/** A category to tick: its own name, and the products without one together. */
export type CategoryChoice = { key: string; label: string };

/**
 * The products chart: ten products for whichever view Show picks — left in baskets, sold, selling more or selling less
 * than the period before — for one category or all (Anthony, 2026-11-02: "Add control for Products Sold, left in basket
 * is lovely and selling more or less ... make this core standard component that we can reuse").
 */
export function ProductsChart({ categories, host }: { categories: readonly CategoryChoice[]; host: string }) {
  const t = useTranslations("googleAnalytics.products.chart");
  const tf = useTranslations("googleAnalytics.filters");
  const locale = useLocale();
  const args = useAnalyticsArgs();
  const [period] = usePeriod();
  const [view, setView] = useSiteParam<View>("chartShow", "left", VIEWS);
  const picks = useTickFilter<string>("chartCategory", categories.map((one) => one.key));
  const answer = useQuery(api.googleAnalyticsProductReads.analyticsProductChart, { ...args, ...(picks.picked ? { category: picks.picked } : {}) });
  const before = tf(`before.${periodWord(period)}`);
  // The eye is handed Selling more and Selling less, whichever view is on screen, and the view on screen: built as a chat
  // app's question builds it (`googleAnalyticsProducts.ts`), so the two can't disagree.
  const seen = useMemo(() => productsChartForEye(answer, view), [answer, view]);
  useSeesPart("productsChart", seen);
  const periodName = tf(`periods.${periodWord(period)}`);
  const compares = view === "more" || view === "less";
  const bought = { key: "bought", name: t("bought"), colour: CHART_SERIES_ORANGE };
  const series = view === "left"
    ? [bought, { key: "left", name: t("leftInBasket"), colour: CHART_COMPARATOR_GREY }]
    : view === "sold"
      ? [bought]
      : [{ key: "before", name: capitalFirst(before, locale), colour: CHART_COMPARATOR_GREY }, { key: "bought", name: periodName, colour: CHART_SERIES_ORANGE }];
  const rows = answer?.[view] ?? [];
  const data = rows.map((row) => ({ label: row.name, bought: row.itemsBought, left: row.itemsLeft, before: row.itemsBoughtBefore ?? 0 }));
  return (
    <BarsCard
      title={t(`titles.${view}`, { before })}
      hint={t(`hints.${view}`, { before, period: tf(`during.${periodWord(period)}`) })}
      exportName="google-analytics-products-chart"
      csvHeading={t("items")}
      host={host}
      waiting={answer === undefined ? undefined : null}
      controls={[
        { kind: "select", key: "show", label: t("showLabel"), value: view, options: VIEWS.map((value) => ({ value, label: t(`views.${value}`) })), onChange: (value) => setView(value as View) },
        ...(categories.length > 1 || picks.picked ? [{ kind: "ticks" as const, key: "category", label: t("categoryLabel"), everyWord: t("everyCategory"), choices: picks.all.map((key) => categories.find((one) => one.key === key) ?? { key, label: key }), ticked: picks.ticked, onChange: picks.set }] : []),
      ]}
      rows={data}
      series={series}
      figure={t("items")}
      stacked={view === "left"}
      anything={data.length > 0 && (!compares || answer?.compared === true)}
      empty={compares && answer?.compared === false ? t("notCompared", { before }) : t("empty")}
    />
  );
}
