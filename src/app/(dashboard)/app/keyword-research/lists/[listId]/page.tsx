"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { Check, ListChecks, Pencil, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { formatDate } from "@/src/lib/dates";
import HakkenEmptyState from "@/src/ui/components/feedback/HakkenEmptyState";
import { Button } from "@/src/ui/components/screens/Button";
import { ConfirmationModal } from "@/src/ui/components/screens/ConfirmationModal";
import { DataTable, type DataTableColumn } from "@/src/ui/components/screens/DataTable";
import { Figure, FigureRow } from "@/src/ui/components/screens/Figure";
import { NoFigure } from "@/src/ui/components/screens/NoFigure";
import { Notice } from "@/src/ui/components/screens/Notice";
import { BackRow, DetailHeader, PagePrimaryAction } from "@/src/ui/components/screens/PageHeader";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { CUT_COLUMN, ExternalUrlCell, RecordLinkCell } from "../../../sites/_components/SiteCells";
import { ListDownload } from "../../../sites/_components/SiteDownloads";
import { formatNumber } from "../../../sites/_components/siteFormat";
import { useSitePager } from "../../../sites/_components/useSitePagedTable";
import { useSiteSearch } from "../../../sites/_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../../sites/_components/useSiteSort";
import { DifficultyCell, FigureCell, ResearchPositionCell } from "../../_components/ResearchCells";
import { ResearchFrame } from "../../_components/ResearchFrame";
import { isIntent, keywordKey, pathOf } from "../../_components/researchWords";
import { LISTS_HREF, listHref, lookupHref } from "../../_components/useLookup";
import { ResearchSees, useResearchNames } from "../../_components/ResearchSees";
import { listEye } from "@/convex/utils/sees/eyeData/keywordResearch";
import { researchListSees } from "@/convex/utils/sees/research";
import { LoadingBlock } from "@/src/ui/components/screens/LoadingBlock";
import { TICK_COLUMN, TickCell } from "@/src/ui/components/screens/TableTicks";

type List = NonNullable<FunctionReturnType<typeof api.keywordResearch.researchList>>;
type Row = List["rows"][number];

/** The most searched first, as it opens; a keyword A to Z; the easiest; the best position. */
const SORTS: SiteSortColumns<Row, "keyword" | "volume" | "difficulty" | "position"> = {
  keyword: { value: (row) => row.text.toLowerCase(), first: "asc" },
  volume: { value: (row) => row.volume, first: "desc" },
  difficulty: { value: (row) => row.difficulty, first: "asc" },
  position: { value: (row) => row.position, first: "asc" },
};
const textOf = (row: Row) => row.text.toLowerCase();
const rowKey = (row: Row) => keywordKey(row.keyword, row.locationCode);
/** Tracked, a tick list in the table's box: each keyword is tracked or not. */
const TRACKED_CHOICES = ["tracked", "notTracked"] as const;
const trackedOf = (row: Row) => (row.tracked ? "tracked" : "notTracked");
/** Google's top three: a box counts the keywords where the website's page ranks below them. */
const TOP_THREE = 3;

/**
 * A list's own page (board List of keyword-research-four-pages-plan-2026-12-03.md, opened from Research lists): its
 * keywords with their figures and the page of the website Google showed for each. No advice: whether a keyword is
 * worth a page is the eye's to say when pressed (advice-in-ask-hakken-2026-12-12.md). Tick keywords to track them,
 * which copies them into the website's tracked keywords, or to take them off the list. The list and the tracked
 * keywords never sync (tracked-lists-stay-separate): taking a keyword off the list leaves it tracked. A tracked
 * keyword carries a tick beside its name. A read-only account reads the list with no ticks.
 */
