"use client";

import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useTranslations } from "next-intl";
import { Pencil, Plus, Telescope, Trash2 } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { generativeFanOutAddPath, generativeFanOutChangePath } from "@/convex/utils/generativeSearchPaths";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { CHART_COMPARATOR_GREY, CHART_SERIES_AMBER, CHART_SERIES_BLUE, CHART_SERIES_ORANGE, CHART_SERIES_SLATE, CHART_SERIES_TEAL, CHART_SERIES_VIOLET } from "@/src/ui/components/charts/chartPalette";
import { useCanWriteHere } from "@/src/ui/components/screens/AccessLevel";
import { Button } from "@/src/ui/components/screens/Button";
import { Checkbox } from "@/src/ui/components/screens/Checkbox";
import { ConfirmationModal } from "@/src/ui/components/screens/ConfirmationModal";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { NoFigure } from "@/src/ui/components/screens/NoFigure";
import { Notice } from "@/src/ui/components/screens/Notice";
import { PageHeader, PagePrimaryAction } from "@/src/ui/components/screens/PageHeader";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { RowActions, RowIconButton } from "@/src/ui/components/screens/Table";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { useEngineLabel } from "@/src/ui/components/seo/engineLabel";
import { RecordLinkCell } from "../../../sites/_components/SiteCells";
import { SiteChartCard } from "../../../sites/_components/SiteChartCard";
import { SiteBarChart } from "@/src/ui/components/charts/SiteCharts";
import { ListDownload } from "../../../sites/_components/SiteDownloads";
import { SiteSees } from "../../../sites/_components/SiteSees";
import { formatNumber, formatNumericDay, toCsv } from "../../../sites/_components/siteFormat";
import { useSiteRecordHref } from "../../../sites/_components/siteRecordLinks";
import { useSite, useSiteId } from "../../../sites/_components/useSite";
import { useSitePager } from "../../../sites/_components/useSitePagedTable";
import { sharedSiteQuery, useSiteParam, useSiteSearch } from "../../../sites/_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../../sites/_components/useSiteSort";

type Answer = FunctionReturnType<typeof api.siteAngles.listAngles>;

/**
 * One row of the table: a search an assistant ran and the ones worded like it, counted once, or a search the company
 * added itself, which no assistant ran and so has no assistants, times or day of its own.
 */
type Row = {
  key: string;
  prompt: string;
  query: string;
  queryText: string;
  otherWordings: string[];
  intent: string | null;
  engines: string[];
  timesSeen: number | null;
  lastSeenDay: string | null;
  tracked: boolean;
  own: boolean;
};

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
const intentOf = (row: Row): Intent => (INTENTS as readonly string[]).includes(row.intent ?? "") ? row.intent as Intent : "UNJUDGED";

/** Run by the assistants, or added by the company itself: the Show menu's two choices. */
const SHOWS = ["RUN", "OWN"] as const;

/**
 * The columns that sort (docs/plans/active/sites-table-sorting-plan.md): the search A to Z, then the most assistants, the
 * most times run (the order it opens on) and the newest day run. A search the company added has none, and sorts last.
 */
const SORTS: SiteSortColumns<Row, "search" | "assistants" | "times" | "lastRun"> = {
  search: { value: (row) => row.queryText, first: "asc" },
  assistants: { value: (row) => (row.own ? null : row.engines.length), first: "desc" },
  times: { value: (row) => row.timesSeen, first: "desc" },
  lastRun: { value: (row) => row.lastSeenDay, first: "desc" },
};
const queryOf = (row: Row) => row.queryText;

function rowsOf(answer: Answer | undefined): Row[] | undefined {
  if (!answer) return undefined;
  return [
    ...answer.rows.map((row) => ({
      key: row.key, prompt: row.prompt, query: row.query, queryText: row.queryText, otherWordings: row.otherWordings, intent: row.intent,
      engines: row.engines, timesSeen: row.timesSeen, lastSeenDay: row.lastSeenDay, tracked: row.tracked, own: false,
    })),
    ...answer.added.map((row) => ({
      key: row.key, prompt: row.prompt, query: row.query, queryText: row.queryText, otherWordings: [], intent: row.intent,
      engines: [], timesSeen: null, lastSeenDay: null, tracked: row.tracked, own: true,
    })),
  ];
}

/**
 * Generative Search → Fan-out queries (docs/plans/active/clients-make-their-own-changes-plan-2026-12-05.md; drawn and
 * approved as `docs/plans/assets/clients-add-their-own/Main.dc.html`, Anthony, 5 December 2026: "Yes, that's it"). The
 * searches every assistant ran for the website's questions (Anthony, 4 December: "all i want is the generative search to
 * be across all ai assistants"), and any the company added itself: a bar for each assistant, split by what the searcher
 * wants, then every search, one line a row. The client adds, changes and deletes searches here, and an undo shows
 * straight after a delete (`siteFanOutChanges.ts`); the Track tick chooses which are checked on Google every month, up to
 * the website's limit (`siteFanOutTracking.ts`). People who can only read see none of those. The question behind a
 * search, its other wordings and where you rank are on the page each row opens. A competitor's searches show without
 * any of them, which are about the company's own website.
 */
