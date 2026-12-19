"use client";

import type { CardUpdates } from "@/src/ui/components/charts/ChartUpdates";
import { useState, type ReactNode } from "react";
import { FileText } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSystemSettings } from "@/src/context/SystemSettingsContext";
import { ChartCard } from "@/src/ui/components/screens/ChartCard";
import { InSection, SectionBar } from "@/src/ui/components/screens/SectionBar";
import { Change } from "@/src/ui/components/screens/Change";
import type { DataTableColumn } from "@/src/ui/components/screens/DataTable";
import { ListTable } from "@/src/ui/components/screens/ListTable";
import { NoFigure } from "@/src/ui/components/screens/NoFigure";
import type { TableNoun } from "@/src/ui/components/screens/TableBar";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { useSitePager } from "../../../sites/_components/useSitePagedTable";
import { formatNumber } from "../../../sites/_components/siteFormat";
import { useReport } from "./ReportWords";

/**
 * A part's heading, the Executive summary's and the Leaderboards' too: 18px white words (Anthony, 7 December 2026, of
 * the 10.5px grey capitals they were: "these fonts are ... small - are you sure it's accessible"). White on the page is
 * 15.9 to 1, and the line under it 6.1 to 1, past the 4.5 to 1 the web's accessibility standard asks.
 */
export const PART_HEADING = "text-[18px] font-semibold tracking-tight text-foreground";

/** One part of the report: its heading, its one line, then its boxes, chart and details. No outer box. */
export function Part({ id, title, line, children }: { id: string; title: string; line: string; children: ReactNode }) {
  return (
    // Each part opens with its numbered bar, as every page's parts do (Anthony, 17 December 2026: "these section headings
    // need to go into the pages to make a visual separation between the rows"). Its charts keep their plain titles under
    // the bar, as the Dashboard's sections do.
    <section data-part={id} aria-label={title} className="flex flex-col gap-4">
      <SectionBar title={title} description={line} />
      <InSection.Provider value>{children}</InSection.Provider>
    </section>
  );
}

/**
 * One chart on the report: the kit's `ChartCard`, with the caption a downloaded chart carries (the website, the
 * report's dates and the platform's name). It reads the website from the saved report, never Visibility's site read
 * (`SiteChartCard`), so the report opens whether Visibility is on or off.
 */
export function ReportChartCard({ part, title, hint, controls, enoughData = true, emptyText, updates, children }: {
  /** The part's name in the downloaded file. */
  part: string;
  title: string;
  hint?: ReactNode;
  controls?: ReactNode;
  enoughData?: boolean;
  emptyText?: string;
  /** A chart over time's Google updates (`ChartCard`). */
  updates?: CardUpdates;
  children: ReactNode;
}) {
  const { platformName } = useSystemSettings();
  const { host, spans } = useReport();
  return (
    <ChartCard
      title={title}
      hint={hint}
      controls={controls}
      exportName={`${host}-seo-report-${part}`}
      caption={[host, spans.span, platformName].join(" · ")}
      enoughData={enoughData}
      emptyText={emptyText}
      updates={updates}
    >
      {children}
    </ChartCard>
  );
}

// ── The lists under each chart ───────────────────────────────────────────────────────────────────────────────────────

/** A figure column's value: a number or words to sort by, null for none, which always sorts last. */
type Sortable = number | string | null;

export type ListColumn<Row> = { key: string; words: ReactNode; hover: string; value: (row: Row) => Sortable; cell: (row: Row) => ReactNode };

export type ListSpec<Row> = {
  /** The table's own key in the address, so each table on the report keeps its own page. */
  table: string;
  noun: TableNoun;
  title: string;
  search: string;
  rowKey: (row: Row) => string;
  /**
   * The row's name. `page` marks it as a page's address (`pageAddress`), drawn as every screen draws a page with
   * nowhere to go: 12px grey, one line cut with "…", whole on hover (16 December 2026). It opens nothing (R11).
   */
  name: { words: string; hover: string; text: (row: Row) => string; page?: boolean };
  columns: ListColumn<Row>[];
  filter?: { label: string; everyWord: string; choices: { key: string; label: string }[]; of: (row: Row) => string };
};

const NAME_COLUMN = "w-full max-w-0 min-w-[160px]";
const NARROW = "w-px whitespace-nowrap";

/** A figure in a table cell, in the numbers' font. */
export const mono = (text: string) => <span className="font-mono text-[12px] text-foreground">{text}</span>;

