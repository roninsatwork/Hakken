"use client";

import { useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ListChecks } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { pathOfUrl } from "@/convex/utils/urlParts";
import { DataTable, type DataTableColumn } from "@/src/ui/components/screens/DataTable";
import { DatesMenu } from "@/src/ui/components/screens/DatesMenu";
import { Notice } from "@/src/ui/components/screens/Notice";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { tickColumn } from "@/src/ui/components/screens/TableTicks";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { MOST_TICKED, useTickedRows } from "../../../_components/useTickedRows";
import { RecordLinkCell } from "../../../sites/_components/SiteCells";
import { formatNumber } from "../../../sites/_components/siteFormat";
import { useCalendarPeriod } from "../../../sites/_components/useCalendarPeriod";
import { useSiteListPage } from "../../../sites/_components/useSitePagedTable";
import { useSiteSearch, useSiteTicks } from "../../../sites/_components/useSiteParam";
import { useSiteSort } from "../../../sites/_components/useSiteSort";
import { PagesChart } from "../../_components/pages/PagesChart";
import { useListLinks } from "../../_components/pages/pagesHrefs";
import { scrolledWords, useAgainst, useComparedNames, useInsightsHost } from "../../_components/pages/PagesWords";

type Sort = "page" | "clicks" | "visits" | "conversions" | "scrolled" | "cited";
/** Each heading's first press: the page A to Z, every figure the most first. */
const FIRSTS: Readonly<Record<Sort, "asc" | "desc">> = { page: "asc", clicks: "desc", visits: "desc", conversions: "desc", scrolled: "desc", cited: "desc" };
/** The list starts on the pages tracked in Search Console alone (Anthony, 15 December 2026: "auto filter by tracked"). */
const OPENING_TRACKED: readonly ("TRACKED" | "NOT")[] = ["TRACKED"];
const TRACKING = ["TRACKED", "NOT"] as const;
const GOOGLE = ["IN", "OUT"] as const;
/** A page no classification catches: its value in the Kind filter (`NOT_SORTED_VALUE` in convex/insightsPagesRead.ts). */
const NOT_SORTED = "none";
/** The pages drawn on the chart when the list first opens: its first three, as the drawing has them. */
const OPENING_TICKED = 3;

const NARROW = "w-px whitespace-nowrap";
const mono = (value: string) => <span className="font-mono text-[12px]">{value}</span>;
const head = (words: string, hover: string) => <span title={hover}>{words}</span>;
const only = <Choice extends string>(ticks: readonly string[], allowed: readonly Choice[]) => ticks.filter((tick): tick is Choice => (allowed as readonly string[]).includes(tick));

/**
 * Insights → Pages (insights-pages-plan-2026-12-15.md; the approved drawing, board Tracked, in
 * docs/plans/assets/insights-tracked-pages/): every page on the website with a figure from each section, one row each.
 * It opens on the pages tracked in Search Console; tracking itself stays in Search Console. Ticking rows draws them,
 * added together, on the chart above. Each row opens the page's own page. A section switched off leaves out its
 * columns and its chart lines.
 */
