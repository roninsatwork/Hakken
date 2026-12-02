"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useRouter } from "next/navigation";
import { ArrowUpRight, Gauge, Globe } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { CHART_SERIES_ORANGE } from "@/src/ui/components/charts/chartPalette";
import { BarsCard } from "@/src/ui/components/screens/BarsCard";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { formatExactGBP } from "@/src/lib/currency";
import { ListTable } from "@/src/ui/components/screens/ListTable";
import { Notice } from "@/src/ui/components/screens/Notice";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { matchesSearchTerm, paginateItems } from "@/src/ui/components/screens/pagination";
import { CUT_COLUMN, RecordLinkCell } from "../sites/_components/SiteCells";
import { MarkedHost } from "../sites/_components/SiteMark";
import { useSiteSortedList, type SiteSortColumns } from "../sites/_components/useSiteSort";
import { NOT_TIED, UsageFrame } from "./_components/UsageFrame";
import { useUsageMonth, useUsageWords, type UsageWords } from "./_components/usageWords";

/**
 * Usage → Overview, the first screen (docs/plans/active/usage-for-clients-plan-2026-11-23.md, row 1, Way 2 on the
 * "Usage for your clients" canvas): what the month used, what's left and next month's credits; the credits each day;
 * and each website's credits beside the month before. Client words, nothing an admin reads: "customers are not that
 * sophisticated so it has to be super simple to use and understand" (Anthony, 2026-11-23).
 */

type Summary = NonNullable<FunctionReturnType<typeof api.creditUsage.usageSummary>>;
type WebsiteRow = Summary["websites"][number];

/** A website row's key in the menu and By website's address. */
const keyOf = (row: WebsiteRow) => row.website?.websiteId ?? NOT_TIED;

export default function UsageOverviewPage() {
  const words = useUsageWords();
  const { month, withMonth } = useUsageMonth();
  const summary = useQuery(api.creditUsage.usageSummary, { month });

  return (
    <UsageFrame
      current="overview"
      header={<PageHeader divider icon={<Gauge className="h-6 w-6 text-brand" />} title={words.t("title")} description={words.t("description")} />}
    >
      {summary === null ? <Notice>{words.t("noCompany")}</Notice> : (
        <>
          {summary && summary.owed > 0 && !summary.packs ? <Notice tone="warning">{words.t("owed", { owed: words.number(summary.owed) })}</Notice> : null}
          {summary?.packs ? <PacksNotice packs={summary.packs} words={words} /> : null}
          <Boxes summary={summary} words={words} />
          <EachDay summary={summary} words={words} />
          <WebsitesTable summary={summary} words={words} withMonth={withMonth} />
          <div className="flex flex-wrap items-center gap-6">
            <SeeLink href={withMonth("/app/usage/statement")}>{words.t("overview.seeStatement")}</SeeLink>
            <SeeLink href="/app/usage/coming-up">{words.t("overview.seeComingUp")}</SeeLink>
          </div>
        </>
      )}
    </UsageFrame>
  );
}

function SeeLink({ href, children }: { href: string; children: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1.5 text-[13px] text-secondary hover:text-foreground">
      {children}
      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
    </Link>
  );
}

/** Used in the month, with the month before under it; what's left now; next month's credits. A past month says what ended unused. */
function Boxes({ summary, words }: { summary: Summary | undefined; words: UsageWords }) {
  if (!summary) {
    return (
      <FigureRow columns={3}>
        <Figure label={words.t("overview.used", { month: "" })} value="…" />
        <Figure emphasis label={words.t("overview.leftNow")} value="…" />
        <Figure label={words.t("overview.nextMonth")} value="…" />
      </FigureRow>
    );
  }
  // What's still being counted, a collection under way, is counted in (finish-off-plan.md, item 4).
  const used = summary.used + summary.counting;
  if (summary.packs) return <PackBoxes summary={summary} packs={summary.packs} used={used} words={words} />;
  const lastDay = summary.endsAt - 1;
  const current = summary.today !== null;
  return (
    <FigureRow columns={3}>
      <Figure
        label={words.t("overview.used", { month: words.monthName(summary.month) })}
        value={words.number(used)}
        detail={words.t("overview.usedBefore", { credits: words.number(summary.previous.used), month: words.monthName(summary.previous.month) })}
      />
      {current ? (
        <Figure
          emphasis
          label={words.t("overview.leftNow")}
          value={words.number(Math.max(0, summary.plan.left - summary.counting))}
          detail={words.t("overview.leftEnds", { date: words.dayMonth(lastDay) })}
        />
      ) : (
        <Figure
          emphasis
          label={words.t("figures.endedUnused")}
          value={words.number(Math.max(0, summary.plan.granted - summary.used))}
          detail={words.t("figures.endedOn", { date: words.dayMonth(lastDay) })}
        />
      )}
      {current ? (
        <Figure label={words.t("overview.nextMonth")} value={words.number(summary.nextPlan)} detail={words.t("overview.nextComes", { date: words.dayMonth(summary.endsAt) })} />
      ) : (
        <Figure label={words.t("overview.cameIn")} value={words.number(summary.plan.granted)} detail={words.t("overview.cameInOn", { month: words.monthName(summary.month), date: words.dayMonth(summary.startsAt) })} />
      )}
    </FigureRow>
  );
}

