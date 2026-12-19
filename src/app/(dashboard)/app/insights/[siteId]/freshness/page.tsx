"use client";

import { useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useConvex, useQuery } from "convex/react";
import { History } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { ukDay } from "@/convex/utils/calendarPeriods";
import { AGES, LONG_TAIL_WORDS, type Age } from "@/convex/utils/freshness";
import { freshnessEye } from "@/convex/utils/sees/eyeData/freshness";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { Change } from "@/src/ui/components/screens/Change";
import { DataTable, type DataTableColumn } from "@/src/ui/components/screens/DataTable";
import { DatesMenu } from "@/src/ui/components/screens/DatesMenu";
import { DownloadButton, saveTextFile } from "@/src/ui/components/screens/DownloadButton";
import { HakkenSees } from "@/src/ui/components/screens/HakkenSees";
import { ImpsHeading } from "@/src/ui/components/screens/ImpsHeading";
import { Notice } from "@/src/ui/components/screens/Notice";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { PageLinkCell } from "../../../sites/_components/SiteCells";
import { formatDay, formatDayInWords, formatNumber } from "../../../sites/_components/siteFormat";
import { useCalendarPeriod } from "../../../sites/_components/useCalendarPeriod";
import { useSiteListPage } from "../../../sites/_components/useSitePagedTable";
import { useSiteSearch, useSiteTicks } from "../../../sites/_components/useSiteParam";
import { useSiteSort } from "../../../sites/_components/useSiteSort";
import { AGE_KEY } from "../../_components/freshness/freshnessHrefs";
import { FreshnessBoxes, FreshnessChart, agesOffered, type FreshnessRead } from "../../_components/freshness/FreshnessParts";
import { useListLinks, usePartHref } from "../../_components/pages/pagesHrefs";
import { useComparedNames, useDayWithYear, useInsightsHost } from "../../_components/pages/PagesWords";

type Sort = "page" | "changed" | "clicks" | "move" | "impressions" | "longTail";
/** Each heading's first press: the page A to Z, the oldest first, every figure the most first. */
const FIRSTS: Readonly<Record<Sort, "asc" | "desc">> = { page: "asc", changed: "asc", clicks: "desc", move: "desc", impressions: "desc", longTail: "desc" };
/** The screen's key in the eye's list (`convex/utils/sees/screenEntries/insights.ts`). */
const EYE = "insights.freshness";
/** Old pages the eye's steps may open: those it reads the words of. */
const OLD_LINKED = 3;
const NOTICES = { NO_SITEMAP: "noSitemap", NOT_READ: "notRead", NOT_OPENED: "notOpened", NO_DATES: "noDates" } as const;

const NARROW = "w-px whitespace-nowrap";
const mono = (value: string) => <span className="font-mono text-[12px]">{value}</span>;
const head = (words: string, hover: string) => <span title={hover}>{words}</span>;

/**
 * Insights → Freshness (docs/plans/active/sitemap-and-freshness-plan-2026-12-18.md, step 7; the canvas's boards Freshness,
 * Bulk and NoDates): when each page of a website last changed, by the date in its sitemap, and which old ones people still
 * find on Google. The clicks and impressions are Insights → Pages' own for the same dates. A row opens the page's own page
 * in Insights. Nothing on it says what to do: that's the eye's, when it's pressed.
 */
