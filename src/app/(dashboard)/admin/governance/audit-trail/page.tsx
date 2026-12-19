"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useConvex, usePaginatedQuery, useQuery } from "convex/react";
import { Download, History } from "lucide-react";
import { useTranslations } from "next-intl";

import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useAdminAction } from "@/src/hooks/useAdminAction";
import { safeCsvCell } from "@/src/lib/csv";
import { Button } from "@/src/ui/components/screens/Button";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { DataTable } from "@/src/ui/components/screens/DataTable";
import { TickSelect } from "@/src/ui/components/screens/TickSelect";
import { DatesMenu } from "@/src/ui/components/screens/DatesMenu";
import { useAdminDates } from "../../_components/useAdminDates";
import { Notice } from "@/src/ui/components/screens/Notice";
import { TagLabel } from "@/src/ui/components/screens/TagLabel";
import { TABLE_PAGE_SIZE } from "@/src/ui/components/screens/pagination";

/**
 * Everything anyone changed, and when.
 *
 * This screen used to read the newest five hundred entries and page through
 * those, so its footer announced "of 500 entries" whatever had actually
 * happened, the search only searched that window, and nothing older could be
 * reached at all. Anthony, 2026-08-06: *"its not much of an audit trail at the
 * moment."*
 *
 * Now it pages the trail itself. There is no total, on purpose: counting every
 * matching row to print a figure would read the whole table on every page turn,
 * and a confident wrong number is worse on this screen than no number.
 *
 * See docs/plans/active/governance-and-trust-plan.md.
 */