/** A figure column, its figure as the page writes numbers. */
export function numberColumn<Row>(key: string, words: ReactNode, hover: string, of: (row: Row) => number | null, format: (value: number) => string = formatNumber): ListColumn<Row> {
  return { key, words, hover, value: of, cell: (row) => { const value = of(row); return value === null ? <NoFigure /> : mono(format(value)); } };
}

/** The move against before, with its arrow: the kit's `Change`, alone in its own column. */
export function upOrDownColumn<Row>(words: string, hover: string, now: (row: Row) => number, before: (row: Row) => number | null): ListColumn<Row> {
  const by = (row: Row) => { const was = before(row); return was === null ? null : Math.round((now(row) - was) * 10) / 10; };
  return { key: "move", words, hover, value: by, cell: (row) => { const move = by(row); return move === null ? <NoFigure /> : <Change by={move} />; } };
}

const compare = (one: Sortable, two: Sortable) => (typeof one === "number" && typeof two === "number" ? one - two : String(one).localeCompare(String(two)));

/**
 * One part's details: the rows it saved, lean (the name and at most five more columns, one line a row, short headings
 * with the full words on hover), its search box and tick list inside the table's box, every heading sorting the whole
 * list, and the Sites tables' pages (Anthony, 7 December 2026: "the table needs pagination in our standard way"). Rows
 * are plain words: nothing on the report opens another page (R11).
 */
export function ReportList<Row>({ spec, rows, cut = false, picker }: { spec: ListSpec<Row>; rows: readonly Row[] | undefined; cut?: boolean; picker?: ReactNode }) {
  const t = useTranslations("insights.reports.table");
  const { filter, columns, name } = spec;
  const [search, setSearch] = useState("");
  const [ticked, setTicked] = useState<string[]>(filter ? filter.choices.map((choice) => choice.key) : []);
  const [sort, setSort] = useState<{ key: string; direction: "asc" | "desc" }>({ key: columns[0]?.key ?? "name", direction: "desc" });
  const valueOf = (row: Row, key: string): Sortable => (key === "name" ? name.text(row) : columns.find((column) => column.key === key)?.value(row) ?? null);
  const words = search.trim().toLowerCase();
  const shown = rows === undefined ? undefined : rows
    .filter((row) => (!filter || ticked.includes(filter.of(row))) && name.text(row).toLowerCase().includes(words))
    .sort((a, b) => {
      const one = valueOf(a, sort.key);
      const two = valueOf(b, sort.key);
      // Blanks last, whichever way the list runs.
      if (one === null || two === null) return one === two ? 0 : one === null ? 1 : -1;
      return sort.direction === "asc" ? compare(one, two) : -compare(one, two);
    });
  // A list past the most one read sends says the full list is longer (`seoReportReads.reportPartRows`).
  const pager = useSitePager(shown, { cut: cut ? (rows?.length ?? null) : null, table: spec.table });
  const onSort = (key: string) => setSort((now) => (now.key === key
    ? { key, direction: now.direction === "desc" ? "asc" : "desc" }
    : { key, direction: key === "name" ? "asc" : "desc" }));
  const tableColumns: DataTableColumn<Row>[] = [
    {
      key: "name",
      header: <span className="whitespace-nowrap" title={name.hover}>{name.words}</span>,
      sortable: true,
      className: NAME_COLUMN,
      cell: (row) => <span title={name.text(row)} className={`block truncate ${name.page ? "text-[12px] text-secondary" : "text-[13px] text-foreground"}`}>{name.text(row)}</span>,
    },
    ...columns.map((column) => ({
      key: column.key,
      header: <span className="whitespace-nowrap" title={column.hover}>{column.words}</span>,
      align: "right" as const,
      sortable: true,
      className: NARROW,
      cell: column.cell,
    })),
  ];
  return (
    <ListTable
      rows={pager.pageRows}
      footer={pager.footer}
      rowKey={spec.rowKey}
      search={{ value: search, onChange: setSearch, placeholder: spec.search }}
      filters={picker || filter ? (
        <>
          {picker}
          {filter ? <TickSelect label={filter.label} everyWord={filter.everyWord} choices={filter.choices} ticked={ticked} onChange={setTicked} /> : null}
        </>
      ) : undefined}
      // No count beside the title (Anthony, 7 December 2026: "i hate all these additional texts you add"). The footer
      // says the total.
      noun={spec.noun}
      counted={false}
      title={spec.title}
      // "Nothing matches" only once a search is typed or a choice unticked: an empty list says it's empty.
      empty={{ icon: <FileText className="h-8 w-8 text-muted/30" />, label: words || (filter && ticked.length < filter.choices.length) ? t("noMatch") : t("none") }}
      sort={{ ...sort, onSort }}
      columns={tableColumns}
    />
  );
}