export default function InsightsFreshnessPage() {
  const t = useTranslations("insights.freshness");
  const tPages = useTranslations("insights.pages");
  const router = useRouter();
  const convex = useConvex();
  const { siteId } = useParams<{ siteId: string }>();
  const id = siteId as Id<"companyWebsites">;
  const host = useInsightsHost(siteId);
  const links = useListLinks(siteId);
  const partHref = usePartHref();
  const dayWithYear = useDayWithYear();
  const download = useAdminAction({ scope: "insights-freshness-download" });
  const [period, setPeriod] = useCalendarPeriod();
  const [search, setSearch, settled] = useSiteSearch();
  const [ageTicks, setAges] = useSiteTicks(AGE_KEY);
  // The boxes, the chart and the eye have a read of their own, so the table can be sorted, searched and ticked with them
  // standing still. While other dates' figures are on their way the last ones stay, under their own dates.
  const answer = useQuery(api.insightsFreshness.freshnessFigures, { siteId: id, period });
  const [held, setHeld] = useState<{ siteId: string; period: typeof period; read: FreshnessRead } | null>(null);
  if (answer && held?.read !== answer) setHeld({ siteId, period, read: answer });
  const kept = held?.siteId === siteId ? held : null;
  const read = answer ?? (answer === undefined ? kept?.read : undefined);
  const shownPeriod = answer ? period : kept?.period ?? period;
  // A website whose pages have no dates opens on its clicks: there's no oldest to lead with.
  const undated = read !== undefined && read.dates !== "DATED";
  const order = useSiteSort(FIRSTS, undated ? "clicks" : "changed");
  const ages = ageTicks?.filter((age): age is Age => (AGES as readonly string[]).includes(age));
  const ask = { siteId: id, period, ...(settled ? { search: settled } : {}), ...(ages ? { ages } : {}), sort: order.key, direction: order.direction };
  const list = useSiteListPage(api.insightsFreshness.freshnessList, ask);
  const names = useComparedNames(shownPeriod, read?.span ?? null);
  const google = read?.searchConsole === true && read.span !== null;
  const offered = read ? agesOffered(read) : [];
  const dated = read?.dates === "DATED";

  const eye = useMemo(() => (read && dated ? freshnessEye(
    { ages: read.ages, oldMost: read.oldMost, oldFell: read.oldFell, bulkDays: read.bulkDays, searchConsole: google, comparable: read.before !== null, longTailKept: read.longTailKept },
    { website: host, dates: names.now, datesBefore: names.before, today: ukDay(), nameOf: (age) => t(`ages.${age}`), dayOf: dayWithYear },
  ) : null), [read, dated, google, host, names.now, names.before, t, dayWithYear]);
  const eyeLinks = read ? [
    { label: t("table.title"), href: partHref("pages") },
    ...read.oldMost.slice(0, OLD_LINKED).map((page) => ({ label: t("eyePage", { page: page.page }), href: links.page(page.key) })),
  ] : [];

  type Row = NonNullable<typeof list.pageRows>[number];
  const figure = (key: Sort, value: (row: Row) => number | null, header: React.ReactNode): DataTableColumn<Row> => ({ key, header, sortable: true, align: "right", className: NARROW, cell: (row) => mono(formatNumber(value(row))) });
  const columns: DataTableColumn<Row>[] = [
    { key: "page", header: t("table.page"), sortable: true, className: "w-full max-w-0 min-w-[160px]", cell: (row) => <PageLinkCell href={links.page(row.key)} page={row.page} /> },
    {
      key: "changed",
      header: head(t("table.changed"), read?.readDay ? t("table.changedHover", { day: formatDayInWords(read.readDay) }) : t("table.changedHoverNone")),
      sortable: true, align: "right", className: NARROW,
      cell: (row) => (row.changed ? mono(formatDay(row.changed)) : <span className="text-[12px] text-muted">{t("table.noDate")}</span>),
    },
    ...(google ? [
      figure("clicks", (row) => row.clicks, head(t("table.clicks"), t("table.clicksHover"))),
      // With nothing kept for the dates before there's no move to show, on Last 12 months most often.
      ...(read?.before ? [{ key: "move", header: head(t("table.move"), t("table.moveHover", { before: names.before })), sortable: true, align: "right" as const, className: NARROW, cell: (row: Row) => <Change by={row.move} format={formatNumber} /> }] : []),
      figure("impressions", (row) => row.impressions, <ImpsHeading />),
      figure("longTail", (row) => row.longTail, head(t("table.longTail"), t("table.longTailHover", { words: LONG_TAIL_WORDS }))),
    ] : []),
  ];

  const onDownload = async () => {
    const headers = { page: t("table.page"), changed: t("table.changed"), clicks: t("table.clicks"), move: t("table.move"), impressions: t("table.impressions"), longTail: t("table.longTail") };
    const outcome = await download.run(() => convex.query(api.insightsFreshness.freshnessFile, { ...ask, headers }), { fallbackMessage: t("table.downloadFailed") });
    if (outcome.ok) saveTextFile(outcome.data, `${host || "site"}-freshness${read?.span ? `-${read.span.from}-to-${read.span.to}` : ""}.csv`);
  };

  return (
    <div className="flex flex-col gap-9 pb-8">
      {eye ? <HakkenSees says={[]} steps={[]} advice={EYE} page={{ screen: EYE, siteId: id, data: eye, links: eyeLinks }} /> : null}
      <PageHeader
        icon={<History className="h-6 w-6 text-brand" />}
        title={t("title")}
        description={t(read && !read.searchConsole ? "descriptionNoGoogle" : "description", { host })}
        action={read && !read.searchConsole ? undefined : <DatesMenu value={{ period }} newest={read?.newest ?? null} custom={false} onChange={(choice) => setPeriod(choice.period)} />}
        divider
      />
      {list.preparing ? <Notice>{tPages("preparing", { host })}</Notice> : null}
      {read && read.dates !== "DATED" ? <Notice tone="warning">{t(`notices.${NOTICES[read.dates]}`, { host })}</Notice> : null}
      {read?.searchConsole && !read.span ? <Notice>{t("notices.noFigures")}</Notice> : null}
      {read && dated ? (
        <>
          <FreshnessBoxes read={read} before={names.before} />
          <FreshnessChart read={read} host={host} dates={names.now} />
        </>
      ) : null}
      <div id="pages" className="scroll-mt-20">
        <DataTable
          rows={list.pageRows}
          rowKey={(row) => row.key}
          onRowClick={(row) => router.push(links.page(row.key))}
          search={{ value: search, onChange: setSearch, placeholder: t("table.search") }}
          filters={offered.length > 1 && dated ? (
            <TickSelect align="end" label={t("table.changed")} choices={offered.map((age) => ({ key: age, label: t(`ages.${age}`) }))} ticked={ages ?? offered} onChange={setAges} everyWord={t("table.anyTime")} />
          ) : undefined}
          cardHeader={<TableBar footer={list.footer} noun="pages" title={t("table.title")} actions={<DownloadButton label={t("table.download")} busyLabel={t("table.downloading")} busy={download.isBusy()} disabled={!list.pageRows?.length} onClick={onDownload} />} />}
          empty={{ icon: <History className="h-8 w-8 text-muted/30" />, label: t("table.noMatch") }}
          footer={list.footer}
          sort={order.tableSort}
          columns={columns}
        />
      </div>
    </div>
  );
}