export default function InsightsPagesPage() {
  const t = useTranslations("insights.pages");
  const tc = useTranslations("sites.common");
  const router = useRouter();
  const { siteId } = useParams<{ siteId: string }>();
  const id = siteId as Id<"companyWebsites">;
  const host = useInsightsHost(siteId);
  const links = useListLinks(siteId);
  const [period, setPeriod] = useCalendarPeriod();
  const [against, setAgainst] = useAgainst();
  const [search, setSearch, settled] = useSiteSearch();
  const [trackedTicks, setTracked] = useSiteTicks("tracked");
  const [kindTicks, setKinds] = useSiteTicks("kind");
  const [googleTicks, setGoogle] = useSiteTicks("google");
  const order = useSiteSort(FIRSTS, "clicks");
  const tracked = trackedTicks ? only(trackedTicks, TRACKING) : [...OPENING_TRACKED];

  const [offered, setOffered] = useState<{ kinds: number; checks: boolean } | null>(null);
  const heldKinds = offered?.kinds;
  const checksOn = offered?.checks;
  // The filters the last answer offers: the Kind filter only for a website sorted into classifications, the Google
  // filter only where Search Console's page checks run. Filters not offered are left out of the ask.
  const list = useSiteListPage(api.insightsPages.pagesList, {
    siteId: id,
    period,
    ...(settled ? { search: settled } : {}),
    tracked,
    ...(kindTicks && heldKinds !== 0 ? { kinds: kindTicks } : {}),
    ...(googleTicks && checksOn !== false ? { google: only(googleTicks, GOOGLE) } : {}),
    sort: order.key,
    direction: order.direction,
  });
  const answer = list.result;
  const sections = answer?.sections;
  // Adjusted during render, as React recommends: what the newest answer offers, for the next ask.
  if (answer && (offered?.kinds !== answer.kinds.length || offered.checks !== answer.sections.indexChecks)) setOffered({ kinds: answer.kinds.length, checks: answer.sections.indexChecks });
  const kindChoices = useMemo(() => (answer && answer.kinds.length > 0
    ? [...answer.kinds.map((kind) => ({ key: kind.value, label: kind.label })), { key: NOT_SORTED, label: tc("notSorted") }]
    : []), [answer, tc]);
  const ticks = useTickedRows(t("ticks.limit", { most: MOST_TICKED }), answer ? answer.rows.slice(0, OPENING_TICKED).map((row) => row.key) : null);
  const names = useComparedNames(period, answer?.span ?? null);
  const opening = !settled && trackedTicks === null && kindTicks === null && googleTicks === null;

  type Row = NonNullable<typeof list.pageRows>[number];
  const figure = (key: Sort, value: (row: Row) => string, words: string, hover: string): DataTableColumn<Row> => ({
    key, header: head(words, hover), sortable: true, align: "right", className: NARROW, cell: (row) => mono(value(row)),
  });
  const columns: DataTableColumn<Row>[] = [
    tickColumn<Row>(ticks, { rowKey: (row) => row.key, label: (row) => t("ticks.label", { page: pathOfUrl(row.address) }), heading: t("ticks.heading") }),
    {
      key: "page",
      header: t("columns.page"),
      sortable: true,
      className: "w-full max-w-0 min-w-[160px]",
      cell: (row) => {
        const path = pathOfUrl(row.address);
        return <RecordLinkCell href={links.page(row.key)} cut className="text-[12px] text-info" hover={row.title ? `${row.title} · ${path}` : path}>{path}</RecordLinkCell>;
      },
    },
    figure("clicks", (row) => formatNumber(row.clicks), t("columns.clicks"), t("columns.clicksHover")),
    ...(sections?.analytics ? [
      figure("visits", (row) => formatNumber(row.visits), t("columns.visits"), t("columns.visitsHover")),
      figure("conversions", (row) => formatNumber(row.conversions), t("columns.conversions"), t("columns.conversionsHover")),
    ] : []),
    ...(sections?.clarity ? [figure("scrolled", (row) => scrolledWords(row.scrolled), t("columns.scrolled"), t("columns.scrolledHover"))] : []),
    ...(sections?.generative ? [figure("cited", (row) => formatNumber(row.cited), t("columns.cited"), t("columns.citedHover"))] : []),
  ];

  return (
    <div className="flex flex-col gap-6 pb-8">
      <PageHeader
        icon={<ListChecks className="h-6 w-6 text-brand" />}
        title={t("title")}
        description={t("description", { host })}
        action={<DatesMenu value={{ period }} newest={answer?.newest ?? null} custom={false} onChange={(choice) => setPeriod(choice.period)} />}
        divider
      />
      {list.preparing ? <Notice>{t("preparing", { host })}</Notice> : null}
      <PagesChart
        siteId={id}
        period={period}
        keys={ticks.keys}
        sections={sections}
        host={host}
        names={names}
        against={against}
        onAgainst={setAgainst}
        lead={t("chart.leadTicked")}
        exportName={`${host || "site"}-pages`}
        noPages={t("chart.noPages")}
      />
      <DataTable
        rows={list.pageRows}
        rowKey={(row) => row.key}
        onRowClick={(row) => router.push(links.page(row.key))}
        search={{ value: search, onChange: setSearch, placeholder: t("search") }}
        filters={
          <div className="flex flex-wrap items-center gap-3">
            <TickSelect
              label={t("filters.tracked")}
              choices={[{ key: "TRACKED", label: t("filters.tracked") }, { key: "NOT", label: t("filters.notTracked") }]}
              ticked={tracked}
              onChange={setTracked}
              everyWord={t("filters.everyPage")}
            />
            {kindChoices.length > 0 ? (
              <TickSelect label={t("filters.kind")} choices={kindChoices} ticked={kindTicks ?? kindChoices.map((kind) => kind.key)} onChange={setKinds} everyWord={t("filters.everyKind")} />
            ) : null}
            {sections?.indexChecks ? (
              <TickSelect
                label={t("filters.google")}
                choices={[{ key: "IN", label: t("filters.inGoogle") }, { key: "OUT", label: t("filters.notIndexed") }]}
                ticked={googleTicks ?? [...GOOGLE]}
                onChange={setGoogle}
                everyWord={t("filters.everyPage")}
              />
            ) : null}
          </div>
        }
        cardHeader={<TableBar footer={list.footer} noun="pages" title={t("title")} />}
        empty={{ icon: <ListChecks className="h-8 w-8 text-muted/30" />, label: opening ? t("noneTracked") : t("noMatch") }}
        footer={list.footer}
        sort={order.tableSort}
        columns={columns}
      />
    </div>
  );
}
