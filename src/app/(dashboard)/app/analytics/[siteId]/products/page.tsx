"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useConvex, useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { ShoppingBag } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import { NO_CATEGORY } from "@/convex/utils/productCategories";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { tellApart } from "@/src/lib/tellApart";
import { useCanWriteHere } from "@/src/ui/components/screens/AccessLevel";
import { useSeesPart } from "@/src/ui/components/screens/hakkenSeesStore";
import { DownloadButton, saveTextFile } from "@/src/ui/components/screens/DownloadButton";
import { Figure, FigureNote, FigureRow } from "@/src/ui/components/screens/Figure";
import { Meter } from "@/src/ui/components/screens/Meter";
import { Notice } from "@/src/ui/components/screens/Notice";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { ListTable } from "@/src/ui/components/screens/ListTable";
import { CUT_COLUMN } from "../../../sites/_components/SiteCells";
import { SiteViewSwitch } from "../../../sites/_components/SiteViewSwitch";
import { formatNumber, toCsv } from "../../../sites/_components/siteFormat";
import { useSiteListPage } from "../../../sites/_components/useSitePagedTable";
import { useSiteParam, useSiteSearch, useTickFilter } from "../../../sites/_components/useSiteParam";
import { useSiteSort } from "../../../sites/_components/useSiteSort";
import { AnalyticsGate } from "../../_components/AnalyticsNotices";
import { AnalyticsSees } from "../../_components/AnalyticsSees";
import { FigureCell } from "../../_components/AnalyticsCells";
import { BeforeLine, PerVisitLine } from "../../_components/AnalyticsFigures";
import { formatPercent } from "../../_components/analyticsFormat";
import { readListInParts } from "../../_components/readListInParts";
import { useEventName } from "../../_components/useEventName";
import { leftWithout } from "@/convex/utils/sees/analyticsProducts";
import { periodWord, useAnalyticsArgs, useAnalyticsHref, useAnalyticsSiteId, useAnalyticsStatus, useDevice, usePageHref, usePeriod, type AnalyticsStatus } from "../../_components/useAnalytics";
import { eventFigures, productsSeesData, productsTableForEye } from "@/convex/utils/sees/eyeData/googleAnalyticsProducts";
import { BoughtOrLeftChart, ProductsChart, type CategoryChoice, type ShopChoice } from "./_components/ProductsCharts";

type Answer = NonNullable<FunctionReturnType<typeof api.googleAnalyticsProductReads.analyticsProducts>>;
type Shown = FunctionReturnType<typeof api.googleAnalyticsProductReads.analyticsProductList>["rows"][number];

/** Which way each heading's first press runs: the most first, names A to Z. */
const FIRSTS = { name: "asc", itemsBought: "desc", share: "desc", itemsAdded: "desc" } as const;
const TABLE_VIEWS = ["products", "categories"] as const;
type TableView = (typeof TABLE_VIEWS)[number];
const SHOWS = ["selling", "notBought", "looked"] as const;
type Show = (typeof SHOWS)[number];

/** Google's own names for a basket, a checkout and a purchase: the steps whose boxes are named so. */
const BASKET = "add_to_cart";
const CHECKOUT = "begin_checkout";
const PURCHASE = "purchase";

/**
 * Products, as board "4 · Your products" of the canvas "Products page, three ways" draws it
 * (docs/plans/active/products-screen-4-plan-2026-11-02.md, phase 3): the header; four boxes, each against the period
 * before — the baskets left behind, the checkouts not finished, the visits that bought and the products added and never
 * bought; Bought or left behind, its steps and sale picked from the shop's own events; the products chart; and the
 * products table, by product or category. Visits and items, never money: not every Google Analytics account records
 * revenue (Anthony, 2026-11-02). Only for a website that is a shop, found by itself (§18.6.6).
 */
export default function AnalyticsProductsPage() {
  const t = useTranslations("googleAnalytics.products");
  const status = useAnalyticsStatus();
  const siteId = useAnalyticsSiteId();
  return (
    <div className="flex flex-col gap-9">
      <PageHeader icon={<ShoppingBag className="h-5 w-5 text-brand" />} title={t("title")} description={t("description")} />
      {status ? (
        <AnalyticsGate status={status} siteId={siteId}>
          {status.connection?.shop ? <ProductsBody status={status} /> : <Notice>{t("notAShop", { host: status.host })}</Notice>}
        </AnalyticsGate>
      ) : null}
    </div>
  );
}