export default function ResearchListPage() {
  const t = useTranslations("keywordResearch.list");
  const tk = useTranslations("keywordResearch");
  const tc = useTranslations("keywordResearch.columns");
  const router = useRouter();
  const params = useParams<{ listId: string }>();
  const listId = params.listId as Id<"researchLists">;
  const list = useQuery(api.keywordResearch.researchList, { listId });
  const lookups = useQuery(api.keywordResearch.pastLookups, {});
  const names = useResearchNames();
  const track = useMutation(api.keywordResearch.trackFromResearchList);
  const remove = useMutation(api.keywordResearch.removeFromResearchList);
  const deleteList = useMutation(api.keywordResearch.deleteResearchList);
  const { run, isBusy } = useAdminAction({ scope: "keyword-research-list" });
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [done, setDone] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [search, setSearch, settled] = useSiteSearch();
  const [untickedTracked, setUntickedTracked] = useState<string[]>([]);

  const matches = wordStartMatcher(settled.toLowerCase());
  const found = list?.rows.filter((row) =>
    (!matches || matches(row.text)) && !untickedTracked.includes(trackedOf(row)));
  const { rows: sorted, tableSort } = useSiteSortedList(found, SORTS, { opening: "volume", name: textOf });
  const paged = useSitePager(sorted);

  if (list === undefined) {
    return (
      <ResearchFrame current="lists" header={<BackRow label={t("back")} href={LISTS_HREF} />}>
        <LoadingBlock className="h-24" />
      </ResearchFrame>
    );
  }
  if (list === null) {
    return (
      <ResearchFrame current="lists" header={<BackRow label={t("back")} href={LISTS_HREF} />}>
        <HakkenEmptyState icon={ListChecks} title={t("notFoundTitle")} description={t("notFoundBody")} />
      </ResearchFrame>
    );
  }

  const host = list.host;
  const canTrack = list.canChange && host !== null;
  // A keyword links to its lookup: every keyword on a list came from one the company looked up.
  const lookupOf = new Map((lookups ?? []).map((lookup) => [keywordKey(lookup.keyword, lookup.locationCode), lookup.lookupId]));
  const onPage = paged.pageRows ?? [];
  const tickedRows = list.rows.filter((row) => ticked.has(rowKey(row)));
  const toTrack = tickedRows.filter((row) => !row.tracked);
  const allTicked = onPage.length > 0 && onPage.every((row) => ticked.has(rowKey(row)));
  // Facts from each row's position, never an answer about what to do.
  const notInTop100 = list.rows.filter((row) => row.position === null).length;
  const belowTopThree = list.rows.filter((row) => row.position !== null && row.position > TOP_THREE).length;
  const volume = list.rows.reduce((sum, row) => sum + (row.volume ?? 0), 0);

  const tick = (rows: Row[], next: boolean) => {
    setDone(null);
    setTicked((before) => {
      const after = new Set(before);
      for (const row of rows) {
        if (next) after.add(rowKey(row));
        else after.delete(rowKey(row));
      }
      return after;
    });
  };
  const trackTicked = async () => {
    const outcome = await run(() => track({ listId, keywords: toTrack.map((row) => row.keyword) }), { key: "track", fallbackMessage: t("trackFailed") });
    if (!outcome.ok) return;
    setTicked(new Set());
    setDone(t("nowTracked", { count: outcome.data.tracked, host: host ?? "" }));
  };
  const takeOff = async () => {
    const rows = tickedRows;
    const outcome = await run(() => remove({ listId, items: rows.map((row) => ({ keyword: row.keyword, locationCode: row.locationCode })) }), {
      key: "remove",
      fallbackMessage: t("removeFailed"),
    });
    if (!outcome.ok) return;
    setTicked(new Set());
    setDone(t("takenOff", { count: rows.length }));
  };

  const columns: DataTableColumn<Row>[] = [
    ...(list.canChange
      ? [{
          key: "tick",
          header: <TickCell label={t("tickAll")} checked={allTicked} disabled={onPage.length === 0} onChange={(next) => tick(onPage, next)} />,
          ...TICK_COLUMN,
          cell: (row: Row) => <TickCell label={t("tick", { keyword: row.text })} checked={ticked.has(rowKey(row))} onChange={(next) => tick([row], next)} />,
        }]
      : []),
    {
      key: "keyword",
      header: tc("keyword"),
      sortable: true,
      className: `${CUT_COLUMN.first} min-w-[160px]`,
      cell: (row) => {
        const lookupId = lookupOf.get(rowKey(row));
        const name = lookupId
          ? <RecordLinkCell href={lookupHref(lookupId)} cut>{row.text}</RecordLinkCell>
          : <span title={row.text} className="block truncate text-[13px] text-foreground">{row.text}</span>;
        // A tracked keyword carries a tick after its name, on the same line, in place of a Tracked column.
        return row.tracked ? (
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="min-w-0">{name}</span>
            <Check className="h-3.5 w-3.5 shrink-0 text-success" aria-hidden="true" />
            <span className="sr-only">{t("trackedYes")}</span>
          </span>
        ) : name;
      },
    },
    { key: "volume", header: <span title={tc("volumeHover")}>{tc("volume")}</span>, align: "right", sortable: true, cell: (row) => <FigureCell value={row.volume} /> },
    { key: "difficulty", header: <span title={tc("kdHover")}>{tc("kd")}</span>, align: "right", sortable: true, cell: (row) => <DifficultyCell value={row.difficulty} /> },
    {
      key: "position",
      header: <span title={host ? t("positionHover", { host }) : undefined}>{tc("position")}</span>,
      align: "right",
      sortable: true,
      cell: (row) => <ResearchPositionCell position={row.position} />,
    },
    {
      key: "page",
      header: <span title={t("pageHover")}>{tc("page")}</span>,
      className: CUT_COLUMN.second,
      cell: (row) => (row.url ? <ExternalUrlCell url={row.url} label={pathOf(row.url)} cut /> : host ? <span className="text-[12px] text-muted">{t("noPage")}</span> : <NoFigure />),
    },
  ];

  return (
    <ResearchFrame
      current="lists"
      header={
        <DetailHeader
          back={{ label: t("back"), href: LISTS_HREF }}
          icon={<ListChecks className="h-6 w-6 text-brand" />}
          title={list.name}
          description={host ? t("pageDescription", { host }) : t("pageDescriptionNoWebsite")}
          pills={
            <>
              <TagLabel>{host ?? tk("lists.noWebsite")}</TagLabel>
              <TagLabel>{t("madeBy", { who: list.createdBy ?? t("someone"), day: formatDate(list.createdAt, { options: { day: "numeric", month: "long" } }) })}</TagLabel>
            </>
          }
          action={list.canChange ? (
            <div className="flex items-center gap-2">
              <Button variant="quiet" onClick={() => router.push(`${listHref(list.listId)}/rename`)} className="inline-flex items-center gap-1.5">
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                {tk("lists.rename")}
              </Button>
              <Button variant="quiet" onClick={() => setDeleting(true)} className="inline-flex items-center gap-1.5">
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                {tk("lists.delete")}
              </Button>
            </div>
          ) : undefined}
        />
      }
    >
      <ResearchSees screen="list" seen={researchListSees(list)} eye="list" data={listEye(list, names, sorted ?? list.rows)} siteId={list.siteId} />

      <Notice>{host ? t("notice", { host }) : t("noticeNoWebsite")}</Notice>

      <FigureRow>
        <Figure
          label={t("keywords")}
          value={formatNumber(list.rows.length)}
          detail={<span className="text-secondary">{t("keywordsDetail", { count: list.rows.filter((row) => row.tracked).length })}</span>}
        />
        <Figure label={t("volume")} value={formatNumber(volume)} detail={<span className="text-secondary">{t("volumeDetail")}</span>} />
        <Figure label={tk("past.figures.notInTop100")} value={host ? formatNumber(notInTop100) : <NoFigure />} detail={<span className="text-secondary">{t("newPageDetail")}</span>} />
        <Figure label={t("belowTop3")} value={host ? formatNumber(belowTopThree) : <NoFigure />} detail={<span className="text-secondary">{t("improveDetail")}</span>} />
      </FigureRow>

      <DataTable
        rows={paged.pageRows}
        rowKey={rowKey}
        rowClassName={(row) => (ticked.has(rowKey(row)) ? "bg-brand/5" : "")}
        search={{ value: search, onChange: setSearch, placeholder: t("search") }}
        filters={
          <TickSelect
            label={t("trackedFilter")}
            everyWord={t("everyKeyword")}
            choices={TRACKED_CHOICES.map((key) => ({ key, label: t(`trackedChoices.${key}`) }))}
            ticked={TRACKED_CHOICES.filter((key) => !untickedTracked.includes(key))}
            onChange={(next) => setUntickedTracked(TRACKED_CHOICES.filter((key) => !next.includes(key)))}
          />
        }
        cardHeader={
          <TableBar
            footer={paged.footer}
            noun="keywords"
            actions={
              <>
                {done ? <StatusLabel tone="success">{done}</StatusLabel> : null}
                {list.canChange && tickedRows.length > 0 ? (
                  <Button variant="quiet" onClick={() => void takeOff()} disabled={isBusy("remove")} className="inline-flex items-center gap-1.5">
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {t("takeOff", { count: tickedRows.length })}
                  </Button>
                ) : null}
                {canTrack ? (
                  <PagePrimaryAction icon={<Check className="h-4 w-4" />} disabled={toTrack.length === 0 || isBusy("track")} onClick={() => void trackTicked()}>
                    {toTrack.length > 0 ? t("track", { count: toTrack.length, host: host ?? "" }) : t("tickToTrack")}
                  </PagePrimaryAction>
                ) : null}
                <ListDownload
                  fileName="research-list"
                  rows={sorted}
                  columns={[
                    { header: tc("keyword"), value: (row) => row.text },
                    { header: tc("volume"), value: (row) => row.volume },
                    { header: tc("difficulty"), value: (row) => row.difficulty },
                    { header: tc("intent"), value: (row) => (isIntent(row.intent) ? tk(`intents.${row.intent}`) : row.intent) },
                    { header: tc("position"), value: (row) => row.position },
                    { header: tc("yourPage"), value: (row) => row.url },
                    { header: tc("tracked"), value: (row) => (row.tracked ? t("trackedYes") : null) },
                  ]}
                />
              </>
            }
          />
        }
        empty={{ icon: <ListChecks className="h-8 w-8 text-muted/30" />, label: settled || untickedTracked.length > 0 ? t("noMatch") : t("empty") }}
        footer={{ ...paged.footer, note: host ? undefined : t("noteNoWebsite") }}
        sort={tableSort}
        columns={columns}
      />

      <ConfirmationModal
        isOpen={deleting}
        onClose={() => setDeleting(false)}
        title={tk("lists.deleteTitle")}
        cancelLabel={tk("lists.cancel")}
        confirmLabel={tk("lists.deleteConfirm")}
        isSubmitting={isBusy("delete")}
        onConfirm={async () => {
          const outcome = await run(() => deleteList({ listId }), { key: "delete", fallbackMessage: tk("lists.deleteFailed") });
          if (outcome.ok) router.push(LISTS_HREF);
        }}
      >
        {tk("lists.deleteBody", { name: list.name, count: list.rows.length })}
      </ConfirmationModal>
    </ResearchFrame>
  );
}
