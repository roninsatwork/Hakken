"use client";

import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useTranslations } from "next-intl";
import { Crosshair, Pause, Play, Plus, Trash2 } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { trackedSearchesBox } from "@/convex/utils/sees/google";
import { trackedSearchesSees } from "@/convex/utils/sees/eyeData/visibilityKeywords";
import { wordStartMatcher } from "@/convex/utils/wordStarts";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { useCanWriteHere } from "@/src/ui/components/screens/AccessLevel";
import { ConfirmationModal } from "@/src/ui/components/screens/ConfirmationModal";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { PageHeader, PagePrimaryAction } from "@/src/ui/components/screens/PageHeader";
import { StatusLabel } from "@/src/ui/components/screens/StatusLabel";
import type { StatusTone } from "@/src/ui/components/screens/statusTone";
import { RowActions, RowIconButton } from "@/src/ui/components/screens/Table";
import { TableBar } from "@/src/ui/components/screens/TableBar";
import { useTrackingPaths } from "../../../../_components/trackingPaths";
import { RecordLinkCell } from "../../../_components/SiteCells";
import { SiteSees } from "../../../_components/SiteSees";
import { formatNumericDay } from "../../../_components/siteFormat";
import { useSiteRecordHref } from "../../../_components/siteRecordLinks";
import { useSite, useSiteId } from "../../../_components/useSite";
import { useSitePager } from "../../../_components/useSitePagedTable";
import { sharedSiteQuery, useSiteSearch } from "../../../_components/useSiteParam";
import { useSiteSortedList, type SiteSortColumns } from "../../../_components/useSiteSort";

type Search = FunctionReturnType<typeof api.siteGoogle.listSearches>[number];

/** How a search stands, in the board's words: its verdict, read with whether it's paused or was ever on Google. */
type Standing = "TOP_THREE" | "PAGE_ONE" | "DROPPING" | "DROPPED_OUT" | "BELOW" | "NOT_FOUND" | "NOT_CHECKED" | "PAUSED";
const TONES: Record<Standing, StatusTone> = {
  TOP_THREE: "success",
  PAGE_ONE: "success",
  DROPPING: "warning",
  DROPPED_OUT: "warning",
  BELOW: "neutral",
  NOT_FOUND: "neutral",
  NOT_CHECKED: "neutral",
  PAUSED: "neutral",
};

/**
 * A search's standing (`searchVerdict`, convex/utils/trackingVerdicts.ts): paused first, as a paused search isn't checked;
 * one that fell more than three places since the check before is Dropping, or Dropped out where it left the top 100; one
 * Google has placed before but not at the newest check has dropped out too, and one it never placed isn't found yet.
 */
function standingOf(row: Search): Standing {
  if (!row.isActive) return "PAUSED";
  if (row.verdict === "NOT_CHECKED") return "NOT_CHECKED";
  if (row.verdict === "SLIPPING") return row.lastPosition === null ? "DROPPED_OUT" : "DROPPING";
  if (row.lastPosition !== null) return row.lastPosition <= 3 ? "TOP_THREE" : row.lastPosition <= 10 ? "PAGE_ONE" : "BELOW";
  return row.bestPosition !== null ? "DROPPED_OUT" : "NOT_FOUND";
}

/** The table's order: the best place first as it opens, a search A to Z, the newest check first; blanks last. */
const SORTS: SiteSortColumns<Search, "search" | "position" | "checked"> = {
  search: { value: (row) => row.keyword, first: "asc" },
  position: { value: (row) => row.lastPosition, first: "asc" },
  checked: { value: (row) => row.lastCheckedDay, first: "desc" },
};
const keywordOf = (row: Search) => row.keyword;