function ProductsBody({ status }: { status: AnalyticsStatus }) {
  const t = useTranslations("googleAnalytics.products");
  const args = useAnalyticsArgs();
  const answer = useQuery(api.googleAnalyticsProductReads.analyticsProducts, args);
  const canWrite = useCanWriteHere();
  const save = useMutation(api.googleAnalyticsShopSteps.saveShopSteps);
  const { run } = useAdminAction({ scope: "google-analytics-shop-steps" });
  // A pick shows at once, for the boxes and the chart alike; saved for the company when the viewer may change it.
  const [picked, setPicked] = useState<ShopChoice | null>(null);
  const choice: ShopChoice | null = picked ?? (answer ? { steps: answer.choice.steps, sale: answer.choice.sale } : null);
  const pick = (next: ShopChoice) => {
    setPicked(next);
    const sale = next.sale;
    if (canWrite && sale) void run(() => save({ siteId: args.siteId, steps: next.steps, sale }), { fallbackMessage: t("steps.saveFailed") });
  };
  const nameOf = useEventName();
  // What the eye reads: the boxes and the steps as shown, the same object until the figures or the pick change, built as
  // a chat app's question builds them (`googleAnalyticsProducts.ts`). The events' words change only with the language,
  // which reloads the page.
  const seesData = useMemo(
    () => (answer ? productsSeesData(answer, picked ?? { steps: answer.choice.steps, sale: answer.choice.sale }, nameOf, t("neverBought")) : undefined),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [answer, picked],
  );
  // Where the team's "Do first" steps may send the reader: a product's page among All pages, and how people reach the shop.
  const hrefFor = useAnalyticsHref(args.siteId);
  const tm = useTranslations("googleAnalytics.menu");
  const links = useMemo(() => [
    { label: tm("allPages"), href: hrefFor("all-pages") },
    { label: tm("landingPages"), href: hrefFor("funnel") },
    { label: tm("channels"), href: hrefFor("channels") },
    { label: tm("conversions"), href: hrefFor("conversions") },
  ], [hrefFor, tm]);
  // Each category to tick, and the products without one together, last.
  const categories = useMemo<CategoryChoice[]>(() => [
    ...(answer?.categories ?? []).map((name) => ({ key: name, label: name })),
    ...(answer?.uncategorised ? [{ key: NO_CATEGORY, label: t("table.noCategory") }] : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `t` changes only with the language, which reloads the page.
  ], [answer]);
  return (
    <div className="flex flex-col gap-9">
      <AnalyticsSees screen="products" seen={answer?.seen} currency={null} data={seesData} links={links} />
      {answer?.preparing ? <Notice>{t("preparing")}</Notice> : null}
      {answer && choice ? (
        <>
          <ShopBoxes answer={answer} choice={choice} />
          <BoughtOrLeftChart answer={answer} choice={choice} onPick={pick} host={status.host} />
          <ProductsChart categories={categories} host={status.host} />
        </>
      ) : null}
      <ProductsTable categories={categories} host={status.host} />
    </div>
  );
}

/**
 * The four boxes, from the same steps and sale as the chart beneath them, so the two always agree: the visits left
 * after the first two steps, named as baskets and checkouts where they are Google's own; the visits with the sale; and
 * the products put in a basket and never bought. Each against the period before.
 */
function ShopBoxes({ answer, choice }: { answer: Answer; choice: ShopChoice }) {
  const t = useTranslations("googleAnalytics.products");
  const nameOf = useEventName();
  const figureOf = eventFigures(answer);
  const steps = choice.steps.map(figureOf).sort((left, right) => right.visits - left.visits);
  if (choice.sale === null || steps.length === 0) return <Notice>{t("pickSteps")}</Notice>;
  const sale = figureOf(choice.sale);
  const saleName = nameOf(sale.eventName);
  const of = (part: number, whole: number) => (whole > 0 ? formatPercent(Math.min(1, part / whole)) : "–");
  const inPoints = (value: number) => (value * 100).toFixed(1);
  const left = (step: (typeof steps)[number]) => {
    const share = leftWithout(step.visits, sale.visits);
    const before = step.visitsBefore !== null && sale.visitsBefore !== null ? leftWithout(step.visitsBefore, sale.visitsBefore) : null;
    const rate = share === null ? "–" : formatPercent(share);
    // Baskets and checkouts are said short, with the whole name in the (i); another step is named from the shop's own data.
    const label = step.eventName === BASKET ? t("basketsLeftShort") : step.eventName === CHECKOUT ? t("checkoutsLeftShort") : t("stepLeft", { step: nameOf(step.eventName) });
    const whole = step.eventName === BASKET ? t("basketsLeft") : step.eventName === CHECKOUT ? t("checkoutsLeft") : undefined;
    const words = step.eventName === BASKET ? t("basketsLeftDetail", { rate }) : step.eventName === CHECKOUT ? t("checkoutsLeftDetail", { rate }) : t("stepLeftDetail", { rate, step: nameOf(step.eventName), sale: saleName });
    return (
      <Figure
        key={step.eventName}
        label={label}
        about={whole}
        nameFromData={whole === undefined}
        value={formatNumber(Math.max(0, step.visits - sale.visits))}
        detail={<><FigureNote>{words}</FigureNote><PerVisitLine now={share} before={before} format={inPoints} points lowerIsBetter /></>}
      />
    );
  };
  const first = steps[0];
  const never = answer.neverBought;
  return (
    <FigureRow columns={steps.length > 1 ? 4 : 3}>
      {steps.slice(0, 2).map(left)}
      <Figure
        label={sale.eventName === PURCHASE ? t("boughtVisitsShort") : t("saleVisits", { sale: saleName })}
        about={sale.eventName === PURCHASE ? t("boughtVisits") : undefined}
        nameFromData={sale.eventName !== PURCHASE}
        value={formatNumber(sale.visits)}
        detail={(
          <span className="flex flex-col">
            <FigureNote>{first.eventName === BASKET ? t("boughtOfBasket", { rate: of(sale.visits, first.visits) }) : t("boughtDetail", { rate: of(sale.visits, first.visits), step: nameOf(first.eventName) })}</FigureNote>
            <BeforeLine now={sale.visits} before={sale.visitsBefore} />
          </span>
        )}
      />
      <Figure
        label={t("neverBoughtShort")} about={t("neverBought")}
        value={t("neverBoughtValue", { count: never.count })}
        detail={<><FigureNote>{t("neverBoughtDetail", { rate: of(never.count, never.of) })}</FigureNote><BeforeLine now={never.count} before={never.countBefore} lowerIsBetter /></>}
      />
    </FigureRow>
  );
}

/** The products table, by product or by category: items bought, the share of every item sold, and items added. */
function ProductsTable({ categories, host }: { categories: readonly CategoryChoice[]; host: string }) {
  const t = useTranslations("googleAnalytics.products.table");
  const tl = useTranslations("googleAnalytics.table");
  const tf = useTranslations("googleAnalytics.filters");
  const args = useAnalyticsArgs();
  const [period] = usePeriod();
  const [device] = useDevice();
  const [view, setView] = useSiteParam<TableView>("table", "products", TABLE_VIEWS);
  const shows = useTickFilter<Show>("show", SHOWS, { fixed: true });
  // Any category in the address: the list holds it to the shop's own (`analyticsProductList`).
  const picks = useTickFilter<string>("category", categories.map((one) => one.key));
  const [search, setSearch, settled] = useSiteSearch();
  const order = useSiteSort(FIRSTS, "itemsBought");
  const byCategory = view === "categories";
  const listArgs = {
    ...args, view, ...(shows.picked ? { show: shows.picked } : {}), ...(picks.picked ? { category: picks.picked } : {}), ...(settled ? { q: settled } : {}), sort: order.key, direction: order.direction,
  };
  const paged = useSiteListPage(api.googleAnalyticsProductReads.analyticsProductList, listArgs);
  // Its own query, so the page's eye is handed its rows here (sees-every-page-plan-2026-10-31.md): the page on screen,
  // picked from every product by its sort, so never "holds most of the list".
  // The rest of the table by its name in the reader's words, for the eye's "left in baskets far more than the others".
  const othersName = t("eyeOthers");
  const seen = useMemo(() => productsTableForEye(paged.pageRows, othersName), [paged.pageRows, othersName]);
  useSeesPart("productsTable", seen);
  const bar = [tf(`periods.${periodWord(period)}`), tf(`devices.${device}`).toLowerCase()].join(" · ");
  const most = Math.max(0, ...(paged.pageRows ?? []).map((row) => row.share));
  // Two finishes of one knob are cut alike, so a name that starts as another's keeps its end (18 December 2026).
  const apart = useMemo(() => tellApart((paged.pageRows ?? []).map((row) => row.name)), [paged.pageRows]);
  // A product opens the page it is sold on, and its screen's Back returns here as it was (Anthony, 2026-11-02:
  // "click through and click back"); with no page near enough its name, All pages searched for it.
  const convex = useConvex();
  const router = useRouter();
  const pageHref = usePageHref();
  const hrefFor = useAnalyticsHref(args.siteId);
  const openProduct = async (row: Shown) => {
    const found = await convex.query(api.googleAnalyticsProductReads.analyticsProductPage, { ...args, name: row.name }).catch(() => null);
    router.push(found ? pageHref(found.key) : hrefFor("all-pages", { q: row.name }));
  };
  return (
    <ListTable
      rows={paged.pageRows}
      rowKey={(row) => row.key}
      noun={byCategory ? "categories" : "products"}
      summary={<span className="text-[12px] text-secondary">{paged.result?.live ? t("collecting") : bar}</span>}
      actions={<ProductsDownload args={listArgs} host={host} />}
      views={<SiteViewSwitch label={t("viewLabel")} options={TABLE_VIEWS.map((value) => ({ value, label: t(`views.${value}`) }))} value={view} onChange={setView} />}
      search={{ value: search, onChange: setSearch, placeholder: byCategory ? t("findCategory") : t("findProduct") }}
      filters={(
        <div className="flex flex-wrap items-center gap-3">
          <TickSelect label={t("showLabel")} everyWord={t("show.all")} choices={SHOWS.map((value) => ({ key: value, label: t(`show.${value}`) }))} ticked={shows.ticked} onChange={shows.set} />
          {categories.length > 1 || picks.picked ? <TickSelect align="end" label={t("categoryLabel")} everyWord={t("everyCategory")} choices={picks.all.map((key) => categories.find((one) => one.key === key) ?? { key, label: key })} ticked={picks.ticked} onChange={picks.set} /> : null}
        </div>
      )}
      sort={order.tableSort}
      onRowClick={byCategory ? undefined : (row) => void openProduct(row)}
      empty={{ icon: <ShoppingBag className="h-8 w-8 text-muted/30" />, label: settled ? t("noMatch") : picks.picked || shows.picked ? tl("noTicked") : t("empty") }}
      footer={paged.footer}
      columns={[
        {
          key: "name",
          header: byCategory ? t("columns.category") : t("columns.product"),
          sortable: true,
          className: CUT_COLUMN.first,
          cell: (row: Shown) => (
            <span className="flex min-w-0 flex-col">
              <span className="flex min-w-0 gap-0.5 text-[13px] text-foreground" title={row.name}>
                <span className="truncate whitespace-pre">{apart.get(row.name)?.start ?? row.name}</span>
                {apart.has(row.name) ? <span className="shrink-0 whitespace-pre">{apart.get(row.name)?.end}</span> : null}
              </span>
              {!byCategory && row.category && !/^\(.*\)$/.test(row.category) ? <span className="block truncate text-[12px] text-muted">{row.category}</span> : null}
            </span>
          ),
        },
        { key: "itemsBought", header: <span title={t("columns.boughtTitle")}>{t("columns.bought")}</span>, align: "right", sortable: true, cell: (row: Shown) => <FigureCell value={row.itemsBought} /> },
        {
          key: "share",
          header: <span title={t("columns.shareTitle")}>{t("columns.share")}</span>,
          align: "right",
          sortable: true,
          // The bar against the largest share on the page, beside its figure (Anthony, 2026-11-02: "i really love this").
          cell: (row: Shown) => (
            <div className="flex items-center justify-end gap-2">
              <Meter value={most > 0 ? row.share / most : 0} className="w-16 shrink-0" />
              <span className="w-12 shrink-0 text-right font-mono text-[12px] text-secondary">{formatPercent(row.share)}</span>
            </div>
          ),
        },
        { key: "itemsAdded", header: <span title={t("columns.addedTitle")}>{t("columns.added")}</span>, align: "right", sortable: true, cell: (row: Shown) => <FigureCell value={row.itemsAdded} /> },
      ]}
    />
  );
}

/** Every product or category, in the order on screen, as CSV: read a part at a time when pressed. */
function ProductsDownload({ args, host }: {
  args: Parameters<typeof useSiteListPage<typeof api.googleAnalyticsProductReads.analyticsProductList>>[1];
  host: string;
}) {
  const t = useTranslations("googleAnalytics.products.table");
  const convex = useConvex();
  const { run, isBusy } = useAdminAction({ scope: "google-analytics-products-download" });
  if (args === "skip") return null;
  return (
    <DownloadButton
      label={t("download")}
      busyLabel={t("downloading")}
      busy={isBusy()}
      onClick={async () => {
        const outcome = await run(() => readListInParts((part) => convex.query(api.googleAnalyticsProductReads.analyticsProductListAll, { ...args, part })), { fallbackMessage: t("downloadFailed") });
        if (!outcome.ok) return;
        const byCategory = args.view === "categories";
        const headers = [
          byCategory ? t("columns.category") : t("columns.product"), ...(byCategory ? [] : [t("columns.category")]),
          t("csv.itemsBought"), t("csv.itemsAdded"), t("csv.itemsLeft"), t("csv.share"), t(byCategory ? "csv.categoryBoughtBefore" : "csv.itemsBoughtBefore"),
        ];
        const rows = outcome.data.map((row) => [
          row.name, ...(byCategory ? [] : [row.category]), row.itemsBought, row.itemsAdded, row.itemsLeft, Math.round(row.share * 1000) / 10, row.itemsBoughtBefore,
        ]);
        saveTextFile(toCsv(headers, rows), `${host}-google-analytics-${byCategory ? "product-categories" : "products"}.csv`);
      }}
    />
  );
}