export default function AuditTrailPage() {
  const t = useTranslations("admin.governance.auditTrail");
  const router = useRouter();
  const convex = useConvex();

  const [search, setSearch] = useState("");
  // Tick lists (AGENTS.md: "Filters are tick lists"). Null is every one ticked, so an action, person or workspace
  // that appears later is shown too.
  const [actionTypes, setActionTypes] = useState<string[] | null>(null);
  const [actorIds, setActorIds] = useState<string[] | null>(null);
  const [companyIds, setCompanyIds] = useState<string[] | null>(null);
  const [page, setPage] = useState(1);
  const [truncatedAt, setTruncatedAt] = useState<number | null>(null);
  const action = useAdminAction({ scope: "admin-governance-audit-export" });
  // The kit's Dates menu, a first and a last day, as every screen with dates (17 December 2026). It took days back
  // from now, which moved each time the screen drew.
  const dates = useAdminDates();
  const from = dates.range.customStart;
  const to = dates.range.customEnd;

  /** The filters, in the one shape both the screen and the export take. */
  const filters = useMemo(
    () => ({
      from,
      to,
      search: search.trim() || undefined,
      actionTypes: actionTypes ?? undefined,
      actorIds: (actorIds ?? undefined) as Id<"users">[] | undefined,
      companyIds: (companyIds ?? undefined) as Id<"companies">[] | undefined,
    }),
    [from, to, search, actionTypes, actorIds, companyIds],
  );

  const { results, status, loadMore } = usePaginatedQuery(
    api.auditLogs.getAuditPage,
    filters,
    { initialNumItems: TABLE_PAGE_SIZE },
  );

  /**
   * What the filters offer.
   *
   * People and workspaces come from their own tables, so the filter lists
   * everyone who could appear rather than everyone who happens to be on the
   * page being looked at — which is what it did, and which meant filtering to a
   * person was only possible once you had already found them.
   */
  const options = useQuery(api.auditLogs.getAuditFilterOptions, {});
  const actions = options?.actions ?? [];
  const people = options?.people ?? [];
  const workspaces = options?.workspaces ?? [];

  const loading = status === "LoadingFirstPage";

  /**
   * The section's ordinary Previous/Next control, over a trail read a page at a
   * time.
   *
   * The two do not fit together on their own: the database hands back pages
   * forwards only, by cursor, so there is nothing to step *back* to. What is
   * already loaded stays loaded, though — so the reader pages through that, and
   * stepping past the end fetches the next lot before showing it.
   *
   * The page count grows as the trail is walked rather than being known up
   * front. Printing a total would mean counting every matching row on every
   * page turn, and this screen has already been caught once announcing a
   * confident "of 500" it could not stand behind.
   */
  const loadedPages = Math.max(Math.ceil(results.length / TABLE_PAGE_SIZE), 1);
  const canLoadMore = status === "CanLoadMore";
  const totalPages = loadedPages + (canLoadMore ? 1 : 0);
  const start = (page - 1) * TABLE_PAGE_SIZE;
  // Named so the shared table can infer what a row is; the paginated query
  // hands these back untyped.
  type AuditRow = (typeof results)[number];
  const visible: AuditRow[] = results.slice(start, start + TABLE_PAGE_SIZE);

  const goToPage = (next: number) => {
    if (next > loadedPages && canLoadMore) loadMore(TABLE_PAGE_SIZE);
    setPage(Math.max(1, next));
  };

  // Narrowing the trail puts the reader back at the top of it.
  const narrow = <T,>(apply: () => T) => {
    setPage(1);
    return apply();
  };

  /**
   * The trail as a file somebody can keep.
   *
   * The first thing anyone asks a governance product for is the evidence in a
   * form they can hand on, and there was no way to produce one.
   *
   * Fetched on the click rather than held ready: the export reads far more than
   * the screen shows, and subscribing to it would pay that cost on every render
   * for a button most readers never press.
   */
  const handleExport = async () => {
    const outcome = await action.run(
      async () => {
        const exported = await convex.mutation(api.auditLogs.getAuditExport, filters);

        const header = ["When", "Action", "Who", "What happened", "What it was done to", "Workspace"];
        const csv = [header, ...exported.rows.map((row) => [
          row.when,
          row.action,
          row.who,
          row.whatHappened,
          row.target,
          row.workspace,
        ])]
          // Quote throughout, double inner quotes, and prefix spreadsheet
          // formula markers so exported audit text remains inert when opened.
          .map((row) => row.map(safeCsvCell).join(","))
          .join("\n");

        const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
        const link = document.createElement("a");
        link.href = url;
        link.download = `audit-trail-${new Date().toISOString().slice(0, 10)}.csv`;
        link.click();
        URL.revokeObjectURL(url);

        return exported.truncated ? exported.rows.length : null;
      },
      { fallbackMessage: t("export.failed") },
    );

    // Said out loud rather than swallowed. An export that stopped early but
    // looks complete is a document somebody would sign their name to. Shown
    // on the page rather than in a browser dialog, which this platform does
    // not use and which a reader dismisses without reading.
    if (outcome.ok) setTruncatedAt(outcome.data);
  };


  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        divider
        icon={<History className="w-6 h-6 text-brand" />}
        title={t("title")}
        description={t("description")}
        action={<DatesMenu value={dates.choice} newest={null} onChange={(next) => narrow(() => dates.setChoice(next))} />}
      />

      {truncatedAt !== null ? (
        <Notice>{t("export.truncated", { count: truncatedAt })}</Notice>
      ) : null}

      <DataTable<AuditRow>
        search={{
          value: search,
          onChange: (value) => narrow(() => setSearch(value)),
          placeholder: t("searchPlaceholder"),
        }}
        filters={
          <>
            <TickSelect
              label={t("filters.actionLabel")}
              everyWord={t("filters.allActions")}
              choices={actions.map((key) => ({ key, label: key }))}
              ticked={actionTypes ?? actions}
              onChange={(next) => narrow(() => setActionTypes(next.length === actions.length ? null : next))}
            />
            <TickSelect
              label={t("filters.personLabel")}
              everyWord={t("filters.allPeople")}
              choices={people.map((person) => ({ key: person.id, label: person.name }))}
              ticked={actorIds ?? people.map((person) => person.id)}
              onChange={(next) => narrow(() => setActorIds(next.length === people.length ? null : next))}
            />

            {/* Offered only where there is more than one to choose between. A
                workspace administrator is already pinned to their own, and a
                list of one is a control that does nothing. */}
            {workspaces.length > 0 ? (
              <TickSelect
                label={t("filters.workspaceLabel")}
                everyWord={t("filters.allWorkspaces")}
                choices={workspaces.map((workspace) => ({ key: workspace.id, label: workspace.name }))}
                ticked={companyIds ?? workspaces.map((workspace) => workspace.id)}
                onChange={(next) => narrow(() => setCompanyIds(next.length === workspaces.length ? null : next))}
              />
            ) : null}

            {search || actionTypes || actorIds || companyIds ? (
              <Button
                variant="ghost"
                onClick={() =>
                  narrow(() => {
                    setSearch("");
                    setActionTypes(null);
                    setActorIds(null);
                    setCompanyIds(null);
                  })
                }
                className="px-3 py-1.5 font-normal"
              >
                {t("filters.clear")}
              </Button>
            ) : null}

            <Button
              variant="quiet"
              onClick={handleExport}
              disabled={action.isBusy()}
              className="flex items-center gap-2 text-[13px] font-normal"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              {action.isBusy() ? t("export.working") : t("export.action")}
            </Button>
          </>
        }
        rows={loading ? undefined : visible}
        rowKey={(log) => log._id}
        onRowClick={(log) => router.push(`/admin/governance/audit-trail/${log._id}`)}
        /* An empty trail shows nothing. This table used to invent four entries
           when it had none — including a user deletion for a "TOS Violation"
           against an account that never existed. */
        empty={{ icon: <History className="w-5 h-5" />, label: t("empty") }}
        footer={{
          mode: "paged",
          page,
          totalPages,
          totalCount: results.length,
          pageSize: TABLE_PAGE_SIZE,
          isLoading: status === "LoadingMore" || loading,
          onPageChange: goToPage,
          labels: {
            previous: t("pagination.previous"),
            next: t("pagination.next"),
            empty: t("empty"),
            // No "of M" in either label. There is no honest total without
            // counting every matching row on every page turn.
            page: (current) => t("pagination.page", { page: current }),
            showing: (from, to) => t("showing", { from, to }),
          },
        }}
        columns={[
          {
            key: "action",
            header: t("columns.action"),
            cell: (log) => (
              // The action's own code, as the record stores it: a kind, in plain grey words.
              <TagLabel>{log.actionType}</TagLabel>
            ),
          },
          {
            key: "who",
            header: t("columns.who"),
            /* Held on one line. Now that the change column carries a sentence
               rather than two words, the name is what the table chooses to
               wrap, and a column of broken names makes the whole trail look
               like it is struggling. */
            className: "whitespace-nowrap",
            cell: (log) => <span className="text-[12px] text-secondary">{log.actorName}</span>,
          },
          {
            key: "change",
            header: t("columns.change"),
            cell: (log) =>
              log.change ? (
                <span className="text-[12px] text-foreground">{log.change}</span>
              ) : (
                /* The entry holds the action and genuinely nothing else. Rare
                   now that this column reads whatever the record does hold
                   rather than only before-and-after values, and still the
                   honest limit of what such an entry knows. */
                <span className="text-[12px] text-muted">{t("noChangeRecorded")}</span>
              ),
          },
          {
            key: "target",
            header: t("columns.target"),
            /* What it was done to, by name where the record still exists.
               Answering "what happened to this agent" meant opening rows one at
               a time, and an identifier is not an answer. */
            cell: (log) => (
              <span className="text-[12px] text-secondary">
                {log.targetName ?? (
                  /* Two different silences, and they are not the same fact. An
                     entry with no target at all had nothing done to it; one
                     carrying an identifier that resolves to no name is pointing
                     at something deleted, or at a marker like "USER_SESSION"
                     that was never a record. The identifier itself stays in the
                     export, where it is evidence, and off the screen, where it
                     is noise. */
                  <span className="text-muted">
                    {log.entityId ? t("targetNotNamed") : t("noTarget")}
                  </span>
                )}
              </span>
            ),
          },
          {
            key: "workspace",
            header: t("columns.workspace"),
            /* Which client this belonged to. Without it there was no way to
               tell one workspace's activity from another's. */
            className: "whitespace-nowrap",
            cell: (log) => (
              <span className="text-[12px] text-secondary">
                {log.companyName ?? <span className="text-muted">{t("noWorkspace")}</span>}
              </span>
            ),
          },
          {
            key: "when",
            header: t("columns.when"),
            align: "right",
            className: "whitespace-nowrap",
            cell: (log) => (
              <span className="text-[12px] text-secondary">
                {new Date(log.timestamp).toLocaleString(undefined, {
                  day: "numeric",
                  month: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            ),
          },
        ]}
      />
    </div>
  );
}