/**
 * Organic search › Tracked searches (docs/plans/active/clients-mix-build-plan-2026-12-05.md; drawn as
 * `docs/plans/assets/clients-add-websites/look/mixSearches-1440.png`, and the mix picked by Anthony on 5 December 2026):
 * the Google searches the company checks every month for this website, each with its place at the newest check, how it
 * stands and the day it was checked. A search opens its own page. The company adds its own here, pauses one, checks it
 * again and stops checking it, with the same functions and checks as Admin's (`siteTracking.ts`). A paused search keeps its
 * last place and still counts towards the most the website can track. People who can only read see none of the buttons,
 * and a tracked website's page shows its places on the searches of the website it's compared with, which change there.
 * The same page is copied inside the website's Settings (`trackingPaths.ts`), with no eye and no row opening a page
 * outside Settings.
 */
export default function TrackedSearchesPage() {
  const t = useTranslations("sites.trackedSearches");
  const tn = useTranslations("sites.seesNames");
  const router = useRouter();
  const siteId = useSiteId();
  const query = sharedSiteQuery(useSearchParams());
  const recordHref = useSiteRecordHref(siteId);
  const paths = useTrackingPaths(siteId);
  // A search opens its own page in Visibility; inside Settings it opens nothing, so nobody leaves Settings.
  const searchHref = (row: Search) => (paths.inSettings ? null : recordHref({ kind: "keyword", keyword: row.keyword }));
  const rows = useQuery(api.siteGoogle.listSearches, { siteId });
  const room = useQuery(api.siteTracking.trackedSearchRoom, { siteId });
  const site = useSite();
  const pause = useMutation(api.siteTracking.pauseMySearch);
  const stop = useMutation(api.siteTracking.stopMySearch);
  const canChange = useCanWriteHere() && room?.own === true;
  // Your own website's list says how many it can hold. A tracked website's says whose list it shows, as nothing is added
  // there and its own limit isn't the one that counts; compared with none, it has no list to say anything about.
  const tableHint = (at: NonNullable<typeof room>) => {
    const the = at.placeThe ? "yes" : "no";
    if (at.own) return t("tableHint", { place: at.place, the, limit: at.limit });
    return at.listHost === null ? undefined : t("tableHintTracked", { place: at.place, the, host: at.listHost });
  };
  const { run, isBusy } = useAdminAction({ scope: "sites-tracked-searches" });
  const [stopping, setStopping] = useState<Search | null>(null);

  const [search, setSearch, settled] = useSiteSearch();
  const matches = wordStartMatcher(settled.toLowerCase());
  const matching = rows?.filter((row) => !matches || matches(row.keyword));
  const { rows: sorted, tableSort } = useSiteSortedList(matching, SORTS, { opening: "position", name: keywordOf });
  const pager = useSitePager(sorted, { isLoading: rows === undefined });

  const setPaused = (row: Search, paused: boolean) =>
    void run(() => pause({ siteId, search: row.keyword, paused }), { key: `pause:${row.keyword}`, fallbackMessage: t(paused ? "pauseFailed" : "playFailed") });

  // What the eye reads: every search with its place now and at the check before, and the most the website can track.
  const seen = useMemo(() => trackedSearchesSees(rows, room?.limit ?? 0, {
    pageOne: tn("trackedPageOne"), topThree: tn("trackedTopThree"), notFound: tn("trackedNotFound"), dropped: tn("trackedDropped"), paused: tn("trackedPaused"),
  }), [rows, room?.limit, tn]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        icon={<Crosshair className="h-5 w-5 text-brand" />}
        title={t("title")}
        description={room?.own === false && site ? t("descriptionTracked", { host: site.host }) : t("description")}
        action={canChange ? (
          <PagePrimaryAction icon={<Plus className="h-4 w-4" />} onClick={() => router.push(`${paths.addSearch}${query}`)}>{t("add")}</PagePrimaryAction>
        ) : undefined}
      />
      {paths.inSettings ? null : <SiteSees screen="keywordsTracked" seen={rows && trackedSearchesBox(rows)} data={seen} />}

      <DataTable
        rows={pager.pageRows}
        rowKey={keywordOf}
        search={{ value: search, onChange: setSearch, placeholder: t("search") }}
        cardHeader={<TableBar footer={pager.footer} noun="keywords" title={t("tableTitle")} {...(room ? { description: tableHint(room) } : {})} />}
        empty={{ icon: <Crosshair className="h-8 w-8 text-muted/30" />, label: (rows?.length ?? 0) > 0 ? t("noMatch") : t("empty") }}
        footer={pager.footer}
        sort={tableSort}
        onRowClick={(row) => { if (!paths.inSettings) router.push(recordHref({ kind: "keyword", keyword: row.keyword })); }}
        rowClickable={() => !paths.inSettings}
        columns={[
          {
            key: "search",
            header: t("columns.search"),
            sortable: true,
            className: "w-full max-w-0 min-w-[160px]",
            cell: (row) => {
              const href = searchHref(row);
              return href ? <RecordLinkCell cut href={href}>{row.keyword}</RecordLinkCell> : <span className="block truncate text-[13px] text-foreground" title={row.keyword}>{row.keyword}</span>;
            },
          },
          {
            key: "position",
            header: <span title={t("columns.positionHover")}>{t("columns.position")}</span>,
            sortable: true,
            align: "right",
            className: "w-px whitespace-nowrap",
            cell: (row) => (row.lastPosition !== null
              ? <span className="font-mono text-[12px] tabular-nums text-foreground">{row.lastPosition}</span>
              : <span className="text-[12px] text-muted">{row.lastCheckedDay ? t("notInTop") : "–"}</span>),
          },
          {
            key: "status",
            header: t("columns.status"),
            className: "w-px whitespace-nowrap",
            cell: (row) => {
              const standing = standingOf(row);
              return <StatusLabel tone={TONES[standing]}>{t(`status.${standing}`)}</StatusLabel>;
            },
          },
          {
            key: "checked",
            header: <span title={t("columns.checkedHover")}>{t("columns.checked")}</span>,
            sortable: true,
            className: "w-px whitespace-nowrap",
            cell: (row) => <span className="font-mono text-[12px] text-foreground">{row.lastCheckedDay ? formatNumericDay(row.lastCheckedDay) : "–"}</span>,
          },
          // Pause or play, and stop checking: none of them for someone who can only read, or on a tracked website's page.
          ...(canChange ? [{
            key: "actions",
            hiddenHeader: t("columns.actions"),
            align: "right" as const,
            className: "w-px",
            cell: (row: Search) => (
              <RowActions alwaysVisible>
                {row.isActive ? (
                  <RowIconButton label={t("pause", { search: row.keyword })} onClick={() => setPaused(row, true)}>
                    <Pause className="h-4 w-4" />
                  </RowIconButton>
                ) : (
                  <RowIconButton label={t("play", { search: row.keyword })} onClick={() => setPaused(row, false)}>
                    <Play className="h-4 w-4" />
                  </RowIconButton>
                )}
                <RowIconButton label={t("stop", { search: row.keyword })} onClick={() => setStopping(row)}>
                  <Trash2 className="h-4 w-4" />
                </RowIconButton>
              </RowActions>
            ),
          }] : []),
        ]}
      />

      <ConfirmationModal
        isOpen={stopping !== null}
        onClose={() => setStopping(null)}
        title={t("confirm.title")}
        cancelLabel={t("confirm.keep")}
        confirmLabel={t("confirm.stop")}
        isSubmitting={isBusy("stop")}
        onConfirm={async () => {
          if (!stopping) return;
          const outcome = await run(() => stop({ siteId, search: stopping.keyword }), { key: "stop", fallbackMessage: t("confirm.failed") });
          if (outcome.ok) setStopping(null);
        }}
      >
        <p>{t("confirm.body", { search: stopping?.keyword ?? "" })}</p>
      </ConfirmationModal>
    </div>
  );
}