/**
 * A company on a plan (plans-and-credit-packs-plan-2026-12-02.md, the Usage board): used in the month; what's left now
 * and when more come; its monthly pack, which opens Credits.
 */
function PackBoxes({ summary, packs, used, words }: { summary: Summary; packs: NonNullable<Summary["packs"]>; used: number; words: UsageWords }) {
  return (
    <FigureRow columns={3}>
      <Figure
        label={words.t("overview.used", { month: words.monthName(summary.month) })}
        value={words.number(used)}
        detail={words.t("overview.usedBefore", { credits: words.number(summary.previous.used), month: words.monthName(summary.previous.month) })}
      />
      <Figure
        emphasis
        label={words.t("overview.leftNow")}
        value={words.number(Math.max(0, packs.leftNow - summary.counting))}
        detail={packs.monthlyPack ? words.t("overview.moreCome", { credits: words.number(packs.monthlyPack.credits), date: words.dayMonth(packs.nextPackAt) }) : null}
      />
      <Figure
        label={words.t("overview.monthlyPack")}
        value={packs.monthlyPack ? words.number(packs.monthlyPack.credits) : words.t("overview.noPack")}
        named={!packs.monthlyPack}
        detail={packs.monthlyPack ? words.t("overview.packDetail", { price: formatExactGBP(packs.monthlyPack.priceGBP) }) : null}
        href="/app/usage/credits"
        arrow={false}
      />
    </FigureRow>
  );
}

/**
 * Running low or run out: what happens, and where more come from. Low is under 30% of a monthly pack, as the approved
 * Usage board warns at 144 of a 500 pack (plans-and-credit-packs-plan-2026-12-02.md).
 */
/** The share of a monthly pack left under which Usage warns that credits are running low. */
const LOW_SHARE = 0.3;

function PacksNotice({ packs, words }: { packs: NonNullable<Summary["packs"]>; words: UsageWords }) {
  const seePacks = <Link href="/app/usage/credits" className="px-3 py-1.5 rounded-[8px] border border-border-dim bg-white/[0.03] text-[12px] font-medium text-secondary hover:text-foreground hover:bg-white/[0.06] transition-all">{words.t("overview.seePacks")}</Link>;
  if (packs.leftNow <= 0) {
    // With no monthly pack, nothing comes on the 1st: the company asks for one.
    return (
      <Notice tone="warning" action={seePacks}>
        {packs.monthlyPack ? words.t("overview.ranOut", { date: words.dayMonth(packs.nextPackAt) }) : words.t("overview.ranOutNoPack")}
      </Notice>
    );
  }
  const low = packs.monthlyPack ? packs.leftNow < packs.monthlyPack.credits * LOW_SHARE : false;
  if (!low) return null;
  return <Notice tone="warning" action={seePacks}>{words.t("overview.low", { date: words.dayMonth(packs.nextPackAt) })}</Notice>;
}

