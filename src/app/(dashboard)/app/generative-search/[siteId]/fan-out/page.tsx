"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useTranslations } from "next-intl";
import { Telescope } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { CHART_COMPARATOR_GREY, CHART_SERIES_AMBER, CHART_SERIES_BLUE, CHART_SERIES_ORANGE, CHART_SERIES_SLATE, CHART_SERIES_TEAL, CHART_SERIES_VIOLET } from "@/src/ui/components/charts/chartPalette";
import { Checkbox } from "@/src/ui/components/screens/Checkbox";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { NoFigure } from "@/src/ui/components/screens/NoFigure";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { Select } from "@/src/ui/components/screens/Select";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { RecordLinkCell } from "../../../sites/_components/SiteCells";
import { SiteChartCard } from "../../../sites/_components/SiteChartCard";
import { SiteBarChart } from "../../../sites/_components/SiteCharts";
import { ListDownload } from "../../../sites/_components/SiteDownloads";
import { SiteSees } from "../../../sites/_components/SiteSees";
import { formatNumber, toCsv } from "../../../sites/_components/siteFormat";
import { useSiteRecordHref } from "../../../sites/_components/siteRecordLinks";
import { useSite, useSiteId } from "../../../sites/_components/useSite";
import { useSitePager } from "../../../sites/_components/useSitePagedTable";
import { useSiteParam, useSiteSearch } from "../../../sites/_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../../sites/_components/useSiteSort";

type Angle = FunctionReturnType<typeof api.siteAngles.listAngles>["rows"][number];

/** What the searcher wants, in the order the chart stacks it and the menu lists it. */
const INTENTS = ["BUYING", "RESEARCHING", "BRANDED", "IRRELEVANT", "OTHER", "UNJUDGED"] as const;
type Intent = (typeof INTENTS)[number];
const INTENT_COLOURS: Record<Intent, string> = {
  BUYING: CHART_SERIES_ORANGE,
  RESEARCHING: CHART_SERIES_BLUE,
  BRANDED: CHART_SERIES_VIOLET,
  IRRELEVANT: CHART_SERIES_TEAL,
  OTHER: CHART_SERIES_AMBER,
  UNJUDGED: CHART_SERIES_SLATE,
};
const intentOf = (row: Angle): Intent => (INTENTS as readonly string[]).includes(row.intent ?? "") ? row.intent as Intent : "UNJUDGED";

/** Where you rank on Google for a search: the chart's four bars, in the order they read. */
const BANDS = ["top10", "lower", "notTop100", "notChecked"] as const;
type Band = (typeof BANDS)[number];
const bandOf = (row: Angle): Band => (!row.position ? "notChecked" : row.position.value === null ? "notTop100" : row.position.value <= 10 ? "top10" : "lower");

/**
 * The columns that sort (docs/plans/active/sites-table-sorting-plan.md): the search A to Z, what the searcher wants, the
 * most times seen (the order it opens on) and your place, top first, a search not checked last.
 */
const SORTS: SiteSortColumns<Angle, "search" | "intent" | "times" | "place"> = {
  search: { value: (row) => row.queryText, first: "asc" },
  intent: { value: (row) => INTENTS.indexOf(intentOf(row)), first: "asc" },
  times: { value: (row) => row.timesSeen, first: "desc" },
  place: { value: (row) => (row.position ? row.position.value ?? 101 : null), first: "asc" },
};
const queryOf = (row: Angle) => row.queryText;

/**
 * Generative Search → Fan-out queries (docs/plans/active/generative-search-fan-out-plan-2026-11-24.md; Way 3 of
 * `docs/plans/assets/generative-search-fan-out/Way3.dc.html`, picked by Anthony on 24 November 2026): the Google searches
 * AI assistants ran to answer the website's questions, and where it ranks for each. A bar for each place on Google, split
 * by what the searcher wants, then every search, one line a row. The Track tick chooses which are checked on Google every
 * run, up to the website's limit, the same rule as admin's (`siteFanOutTracking.ts`). The question behind a search, its
 * other wordings and the assistants that ran it are on the page each row opens (`keywordAngle`); the download keeps them
 * all. A competitor's searches show without the tick, the chart or a place, which are about the company's own website.
 */