export default function GenerativeFanOutPage() {
  const t = useTranslations("generativeSearch.fanOut");
  const ts = useTranslations("sites.aiSearched");
  const tc = useTranslations("sites.common");
  const siteId = useSiteId();
  const site = useSite();
  const router = useRouter();
  const params = useSearchParams();
  const query = sharedSiteQuery(params);
  const recordHref = useSiteRecordHref(siteId);
  const engineLabel = useEngineLabel();
  const canChange = useCanWriteHere();
  const answer = useQuery(api.siteAngles.listAngles, { siteId });
  // Fan-out queries' own eye (generative-search-four-pages-plan-2026-11-25.md, F7): the page's answer, with the names its
  // findings speak in.
  const te = useTranslations("generativeSearch.fanOut.eye");
  const eyeData = useMemo(() => (answer ? { ...answer, names: { notRanked: te("notRanked"), top10: te("top10") } } : undefined), [answer, te]);
  const trackQuery = useMutation(api.siteFanOutTracking.trackSiteFanOutQuery);
  const removeQuery = useMutation(api.siteFanOutChanges.removeSiteFanOutQuery);
  const restoreQuery = useMutation(api.siteFanOutChanges.restoreSiteFanOutQuery);
  const action = useAdminAction({ scope: "site-fan-out" });
  const tracking = answer?.tracking ?? null;
  const full = tracking !== null && tracking.count >= tracking.limit;
  const rows = useMemo(() => rowsOf(answer), [answer]);
  const own = answer?.own ?? false;
  const changes = own && canChange;

  // Every assistant whose searches are kept: Google AI Mode shows none, and Google's AI Overviews only where it's bought.
  const assistants: readonly string[] = useMemo(() => answer?.assistants ?? [], [answer]);

  // The chart: how many searches each assistant ran, split by what the searcher wants.
  const [intentsTicked, setIntentsTicked] = useState<string[] | null>(null);
  const ran = useMemo(() => (rows ?? []).filter((row) => !row.own), [rows]);
  const present = useMemo(() => INTENTS.filter((intent) => ran.some((row) => intentOf(row) === intent)), [ran]);
  const intentsShown = intentsTicked ?? present;
  const chartRows = useMemo(() => assistants.map((engine) => ({
    label: engineLabel(engine),
    ...Object.fromEntries(present.map((intent) => [intent, ran.filter((row) => row.engines.includes(engine) && intentOf(row) === intent).length])),
  })), [assistants, ran, present, engineLabel]);

  // The table: every search, narrowed by the search box and three tick lists. A question named in the address, as the
  // old Sites page forwards it, opens with only that question ticked.
  const [search, setSearch, settled] = useSiteSearch();
  const [opening] = useSiteParam<string>("question", "");
  const [shown, setShown] = useState<string[]>([...SHOWS]);
  const [assistantsTicked, setAssistantsTicked] = useState<string[] | null>(null);
  const [questionsTicked, setQuestionsTicked] = useState<string[] | null>(opening ? [opening] : null);
  const questions = useMemo(() => [...new Set((rows ?? []).map((row) => row.prompt))].sort(), [rows]);
  const everyAssistant = assistantsTicked === null || assistantsTicked.length === assistants.length;
  const term = settled.toLowerCase();
  const matches = wordStartMatcher(term);
  const matching = rows?.filter((row) => (!matches || matches(row.queryText, row.prompt, ...row.otherWordings))
    && shown.includes(row.own ? "OWN" : "RUN")
    && (everyAssistant || row.own || row.engines.some((engine) => assistantsTicked?.includes(engine)))
    && (questionsTicked === null || questionsTicked.includes(row.prompt)));
  const { rows: sorted, tableSort } = useSiteSortedList(matching, SORTS, { opening: "times", name: queryOf });
  const pager = useSitePager(sorted, { isLoading: rows === undefined, cut: answer?.cut });
  const narrowed = Boolean(term) || shown.length < SHOWS.length || !everyAssistant || questionsTicked !== null;

  // A delete, and the undo straight after it.
  const [deleting, setDeleting] = useState<Row | null>(null);
  const [undone, setUndone] = useState<{ row: Row; wasTicked: boolean } | null>(null);
  const confirmDelete = async () => {
    if (!deleting) return;
    const row = deleting;
    const outcome = await action.run(() => removeQuery({ siteId, prompt: row.prompt, query: row.query }), { key: `delete:${row.key}`, fallbackMessage: t("confirm.failed") });
    if (!outcome.ok) return;
    setDeleting(null);
    setUndone({ row, wasTicked: outcome.data.wasTicked });
  };
  const undo = async () => {
    if (!undone) return;
    const outcome = await action.run(() => restoreQuery({ siteId, prompt: undone.row.prompt, query: undone.row.query, ticked: undone.wasTicked }), { key: "undo", fallbackMessage: t("undoFailed") });
    if (outcome.ok) setUndone(null);
  };

  const changeTracking = (row: Row, track: boolean) =>
    void action.run(() => trackQuery({ siteId, prompt: row.prompt, queries: [row.query, ...row.otherWordings], track }), {
      key: `track:${row.key}`,
      fallbackMessage: ts("trackFailed"),
    });

  const none = () => <span className="text-[12px] text-muted" title={t("table.addedByYou")}>–</span>;
  const trackCell = (row: Row) => {
    // Full: an empty box cannot be ticked, and says why.
    const reason = !row.tracked && full && tracking ? ts("full", { limit: tracking.limit, query: row.queryText }) : undefined;
    return (
      // The tick is the row's own control: its click must not open the search.
      <span className="flex" title={reason} onClick={(event) => event.stopPropagation()}>
        <Checkbox
          label={row.tracked ? t("table.untrackLabel", { query: row.queryText }) : t("table.trackLabel", { query: row.queryText })}
          labelHidden
          checked={row.tracked}
          disabled={Boolean(reason) || action.isBusy(`track:${row.key}`)}
          title={reason}
          onChange={(next) => changeTracking(row, next)}
        />
      </span>
    );
  };
  const searchCell = (row: Row) => <RecordLinkCell cut href={recordHref({ kind: "keyword", keyword: row.query })}>{row.queryText}</RecordLinkCell>;
  const assistantsCell = (row: Row) => (row.own
    ? none()
    : <span className="font-mono text-[12px]" title={row.engines.map(engineLabel).join(", ")}>{formatNumber(row.engines.length)}</span>);
  const timesCell = (row: Row) => (row.timesSeen === null ? none() : <span className="font-mono text-[12px]">{formatNumber(row.timesSeen)}</span>);
  const lastRunCell = (row: Row) => (row.lastSeenDay === null
    ? none()
    : <span className="block truncate font-mono text-[12px] text-foreground">{formatNumericDay(row.lastSeenDay)}</span>);
  const actionsCell = (row: Row) => (
    <RowActions alwaysVisible>
      <RowIconButton label={t("table.change", { query: row.queryText })} navigates onClick={() => router.push(`${generativeFanOutChangePath(siteId, row.prompt, row.query)}${query.replace(/^\?/, "&")}`)}>
        <Pencil className="h-4 w-4" />
      </RowIconButton>
      <RowIconButton label={t("table.delete", { query: row.queryText })} onClick={() => setDeleting(row)}>
        <Trash2 className="h-4 w-4" />
      </RowIconButton>
    </RowActions>
  );
  const head = (words: string, hover: string) => <span title={hover}>{words}</span>;
  const figures = [
    { key: "search", header: t("table.columns.search"), sortable: true, className: "w-full max-w-0 min-w-[160px]", cell: searchCell },
    { key: "assistants", header: head(t("table.columns.assistants"), t("table.columns.assistantsHover")), align: "right" as const, sortable: true, className: "w-px whitespace-nowrap", cell: assistantsCell },
    { key: "times", header: head(t("table.columns.seen"), t("table.columns.seenHover")), align: "right" as const, sortable: true, className: "w-px whitespace-nowrap", cell: timesCell },
    { key: "lastRun", header: head(t("table.columns.lastRun"), t("table.columns.lastRunHover")), sortable: true, className: "w-px whitespace-nowrap", cell: lastRunCell },
  ];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={<Telescope className="h-5 w-5 text-brand" />}
        title={t("title")}
        description={own ? t("description") : ts("descriptionCompetitor")}
        action={own ? <PagePrimaryAction icon={<Plus className="h-4 w-4" />} onClick={() => router.push(`${generativeFanOutAddPath(siteId)}${query}`)}>{t("add")}</PagePrimaryAction> : undefined}
      />
      <SiteSees section="generativeSearch" screen="aiSearched" eye="fanOut" seen={answer?.seen} data={eyeData} />
      {answer && !answer.built ? <p className="text-[12px] text-muted">{ts("notBuilt")}</p> : null}
      {undone ? (
        <Notice action={<Button variant="quiet" disabled={action.isBusy("undo")} onClick={() => void undo()}>{t("undo")}</Button>}>
          {t("deleted", { query: undone.row.queryText })}
        </Notice>
      ) : null}

      <SiteChartCard
        dated={false}
        title={t("chart.title")}
        hint={t("chart.hint")}
        controls={<TickSelect label={t("chart.intent")} everyWord={t("chart.everyIntent")} changed={false} choices={present.map((intent) => ({ key: intent, label: tc(`intents.${intent}`) }))} ticked={intentsShown} onChange={setIntentsTicked} />}
        exportName={`${site?.host ?? "site"}-fan-out-by-assistant`}
        csv={() => toCsv(["assistant", ...present.map((intent) => tc(`intents.${intent}`))], chartRows.map((row) => [row.label, ...present.map((intent) => Number((row as Record<string, unknown>)[intent] ?? 0))]))}
        enoughData={ran.length > 0}
      >
        <SiteBarChart
          stacked
          data={chartRows}
          series={present.filter((intent) => intentsShown.includes(intent)).map((intent) => ({ key: intent, name: tc(`intents.${intent}`), colour: INTENT_COLOURS[intent] ?? CHART_COMPARATOR_GREY }))}
          labels={(value) => (value > 0 ? String(value) : null)}
        />
      </SiteChartCard>

      <DataTable
        rows={pager.pageRows}
        rowKey={(row) => row.key}
        onRowClick={(row) => router.push(recordHref({ kind: "keyword", keyword: row.query }))}
        search={{ value: search, onChange: setSearch, placeholder: t("table.search") }}
        filters={
          <>
            <TickSelect align="end" label={t("table.show")} everyWord={t("table.everySearch")} choices={SHOWS.map((key) => ({ key, label: t(`table.shows.${key}`) }))} ticked={shown} onChange={setShown} />
            <TickSelect align="end" label={t("table.assistant")} everyWord={t("table.everyAssistant")} choices={assistants.map((engine) => ({ key: engine, label: engineLabel(engine) }))} ticked={assistantsTicked ?? assistants} onChange={setAssistantsTicked} />
            <TickSelect align="end" label={t("table.question")} everyWord={t("table.everyQuestion")} choices={questions.map((entry) => ({ key: entry, label: entry }))} ticked={questionsTicked ?? questions} onChange={(next) => setQuestionsTicked(next.length === questions.length ? null : next)} />
          </>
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
                  { header: t("table.columns.search"), value: (row) => row.queryText },
                  { header: ts("columns.otherWordings"), value: (row) => row.otherWordings.join("; ") },
                  { header: t("table.question"), value: (row) => row.prompt },
                  { header: ts("columns.intent"), value: (row) => tc(`intents.${intentOf(row)}`) },
                  { header: t("table.columns.assistants"), value: (row) => (row.own ? t("table.shows.OWN") : row.engines.map(engineLabel).join("; ")) },
                  { header: t("table.columns.seen"), value: (row) => row.timesSeen },
                  { header: t("table.columns.lastRun"), value: (row) => row.lastSeenDay },
                  { header: ts("columns.tracked"), value: (row) => (row.tracked ? tc("yes") : "") },
                ]}
              />
            }
          />
        }
        empty={{ icon: <Telescope className="h-8 w-8 text-muted/30" />, label: narrowed ? t("table.noMatch") : ts("empty") }}
        footer={pager.footer}
        sort={tableSort}
        rowClassName={(row) => (row.tracked && own ? "bg-brand/5" : "")}
        // One line a row (the table rule): the question behind a search, its other wordings and where you rank are on its
        // own page. Who can only read, or reads a competitor, sees whether it's tracked in place of the tick and buttons.
        columns={changes ? [
          ...figures,
          { key: "track", header: head(t("table.columns.track"), t("table.columns.trackHover")), className: "w-px", cell: trackCell },
          { key: "actions", hiddenHeader: t("table.columns.actions"), align: "right", cell: actionsCell },
        ] : [
          ...figures,
          { key: "tracked", header: ts("columns.tracked"), className: "w-px whitespace-nowrap", cell: (row) => (row.tracked ? <StatusLabel tone="success">{tc("yes")}</StatusLabel> : <NoFigure />) },
        ]}
      />

      <ConfirmationModal
        isOpen={deleting !== null}
        onClose={() => setDeleting(null)}
        title={t("confirm.title")}
        cancelLabel={t("confirm.keep")}
        confirmLabel={t("confirm.delete")}
        isSubmitting={deleting !== null && action.isBusy(`delete:${deleting.key}`)}
        onConfirm={() => void confirmDelete()}
      >
        <p>{t("confirm.body", { query: deleting?.queryText ?? "" })}</p>
        <p className="mt-3 text-[13px] text-secondary">{deleting ? t("confirm.question", { question: deleting.prompt }) : ""}</p>
      </ConfirmationModal>
    </div>
  );
}