/** The credits used each day of the month, as bars, the day named in full on hover. */
function EachDay({ summary, words }: { summary: Summary | undefined; words: UsageWords }) {
  const counting = summary?.counting ?? 0;
  const today = summary?.today ?? null;
  const rows = summary?.byDay.map((credits, index) => {
    const at = summary.startsAt + index * 86_400_000 + 12 * 3_600_000;
    return { label: String(index + 1), day: words.weekday(at), credits: credits + (today !== null && index === today - 1 ? counting : 0) };
  }) ?? [];
  const credits = words.t("websites.columns.credits");
  return (
    <BarsCard
      title={words.t("overview.eachDay")}
      hint={words.t("overview.eachDayHint", { month: summary ? words.monthName(summary.month) : "" })}
      exportName="usage-each-day"
      host="usage"
      waiting={summary === undefined ? undefined : null}
      controls={[]}
      rows={rows}
      series={[{ key: "credits", name: credits, colour: CHART_SERIES_ORANGE }]}
      figure={credits}
      csvHeading={words.t("overview.day")}
      upright
      // Hover, not labels (chart standards): the day in full, "Thursday 5 November".
      labels={() => null}
      readout={({ row }) => ({
        heading: String(row.day),
        columns: [{ key: "figure", label: credits, tone: "band" }],
        rows: [{ key: "credits", name: credits, colour: CHART_SERIES_ORANGE, cells: { figure: { text: words.number(Number(row.credits)) } } }],
      })}
      anything={rows.some((row) => row.credits !== 0)}
      empty={words.t("nothingYet")}
    />
  );
}

type WebsiteSortKey = "name" | "credits" | "before";

/** Each website the month's credits went on, and work tied to none, beside the month before. Each opens its charges. */
function WebsitesTable({ summary, words, withMonth }: { summary: Summary | undefined; words: UsageWords; withMonth: (href: string) => string }) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const hrefOf = (row: WebsiteRow) => withMonth(`/app/usage/websites?website=${keyOf(row)}`);
  const nameOf = (row: WebsiteRow) => row.website?.host ?? words.t("websites.none");
  const found = summary?.websites.filter((row) => matchesSearchTerm(search, [nameOf(row)]));
  // By its headings, over the whole list; work tied to no website last whatever the order.
  const sortColumns: SiteSortColumns<WebsiteRow, WebsiteSortKey> = {
    name: { value: (row) => row.website?.host ?? null, first: "asc" },
    credits: { value: (row) => row.credits + row.counting, first: "desc" },
    before: { value: (row) => row.previousCredits, first: "desc" },
  };
  const { rows, tableSort } = useSiteSortedList(found, sortColumns, {
    opening: "credits",
    name: (row) => row.website?.host ?? "",
    group: (row) => (row.website ? 0 : 1),
    table: "usageWebsites",
  });
  const paged = paginateItems(rows ?? [], page);
  return (
    <ListTable<WebsiteRow>
      noun="websites"
      title={words.t("websites.title")}
      description={words.t("overview.websitesHint")}
      rows={rows === undefined ? undefined : paged.items}
      rowKey={keyOf}
      onRowClick={(row) => router.push(hrefOf(row))}
      search={{ value: search, onChange: (next) => { setSearch(next); setPage(1); }, placeholder: words.t("websites.search") }}
      sort={{ ...tableSort, onSort: (key) => { tableSort.onSort(key); setPage(1); } }}
      empty={{ icon: <Globe className="h-8 w-8 text-muted/30" />, label: search ? words.t("websites.noMatch") : words.t("websites.empty") }}
      footer={{ mode: "paged", page: paged.page, totalPages: paged.totalPages, totalCount: paged.totalItems, pageSize: paged.pageSize, isLoading: summary === undefined, onPageChange: setPage }}
      columns={[
        {
          key: "name",
          header: words.t("websites.columns.website"),
          sortable: true,
          className: `${CUT_COLUMN.first} min-w-[160px]`,
          cell: (row) => (
            <RecordLinkCell href={hrefOf(row)} hover={nameOf(row)}>
              {row.website
                ? <MarkedHost host={row.website.host} owned={row.website.relationship === "owned"} iconUrl={row.website.iconUrl} />
                : <span className="block truncate text-secondary">{nameOf(row)}</span>}
            </RecordLinkCell>
          ),
        },
        { key: "credits", header: words.t("websites.columns.credits"), align: "right", sortable: true, cell: (row) => <span className="font-mono text-[12px] tabular-nums text-foreground">{words.number(row.credits + row.counting)}</span> },
        {
          key: "before",
          header: summary ? words.monthName(summary.previous.month) : "",
          align: "right",
          sortable: true,
          cell: (row) => <span className="font-mono text-[12px] tabular-nums text-secondary">{words.number(row.previousCredits)}</span>,
        },
      ]}
    />
  );
}