export default function GenerativeFanOutPage() {
  const t = useTranslations("generativeSearch.fanOut");
  const ts = useTranslations("sites.aiSearched");
  const tc = useTranslations("sites.common");
  const siteId = useSiteId();
  const site = useSite();
  const router = useRouter();
  const recordHref = useSiteRecordHref(siteId);
  const answer = useQuery(api.siteAngles.listAngles, { siteId });
  // Fan-out queries' own eye (generative-search-four-pages-plan-2026-11-25.md, F7): the page's answer, with the names its
  // findings speak in.
  const te = useTranslations("generativeSearch.fanOut.eye");
  const eyeData = useMemo(() => (answer ? { ...answer, names: { notRanked: te("notRanked"), top10: te("top10") } } : undefined), [answer, te]);
  const trackQuery = useMutation(api.siteFanOutTracking.trackSiteFanOutQuery);
  const action = useAdminAction({ scope: "site-fan-out-track" });
  const tracking = answer?.tracking ?? null;
  const full = tracking !== null && tracking.count >= tracking.limit;
  const rows = answer?.rows;
  const own = answer?.own ?? false;

  // The chart: how many searches sit at each place on Google, split by what the searcher wants.
  const [intentsTicked, setIntentsTicked] = useState<string[] | null>(null);
  const present = useMemo(() => INTENTS.filter((intent) => (rows ?? []).some((row) => intentOf(row) === intent)), [rows]);
  const intentsShown = intentsTicked ?? present;
  const chartRows = useMemo(() => BANDS.map((band) => ({
    label: t(`chart.bands.${band}`),
    ...Object.fromEntries(present.map((intent) => [intent, (rows ?? []).filter((row) => bandOf(row) === band && intentOf(row) === intent).length])),
  })), [rows, present, t]);

  // The table: every search, narrowed by the search box and the question menu.
  const [search, setSearch, settled] = useSiteSearch();
  const [question, setQuestion] = useSiteParam<string>("question", "");
  const term = settled.toLowerCase();
  const matches = wordStartMatcher(term);
  const matching = rows?.filter((row) => (!matches || matches(row.queryText, row.prompt, ...row.otherWordings)) && (!question || row.prompt === question));
  const { rows: sorted, tableSort } = useSiteSortedList(matching, SORTS, { opening: "times", name: queryOf });
  const pager = useSitePager(sorted, { isLoading: rows === undefined, cut: answer?.cut });
  const questions = [...new Set((rows ?? []).map((row) => row.prompt))].sort();

  const changeTracking = (row: Angle, track: boolean) =>
    void action.run(() => trackQuery({ siteId, prompt: row.prompt, queries: [row.query, ...row.otherWordings], track }), {
      key: `track:${row.key}`,
      fallbackMessage: ts("trackFailed"),
    });

  const trackCell = (row: Angle) => {
    // Full: an empty box cannot be ticked, and says why.
    const reason = !row.tracked && full && tracking ? ts("full", { limit: tracking.limit, query: row.queryText }) : undefined;
    return (
      // The tick is the row's own control: its click must not open the search.
      <span className="flex" title={reason} onClick={(event) => event.stopPropagation()}>
        <Checkbox
          label={row.tracked ? ts("untrackLabel", { query: row.queryText }) : ts("trackLabel", { query: row.queryText })}
          labelHidden
          checked={row.tracked}
          disabled={Boolean(reason) || action.isBusy(`track:${row.key}`)}
          title={reason}
          onChange={(next) => changeTracking(row, next)}
        />
      </span>
    );
  };
  const placeCell = (row: Angle) => {
    if (!row.position) return <span className="whitespace-nowrap text-[12px] text-muted">{t("chart.bands.notChecked")}</span>;
    return row.position.value === null
      ? <span className="whitespace-nowrap text-[12px] text-secondary">{ts("notInTop100")}</span>
      : <span className="font-mono text-[12px]">{formatNumber(row.position.value)}</span>;
  };
  const searchCell = (row: Angle) => <RecordLinkCell cut href={recordHref({ kind: "keyword", keyword: row.query })}>{row.queryText}</RecordLinkCell>;
  const timesCell = (row: Angle) => <span className="font-mono text-[12px]">{formatNumber(row.timesSeen)}</span>;
  const intentCell = (row: Angle) => <TagLabel>{tc(`intents.${intentOf(row)}`)}</TagLabel>;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader icon={<Telescope className="h-5 w-5 text-brand" />} title={t("title")} description={own ? t("description") : ts("descriptionCompetitor")} />
      <SiteSees section="generativeSearch" screen="aiSearched" eye="fanOut" seen={answer?.seen} data={eyeData} />
      {answer && !answer.built ? <p className="text-[12px] text-muted">{ts("notBuilt")}</p> : null}

      {own ? (
        <SiteChartCard
          dated={false}
          title={t("chart.title")}
          hint={t("chart.hint")}
          controls={<TickSelect label={t("chart.intent")} everyWord={t("chart.everyIntent")} changed={false} choices={present.map((intent) => ({ key: intent, label: tc(`intents.${intent}`) }))} ticked={intentsShown} onChange={setIntentsTicked} />}
          exportName={`${site?.host ?? "site"}-fan-out-by-place`}
          csv={() => toCsv(["place", ...present.map((intent) => tc(`intents.${intent}`))], chartRows.map((row) => [row.label, ...present.map((intent) => Number((row as Record<string, unknown>)[intent] ?? 0))]))}
          enoughData={(rows?.length ?? 0) > 0}
        >
          <SiteBarChart
            stacked
            data={chartRows}
            series={present.filter((intent) => intentsShown.includes(intent)).map((intent) => ({ key: intent, name: tc(`intents.${intent}`), colour: INTENT_COLOURS[intent] ?? CHART_COMPARATOR_GREY }))}
            labels={(value) => (value > 0 ? String(value) : null)}
          />
        </SiteChartCard>
      ) : null}

      <DataTable
        rows={pager.pageRows}
        rowKey={(row) => row.key}
        onRowClick={(row) => router.push(recordHref({ kind: "keyword", keyword: row.query }))}
        search={{ value: search, onChange: setSearch, placeholder: t("table.search") }}
        filters={
          <Select chip={{ label: ts("questionFilter"), choice: question || null }} className="max-w-[20rem]" value={question} onChange={setQuestion}>
            <option value="">{ts("anyQuestion")}</option>
            {questions.map((entry) => <option key={entry} value={entry}>{entry}</option>)}
          </Select>
        }
        cardHeader={
          <TableBar
            footer={pager.footer}
            noun="searches"
            title={t("table.title")}
            description={[t("table.description"), own && tracking ? t("table.tracking", { count: tracking.count, limit: tracking.limit }) : null].filter(Boolean).join(" ")}
            actions={
              <ListDownload
                fileName="fan-out-queries"
                rows={sorted}
                columns={[
                  { header: ts("columns.search"), value: (row) => row.queryText },
                  { header: ts("columns.otherWordings"), value: (row) => row.otherWordings.join("; ") },
                  { header: ts("columns.question"), value: (row) => row.prompt },
                  { header: ts("columns.intent"), value: (row) => tc(`intents.${intentOf(row)}`) },
                  { header: ts("columns.engines"), value: (row) => row.engines.join("; ") },
                  { header: ts("columns.times"), value: (row) => row.timesSeen },
                  { header: ts("columns.lastChecked"), value: (row) => row.lastSeenDay },
                  ...(own ? [
                    { header: ts("columns.position"), value: (row: Angle) => row.position?.value ?? null },
                    { header: ts("columns.positionFrom"), value: (row: Angle) => (row.position ? row.position.from : null) },
                    { header: ts("columns.page"), value: (row: Angle) => row.page?.url ?? (row.page ? row.page.verdict : null) },
                  ] : []),
                  { header: ts("columns.tracked"), value: (row) => (row.tracked ? tc("yes") : "") },
                ]}
              />
            }
          />
        }
        empty={{ icon: <Telescope className="h-8 w-8 text-muted/30" />, label: term || question ? ts("noMatch") : ts("empty") }}
        footer={pager.footer}
        sort={tableSort}
        rowClassName={(row) => (row.tracked && own ? "bg-brand/5" : "")}
        // One line a row (the table rule): the question behind a search and the assistants that ran it are on its own page.
        columns={own ? [
          { key: "track", header: <span title={t("table.columns.trackHover")}>{t("table.columns.track")}</span>, className: "w-px", cell: trackCell },
          { key: "search", header: t("table.columns.search"), sortable: true, className: "w-full max-w-0 min-w-[160px]", cell: searchCell },
          { key: "intent", header: <span title={t("table.columns.intentHover")}>{t("table.columns.intent")}</span>, sortable: true, className: "w-px whitespace-nowrap", cell: intentCell },
          { key: "times", header: <span title={t("table.columns.seenHover")}>{t("table.columns.seen")}</span>, align: "right", sortable: true, className: "w-px whitespace-nowrap", cell: timesCell },
          { key: "place", header: <span title={t("table.columns.placeHover")}>{t("table.columns.place")}</span>, align: "right", sortable: true, className: "w-px whitespace-nowrap", cell: placeCell },
        ] : [
          { key: "search", header: t("table.columns.search"), sortable: true, className: "w-full max-w-0 min-w-[160px]", cell: searchCell },
          { key: "intent", header: <span title={t("table.columns.intentHover")}>{t("table.columns.intent")}</span>, sortable: true, className: "w-px whitespace-nowrap", cell: intentCell },
          { key: "times", header: <span title={t("table.columns.seenHover")}>{t("table.columns.seen")}</span>, align: "right", sortable: true, className: "w-px whitespace-nowrap", cell: timesCell },
          { key: "tracked", header: ts("columns.tracked"), className: "w-px whitespace-nowrap", cell: (row) => (row.tracked ? <StatusLabel tone="success">{tc("yes")}</StatusLabel> : <NoFigure />) },
        ]}
      />
    </div>
  );
}
